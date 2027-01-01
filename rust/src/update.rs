use crate::data;
use crate::util;
use serde_json::{json, Value};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

const REPO: &str = "awesomesekai/SweepTweak";

fn version_parts(v: &str) -> Vec<u64> {
    v.trim().trim_start_matches(['v', 'V']).split('.').map(|x| {
        let digits: String = x.chars().take_while(|c| c.is_ascii_digit()).collect();
        digits.parse().unwrap_or(0)
    }).collect()
}

pub fn is_newer(latest: &str, current: &str) -> bool {
    let a = version_parts(latest);
    let b = version_parts(current);
    let n = a.len().max(b.len());
    for i in 0..n {
        let x = a.get(i).copied().unwrap_or(0);
        let y = b.get(i).copied().unwrap_or(0);
        if x != y { return x > y; }
    }
    false
}

fn empty_info() -> Value {
    json!({
        "ok": false, "repo": REPO, "currentVersion": data::version(), "latestVersion": "",
        "hasUpdate": false, "url": "", "name": "", "publishedAt": "", "notes": "",
        "changelog": data::local_changelog(data::version()), "assetUrl": "", "assetName": "",
        "zipUrl": "", "noReleases": false, "error": ""
    })
}

pub fn check_info() -> Value {
    let mut info = empty_info();
    let user_agent = format!("SweepTweak/{}", data::version());
    let url = format!("https://api.github.com/repos/{REPO}/releases/latest");
    let output = crate::util::cmd("curl.exe")
        .args(["-fsSL", "--max-time", "10", "-H", &user_agent, "-H", "Accept: application/vnd.github+json", url.as_str()])
        .output();
    let Ok(o) = output else { info["error"] = json!("update_check_failed"); return info; };
    if !o.status.success() { info["error"] = json!("update_check_failed"); return info; }
    let Ok(rel) = serde_json::from_slice::<Value>(&o.stdout) else { info["error"] = json!("update_check_failed"); return info; };
    let tag = rel.get("tag_name").and_then(Value::as_str).unwrap_or("").trim_start_matches(['v', 'V']).to_string();
    if tag.is_empty() { info["error"] = json!("update_check_failed"); return info; }
    let mut asset_url = String::new();
    let mut asset_name = String::new();
    if let Some(assets) = rel.get("assets").and_then(Value::as_array) {
        let exact_v = format!("SweepTweak-v{tag}.zip").to_ascii_lowercase();
        let exact_plain = format!("SweepTweak-{tag}.zip").to_ascii_lowercase();
        let mut fallback: Option<(String, String)> = None;
        for a in assets {
            let name = a.get("name").and_then(Value::as_str).unwrap_or("");
            let lower = name.to_ascii_lowercase();
            if !lower.ends_with(".zip") || lower.ends_with(".sha256") { continue; }
            let url = a.get("browser_download_url").and_then(Value::as_str).unwrap_or("").to_string();
            if lower == exact_v || lower == exact_plain {
                asset_url = url;
                asset_name = name.to_string();
                break;
            }
            if fallback.is_none() && !lower.contains("legacy") && !lower.contains("upgrade") { fallback = Some((url, name.to_string())); }
        }
        if asset_url.is_empty() {
            if let Some((url, name)) = fallback { asset_url = url; asset_name = name; }
        }
    }
    info["ok"] = json!(true);
    info["latestVersion"] = json!(tag);
    info["name"] = rel.get("name").cloned().unwrap_or(json!(tag));
    info["url"] = rel.get("html_url").cloned().unwrap_or(Value::Null);
    info["publishedAt"] = rel.get("published_at").cloned().unwrap_or(Value::Null);
    info["notes"] = rel.get("body").cloned().unwrap_or(Value::Null);
    info["hasUpdate"] = json!(is_newer(&tag, data::version()));
    info["assetUrl"] = json!(asset_url);
    info["assetName"] = json!(asset_name);
    info["zipUrl"] = rel.get("zipball_url").cloned().unwrap_or(Value::Null);
    info["error"] = json!("");
    info
}

fn clean_version(v: &str) -> String { v.trim().trim_start_matches(['v', 'V']).to_string() }

fn read_package_version(package: &Path) -> String {
    if let Ok(v) = fs::read_to_string(package.join("VERSION")) {
        let v = clean_version(v.lines().next().unwrap_or("").trim());
        if !v.is_empty() { return v; }
    }
    for rel in ["CHANGELOG.md", "runtime/CHANGELOG.md"] {
        let Ok(text) = fs::read_to_string(package.join(rel)) else { continue; };
        for line in text.lines() {
            let Some(rest) = line.trim_start().strip_prefix("## ") else { continue; };
            let token = rest.split_whitespace().next().unwrap_or("").trim_start_matches(['v', 'V']);
            if token.chars().next().map(|c| c.is_ascii_digit()).unwrap_or(false) { return token.to_string(); }
        }
    }
    String::new()
}

fn find_package(stage: &Path) -> Option<PathBuf> {
    let mut candidates = vec![stage.to_path_buf()];
    if let Ok(rd) = fs::read_dir(stage) {
        for e in rd.flatten() { if e.path().is_dir() { candidates.push(e.path()); } }
    }
    for c in candidates {
        if c.join("SweepTweak.Desktop.exe").is_file()
            && c.join("runtime").join("web").join("index.html").is_file()
            && c.join("runtime").join("engine").join("SweepTweak.Engine.exe").is_file() {
            return Some(c);
        }
    }
    None
}

pub fn install_update(data_dir: &Path) -> Value {
    let info = check_info();
    if info["ok"].as_bool() != Some(true) { return json!({ "ok": false, "error": "update_check_failed" }); }
    if info["noReleases"].as_bool() == Some(true) { return json!({ "ok": false, "error": "no_releases" }); }
    if info["hasUpdate"].as_bool() != Some(true) { return json!({ "ok": false, "error": "up_to_date", "currentVersion": data::version() }); }
    let download_url = if !info["assetUrl"].as_str().unwrap_or("").is_empty() { info["assetUrl"].as_str().unwrap_or("").to_string() }
        else if !info["zipUrl"].as_str().unwrap_or("").is_empty() { info["zipUrl"].as_str().unwrap_or("").to_string() }
        else { return json!({ "ok": false, "error": "no_update_asset" }); };
    let updates_root = data_dir.join("updates");
    let stamp = util::random_token()[..8].to_string();
    let work = updates_root.join(format!("download-{stamp}"));
    let stage = work.join("stage");
    let zip = work.join("update.zip");
    if fs::create_dir_all(&stage).is_err() { return json!({ "ok": false, "error": "staging_failed" }); }
    let user_agent = format!("SweepTweak/{}", data::version());
    let dl = crate::util::cmd("curl.exe").args(["-fsSL", "--max-time", "120", "-H", &user_agent, "-o"]).arg(&zip).arg(&download_url).output();
    let ok_dl = dl.map(|o| o.status.success()).unwrap_or(false);
    if !ok_dl || fs::metadata(&zip).map(|m| m.len() == 0).unwrap_or(true) {
        let _ = fs::remove_dir_all(&work);
        return json!({ "ok": false, "error": "download_failed" });
    }
    let list = crate::util::cmd("tar.exe").arg("-tf").arg(&zip).output();
    let list_ok = list.as_ref().map(|o| o.status.success()).unwrap_or(false);
    if !list_ok {
        let _ = fs::remove_dir_all(&work);
        return json!({ "ok": false, "error": "invalid_update_archive" });
    }
    if let Ok(out) = &list {
        let names = String::from_utf8_lossy(&out.stdout);
        for name in names.lines() {
            let n = name.trim().replace('\\', "/");
            if n.starts_with('/') || n.contains("../") || n == ".." || n.starts_with("../") || (n.len() > 1 && n.as_bytes()[1] == b':') {
                let _ = fs::remove_dir_all(&work);
                return json!({ "ok": false, "error": "unsafe archive entry" });
            }
        }
    }
    let extract = crate::util::cmd("tar.exe").arg("-xf").arg(&zip).arg("-C").arg(&stage).output();
    if !extract.map(|o| o.status.success()).unwrap_or(false) {
        let _ = fs::remove_dir_all(&work);
        return json!({ "ok": false, "error": "extract_failed" });
    }
    let Some(package) = find_package(&stage) else {
        let _ = fs::remove_dir_all(&work);
        return json!({ "ok": false, "error": "archive does not contain SweepTweak Desktop files" });
    };
    let staged_version = clean_version(&read_package_version(&package));
    let latest_clean = clean_version(info["latestVersion"].as_str().unwrap_or(""));
    if staged_version.is_empty() { let _ = fs::remove_dir_all(&work); return json!({ "ok": false, "error": "update version not found" }); }
    if staged_version != latest_clean {
        let _ = fs::remove_dir_all(&work);
        return json!({ "ok": false, "error": format!("update version mismatch: archive {staged_version}, release {latest_clean}") });
    }
    if !is_newer(&staged_version, data::version()) {
        let _ = fs::remove_dir_all(&work);
        return json!({ "ok": false, "error": "update is not newer than current version" });
    }
    let pending_dir = updates_root.join(format!("pending-{stamp}"));
    if fs::rename(&package, &pending_dir).is_err() {
        let _ = fs::remove_dir_all(&work);
        return json!({ "ok": false, "error": "update staging failed" });
    }
    let _ = fs::remove_dir_all(&work);
    let manifest = json!({ "package": pending_dir.to_string_lossy(), "version": staged_version, "createdAt": chrono::Utc::now().to_rfc3339() });
    let manifest_path = updates_root.join("pending.json");
    let tmp = updates_root.join("pending.json.tmp");
    if fs::write(&tmp, serde_json::to_string(&manifest).unwrap_or_default().as_bytes()).is_err() || fs::rename(&tmp, &manifest_path).is_err() {
        let _ = fs::remove_dir_all(&pending_dir);
        return json!({ "ok": false, "error": "update manifest failed" });
    }
    if let Ok(rd) = fs::read_dir(&updates_root) {
        for e in rd.flatten() {
            let n = e.file_name().to_string_lossy().to_string();
            if n.starts_with("pending-") && e.path() != pending_dir { let _ = fs::remove_dir_all(e.path()); }
        }
    }
    json!({
        "ok": true, "version": staged_version, "desktopUpdate": true, "restartRequired": true,
        "package": pending_dir.to_string_lossy(), "changelog": data::local_changelog(data::version()),
    })
}
