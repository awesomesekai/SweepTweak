use crate::App;
use serde_json::{json, Value};
use std::collections::VecDeque;
use std::io::Read;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

const UA: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";
const REFERER: &str = "https://yandex.ru/internet/";

fn set_live(job: &Arc<Mutex<Value>>, stage: &str, live: Value) {
    let mut s = job.lock().unwrap();
    s["current"] = json!(stage);
    s["live"] = live;
    s["done"] = json!(match stage { "ping" => 1, "download" => 2, "upload" => 3, _ => 4 });
}

fn r1(x: f64) -> f64 { (x * 10.0).round() / 10.0 }
fn r2(x: f64) -> f64 { (x * 100.0).round() / 100.0 }

fn read_all(resp: ureq::Response) -> Result<Vec<u8>, String> {
    let mut out = Vec::new();
    resp.into_reader().read_to_end(&mut out).map_err(|e| e.to_string())?;
    Ok(out)
}

fn get_bytes(agent: &ureq::Agent, url: &str, extra: &[(&str, &str)], max: Option<usize>) -> Result<Vec<u8>, String> {
    let mut req = agent.get(url).set("Referer", REFERER);
    for (k, v) in extra { req = req.set(k, v); }
    let resp = req.call().map_err(|e| e.to_string())?;
    let mut out = Vec::new();
    let mut reader = resp.into_reader();
    let mut buf = [0u8; 65536];
    loop {
        let n = reader.read(&mut buf).map_err(|e| e.to_string())?;
        if n == 0 { break; }
        out.extend_from_slice(&buf[..n]);
        if let Some(limit) = max { if out.len() > limit { return Err("response too large".into()); } }
    }
    Ok(out)
}

fn median_f64(v: &[f64]) -> Option<f64> {
    if v.is_empty() { return None; }
    let mut s = v.to_vec();
    s.sort_by(|a, b| a.total_cmp(b));
    Some(s[s.len() / 2])
}

/// Yandex's getResultSpeed(): trim 10 values on each side when there are
/// enough samples (26+), otherwise trim symmetrically while keeping 6.
fn trimmed_median(samples: &[f64]) -> Option<f64> {
    let len = samples.len();
    if len == 0 { return None; }
    let trim = if len >= 26 { 10usize } else if len > 6 { ((len as f64 - 6.0) / 2.0).round() as usize } else { 0 };
    let trim = trim.min(len / 2);
    median_f64(&samples[trim..len - trim])
}

fn latency_stat(vals: &[f64]) -> Value {
    if vals.is_empty() { return json!({"avg":0.0,"min":0.0,"max":0.0,"jitter":0.0,"loss":0.0,"samples":0}); }
    let min = vals.iter().cloned().fold(f64::INFINITY, f64::min);
    let max = vals.iter().cloned().fold(f64::NEG_INFINITY, f64::max);
    let avg = vals.iter().sum::<f64>() / vals.len() as f64;
    let mut sorted = vals.to_vec();
    sorted.sort_by(|a, b| a.total_cmp(b));
    let median = if sorted.len() % 2 == 1 { sorted[sorted.len() / 2] } else { (sorted[sorted.len() / 2 - 1] + sorted[sorted.len() / 2]) / 2.0 };
    let mut jit = 0.0;
    if vals.len() > 1 { for i in 1..vals.len() { jit += (vals[i] - vals[i - 1]).abs(); } jit /= (vals.len() - 1) as f64; }
    json!({"avg": r1(avg), "min": r1(min), "max": r1(max), "median": r1(median), "jitter": r1(jit), "loss": 0.0, "samples": vals.len()})
}

fn host_of(url: &str) -> String {
    url.trim_start_matches("https://").trim_start_matches("http://").split('/').next().unwrap_or("").to_string()
}

pub fn run(app: &Arc<App>, job: &Arc<Mutex<Value>>) -> Result<Value, String> {
    let started = Instant::now();
    let connector = Arc::new(native_tls::TlsConnector::new().map_err(|e| format!("TLS init: {e}"))?);
    let agent = ureq::AgentBuilder::new()
        .timeout_connect(Duration::from_secs(20))
        .timeout_read(Duration::from_secs(120))
        .timeout_write(Duration::from_secs(120))
        .timeout(Duration::from_secs(30))
        .tls_connector(Arc::clone(&connector))
        .build();

    set_live(job, "ping", json!({"ping": {}}));
    let probes_raw = get_bytes(&agent, "https://yandex.ru/internet/api/v0/get-probes", &[("User-Agent", UA)], Some(2 * 1024 * 1024))
        .map_err(|e| format!("Не удалось получить серверы Яндекс.Интернетометра: {e}"))?;
    let probes: Value = serde_json::from_slice(&probes_raw).map_err(|_| "Яндекс.Интернетометр вернул неожиданный ответ.".to_string())?;

    let latency_urls: Vec<String> = probes["latency"]["probes"].as_array().into_iter().flatten()
        .filter_map(|p| p["url"].as_str().filter(|u| !u.is_empty()).map(str::to_string)).take(3).collect();
    if latency_urls.is_empty() { return Err("Яндекс.Интернетометр не вернул серверы задержки.".into()); }

    let mut all_pings: Vec<f64> = Vec::new();
    let mut best_url = String::new();
    let mut best_min = f64::INFINITY;
    for url in &latency_urls {
        // Warm TLS/connection; Yandex Resource Timing excludes it from TTFB.
        let _ = get_bytes(&agent, url, &[("User-Agent", UA)], Some(1024 * 1024));
        let mut host_min = f64::INFINITY;
        for _ in 0..4 {
            let start = Instant::now();
            match agent.get(url).set("User-Agent", UA).set("Referer", REFERER).call() {
                Ok(resp) => {
                    let ttfb = start.elapsed().as_secs_f64() * 1000.0;
                    let _ = read_all(resp);
                    if ttfb.is_finite() && ttfb >= 0.0 {
                        all_pings.push(ttfb);
                        if ttfb < host_min { host_min = ttfb; }
                        set_live(job, "ping", json!({"ping": latency_stat(&all_pings)}));
                    }
                }
                Err(_) => break,
            }
        }
        if host_min < best_min { best_min = host_min; best_url = url.clone(); }
    }
    if all_pings.is_empty() { return Err("Не удалось измерить задержку до Яндекс CDN.".into()); }
    let mut ping_obj = latency_stat(&all_pings);
    ping_obj["source"] = json!("yandex");
    let mut http = ping_obj.clone();
    if let Some(o) = http.as_object_mut() { o.remove("source"); }

    // ---- Download: 12 continuous Yandex 50MB streams (no Range) for up to 8s.
    // Speed is the median of 3-second sliding-window samples, trimmed like
    // Yandex getResultSpeed(), instead of an average of per-round timings.
    let all_down_urls: Vec<String> = probes["download"]["probes"].as_array().into_iter().flatten()
        .filter_map(|p| p["url"].as_str().filter(|u| !u.is_empty()).map(str::to_string)).collect();
    let big_down_urls: Vec<String> = all_down_urls.iter().filter(|u| u.contains("50mb")).cloned().collect();
    let down_urls: Vec<String> = if big_down_urls.is_empty() { all_down_urls } else { big_down_urls };
    if down_urls.is_empty() { return Err("Яндекс.Интернетометр не вернул download-пробы.".into()); }
    let down_streams = 12usize;
    let down_max: u64 = 768 * 1024 * 1024;
    let down_target = 8.0f64;
    let down_start = Instant::now();
    let down_deadline = down_start + Duration::from_secs_f64(down_target);
    let down_total_arc = Arc::new(AtomicU64::new(0));
    let mut down_window: Vec<f64> = Vec::new();
    let mut down_errors: Vec<String> = Vec::new();
    let down_agent = ureq::AgentBuilder::new()
        .timeout_connect(Duration::from_secs(10))
        .timeout_read(Duration::from_secs(5))
        .timeout_write(Duration::from_secs(10))
        .timeout(Duration::from_secs(12))
        .tls_connector(Arc::clone(&connector))
        .build();
    set_live(job, "download", json!({"ping": ping_obj, "download": {}}));
    thread::scope(|scope| {
        let mut handles = Vec::new();
        for s in 0..down_streams {
            let url = down_urls[s % down_urls.len()].clone();
            let total = Arc::clone(&down_total_arc);
            let agent_ref = &down_agent;
            handles.push(scope.spawn(move || -> Result<u64, String> {
                let mut own = 0u64;
                while Instant::now() < down_deadline && total.load(Ordering::Relaxed) < down_max {
                    let resp = agent_ref.get(&url).set("User-Agent", UA).set("Referer", REFERER).call()
                        .map_err(|e| format!("Не удалось измерить загрузку: {e}"))?;
                    let status = resp.status();
                    if status != 200 && status != 206 { return Err(format!("Неожиданный HTTP {status} при загрузке.")); }
                    let mut reader = resp.into_reader();
                    let mut buf = [0u8; 65536];
                    loop {
                        if Instant::now() >= down_deadline || total.load(Ordering::Relaxed) >= down_max { break; }
                        let n = reader.read(&mut buf).map_err(|e| format!("Не удалось измерить загрузку: {e}"))?;
                        if n == 0 { break; }
                        total.fetch_add(n as u64, Ordering::Relaxed);
                        own += n as u64;
                        if total.load(Ordering::Relaxed) >= down_max { break; }
                    }
                }
                Ok(own)
            }));
        }
        let mut hist: VecDeque<(Instant, u64)> = VecDeque::new();
        hist.push_back((down_start, 0));
        let mut last_live = Instant::now() - Duration::from_secs(1);
        loop {
            if !handles.iter().any(|h| !h.is_finished()) { break; }
            thread::sleep(Duration::from_millis(150));
            let now = Instant::now();
            let tot = down_total_arc.load(Ordering::Relaxed);
            hist.push_back((now, tot));
            while hist.len() > 2 && now.duration_since(hist[1].0).as_secs_f64() >= 3.0 { hist.pop_front(); }
            let (base_t, base_b) = hist.front().copied().unwrap_or((down_start, 0));
            let wt = now.duration_since(base_t).as_secs_f64();
            let current = if wt > 0.0 { (tot.saturating_sub(base_b)) as f64 * 8.0 / wt / 1_000_000.0 } else { 0.0 };
            let elapsed = now.duration_since(down_start).as_secs_f64();
            if elapsed >= 1.0 { down_window.push(current); }
            if now.duration_since(last_live) >= Duration::from_millis(250) {
                last_live = now;
                set_live(job, "download", json!({
                    "ping": ping_obj,
                    "download": {"mbps": r2(current), "bytes": tot, "seconds": r2(elapsed), "streams": down_streams}
                }));
            }
        }
        for h in handles {
            match h.join() {
                Ok(Ok(_)) => {}
                Ok(Err(e)) => down_errors.push(e),
                Err(_) => down_errors.push("download worker failed".into()),
            }
        }
    });
    let elapsed = down_start.elapsed().as_secs_f64();
    let down_total = down_total_arc.load(Ordering::Relaxed);
    if down_total == 0 { return Err(down_errors.into_iter().next().unwrap_or("Не удалось измерить загрузку через Яндекс CDN.".into())); }
    let down_mbps = r2(trimmed_median(&down_window).unwrap_or(down_total as f64 * 8.0 / elapsed / 1_000_000.0));
    let down_sec = r2(elapsed);
    let down_count = down_window.len();
    let down_object = json!({"mbps": down_mbps, "bytes": down_total, "seconds": down_sec, "samples": down_count, "streams": down_streams});

    // ---- Upload: 12 persistent streams, adaptive chunk (64KB -> 8MB) so each
    // request stays responsive; 3s sliding-window median after trimming.
    let up_urls: Vec<String> = probes["upload"]["probes"].as_array().into_iter().flatten()
        .filter(|p| p["postUrl"].as_str().map(|u| !u.is_empty()).unwrap_or(false) && p["size"].as_u64().unwrap_or(0) > 20000)
        .filter_map(|p| p["postUrl"].as_str().map(str::to_string)).collect();
    if up_urls.is_empty() { return Err("Яндекс.Интернетометр не вернул upload-пробы.".into()); }
    let up_streams = 12usize;
    let up_min_chunk: usize = 64 * 1024;
    let up_max_chunk: usize = 8 * 1024 * 1024;
    let up_max: u64 = 768 * 1024 * 1024;
    let up_target = 8.0f64;
    let up_buffer = Arc::new(vec![0u8; up_max_chunk]);
    let up_total_arc = Arc::new(AtomicU64::new(0));
    let up_start = Instant::now();
    let up_deadline = up_start + Duration::from_secs_f64(up_target);
    let mut up_window: Vec<f64> = Vec::new();
    let mut up_errors: Vec<String> = Vec::new();
    set_live(job, "upload", json!({"ping": ping_obj, "download": down_object, "upload": {}}));
    thread::scope(|scope| {
        let mut handles = Vec::new();
        for s in 0..up_streams {
            let url = up_urls[s % up_urls.len()].clone();
            let total = Arc::clone(&up_total_arc);
            let buf = Arc::clone(&up_buffer);
            let agent_ref = &agent;
            handles.push(scope.spawn(move || -> Result<u64, String> {
                let mut own = 0u64;
                let mut chunk = up_min_chunk;
                while Instant::now() < up_deadline && total.load(Ordering::Relaxed) < up_max {
                    let req_start = Instant::now();
                    let resp = agent_ref.post(&url).set("User-Agent", UA).set("Content-Type", "application/octet-stream")
                        .send_bytes(&buf[..chunk]).map_err(|e| format!("Не удалось измерить отдачу: {e}"))?;
                    let _ = read_all(resp);
                    total.fetch_add(chunk as u64, Ordering::Relaxed);
                    own += chunk as u64;
                    let req_secs = req_start.elapsed().as_secs_f64();
                    if req_secs < 0.35 { chunk = (chunk * 2).min(up_max_chunk); }
                    else if req_secs > 1.2 { chunk = (chunk / 2).max(up_min_chunk); }
                }
                Ok(own)
            }));
        }
        let mut hist: VecDeque<(Instant, u64)> = VecDeque::new();
        hist.push_back((up_start, 0));
        let mut last_live = Instant::now() - Duration::from_secs(1);
        loop {
            if !handles.iter().any(|h| !h.is_finished()) { break; }
            thread::sleep(Duration::from_millis(150));
            let now = Instant::now();
            let tot = up_total_arc.load(Ordering::Relaxed);
            hist.push_back((now, tot));
            while hist.len() > 2 && now.duration_since(hist[1].0).as_secs_f64() >= 3.0 { hist.pop_front(); }
            let (base_t, base_b) = hist.front().copied().unwrap_or((up_start, 0));
            let wt = now.duration_since(base_t).as_secs_f64();
            let current = if wt > 0.0 { (tot.saturating_sub(base_b)) as f64 * 8.0 / wt / 1_000_000.0 } else { 0.0 };
            let elapsed = now.duration_since(up_start).as_secs_f64();
            if elapsed >= 1.0 { up_window.push(current); }
            if now.duration_since(last_live) >= Duration::from_millis(250) {
                last_live = now;
                set_live(job, "upload", json!({
                    "ping": ping_obj, "download": down_object,
                    "upload": {"mbps": r2(current), "bytes": tot, "seconds": r2(elapsed), "streams": up_streams}
                }));
            }
        }
        for h in handles {
            match h.join() {
                Ok(Ok(_)) => {}
                Ok(Err(e)) => up_errors.push(e),
                Err(_) => up_errors.push("upload worker failed".into()),
            }
        }
    });
    let up_elapsed = up_start.elapsed().as_secs_f64();
    let up_total = up_total_arc.load(Ordering::Relaxed);
    if up_total == 0 { return Err(up_errors.into_iter().next().unwrap_or("Не удалось измерить отдачу через Яндекс CDN.".into())); }
    let up_mbps = r2(trimmed_median(&up_window).unwrap_or(up_total as f64 * 8.0 / up_elapsed / 1_000_000.0));
    let up_sec = r2(up_elapsed);
    let up_count = up_window.len();
    let upload = json!({"mbps": up_mbps, "bytes": up_total, "seconds": up_sec, "samples": up_count, "streams": up_streams});
    set_live(job, "info", json!({"ping": ping_obj, "download": down_object, "upload": upload}));

    let mut connection = json!({"ip":"","provider":"","city":"","region":"","country":"","colo":host_of(&best_url),"protocol":"HTTPS","server":"Yandex CDN"});
    let info_agent = ureq::AgentBuilder::new().timeout_connect(Duration::from_secs(8)).timeout_read(Duration::from_secs(8)).timeout(Duration::from_secs(10)).tls_connector(connector).build();
    if let Ok(bytes) = get_bytes(&info_agent, "https://ipinfo.io/json", &[("User-Agent", UA)], Some(1024 * 1024)) {
        if let Ok(v) = serde_json::from_slice::<Value>(&bytes) {
            for (dst, src) in [("ip","ip"), ("provider","org"), ("city","city"), ("region","region"), ("country","country")] {
                if let Some(s) = v[src].as_str() { connection[dst] = json!(s); }
            }
        }
    }

    let result = json!({
        "ok": true, "at": chrono::Utc::now().to_rfc3339(), "durationMs": started.elapsed().as_millis() as u64,
        "ping": ping_obj, "http": http, "download": down_object, "upload": upload, "connection": connection,
    });
    let _ = std::fs::write(app.data_dir.join("speedtest.json"), serde_json::to_string(&result).unwrap_or_default());
    Ok(result)
}
