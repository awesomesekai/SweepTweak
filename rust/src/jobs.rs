use crate::data::{self, Target};
use crate::state;
use crate::util;
use crate::App;
use rayon::prelude::*;
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;

fn update(job: &Arc<Mutex<Value>>, f: impl FnOnce(&mut Value)) {
    let mut s = job.lock().unwrap();
    f(&mut s);
}

pub fn start(app: &Arc<App>, op: &str, payload: &Value) -> String {
    let id = util::random_token();
    let initial = json!({
        "id": id, "finished": false, "phase": op, "done": 0, "total": 0,
        "current": "", "freed": 0, "freedText": "0 Б", "error": "",
        "items": Value::Null, "result": Value::Null, "live": Value::Null
    });
    let job = Arc::new(Mutex::new(initial));
    app.jobs.lock().unwrap().insert(id.clone(), Arc::clone(&job));
    let a = Arc::clone(app);
    let op2 = op.to_string();
    let payload2 = payload.clone();
    thread::spawn(move || {
        let outcome = run_job(&a, &job, &op2, &payload2);
        let mut s = job.lock().unwrap();
        match outcome {
            Ok(v) => { s["result"] = v; }
            Err(e) => { s["error"] = Value::String(e); }
        }
        s["finished"] = Value::Bool(true);
    });
    id
}

fn run_job(app: &Arc<App>, job: &Arc<Mutex<Value>>, op: &str, payload: &Value) -> Result<Value, String> {
    match op {
        "scan" => job_scan(app, job, payload),
        "clean" => job_clean(app, job, payload),
        "disk-optimize" => job_disk_optimize(job, payload),
        "speedtest" => crate::speed::run(app, job),
        "health" => Ok(crate::maintenance::health()),
        "topfolders" => Ok(serde_json::Value::Array(crate::maintenance::top_folders(25))),
        "bigfiles" => {
            let min = payload.get("minGb").and_then(Value::as_f64).unwrap_or(1.0);
            Ok(serde_json::Value::Array(crate::maintenance::big_files(&app.data_dir, min)))
        }
        "action" => {
            let id = payload.get("actionId").and_then(Value::as_str).unwrap_or("");
            Ok(crate::maintenance::run_action(id, &app.data_dir))
        }
        "programs" => Ok(Value::Array(crate::programs::list_programs())),
        "uninstall" => {
            let ids: Vec<String> = payload.get("ids").and_then(Value::as_array).into_iter().flatten().filter_map(Value::as_str).map(str::to_string).collect();
            Ok(Value::Array(crate::programs::uninstall_ids(&ids)))
        }
        "av-file" => crate::av::scan_file(&app.data_dir, payload.get("path").and_then(Value::as_str).unwrap_or("")),
        "av-folder" => crate::av::scan_folder(&app.data_dir, payload.get("path").and_then(Value::as_str).unwrap_or("")),
        "av-url" => crate::av::scan_url(&app.data_dir, payload.get("url").and_then(Value::as_str).unwrap_or("")),
        "orphans" => Ok(Value::Array(crate::legacy_tools::orphan_uninstallers())),
        "drivers" => Ok(Value::Array(crate::legacy_tools::orphan_drivers())),
        _ => Err(format!("Unknown operation: {op}")),
    }
}

fn job_disk_optimize(job: &Arc<Mutex<Value>>, payload: &Value) -> Result<Value, String> {
    let drive = payload.get("drive").and_then(Value::as_str).unwrap_or("").trim().to_ascii_uppercase();
    if drive.len() != 2 || !drive.ends_with(':') || !drive.as_bytes()[0].is_ascii_uppercase() {
        return Err("invalid_drive".into());
    }
    let known = state::drive_list().iter().any(|d| d.drive.eq_ignore_ascii_case(&drive));
    if !known { return Err("drive_unavailable".into()); }
    update(job, |s| { s["phase"] = json!("disk-optimize"); s["total"] = json!(1); s["done"] = json!(0); s["current"] = json!(format!("{drive}")); });
    let system_root = std::env::var("SystemRoot").unwrap_or_else(|_| "C:\\Windows".into());
    let defrag = Path::new(&system_root).join("System32").join("defrag.exe");
    let exe = if defrag.exists() { defrag } else { PathBuf::from("defrag.exe") };
    let output = crate::util::cmd(exe)
        .args([drive.as_str(), "/O", "/U", "/V"])
        .output()
        .map_err(|e| format!("defrag_start_failed: {e}"))?;
    let exit_code = output.status.code().unwrap_or(-1);
    let mut text = util::decode_oem(&output.stdout);
    if !output.stderr.is_empty() {
        if !text.is_empty() { text.push('\n'); }
        text.push_str(&util::decode_oem(&output.stderr));
    }
    let text = text.trim().to_string();
    update(job, |s| {
        s["done"] = json!(1);
        s["current"] = json!(drive);
    });
    Ok(json!({ "ok": output.status.success(), "drive": drive, "exitCode": exit_code, "output": text }))
}

fn selected_targets(payload: &Value) -> Vec<&'static Target> {
    let ids: Vec<&str> = payload.get("ids").and_then(Value::as_array).into_iter().flatten().filter_map(Value::as_str).collect();
    data::catalog().iter().filter(|t| ids.is_empty() || ids.contains(&t.id.as_str())).collect()
}

fn env_token(name: &str) -> String {
    let n = name.to_ascii_lowercase();
    let v = match n.as_str() {
        "temp" => std::env::var("TEMP").or_else(|_| std::env::var("TMP")).unwrap_or_default(),
        "la" => std::env::var("LOCALAPPDATA").unwrap_or_default(),
        "ra" => std::env::var("APPDATA").unwrap_or_default(),
        "up" => std::env::var("USERPROFILE").unwrap_or_default(),
        "pd" => std::env::var("ProgramData").unwrap_or_default(),
        "sr" => std::env::var("SystemRoot").unwrap_or_default(),
        "sd" => state::system_drive(),
        "pf" => std::env::var("ProgramFiles").unwrap_or_default(),
        "pf86" => std::env::var("ProgramFiles(x86)").unwrap_or_default(),
        _ => String::new(),
    };
    if !v.is_empty() { return v; }
    std::env::var(name).unwrap_or_default()
}

pub fn expand_tokens(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let mut rest = input;
    while let Some(i) = rest.find('%') {
        out.push_str(&rest[..i]);
        let after = &rest[i + 1..];
        if let Some(j) = after.find('%') {
            let name = &after[..j];
            let val = env_token(name);
            if !val.is_empty() { out.push_str(&val); } else { out.push('%'); out.push_str(name); out.push('%'); }
            rest = &after[j + 1..];
        } else { out.push_str(&rest[i..]); rest = ""; break; }
    }
    out.push_str(rest);
    out
}

fn wildcard_match(pattern: &str, text: &str) -> bool {
    let p: Vec<char> = pattern.to_lowercase().chars().collect();
    let t: Vec<char> = text.to_lowercase().chars().collect();
    let (mut pi, mut ti) = (0usize, 0usize);
    let mut star: Option<usize> = None;
    let mut mark = 0usize;
    while ti < t.len() {
        if pi < p.len() && (p[pi] == '?' || p[pi] == t[ti]) { pi += 1; ti += 1; }
        else if pi < p.len() && p[pi] == '*' { star = Some(pi); mark = ti; pi += 1; }
        else if let Some(sp) = star { pi = sp + 1; mark += 1; ti = mark; }
        else { return false; }
    }
    while pi < p.len() && p[pi] == '*' { pi += 1; }
    pi == p.len()
}

fn expand_glob(pattern: &str) -> Vec<PathBuf> {
    if !pattern.contains('*') && !pattern.contains('?') {
        let p = PathBuf::from(pattern);
        return if fs::symlink_metadata(&p).is_ok() { vec![p] } else { Vec::new() };
    }
    let path = Path::new(pattern);
    let parent = path.parent().map(|x| x.to_string_lossy().to_string()).unwrap_or_default();
    let Some(name_os) = path.file_name() else { return Vec::new(); };
    let name = name_os.to_string_lossy().to_string();
    let bases: Vec<PathBuf> = if parent.contains('*') || parent.contains('?') {
        expand_glob(&parent)
    } else if fs::metadata(&parent).is_ok() { vec![PathBuf::from(parent)] } else { return Vec::new(); };
    let mut out = Vec::new();
    for base in bases {
        let Ok(rd) = fs::read_dir(&base) else { continue; };
        for e in rd.flatten() {
            let n = e.file_name().to_string_lossy().to_string();
            if wildcard_match(&name, &n) { out.push(e.path()); }
        }
    }
    out
}

pub fn resolve_target(t: &Target) -> Vec<PathBuf> {
    let mut result = Vec::new();
    for raw in &t.paths {
        if raw == "@drives" {
            for d in state::drive_list() {
                let p = PathBuf::from(format!("{}\\$Recycle.Bin", d.drive));
                if fs::symlink_metadata(&p).is_ok() { result.push(p); }
            }
            continue;
        }
        let p = expand_tokens(raw);
        if t.kind == "glob" {
            result.extend(expand_glob(&p));
        } else if fs::symlink_metadata(&p).is_ok() {
            result.push(PathBuf::from(p));
        }
    }
    result.sort_by(|a, b| a.to_string_lossy().to_lowercase().cmp(&b.to_string_lossy().to_lowercase()));
    result.dedup_by(|a, b| a.to_string_lossy().eq_ignore_ascii_case(&b.to_string_lossy()));
    result
}

#[cfg(windows)]
fn is_reparse(meta: &fs::Metadata) -> bool {
    use std::os::windows::fs::MetadataExt;
    (meta.file_attributes() & 0x400) != 0
}
#[cfg(not(windows))]
fn is_reparse(_meta: &fs::Metadata) -> bool { false }

pub fn path_size(path: &Path) -> i64 {
    let Ok(meta) = fs::symlink_metadata(path) else { return 0; };
    if is_reparse(&meta) { return 0; }
    if meta.is_file() { return meta.len() as i64; }
    if !meta.is_dir() { return 0; }
    let mut total = 0i64;
    if let Ok(rd) = fs::read_dir(path) {
        for e in rd.flatten() {
            total += path_size(&e.path());
        }
    }
    total
}

fn clear_readonly(path: &Path) {
    if let Ok(m) = fs::metadata(path) {
        let mut perms = m.permissions();
        if perms.readonly() { perms.set_readonly(false); let _ = fs::set_permissions(path, perms); }
    }
}

fn remove_tree_contents(path: &Path) -> i64 {
    let Ok(meta) = fs::symlink_metadata(path) else { return 0; };
    if is_reparse(&meta) { return 0; }
    if !meta.is_dir() {
        clear_readonly(path);
        return if fs::remove_file(path).is_ok() { 0 } else { 1 };
    }
    let mut errors = 0i64;
    if let Ok(rd) = fs::read_dir(path) {
        for e in rd.flatten() {
            let p = e.path();
            let Ok(m) = fs::symlink_metadata(&p) else { errors += 1; continue; };
            if is_reparse(&m) { continue; }
            if m.is_dir() {
                errors += remove_tree_contents(&p);
                let _ = fs::remove_dir(&p);
            } else {
                clear_readonly(&p);
                if fs::remove_file(&p).is_err() { errors += 1; }
            }
        }
    }
    errors
}

fn scan_targets(job: Option<&Arc<Mutex<Value>>>, targets: &[&'static Target]) -> (Vec<Value>, HashMap<String, i64>) {
    let mut claimed: HashSet<String> = HashSet::new();
    let total = targets.len();
    let work: Vec<(&'static Target, Vec<PathBuf>)> = targets.iter().map(|t| {
        let paths: Vec<PathBuf> = resolve_target(t).into_iter()
            .filter(|p| claimed.insert(p.to_string_lossy().to_lowercase())).collect();
        (*t, paths)
    }).collect();
    let done = AtomicUsize::new(0);
    let computed: Vec<(i64, i64)> = work.par_iter().map(|(t, paths)| {
        let mut bytes = 0i64;
        let mut found = 0i64;
        for p in paths {
            let sz = path_size(p);
            if sz > 0 { bytes += sz; found += 1; }
            if t.kind == "action" && fs::symlink_metadata(p).is_ok() { found += 1; }
        }
        if t.kind == "action" { found = found.max(1); }
        let completed = done.fetch_add(1, Ordering::SeqCst) + 1;
        if let Some(j) = job { update(j, |s| { s["done"] = json!(completed); s["total"] = json!(total); s["current"] = json!(data::target_name(t, "ru")); s["phase"] = json!("scan"); }); }
        (bytes, found)
    }).collect();
    let mut rows = Vec::with_capacity(total);
    let mut sizes = HashMap::new();
    for ((t, _), (bytes, found)) in work.iter().zip(computed.into_iter()) {
        rows.push(json!({ "id": t.id, "bytes": bytes, "found": found }));
        sizes.insert(t.id.clone(), bytes);
    }
    (rows, sizes)
}

fn save_last_scan(app: &App, sizes: &HashMap<String, i64>) {
    let rows: Vec<Value> = sizes.iter().map(|(id, b)| json!({ "id": id, "bytes": b, "found": 1 })).collect();
    let _ = fs::write(app.data_dir.join("last-scan.json"), serde_json::to_string(&rows).unwrap_or_else(|_| "[]".into()));
}

fn job_scan(app: &Arc<App>, job: &Arc<Mutex<Value>>, payload: &Value) -> Result<Value, String> {
    update(job, |s| { s["phase"] = json!("scan"); s["done"] = json!(0); });
    let targets = selected_targets(payload);
    let (rows, sizes) = scan_targets(Some(job), &targets);
    update(job, |s| { s["total"] = json!(targets.len()); s["done"] = json!(targets.len()); });
    let _ = fs::write(app.data_dir.join("last-scan.json"), serde_json::to_string(&rows).unwrap_or_else(|_| "[]".into()));
    let _ = sizes;
    Ok(Value::Array(rows))
}

fn language(app: &App) -> String { app.settings.lock().unwrap().language.clone() }

fn report_html(report: &Value) -> String {
    let title = "SweepTweak — отчёт очистки";
    format!("<!doctype html><html lang=\"ru\"><meta charset=\"utf-8\"><title>{}</title><body><h1>{}</h1><pre>{}</pre></body></html>",
        title, title, crate::util::escape_html(&serde_json::to_string_pretty(report).unwrap_or_default()))
}

pub fn add_history(app: &App, report: &Value) {
    let mut list = state::history(&app.data_dir);
    let items = report.get("items").and_then(Value::as_array).map(|x| x.len()).unwrap_or(0);
    list.push(json!({
        "at": report["finishedAt"], "freed": report["freed"], "freedText": report["freedText"],
        "items": items, "reportFile": report.get("reportFile").cloned().unwrap_or(Value::Null),
    }));
    let limit = app.settings.lock().unwrap().history_limit.max(1) as usize;
    if list.len() > limit { let extra = list.len() - limit; list.drain(0..extra); }
    let _ = fs::write(app.data_dir.join("history.json"), serde_json::to_string(&list).unwrap_or_else(|_| "[]".into()));
}

fn job_clean(app: &Arc<App>, job: &Arc<Mutex<Value>>, payload: &Value) -> Result<Value, String> {
    let dry = payload.get("dryRun").and_then(Value::as_bool).unwrap_or(false);
    let targets = selected_targets(payload);
    let lang = language(app);
    let started_at = util::now_local().to_rfc3339_opts(chrono::SecondsFormat::Secs, false);
    let plan: Vec<(&'static Target, Vec<PathBuf>, i64)> = targets.par_iter().map(|t| {
        let paths = resolve_target(t);
        let before: i64 = paths.par_iter().map(|p| path_size(p)).sum();
        (*t, paths, before)
    }).collect();
    let total = plan.len();
    update(job, |s| { s["phase"] = json!("clean"); s["total"] = json!(total); s["done"] = json!(0); s["items"] = json!([]); });
    let mut rows: Vec<Value> = Vec::new();
    let mut freed_total = 0i64;
    let mut before_total = 0i64;
    for (i, (t, paths, before)) in plan.into_iter().enumerate() {
        before_total += before;
        let mut errors = 0i64;
        if !dry {
            if t.id == "winupdate_dl" { let _ = crate::util::cmd("sc.exe").args(["stop", "wuauserv"]).output(); }
            if t.id == "recycle" { clear_recycle_bin(); }
            for p in &paths {
                let Ok(m) = fs::symlink_metadata(p) else { continue; };
                if is_reparse(&m) { continue; }
                errors += remove_tree_contents(p);
            }
            if t.id == "winupdate_dl" { let _ = crate::util::cmd("sc.exe").args(["start", "wuauserv"]).output(); }
        }
        let after: i64 = if dry { before } else { paths.par_iter().map(|p| path_size(p)).sum() };
        let freed = (before - after).max(0);
        let status = if dry { "dry" }
            else if before <= 0 && t.kind != "action" { "empty" }
            else if after > 0 && freed == 0 { "busy" }
            else if after > 0 { "partial" } else { "ok" };
        rows.push(json!({
            "id": t.id, "group": t.group, "name": data::target_name(t, &lang), "kind": t.kind, "risk": t.risk,
            "before": before, "after": after, "freed": freed, "freedText": util::format_bytes(freed as f64),
            "status": status, "errors": errors,
        }));
        freed_total += freed;
        update(job, |s| {
            s["done"] = json!(i + 1);
            s["current"] = json!(data::target_name(t, &lang));
            s["freed"] = json!(freed_total);
            s["freedText"] = json!(util::format_bytes(freed_total as f64));
            if let Some(arr) = s["items"].as_array_mut() {
                arr.push(json!({ "id": t.id, "status": status, "freed": freed, "freedText": util::format_bytes(freed as f64), "after": after }));
            }
        });
    }
    let finished_at = util::now_local().to_rfc3339_opts(chrono::SecondsFormat::Secs, false);
    let now = util::now_local();
    let json_name = format!("web-{}.json", now.format("%Y%m%d-%H%M%S"));
    let mut report = json!({
        "app": "SweepTweak", "version": data::version(), "mode": "web", "language": lang,
        "startedAt": started_at, "finishedAt": finished_at, "freed": freed_total,
        "freedText": util::format_bytes(freed_total as f64), "before": before_total,
        "beforeText": util::format_bytes(before_total as f64), "items": rows, "extra": Value::Null,
    });
    report["reportFile"] = json!(json_name);
    if dry { report["dryRun"] = json!(true); }
    let _ = fs::create_dir_all(app.data_dir.join("reports"));
    let json_path = app.data_dir.join("reports").join(&json_name);
    let _ = fs::write(&json_path, serde_json::to_string(&report).unwrap_or_else(|_| "{}".into()));
    let html = if !dry && app.settings.lock().unwrap().report_after {
        let hp = app.data_dir.join("reports").join(json_name.replace(".json", ".html"));
        let h = report_html(&report);
        fs::write(&hp, h).ok().map(|_| hp.to_string_lossy().to_string())
    } else { None };
    if !dry { add_history(app, &report); }
    let cache: HashMap<String, i64> = report["items"].as_array().into_iter().flatten()
        .filter_map(|r| Some((r.get("id")?.as_str()?.to_string(), r.get("after")?.as_i64()?))).collect();
    save_last_scan(app, &cache);
    Ok(json!({
        "freed": freed_total, "freedText": util::format_bytes(freed_total as f64), "before": before_total,
        "beforeText": util::format_bytes(before_total as f64), "html": html,
        "json": json_path.to_string_lossy(), "dryRun": dry,
        "freeBytes": state::free_bytes(&state::drive_list()),
    }))
}

#[cfg(windows)]
fn clear_recycle_bin() {
    // SHEmptyRecycleBinW flags: no confirmation, no progress, no sound.
    #[link(name = "shell32")]
    extern "system" { fn SHEmptyRecycleBinW(hwnd: *mut core::ffi::c_void, pszrootpath: *const u16, dwflags: u32) -> i32; }
    unsafe { let _ = SHEmptyRecycleBinW(std::ptr::null_mut(), std::ptr::null(), 0x1 | 0x2 | 0x4); }
}
#[cfg(not(windows))]
fn clear_recycle_bin() {}

pub fn clear_recycle_bin_pub() { clear_recycle_bin(); }

pub fn get(app: &Arc<App>, id: &str) -> Option<Value> {
    app.jobs.lock().unwrap().get(id).map(|j| j.lock().unwrap().clone())
}
