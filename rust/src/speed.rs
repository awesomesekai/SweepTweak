use crate::App;
use serde_json::{json, Value};
use std::io::Read;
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

fn median_of_tail(samples: &[f64], skip_first: bool, max_tail: usize) -> Option<f64> {
    if samples.is_empty() { return None; }
    let mut usable: Vec<f64> = if skip_first && samples.len() > 1 { samples[1..].to_vec() } else { samples.to_vec() };
    if usable.len() > max_tail { usable = usable[usable.len() - max_tail..].to_vec(); }
    usable.sort_by(|a, b| a.total_cmp(b));
    Some(usable[usable.len() / 2])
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

    // Download: 6 parallel workers take 4MB ranges from the 50MB probes for up to 8 seconds.
    let all_down_urls: Vec<String> = probes["download"]["probes"].as_array().into_iter().flatten()
        .filter_map(|p| p["url"].as_str().filter(|u| !u.is_empty()).map(str::to_string)).collect();
    let big_down_urls: Vec<String> = all_down_urls.iter().filter(|u| u.contains("50mb")).cloned().collect();
    // The old build rotated over 50mb and 100kb probes, so only 3 of its 6
    // workers actually downloaded a large file. Keep all 12 streams on 50mb.
    let down_urls: Vec<String> = if big_down_urls.is_empty() { all_down_urls } else { big_down_urls };
    if down_urls.is_empty() { return Err("Яндекс.Интернетометр не вернул download-пробы.".into()); }
    // More download streams than the old PowerShell build (6) so fast
    // connections (300-1000 Mbps) are saturated reliably.
    let down_streams = 12usize;
    let down_chunk: usize = 4 * 1024 * 1024;
    let down_max: usize = 768 * 1024 * 1024;
    let down_target = 8.0f64;
    let mut warm_seen: Vec<String> = Vec::new();
    for du in &down_urls {
        if warm_seen.contains(du) { continue; }
        warm_seen.push(du.clone());
        let warm_range = if du.contains("100kb") { None } else { Some(("Range", "bytes=0-0")) };
        let extra: Vec<(&str, &str)> = warm_range.into_iter().chain(std::iter::once(("User-Agent", UA))).collect();
        let _ = get_bytes(&agent, du, &extra, Some(1024 * 1024));
    }
    set_live(job, "download", json!({"ping": ping_obj, "download": {}}));
    let down_sw = Instant::now();
    let mut down_total = 0usize;
    let mut down_count = 0usize;
    let mut down_samples: Vec<f64> = Vec::new();
    let mut down_start = 0usize;
    while down_sw.elapsed().as_secs_f64() < down_target && (down_total + down_streams * down_chunk) <= down_max && down_count < 80 {
        let round_sw = Instant::now();
        let start_value = down_start;
        let results: Vec<Result<usize, String>> = thread::scope(|scope| {
            let mut handles = Vec::new();
            let agent_ref = &agent;
            for s in 0..down_streams {
                let url = down_urls[s % down_urls.len()].as_str();
                let stream_start = (start_value + s * down_chunk) % (50 * 1024 * 1024);
                let range = format!("bytes={}-{}", stream_start, stream_start + down_chunk - 1);
                handles.push(scope.spawn(move || -> Result<usize, String> {
                    let mut req = agent_ref.get(url).set("User-Agent", UA).set("Referer", REFERER);
                    if !range.is_empty() { req = req.set("Range", &range); }
                    let resp = req.call().map_err(|e| format!("Не удалось измерить загрузку: {e}"))?;
                    if resp.status() != 206 { return Err(format!("Яндекс CDN не принял Range-запрос (HTTP {})", resp.status())); }
                    let mut bytes = Vec::with_capacity(down_chunk);
                    resp.into_reader().take(down_chunk as u64 + 1).read_to_end(&mut bytes).map_err(|e| format!("Не удалось измерить загрузку: {e}"))?;
                    if bytes.len() > down_chunk { return Err("Яндекс CDN вернул больше запрошенного Range-блока.".into()); }
                    if bytes.is_empty() { return Err("Яндекс CDN вернул пустой ответ загрузки.".into()); }
                    Ok(bytes.len())
                }));
            }
            handles.into_iter().map(|h| h.join().unwrap_or_else(|_| Err("download worker failed".into()))).collect()
        });
        let mut got = 0usize;
        for r in results { got += r?; }
        let round_elapsed = round_sw.elapsed().as_secs_f64();
        if round_elapsed <= 0.0 { return Err("Не удалось определить время загрузки.".into()); }
        down_total += got;
        down_count += 1;
        down_samples.push(got as f64 * 8.0 / round_elapsed / 1_000_000.0);
        down_start += down_streams * down_chunk;
        if down_start + down_chunk > 50 * 1024 * 1024 { down_start = 0; }
        let elapsed = down_sw.elapsed().as_secs_f64();
        let live_mbps = r2(down_total as f64 * 8.0 / elapsed / 1_000_000.0);
        set_live(job, "download", json!({
            "ping": ping_obj,
            "download": {"mbps": live_mbps, "bytes": down_total, "seconds": r2(elapsed)}
        }));
    }
    let down_sec = down_sw.elapsed().as_secs_f64();
    if down_total == 0 || down_sec <= 0.0 { return Err("Не удалось измерить загрузку через Яндекс CDN.".into()); }
    let down_mbps = r2(median_of_tail(&down_samples, true, 6).unwrap_or(down_total as f64 * 8.0 / down_sec / 1_000_000.0));
    let down_sec = r2(down_sec);
    let live_download = json!({"mbps": down_mbps, "bytes": down_total, "seconds": down_sec, "samples": down_count, "streams": down_streams});

    // Upload: same Yandex upload endpoints, 6 parallel streams of 8MB for up to 8 seconds.
    let up_urls: Vec<String> = probes["upload"]["probes"].as_array().into_iter().flatten()
        .filter(|p| p["postUrl"].as_str().map(|u| !u.is_empty()).unwrap_or(false) && p["size"].as_u64().unwrap_or(0) > 20000)
        .filter_map(|p| p["postUrl"].as_str().map(str::to_string)).collect();
    if up_urls.is_empty() { return Err("Яндекс.Интернетометр не вернул upload-пробы.".into()); }
    // Same 12-way concurrency as download: the old 6 upload streams could not
    // saturate fast uplinks (the same issue the download side had at 600 Mbps).
    let up_streams = 12usize;
    let up_chunk: usize = 8 * 1024 * 1024;
    let up_max: usize = 768 * 1024 * 1024;
    let up_target = 8.0f64;
    let up_buffer = Arc::new(vec![0u8; up_chunk]);
    set_live(job, "upload", json!({"ping": ping_obj, "download": live_download, "upload": {}}));
    let up_sw = Instant::now();
    let mut up_total = 0usize;
    let mut up_count = 0usize;
    let mut up_samples: Vec<f64> = Vec::new();
    while up_sw.elapsed().as_secs_f64() < up_target && (up_total + up_streams * up_chunk) <= up_max && up_count < 80 {
        let round_sw = Instant::now();
        let results: Vec<Result<usize, String>> = thread::scope(|scope| {
            let mut handles = Vec::new();
            let agent_ref = &agent;
            for s in 0..up_streams {
                let url = up_urls[s % up_urls.len()].as_str();
                let buf = Arc::clone(&up_buffer);
                handles.push(scope.spawn(move || -> Result<usize, String> {
                    let resp = agent_ref.post(url).set("User-Agent", UA).set("Content-Type", "application/octet-stream")
                        .send_bytes(&buf).map_err(|e| format!("Не удалось измерить отдачу: {e}"))?;
                    let _ = read_all(resp);
                    Ok(buf.len())
                }));
            }
            handles.into_iter().map(|h| h.join().unwrap_or_else(|_| Err("upload worker failed".into()))).collect()
        });
        let mut got = 0usize;
        for r in results { got += r?; }
        let round_elapsed = round_sw.elapsed().as_secs_f64();
        if round_elapsed <= 0.0 { return Err("Не удалось определить время отдачи.".into()); }
        up_total += got;
        up_count += 1;
        up_samples.push(got as f64 * 8.0 / round_elapsed / 1_000_000.0);
        let elapsed = up_sw.elapsed().as_secs_f64();
        let live_mbps = r2(up_total as f64 * 8.0 / elapsed / 1_000_000.0);
        set_live(job, "upload", json!({
            "ping": ping_obj, "download": live_download,
            "upload": {"mbps": live_mbps, "bytes": up_total, "seconds": r2(elapsed)}
        }));
    }
    let up_sec = up_sw.elapsed().as_secs_f64();
    if up_total == 0 || up_sec <= 0.0 { return Err("Не удалось измерить отдачу через Яндекс CDN.".into()); }
    let up_mbps = r2(median_of_tail(&up_samples, true, 4).unwrap_or(up_total as f64 * 8.0 / up_sec / 1_000_000.0));
    let up_sec = r2(up_sec);
    let upload = json!({"mbps": up_mbps, "bytes": up_total, "seconds": up_sec, "samples": up_count, "streams": up_streams});
    set_live(job, "info", json!({"ping": ping_obj, "download": live_download, "upload": upload}));

    let mut connection = json!({"ip":"","provider":"","city":"","region":"","country":"","colo":host_of(&best_url),"protocol":"HTTPS","server":"Yandex CDN"});
    let info_agent = ureq::AgentBuilder::new().timeout_connect(Duration::from_secs(8)).timeout_read(Duration::from_secs(8)).tls_connector(connector).build();
    if let Ok(bytes) = get_bytes(&info_agent, "https://ipinfo.io/json", &[("User-Agent", UA)], Some(1024 * 1024)) {
        if let Ok(v) = serde_json::from_slice::<Value>(&bytes) {
            for (dst, src) in [("ip","ip"), ("provider","org"), ("city","city"), ("region","region"), ("country","country")] {
                if let Some(s) = v[src].as_str() { connection[dst] = json!(s); }
            }
        }
    }

    let result = json!({
        "ok": true, "at": chrono::Utc::now().to_rfc3339(), "durationMs": started.elapsed().as_millis() as u64,
        "ping": ping_obj, "http": http, "download": live_download, "upload": upload, "connection": connection,
    });
    let _ = std::fs::write(app.data_dir.join("speedtest.json"), serde_json::to_string(&result).unwrap_or_default());
    Ok(result)
}
