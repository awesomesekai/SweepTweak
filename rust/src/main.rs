#![cfg_attr(all(windows, not(debug_assertions)), windows_subsystem = "windows")]

mod av;
mod data;
mod jobs;
mod legacy_tools;
mod maintenance;
mod optimize;
mod programs;
mod speed;
mod state;
mod sysinfo;
mod update;
mod update_helper;
mod util;

use serde_json::{json, Value};
use std::collections::HashMap;
use std::fs;
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

pub struct App {
    pub data_dir: PathBuf,
    pub web_dir: PathBuf,
    pub token: String,
    pub started_at: String,
    pub started: Instant,
    pub started_local: chrono::DateTime<chrono::Local>,
    pub settings: Mutex<state::Settings>,
    pub stop: AtomicBool,
    pub jobs: Mutex<HashMap<String, Arc<Mutex<Value>>>>,
}

fn wide(s: &str) -> Vec<u16> {
    use std::os::windows::ffi::OsStrExt;
    std::ffi::OsStr::new(s).encode_wide().chain(std::iter::once(0)).collect()
}

#[cfg(windows)]
fn process_start_filetime() -> String {
    use windows_sys::Win32::Foundation::FILETIME;
    use windows_sys::Win32::System::Threading::{GetCurrentProcess, GetProcessTimes};
    unsafe {
        let mut creation = FILETIME { dwLowDateTime: 0, dwHighDateTime: 0 };
        let mut exit = FILETIME { dwLowDateTime: 0, dwHighDateTime: 0 };
        let mut kernel = FILETIME { dwLowDateTime: 0, dwHighDateTime: 0 };
        let mut user = FILETIME { dwLowDateTime: 0, dwHighDateTime: 0 };
        if GetProcessTimes(GetCurrentProcess(), &mut creation, &mut exit, &mut kernel, &mut user) == 0 {
            return String::new();
        }
        let v = ((creation.dwHighDateTime as u64) << 32) | creation.dwLowDateTime as u64;
        v.to_string()
    }
}

#[cfg(not(windows))]
fn process_start_filetime() -> String { String::new() }

fn find_web_dir() -> PathBuf {
    let exe = std::env::current_exe().ok();
    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Ok(v) = std::env::var("SWEEPTWEAK_WEB_DIR") { candidates.push(PathBuf::from(v)); }
    if let Some(dir) = exe.as_ref().and_then(|p| p.parent()) {
        candidates.push(dir.join("web"));
        if let Some(parent) = dir.parent() {
            candidates.push(parent.join("web"));
            if let Some(grand) = parent.parent() { candidates.push(grand.join("web")); }
        }
    }
    if let Ok(cwd) = std::env::current_dir() { candidates.push(cwd.join("web")); candidates.push(cwd.join("runtime").join("web")); }
    for c in candidates { if c.join("index.html").exists() { return c; } }
    PathBuf::from("web")
}

fn resolve_data_dir(arg: Option<String>) -> PathBuf {
    if let Some(a) = arg { if !a.is_empty() { return PathBuf::from(a); } }
    for k in ["SWEEPTWEAK_DATA_DIR", "LC_DATA_DIR", "PCC_DATA_DIR"] {
        if let Ok(v) = std::env::var(k) { if !v.is_empty() { return PathBuf::from(v); } }
    }
    let base = std::env::var("LOCALAPPDATA").or_else(|_| std::env::var("TEMP")).unwrap_or_else(|_| ".".into());
    PathBuf::from(base).join("SweepTweak")
}

fn log_line(app: &App, level: &str, msg: &str) {
    let dir = app.data_dir.join("logs");
    let _ = fs::create_dir_all(&dir);
    let name = format!("sweeptweak-{}.log", util::now_local().format("%Y%m%d"));
    let path = dir.join(name);
    let line = format!("{} [{}] {}\r\n", util::now_local().format("%Y-%m-%d %H:%M:%S"), level, msg);
    if let Ok(mut f) = fs::OpenOptions::new().create(true).append(true).open(path) {
        let _ = f.write_all(line.as_bytes());
    }
}

fn runtime_value(app: &App, port: u16) -> Value {
    json!({
        "pid": std::process::id(),
        "processStart": process_start_filetime(),
        "port": port,
        "token": app.token,
        "url": format!("http://127.0.0.1:{port}/?token={}", app.token),
        "startedAt": app.started_local.to_rfc3339_opts(chrono::SecondsFormat::Millis, false),
    })
}

fn write_runtime(app: &App, port: u16) {
    let tmp = app.data_dir.join("runtime.json.tmp");
    let path = app.data_dir.join("runtime.json");
    let text = serde_json::to_string(&runtime_value(app, port)).unwrap_or_default();
    if fs::write(&tmp, text.as_bytes()).is_err() { return; }
    if fs::rename(&tmp, &path).is_err() { let _ = fs::remove_file(&path); let _ = fs::rename(&tmp, &path); }
}

fn remove_own_runtime(app: &App) {
    let path = app.data_dir.join("runtime.json");
    let Ok(text) = fs::read_to_string(&path) else { return; };
    let Ok(v) = serde_json::from_str::<Value>(&text) else { return; };
    if v.get("pid").and_then(Value::as_u64) == Some(std::process::id() as u64) { let _ = fs::remove_file(path); }
}

struct Request {
    method: String,
    path: String,
    query: String,
    headers: HashMap<String, String>,
    body: Vec<u8>,
}

fn find_bytes(hay: &[u8], needle: &[u8]) -> Option<usize> { hay.windows(needle.len()).position(|w| w == needle) }

fn read_request(stream: &mut TcpStream) -> Option<Request> {
    let _ = stream.set_read_timeout(Some(Duration::from_secs(10)));
    let mut buf: Vec<u8> = Vec::with_capacity(8192);
    let mut tmp = [0u8; 16384];
    let header_end;
    loop {
        let n = stream.read(&mut tmp).ok()?;
        if n == 0 { return None; }
        buf.extend_from_slice(&tmp[..n]);
        if buf.len() > 65536 + 1048576 { return None; }
        if let Some(i) = find_bytes(&buf, b"\r\n\r\n") { header_end = i; break; }
        if buf.len() > 65536 { return None; }
    }
    let head = String::from_utf8_lossy(&buf[..header_end]).to_string();
    let mut lines = head.split("\r\n");
    let first = lines.next()?;
    let mut parts = first.split_whitespace();
    let method = parts.next()?.to_ascii_uppercase();
    let raw_path = parts.next()?.to_string();
    let mut path = raw_path.clone();
    let mut query = String::new();
    if let Some(i) = raw_path.find('?') { query = raw_path[i + 1..].to_string(); path = raw_path[..i].to_string(); }
    let path = path.to_ascii_lowercase();
    let mut headers = HashMap::new();
    for line in lines {
        if let Some(c) = line.find(':') { headers.insert(line[..c].trim().to_ascii_lowercase(), line[c + 1..].trim().to_string()); }
    }
    let len: usize = headers.get("content-length").and_then(|x| x.parse().ok()).unwrap_or(0);
    if len > 1048576 { return None; }
    let chunked = headers.get("transfer-encoding").map(|v| v.to_ascii_lowercase().contains("chunked")).unwrap_or(false);
    let body: Vec<u8>;
    if chunked {
        let mut out = Vec::new();
        let mut pos = header_end + 4;
        loop {
            loop {
                if find_bytes(&buf[pos..], b"\r\n").is_some() { break; }
                let n = stream.read(&mut tmp).ok()?;
                if n == 0 { return None; }
                buf.extend_from_slice(&tmp[..n]);
                if buf.len() > 65536 + 1048576 { return None; }
            }
            let line_end = pos + find_bytes(&buf[pos..], b"\r\n")?;
            let size_text = String::from_utf8_lossy(&buf[pos..line_end]);
            let size = usize::from_str_radix(size_text.split(';').next().unwrap_or("").trim(), 16).ok()?;
            pos = line_end + 2;
            if size == 0 { break; }
            if out.len() + size > 1048576 { return None; }
            while buf.len() < pos + size + 2 {
                let n = stream.read(&mut tmp).ok()?;
                if n == 0 { return None; }
                buf.extend_from_slice(&tmp[..n]);
            }
            out.extend_from_slice(&buf[pos..pos + size]);
            pos += size;
            if &buf[pos..pos + 2] != b"\r\n" { return None; }
            pos += 2;
        }
        body = out;
    } else {
        let mut b = buf[header_end + 4..].to_vec();
        if b.len() > len { b.truncate(len); }
        while b.len() < len {
            let n = stream.read(&mut tmp).ok()?;
            if n == 0 { return None; }
            let take = n.min(len - b.len());
            b.extend_from_slice(&tmp[..take]);
        }
        body = b;
    }
    Some(Request { method, path, query, headers, body })
}

fn status_text(code: u16) -> &'static str {
    match code { 200 => "OK", 400 => "Bad Request", 401 => "Unauthorized", 403 => "Forbidden", 404 => "Not Found", 411 => "Length Required", 413 => "Payload Too Large", 500 => "Internal Server Error", _ => "OK" }
}

fn respond(stream: &mut TcpStream, code: u16, ctype: &str, body: &[u8]) -> bool {
    let head = format!("HTTP/1.1 {code} {}\r\nContent-Type: {ctype}\r\nContent-Length: {}\r\nConnection: close\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\n\r\n", status_text(code), body.len());
    stream.write_all(head.as_bytes()).is_ok() && stream.write_all(body).is_ok()
}

fn json_resp(stream: &mut TcpStream, code: u16, v: &Value) -> bool {
    let s = serde_json::to_string(v).unwrap_or_else(|_| "{}".into());
    respond(stream, code, "application/json; charset=utf-8", s.as_bytes())
}

fn mime_for(path: &str) -> &'static str {
    match Path::new(path).extension().and_then(|x| x.to_str()).unwrap_or("").to_ascii_lowercase().as_str() {
        "html" => "text/html; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "js" => "text/javascript; charset=utf-8",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "ico" => "image/x-icon",
        "json" => "application/json; charset=utf-8",
        _ => "application/octet-stream",
    }
}

fn parse_body(req: &Request) -> Option<Value> {
    serde_json::from_slice(&req.body).ok()
}

fn percent_decode(s: &str) -> String {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0usize;
    while i < b.len() {
        if b[i] == b'%' && i + 2 < b.len() {
            let hi = (b[i + 1] as char).to_digit(16);
            let lo = (b[i + 2] as char).to_digit(16);
            if let (Some(hi), Some(lo)) = (hi, lo) { out.push((hi * 16 + lo) as u8); i += 3; continue; }
        }
        out.push(b[i]); i += 1;
    }
    String::from_utf8_lossy(&out).to_string()
}

fn serve_index(app: &App, stream: &mut TcpStream, token_ok: bool) -> bool {
    if !token_ok { return respond(stream, 403, "text/plain; charset=utf-8", b"Forbidden"); }
    let Ok(mut html) = fs::read_to_string(app.web_dir.join("index.html")) else { return respond(stream, 404, "text/plain", b"index.html not found"); };
    let s = app.settings.lock().unwrap();
    html = html.replace("__TOKEN__", &app.token)
        .replace("__LANG__", &s.language)
        .replace("__VERSION__", data::version())
        .replace("__THEME__", &s.theme)
        .replace("__STYLE__", &s.style)
        .replace("__LITE__", if s.lite { "1" } else { "0" })
        .replace("__ADMIN__", if util::is_admin() { "true" } else { "false" });
    respond(stream, 200, "text/html; charset=utf-8", html.as_bytes())
}

fn state_json(app: &App) -> Value {
    let s = app.settings.lock().unwrap().clone();
    let drives = state::drive_list();
    let sizes = state::sizes_from_last_scan(&app.data_dir);
    let history = state::history(&app.data_dir);
    let recent: Vec<Value> = history.iter().rev().take(30).cloned().collect::<Vec<_>>().into_iter().rev().collect();
    let total = state::history_total(&history);
    let drive_json: Vec<Value> = drives.iter().map(|d| json!({ "drive": d.drive, "free": d.free, "total": d.total, "label": d.label, "fileSystem": d.file_system })).collect();
    json!({
        "version": data::version(),
        "admin": util::is_admin(),
        "lang": s.language,
        "theme": s.theme,
        "style": s.style,
        "lite": s.lite,
        "updateSkip": s.update_skip,
        "scanMode": s.scan_mode,
        "notify": s.notify,
        "reportAfter": s.report_after,
        "dataDir": app.data_dir.to_string_lossy(),
        "freeBytes": state::free_bytes(&drives),
        "targets": state::catalog_for_client(&s.language),
        "sizes": sizes,
        "drives": drive_json,
        "systemDrive": state::system_drive(),
        "history": recent,
        "historyTotal": total,
        "lastSeenVersion": s.last_seen_version,
        "engine": "rust",
    })
}

fn about_json(app: &App) -> Value {
    let os = {
        let name = winreg::RegKey::predef(winreg::enums::HKEY_LOCAL_MACHINE)
            .open_subkey("SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion").ok()
            .and_then(|k| k.get_value::<String, _>("ProductName").ok()).unwrap_or_else(|| "Windows".into());
        name
    };
    json!({
        "version": data::version(),
        "dataDir": app.data_dir.to_string_lossy(),
        "logsDir": app.data_dir.join("logs").to_string_lossy(),
        "reportsDir": app.data_dir.join("reports").to_string_lossy(),
        "startedAt": app.started_local.format("%Y-%m-%d %H:%M:%S").to_string(),
        "uptimeSec": app.started.elapsed().as_secs(),
        "host": std::env::var("COMPUTERNAME").unwrap_or_default(),
        "os": os,
        "ps": format!("Rust {}", data::version()),
        "engine": "rust",
        "admin": util::is_admin(),
    })
}

fn logs_json(app: &App) -> Value {
    let dir = app.data_dir.join("logs");
    let mut newest: Option<(std::time::SystemTime, PathBuf)> = None;
    if let Ok(rd) = fs::read_dir(&dir) {
        for e in rd.flatten() {
            let name = e.file_name().to_string_lossy().to_string();
            if name.starts_with("sweeptweak-") && name.ends_with(".log") {
                if let Ok(md) = e.metadata() { if let Ok(t) = md.modified() { if newest.as_ref().map(|x| t > x.0).unwrap_or(true) { newest = Some((t, e.path())); } } }
            }
        }
    }
    let (file, mut lines) = match newest {
        Some((_, path)) => {
            let text = fs::read_to_string(&path).unwrap_or_default();
            let v: Vec<String> = text.lines().filter(|l| !l.is_empty()).map(str::to_string).collect();
            (path.to_string_lossy().to_string(), v)
        }
        None => (String::new(), Vec::new()),
    };
    if lines.len() > 250 { lines = lines.split_off(lines.len() - 250); }
    json!({ "file": file, "count": lines.len(), "lines": lines })
}

fn update_info_local(app: &App) -> Value {
    let _ = app;
    let ver = data::version();
    let notes = data::local_changelog(ver);
    json!({
        "ok": true,
        "repo": "awesomesekai/SweepTweak",
        "currentVersion": ver,
        "latestVersion": ver,
        "hasUpdate": false,
        "url": "https://github.com/awesomesekai/SweepTweak/releases",
        "name": ver,
        "publishedAt": "",
        "notes": notes,
        "changelog": notes,
        "assetUrl": "",
        "assetName": "",
        "zipUrl": "",
        "noReleases": false,
        "error": "",
    })
}

fn handle_api(app: &Arc<App>, req: &Request, stream: &mut TcpStream) -> bool {
    let m = req.method.as_str();
    let p = req.path.as_str();
    if m == "GET" {
        if let Some(id) = p.strip_prefix("/api/job/") {
            return match jobs::get(app, id) {
                Some(v) => json_resp(stream, 200, &v),
                None => json_resp(stream, 404, &json!({"error":"not found"})),
            };
        }
    }
    match (m, p) {
        ("GET", "/api/state") => json_resp(stream, 200, &state_json(app)),
        ("POST", "/api/settings") => {
            let Some(v) = parse_body(req) else { return json_resp(stream, 400, &json!({"error":"bad payload"})); };
            let mut s = app.settings.lock().unwrap();
            if let Some(lang) = v.get("language").and_then(Value::as_str) { if lang == "ru" || lang == "en" { s.language = lang.into(); } }
            if let Some(mv) = v.get("scanMode").and_then(Value::as_str) { if mv == "fast" || mv == "thorough" { s.scan_mode = mv.into(); } }
            if let Some(x) = v.get("updateSkip").and_then(Value::as_str) { s.update_skip = x.into(); }
            if let Some(x) = v.get("theme").and_then(Value::as_str) { if ["auto","light","dark"].contains(&x) { s.theme = x.into(); } }
            if let Some(x) = v.get("style").and_then(Value::as_str) { if ["aurora","graphite"].contains(&x) { s.style = x.into(); } }
            for name in ["notify", "reportAfter", "lite"] {
                if let Some(x) = v.get(name).and_then(Value::as_bool) {
                    match name { "notify" => s.notify = x, "reportAfter" => s.report_after = x, "lite" => s.lite = x, _ => {} }
                }
            }
            let ok = state::save_settings(&app.data_dir, &s);
            let lang = s.language.clone();
            drop(s);
            if !ok { return json_resp(stream, 500, &json!({"ok":false,"error":"settings_save_failed"})); }
            json_resp(stream, 200, &json!({"ok": true, "lang": lang}))
        }
        ("POST", "/api/whats-new-seen") => {
            let Some(v) = parse_body(req) else { return json_resp(stream, 400, &json!({"error":"bad payload"})); };
            let ver = v.get("version").and_then(Value::as_str).unwrap_or("");
            if ver.is_empty() { return json_resp(stream, 400, &json!({"ok":false,"error":"version required"})); }
            if ver != data::version() { return json_resp(stream, 400, &json!({"ok":false,"error":"version mismatch"})); }
            let mut s = app.settings.lock().unwrap();
            s.last_seen_version = ver.into();
            let ok = state::save_settings(&app.data_dir, &s);
            drop(s);
            if !ok { return json_resp(stream, 500, &json!({"ok":false,"error":"settings_save_failed"})); }
            json_resp(stream, 200, &json!({"ok":true,"version":ver}))
        }
        ("GET", "/api/about") => json_resp(stream, 200, &about_json(app)),
        ("GET", "/api/logs") => json_resp(stream, 200, &logs_json(app)),
        ("GET", "/api/pc") => json_resp(stream, 200, &sysinfo::pc_profile()),
        ("GET", "/api/browsers") => json_resp(stream, 200, &sysinfo::browsers()),
        ("GET", "/api/speedtest") => {
            let saved = fs::read_to_string(app.data_dir.join("speedtest.json")).ok()
                .and_then(|t| serde_json::from_str::<Value>(t.trim_start_matches('\u{feff}')).ok()).unwrap_or(Value::Null);
            json_resp(stream, 200, &json!({"ok": true, "result": saved}))
        }
        ("GET", "/api/antivirus") => json_resp(stream, 200, &av::status(&app.data_dir)),
        ("POST", "/api/shortcuts") => json_resp(stream, 200, &legacy_tools::create_shortcuts()),
        ("POST", "/api/open") => {
            let v = parse_body(req).unwrap_or(json!({}));
            let mut candidate: Option<PathBuf> = None;
            if let Some(tid) = v.get("targetId").and_then(Value::as_str) {
                if let Some(t) = data::catalog().iter().find(|t| t.id == tid) {
                    if let Some(p) = jobs::resolve_target(t).first() {
                        let p = if p.is_dir() { p.clone() } else { p.parent().map(Path::to_path_buf).unwrap_or_else(|| p.clone()) };
                        candidate = Some(p);
                    }
                }
            } else if let Some(target) = v.get("path").and_then(Value::as_str) {
                if target == "data" { candidate = Some(app.data_dir.clone()); }
                else if target == "reports" { candidate = Some(app.data_dir.join("reports")); }
                else if target == "last-report" {
                    let dir = app.data_dir.join("reports");
                    let mut best: Option<(std::time::SystemTime, PathBuf)> = None;
                    if let Ok(rd) = fs::read_dir(&dir) {
                        for e in rd.flatten() {
                            let p = e.path();
                            if p.extension().and_then(|x| x.to_str()).map(|x| x.eq_ignore_ascii_case("html")).unwrap_or(false) {
                                if let Ok(t) = fs::metadata(&p).and_then(|m| m.modified()) {
                                    if best.as_ref().map(|b| t > b.0).unwrap_or(true) { best = Some((t, p)); }
                                }
                            }
                        }
                    }
                    candidate = best.map(|b| b.1);
                } else {
                    let p = PathBuf::from(target);
                    let root_l = app.data_dir.to_string_lossy().to_lowercase();
                    let p_l = p.to_string_lossy().to_lowercase();
                    if p_l.starts_with(&(root_l.clone() + "\\")) && p.exists() { candidate = Some(p); }
                }
            }
            let opened = candidate.filter(|p| p.exists()).map(|p| p.to_string_lossy().to_string());
            let ok = if let Some(p) = &opened {
                crate::util::cmd("explorer.exe").arg(p).spawn().is_ok()
            } else { false };
            json_resp(stream, 200, &json!({ "ok": ok, "path": opened.unwrap_or_default() }))
        }
        ("POST", "/api/export-csv") => {
            let sizes = state::sizes_from_last_scan(&app.data_dir);
            let lang = app.settings.lock().unwrap().language.clone();
            let mut csv = String::from("Id,Group,Name,Bytes,SizeText,Status\r\n");
            for t in data::catalog() {
                if let Some(bytes) = sizes.get(&t.id) {
                    let name = data::target_name(t, &lang).replace('"', "\"\"");
                    let group = data::target_group_name(t, &lang).replace('"', "\"\"");
                    csv.push_str(&format!("\"{}\",\"{}\",\"{}\",{},\"{}\",scan\r\n", t.id, group, name, bytes, util::format_bytes(*bytes as f64)));
                }
            }
            let name = format!("sizes-{}.csv", util::now_local().format("%Y%m%d-%H%M%S"));
            let path = app.data_dir.join("reports").join(name);
            let _ = fs::write(&path, csv.as_bytes());
            json_resp(stream, 200, &json!({ "ok": true, "path": path.to_string_lossy() }))
        }
        ("POST", "/api/delete-files") => {
            let v = parse_body(req).unwrap_or(json!({}));
            let paths: Vec<String> = v.get("files").and_then(Value::as_array).into_iter().flatten()
                .filter_map(|f| f.get("path").and_then(Value::as_str).map(str::to_string)).collect();
            json_resp(stream, 200, &maintenance::delete_files(&app.data_dir, &paths))
        }
        ("POST", "/api/job") => {
            let Some(v) = parse_body(req) else { return json_resp(stream, 400, &json!({"error":"bad payload"})); };
            if !v.is_object() { return json_resp(stream, 400, &json!({"error":"bad payload"})); }
            let op = v.get("op").and_then(Value::as_str).unwrap_or("");
            let id = jobs::start(app, op, &v);
            json_resp(stream, 200, &json!({"id": id}))
        }
        ("GET", "/api/report") => {
            let name = req.query.split('&').find_map(|part| part.strip_prefix("name=")).map(percent_decode).unwrap_or_default();
            let valid_name = !name.is_empty() && name.len() <= 151
                && name.as_bytes()[0].is_ascii_alphanumeric()
                && name.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'.' || c == b'_' || c == b'-');
            if !valid_name { return json_resp(stream, 400, &json!({"error":"invalid report name"})); }
            let file = app.data_dir.join("reports").join(&name);
            let Ok(text) = fs::read_to_string(&file) else { return json_resp(stream, 404, &json!({"error":"report not found"})); };
            match serde_json::from_str::<Value>(text.trim_start_matches('\u{feff}')) {
                Ok(v) => json_resp(stream, 200, &v),
                Err(e) => json_resp(stream, 500, &json!({"error": e.to_string()})),
            }
        }
        ("GET", "/api/update-check") => json_resp(stream, 200, &update::check_info()),
        ("POST", "/api/update-install") => json_resp(stream, 200, &update::install_update(&app.data_dir)),
        ("GET", "/api/optimize") => json_resp(stream, 200, &optimize::state(&app.data_dir)),
        ("POST", "/api/optimize/apply") | ("POST", "/api/optimize/revert") => {
            let Some(v) = parse_body(req) else { return json_resp(stream, 400, &json!({"error":"bad payload"})); };
            let id = v.get("id").and_then(Value::as_str).unwrap_or("");
            if !valid_tweak_id(id) { return json_resp(stream, 400, &json!({"ok":false,"error":"invalid_tweak_id"})); }
            let r = if p.ends_with("/apply") { optimize::apply(&app.data_dir, id, true) } else { optimize::revert(&app.data_dir, id) };
            let code = if r["ok"].as_bool().unwrap_or(false) { 200 } else { 400 };
            json_resp(stream, code, &r)
        }
        ("POST", "/api/optimize/apply-many") => {
            let Some(v) = parse_body(req) else { return json_resp(stream, 400, &json!({"error":"bad payload"})); };
            let ids: Vec<String> = v.get("ids").and_then(Value::as_array).into_iter().flatten().filter_map(Value::as_str).map(str::to_string).collect();
            if ids.is_empty() || ids.len() > 200 { return json_resp(stream, 400, &json!({"ok":false,"error":"invalid_tweak_list"})); }
            if ids.iter().any(|i| !valid_tweak_id(i)) { return json_resp(stream, 400, &json!({"ok":false,"error":"invalid_tweak_id"})); }
            json_resp(stream, 200, &optimize::apply_many(&app.data_dir, &ids))
        }
        ("POST", "/api/optimize/reboot") => {
            let _ = crate::util::cmd("shutdown.exe").args(["/r", "/t", "3"]).spawn();
            json_resp(stream, 200, &json!({"ok":true,"delaySec":3}))
        }
        ("GET", "/api/optimize/snapshots") => json_resp(stream, 200, &json!({"ok":true,"snapshots":optimize::snapshots(&app.data_dir)})),
        ("POST", "/api/optimize/snapshots/create") => {
            let v = parse_body(req).unwrap_or(json!({}));
            let name = v.get("name").and_then(Value::as_str).unwrap_or("");
            let r = optimize::create_snapshot(&app.data_dir, name);
            let code = if r["ok"].as_bool().unwrap_or(false) { 200 } else { 400 };
            json_resp(stream, code, &r)
        }
        ("POST", "/api/optimize/snapshots/restore") | ("POST", "/api/optimize/snapshots/delete") => {
            let Some(v) = parse_body(req) else { return json_resp(stream, 400, &json!({"error":"bad payload"})); };
            let id = v.get("id").and_then(Value::as_str).unwrap_or("");
            if id.len() != 32 || !id.chars().all(|c| c.is_ascii_hexdigit()) { return json_resp(stream, 400, &json!({"ok":false,"error":"invalid_snapshot_id"})); }
            let r = if p.ends_with("/restore") { optimize::restore_snapshot(&app.data_dir, id) } else { optimize::remove_snapshot(&app.data_dir, id) };
            let code = if r["ok"].as_bool().unwrap_or(false) { 200 } else { 400 };
            json_resp(stream, code, &r)
        }
        ("POST", "/api/quit") => {
            json_resp(stream, 200, &json!({"ok":true}));
            app.stop.store(true, Ordering::SeqCst);
            true
        }
        _ => json_resp(stream, 404, &json!({"error":"not found"})),
    }
}

fn valid_tweak_id(id: &str) -> bool {
    !id.is_empty() && id.len() <= 40 && id.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-')
}

fn handle_client(app: &Arc<App>, mut stream: TcpStream) {
    let _ = stream.set_nonblocking(false);
    let Some(req) = read_request(&mut stream) else { return; };
    let host_ok = req.headers.get("host").map(|h| {
        let h = h.to_ascii_lowercase();
        h.starts_with("127.0.0.1") || h.starts_with("localhost") || h.starts_with("[::1]")
    }).unwrap_or(true);
    let origin_ok = req.headers.get("origin").map(|o| {
        let o = o.to_ascii_lowercase();
        o.starts_with("http://127.0.0.1") || o.starts_with("http://localhost") || o.starts_with("http://[::1]")
    }).unwrap_or(true);
    if !host_ok || !origin_ok { respond(&mut stream, 403, "text/plain; charset=utf-8", b"Forbidden"); return; }

    let is_api = req.path.starts_with("/api/");
    if is_api {
        if req.headers.get("x-token").map(String::as_str) != Some(app.token.as_str()) {
            json_resp(&mut stream, 401, &json!({"error":"unauthorized"})); return;
        }
        if !util::is_admin() && req.path != "/api/quit" {
            json_resp(&mut stream, 403, &json!({"ok":false,"error":"admin_required"})); return;
        }
        handle_api(app, &req, &mut stream);
        return;
    }
    if req.method == "GET" && (req.path == "/" || req.path == "/index.html") {
        let token_ok = req.query.split('&').any(|x| x.strip_prefix("token=").map(|t| t == app.token).unwrap_or(false));
        serve_index(app, &mut stream, token_ok);
        return;
    }
    const ALLOWED: [&str; 11] = ["/app.css", "/redesign.css", "/fx.css", "/app.js", "/optimize-data.js", "/theme.js", "/favicon.svg", "/favicon.ico", "/i18n/ru.js", "/i18n/en.js", "/whitelist"];
    if req.method == "GET" && ALLOWED.contains(&req.path.as_str()) && req.path != "/whitelist" {
        let file = app.web_dir.join(req.path.trim_start_matches('/'));
        match fs::read(&file) {
            Ok(body) => { respond(&mut stream, 200, mime_for(&req.path), &body); }
            Err(_) => { respond(&mut stream, 404, "text/plain; charset=utf-8", b"not found"); }
        }
        return;
    }
    json_resp(&mut stream, 404, &json!({"error":"not found"}));
}

fn arg_value(args: &[String], name: &str) -> Option<String> {
    let mut i = 0;
    while i + 1 < args.len() { if args[i] == name { return Some(args[i + 1].clone()); } i += 1; }
    None
}

const LEGACY_STUB_MARKER: &str = "SweepTweak legacy update compatibility stub";

fn cleanup_legacy_update_stubs() {
    let Ok(exe) = std::env::current_exe() else { return; };
    let Some(engine_dir) = exe.parent() else { return; };
    if !engine_dir.file_name().map(|n| n.eq_ignore_ascii_case("engine")).unwrap_or(false) { return; }
    let Some(runtime) = engine_dir.parent() else { return; };
    for path in [runtime.join("web").join("server.ps1"), runtime.join("engine").join("Engine.ps1")] {
        if let Ok(text) = fs::read_to_string(&path) {
            if text.contains(LEGACY_STUB_MARKER) { let _ = fs::remove_file(&path); }
        }
    }
}

fn main() {
    cleanup_legacy_update_stubs();
    let args: Vec<String> = std::env::args().collect();
    if args.iter().any(|a| a == "--apply-update") {
        let parent_pid: u32 = arg_value(&args, "--parent-pid").and_then(|x| x.parse().ok()).unwrap_or(0);
        let package = PathBuf::from(arg_value(&args, "--package").unwrap_or_default());
        let app_dir = PathBuf::from(arg_value(&args, "--app-dir").unwrap_or_default());
        let data_dir = resolve_data_dir(arg_value(&args, "--data-dir"));
        let log_path = arg_value(&args, "--log-path").map(PathBuf::from).unwrap_or_else(|| data_dir.join("logs").join("desktop-update.log"));
        let exe_name = arg_value(&args, "--exe-name").unwrap_or_else(|| "SweepTweak.Desktop.exe".into());
        let code = update_helper::run(parent_pid, &package, &app_dir, &data_dir, &log_path, &exe_name);
        std::process::exit(code);
    }
    let port_arg: u16 = arg_value(&args, "-Port").or_else(|| arg_value(&args, "--port")).and_then(|x| x.parse().ok()).unwrap_or(0);
    let data_arg = arg_value(&args, "-DataDir").or_else(|| arg_value(&args, "--data-dir"));
    let data_dir = resolve_data_dir(data_arg);
    let _ = fs::create_dir_all(&data_dir);
    for sub in ["", "reports", "logs", "backup"] {
        let p = if sub.is_empty() { data_dir.clone() } else { data_dir.join(sub) };
        let _ = fs::create_dir_all(&p);
    }
    let web_dir = find_web_dir();
    let settings = state::load_settings(&data_dir);
    let app = Arc::new(App {
        data_dir: data_dir.clone(),
        web_dir,
        token: util::random_token(),
        started_at: util::now_local().to_rfc3339(),
        started: Instant::now(),
        started_local: util::now_local(),
        settings: Mutex::new(settings),
        stop: AtomicBool::new(false),
        jobs: Mutex::new(HashMap::new()),
    });
    let listener = match TcpListener::bind(("127.0.0.1", port_arg)) {
        Ok(l) => l,
        Err(_) => return,
    };
    let port = listener.local_addr().map(|a| a.port()).unwrap_or(port_arg);
    let _ = listener.set_nonblocking(true);
    write_runtime(&app, port);
    log_line(&app, "Info", &format!("Запуск SweepTweak v{} (Rust native engine)", data::version()));
    while !app.stop.load(Ordering::SeqCst) {
        match listener.accept() {
            Ok((stream, _)) => { let a = Arc::clone(&app); std::thread::spawn(move || handle_client(&a, stream)); }
            Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => std::thread::sleep(Duration::from_millis(8)),
            Err(_) => break,
        }
    }
    remove_own_runtime(&app);
}
