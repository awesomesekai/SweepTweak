use serde_json::{json, Value};
use std::collections::HashSet;
use std::fs::{self, OpenOptions};
use std::io::{self, Write};
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::{SystemTime, UNIX_EPOCH};
use winreg::enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE};
use winreg::RegKey;

const UNINSTALL_ROOTS: [(&str, &str); 3] = [
    ("HKEY_LOCAL_MACHINE", r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall"),
    ("HKEY_LOCAL_MACHINE", r"SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall"),
    ("HKEY_CURRENT_USER", r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall"),
];

const CREATE_NO_WINDOW: u32 = 0x0800_0000;
const SHORTCUT_OK_PREFIX: &str = "SWEEPTWEAK_SHORTCUT_OK:";

fn reg_string(key: &RegKey, name: &str) -> String {
    key.get_value::<String, _>(name).unwrap_or_default()
}

fn path_exists(path: &str) -> bool {
    !path.trim().is_empty() && fs::metadata(path).is_ok()
}

fn expand_env_variables(input: &str) -> String {
    if !input.contains('%') {
        return input.to_string();
    }
    let mut out = String::with_capacity(input.len());
    let mut rest = input;
    while let Some(start) = rest.find('%') {
        out.push_str(&rest[..start]);
        let after = &rest[start + 1..];
        let Some(end) = after.find('%') else {
            out.push_str(&rest[start..]);
            return out;
        };
        let name = &after[..end];
        if !name.is_empty() {
            if let Ok(value) = std::env::var(name) {
                out.push_str(&value);
                rest = &after[end + 1..];
                continue;
            }
        }
        out.push('%');
        out.push_str(name);
        out.push('%');
        rest = &after[end + 1..];
    }
    out.push_str(rest);
    out
}

fn find_last_exe(token: &str) -> Option<usize> {
    let bytes = token.as_bytes();
    if bytes.len() < 4 {
        return None;
    }
    let mut found = None;
    for i in 0..=bytes.len() - 4 {
        if bytes[i..i + 4].eq_ignore_ascii_case(b".exe") {
            found = Some(i);
        }
    }
    found
}

fn uninstall_executable(command: &str) -> String {
    if let Some(rest) = command.strip_prefix('"') {
        if let Some(end) = rest.find('"') {
            if end > 0 {
                return rest[..end].to_string();
            }
        }
    }
    let end = command.find(char::is_whitespace).unwrap_or(command.len());
    let token = &command[..end];
    match find_last_exe(token) {
        Some(pos) if pos > 0 => token[..pos + 4].to_string(),
        _ => command.to_string(),
    }
}

fn is_drive_or_unc_path(path: &str) -> bool {
    let bytes = path.as_bytes();
    let drive = bytes.len() >= 3
        && bytes[0].is_ascii_alphabetic()
        && bytes[1] == b':'
        && bytes[2] == b'\\';
    drive || path.starts_with(r"\\")
}

fn exists_in_path(exe: &str) -> bool {
    let Some(path) = std::env::var_os("PATH") else {
        return false;
    };
    for directory in std::env::split_paths(&path) {
        let text = directory.as_os_str().to_string_lossy();
        let directory = text.trim_matches('"');
        if directory.is_empty() {
            continue;
        }
        if fs::metadata(Path::new(directory).join(exe)).is_ok() {
            return true;
        }
    }
    false
}

fn exists_in_system32(exe: &str) -> bool {
    let Some(root) = std::env::var_os("SystemRoot") else {
        return false;
    };
    if root.is_empty() {
        return false;
    }
    fs::metadata(PathBuf::from(root).join("System32").join(exe)).is_ok()
}

fn is_orphaned_uninstaller(location: &str, uninstall: &str) -> bool {
    let location = location.trim_matches('"').trim();
    if !location.is_empty() && !path_exists(location) {
        return true;
    }
    if uninstall.is_empty() {
        return false;
    }
    let exe = expand_env_variables(&uninstall_executable(uninstall));
    if !exe.to_ascii_lowercase().ends_with(".exe") {
        return false;
    }
    if is_drive_or_unc_path(&exe) {
        !path_exists(&exe)
    } else {
        !(exists_in_system32(&exe) || exists_in_path(&exe))
    }
}

pub fn orphan_uninstallers() -> Vec<Value> {
    let mut rows = Vec::new();
    for (hive_name, root_path) in UNINSTALL_ROOTS {
        let hive = if hive_name == "HKEY_LOCAL_MACHINE" {
            RegKey::predef(HKEY_LOCAL_MACHINE)
        } else {
            RegKey::predef(HKEY_CURRENT_USER)
        };
        let Ok(root) = hive.open_subkey(root_path) else {
            continue;
        };
        for name in root.enum_keys().flatten() {
            let Ok(key) = root.open_subkey(&name) else {
                continue;
            };
            let display_name = reg_string(&key, "DisplayName");
            if display_name.is_empty() {
                continue;
            }
            let location = reg_string(&key, "InstallLocation");
            let uninstall = reg_string(&key, "UninstallString");
            if !is_orphaned_uninstaller(&location, &uninstall) {
                continue;
            }
            let registry_path = format!("{hive_name}\\{root_path}\\{name}");
            let key_path = format!("Microsoft.PowerShell.Core\\Registry::{registry_path}");
            rows.push(json!({
                "Name": display_name,
                "Key": key_path,
                "RegistryPath": registry_path,
                "Location": location,
            }));
        }
    }
    rows
}

struct DriverPackage {
    driver: String,
    provider: String,
    class: String,
    version: String,
}

fn is_oem_inf(value: &str) -> bool {
    let lower = value.to_ascii_lowercase();
    let Some(rest) = lower.strip_prefix("oem") else {
        return false;
    };
    let Some(digits) = rest.strip_suffix(".inf") else {
        return false;
    };
    !digits.is_empty() && digits.bytes().all(|byte| byte.is_ascii_digit())
}

fn driver_field_value(line: &str) -> Option<&str> {
    let (_, value) = line.split_once(':')?;
    let value = value.trim();
    if value.is_empty() { None } else { Some(value) }
}

fn parse_driver_block(block: &[&str]) -> Option<DriverPackage> {
    let values: Vec<&str> = block.iter().filter_map(|line| driver_field_value(line)).collect();
    let published = values.iter().position(|value| is_oem_inf(value))?;
    let guid = values
        .iter()
        .enumerate()
        .skip(published + 1)
        .find_map(|(index, value)| (value.starts_with('{') && value.ends_with('}')).then_some(index))?;
    let provider = values.get(guid.checked_sub(2)?)?;
    let class = values.get(guid.checked_sub(1)?)?;
    let version = values.get(guid.checked_add(1)?)?.split_whitespace().last()?;
    Some(DriverPackage {
        driver: values[published].to_string(),
        provider: provider.to_string(),
        class: class.to_string(),
        version: version.to_string(),
    })
}

fn parse_driver_packages(text: &str) -> Vec<DriverPackage> {
    let mut packages = Vec::new();
    let mut block = Vec::new();
    for line in text.lines() {
        if line.trim().is_empty() {
            if let Some(package) = parse_driver_block(&block) {
                packages.push(package);
            }
            block.clear();
        } else {
            block.push(line);
        }
    }
    if let Some(package) = parse_driver_block(&block) {
        packages.push(package);
    }
    packages
}

fn system_root() -> PathBuf {
    match std::env::var_os("SystemRoot") {
        Some(value) if !value.is_empty() => PathBuf::from(value),
        _ => PathBuf::from(r"C:\Windows"),
    }
}

fn hidden_command(program: &Path) -> Command {
    let mut command = crate::util::cmd(program);
    let _ = command.creation_flags(CREATE_NO_WINDOW);
    command
}

fn decode_system_ansi(bytes: &[u8]) -> String {
    use windows_sys::Win32::Globalization::{MultiByteToWideChar, CP_ACP};
    if bytes.is_empty() {
        return String::new();
    }
    unsafe {
        let len = MultiByteToWideChar(CP_ACP, 0, bytes.as_ptr(), bytes.len() as i32, std::ptr::null_mut(), 0);
        if len <= 0 {
            return String::from_utf8_lossy(bytes).into_owned();
        }
        let mut wide = vec![0u16; len as usize];
        MultiByteToWideChar(CP_ACP, 0, bytes.as_ptr(), bytes.len() as i32, wide.as_mut_ptr(), len);
        String::from_utf16_lossy(&wide)
    }
}

fn enumerate_driver_packages() -> Option<Vec<DriverPackage>> {
    let pnputil = system_root().join("System32").join("pnputil.exe");
    if !pnputil.is_file() {
        return None;
    }
    let output = hidden_command(&pnputil).arg("/enum-drivers").output().ok()?;
    if !output.status.success() {
        return None;
    }
    // pnputil writes redirected output in the system ANSI codepage, not OEM.
    let text = decode_system_ansi(&output.stdout);
    Some(parse_driver_packages(&text))
}

fn missing_registry_value(error: &io::Error) -> bool {
    error.kind() == io::ErrorKind::NotFound || error.raw_os_error() == Some(2)
}

fn used_driver_infs() -> Option<HashSet<String>> {
    let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
    let root = hklm.open_subkey(r"SYSTEM\CurrentControlSet\Control\Class").ok()?;
    let mut used = HashSet::new();
    for class_name in root.enum_keys() {
        let class_name = class_name.ok()?;
        let class_key = match root.open_subkey(&class_name) {
            Ok(key) => key,
            Err(error) if error.kind() == io::ErrorKind::NotFound => continue,
            Err(_) => return None,
        };
        for node_name in class_key.enum_keys() {
            let node_name = node_name.ok()?;
            let node = match class_key.open_subkey(&node_name) {
                Ok(key) => key,
                Err(error) if error.kind() == io::ErrorKind::NotFound => continue,
                Err(_) => return None,
            };
            match node.get_value::<String, _>("InfPath") {
                Ok(value) => {
                    let value = value.trim();
                    if !value.is_empty() {
                        used.insert(value.to_ascii_lowercase());
                    }
                }
                Err(error) if missing_registry_value(&error) => {}
                Err(_) => return None,
            }
        }
    }
    Some(used)
}

pub fn orphan_drivers() -> Vec<Value> {
    if !crate::util::is_admin() {
        return Vec::new();
    }
    let Some(packages) = enumerate_driver_packages() else {
        return Vec::new();
    };
    let Some(used) = used_driver_infs() else {
        return Vec::new();
    };
    let mut seen = HashSet::new();
    packages
        .into_iter()
        .filter_map(|package| {
            let key = package.driver.to_ascii_lowercase();
            if used.contains(&key) || !seen.insert(key) {
                return None;
            }
            Some(json!({
                "Driver": package.driver,
                "Provider": package.provider,
                "Class": package.class,
                "Version": package.version,
            }))
        })
        .collect()
}

fn registry_known_folder(name: &str) -> Option<PathBuf> {
    let key = RegKey::predef(HKEY_CURRENT_USER)
        .open_subkey(r"Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders")
        .ok()?;
    let raw: String = key.get_value(name).ok()?;
    let expanded = expand_env_variables(&raw);
    let path = expanded.trim().trim_matches('"').trim();
    if path.is_empty() { None } else { Some(PathBuf::from(path)) }
}

fn desktop_directory() -> Option<PathBuf> {
    if let Some(path) = registry_known_folder("Desktop") {
        return Some(path);
    }
    let profile = std::env::var_os("USERPROFILE")?;
    if profile.is_empty() {
        return None;
    }
    Some(PathBuf::from(profile).join("Desktop"))
}

fn programs_directory() -> Option<PathBuf> {
    if let Some(path) = registry_known_folder("Programs") {
        return Some(path);
    }
    let appdata = std::env::var_os("APPDATA")?;
    if appdata.is_empty() {
        return None;
    }
    Some(
        PathBuf::from(appdata)
            .join("Microsoft")
            .join("Windows")
            .join("Start Menu")
            .join("Programs"),
    )
}

fn path_text(path: &Path) -> Option<String> {
    path.to_str().map(str::to_string)
}

fn vbs_string(value: &str) -> Option<String> {
    if value.chars().any(|ch| ch == '\r' || ch == '\n' || ch == '\0') {
        return None;
    }
    Some(format!("\"{}\"", value.replace('"', "\"\"")))
}

fn write_temp_script(script: &str) -> Option<PathBuf> {
    let directory = std::env::temp_dir();
    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_nanos())
        .unwrap_or(0);
    let pid = std::process::id();
    let mut payload = Vec::with_capacity(2 + script.len() * 2);
    payload.extend_from_slice(&[0xFF, 0xFE]);
    for unit in script.encode_utf16() {
        payload.extend_from_slice(&unit.to_le_bytes());
    }
    for attempt in 0..32u32 {
        let path = directory.join(format!("sweeptweak-shortcuts-{pid}-{stamp}-{attempt}.vbs"));
        match OpenOptions::new().write(true).create_new(true).open(&path) {
            Ok(mut file) => {
                let written = file.write_all(&payload).and_then(|_| file.flush());
                drop(file);
                if written.is_ok() {
                    return Some(path);
                }
                let _ = fs::remove_file(&path);
                return None;
            }
            Err(error) if error.kind() == io::ErrorKind::AlreadyExists => continue,
            Err(_) => return None,
        }
    }
    None
}

fn create_shortcuts_with_wsh(
    destinations: &[PathBuf],
    target: &Path,
    working_dir: &Path,
    icon: &Path,
    description: &str,
) -> Vec<String> {
    let Some(target_text) = path_text(target) else {
        return Vec::new();
    };
    let Some(working_text) = path_text(working_dir) else {
        return Vec::new();
    };
    let Some(icon_text) = path_text(icon) else {
        return Vec::new();
    };
    let Some(target_q) = vbs_string(&target_text) else {
        return Vec::new();
    };
    let Some(working_q) = vbs_string(&working_text) else {
        return Vec::new();
    };
    let Some(icon_q) = vbs_string(&format!("{icon_text},0")) else {
        return Vec::new();
    };
    let Some(description_q) = vbs_string(description) else {
        return Vec::new();
    };
    let cscript = system_root().join("System32").join("cscript.exe");
    if !cscript.is_file() {
        return Vec::new();
    }

    let mut script = String::from(
        "On Error Resume Next\r\nDim shell, link\r\nSet shell = CreateObject(\"WScript.Shell\")\r\n",
    );
    for (index, destination) in destinations.iter().enumerate() {
        let Some(destination_text) = path_text(destination) else {
            return Vec::new();
        };
        let Some(destination_q) = vbs_string(&destination_text) else {
            return Vec::new();
        };
        script.push_str(&format!("Set link = shell.CreateShortcut({destination_q})\r\n"));
        script.push_str(&format!("link.TargetPath = {target_q}\r\n"));
        script.push_str("link.Arguments = \"\"\r\n");
        script.push_str(&format!("link.WorkingDirectory = {working_q}\r\n"));
        script.push_str(&format!("link.IconLocation = {icon_q}\r\n"));
        script.push_str(&format!("link.Description = {description_q}\r\n"));
        script.push_str("link.Save\r\n");
        script.push_str(&format!(
            "If Err.Number = 0 Then WScript.Echo \"{SHORTCUT_OK_PREFIX}{}\"\r\n",
            index + 1
        ));
        script.push_str("Err.Clear\r\nSet link = Nothing\r\n");
    }

    let Some(script_path) = write_temp_script(&script) else {
        return Vec::new();
    };
    let output = hidden_command(&cscript)
        .arg("//nologo")
        .arg(&script_path)
        .output();
    let _ = fs::remove_file(&script_path);
    let Ok(output) = output else {
        return Vec::new();
    };

    let mut created = Vec::new();
    for (index, destination) in destinations.iter().enumerate() {
        let marker = format!("{SHORTCUT_OK_PREFIX}{}", index + 1);
        let confirmed = output
            .stdout
            .windows(marker.len())
            .any(|window| window == marker.as_bytes());
        if confirmed && destination.is_file() {
            if let Some(text) = path_text(destination) {
                created.push(text);
            }
        }
    }
    created
}

pub fn create_shortcuts() -> Value {
    let failed = || json!({ "ok": false, "created": Vec::<String>::new() });
    let Ok(current_exe) = std::env::current_exe() else {
        return failed();
    };
    let Some(engine_dir) = current_exe.parent() else {
        return failed();
    };
    let Some(runtime_dir) = engine_dir.parent() else {
        return failed();
    };
    let Some(app_dir) = runtime_dir.parent() else {
        return failed();
    };
    let target = app_dir.join("SweepTweak.Desktop.exe");
    if !target.is_file() {
        return failed();
    }
    let (Some(desktop), Some(programs)) = (desktop_directory(), programs_directory()) else {
        return failed();
    };
    let destinations = vec![
        desktop.join("SweepTweak.lnk"),
        programs.join("SweepTweak.lnk"),
    ];
    let favicon = runtime_dir.join("web").join("favicon.ico");
    let icon = if favicon.is_file() {
        favicon
    } else {
        system_root().join("System32").join("cleanmgr.exe")
    };
    let created = create_shortcuts_with_wsh(
        &destinations,
        &target,
        app_dir,
        &icon,
        "SweepTweak — очистка Windows от временных файлов и кэшей",
    );
    json!({ "ok": created.len() >= 2, "created": created })
}

pub fn invoke_orphan_cleanup(data_dir: &Path) -> Value {
    let items = orphan_uninstallers();
    if items.is_empty() { return json!({ "ok": true, "deleted": 0 }); }
    if !crate::util::is_admin() { return json!({ "ok": false, "error": "admin_required" }); }
    let backup = data_dir.join("backup").join(format!("orphans-{}", crate::util::now_local().format("%Y%m%d-%H%M%S")));
    let _ = std::fs::create_dir_all(&backup);
    let mut deleted = 0i64;
    let mut failed = 0i64;
    for it in &items {
        let Some(reg_path) = it["RegistryPath"].as_str() else { failed += 1; continue; };
        let safe: String = reg_path.chars().map(|c| if "\\/:*?\"<>|".contains(c) { '_' } else { c }).collect();
        let file = backup.join(format!("{safe}.reg"));
        let exported = crate::util::cmd("reg.exe").args(["export", reg_path, file.to_string_lossy().as_ref(), "/y"]).output();
        if !exported.map(|o| o.status.success()).unwrap_or(false) { failed += 1; continue; }
        let deleted_ok = crate::util::cmd("reg.exe").args(["delete", reg_path, "/f"]).output().map(|o| o.status.success()).unwrap_or(false);
        if deleted_ok { deleted += 1; } else { failed += 1; }
    }
    json!({ "ok": true, "deleted": deleted, "failed": failed, "backup": backup.to_string_lossy() })
}

pub fn invoke_driver_cleanup(_data_dir: &Path) -> Value {
    if !crate::util::is_admin() { return json!({ "ok": false, "error": "admin_required" }); }
    let items = orphan_drivers();
    let mut deleted = 0i64;
    let mut failed = 0i64;
    for it in &items {
        let Some(driver) = it["Driver"].as_str() else { failed += 1; continue; };
        let ok = crate::util::cmd("pnputil.exe").args(["/delete-driver", driver, "/uninstall", "/force"]).output().map(|o| o.status.success()).unwrap_or(false);
        if ok { deleted += 1; } else { failed += 1; }
    }
    json!({ "ok": true, "deleted": deleted, "failed": failed })
}
