using System.Diagnostics;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Text.Json;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace SweepTweak.Desktop;

internal sealed class MainForm : Form
{
    private readonly WebView2 _webView = new();
    private readonly ServerSession _server = new();
    private bool _initializing;
    private bool _allowClose;
    private bool _closing;
    private bool _windowRevealed;

    public MainForm()
    {
        Text = "SweepTweak";
        AutoScaleMode = AutoScaleMode.Dpi;
        AutoScaleDimensions = new SizeF(96F, 96F);
        ClientSize = new Size(1380, 860);
        MinimumSize = new Size(1024, 700);
        BackColor = Color.FromArgb(9, 10, 16);
        DoubleBuffered = true;
        StartPosition = FormStartPosition.Manual;
        Location = new Point(-32000, -32000);
        ShowInTaskbar = false;
        try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }

        _webView.Dock = DockStyle.Fill;
        _webView.DefaultBackgroundColor = BackColor;
        _webView.Visible = false;
        Controls.Add(_webView);

        Shown += async (_, _) => await InitializeAsync();
        FormClosing += MainForm_FormClosing;
        FormClosed += (_, _) => _server.Dispose();
    }

    private async Task InitializeAsync()
    {
        if (_initializing) return;
        _initializing = true;
        Task<string>? serverTask = null;
        try
        {
            // Start the engine and WebView2 in parallel. The window stays at its final
            // size off-screen, so WebView2 never has to re-scale after a minimize/restore.
            serverTask = _server.StartAsync();

            var webViewData = Path.Combine(_server.DataDir, "webview2");
            Directory.CreateDirectory(webViewData);

            CoreWebView2Environment environment;
            try
            {
                environment = await CoreWebView2Environment.CreateAsync(null, webViewData);
            }
            catch (WebView2RuntimeNotFoundException)
            {
                try { await serverTask; } catch { }
                ShowStartupError(
                    "Не найден Microsoft Edge WebView2 Runtime.",
                    new InvalidOperationException("Установите компонент «Microsoft Edge WebView2 Runtime» и запустите SweepTweak снова."));
                return;
            }

            await _webView.EnsureCoreWebView2Async(environment);
            var core = _webView.CoreWebView2;
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.AreDefaultContextMenusEnabled = false;
            core.Settings.AreDevToolsEnabled = true;
            core.Settings.IsZoomControlEnabled = false;
            core.Settings.AreBrowserAcceleratorKeysEnabled = true;
            core.NavigationCompleted += OnNavigationCompleted;
            core.NewWindowRequested += OnNewWindowRequested;
            core.DocumentTitleChanged += (_, _) =>
            {
                var title = core.DocumentTitle;
                if (!string.IsNullOrWhiteSpace(title)) Text = title;
            };

            string url;
            try
            {
                url = await serverTask;
            }
            catch (Exception ex)
            {
                ShowStartupError("Не удалось запустить локальный сервер.", ex);
                return;
            }

            core.Navigate(url);
        }
        catch (Exception ex)
        {
            if (serverTask != null)
            {
                try { await serverTask; } catch { }
            }
            ShowStartupError("Не удалось запустить приложение.", ex);
        }
        finally
        {
            _initializing = false;
        }
    }

    private async void OnNavigationCompleted(object? sender, CoreWebView2NavigationCompletedEventArgs e)
    {
        if (!e.IsSuccess)
        {
            ShowStartupError("Не удалось открыть интерфейс SweepTweak.",
                new InvalidOperationException("WebView2: " + e.WebErrorStatus));
            return;
        }

        _webView.Visible = true;
        Text = "SweepTweak";
        try
        {
            const string hideServerStop = "(() => { if (document.getElementById('st-desktop-shell-style')) return; const s = document.createElement('style'); s.id = 'st-desktop-shell-style'; s.textContent = '#server-stop-btn, .row-setting:has(#btn-quit-inline) { display: none !important; }'; document.head.appendChild(s); })()";
            await _webView.CoreWebView2.ExecuteScriptAsync(hideServerStop);
        }
        catch { }
        RevealWindow();
        try
        {
            // WebView2 focuses the first nav button on its first activation, which makes
            // Chromium show a keyboard focus ring even though the user used the mouse.
            await Task.Delay(80);
            await _webView.CoreWebView2.ExecuteScriptAsync(
                "(() => { const a = document.activeElement; if (a && a !== document.body && typeof a.blur === 'function') a.blur(); })()");
        }
        catch { }
    }

    private void RevealWindow()
    {
        if (_windowRevealed || IsDisposed) return;
        _windowRevealed = true;
        var area = Screen.PrimaryScreen?.WorkingArea ?? new Rectangle(0, 0, Width, Height);
        Location = new Point(
            area.Left + Math.Max(0, (area.Width - Width) / 2),
            area.Top + Math.Max(0, (area.Height - Height) / 2));
        ShowInTaskbar = true;
        Show();
        Activate();
    }

    private void OnNewWindowRequested(object? sender, CoreWebView2NewWindowRequestedEventArgs e)
    {
        e.Handled = true;
        if (!Uri.TryCreate(e.Uri, UriKind.Absolute, out var uri)) return;
        if (uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeHttps) return;
        try
        {
            Process.Start(new ProcessStartInfo(uri.AbsoluteUri) { UseShellExecute = true });
        }
        catch { }
    }

    private void ShowStartupError(string title, Exception error)
    {
        try { _server.StopAsync().GetAwaiter().GetResult(); } catch { }
        MessageBox.Show(title + "\r\n\r\n" + error.Message, "SweepTweak", MessageBoxButtons.OK, MessageBoxIcon.Error);
        _allowClose = true;
        if (IsHandleCreated) BeginInvoke(new Action(Close));
        else Close();
    }

    private async void MainForm_FormClosing(object? sender, FormClosingEventArgs e)
    {
        if (_allowClose) return;
        e.Cancel = true;
        if (_closing) return;
        _closing = true;
        try { await _server.StopAsync(); } catch { }
        TryLaunchPendingUpdate();
        _allowClose = true;
        Close();
    }

    private void TryLaunchPendingUpdate()
    {
        try
        {
            var manifest = Path.Combine(_server.DataDir, "updates", "pending.json");
            if (!File.Exists(manifest)) return;
            using var document = JsonDocument.Parse(File.ReadAllText(manifest));
            if (!document.RootElement.TryGetProperty("package", out var packageElement)) return;
            var package = packageElement.GetString();
            if (string.IsNullOrWhiteSpace(package) || !Directory.Exists(package)) return;

            var helper = Path.Combine(package, "Update-Desktop.ps1");
            if (!File.Exists(helper)) helper = Path.Combine(AppContext.BaseDirectory, "Update-Desktop.ps1");
            if (!File.Exists(helper)) return;
            var powershell = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.System), "WindowsPowerShell", "v1.0", "powershell.exe");
            if (!File.Exists(powershell)) powershell = "powershell.exe";

            var startInfo = new ProcessStartInfo
            {
                FileName = powershell,
                WorkingDirectory = AppContext.BaseDirectory,
                UseShellExecute = false,
                CreateNoWindow = true,
                WindowStyle = ProcessWindowStyle.Hidden
            };
            foreach (var arg in new[]
            {
                "-NoLogo", "-NoProfile", "-ExecutionPolicy", "Bypass", "-WindowStyle", "Hidden",
                "-File", helper,
                "-ParentPid", Environment.ProcessId.ToString(),
                "-Package", package,
                "-AppDir", AppContext.BaseDirectory.TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar),
                "-DataDir", _server.DataDir,
                "-LogPath", Path.Combine(_server.DataDir, "logs", "desktop-update.log")
            })
            {
                startInfo.ArgumentList.Add(arg);
            }
            Process.Start(startInfo);
        }
        catch { }
    }

    [DllImport("dwmapi.dll")]
    private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attribute, ref int value, int size);

    protected override void OnHandleCreated(EventArgs e)
    {
        base.OnHandleCreated(e);
        try
        {
            var dark = 1;
            if (DwmSetWindowAttribute(Handle, 20, ref dark, sizeof(int)) != 0)
                DwmSetWindowAttribute(Handle, 19, ref dark, sizeof(int));
        }
        catch { }
    }
}
