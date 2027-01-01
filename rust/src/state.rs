use crate::data;
use crate::util;
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use std::collections::HashMap;
use std::fs;
use std::path::Path;

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Settings {
    pub version: String,
    pub language: String,
    pub theme: String,
    pub style: String,
    pub lite: bool,
    #[serde(rename = "updateSkip")]
    pub update_skip: String,
    pub font_size: i64,
    pub scan_mode: String,
    pub workers: i64,
    pub notify: bool,
    pub report_after: bool,
    pub open_report: bool,
    pub confirm_history: bool,
    pub history_limit: i64,
    pub extra_allowed_roots: Vec<String>,
    pub excluded_ids: Vec<String>,
    pub last_seen_version: String,
    #[serde(flatten)]
    pub extra: Map<String, Value>,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            version: data::version().to_string(),
            language: "ru".into(),
            theme: "auto".into(),
            style: "aurora".into(),
            lite: false,
            update_skip: String::new(),
            font_size: 13,
            scan_mode: "fast".into(),
            workers: 4,
            notify: true,
            report_after: true,
            open_report: false,
            confirm_history: true,
            history_limit: 300,
            extra_allowed_roots: Vec::new(),
            excluded_ids: Vec::new(),
            last_seen_version: String::new(),
            extra: Map::new(),
        }
    }
}

impl Settings {
    pub fn sanitize(&mut self) -> bool {
        let mut changed = false;
        if !matches!(self.language.as_str(), "ru" | "en") { self.language = "ru".into(); changed = true; }
        if !matches!(self.theme.as_str(), "auto" | "light" | "dark") { self.theme = "auto".into(); changed = true; }
        if !matches!(self.style.as_str(), "aurora" | "graphite") { self.style = "aurora".into(); changed = true; }
        if !matches!(self.scan_mode.as_str(), "fast" | "thorough") { self.scan_mode = "fast".into(); changed = true; }
        if self.history_limit < 1 { self.history_limit = 300; changed = true; }
        if self.workers < 1 { self.workers = 4; changed = true; }
        if self.version != data::version() { self.version = data::version().into(); changed = true; }
        changed
    }
}

pub fn load_settings(data_dir: &Path) -> Settings {
    let path = data_dir.join("settings.json");
    let mut s = match fs::read_to_string(&path) {
        Ok(text) => serde_json::from_str::<Settings>(text.trim_start_matches('\u{feff}')).unwrap_or_default(),
        Err(_) => Settings::default(),
    };
    let changed = s.sanitize();
    if changed || !path.exists() {
        let _ = save_settings(data_dir, &s);
    }
    s
}

pub fn save_settings(data_dir: &Path, s: &Settings) -> bool {
    let path = data_dir.join("settings.json");
    let tmp = data_dir.join("settings.json.tmp");
    let text = match serde_json::to_string_pretty(s) {
        Ok(t) => t,
        Err(_) => return false,
    };
    if fs::write(&tmp, text.as_bytes()).is_err() { return false; }
    if fs::rename(&tmp, &path).is_ok() { return true; }
    let _ = fs::remove_file(&path);
    let ok = fs::rename(&tmp, &path).is_ok();
    if !ok { let _ = fs::remove_file(&tmp); }
    ok
}

#[derive(Clone, Debug, Serialize)]
pub struct DriveInfo {
    pub drive: String,
    pub free: u64,
    pub total: u64,
    pub label: String,
    #[serde(rename = "fileSystem")]
    pub file_system: String,
}

#[cfg(windows)]
pub fn drive_list() -> Vec<DriveInfo> {
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::Storage::FileSystem::{
        GetDriveTypeW, GetDiskFreeSpaceExW, GetLogicalDrives, GetVolumeInformationW,
    };
    let mut out = Vec::new();
    let mask = unsafe { GetLogicalDrives() };
    for i in 0..26u32 {
        if mask & (1u32 << i) == 0 { continue; }
        let letter = (b'A' + i as u8) as char;
        let root = format!("{letter}:\\");
        let wide: Vec<u16> = std::ffi::OsStr::new(&root).encode_wide().chain(std::iter::once(0)).collect();
        let kind = unsafe { GetDriveTypeW(wide.as_ptr()) };
        if kind != 3 { continue; } // DRIVE_FIXED
        let mut free_available: u64 = 0;
        let mut total: u64 = 0;
        let mut total_free: u64 = 0;
        let ok = unsafe { GetDiskFreeSpaceExW(wide.as_ptr(), &mut free_available, &mut total, &mut total_free) };
        if ok == 0 { continue; }
        let mut label_buf = [0u16; 261];
        let mut fs_buf = [0u16; 261];
        let mut serial = 0u32;
        let mut max_component = 0u32;
        let mut flags = 0u32;
        unsafe {
            GetVolumeInformationW(
                wide.as_ptr(),
                label_buf.as_mut_ptr(), label_buf.len() as u32,
                &mut serial, &mut max_component, &mut flags,
                fs_buf.as_mut_ptr(), fs_buf.len() as u32,
            );
        }
        let label = String::from_utf16_lossy(&label_buf[..label_buf.iter().position(|&c| c == 0).unwrap_or(0)]);
        let fs_name = String::from_utf16_lossy(&fs_buf[..fs_buf.iter().position(|&c| c == 0).unwrap_or(0)]);
        out.push(DriveInfo {
            drive: format!("{letter}:"),
            free: free_available,
            total,
            label,
            file_system: fs_name,
        });
    }
    out
}

#[cfg(not(windows))]
pub fn drive_list() -> Vec<DriveInfo> { Vec::new() }

pub fn system_drive() -> String {
    let s = std::env::var("SystemDrive").unwrap_or_else(|_| "C:".into());
    let mut chars = s.chars();
    match (chars.next(), chars.next()) {
        (Some(c), Some(':')) => format!("{}:", c.to_ascii_uppercase()),
        _ => "C:".into(),
    }
}

pub fn free_bytes(drives: &[DriveInfo]) -> u64 {
    let sys = system_drive();
    drives.iter().find(|d| d.drive.eq_ignore_ascii_case(&sys))
        .or_else(|| drives.first()).map(|d| d.free).unwrap_or(0)
}

pub fn history(data_dir: &Path) -> Vec<Value> {
    let path = data_dir.join("history.json");
    let Ok(text) = fs::read_to_string(path) else { return Vec::new(); };
    match serde_json::from_str::<Value>(text.trim_start_matches('\u{feff}')) {
        Ok(Value::Array(items)) => items,
        Ok(Value::Object(_)) => vec![serde_json::from_str(text.trim_start_matches('\u{feff}')).unwrap()],
        _ => Vec::new(),
    }
}

pub fn history_total(items: &[Value]) -> Value {
    let bytes: i64 = items.iter().map(|x| x.get("freed").and_then(Value::as_i64).unwrap_or(0)).sum();
    json!({ "Runs": items.len(), "Bytes": bytes, "Text": util::format_bytes(bytes as f64) })
}

pub fn sizes_from_last_scan(data_dir: &Path) -> HashMap<String, i64> {
    let path = data_dir.join("last-scan.json");
    let Ok(text) = fs::read_to_string(path) else { return HashMap::new(); };
    let Ok(v) = serde_json::from_str::<Value>(text.trim_start_matches('\u{feff}')) else { return HashMap::new(); };
    let rows = v.as_array().cloned().or_else(|| v.is_object().then_some(vec![v])).unwrap_or_default();
    let mut out = HashMap::new();
    for row in rows {
        if let Some(id) = row.get("id").and_then(Value::as_str) {
            out.insert(id.to_string(), row.get("bytes").and_then(Value::as_i64).unwrap_or(0));
        }
    }
    out
}

pub fn catalog_for_client(lang: &str) -> Vec<Value> {
    data::catalog().iter()
        .map(|t| json!({
            "id": t.id,
            "group": t.group,
            "groupName": data::target_group_name(t, lang),
            "name": data::target_name(t, lang),
            "risk": t.risk,
            "def": t.def,
            "kind": t.kind,
        })).collect()
}
