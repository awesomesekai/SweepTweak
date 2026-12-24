using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text.Json;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;
using Forms = System.Windows.Forms;
using MediaColor = System.Windows.Media.Color;

namespace SweepTweak.Desktop;

internal sealed class MainForm : Window
{
    private const int WM_NCLBUTTONDOWN = 0x00A1;
    private const int HTCAPTION = 2;
    private const double SurfaceCornerRadius = 24.0;

    private readonly WebView2CompositionControl _webView = new();
    private readonly Border _surface = new();
    private readonly ServerSession _server = new();
    private bool _initializing;
    private bool _allowClose;
    private bool _closing;
    private bool _windowRevealed;

    public MainForm()
    {
        Title = "SweepTweak";
        WindowStyle = WindowStyle.None;
        AllowsTransparency = true;
        Background = System.Windows.Media.Brushes.Transparent;
        ResizeMode = ResizeMode.NoResize;
        WindowStartupLocation = WindowStartupLocation.Manual;
        Width = 1380;
        Height = 860;
        MinWidth = MaxWidth = 1380;
        MinHeight = MaxHeight = 860;
        Left = -32000;
        Top = -32000;

        _surface.Background = new SolidColorBrush(MediaColor.FromRgb(9, 10, 16));
        _surface.CornerRadius = new CornerRadius(SurfaceCornerRadius);
        _surface.SizeChanged += (_, _) => UpdateSurfaceClip();
        _surface.Child = _webView;
        Content = _surface;

        _webView.DefaultBackgroundColor = System.Drawing.Color.Transparent;
        _webView.Visibility = Visibility.Hidden;

        try
        {
            if (Environment.ProcessPath is { } exe)
            {
                using var icon = System.Drawing.Icon.ExtractAssociatedIcon(exe);
                if (icon != null)
                    Icon = Imaging.CreateBitmapSourceFromHIcon(icon.Handle, Int32Rect.Empty, BitmapSizeOptions.FromEmptyOptions());
            }
        }
        catch { }

        Loaded += async (_, _) => await InitializeAsync();
        Closing += MainWindow_Closing;
        Closed += (_, _) => _server.Dispose();
        StateChanged += (_, _) => OnWindowStateChanged();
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
            core.WebMessageReceived += OnWebMessageReceived;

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

        _webView.Visibility = Visibility.Visible;
        Title = "SweepTweak";
        try
        {
            const string hideServerStop = "(() => { if (document.getElementById('st-desktop-shell-style')) return; const s = document.createElement('style'); s.id = 'st-desktop-shell-style'; s.textContent = '#server-stop-btn, .row-setting:has(#btn-quit-inline) { display: none !important; }'; document.head.appendChild(s); })()";
            await _webView.CoreWebView2.ExecuteScriptAsync(hideServerStop);
        }
        catch { }
        try
        {
            await _webView.CoreWebView2.ExecuteScriptAsync(
                "document.documentElement.classList.add('is-desktop');");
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
        if (_windowRevealed || !IsLoaded) return;
        _windowRevealed = true;
        var area = SystemParameters.WorkArea;
        Left = area.Left + Math.Max(0, (area.Width - Width) / 2);
        Top = area.Top + Math.Max(0, (area.Height - Height) / 2);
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
        System.Windows.MessageBox.Show(title + "\r\n\r\n" + error.Message, "SweepTweak",
            MessageBoxButton.OK, MessageBoxImage.Error);
        _allowClose = true;
        Dispatcher.BeginInvoke(new Action(Close));
    }

    private async void MainWindow_Closing(object? sender, CancelEventArgs e)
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

    [DllImport("user32.dll")]
    private static extern bool ReleaseCapture();
    [DllImport("user32.dll")]
    private static extern IntPtr SendMessage(IntPtr hwnd, int message, IntPtr wParam, IntPtr lParam);

    private void UpdateSurfaceClip()
    {
        _surface.CornerRadius = new CornerRadius(SurfaceCornerRadius);
        var w = _surface.ActualWidth;
        var h = _surface.ActualHeight;
        if (w > 0 && h > 0)
        {
            _surface.Clip = new RectangleGeometry(new Rect(0, 0, w, h), SurfaceCornerRadius, SurfaceCornerRadius);
        }
    }

    private void OnWindowStateChanged()
    {
        if (WindowState == WindowState.Maximized)
        {
            WindowState = WindowState.Normal;
            return;
        }
        UpdateSurfaceClip();
    }

    private void OnWebMessageReceived(object? sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        try
        {
            using var document = JsonDocument.Parse(e.WebMessageAsJson);
            var root = document.RootElement;
            JsonDocument? nested = null;
            try
            {
                if (root.ValueKind == JsonValueKind.String)
                {
                    nested = JsonDocument.Parse(root.GetString() ?? "{}");
                    root = nested.RootElement;
                }
                if (root.ValueKind != JsonValueKind.Object) return;
                if (root.TryGetProperty("type", out var messageType) && messageType.GetString() == "avscan")
                {
                    if (root.TryGetProperty("action", out var avAction))
                    {
                        var avActionName = avAction.GetString();
                        if (avActionName == "pickFile") PickAvFile();
                        else if (avActionName == "pickFolder") PickAvFolder();
                    }
                    return;
                }
                if (!root.TryGetProperty("type", out var type) || type.GetString() != "titlebar") return;
                if (!root.TryGetProperty("action", out var action)) return;
                switch (action.GetString())
                {
                    case "drag": BeginNativeWindowDrag(); break;
                    case "minimize": WindowState = WindowState.Minimized; break;
                    case "close": Close(); break;
                }
            }
            finally { nested?.Dispose(); }
        }
        catch { }
    }

    private void BeginNativeWindowDrag()
    {
        if (!_windowRevealed) return;
        try
        {
            var hwnd = new WindowInteropHelper(this).Handle;
            if (hwnd == IntPtr.Zero) return;
            ReleaseCapture();
            SendMessage(hwnd, WM_NCLBUTTONDOWN, (IntPtr)HTCAPTION, IntPtr.Zero);
        }
        catch { }
    }

    private async void PickAvFile()
    {
        using var dialog = new Forms.OpenFileDialog
        {
            Title = "Выберите файл для проверки",
            Filter = "Все файлы (*.*)|*.*|Архивы (*.zip;*.rar;*.7z;*.tar;*.gz)|*.zip;*.rar;*.7z;*.tar;*.gz|Исполняемые (*.exe;*.dll;*.msi)|*.exe;*.dll;*.msi",
            CheckFileExists = true,
            Multiselect = false,
            RestoreDirectory = true
        };
        if (dialog.ShowDialog() != Forms.DialogResult.OK) return;
        await SendAvPicked("file", dialog.FileName);
    }

    private async void PickAvFolder()
    {
        using var dialog = new Forms.FolderBrowserDialog
        {
            Description = "Выберите папку для проверки",
            ShowNewFolderButton = false,
            UseDescriptionForTitle = true
        };
        if (dialog.ShowDialog() != Forms.DialogResult.OK) return;
        await SendAvPicked("folder", dialog.SelectedPath);
    }

    private async Task SendAvPicked(string kind, string path)
    {
        if (!_windowRevealed || _webView.CoreWebView2 is null) return;
        try
        {
            var payload = JsonSerializer.Serialize(new { kind, path });
            await _webView.CoreWebView2.ExecuteScriptAsync("if (window.stAvPicked) window.stAvPicked(" + payload + ");");
        }
        catch { }
    }

}
