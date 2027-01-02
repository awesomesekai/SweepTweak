use crate::jobs::path_size;
use crate::state;
use crate::util;
use chrono::TimeZone;
use rayon::prelude::*;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

fn wmic(class: &str, props: &str) -> HashMap<String, String> {
    let Ok(out) = crate::util::cmd("wmic.exe").args(["path", class, "get", props, "/value"]).output() else { return HashMap::new(); };
    let text = crate::util::decode_oem(&out.stdout);
    let mut map = HashMap::new();
    for line in text.lines() {
        if let Some((k, v)) = line.trim().split_once('=') { map.insert(k.trim().to_string(), v.trim().to_string()); }
    }
    map
}

pub fn health() -> Value {
    let os = wmic("Win32_OperatingSystem", "LastBootUpTime,FreePhysicalMemory,TotalVisibleMemorySize,Caption");
    let uptime_text = format_uptime(&os.get("LastBootUpTime").cloned().unwrap_or_default());
    let free_kb: f64 = os.get("FreePhysicalMemory").and_then(|x| x.parse().ok()).unwrap_or(0.0);
    let total_kb: f64 = os.get("TotalVisibleMemorySize").and_then(|x| x.parse().ok()).unwrap_or(0.0);
    let drives = state::drive_list();
    let mut problems: Vec<String> = Vec::new();
    let mut disks = Vec::new();
    for d in &drives {
        let pct = if d.total > 0 { d.free as f64 / d.total as f64 * 100.0 } else { 0.0 };
        if pct < 10.0 { problems.push(format!("{}: свободно {}", d.drive, util::format_bytes(d.free as f64))); }
        disks.push(json!({
            "drive": d.drive, "free": d.free, "total": d.total,
            "freeText": util::format_bytes(d.free as f64), "totalText": util::format_bytes(d.total as f64),
            "pct": pct,
        }));
    }
    let os_name = os.get("Caption").cloned().unwrap_or_default().replace("Microsoft ", "");
    let hklm = winreg::RegKey::predef(winreg::enums::HKEY_LOCAL_MACHINE);
    let pending_reboot = hklm.open_subkey("SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Component Based Servicing\\RebootPending").is_ok()
        || hklm.open_subkey("SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\WindowsUpdate\\Auto Update\\RebootRequired").is_ok();
    let pending_text = if pending_reboot { "Требуется перезагрузка" } else { "" };
    if pending_reboot { problems.push("Требуется перезагрузка Windows".into()); }
    json!({
        "os": os_name, "uptime": uptime_text,
        "ramFree": format!("{} / {}", util::format_bytes(free_kb * 1024.0), util::format_bytes(total_kb * 1024.0)),
        "disks": disks, "diskHealth": "OK", "restorePoints": -1, "lastRestore": "",
        "pendingReboot": pending_text, "defender": "", "problems": problems, "ok": problems.is_empty(),
    })
}

fn format_uptime(last_boot: &str) -> String {
    // WMIC DMTF time: yyyymmddHHMMSS.mmmmmm+UUU
    if last_boot.len() < 14 { return String::new(); }
    let parse = |a: usize, b: usize| last_boot.get(a..b).and_then(|s| s.parse::<i32>().ok()).unwrap_or(0);
    let (y, mo, d, h, mi, s) = (parse(0,4), parse(4,6), parse(6,8), parse(8,10), parse(10,12), parse(12,14));
    if y < 2000 { return String::new(); }
    let boot = chrono::Local.with_ymd_and_hms(y, mo as u32, d as u32, h as u32, mi as u32, s as u32).single();
    let Some(boot) = boot else { return String::new(); };
    let now = chrono::Local::now();
    let sec = (now - boot).num_seconds().max(0);
    let days = sec / 86400;
    let hours = (sec % 86400) / 3600;
    format!("{} д {} ч", days, hours)
}

fn is_reparse(p: &Path) -> bool {
    #[cfg(windows)] {
        use std::os::windows::fs::MetadataExt;
        fs::symlink_metadata(p).map(|m| (m.file_attributes() & 0x400) != 0).unwrap_or(false)
    }
    #[cfg(not(windows))] { let _ = p; false }
}

fn dirs_in(p: &Path) -> Vec<PathBuf> {
    let Ok(rd) = fs::read_dir(p) else { return Vec::new(); };
    rd.flatten().filter_map(|e| {
        let path = e.path();
        let meta = fs::symlink_metadata(&path).ok()?;
        (meta.is_dir() && !is_reparse(&path)).then_some(path)
    }).collect()
}

pub fn top_folders(top: usize) -> Vec<Value> {
    let mut roots: Vec<PathBuf> = Vec::new();
    for k in ["USERPROFILE", "ProgramData"] {
        if let Ok(v) = std::env::var(k) { if !v.is_empty() { roots.push(PathBuf::from(v)); } }
    }
    for d in state::drive_list() { roots.push(PathBuf::from(format!("{}\\", d.drive))); }
    roots.sort(); roots.dedup();
    let mut dirs: Vec<PathBuf> = Vec::new();
    for root in &roots { dirs.extend(dirs_in(root)); }
    dirs.sort(); dirs.dedup();
    let mut rows: Vec<(String, i64)> = dirs.par_iter().filter_map(|dir| {
        let sz = path_size(dir);
        if sz > 0 { Some((dir.to_string_lossy().to_string(), sz)) } else { None }
    }).collect();
    rows.sort_by(|a, b| b.1.cmp(&a.1));
    rows.truncate(top);
    rows.into_iter().map(|(p, b)| json!({ "Path": p, "Bytes": b, "Text": util::format_bytes(b as f64) })).collect()
}

fn walk_big(dir: &Path, min: u64, out: &mut Vec<(String, u64)>) {
    let Ok(rd) = fs::read_dir(dir) else { return; };
    for e in rd.flatten() {
        let p = e.path();
        let Ok(m) = fs::symlink_metadata(&p) else { continue; };
        if is_reparse(&p) { continue; }
        if m.is_dir() { walk_big(&p, min, out); }
        else if m.len() >= min { out.push((p.to_string_lossy().to_string(), m.len())); }
    }
}

pub fn big_files(data_dir: &Path, min_gb: f64) -> Vec<Value> {
    let min = (min_gb.max(0.01) * 1024.0 * 1024.0 * 1024.0) as u64;
    let mut roots: Vec<PathBuf> = Vec::new();
    if let Ok(v) = std::env::var("USERPROFILE") { roots.push(PathBuf::from(v)); }
    if let Ok(v) = std::env::var("ProgramData") { roots.push(PathBuf::from(v)); }
    let mut tasks: Vec<PathBuf> = Vec::new();
    let mut found: Vec<(String, u64)> = Vec::new();
    for root in &roots {
        let Ok(entries) = fs::read_dir(root) else { continue; };
        for e in entries.flatten() {
            let p = e.path();
            let Ok(m) = fs::symlink_metadata(&p) else { continue; };
            if is_reparse(&p) { continue; }
            if m.is_dir() { tasks.push(p); }
            else if m.len() >= min { found.push((p.to_string_lossy().to_string(), m.len())); }
        }
    }
    tasks.sort(); tasks.dedup();
    let chunks: Vec<Vec<(String, u64)>> = tasks.par_iter().map(|dir| {
        let mut local = Vec::new();
        walk_big(dir, min, &mut local);
        local
    }).collect();
    for chunk in chunks { found.extend(chunk); }
    found.sort_by(|a, b| b.1.cmp(&a.1));
    found.truncate(60);
    let paths: Vec<String> = found.iter().map(|x| x.0.clone()).collect();
    let _ = fs::write(data_dir.join("bigfiles-allowed.json"), serde_json::to_string(&paths).unwrap_or_else(|_| "[]".into()));
    found.into_iter().map(|(p, b)| json!({ "Path": p, "Bytes": b, "Text": util::format_bytes(b as f64) })).collect()
}

fn run_capture(exe: &str, args: &[&str]) -> (bool, String) {
    let root = std::env::var("SystemRoot").unwrap_or_else(|_| "C:\\Windows".into());
    let p = Path::new(&root).join("System32").join(exe);
    let exe = if p.exists() { p } else { PathBuf::from(exe) };
    match crate::util::cmd(exe).args(args).output() {
        Ok(o) => (o.status.success(), format!("{}{}", String::from_utf8_lossy(&o.stdout), String::from_utf8_lossy(&o.stderr)).trim().to_string()),
        Err(e) => (false, e.to_string()),
    }
}

pub fn run_action(action: &str, data_dir: &Path) -> Value {
    if action == "orphans" { return crate::legacy_tools::invoke_orphan_cleanup(data_dir); }
    if action == "drivers" { return crate::legacy_tools::invoke_driver_cleanup(data_dir); }
    let ok = match action {
        "dns" => run_capture("ipconfig.exe", &["/flushdns"]).0,
        "dism" => run_capture("dism.exe", &["/Online", "/Cleanup-Image", "/StartComponentCleanup", "/ResetBase"]).0,
        "sfc" => {
            let (a, _) = run_capture("sfc.exe", &["/scannow"]);
            let (b, _) = run_capture("dism.exe", &["/Online", "/Cleanup-Image", "/RestoreHealth"]);
            a && b
        }
        "netreset" => {
            let (a, _) = run_capture("netsh.exe", &["winsock", "reset"]);
            let (b, _) = run_capture("netsh.exe", &["int", "ip", "reset"]);
            a && b
        }
        "hibernate" => run_capture("powercfg.exe", &["/h", "off"]).0,
        "vss_old" => run_capture("vssadmin.exe", &["delete", "shadows", "/for=C:", "/oldest", "/quiet"]).0,
        "eventlogs" => {
            let (_, list) = run_capture("wevtutil.exe", &["el"]);
            let mut all_ok = true;
            for log in list.lines().take(5) {
                if !run_capture("wevtutil.exe", &["cl", log.trim()]).0 { all_ok = false; }
            }
            all_ok
        }
        "recycle" => { let _ = crate::jobs::clear_recycle_bin_pub(); true }
        _ => return json!({ "ok": false, "error": "unknown_action" }),
    };
    json!({ "ok": ok, "action": action })
}

#[cfg(windows)]
fn recycle_one(path: &str) -> bool {
    #[repr(C)]
    struct ShFileOp {
        hwnd: *mut core::ffi::c_void,
        w_func: u32,
        p_from: *const u16,
        p_to: *mut u16,
        f_flags: u16,
        any_aborted: i32,
        name_mappings: *mut core::ffi::c_void,
        progress_title: *const u16,
    }
    #[link(name = "shell32")]
    extern "system" { fn SHFileOperationW(op: *mut ShFileOp) -> i32; }
    use std::os::windows::ffi::OsStrExt;
    let mut wide: Vec<u16> = std::ffi::OsStr::new(path).encode_wide().collect();
    if wide.contains(&0) { return false; }
    wide.push(0); wide.push(0);
    let mut op = ShFileOp {
        hwnd: std::ptr::null_mut(), w_func: 3, p_from: wide.as_ptr(), p_to: std::ptr::null_mut(),
        f_flags: 0x40 | 0x10 | 0x4 | 0x400, any_aborted: 0, name_mappings: std::ptr::null_mut(), progress_title: std::ptr::null(),
    };
    let rc = unsafe { SHFileOperationW(&mut op) };
    rc == 0 && op.any_aborted == 0
}
#[cfg(not(windows))]
fn recycle_one(_path: &str) -> bool { false }

pub fn delete_files(data_dir: &Path, requested: &[String]) -> Value {
    let allowed_file = data_dir.join("bigfiles-allowed.json");
    let mut allowed: Vec<String> = fs::read_to_string(&allowed_file).ok()
        .and_then(|t| serde_json::from_str::<Vec<String>>(&t).ok()).unwrap_or_default();
    let mut deleted = 0i64;
    let mut skipped = 0i64;
    let mut freed = 0i64;
    for path in requested {
        let full = match fs::canonicalize(path) { Ok(p) => p, Err(_) => { skipped += 1; continue; } };
        let fs_full = full.to_string_lossy().to_string();
        if !allowed.iter().any(|a| a.eq_ignore_ascii_case(&fs_full)) { skipped += 1; continue; }
        let meta = match fs::metadata(&full) { Ok(m) if m.is_file() => m, _ => { skipped += 1; continue; } };
        let size = meta.len() as i64;
        if !recycle_one(&fs_full) { skipped += 1; continue; }
        deleted += 1;
        freed += size;
        allowed.retain(|a| !a.eq_ignore_ascii_case(&fs_full));
    }
    let _ = fs::write(&allowed_file, serde_json::to_string(&allowed).unwrap_or_else(|_| "[]".into()));
    json!({ "ok": deleted > 0, "deleted": deleted, "skipped": skipped, "freed": freed, "freedText": util::format_bytes(freed as f64) })
}
