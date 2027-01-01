use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use winreg::enums::*;
use winreg::RegKey;

const ROOTS: [(&str, &str); 3] = [
    ("HKLM", "SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall"),
    ("HKLM", "SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall"),
    ("HKCU", "SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall"),
];

fn path_id(hive: &str, key: &str) -> String {
    let mut h = Sha256::new();
    h.update(format!("{hive}\\{key}").to_ascii_lowercase().as_bytes());
    h.finalize().iter().take(8).map(|b| format!("{b:02x}")).collect()
}

fn reg_string(k: &RegKey, name: &str) -> String {
    k.get_value::<String, _>(name).unwrap_or_default()
}

fn reg_i64(k: &RegKey, name: &str) -> i64 {
    k.get_value::<u32, _>(name).map(|x| x as i64).unwrap_or(0)
}

fn read_programs() -> Vec<(String, Value, String)> {
    let mut out: Vec<(String, Value, String)> = Vec::new();
    for (hive, root_path) in ROOTS {
        let hk = if hive == "HKLM" { RegKey::predef(HKEY_LOCAL_MACHINE) } else { RegKey::predef(HKEY_CURRENT_USER) };
        let Ok(root) = hk.open_subkey(root_path) else { continue; };
        for name in root.enum_keys().flatten() {
            let Ok(k) = root.open_subkey(&name) else { continue; };
            let display = reg_string(&k, "DisplayName");
            if display.trim().is_empty() { continue; }
            if reg_i64(&k, "SystemComponent") == 1 { continue; }
            if !reg_string(&k, "ParentKeyName").is_empty() { continue; }
            if reg_i64(&k, "NoRemove") == 1 { continue; }
            let release = reg_string(&k, "ReleaseType").to_ascii_lowercase();
            if release.contains("update") || release.contains("hotfix") || release.contains("security") { continue; }
            let low = display.to_ascii_lowercase();
            if low == "sweeptweak" || low.starts_with("kb") || low.starts_with("security update") || low.starts_with("update for") || low.starts_with("hotfix") { continue; }
            let u = reg_string(&k, "UninstallString");
            let qu = reg_string(&k, "QuietUninstallString");
            if u.trim().is_empty() && qu.trim().is_empty() { continue; }
            let registry_path = format!("{hive}\\{root_path}\\{name}");
            let id = path_id(hive, &format!("{root_path}\\{name}"));
            let value = json!({
                "id": id, "name": display.trim(), "publisher": reg_string(&k, "Publisher"),
                "version": reg_string(&k, "DisplayVersion"),
                "sizeBytes": reg_i64(&k, "EstimatedSize") * 1024,
            });
            out.push((id, value, registry_path));
        }
    }
    out.sort_by(|a, b| a.1["name"].as_str().unwrap_or("").to_lowercase().cmp(&b.1["name"].as_str().unwrap_or("").to_lowercase()));
    out
}

pub fn list_programs() -> Vec<Value> { read_programs().into_iter().map(|x| x.1).collect() }

fn lookup_command(registry_path: &str) -> Option<String> {
    let (hive, rest) = registry_path.split_once('\\')?;
    let hk = if hive.eq_ignore_ascii_case("HKLM") { RegKey::predef(HKEY_LOCAL_MACHINE) } else { RegKey::predef(HKEY_CURRENT_USER) };
    let k = hk.open_subkey(rest).ok()?;
    let q = reg_string(&k, "QuietUninstallString");
    if !q.trim().is_empty() { return Some(q); }
    let u = reg_string(&k, "UninstallString");
    if u.trim().is_empty() { None } else { Some(u) }
}

pub fn uninstall_ids(ids: &[String]) -> Vec<Value> {
    let all = read_programs();
    let mut by_id: HashMap<&str, &str> = HashMap::new();
    for (id, _, reg) in &all { by_id.insert(id.as_str(), reg.as_str()); }
    let mut out = Vec::new();
    for id in ids {
        let Some(reg) = by_id.get(id.as_str()) else { continue; };
        let name = all.iter().find(|x| &x.0 == id).map(|x| x.1["name"].as_str().unwrap_or("").to_string()).unwrap_or_default();
        let Some(cmd) = lookup_command(reg) else {
            out.push(json!({ "id": id, "name": name, "status": "error", "exitCode": -1, "stillInstalled": true }));
            continue;
        };
        let result = crate::util::cmd("cmd.exe").args(["/D", "/S", "/C", &cmd]).output();
        let (code, status) = match result {
            Ok(o) if o.status.success() => (o.status.code().unwrap_or(0), "ok"),
            Ok(o) => (o.status.code().unwrap_or(-1), "error"),
            Err(_) => (-1, "error"),
        };
        let still = read_programs().iter().any(|x| &x.0 == id);
        out.push(json!({ "id": id, "name": name, "status": status, "exitCode": code, "stillInstalled": still }));
    }
    out
}
