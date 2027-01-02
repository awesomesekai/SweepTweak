//! Built-in local antivirus scanner.
//!
//! Native port of the antivirus section of `engine/Tools.ps1`
//! (Get-AntivirusEngineStatus, Get-ContentFindings, Get-ZipScanDetails,
//! Get-HashLookupInfo, Join-LocalScanResult, Invoke-LocalFileScan,
//! Invoke-LocalFolderScan, Invoke-LocalUrlScan).
//!
//! Files are never executed and are opened read-only. The only external
//! processes are `curl.exe` (fixed feeds/reputation endpoints and the
//! user-supplied URL after validation) and `tar.exe -tf` (ZIP listing).
use rayon::prelude::*;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::fs::{self, File};
use std::io::Read;
use std::net::{Ipv4Addr, Ipv6Addr};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::Instant;

const EICAR: &str = "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*";
const MAX_CONTENT_BYTES: usize = 1_048_576;
const FOLDER_CONTENT_BYTES: usize = 262_144;
const ZIP_MAX_ENTRIES: usize = 200;
const FOLDER_MAX_FILES: usize = 1200;
const HASH_LOOKUP_FOLDER_MAX: usize = 8;
const SMALL_PE_BYTES: u64 = 2048;
const MAX_FOLDER_HASH_BYTES: u64 = 200 * 1024 * 1024;
const CURL_UA: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";
const SWEEPTWEAK_UA: &str = "SweepTweak/1.7.3";

const PE_EXTS: &[&str] = &[".exe", ".dll", ".scr", ".sys", ".ocx", ".cpl", ".com", ".efi", ".mui", ".ax"];
const SCRIPT_EXTS: &[&str] = &[".ps1", ".psm1", ".bat", ".cmd", ".vbs", ".vbe", ".js", ".jse", ".wsf", ".wsh", ".hta"];
const RISKY_EXTS: &[&str] = &[
    ".exe", ".scr", ".bat", ".cmd", ".ps1", ".psm1", ".vbs", ".vbe", ".js", ".jse", ".wsf", ".wsh",
    ".hta", ".lnk", ".pif", ".com", ".cpl", ".msi", ".jar",
];
const HASH_CANDIDATE_EXTS: &[&str] = &[
    ".exe", ".dll", ".scr", ".sys", ".ocx", ".cpl", ".com", ".msi", ".ps1", ".bat", ".cmd", ".vbs",
    ".js", ".hta", ".jar", ".zip",
];
const MACRO_EXTS: &[&str] = &[".docm", ".xlsm", ".pptm", ".dotm", ".xlsb", ".doc", ".xls", ".ppt"];
const OPAQUE_ARCHIVE_EXTS: &[&str] = &[".rar", ".7z", ".tar", ".gz", ".bz2", ".xz"];
const PE_DISGUISE_EXTS: &[&str] = &[
    ".pdf", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx", ".jpg", ".jpeg", ".png", ".gif", ".bmp",
    ".txt", ".rtf", ".zip", ".rar", ".7z", ".mp3", ".mp4", ".avi", ".mkv", ".htm", ".html", ".js",
    ".vbs", ".ps1", ".bat", ".cmd",
];
const SHORTENER_HOSTS: &[&str] = &[
    "bit.ly", "tinyurl.com", "t.co", "is.gd", "v.gd", "cutt.ly", "shorturl.at", "s.id", "clck.ru",
];
const RISKY_TLDS: &[&str] = &[
    "top", "xyz", "click", "work", "gq", "tk", "ml", "cf", "buzz", "rest", "cam", "monster", "quest",
    "sbs", "cfd", "icu", "lol", "shop", "live", "support", "club",
];
const PHISH_WORDS: &[&str] = &[
    "login", "signin", "verify", "account", "secure", "update", "confirm", "password", "wallet",
];

// ---------------------------------------------------------------------------
//  Result model
// ---------------------------------------------------------------------------

#[derive(Clone, Debug)]
struct Detection {
    engine: &'static str,
    category: &'static str,
    result: String,
}

#[derive(Clone, Debug)]
struct Check {
    name: &'static str,
    status: &'static str,
    detail: String,
}

#[derive(Clone, Debug)]
struct Finding {
    severity: &'static str,
    name: String,
}

struct FileAnalysis {
    sha256: String,
    size: u64,
    detections: Vec<Detection>,
    checks: Vec<Check>,
}

struct ZipScan {
    opened: bool,
    entries: usize,
    truncated: bool,
    findings: Vec<Finding>,
    error: String,
}

struct Reputation {
    malicious: bool,
    status: &'static str,
    detail: String,
}

struct ParsedUrl {
    scheme: String,
    host: String,
    port: Option<u16>,
    userinfo: bool,
}

fn finding(severity: &'static str, name: impl Into<String>) -> Finding {
    Finding { severity, name: name.into() }
}

fn det(engine: &'static str, category: &'static str, result: impl Into<String>) -> Detection {
    Detection { engine, category, result: result.into() }
}

fn check(name: &'static str, status: &'static str, detail: impl Into<String>) -> Check {
    Check { name, status, detail: detail.into() }
}

fn round1(value: f64) -> f64 {
    (value * 10.0).round() / 10.0
}

fn now_iso() -> String {
    let secs = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let days = (secs / 86_400) as i64;
    let rem = secs % 86_400;
    let (year, month, day) = civil_from_days(days);
    format!(
        "{:04}-{:02}-{:02}T{:02}:{:02}:{:02}Z",
        year,
        month,
        day,
        rem / 3600,
        (rem % 3600) / 60,
        rem % 60
    )
}

// Howard Hinnant's civil_from_days (days since 1970-01-01 -> y/m/d).
fn civil_from_days(z: i64) -> (i64, u32, u32) {
    let z = z + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = (z - era * 146_097) as u64;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146_096) / 365;
    let y = yoe as i64 + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    (if m <= 2 { y + 1 } else { y }, m as u32, d as u32)
}

#[allow(clippy::too_many_arguments)]
fn join_result(
    kind: &str,
    target: &str,
    display_name: &str,
    sha256: &str,
    size: u64,
    detections: &[Detection],
    checks: &[Check],
    files_scanned: u64,
    skipped_files: u64,
    total_files: u64,
    started: &Instant,
) -> Value {
    let malicious = detections.iter().filter(|d| d.category == "malicious").count();
    let suspicious = detections.iter().filter(|d| d.category == "suspicious").count();
    let verdict = if malicious > 0 {
        "malicious"
    } else if suspicious > 0 {
        "suspicious"
    } else {
        "clean"
    };
    let det_json: Vec<Value> = detections
        .iter()
        .map(|d| json!({"engine": d.engine, "category": d.category, "result": d.result.as_str()}))
        .collect();
    let checks_json: Vec<Value> = checks
        .iter()
        .map(|c| json!({"name": c.name, "status": c.status, "detail": c.detail.as_str()}))
        .collect();
    json!({
        "ok": true,
        "kind": kind,
        "target": target,
        "displayName": display_name,
        "sha256": sha256,
        "size": size,
        "verdict": verdict,
        "detections": det_json,
        "checks": checks_json,
        "filesScanned": files_scanned,
        "skippedFiles": skipped_files,
        "totalFiles": total_files,
        "durationSec": round1(started.elapsed().as_secs_f64()),
        "scannedAt": now_iso(),
    })
}

// ---------------------------------------------------------------------------
//  Public API
// ---------------------------------------------------------------------------

/// Status for `GET /api/antivirus`. Mirrors `Get-AntivirusEngineStatus`
/// (Windows Defender probing is intentionally not performed by the native
/// engine yet, so it is reported as unavailable).
pub fn status(_data_dir: &Path) -> Value {
    json!({
        "ok": true,
        "defenderAvailable": false,
        "defenderSignature": "",
        "defenderUpdated": "",
        "defenderNote": "Служба Защитника Windows отключена или недоступна.",
        "layers": ["heuristics", "hashlookup", "openphish", "urlscan"]
    })
}

/// Scan a single local file (read-only; never executed). Mirrors
/// `Invoke-LocalFileScan`.
pub fn scan_file(_data_dir: &Path, path: &str) -> Result<Value, String> {
    let started = Instant::now();
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return Err("Файл не указан.".to_string());
    }
    let p = absolute_path(Path::new(trimmed));
    let meta = fs::metadata(&p).map_err(|_| format!("Файл не найден: {}", p.display()))?;
    if !meta.is_file() {
        return Err(format!("Файл не найден: {}", p.display()));
    }
    if meta.len() == 0 {
        return Err("Файл пустой — проверять нечего.".to_string());
    }
    let target = p.to_string_lossy().to_string();
    let display_name = match p.file_name() {
        Some(name) => name.to_string_lossy().to_string(),
        None => "file".to_string(),
    };
    let ext = extension_lower(&p);
    let size = meta.len();

    if is_own_exe(&p) {
        let sha = file_sha256(&p).map_err(|e| format!("Не удалось прочитать файл: {e}"))?;
        let checks = vec![check(
            "Собственный файл SweepTweak",
            "ok",
            "Файл входит в состав SweepTweak — эвристики к нему не применяются.",
        )];
        return Ok(join_result(
            "file", &target, &display_name, &sha, size, &[], &checks, 1, 0, 1, &started,
        ));
    }

    let analysis = analyze_file(&p, &display_name, &ext)?;
    Ok(join_result(
        "file",
        &target,
        &display_name,
        &analysis.sha256,
        analysis.size,
        &analysis.detections,
        &analysis.checks,
        1,
        0,
        1,
        &started,
    ))
}

/// Scan a local folder recursively (read-only). Folders larger than the safety
/// limit are refused outright instead of returning a misleading partial scan.
pub fn scan_folder(_data_dir: &Path, path: &str) -> Result<Value, String> {
    let started = Instant::now();
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return Err("Папка не указана.".to_string());
    }
    let root = absolute_path(Path::new(trimmed));
    let meta = fs::metadata(&root).map_err(|_| format!("Папка не найдена: {}", root.display()))?;
    if !meta.is_dir() {
        return Err(format!("Папка не найдена: {}", root.display()));
    }
    if root.parent().is_none() {
        return Err("Полная проверка диска отключена. Выберите конкретную папку с файлами, а не корень диска.".to_string());
    }
    let target = root.to_string_lossy().to_string();
    let display_name = root
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| target.clone());

    let mut total: u64 = 0;
    let mut selected: Vec<PathBuf> = Vec::new();
    collect_files(&root, &mut total, &mut selected, FOLDER_MAX_FILES);
    if total == 0 {
        return Err("В папке нет файлов для проверки.".to_string());
    }
    if selected.len() as u64 != total {
        return Err(format!(
            "В папке {total} файлов — больше безопасного лимита {FOLDER_MAX_FILES}. Полная проверка диска отключена; выберите папку с меньшим числом файлов."
        ));
    }

    let outcomes: Vec<(u64, u64, Vec<Detection>, Option<(PathBuf, usize)>)> = selected.par_iter().map(|p| {
        if is_own_exe(p) {
            return (1, 0, Vec::new(), None);
        }
        let name = match p.file_name() {
            Some(n) => n.to_string_lossy().to_string(),
            None => "file".to_string(),
        };
        let ext = extension_lower(p);
        let size = match fs::metadata(p) {
            Ok(m) if m.is_file() => m.len(),
            _ => return (0, 1, Vec::new(), None),
        };
        let bytes = match read_prefix(p, FOLDER_CONTENT_BYTES) {
            Ok(b) => b,
            Err(_) => return (0, 1, Vec::new(), None),
        };
        let mut findings = content_findings(&bytes, &name, &ext, size);
        if ext == ".zip" && size <= MAX_FOLDER_HASH_BYTES {
            let archive = scan_zip(p);
            if archive.opened {
                for f in &archive.findings {
                    findings.push(finding(f.severity, format!("{} [в {}]", f.name, name)));
                }
            }
        }
        let mut out: Vec<Detection> = Vec::new();
        for f in &findings {
            out.push(det(
                "SweepTweak Heuristics",
                f.severity,
                format!("{} — {}", f.name, name),
            ));
        }
        let candidate = if !findings.is_empty() || is_hash_candidate_ext(&ext) { Some((p.clone(), findings.len())) } else { None };
        (0, 0, out, candidate)
    }).collect();
    let mut detections: Vec<Detection> = Vec::new();
    let mut errors: u64 = 0;
    let mut own_files: u64 = 0;
    // (path, number of content/archive findings)
    let mut candidates: Vec<(PathBuf, usize)> = Vec::new();
    for (own, err, dets, candidate) in outcomes {
        own_files += own;
        errors += err;
        detections.extend(dets);
        if let Some(c) = candidate { candidates.push(c); }
    }

    // Files with local findings are looked up first; stable sort keeps the
    // enumeration order inside both groups.
    candidates.sort_by_key(|(_, count)| if *count > 0 { 0u8 } else { 1u8 });
    let mut lookup_paths: Vec<PathBuf> = Vec::new();
    for (p, _) in candidates.iter() {
        if lookup_paths.len() >= HASH_LOOKUP_FOLDER_MAX {
            break;
        }
        let small_enough = fs::metadata(p).map(|m| m.len() <= MAX_FOLDER_HASH_BYTES).unwrap_or(false);
        if small_enough {
            lookup_paths.push(p.clone());
        }
    }

    let mut lookup_count: u64 = 0;
    let mut lookup_mal: u64 = 0;
    let mut lookup_answered: u64 = 0;
    for p in &lookup_paths {
        match file_sha256(p) {
            Ok(sha) => {
                let rep = hash_lookup(&sha);
                lookup_count += 1;
                if rep.status == "ok" || rep.status == "bad" {
                    lookup_answered += 1;
                }
                if rep.malicious {
                    lookup_mal += 1;
                    let file_name = p
                        .file_name()
                        .map(|n| n.to_string_lossy().to_string())
                        .unwrap_or_default();
                    detections.push(det(
                        "CIRCL hashlookup",
                        "malicious",
                        format!("Хэш известен как вредоносный: {} ({})", file_name, rep.detail),
                    ));
                }
            }
            Err(_) => errors += 1,
        }
    }

    let files_scanned = selected.len() as u64;
    let skipped = total.saturating_sub(files_scanned);
    let mal = detections.iter().filter(|d| d.category == "malicious").count();
    let sus = detections.iter().filter(|d| d.category == "suspicious").count();

    let mut checks: Vec<Check> = Vec::new();
    checks.push(check(
        "Файлы",
        if mal > 0 || sus > 0 { "warn" } else { "ok" },
        format!("Проверено {files_scanned} из {total}"),
    ));

    let rep_status: &'static str = if lookup_mal > 0 {
        "bad"
    } else if lookup_count == 0 || lookup_answered == 0 {
        "skip"
    } else {
        "ok"
    };
    let rep_detail = if lookup_mal > 0 {
        format!("Проверено файлов: {lookup_count}, вредоносных: {lookup_mal}")
    } else if lookup_count == 0 {
        "Подходящих файлов для хэш-проверки не найдено".to_string()
    } else if lookup_answered == 0 {
        format!(
            "Проверено файлов: {lookup_count}, вредоносных: 0; база hashlookup недоступна или хэши не найдены"
        )
    } else {
        format!("Проверено файлов: {lookup_count}, вредоносных: 0")
    };
    checks.push(check("Хэш-репутация CIRCL", rep_status, rep_detail));

    checks.push(check(
        "Ошибки чтения",
        if errors > 0 { "unknown" } else { "ok" },
        if errors > 0 {
            format!("Не удалось прочитать файлов: {errors}")
        } else {
            "Ошибок чтения нет".to_string()
        },
    ));
    if own_files > 0 {
        checks.push(check(
            "Собственные файлы SweepTweak",
            "ok",
            format!("Доверено файлов SweepTweak: {own_files}"),
        ));
    }

    Ok(join_result(
        "folder", &target, &display_name, "", 0, &detections, &checks, files_scanned, skipped, total,
        &started,
    ))
}

/// Scan a link: URL heuristics, OpenPhish/urlscan.io lookups (best effort),
/// download of the content (max 20 MB) via `curl.exe` and local analysis of
/// the downloaded bytes. Mirrors `Invoke-LocalUrlScan`.
///
/// Only public `http(s)` URLs are accepted; anything else (including
/// loopback/private/link-local hosts) returns `Err("URL is not allowed")`.
pub fn scan_url(data_dir: &Path, url: &str) -> Result<Value, String> {
    let started = Instant::now();
    let raw = url.trim();
    let parsed = match parse_http_url(raw) {
        Some(p) => p,
        None => return Err("URL is not allowed".to_string()),
    };
    if !is_allowed_host(&parsed.host) {
        return Err("URL is not allowed".to_string());
    }
    let host = parsed.host.clone();
    let target_url = raw.to_string();
    let mut detections: Vec<Detection> = Vec::new();
    let mut checks: Vec<Check> = Vec::new();

    // --- link heuristics (same flags as Invoke-LocalUrlScan)
    let mut flags: Vec<&'static str> = Vec::new();
    if parsed.scheme != "https" {
        flags.push("нет HTTPS");
    }
    if host.parse::<std::net::IpAddr>().is_ok() {
        flags.push("IP-адрес вместо домена");
    }
    if host.starts_with("xn--") || host.contains(".xn--") {
        flags.push("punycode-домен");
    }
    if parsed.userinfo {
        flags.push("логин или пароль в адресе");
    }
    if let Some(port) = parsed.port {
        if port != 80 && port != 443 {
            flags.push("нестандартный порт");
        }
    }
    if target_url.len() > 200 {
        flags.push("очень длинный адрес");
    }
    if host_in_list(&host, SHORTENER_HOSTS) {
        flags.push("сокращатель ссылок");
    }
    if has_risky_tld(&host) {
        flags.push("домен повышенного риска");
    }
    if has_phish_words(&target_url.to_ascii_lowercase())
        && (host.chars().any(|c| c.is_ascii_digit()) || host.split('.').count() >= 4)
    {
        flags.push("фишинговые слова в адресе");
    }

    let mut url_status: &'static str = "ok";
    let mut url_detail = "Явных признаков фишинга не найдено.".to_string();
    if flags.len() >= 2 {
        url_status = "warn";
        url_detail = format!("Подозрительные признаки: {}", flags.join(", "));
        detections.push(det("Анализ ссылки", "suspicious", url_detail.clone()));
    } else if flags.len() == 1 {
        url_detail = format!("Есть особенность: {}", flags[0]);
    }
    checks.push(check("Анализ ссылки", url_status, url_detail));

    // --- OpenPhish feed
    let (phish_det, phish_check) = openphish_check(&target_url, &host);
    if let Some(d) = phish_det {
        detections.push(d);
    }
    checks.push(phish_check);

    // --- urlscan.io public reports
    let (urlscan_det, urlscan_check_result) = urlscan_check(&host);
    if let Some(d) = urlscan_det {
        detections.push(d);
    }
    checks.push(urlscan_check_result);

    // --- download content to data_dir/av-url-download.tmp
    let tmp = data_dir.join("av-url-download.tmp");
    let _ = fs::create_dir_all(data_dir);
    let _ = fs::remove_file(&tmp);
    let dl = crate::util::cmd("curl.exe")
        .args([
            "-fsSL",
            "--max-time",
            "15",
            "--max-filesize",
            "20000000",
            "--proto",
            "=http,https",
            "--proto-redir",
            "=http,https",
            "--max-redirs",
            "5",
            "-A",
            CURL_UA,
            "-o",
        ])
        .arg(&tmp)
        .arg(raw)
        .output();

    let mut downloaded = false;
    let mut content_sha = String::new();
    let mut content_size: u64 = 0;
    let mut download_status: &'static str = "skip";
    let download_detail;
    match dl {
        Ok(out) if out.status.success() => match fs::metadata(&tmp) {
            Ok(m) if m.is_file() && m.len() > 0 => {
                downloaded = true;
                download_status = "ok";
                content_size = m.len();
                download_detail = format!("Скачано {:.1} КБ.", m.len() as f64 / 1024.0);
            }
            Ok(_) => {
                download_detail = "Сервер вернул пустой ответ — содержимое не проверено.".to_string();
            }
            Err(_) => {
                download_detail = "Файл загрузки не найден — содержимое не проверено.".to_string();
            }
        },
        Ok(out) => {
            let err = String::from_utf8_lossy(&out.stderr).trim().to_string();
            download_detail = if err.is_empty() {
                format!("curl завершился с ошибкой (код {}).", out.status.code().unwrap_or(-1))
            } else {
                format!("Не удалось скачать содержимое: {err}")
            };
        }
        Err(e) => {
            download_detail = format!("Не удалось скачать содержимое: {e}");
        }
    }
    checks.push(check("Содержимое ссылки", download_status, download_detail));

    if downloaded {
        // The temp file is named `*.tmp`; derive the heuristic name/extension
        // from the URL path so script/extension rules still apply.
        let heuristic_name = url_heuristic_name(raw, &host);
        let heuristic_ext = extension_of(&heuristic_name);
        match analyze_file(&tmp, &heuristic_name, &heuristic_ext) {
            Ok(fa) => {
                content_sha = fa.sha256.clone();
                content_size = fa.size;
                for d in fa.detections {
                    detections.push(d);
                }
                for c in fa.checks {
                    checks.push(c);
                }
            }
            Err(e) => {
                checks.push(check("Локальный анализ содержимого", "skip", e));
            }
        }
        let _ = fs::remove_file(&tmp);
    } else {
        let _ = fs::remove_file(&tmp);
    }

    let scanned: u64 = if downloaded { 1 } else { 0 };
    Ok(join_result(
        "url", raw, &host, &content_sha, content_size, &detections, &checks, scanned, 0, scanned,
        &started,
    ))
}

// ---------------------------------------------------------------------------
//  Per-file analysis (shared by scan_file and scan_url content)
// ---------------------------------------------------------------------------

fn analyze_file(path: &Path, heuristic_name: &str, ext: &str) -> Result<FileAnalysis, String> {
    let meta = fs::metadata(path).map_err(|_| "Файл не найден".to_string())?;
    if !meta.is_file() {
        return Err("Файл не найден".to_string());
    }
    let size = meta.len();
    if size == 0 {
        return Err("Файл пустой — проверять нечего.".to_string());
    }
    let sha256 = file_sha256(path).map_err(|e| format!("Не удалось прочитать файл: {e}"))?;
    let bytes = read_prefix(path, MAX_CONTENT_BYTES).map_err(|e| format!("Не удалось прочитать файл: {e}"))?;
    let ext_l = ext.to_ascii_lowercase();
    let findings = content_findings(&bytes, heuristic_name, &ext_l, size);
    let mut detections: Vec<Detection> = findings
        .iter()
        .map(|f| det("SweepTweak Heuristics", f.severity, f.name.clone()))
        .collect();
    let mut checks: Vec<Check> = Vec::new();

    let mut archive_check: Option<Check> = None;
    if ext_l == ".zip" {
        let archive = scan_zip(path);
        if archive.opened {
            for f in &archive.findings {
                detections.push(det("SweepTweak ZIP", f.severity, f.name.clone()));
            }
        }
        archive_check = Some(zip_check(&archive));
    } else if is_opaque_archive_ext(&ext_l) {
        archive_check = Some(check(
            "Архив",
            "unknown",
            "Содержимое RAR/7z/TAR не разбирается без внешнего движка; проверен сам архив по хэшу.",
        ));
    }

    let mal = detections.iter().filter(|d| d.category == "malicious").count();
    let susp = detections.iter().filter(|d| d.category == "suspicious").count();
    let (hstatus, hdetail) = if mal > 0 {
        ("bad", format!("Найдено угроз: {mal}"))
    } else if susp > 0 {
        ("warn", format!("Подозрительных признаков: {susp}"))
    } else {
        ("ok", "Подозрительных признаков не найдено.".to_string())
    };
    checks.push(check("Эвристика SweepTweak", hstatus, hdetail));
    if let Some(c) = archive_check {
        checks.push(c);
    }

    let rep = hash_lookup(&sha256);
    if rep.malicious {
        detections.push(det(
            "CIRCL hashlookup",
            "malicious",
            format!("Хэш известен как вредоносный ({})", rep.detail),
        ));
    }
    checks.push(check("Хэш-репутация CIRCL", rep.status, rep.detail));

    Ok(FileAnalysis { sha256, size, detections, checks })
}

// ---------------------------------------------------------------------------
//  Filesystem helpers
// ---------------------------------------------------------------------------

fn absolute_path(input: &Path) -> PathBuf {
    if input.is_absolute() {
        input.to_path_buf()
    } else {
        match std::env::current_dir() {
            Ok(cwd) => cwd.join(input),
            Err(_) => input.to_path_buf(),
        }
    }
}

fn extension_lower(path: &Path) -> String {
    match path.extension().and_then(|e| e.to_str()) {
        Some(e) if !e.is_empty() => format!(".{}", e.to_ascii_lowercase()),
        _ => String::new(),
    }
}

fn extension_of(name: &str) -> String {
    let base = name.rsplit(|c| c == '/' || c == '\\').next().unwrap_or(name);
    match base.rfind('.') {
        Some(i) if i + 1 < base.len() => base[i..].to_ascii_lowercase(),
        _ => String::new(),
    }
}

fn read_prefix(path: &Path, max: usize) -> Result<Vec<u8>, String> {
    let mut file = File::open(path).map_err(|e| e.to_string())?;
    let mut buf: Vec<u8> = Vec::new();
    let mut chunk = [0u8; 65536];
    while buf.len() < max {
        let want = (max - buf.len()).min(chunk.len());
        let n = file.read(&mut chunk[..want]).map_err(|e| e.to_string())?;
        if n == 0 {
            break;
        }
        buf.extend_from_slice(&chunk[..n]);
    }
    Ok(buf)
}

fn file_sha256(path: &Path) -> Result<String, String> {
    let mut file = File::open(path).map_err(|e| e.to_string())?;
    let mut hasher = Sha256::new();
    let mut buf = [0u8; 65536];
    loop {
        let n = file.read(&mut buf).map_err(|e| e.to_string())?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }
    let digest = hasher.finalize();
    let mut out = String::with_capacity(digest.len() * 2);
    for b in digest.iter() {
        out.push_str(&format!("{:02x}", b));
    }
    Ok(out)
}

fn is_own_exe(path: &Path) -> bool {
    let Ok(exe) = std::env::current_exe() else { return false; };
    let Ok(a) = fs::canonicalize(&exe) else { return false; };
    let Ok(b) = fs::canonicalize(path) else { return false; };
    a == b
}

/// Depth-first enumeration of regular files. Symlinks/junctions are not
/// followed (avoids loops and reading outside the selected tree). Hidden
/// files are included. All files are counted for `totalFiles`, but only the
/// first `limit` are collected for scanning.
fn collect_files(dir: &Path, total: &mut u64, selected: &mut Vec<PathBuf>, limit: usize) {
    let Ok(rd) = fs::read_dir(dir) else { return; };
    let mut entries: Vec<PathBuf> = rd.filter_map(|e| e.ok()).map(|e| e.path()).collect();
    entries.sort();
    for path in entries {
        let Ok(ft) = fs::symlink_metadata(&path).map(|m| m.file_type()) else { continue; };
        if ft.is_dir() {
            collect_files(&path, total, selected, limit);
        } else if ft.is_file() {
            *total += 1;
            if selected.len() < limit {
                selected.push(path);
            }
        }
    }
}

// ---------------------------------------------------------------------------
//  Extension helpers
// ---------------------------------------------------------------------------

fn is_pe_ext(ext: &str) -> bool {
    PE_EXTS.iter().any(|e| *e == ext)
}

fn is_script_ext(ext: &str) -> bool {
    SCRIPT_EXTS.iter().any(|e| *e == ext)
}

fn is_risky_ext(ext: &str) -> bool {
    RISKY_EXTS.iter().any(|e| *e == ext)
}

fn is_hash_candidate_ext(ext: &str) -> bool {
    HASH_CANDIDATE_EXTS.iter().any(|e| *e == ext)
}

fn is_opaque_archive_ext(ext: &str) -> bool {
    OPAQUE_ARCHIVE_EXTS.iter().any(|e| *e == ext)
}

fn is_double_extension(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    let parts: Vec<&str> = lower.split('.').collect();
    if parts.len() < 3 {
        return false;
    }
    let last = parts[parts.len() - 1];
    let prev = parts[parts.len() - 2];
    let doc_like = matches!(
        prev,
        "pdf" | "doc" | "docx" | "xls" | "xlsx" | "ppt" | "pptx" | "jpg" | "jpeg" | "png" | "gif"
            | "bmp" | "txt" | "rtf" | "mp3" | "mp4" | "avi" | "mkv" | "zip" | "rar" | "7z"
    );
    let exec_like = matches!(
        last,
        "exe" | "scr" | "pif" | "bat" | "cmd" | "com" | "js" | "jse" | "vbs" | "vbe" | "ps1"
            | "hta" | "lnk"
    );
    doc_like && exec_like
}

// ---------------------------------------------------------------------------
//  Content heuristics (port of Get-ContentFindings)
// ---------------------------------------------------------------------------

fn is_bidi_control(c: char) -> bool {
    matches!(c, '\u{202A}'..='\u{202E}' | '\u{2066}'..='\u{2069}')
}

fn utf16le_lossy(bytes: &[u8]) -> String {
    let mut units: Vec<u16> = Vec::with_capacity(bytes.len() / 2);
    for chunk in bytes.chunks_exact(2) {
        units.push(u16::from_le_bytes([chunk[0], chunk[1]]));
    }
    String::from_utf16_lossy(&units)
}

fn content_findings(bytes: &[u8], name: &str, ext: &str, total_size: u64) -> Vec<Finding> {
    let mut findings: Vec<Finding> = Vec::new();
    if bytes.is_empty() {
        return findings;
    }
    let ext_l = ext.to_ascii_lowercase();
    let ascii = String::from_utf8_lossy(bytes).to_string();
    // Scripts and other Windows text may be UTF-16LE; inspect both views.
    let utf16 = utf16le_lossy(bytes);
    let all = format!("{}\n{}", ascii, utf16);
    let ascii_lower = ascii.to_ascii_lowercase();
    let all_lower = all.to_lowercase();

    if is_double_extension(name) {
        findings.push(finding("suspicious", "Двойное расширение файла"));
    }
    if is_risky_ext(&ext_l) {
        findings.push(finding("suspicious", format!("Исполняемый или скриптовый тип файла ({ext_l})")));
    }
    if name.chars().any(is_bidi_control) {
        findings.push(finding("suspicious", "Невидимые символы направления текста в имени"));
    }
    if ascii.contains(EICAR) {
        findings.push(finding("malicious", "EICAR тестовый вирус"));
    }

    let is_pe = bytes.len() >= 2 && bytes[0] == b'M' && bytes[1] == b'Z';
    if is_pe {
        if !ext_l.is_empty() && !is_pe_ext(&ext_l) && PE_DISGUISE_EXTS.iter().any(|e| *e == ext_l) {
            findings.push(finding("suspicious", format!("PE-файл с расширением {ext_l}")));
        }
        if ascii_lower.contains("upx0") || ascii_lower.contains("upx1") || ascii_lower.contains("upx!") {
            findings.push(finding("suspicious", "Признак упаковщика UPX"));
        }
        let api_names = [
            "VirtualAllocEx",
            "WriteProcessMemory",
            "CreateRemoteThread",
            "SetWindowsHookEx",
            "URLDownloadToFile",
            "WinExec",
        ];
        let mut api_hits = 0usize;
        for api in api_names.iter() {
            let api_lower = api.to_ascii_lowercase();
            if ascii_lower.contains(api_lower.as_str()) {
                api_hits += 1;
            }
        }
        if api_hits >= 3 {
            findings.push(finding(
                "suspicious",
                format!("Набор опасных Windows API ({api_hits} признаков)"),
            ));
        }
        if ascii_lower.contains("urldownloadtofile") {
            findings.push(finding("suspicious", "PE-файл использует URLDownloadToFile"));
        }
        if total_size < SMALL_PE_BYTES {
            findings.push(finding(
                "suspicious",
                format!("Очень маленький PE-файл ({total_size} байт)"),
            ));
        }
        if all_lower.contains("frombase64string") {
            findings.push(finding("suspicious", "PE-файл использует декодирование Base64 (FromBase64String)"));
        }
        if all_lower.contains("wscript.shell") {
            findings.push(finding("suspicious", "PE-файл ссылается на WScript.Shell"));
        }
        if all_lower.contains("http://") {
            findings.push(finding("suspicious", "PE-файл содержит незащищённый HTTP-адрес"));
        }
        if has_powershell_encoded(&all_lower) {
            findings.push(finding("suspicious", "PE-файл содержит закодированную команду PowerShell"));
        }
    }

    if is_script_ext(&ext_l) {
        let downloads = has_script_download(&all_lower);
        let executes = has_script_execute(&all_lower);
        if downloads {
            findings.push(finding("suspicious", "Скрипт загружает данные из сети"));
        }
        if downloads && executes {
            findings.push(finding("suspicious", "Загрузка и выполнение кода в одном скрипте"));
        }
        if has_hidden_or_encoded(&all_lower) {
            findings.push(finding("suspicious", "Скрытый или закодированный запуск"));
        }
        if all_lower.contains("wscript.shell") || all_lower.contains("activexobject") {
            findings.push(finding("suspicious", "Использование WScript.Shell / ActiveXObject"));
        }
        if has_long_base64(&all) {
            findings.push(finding("suspicious", "Очень длинный base64-блок"));
        }
        if all_lower.contains("frombase64string") {
            findings.push(finding("suspicious", "Декодирование Base64 (FromBase64String)"));
        }
        if all_lower.contains("urldownloadtofile") {
            findings.push(finding("suspicious", "Скрипт использует URLDownloadToFile"));
        }
        if all_lower.contains("http://") {
            findings.push(finding("suspicious", "Незащищённая HTTP-ссылка в скрипте"));
        }
    }

    if MACRO_EXTS.iter().any(|e| *e == ext_l) {
        if all_lower.contains("autoopen")
            || all_lower.contains("auto_open")
            || all_lower.contains("workbook_open")
            || all_lower.contains("document_open")
        {
            findings.push(finding("suspicious", "Автозапуск макроса в документе"));
        }
        if all_lower.contains("wscript.shell")
            || has_call_syntax(&all_lower, "createobject")
            || has_call_syntax(&all_lower, "shell")
        {
            findings.push(finding("suspicious", "Макрос запускает внешние команды"));
        }
    }

    findings
}

fn is_word_byte(b: u8) -> bool {
    b.is_ascii_alphanumeric() || b == b'_'
}

fn contains_word(haystack: &str, word: &str) -> bool {
    let hay = haystack.as_bytes();
    let needle = word.as_bytes();
    if needle.is_empty() || hay.len() < needle.len() {
        return false;
    }
    let mut i = 0usize;
    while i + needle.len() <= hay.len() {
        if &hay[i..i + needle.len()] == needle {
            let before_ok = i == 0 || !is_word_byte(hay[i - 1]);
            let after_ok = i + needle.len() == hay.len() || !is_word_byte(hay[i + needle.len()]);
            if before_ok && after_ok {
                return true;
            }
        }
        i += 1;
    }
    false
}

fn has_script_download(lower: &str) -> bool {
    const DIRECT: &[&str] = &[
        "downloadstring",
        "downloadfile",
        "net.webclient",
        "invoke-webrequest",
        "invoke-restmethod",
        "start-bitstransfer",
    ];
    if DIRECT.iter().any(|k| lower.contains(*k)) {
        return true;
    }
    if lower.contains("bitsadmin") && lower.contains("/transfer") {
        return true;
    }
    if lower.contains("certutil") && lower.contains("-urlcache") {
        return true;
    }
    false
}

fn has_script_execute(lower: &str) -> bool {
    contains_word(lower, "iex")
        || lower.contains("invoke-expression")
        || lower.contains("frombase64string")
        || lower.contains("wscript.shell")
        || lower.contains("activexobject")
        || lower.contains("shellexecute")
}

fn has_call_syntax(lower: &str, ident: &str) -> bool {
    let bytes = lower.as_bytes();
    let needle = ident.as_bytes();
    if needle.is_empty() || needle.len() > bytes.len() {
        return false;
    }
    let mut i = 0usize;
    while i + needle.len() <= bytes.len() {
        if &bytes[i..i + needle.len()] == needle {
            let before_ok = i == 0 || !is_word_byte(bytes[i - 1]);
            if before_ok {
                let mut j = i + needle.len();
                while j < bytes.len()
                    && (bytes[j] == b' ' || bytes[j] == b'\t' || bytes[j] == b'\r' || bytes[j] == b'\n')
                {
                    j += 1;
                }
                if j < bytes.len() && bytes[j] == b'(' {
                    return true;
                }
            }
        }
        i += 1;
    }
    false
}

fn has_long_base64(s: &str) -> bool {
    let mut run = 0usize;
    for b in s.bytes() {
        if b.is_ascii_alphanumeric() || b == b'+' || b == b'/' {
            run += 1;
            if run >= 400 {
                return true;
            }
        } else {
            run = 0;
        }
    }
    false
}

/// Trim wrapping punctuation commonly found around command-line tokens.
fn clean_token(token: &str) -> &str {
    token.trim_matches(|c: char| {
        c == '"' || c == '\'' || c == '`' || c == '(' || c == ')' || c == '{' || c == '}' || c == ';' || c == ','
    })
}

fn is_enc_flag(token: &str) -> bool {
    let t = clean_token(token);
    t == "-enc" || t == "-encodedcommand"
}

fn base64_prefix_len(token: &str) -> usize {
    let t = clean_token(token);
    t.bytes().take_while(|b| b.is_ascii_alphanumeric() || *b == b'+' || *b == b'/' || *b == b'=').count()
}

fn has_word_end_after(token: &str, prefix: &str) -> bool {
    match token.strip_prefix(prefix) {
        Some(rest) => match rest.chars().next() {
            None => true,
            Some(c) => !(c.is_ascii_alphanumeric() || c == '_'),
        },
        None => false,
    }
}

/// `-WindowStyle Hidden`, `-w h[idden]` or `-enc[odedcommand] <base64>`.
fn has_hidden_or_encoded(lower: &str) -> bool {
    let tokens: Vec<&str> = lower.split_whitespace().collect();
    let mut i = 0usize;
    while i < tokens.len() {
        let t = clean_token(tokens[i]);
        if t == "-windowstyle" {
            if let Some(next) = tokens.get(i + 1) {
                if clean_token(next).starts_with("hidden") {
                    return true;
                }
            }
        }
        if t == "-w" {
            if let Some(next) = tokens.get(i + 1) {
                let n = clean_token(next);
                if n == "h" || has_word_end_after(n, "hidden") {
                    return true;
                }
            }
        }
        if is_enc_flag(t) {
            if let Some(next) = tokens.get(i + 1) {
                if base64_prefix_len(next) >= 16 {
                    return true;
                }
            }
        }
        i += 1;
    }
    false
}

/// A `powershell` command line followed by `-enc[odedcommand] <base64>`.
fn has_powershell_encoded(lower: &str) -> bool {
    let tokens: Vec<&str> = lower.split_whitespace().collect();
    let mut i = 0usize;
    while i < tokens.len() {
        if tokens[i].contains("powershell") {
            let end = (i + 16).min(tokens.len());
            let mut j = i + 1;
            while j < end {
                if is_enc_flag(tokens[j]) {
                    if let Some(next) = tokens.get(j + 1) {
                        if base64_prefix_len(next) >= 16 {
                            return true;
                        }
                    }
                }
                j += 1;
            }
        }
        i += 1;
    }
    false
}

// ---------------------------------------------------------------------------
//  ZIP listing via tar.exe -tf (port of Get-ZipScanDetails, names only)
// ---------------------------------------------------------------------------

fn scan_zip(path: &Path) -> ZipScan {
    let mut z = ZipScan { opened: false, entries: 0, truncated: false, findings: Vec::new(), error: String::new() };
    let output = match crate::util::cmd("tar.exe").arg("-tf").arg(path).output() {
        Ok(o) => o,
        Err(e) => {
            z.error = e.to_string();
            return z;
        }
    };
    if !output.status.success() {
        let err = String::from_utf8_lossy(&output.stderr).trim().to_string();
        z.error = if err.is_empty() {
            format!("tar.exe завершился с кодом {}", output.status.code().unwrap_or(-1))
        } else {
            err
        };
        return z;
    }
    z.opened = true;
    let text = String::from_utf8_lossy(&output.stdout);
    for raw in text.lines() {
        let name = raw.trim_end_matches('\r');
        if name.trim().is_empty() {
            continue;
        }
        let norm = name.replace('\\', "/");
        if norm.ends_with('/') {
            continue;
        }
        if z.entries >= ZIP_MAX_ENTRIES {
            z.truncated = true;
            break;
        }
        z.entries += 1;
        let lower = norm.to_ascii_lowercase();
        if lower.split('/').any(|part| part == "..") {
            z.findings.push(finding("suspicious", format!("Путь архива с выходом из папки: {name}")));
        }
        let file_part = lower.rsplit('/').next().unwrap_or(&lower);
        if is_double_extension(file_part) {
            z.findings.push(finding("suspicious", format!("Двойное расширение внутри архива: {name}")));
        }
        if file_part == "vbaproject.bin" {
            z.findings.push(finding("suspicious", format!("Документ содержит макросы vbaProject.bin: {name}")));
        }
        let entry_ext = extension_of(file_part);
        if is_risky_ext(&entry_ext) {
            z.findings.push(finding(
                "suspicious",
                format!("Исполняемый или скриптовый файл внутри архива: {name}"),
            ));
        }
    }
    z
}

fn zip_check(z: &ZipScan) -> Check {
    if !z.opened {
        return check("Архив ZIP", "unknown", format!("Не удалось открыть: {}", z.error));
    }
    let mut detail = format!("ZIP: записей {}", z.entries);
    if z.truncated {
        detail.push_str(", лимит 200 записей");
    }
    if !z.findings.is_empty() {
        detail.push_str(&format!(", подозрительных признаков: {}", z.findings.len()));
    }
    let status = if !z.findings.is_empty() {
        "warn"
    } else if z.truncated {
        "unknown"
    } else {
        "ok"
    };
    check("Архив ZIP", status, detail)
}

// ---------------------------------------------------------------------------
//  Reputation lookups (CIRCL hashlookup via curl.exe)
// ---------------------------------------------------------------------------

fn known_malicious(value: Option<&Value>) -> Option<String> {
    match value {
        Some(Value::String(s)) => {
            let t = s.trim();
            if t.is_empty()
                || t.eq_ignore_ascii_case("false")
                || t.eq_ignore_ascii_case("none")
                || t.eq_ignore_ascii_case("no")
            {
                None
            } else {
                Some(t.to_string())
            }
        }
        Some(Value::Bool(true)) => Some("true".to_string()),
        Some(Value::Number(n)) => {
            if n.as_i64().unwrap_or(0) != 0 {
                Some(n.to_string())
            } else {
                None
            }
        }
        _ => None,
    }
}

fn hash_lookup(sha256: &str) -> Reputation {
    let url = format!("https://hashlookup.circl.lu/lookup/sha256/{}", sha256.to_ascii_lowercase());
    let output = crate::util::cmd("curl.exe")
        .args([
            "-sS",
            "--max-time",
            "8",
            "--connect-timeout",
            "4",
            "-A",
            SWEEPTWEAK_UA,
            "-w",
            "\n%{http_code}",
            url.as_str(),
        ])
        .output();
    let output = match output {
        Ok(o) => o,
        Err(e) => {
            return Reputation {
                malicious: false,
                status: "skip",
                detail: format!("hashlookup недоступен: {e}"),
            };
        }
    };
    let stdout = String::from_utf8_lossy(&output.stdout).to_string();
    let stdout_trimmed = stdout.trim_end_matches(|c| c == '\r' || c == '\n');
    let (body, code) = match stdout_trimmed.rsplit_once('\n') {
        Some((body, code)) => (body.trim_end_matches('\r'), code.trim().parse::<u16>().unwrap_or(0)),
        None => ("", 0),
    };
    if code == 0 {
        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
        let reason = if stderr.is_empty() {
            format!("curl завершился с кодом {}", output.status.code().unwrap_or(-1))
        } else {
            stderr
        };
        return Reputation { malicious: false, status: "skip", detail: format!("hashlookup недоступен: {reason}") };
    }
    if code == 404 {
        return Reputation {
            malicious: false,
            status: "skip",
            detail: "В открытой базе hashlookup не найден".to_string(),
        };
    }
    if code != 200 {
        return Reputation { malicious: false, status: "skip", detail: format!("hashlookup: HTTP {code}") };
    }
    let info: Value = match serde_json::from_str(body) {
        Ok(v) => v,
        Err(_) => {
            return Reputation {
                malicious: false,
                status: "skip",
                detail: "hashlookup вернул неожиданный ответ".to_string(),
            };
        }
    };
    let file_name = info.get("FileName").and_then(Value::as_str).unwrap_or("").trim().to_string();
    if let Some(mal) = known_malicious(info.get("KnownMalicious")) {
        return Reputation { malicious: true, status: "bad", detail: format!("KnownMalicious: {mal}") };
    }
    if !file_name.is_empty() {
        return Reputation {
            malicious: false,
            status: "ok",
            detail: format!("Есть в открытой базе: {file_name}"),
        };
    }
    Reputation { malicious: false, status: "ok", detail: "Хэш есть в открытой базе hashlookup".to_string() }
}

// ---------------------------------------------------------------------------
//  URL validation and feed checks
// ---------------------------------------------------------------------------

fn parse_port(s: &str) -> Option<u16> {
    if s.is_empty() || s.len() > 5 || !s.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    let v: u16 = s.parse().ok()?;
    if v == 0 {
        return None;
    }
    Some(v)
}

fn parse_http_url(raw: &str) -> Option<ParsedUrl> {
    let raw = raw.trim();
    if raw.is_empty() || raw.len() > 8192 {
        return None;
    }
    if raw.chars().any(|c| c.is_control() || c.is_whitespace()) {
        return None;
    }
    let scheme_end = raw.find("://")?;
    let scheme = raw[..scheme_end].to_ascii_lowercase();
    if scheme != "http" && scheme != "https" {
        return None;
    }
    let rest = &raw[scheme_end + 3..];
    let authority_end = rest.find(|c| c == '/' || c == '?' || c == '#').unwrap_or(rest.len());
    let authority = &rest[..authority_end];
    if authority.is_empty() || authority.contains('\\') {
        return None;
    }
    let (userinfo, hostport) = match authority.rfind('@') {
        Some(i) => (true, &authority[i + 1..]),
        None => (false, authority),
    };
    if hostport.is_empty() {
        return None;
    }
    let host: String;
    let mut port: Option<u16> = None;
    if let Some(after_open) = hostport.strip_prefix('[') {
        let close = after_open.find(']')?;
        let inner = &after_open[..close];
        if inner.is_empty() || inner.contains('%') || inner.parse::<Ipv6Addr>().is_err() {
            return None;
        }
        host = inner.to_ascii_lowercase();
        let tail = &after_open[close + 1..];
        if !tail.is_empty() {
            let p = tail.strip_prefix(':')?;
            port = Some(parse_port(p)?);
        }
    } else {
        if hostport.contains('[') || hostport.contains(']') {
            return None;
        }
        match hostport.rfind(':') {
            Some(i) => {
                let h = &hostport[..i];
                if h.is_empty() || h.contains(':') {
                    return None;
                }
                host = h.to_ascii_lowercase();
                port = Some(parse_port(&hostport[i + 1..])?);
            }
            None => {
                host = hostport.to_ascii_lowercase();
            }
        }
    }
    let host = host.trim_end_matches('.').to_string();
    if host.is_empty() {
        return None;
    }
    Some(ParsedUrl { scheme, host, port, userinfo })
}

fn is_numeric_label(label: &str) -> bool {
    if label.chars().all(|c| c.is_ascii_digit()) {
        return true;
    }
    if let Some(hex) = label.strip_prefix("0x") {
        return !hex.is_empty() && hex.chars().all(|c| c.is_ascii_hexdigit());
    }
    false
}

fn is_public_v4(ip: Ipv4Addr) -> bool {
    let o = ip.octets();
    let a = o[0];
    let b = o[1];
    if a == 0 || a == 10 || a == 127 {
        return false;
    }
    if a == 100 && (64..=127).contains(&b) {
        return false; // 100.64.0.0/10 CGNAT
    }
    if a == 169 && b == 254 {
        return false; // link-local
    }
    if a == 172 && (16..=31).contains(&b) {
        return false;
    }
    if a == 192 && b == 168 {
        return false;
    }
    if a == 192 && b == 0 && (o[2] == 0 || o[2] == 2) {
        return false; // 192.0.0.0/24, 192.0.2.0/24
    }
    if a == 198 && (b == 18 || b == 19) {
        return false; // benchmarking
    }
    if a == 198 && b == 51 && o[2] == 100 {
        return false; // TEST-NET-2
    }
    if a == 203 && b == 0 && o[2] == 113 {
        return false; // TEST-NET-3
    }
    if a == 192 && b == 88 && o[2] == 99 {
        return false; // 6to4 relay anycast
    }
    if a >= 224 {
        return false; // multicast, reserved, broadcast
    }
    true
}

fn is_public_v6(ip: Ipv6Addr) -> bool {
    let s = ip.segments();
    // ::, ::1, IPv4-compatible and IPv4-mapped (::ffff:a.b.c.d)
    if s[0] == 0 && s[1] == 0 && s[2] == 0 && s[3] == 0 && s[4] == 0 && (s[5] == 0 || s[5] == 0xffff) {
        let v4 = Ipv4Addr::new((s[6] >> 8) as u8, s[6] as u8, (s[7] >> 8) as u8, s[7] as u8);
        return is_public_v4(v4);
    }
    if (s[0] & 0xfe00) == 0xfc00 {
        return false; // fc00::/7 unique local
    }
    if (s[0] & 0xffc0) == 0xfe80 || (s[0] & 0xffc0) == 0xfec0 {
        return false; // link-local / site-local
    }
    if (s[0] & 0xff00) == 0xff00 {
        return false; // multicast
    }
    if s[0] == 0x2001 && s[1] == 0x0db8 {
        return false; // documentation
    }
    if s[0] == 0x0100 && s[1] == 0 && s[2] == 0 && s[3] == 0 {
        return false; // discard-only
    }
    if s[0] == 0x2001 && ((s[1] & 0xfff0) == 0x0010 || (s[1] & 0xfff0) == 0x0020) {
        return false; // ORCHID / ORCHIDv2
    }
    if s[0] == 0x0064 && s[1] == 0xff9b && s[2] == 0 && s[3] == 0 && s[4] == 0 && s[5] == 0 {
        let v4 = Ipv4Addr::new((s[6] >> 8) as u8, s[6] as u8, (s[7] >> 8) as u8, s[7] as u8);
        return is_public_v4(v4); // NAT64
    }
    true
}

/// Reject loopback/private/link-local/reserved destinations, local-only
/// hostnames and legacy numeric IPv4 spellings curl would accept.
fn is_allowed_host(host: &str) -> bool {
    let h = host.trim_end_matches('.').to_ascii_lowercase();
    if h.is_empty() || h.len() > 253 {
        return false;
    }
    if h.contains(':') {
        return match h.parse::<Ipv6Addr>() {
            Ok(v6) => is_public_v6(v6),
            Err(_) => false,
        };
    }
    if let Ok(v4) = h.parse::<Ipv4Addr>() {
        return is_public_v4(v4);
    }
    if h.chars().any(|c| c.is_ascii() && !(c.is_ascii_alphanumeric() || c == '-' || c == '.' || c == '_')) {
        return false;
    }
    if h.chars().any(|c| c.is_control() || c.is_whitespace()) {
        return false;
    }
    if h == "localhost"
        || h.ends_with(".localhost")
        || h == "localhost.localdomain"
        || h.ends_with(".localhost.localdomain")
    {
        return false;
    }
    if h == "local"
        || h == "internal"
        || h == "lan"
        || h == "home.arpa"
        || h.ends_with(".local")
        || h.ends_with(".internal")
        || h.ends_with(".lan")
        || h.ends_with(".home.arpa")
    {
        return false;
    }
    let labels: Vec<&str> = h.split('.').collect();
    if labels.iter().all(|l| !l.is_empty() && is_numeric_label(l)) {
        return false; // 2130706433, 127.1, 0x7f.0.0.1, 0177.0.0.1 ...
    }
    if !h.contains('.') {
        return false; // single-label intranet host
    }
    true
}

fn host_in_list(host: &str, list: &[&str]) -> bool {
    list.iter().any(|d| {
        host == *d || match host.strip_suffix(*d) {
            Some(prefix) => prefix.ends_with('.'),
            None => false,
        }
    })
}

fn has_risky_tld(host: &str) -> bool {
    match host.rsplit('.').next() {
        Some(tld) => RISKY_TLDS.iter().any(|t| *t == tld),
        None => false,
    }
}

fn has_phish_words(url_lower: &str) -> bool {
    PHISH_WORDS.iter().any(|w| url_lower.contains(*w))
}

fn percent_encode_component(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for b in s.bytes() {
        if b.is_ascii_alphanumeric() || b == b'-' || b == b'_' || b == b'.' || b == b'~' {
            out.push(b as char);
        } else {
            out.push_str(&format!("%{:02X}", b));
        }
    }
    out
}

fn curl_stdout(args: &[&str]) -> Result<String, String> {
    let output = crate::util::cmd("curl.exe").args(args).output().map_err(|e| e.to_string())?;
    if !output.status.success() {
        let err = String::from_utf8_lossy(&output.stderr).trim().to_string();
        return Err(if err.is_empty() {
            format!("curl завершился с кодом {}", output.status.code().unwrap_or(-1))
        } else {
            err
        });
    }
    Ok(String::from_utf8_lossy(&output.stdout).to_string())
}

fn openphish_check(target_url: &str, host: &str) -> (Option<Detection>, Check) {
    let fetched = curl_stdout(&[
        "-fsSL",
        "--max-time",
        "15",
        "-A",
        SWEEPTWEAK_UA,
        "https://openphish.com/feed.txt",
    ]);
    let feed = match fetched {
        Ok(t) => t,
        Err(e) => {
            return (
                None,
                check("OpenPhish", "skip", format!("OpenPhish недоступен: {e}")),
            );
        }
    };
    let lines: Vec<&str> = feed.lines().map(|l| l.trim()).filter(|l| !l.is_empty()).collect();
    let target_lower = target_url.to_ascii_lowercase();
    let mut matched = false;
    for line in &lines {
        if *line == target_url || *line == target_url.trim() {
            matched = true;
            break;
        }
        if let Some(p) = parse_http_url(line) {
            if p.host == host {
                let prefix = line.trim_end_matches('/').to_ascii_lowercase();
                if !prefix.is_empty() && target_lower.starts_with(&prefix) {
                    matched = true;
                    break;
                }
            }
        }
    }
    if matched {
        (
            Some(det("OpenPhish", "malicious", "Ссылка есть в актуальном фишинг-фиде.")),
            check("OpenPhish", "bad", "Ссылка найдена в OpenPhish."),
        )
    } else {
        (
            None,
            check("OpenPhish", "ok", format!("В OpenPhish не найдена (фид {} ссылок).", lines.len())),
        )
    }
}

fn urlscan_check(host: &str) -> (Option<Detection>, Check) {
    let query = percent_encode_component(host);
    let url = format!("https://urlscan.io/api/v1/search/?q=domain:{query}&size=5");
    let fetched = curl_stdout(&["-fsSL", "--max-time", "10", "-A", SWEEPTWEAK_UA, url.as_str()]);
    let text = match fetched {
        Ok(t) => t,
        Err(e) => {
            return (None, check("urlscan.io", "skip", format!("urlscan.io недоступен: {e}")));
        }
    };
    let value: Value = match serde_json::from_str(&text) {
        Ok(v) => v,
        Err(_) => {
            return (None, check("urlscan.io", "skip", "urlscan.io вернул неожиданный ответ."));
        }
    };
    let results = value.get("results").and_then(Value::as_array);
    let count = results.map(|r| r.len()).unwrap_or(0);
    if count == 0 {
        return (None, check("urlscan.io", "skip", "В urlscan.io нет публичных отчётов по домену."));
    }
    let bad = results
        .map(|arr| {
            arr.iter().any(|r| {
                r.pointer("/verdicts/overall/malicious").and_then(Value::as_bool).unwrap_or(false)
            })
        })
        .unwrap_or(false);
    if bad {
        (
            Some(det(
                "urlscan.io",
                "suspicious",
                "В публичных отчётах urlscan.io есть вредоносная оценка.",
            )),
            check("urlscan.io", "bad", "В публичных отчётах urlscan.io есть вредоносная оценка."),
        )
    } else {
        (None, check("urlscan.io", "ok", "Публичные отчёты urlscan.io без вредоносной оценки."))
    }
}

/// Last non-empty path segment of the URL (used as heuristic file name for
/// the downloaded temp file; the temp path itself ends with `.tmp`).
fn url_heuristic_name(raw: &str, host: &str) -> String {
    let after_scheme = match raw.find("://") {
        Some(i) => &raw[i + 3..],
        None => raw,
    };
    let authority_end = after_scheme
        .find(|c| c == '/' || c == '?' || c == '#')
        .unwrap_or(after_scheme.len());
    let tail = &after_scheme[authority_end..];
    let path_part = tail.split(|c| c == '?' || c == '#').next().unwrap_or("");
    let last = path_part.rsplit('/').find(|s| !s.is_empty()).unwrap_or("");
    if last.is_empty() {
        host.to_string()
    } else {
        last.to_string()
    }
}
