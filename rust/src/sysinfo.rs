use serde_json::{json, Value};
use std::collections::HashMap;
use std::process::Command;
use std::sync::OnceLock;

fn parse_wmic(out: &[u8]) -> Vec<HashMap<String, String>> {
    let text = crate::util::decode_oem(out);
    let mut rows: Vec<HashMap<String, String>> = Vec::new();
    let mut cur = HashMap::new();
    for line in text.lines() {
        let line = line.trim_end_matches('\r').trim();
        if line.is_empty() {
            if !cur.is_empty() { rows.push(cur); cur = HashMap::new(); }
            continue;
        }
        if let Some((k, v)) = line.split_once('=') {
            cur.insert(k.trim().to_string(), v.trim().to_string());
        }
    }
    if !cur.is_empty() { rows.push(cur); }
    rows
}

fn wmic(class: &str, props: &str) -> Vec<HashMap<String, String>> {
    let Ok(out) = crate::util::cmd("wmic.exe").args(["path", class, "get", props, "/value"]).output() else { return Vec::new(); };
    parse_wmic(&out.stdout)
}

fn first(rows: &[HashMap<String, String>], key: &str) -> String {
    rows.iter().find_map(|r| r.get(key)).cloned().unwrap_or_default()
}

fn number(s: &str) -> Value { s.trim().parse::<i64>().map(|n| json!(n)).unwrap_or(Value::Null) }

fn power_name() -> String {
    let Ok(o) = crate::util::cmd("powercfg.exe").arg("/getactivescheme").output() else { return String::new(); };
    let s = crate::util::decode_oem(&o.stdout);
    if let Some(a) = s.find('(') {
        if let Some(b) = s[a + 1..].find(')') { return s[a + 1..a + 1 + b].trim().to_string(); }
    }
    String::new()
}

fn build_pc() -> Value {
    let cpu = wmic("Win32_Processor", "Name,NumberOfCores,NumberOfLogicalProcessors");
    let cs = wmic("Win32_ComputerSystem", "TotalPhysicalMemory");
    let mem = wmic("Win32_PhysicalMemory", "Speed");
    let gpus = wmic("Win32_VideoController", "Name,DriverVersion,CurrentHorizontalResolution,CurrentVerticalResolution,CurrentRefreshRate");
    let board = wmic("Win32_BaseBoard", "Manufacturer,Product");
    let bios = wmic("Win32_BIOS", "SMBIOSBIOSVersion");
    let os = wmic("Win32_OperatingSystem", "Caption,BuildNumber");
    let pd = wmic("Win32_DiskDrive", "Model");
    let vbs_rows = crate::util::cmd("wmic.exe").args(["/namespace:\\\\root\\Microsoft\\Windows\\DeviceGuard", "path", "Win32_DeviceGuard", "get", "VirtualizationBasedSecurityStatus", "/value"]).output()
        .map(|o| parse_wmic(&o.stdout)).unwrap_or_default();
    let vbs = vbs_rows.iter().find_map(|r| r.get("VirtualizationBasedSecurityStatus").and_then(|s| s.parse::<i64>().ok())).map(|n| n > 0);
    let mut gpu = gpus.iter().find(|g| {
        let n = g.get("Name").map(String::as_str).unwrap_or("");
        !n.contains("Basic Display") && !n.contains("Basic Render")
    }).or_else(|| gpus.first()).cloned().unwrap_or_default();
    if gpu.is_empty() { gpu = gpus.first().cloned().unwrap_or_default(); }
    let gpu_name = gpu.get("Name").cloned().unwrap_or_default();
    let gpu_driver = gpu.get("DriverVersion").cloned().unwrap_or_default();
    let w = gpu.get("CurrentHorizontalResolution").and_then(|s| s.parse::<i64>().ok()).unwrap_or(0);
    let h = gpu.get("CurrentVerticalResolution").and_then(|s| s.parse::<i64>().ok()).unwrap_or(0);
    let hz = gpu.get("CurrentRefreshRate").and_then(|s| s.parse::<i64>().ok()).unwrap_or(0);
    let display = if w > 0 && h > 0 { format!("{w} × {h}{}", if hz > 0 { format!(" · {hz} Hz") } else { String::new() }) } else { String::new() };
    let board_str = {
        let m = first(&board, "Manufacturer");
        let p = first(&board, "Product");
        format!("{} {}", m, p).trim().to_string()
    };
    let os_caption = first(&os, "Caption").trim_start_matches("Microsoft ").to_string();
    let os_build = first(&os, "BuildNumber");
    let os_str = if !os_build.is_empty() { format!("{os_caption} ({os_build})").trim().to_string() } else { os_caption };
    let ram_speed = mem.iter().filter_map(|m| m.get("Speed").and_then(|s| s.parse::<i64>().ok())).find(|n| *n > 0);
    let disk_model = first(&pd, "Model");
    json!({
        "cpu": first(&cpu, "Name"),
        "cores": number(&first(&cpu, "NumberOfCores")),
        "threads": number(&first(&cpu, "NumberOfLogicalProcessors")),
        "ramBytes": first(&cs, "TotalPhysicalMemory").parse::<i64>().ok(),
        "ramSpeedMhz": ram_speed,
        "gpu": gpu_name, "gpuDriver": gpu_driver,
        "board": board_str, "bios": first(&bios, "SMBIOSBIOSVersion"), "os": os_str,
        "display": display, "power": power_name(), "diskModel": disk_model,
        "defender": Value::Null, "secureBoot": Value::Null, "tpm": Value::Null, "vbs": vbs,
    })
}

pub fn pc_profile() -> Value {
    static CACHE: OnceLock<Value> = OnceLock::new();
    CACHE.get_or_init(build_pc).clone()
}

pub fn browsers() -> Value {
    let names = ["chrome", "msedge", "firefox", "opera", "brave", "vivaldi", "browser", "yandex"];
    let rows = wmic("Win32_Process", "Name");
    let mut running: Vec<String> = Vec::new();
    for r in rows {
        if let Some(name) = r.get("Name") {
            let low = name.to_ascii_lowercase();
            let base = low.strip_suffix(".exe").unwrap_or(&low);
            if names.contains(&base) && !running.iter().any(|x| x.eq_ignore_ascii_case(base)) { running.push(base.to_string()); }
        }
    }
    json!({ "running": running })
}
