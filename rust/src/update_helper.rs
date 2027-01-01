use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::thread::sleep;
use std::time::{Duration, Instant};

fn log_to(path: &Path, message: &str) {
    if let Some(parent) = path.parent() { let _ = fs::create_dir_all(parent); }
    if let Ok(mut f) = fs::OpenOptions::new().create(true).append(true).open(path) {
        let _ = writeln!(f, "{} {}", chrono::Local::now().format("%Y-%m-%d %H:%M:%S"), message);
    }
}

#[cfg(windows)]
fn wait_for_exit(pid: u32) {
    if pid == 0 { return; }
    #[link(name = "kernel32")]
    extern "system" {
        fn OpenProcess(access: u32, inherit: i32, pid: u32) -> *mut core::ffi::c_void;
        fn WaitForSingleObject(handle: *mut core::ffi::c_void, ms: u32) -> u32;
        fn CloseHandle(handle: *mut core::ffi::c_void) -> i32;
    }
    const SYNCHRONIZE: u32 = 0x0010_0000;
    let handle = unsafe { OpenProcess(SYNCHRONIZE, 0, pid) };
    if handle.is_null() { return; }
    let deadline = Instant::now() + Duration::from_secs(60);
    loop {
        let rc = unsafe { WaitForSingleObject(handle, 200) };
        if rc == 0 { break; }
        if Instant::now() > deadline { break; }
    }
    unsafe { CloseHandle(handle); }
}
#[cfg(not(windows))]
fn wait_for_exit(_pid: u32) {}

fn all_files(root: &Path) -> Vec<PathBuf> {
    let mut out = Vec::new();
    let mut stack = vec![root.to_path_buf()];
    while let Some(dir) = stack.pop() {
        let Ok(rd) = fs::read_dir(&dir) else { continue; };
        for e in rd.flatten() {
            let p = e.path();
            let Ok(m) = fs::symlink_metadata(&p) else { continue; };
            if m.file_type().is_symlink() { continue; }
            if m.is_dir() { stack.push(p); } else if m.is_file() { out.push(p.clone()); }
        }
    }
    out.sort();
    out
}

fn remove_pending(updates_root: &Path, package: &Path) {
    let _ = fs::remove_file(updates_root.join("pending.json"));
    if package.parent().map(|p| p == updates_root).unwrap_or(false) {
        let _ = fs::remove_dir_all(package);
    }
}

fn spawn_app(app_dir: &Path, exe_name: &str) -> bool {
    let exe = app_dir.join(exe_name);
    if !exe.is_file() { return false; }
    crate::util::cmd(&exe).current_dir(app_dir).spawn().is_ok()
}

fn set_medium_integrity(app_dir: &Path, log: &Path) {
    let root = std::env::var("SystemRoot").unwrap_or_else(|_| "C:\\Windows".into());
    let p = Path::new(&root).join("System32").join("icacls.exe");
    let exe = if p.exists() { p } else { PathBuf::from("icacls.exe") };
    let out = crate::util::cmd(exe).arg(app_dir).args(["/setintegritylevel", "(OI)(CI)Medium", "/T"]).output();
    match out {
        Ok(o) if o.status.success() => log_to(log, "integrity labels set to Medium"),
        Ok(o) => log_to(log, &format!("integrity labels not changed; icacls exit={}", o.status.code().unwrap_or(-1))),
        Err(e) => log_to(log, &format!("integrity step failed: {e}")),
    }
}

fn prune_backups(backup_parent: &Path) {
    let Ok(rd) = fs::read_dir(backup_parent) else { return; };
    let mut dirs: Vec<(std::time::SystemTime, PathBuf)> = Vec::new();
    for e in rd.flatten() {
        let n = e.file_name().to_string_lossy().to_string();
        if n.starts_with("update-desktop-") && e.path().is_dir() {
            if let Ok(t) = e.metadata().and_then(|m| m.modified()) { dirs.push((t, e.path())); }
        }
    }
    dirs.sort_by(|a, b| b.0.cmp(&a.0));
    for (_, p) in dirs.into_iter().skip(2) { let _ = fs::remove_dir_all(p); }
}

pub fn run(parent_pid: u32, package: &Path, app_dir: &Path, data_dir: &Path, log_path: &Path, exe_name: &str) -> i32 {
    log_to(log_path, &format!("native update helper started; parent={parent_pid}; package={}", package.display()));
    wait_for_exit(parent_pid);
    sleep(Duration::from_millis(700));
    if !package.join(exe_name).is_file() {
        log_to(log_path, "package does not contain SweepTweak.Desktop.exe");
        remove_pending(&data_dir.join("updates"), package);
        spawn_app(app_dir, exe_name);
        return 1;
    }
    if !package.join("runtime").join("engine").join("SweepTweak.Engine.exe").is_file() {
        log_to(log_path, "package does not contain native runtime");
        remove_pending(&data_dir.join("updates"), package);
        spawn_app(app_dir, exe_name);
        return 1;
    }

    let files = all_files(package);
    if files.is_empty() {
        log_to(log_path, "package has no files");
        remove_pending(&data_dir.join("updates"), package);
        spawn_app(app_dir, exe_name);
        return 1;
    }
    let stamp = chrono::Local::now().format("%Y%m%d-%H%M%S").to_string();
    let backup_root = data_dir.join("backup").join(format!("update-desktop-{stamp}-{}", &crate::util::random_token()[..6]));
    let _ = fs::create_dir_all(&backup_root);
    let mut backup_rels: Vec<PathBuf> = Vec::new();
    let mut created_rels: Vec<PathBuf> = Vec::new();
    let mut copied = 0usize;
    let mut failure: Option<String> = None;

    for file in &files {
        let Ok(rel) = file.strip_prefix(package) else { continue; };
        let rel_text = rel.to_string_lossy().replace('\\', "/");
        let low = rel_text.to_ascii_lowercase();
        if low.starts_with("data/") || low.starts_with("logs/") || low == "data-dir.txt" || low == "desktop.log" || low == "preview.log" { continue; }
        let dest = app_dir.join(rel);
        if let Some(parent) = dest.parent() { if fs::create_dir_all(parent).is_err() { failure = Some(format!("could not create dir: {}", parent.display())); break; } }
        if dest.is_file() {
            let b = backup_root.join(rel);
            if let Some(parent) = b.parent() { let _ = fs::create_dir_all(parent); }
            if fs::copy(&dest, &b).is_err() { failure = Some(format!("could not backup: {}", rel.display())); break; }
            backup_rels.push(rel.to_path_buf());
        } else if !dest.exists() {
            created_rels.push(rel.to_path_buf());
        }
        let mut ok = false;
        for _ in 0..20 {
            if fs::copy(file, &dest).is_ok() { ok = true; break; }
            sleep(Duration::from_millis(300));
        }
        if !ok { failure = Some(format!("could not replace file: {}", rel.display())); break; }
        copied += 1;
    }

    if let Some(reason) = failure {
        log_to(log_path, &format!("copy failed: {reason}"));
        log_to(log_path, "rolling back update...");
        let mut restored = 0usize; let mut rollback_errors = 0usize;
        for rel in &backup_rels {
            let from = backup_root.join(rel); let to = app_dir.join(rel);
            if fs::copy(&from, &to).is_ok() { restored += 1; } else { rollback_errors += 1; }
        }
        for rel in &created_rels { if let Err(e) = fs::remove_file(app_dir.join(rel)) { if e.kind() != std::io::ErrorKind::NotFound { rollback_errors += 1; } } }
        log_to(log_path, &format!("rollback finished; restored={restored}; rollbackErrors={rollback_errors}"));
        let updates_root = data_dir.join("updates");
        remove_pending(&updates_root, package);
        if spawn_app(app_dir, exe_name) { log_to(log_path, "old version relaunched after rollback"); }
        return 1;
    }

    log_to(log_path, &format!("copied {copied} files; backup={}", backup_root.display()));
    set_medium_integrity(app_dir, log_path);
    let exe = app_dir.join(exe_name);
    if !exe.is_file() { log_to(log_path, "updated exe is missing"); return 1; }
    let updates_root = data_dir.join("updates");
    remove_pending(&updates_root, package);
    prune_backups(&data_dir.join("backup"));
    match crate::util::cmd(&exe).current_dir(app_dir).spawn() {
        Ok(_) => { log_to(log_path, "desktop relaunched"); 0 }
        Err(e) => { log_to(log_path, &format!("relaunch failed: {e}")); 1 }
    }
}
