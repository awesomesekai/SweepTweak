use crate::data::{self, OptDef, RegValue};
use crate::util;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use winreg::enums::*;
use winreg::RegKey;

const ULTIMATE_GUID: &str = "e9a42b02-d5df-448d-aa00-03f14749eb61";

#[derive(Clone, Debug, Serialize, Deserialize)]
struct SavedValue {
    #[serde(rename = "Hive")]
    hive: String,
    #[serde(rename = "Key")]
    key: String,
    #[serde(rename = "Name")]
    name: String,
    #[serde(rename = "ValueKind", default)]
    value_kind: String,
    #[serde(rename = "Exists", default)]
    exists: bool,
    #[serde(rename = "Value", default)]
    value: Value,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
struct Backup {
    #[serde(default)]
    kind: String,
    #[serde(default)]
    values: Vec<SavedValue>,
    #[serde(rename = "serviceWasRunning", default)]
    service_was_running: Option<bool>,
    #[serde(rename = "previousGuid", default)]
    previous_guid: Option<String>,
    #[serde(rename = "createdGuid", default)]
    created_guid: Option<String>,
}

struct RegRead {
    exists: bool,
    kind: String,
    value: Value,
}

fn hive_key(hive: &str) -> RegKey {
    if hive.eq_ignore_ascii_case("HKLM") { RegKey::predef(HKEY_LOCAL_MACHINE) } else { RegKey::predef(HKEY_CURRENT_USER) }
}

fn kind_name(vtype: winreg::enums::RegType) -> String {
    match vtype {
        REG_SZ => "String".into(),
        REG_EXPAND_SZ => "ExpandString".into(),
        REG_DWORD => "DWord".into(),
        REG_QWORD => "QWord".into(),
        REG_MULTI_SZ => "MultiString".into(),
        REG_BINARY => "Binary".into(),
        _ => "".into(),
    }
}

fn read_reg(hive: &str, key: &str, name: &str) -> RegRead {
    let root = hive_key(hive);
    let Ok(k) = root.open_subkey(key) else { return RegRead { exists: false, kind: String::new(), value: Value::Null }; };
    let Ok(raw) = k.get_raw_value(name) else { return RegRead { exists: false, kind: String::new(), value: Value::Null }; };
    let mut kind = kind_name(raw.vtype.clone());
    let value = match raw.vtype.clone() {
        REG_DWORD => raw.bytes.get(..4).map(|b| json!(u32::from_le_bytes([b[0], b[1], b[2], b[3]]) as i64)).unwrap_or(Value::Null),
        REG_QWORD => raw.bytes.get(..8).map(|b| json!(u64::from_le_bytes([b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7]]) as i64)).unwrap_or(Value::Null),
        REG_SZ | REG_EXPAND_SZ => match k.get_value::<String, _>(name) { Ok(s) => Value::String(s), Err(_) => Value::String(String::new()) },
        _ => Value::Null,
    };
    if kind.is_empty() { kind = "DWord".into(); }
    RegRead { exists: true, kind, value }
}

fn set_reg_err(hive: &str, key: &str, name: &str, kind: &str, value: &Value) -> Result<(), String> {
    let root = hive_key(hive);
    let k = root.create_subkey(key).map_err(|e| format!("registry key unavailable: {key}: {e}"))?.0;
    if kind.eq_ignore_ascii_case("String") || kind.eq_ignore_ascii_case("ExpandString") {
        let s = value.as_str().map(str::to_string).unwrap_or_else(|| value.to_string());
        k.set_value(name, &s).map_err(|e| e.to_string())
    } else if kind.eq_ignore_ascii_case("QWord") {
        let n = value.as_i64().unwrap_or(0) as u64;
        k.set_value(name, &n).map_err(|e| e.to_string())
    } else {
        let n = value.as_i64().unwrap_or(0) as u32;
        k.set_value(name, &n).map_err(|e| e.to_string())
    }
}

fn remove_reg(hive: &str, key: &str, name: &str) {
    let root = hive_key(hive);
    if let Ok(k) = root.open_subkey_with_flags(key, KEY_SET_VALUE) {
        let _ = k.delete_value(name);
    }
}

fn same_value(current: &RegRead, wanted: &RegValue) -> bool {
    if !current.exists { return false; }
    if wanted.value_kind.eq_ignore_ascii_case("String") {
        current.value.as_str().map(str::to_string) == wanted.value.as_str().map(str::to_string)
    } else {
        current.value.as_i64() == wanted.value.as_i64()
    }
}

fn active_registry(def: &OptDef) -> bool {
    for v in &def.values {
        let cur = read_reg(&v.hive, &v.key, &v.name);
        if !same_value(&cur, v) { return false; }
    }
    true
}

fn exe_in_system32(name: &str) -> PathBuf {
    let root = std::env::var("SystemRoot").unwrap_or_else(|_| "C:\\Windows".into());
    let p = Path::new(&root).join("System32").join(name);
    if p.exists() { p } else { PathBuf::from(name) }
}

fn output_text(o: &std::process::Output) -> String {
    format!("{}{}", String::from_utf8_lossy(&o.stdout), String::from_utf8_lossy(&o.stderr))
}

fn active_power_guid() -> String {
    let Ok(o) = crate::util::cmd(exe_in_system32("powercfg.exe")).arg("-getactivescheme").output() else { return String::new(); };
    let s = output_text(&o).to_ascii_lowercase();
    find_guid(&s).unwrap_or_default()
}

fn find_guid(text: &str) -> Option<String> {
    for tok in text.split(|c: char| c.is_whitespace() || c == '(' || c == ')' || c == ':') {
        let t = tok.trim();
        let parts: Vec<&str> = t.split('-').collect();
        if parts.len() == 5 && [8usize, 4, 4, 4, 12].iter().zip(&parts).all(|(n, p)| p.len() == *n && p.chars().all(|c| c.is_ascii_hexdigit())) {
            return Some(t.to_ascii_lowercase());
        }
    }
    None
}

fn power_guid_list() -> Vec<String> {
    let Ok(o) = crate::util::cmd(exe_in_system32("powercfg.exe")).arg("-list").output() else { return Vec::new(); };
    output_text(&o).to_ascii_lowercase().split_whitespace()
        .filter_map(|t| find_guid(t)).collect()
}

fn service_exists(name: &str) -> bool {
    crate::util::cmd(exe_in_system32("sc.exe")).args(["query", name]).output().map(|o| o.status.success()).unwrap_or(false)
}

fn service_running(name: &str) -> bool {
    crate::util::cmd(exe_in_system32("sc.exe")).args(["query", name]).output()
        .map(|o| output_text(&o).to_uppercase().contains("RUNNING")).unwrap_or(false)
}

fn service_start(name: &str, start_value: i64) -> Result<(), String> {
    let arg = match start_value { 0 => "boot", 1 => "system", 2 => "auto", 3 => "demand", 4 => "disabled", _ => return Err(format!("unsupported service start type: {start_value}")) };
    let o = crate::util::cmd(exe_in_system32("sc.exe")).args(["config", name, "start=", arg]).output().map_err(|e| e.to_string())?;
    if o.status.success() { Ok(()) } else { Err(format!("sc config failed ({}): {}", o.status.code().unwrap_or(-1), output_text(&o).trim())) }
}

fn state_item(item: &data::OptItem, backup_dir: &Path) -> Value {
    let def = &item.def;
    let mut available = true;
    if def.kind == "power" { available = exe_in_system32("powercfg.exe").exists(); }
    if let Some(svc) = &def.service_name { available = service_exists(svc); }
    let active = if def.kind == "power" { active_power_guid() == ULTIMATE_GUID } else { active_registry(def) };
    json!({
        "id": item.id,
        "active": active,
        "hasBackup": backup_path(backup_dir, &item.id).exists(),
        "available": available,
        "requiresAdmin": def.requires_admin,
    })
}

fn backup_path(dir: &Path, id: &str) -> PathBuf { dir.join(format!("optimization-{id}.json")) }

fn read_backup(dir: &Path, id: &str) -> Option<Backup> {
    let text = fs::read_to_string(backup_path(dir, id)).ok()?;
    serde_json::from_str(&text.trim_start_matches('\u{feff}')).ok()
}

fn write_backup(dir: &Path, id: &str, b: &Backup) -> bool {
    let text = match serde_json::to_string_pretty(b) { Ok(t) => t, Err(_) => return false };
    fs::write(backup_path(dir, id), text).is_ok()
}

fn remove_backup(dir: &Path, id: &str) {
    let _ = fs::remove_file(backup_path(dir, id));
}

pub fn snapshots_file(dir: &Path) -> PathBuf { dir.join("optimization-snapshots.json") }

pub fn snapshots(dir: &Path) -> Vec<Value> {
    let Ok(text) = fs::read_to_string(snapshots_file(dir)) else { return Vec::new(); };
    let Ok(v) = serde_json::from_str::<Value>(text.trim_start_matches('\u{feff}')) else { return Vec::new(); };
    match v { Value::Array(a) => a, Value::Object(_) => vec![v], _ => Vec::new() }
}

fn save_snapshots(dir: &Path, list: &[Value]) -> bool {
    let text = serde_json::to_string_pretty(list).unwrap_or_else(|_| "[]".into());
    fs::write(snapshots_file(dir), text).is_ok()
}

pub fn state(dir: &Path) -> Value {
    let items: Vec<Value> = data::opt_defs().iter().map(|x| state_item(x, dir)).collect();
    json!({ "ok": true, "admin": util::is_admin(), "tweaks": items, "snapshots": snapshots(dir) })
}

fn restore_values(def: &OptDef, backup: &Backup) -> Result<(), String> {
    let mut restore_start: Option<i64> = None;
    for saved in &backup.values {
        let allowed = def.values.iter().any(|v|
            v.hive.eq_ignore_ascii_case(&saved.hive) && v.key.eq_ignore_ascii_case(&saved.key) && v.name.eq_ignore_ascii_case(&saved.name));
        if !allowed { continue; }
        if def.service_name.is_some() && saved.name == "Start" {
            restore_start = saved.value.as_i64().map(|x| x as i64);
            continue;
        }
        if saved.exists {
            set_reg_err(&saved.hive, &saved.key, &saved.name, &saved.value_kind, &saved.value)?;
        } else {
            remove_reg(&saved.hive, &saved.key, &saved.name);
        }
    }
    if let Some(svc) = &def.service_name {
        if let Some(start) = restore_start { service_start(svc, start)?; }
        let should_start = restore_start != Some(4) && match backup.service_was_running { None => true, Some(v) => v };
        if should_start {
            let _ = crate::util::cmd(exe_in_system32("sc.exe")).args(["start", svc]).output();
        }
    }
    Ok(())
}

fn error_result(msg: &str) -> Value {
    let low = msg.to_ascii_lowercase();
    let code = if low.contains("access") || low.contains("denied") || low.contains("доступ") || low.contains("отказано") { "access_denied" } else { "apply_failed" };
    json!({ "ok": false, "error": code, "detail": msg })
}

pub fn apply(dir: &Path, id: &str, include_state: bool) -> Value {
    let Some(item) = data::opt_by_id(id) else { return json!({ "ok": false, "error": "unknown_tweak" }); };
    let def = &item.def;
    if def.requires_admin && !util::is_admin() { return json!({ "ok": false, "error": "admin_required" }); }
    if let Some(svc) = &def.service_name {
        if !service_exists(svc) { return json!({ "ok": false, "error": "service_unavailable" }); }
    }
    let is_active = if def.kind == "power" { active_power_guid() == ULTIMATE_GUID } else { active_registry(def) };
    if is_active { return if include_state { json!({ "ok": true, "unchanged": true, "state": state(dir) }) } else { json!({ "ok": true, "unchanged": true }) }; }

    let mut backup = read_backup(dir, id);
    if def.kind == "power" {
        let active = active_power_guid();
        if active.is_empty() { return json!({ "ok": false, "error": "powercfg_unavailable" }); }
        let mut target = ULTIMATE_GUID.to_string();
        let mut created = String::new();
        if backup.is_none() {
            let existing = power_guid_list();
            if !existing.iter().any(|g| g == ULTIMATE_GUID) {
                let Ok(o) = crate::util::cmd(exe_in_system32("powercfg.exe")).args(["-duplicatescheme", ULTIMATE_GUID]).output() else {
                    return json!({ "ok": false, "error": "ultimate_power_unavailable" });
                };
                let out = output_text(&o);
                if let Some(g) = find_guid(&out.to_ascii_lowercase()) { target = g.clone(); created = g; }
                else { return json!({ "ok": false, "error": "ultimate_power_unavailable" }); }
            }
            backup = Some(Backup { kind: "power".into(), previous_guid: Some(active), created_guid: Some(created), ..Default::default() });
            if !write_backup(dir, id, backup.as_ref().unwrap()) { return json!({ "ok": false, "error": "backup_failed" }); }
        } else {
            if let Some(c) = backup.as_ref().and_then(|b| b.created_guid.as_ref()) { if !c.is_empty() { target = c.clone(); } }
        }
        let out = crate::util::cmd(exe_in_system32("powercfg.exe")).args(["-setactive", &target]).output();
        if out.map(|o| o.status.success()).unwrap_or(false) && active_power_guid() == target {
            return if include_state { json!({ "ok": true, "state": state(dir) }) } else { json!({ "ok": true }) };
        }
        return error_result("powercfg setactive failed");
    }

    if backup.is_none() {
        let mut saved = Vec::new();
        for v in &def.values {
            let cur = read_reg(&v.hive, &v.key, &v.name);
            let kind = if cur.exists && !cur.kind.is_empty() { cur.kind.clone() } else { v.value_kind.clone() };
            saved.push(SavedValue { hive: v.hive.clone(), key: v.key.clone(), name: v.name.clone(), value_kind: kind, exists: cur.exists, value: cur.value });
        }
        let service_was_running = def.service_name.as_ref().map(|s| service_running(s));
        backup = Some(Backup { kind: "registry".into(), values: saved, service_was_running, ..Default::default() });
        if !write_backup(dir, id, backup.as_ref().unwrap()) { return json!({ "ok": false, "error": "backup_failed" }); }
    }

    let backup = backup.unwrap();
    let mut result: Result<(), String> = Ok(());
    for v in &def.values {
        if def.service_name.is_some() && v.name == "Start" { continue; }
        if let Err(e) = set_reg_err(&v.hive, &v.key, &v.name, &v.value_kind, &v.value) { result = Err(e); break; }
    }
    if result.is_ok() {
        if let Some(svc) = &def.service_name {
            let mut start_value = 4i64;
            for v in &def.values { if v.name == "Start" { start_value = v.value.as_i64().unwrap_or(4); break; } }
            if let Err(e) = service_start(svc, start_value) { result = Err(e); }
            else { let _ = crate::util::cmd(exe_in_system32("sc.exe")).args(["stop", svc]).output(); }
        }
    }
    if let Err(e) = result {
        let _ = restore_values(def, &backup);
        return error_result(&e);
    }
    if include_state { json!({ "ok": true, "state": state(dir) }) } else { json!({ "ok": true }) }
}

pub fn revert(dir: &Path, id: &str) -> Value {
    let Some(item) = data::opt_by_id(id) else { return json!({ "ok": false, "error": "unknown_tweak" }); };
    let def = &item.def;
    let Some(backup) = read_backup(dir, id) else { return json!({ "ok": false, "error": "no_backup" }); };
    let result: Result<(), String> = if def.kind == "power" {
        if let Some(prev) = backup.previous_guid.as_ref() { if !prev.is_empty() { let _ = crate::util::cmd(exe_in_system32("powercfg.exe")).args(["-setactive", prev]).output(); } }
        if let Some(created) = backup.created_guid.as_ref() { if !created.is_empty() { let _ = crate::util::cmd(exe_in_system32("powercfg.exe")).args(["-delete", created]).output(); } }
        Ok(())
    } else { restore_values(def, &backup) };
    if let Err(e) = result { return error_result(&e); }
    remove_backup(dir, id);
    json!({ "ok": true, "state": state(dir) })
}

pub fn apply_many(dir: &Path, ids: &[String]) -> Value {
    let mut applied = Vec::new();
    let mut failed = Vec::new();
    for id in ids {
        if id.is_empty() { continue; }
        let r = apply(dir, id, false);
        if r.get("ok").and_then(Value::as_bool).unwrap_or(false) { applied.push(id.clone()); }
        else { failed.push(json!({ "id": id, "error": r.get("error").cloned().unwrap_or(json!("apply_failed")), "detail": r.get("detail").cloned().unwrap_or(json!("")) })); }
    }
    json!({ "ok": true, "applied": applied, "failed": failed, "state": state(dir) })
}

pub fn create_snapshot(dir: &Path, name: &str) -> Value {
    let st = state(dir);
    let active: Vec<String> = st["tweaks"].as_array().into_iter().flatten()
        .filter(|t| t.get("active").and_then(Value::as_bool).unwrap_or(false))
        .filter_map(|t| t.get("id").and_then(Value::as_str).map(str::to_string)).collect();
    let mut nm = name.trim().to_string();
    if nm.is_empty() { nm = format!("Копия {}", util::now_local().format("%d.%m.%Y %H:%M")); }
    if nm.chars().count() > 80 { nm = nm.chars().take(80).collect(); }
    let snapshot = json!({
        "id": util::random_token(),
        "name": nm,
        "createdAt": chrono::Utc::now().to_rfc3339(),
        "active": active,
    });
    let mut all = snapshots(dir);
    all.push(snapshot.clone());
    if !save_snapshots(dir, &all) { return json!({ "ok": false, "error": "snapshot_save_failed" }); }
    json!({ "ok": true, "snapshot": snapshot, "snapshots": snapshots(dir) })
}

pub fn remove_snapshot(dir: &Path, id: &str) -> Value {
    let all = snapshots(dir);
    let kept: Vec<Value> = all.iter().filter(|s| s.get("id").and_then(Value::as_str) != Some(id)).cloned().collect();
    if kept.len() == all.len() { return json!({ "ok": false, "error": "snapshot_not_found" }); }
    if !save_snapshots(dir, &kept) { return json!({ "ok": false, "error": "snapshot_save_failed" }); }
    json!({ "ok": true, "snapshots": snapshots(dir) })
}

pub fn restore_snapshot(dir: &Path, id: &str) -> Value {
    let all = snapshots(dir);
    let Some(snapshot) = all.iter().find(|s| s.get("id").and_then(Value::as_str) == Some(id)) else {
        return json!({ "ok": false, "error": "snapshot_not_found" });
    };
    let target: Vec<&str> = snapshot["active"].as_array().into_iter().flatten().filter_map(Value::as_str).collect();
    let state_now = state(dir);
    let active: std::collections::HashMap<String, bool> = state_now["tweaks"].as_array().into_iter().flatten()
        .filter_map(|t| Some((t.get("id")?.as_str()?.to_string(), t.get("active")?.as_bool()?))).collect();
    let mut applied = Vec::new();
    let mut reverted = Vec::new();
    let mut failed = Vec::new();
    for item in data::opt_defs() {
        let want = target.contains(&item.id.as_str());
        let cur = active.get(&item.id).copied().unwrap_or(false);
        if want && !cur {
            let r = apply(dir, &item.id, false);
            if r["ok"].as_bool().unwrap_or(false) { applied.push(item.id.clone()); }
            else { failed.push(json!({ "id": item.id, "error": r.get("error").cloned().unwrap_or(json!("apply_failed")) })); }
        } else if !want && cur {
            let r = revert(dir, &item.id);
            if r["ok"].as_bool().unwrap_or(false) { reverted.push(item.id.clone()); }
            else { failed.push(json!({ "id": item.id, "error": r.get("error").cloned().unwrap_or(json!("revert_failed")) })); }
        }
    }
    json!({ "ok": true, "applied": applied, "reverted": reverted, "failed": failed, "state": state(dir) })
}
