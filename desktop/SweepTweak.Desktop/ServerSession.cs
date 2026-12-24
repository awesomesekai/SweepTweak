using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Net.Http;
using System.Security.Principal;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace SweepTweak.Desktop;

/// <summary>
/// Manages the bundled PowerShell SweepTweak server that powers the WebView2 UI.
/// </summary>
internal sealed class ServerSession : IDisposable
{
    private static readonly HttpClient Http = new() { Timeout = TimeSpan.FromSeconds(2) };
    private static readonly object DiagLock = new();
    private Process? _process;
    private string _url = "";
    private string _token = "";

    public string DataDir { get; }
    public string CurrentUrl => _url;

    public ServerSession()
    {
        DataDir = ResolveDataDir();
    }

    public static string GetLocalAppData()
    {
        var local = Environment.GetEnvironmentVariable("LOCALAPPDATA");
        if (string.IsNullOrWhiteSpace(local)) local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        if (string.IsNullOrWhiteSpace(local))
        {
            var user = Environment.GetEnvironmentVariable("USERPROFILE");
            if (!string.IsNullOrWhiteSpace(user)) local = Path.Combine(user, "AppData", "Local");
        }
        if (string.IsNullOrWhiteSpace(local) || !Path.IsPathRooted(local)) local = AppContext.BaseDirectory;
        return local;
    }

    public static string ResolveDataDir()
    {
        foreach (var name in new[] { "SWEEPTWEAK_DATA_DIR", "LC_DATA_DIR", "PCC_DATA_DIR" })
        {
            var value = Environment.GetEnvironmentVariable(name);
            if (!string.IsNullOrWhiteSpace(value)) return Path.GetFullPath(value);
        }
        try
        {
            var overrideFile = Path.Combine(AppContext.BaseDirectory, "data-dir.txt");
            if (File.Exists(overrideFile))
            {
                var value = File.ReadAllText(overrideFile).Trim();
                if (value.Length > 0)
                {
                    if (!Path.IsPathRooted(value)) value = Path.Combine(AppContext.BaseDirectory, value);
                    return Path.GetFullPath(value);
                }
            }
        }
        catch { }
        var primary = Path.Combine(GetLocalAppData(), "SweepTweak");
        if (CanWriteDirectory(primary)) return primary;

        // Some restricted Windows environments deny writes to the real user profile.
        // Keep the desktop app usable there with a profile next to the executable.
        var fallback = Path.Combine(AppContext.BaseDirectory, "data");
        try { Directory.CreateDirectory(fallback); } catch { }
        TrySeedFallbackProfile(primary, fallback);
        Diag($"primary data dir is not writable ({primary}); using fallback: {fallback}");
        return fallback;
    }

    private static bool CanWriteDirectory(string dir)
    {
        try
        {
            Directory.CreateDirectory(dir);
            var probe = Path.Combine(dir, ".sweeptweak-write-test.tmp");
            using (new FileStream(probe, FileMode.Create, FileAccess.Write, FileShare.None, 1, FileOptions.DeleteOnClose)) { }
            return true;
        }
        catch { return false; }
    }

    private static void TrySeedFallbackProfile(string primary, string fallback)
    {
        try
        {
            if (!Directory.Exists(primary)) return;
            if (File.Exists(Path.Combine(fallback, "settings.json"))) return;
            foreach (var file in Directory.EnumerateFiles(primary, "*", SearchOption.AllDirectories))
            {
                var rel = Path.GetRelativePath(primary, file);
                if (rel.Equals("runtime.json", StringComparison.OrdinalIgnoreCase)) continue;
                if (rel.StartsWith("webview2" + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase)) continue;
                if (rel.EndsWith(".tmp", StringComparison.OrdinalIgnoreCase)) continue;
                var dest = Path.Combine(fallback, rel);
                var destDir = Path.GetDirectoryName(dest);
                if (!string.IsNullOrEmpty(destDir)) Directory.CreateDirectory(destDir);
                if (!File.Exists(dest)) File.Copy(file, dest);
            }
        }
        catch { }
    }

    private string RuntimeFile => Path.Combine(DataDir, "runtime.json");
    private string ServerScript => Path.Combine(AppContext.BaseDirectory, "runtime", "web", "server.ps1");

    public async Task<string> StartAsync(CancellationToken cancellationToken = default)
    {
        if (!File.Exists(ServerScript))
            throw new FileNotFoundException("Не найден встроенный сервер SweepTweak: " + ServerScript);
        Directory.CreateDirectory(DataDir);
        Diag($"start dataDir={DataDir} localAppData={Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData)} temp={Path.GetTempPath()} sw={Environment.GetEnvironmentVariable("SWEEPTWEAK_DATA_DIR")}; server={ServerScript}; runtime={RuntimeFile}");
        using (var identity = WindowsIdentity.GetCurrent())
        {
            var principal = new WindowsPrincipal(identity);
            Diag($"identity={identity.Name}; admin={principal.IsInRole(WindowsBuiltInRole.Administrator)}; user={Environment.UserName}; x64={Environment.Is64BitProcess}");
        }

        await StopExistingAsync(cancellationToken).ConfigureAwait(false);

        var dataDirArg = DataDir.Replace("\"", "\\\"");
        var process = new ProcessStartInfo
        {
            FileName = GetPowerShellPath(),
            Arguments = $"-NoLogo -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File \"{ServerScript}\" -DataDir \"{dataDirArg}\"",
            WorkingDirectory = AppContext.BaseDirectory,
            UseShellExecute = false,
            CreateNoWindow = true,
            WindowStyle = ProcessWindowStyle.Hidden,
            RedirectStandardOutput = true,
            RedirectStandardError = true
        };
        process.Environment["SWEEPTWEAK_DATA_DIR"] = DataDir;
        process.Environment["SWEEPTWEAK_DESKTOP"] = "1";
        Diag("child env SWEEPTWEAK_DATA_DIR=" + process.Environment["SWEEPTWEAK_DATA_DIR"]);
        _process = Process.Start(process) ?? throw new InvalidOperationException("Не удалось запустить PowerShell для локального сервера.");
        _process.OutputDataReceived += (_, e) => { if (e.Data != null) Diag("server.out: " + e.Data); };
        _process.ErrorDataReceived += (_, e) => { if (e.Data != null) Diag("server.err: " + e.Data); };
        _process.BeginOutputReadLine();
        _process.BeginErrorReadLine();
        Diag("spawned server pid=" + _process.Id);

        var deadline = DateTime.UtcNow.AddSeconds(30);
        var lastWaitLog = DateTime.MinValue;
        while (DateTime.UtcNow < deadline)
        {
            cancellationToken.ThrowIfCancellationRequested();
            if (_process.HasExited)
                throw new InvalidOperationException($"Локальный сервер завершился при запуске (код {_process.ExitCode}).");

            var info = await ReadRuntimeAsync().ConfigureAwait(false);
            if ((DateTime.UtcNow - lastWaitLog).TotalSeconds >= 1)
            {
                Diag($"waiting pid={_process.Id}; runtimeExists={File.Exists(RuntimeFile)}; info={(info == null ? "null" : info.Pid.ToString())}");
                lastWaitLog = DateTime.UtcNow;
            }
            if (info != null && info.Pid == _process.Id && IsLocalUrl(info.Url))
            {
                _url = info.Url;
                _token = info.Token;
                return _url;
            }
            await Task.Delay(200, cancellationToken).ConfigureAwait(false);
        }

        throw new TimeoutException("Локальный сервер не запустился за 30 секунд.");
    }

    private static bool _diagSanitized;

    private static string Redact(string message)
    {
        if (string.IsNullOrEmpty(message)) return message;
        return Regex.Replace(message, @"(?i)([?&]token=)[^&\s]+", "$1***");
    }

    internal static void Diag(string message)
    {
        try
        {
            var path = Path.Combine(AppContext.BaseDirectory, "desktop.log");
            lock (DiagLock)
            {
                if (!_diagSanitized)
                {
                    try
                    {
                        if (File.Exists(path))
                        {
                            var old = File.ReadAllText(path);
                            var clean = Redact(old);
                            if (!string.Equals(old, clean, StringComparison.Ordinal)) File.WriteAllText(path, clean);
                        }
                    }
                    catch { }
                    _diagSanitized = true;
                }
                File.AppendAllText(path, DateTime.Now.ToString("HH:mm:ss.fff") + " " + Redact(message) + Environment.NewLine);
            }
        }
        catch { }
    }

    public async Task StopAsync()
    {
        RuntimeInfo? info = null;
        try { info = await ReadRuntimeAsync().ConfigureAwait(false); } catch { }

        if (info != null)
        {
            using var processForInfo = TryGetProcess(info.Pid);
            if (processForInfo != null && MatchesRuntimeProcess(info, processForInfo))
            {
                try { await PostQuitAsync(info).ConfigureAwait(false); } catch { }
            }
        }

        var process = _process;
        _process = null;

        if (process != null)
        {
            try
            {
                if (!process.WaitForExit(4000)) process.Kill(entireProcessTree: true);
            }
            catch { }
            try { process.Dispose(); } catch { }
        }

        // The server can be replaced after a self-update, so stop the process named
        // by the runtime file too, not only our original child process.
        if (info != null)
        {
            using var runtimeProcess = TryGetProcess(info.Pid);
            if (runtimeProcess != null && MatchesRuntimeProcess(info, runtimeProcess))
            {
                try
                {
                    if (!runtimeProcess.WaitForExit(4000))
                    {
                        runtimeProcess.Refresh();
                        if (MatchesRuntimeProcess(info, runtimeProcess)) runtimeProcess.Kill(entireProcessTree: true);
                    }
                }
                catch { }
            }
        }

        _url = "";
        _token = "";
    }

    public void Dispose()
    {
        try { StopAsync().GetAwaiter().GetResult(); } catch { }
    }

    private async Task StopExistingAsync(CancellationToken cancellationToken)
    {
        var info = await ReadRuntimeAsync().ConfigureAwait(false);
        if (info == null) return;

        using var existing = TryGetProcess(info.Pid);
        if (existing == null || !MatchesRuntimeProcess(info, existing)) return;

        try { await PostQuitAsync(info).ConfigureAwait(false); } catch { }
        var deadline = DateTime.UtcNow.AddSeconds(4);
        while (DateTime.UtcNow < deadline)
        {
            cancellationToken.ThrowIfCancellationRequested();
            existing.Refresh();
            if (existing.HasExited) return;
            await Task.Delay(100, cancellationToken).ConfigureAwait(false);
        }

        try
        {
            if (!existing.HasExited && MatchesRuntimeProcess(info, existing)) existing.Kill(entireProcessTree: true);
            existing.WaitForExit(3000);
        }
        catch { }
    }

    private static async Task PostQuitAsync(RuntimeInfo info)
    {
        if (!IsLocalUrl(info.Url)) return;
        var baseUrl = info.Url.Split(new[] { "/?token=" }, StringSplitOptions.None)[0];
        using var request = new HttpRequestMessage(HttpMethod.Post, baseUrl + "/api/quit");
        request.Headers.TryAddWithoutValidation("x-token", info.Token);
        request.Content = new StringContent("{}", Encoding.UTF8, "application/json");
        using var response = await Http.SendAsync(request).ConfigureAwait(false);
    }

    private async Task<RuntimeInfo?> ReadRuntimeAsync()
    {
        try
        {
            if (!File.Exists(RuntimeFile)) return null;
            using var stream = new FileStream(RuntimeFile, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
            using var doc = await JsonDocument.ParseAsync(stream).ConfigureAwait(false);
            var root = doc.RootElement;
            if (root.ValueKind != JsonValueKind.Object) return null;
            if (!root.TryGetProperty("pid", out var pidElement) || !pidElement.TryGetInt32(out var pid)) return null;
            if (!root.TryGetProperty("url", out var urlElement) || !root.TryGetProperty("token", out var tokenElement)) return null;
            var url = urlElement.GetString() ?? "";
            var token = tokenElement.GetString() ?? "";
            if (string.IsNullOrWhiteSpace(url) || string.IsNullOrWhiteSpace(token)) return null;
            var processStart = "";
            if (root.TryGetProperty("processStart", out var startElement) && startElement.ValueKind == JsonValueKind.String)
                processStart = startElement.GetString() ?? "";
            // Without processStart we cannot prove that the PID still belongs to
            // the server that wrote this file, so never kill or trust it.
            if (string.IsNullOrWhiteSpace(processStart)) return null;
            return new RuntimeInfo(pid, url, token, processStart);
        }
        catch
        {
            return null;
        }
    }

    private static Process? TryGetProcess(int pid)
    {
        if (pid <= 0 || pid == Environment.ProcessId) return null;
        try
        {
            var process = Process.GetProcessById(pid);
            if (process.HasExited)
            {
                process.Dispose();
                return null;
            }
            return process;
        }
        catch
        {
            return null;
        }
    }

    private static bool IsLocalUrl(string url)
    {
        return Uri.TryCreate(url, UriKind.Absolute, out var uri)
            && uri.Scheme == Uri.UriSchemeHttp
            && uri.Host == "127.0.0.1";
    }

    private static bool MatchesRuntimeProcess(RuntimeInfo info, Process process)
    {
        try
        {
            process.Refresh();
            if (process.HasExited) return false;
            var name = process.ProcessName;
            if (!string.Equals(name, "powershell", StringComparison.OrdinalIgnoreCase) &&
                !string.Equals(name, "pwsh", StringComparison.OrdinalIgnoreCase)) return false;
            var actual = process.StartTime.ToFileTimeUtc().ToString(CultureInfo.InvariantCulture);
            return string.Equals(actual, info.ProcessStart, StringComparison.Ordinal);
        }
        catch { return false; }
    }

    private static string GetPowerShellPath()
    {
        var path = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.System), "WindowsPowerShell", "v1.0", "powershell.exe");
        return File.Exists(path) ? path : "powershell.exe";
    }

    private sealed record RuntimeInfo(int Pid, string Url, string Token, string ProcessStart);
}
