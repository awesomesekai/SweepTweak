#Requires -Version 5.1
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$failed = 0

function Check([string]$Name, [bool]$Condition) {
    if ($Condition) {
        Write-Host ('PASS ' + $Name) -ForegroundColor Green
    } else {
        Write-Host ('FAIL ' + $Name) -ForegroundColor Red
        $script:failed++
    }
}

Push-Location $root
try {
    $cargoText = [IO.File]::ReadAllText((Join-Path $root 'rust\Cargo.toml'))
    if ($cargoText -notmatch '(?m)^\s*version\s*=\s*"([^"]+)"') { throw 'Version not found in rust\Cargo.toml' }
    $version = [string]$Matches[1]

    foreach ($rel in @(
        'web\server.ps1', 'engine\Engine.ps1', 'engine\Tools.ps1', 'engine\Optimization.ps1',
        'engine\Targets.psd1', 'engine\Strings.psd1', 'tools\build-release.ps1',
        'tools\sign-file.ps1', 'tools\build-web.ps1'
    )) {
        $bytes = [IO.File]::ReadAllBytes((Join-Path $root $rel))
        Check ('UTF-8 BOM: ' + $rel) ($bytes.Length -ge 3 -and $bytes[0] -eq 0xEF -and $bytes[1] -eq 0xBB -and $bytes[2] -eq 0xBF)
    }

    $psFiles = Get-ChildItem -LiteralPath $root -Recurse -File -Filter '*.ps1' |
        Where-Object { $_.FullName -notmatch '\\(dist|desktop\\publish|bin|obj)\\' }
    foreach ($psFile in $psFiles) {
        $tokens = $null
        $errors = $null
        [void][System.Management.Automation.Language.Parser]::ParseFile($psFile.FullName, [ref]$tokens, [ref]$errors)
        Check ('PowerShell parse: ' + $psFile.FullName.Substring($root.Length + 1)) ($errors.Count -eq 0)
    }

    $csproj = [IO.File]::ReadAllText((Join-Path $root 'desktop\SweepTweak.Desktop\SweepTweak.Desktop.csproj'))
    Check 'Version matches csproj' ($csproj -match ('<Version>' + [regex]::Escape($version) + '</Version>'))
    $manifest = [IO.File]::ReadAllText((Join-Path $root 'desktop\SweepTweak.Desktop\app.manifest'))
    Check 'Manifest requires administrator' ($manifest -match 'requestedExecutionLevel[^>]+requireAdministrator')
    $manifestVersion = if ($manifest -match 'assemblyIdentity[^>]+version="([^"]+)"') { $Matches[1] } else { '' }
    Check 'Manifest version matches' ($manifestVersion -eq ($version + '.0'))
    $targetsCatalog = Import-PowerShellDataFile -LiteralPath (Join-Path $root 'engine\Targets.psd1')
    Check 'Targets catalog version matches' ([string]$targetsCatalog.Version -eq $version)
    $issText = [IO.File]::ReadAllText((Join-Path $root 'tools\installer\SweepTweak.iss'))
    Check 'Installer version matches' ($issText -match ('#define\s+AppVersion\s+"' + [regex]::Escape($version) + '"'))

    Check 'LICENSE exists (MIT)' ((Test-Path -LiteralPath (Join-Path $root 'LICENSE')) -and ([IO.File]::ReadAllText((Join-Path $root 'LICENSE')) -match '^MIT License'))
    Check 'CHANGELOG has current version' ([IO.File]::ReadAllText((Join-Path $root 'CHANGELOG.md')) -match ('(?m)^##\s+' + [regex]::Escape($version) + '\b'))
    $readmeText = [IO.File]::ReadAllText((Join-Path $root 'README.md'))
    $uploadText = [IO.File]::ReadAllText((Join-Path $root 'UPLOAD_GUIDE.md'))
    Check 'README describes current 101-tweak catalog' ($readmeText -match '101 (обратимый твик|твик оптимизации)' -and $readmeText -notmatch '58 обратимых твиков')
    Check 'Upload guide lists build-web and catalog validator' ($uploadText.Contains('tools/build-web.ps1') -and $uploadText.Contains('check-optimization-catalog.mjs'))

    if (Get-Command node.exe -ErrorAction SilentlyContinue) {
        & node.exe --check (Join-Path $root 'web\app.js') 2>$null
        Check 'node --check web/app.js' ($LASTEXITCODE -eq 0)
        & node.exe (Join-Path $root 'tests\check-optimization-catalog.mjs') *> $null
        Check 'Optimization catalog has 100+ tweaks and matches engine' ($LASTEXITCODE -eq 0)
    }

    $serverText = [IO.File]::ReadAllText((Join-Path $root 'web\server.ps1'))
    Check 'Server has legacy desktop bridge' ($serverText -match 'legacyDesktop' -and $serverText -match 'SWEEPTWEAK_DESKTOP')
    Check 'Server normalises path before auth' ($serverText -match '\$path\s*=\s*\$path\.ToLowerInvariant\(\)')
    Check 'Server caps request body' ($serverText -match '\$maxBodyBytes\s*=\s*1048576')
    Check 'Server exposes speedtest API' ($serverText -match '/api/speedtest' -and $serverText -match "'speedtest' \{")
    $toolsText = [IO.File]::ReadAllText((Join-Path $root 'engine\Tools.ps1'))
    Check 'Speedtest backend exists' ($toolsText -match 'function Invoke-SpeedTest')
    $indexText = [IO.File]::ReadAllText((Join-Path $root 'web\index.html'))
    Check 'Internetometer view is wired' ($indexText -match 'data-view="internet"' -and $indexText -match 'id="net-run"')
    Check 'Internetometer uses Yandex probes' ($toolsText -match 'yandex\.ru/internet/api/v0/get-probes' -and $toolsText -notmatch 'speed\.cloudflare\.com')
    $appText = [IO.File]::ReadAllText((Join-Path $root 'web\app.js'))
    $ruText = [IO.File]::ReadAllText((Join-Path $root 'web\i18n\ru.js'))
    $enText = [IO.File]::ReadAllText((Join-Path $root 'web\i18n\en.js'))
    $jsModules = @(Get-ChildItem -LiteralPath (Join-Path $root 'web\js') -Filter '*.js' -File)
    Check 'Web app is split into semantic source modules' ($jsModules.Count -ge 10 -and (Test-Path -LiteralPath (Join-Path $root 'web\js\00-core.js')) -and (Test-Path -LiteralPath (Join-Path $root 'web\js\90-events-boot.js')))
    Check 'Translations live in separate files' ($ruText -match 'window\.ST_I18N\.ru = ' -and $enText -match 'window\.ST_I18N\.en = ' -and $appText -match 'window\.ST_I18N' -and $appText -notmatch "'page\.clean\.title': 'Очистка'")
    Check 'i18n files load before app.js' ($indexText.IndexOf('i18n/ru.js') -ge 0 -and $indexText.IndexOf('i18n/ru.js') -lt $indexText.IndexOf('app.js') -and $indexText.IndexOf('i18n/en.js') -lt $indexText.IndexOf('app.js'))
    Check 'Server serves i18n dictionaries' ($serverText -match "'/i18n/ru\.js'" -and $serverText -match "'/i18n/en\.js'")
    if (Get-Command powershell.exe -ErrorAction SilentlyContinue) {
        & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'tools\build-web.ps1') -Check *> $null
        Check 'web/app.js matches source modules' ($LASTEXITCODE -eq 0)
    }
    Check 'Update check uses TTL cache' ($serverText -match 'function Get-ReleaseInfoCached' -and $serverText -match '\$script:ReleaseInfoCacheSeconds = 600' -and $serverText -match 'Get-ReleaseInfoCached \(Get-UpdateRepo\)')
    Check 'Hot lists use keyed in-place rendering' ($appText -match 'function patchKeyedNodes' -and $appText -match 'host\.__stListKey' -and $appText -match 'host\.__stProgramKey' -and $appText -match 'patchKeyedNodes\(listEl\.children')
    Check 'Keyed list invalidates on language change' ($appText.Contains("var viewKey = LANG + '\u0001' + S.sort"))
    Check 'Clean result writes only to its own dialog host' ($appText.Contains('itemsHost = $(''#clean-result-items'');') -and $appText.Contains('document.body.contains(itemsHost)'))
    $optEngineText = [IO.File]::ReadAllText((Join-Path $root 'engine\Optimization.ps1'))
    Check 'Start menu tweak uses real Start list values' ($optEngineText -match "Name = 'ShowFrequentList'" -and $optEngineText -match "Name = 'ShowRecentList'" -and $optEngineText -notmatch "Name = 'ShowFrequent';" -and $optEngineText -notmatch "Name = 'ShowRecent';")
    Check 'Inking personalization includes HarvestContacts' ($optEngineText -match "TrainedDataStore'; Name = 'HarvestContacts'")
    Check 'Optimization apply-many builds state once' ($optEngineText -match '\[switch\]\$NoState' -and $optEngineText -match 'Invoke-OptimizationApply \(\[string\]\$id\) -NoState')
    Check 'Service revert restores stopped state' ($optEngineText -match 'serviceWasRunning' -and $optEngineText -match 'hasSavedRunState')
    Check 'Manual update check bypasses TTL cache' ($appText.Contains("api('/api/update-check?fresh=1')") -and $serverText -match '\$freshCheck' -and $serverText -match 'ReleaseInfoErrorCache')
    Check 'Server returns JSON error for handler exceptions' ($serverText -match 'function Handle-RequestCore' -and $serverText -match "error = 'internal_error'")
    Check 'Gauge min/max labels are removed' ($indexText -notmatch 'net-gauge-scale' -and $appText -notmatch 'net-gauge-scale')
    Check 'Server exposes local antivirus API' ($serverText -match '/api/antivirus' -and $serverText -match "'av-file' \{" -and $serverText -match "'av-folder' \{" -and $serverText -match "'av-url' \{")
    Check 'Local scanner backend exists' ($toolsText -match 'function Invoke-LocalFileScan' -and $toolsText -match 'function Invoke-LocalFolderScan' -and $toolsText -match 'function Invoke-LocalUrlScan' -and $toolsText -match 'function Get-HashLookupInfo')
    Check 'Antivirus view is wired' ($indexText -match 'data-view="antivirus"' -and $indexText -match 'id="av-result"' -and $appText -match 'function startAvScan')
    Check 'VirusTotal integration removed' ($serverText -notmatch '/api/virustotal' -and $toolsText -notmatch 'Invoke-VirusTotal' -and $indexText -notmatch 'data-view="virustotal"' -and $indexText -notmatch 'id="vt-key-input"')
    Check 'GPU Unlock removed' ($indexText -notmatch 'gpu-unlock|gpu-checks|gpu-badge' -and $toolsText -notmatch 'Get-GpuUnlockDiagnostics' -and $serverText -notmatch '/api/gpu-unlock' -and $appText -notmatch 'gpuUnlock|renderGpuUnlock|loadGpuUnlock')
    Check 'Titlebar has no section label' ($indexText -notmatch 'app-titlebar-section' -and $appText -notmatch 'app-titlebar-section' -and (Get-Content -LiteralPath (Join-Path $root 'web\redesign.css') -Raw) -notmatch 'app-titlebar__section')
    Check 'Titlebar banner and branding are removed' ($indexText -notmatch 'app-titlebar__brand|app-titlebar__logo|app-titlebar__name|app-titlebar__version' -and (Get-Content -LiteralPath (Join-Path $root 'web\redesign.css') -Raw) -notmatch 'app-titlebar__brand|app-titlebar__logo|app-titlebar__name|app-titlebar__version')
    $mainFormText = [IO.File]::ReadAllText((Join-Path $root 'desktop\SweepTweak.Desktop\MainForm.cs'))
    $appCssText = [IO.File]::ReadAllText((Join-Path $root 'web\app.css'))
    Check 'Desktop titlebar is wired' ($indexText -match 'id="app-titlebar"' -and $indexText -match 'data-window-action="minimize"' -and $indexText -match 'data-window-action="close"' -and $indexText -notmatch 'data-window-action="maximize"' -and $mainFormText -match 'OnWebMessageReceived')
    Check 'Desktop window is fixed-size and has no maximize/resize paths' ($mainFormText -match 'ResizeMode\s*=\s*ResizeMode\.NoResize' -and $mainFormText -match 'MinWidth\s*=\s*MaxWidth\s*=\s*1380' -and $mainFormText -match 'MinHeight\s*=\s*MaxHeight\s*=\s*860' -and $mainFormText -match 'WebView2CompositionControl' -and $mainFormText -notmatch 'CanResize|ToggleMaximize|toggleMaximize|WM_NCHITTEST|WM_GETMINMAXINFO' -and $appText -notmatch 'toggleMaximize|stSetWindowMaximized|syncTitlebarState')
    Check 'Desktop window drag remains wired' ($mainFormText -match 'BeginNativeWindowDrag' -and $mainFormText -match 'WM_NCLBUTTONDOWN' -and $mainFormText -match 'HTCAPTION' -and $appText -match "titlebarSend\('drag'\)")
    Check 'Smooth WPF rounded corners' ($mainFormText -match 'AllowsTransparency\s*=\s*true' -and $mainFormText -match 'RectangleGeometry' -and $mainFormText -match 'SurfaceCornerRadius\s*=\s*24' -and $mainFormText -notmatch 'SetWindowRgn|CreateRoundRectRgn')
    Check 'WPF desktop target is enabled' ($csproj -match '<UseWPF>true</UseWPF>' -and $csproj -match 'net8\.0-windows10\.0\.17763\.0')
    $cssText = [IO.File]::ReadAllText((Join-Path $root 'web\redesign.css'))
    Check 'Desktop scrollbars are hidden' ($cssText -match 'html\.is-desktop::-webkit-scrollbar' -and $cssText -match 'scrollbar-width:\s*none')
    Check 'Hero wordmark has headroom and animation' ($cssText -match '(?s)\.hero-wordmark\s*\{[^}]*overflow:\s*visible[^}]*padding-top:\s*\.14em' -and $cssText -match 'line-height:\s*1;' -and $cssText -match 'animation: heroWordmarkFlow 8s ease-in-out infinite' -and $cssText -match 'html\.fx-paused \.hero-wordmark')
    $wf = [regex]::Match($cssText, '(?s)@keyframes heroWordmarkFlow\s*\{(.*?)\r?\n  \}')
    Check 'Hero wordmark shimmer is stationary' ($wf.Success -and $wf.Groups[1].Value -match 'background-position:\s*82% 50%' -and $wf.Groups[1].Value -notmatch 'transform|opacity|translate')
    $wmGradient = [regex]::Match($cssText, '(?s)\.hero-wordmark\s*\{.*?background:\s*linear-gradient\(([^;]+)\);').Groups[1].Value
    $wmAlphas = @([regex]::Matches($wmGradient, 'rgba\([^,]+,[^,]+,[^,]+,\s*([0-9.]+)\)') | ForEach-Object { [double]$_.Groups[1].Value })
    Check 'Hero wordmark gradient never fades out' ($wmAlphas.Count -ge 4 -and (($wmAlphas | Measure-Object -Minimum).Minimum -ge 0.4))
    Check 'Verbose antivirus disclaimer and Internetometer source note removed' ($indexText -notmatch 'av\.privacyNote|net-source-note' -and $appText -notmatch 'av\.privacyNote|net\.sourceNote')
    Check 'Graphite Optimization surfaces use matte colors' ($cssText -match 'html\[data-theme="dark"\]\[data-style="graphite"\] \.opt-side' -and $cssText -match 'html\[data-theme="light"\]\[data-style="graphite"\] \.opt-item' -and $cssText -match '--ok: #78b39e')
    Check 'Graphite covers remaining accent details' ($cssText.Contains('--g-text-2: var(--text-2);') -and $cssText.Contains('--g-text-3: var(--text-3);') -and $cssText.Contains('html[data-style="graphite"] .btn-primary') -and $cssText.Contains('html[data-style="graphite"] .segmented button.is-active') -and $cssText.Contains('html[data-style="graphite"] .switch-row input:checked + .switch') -and $cssText.Contains('html[data-style="graphite"] .row-meter > span') -and $cssText.Contains('html[data-style="graphite"] .compose > span'))
    Check 'Scanner trusts its own SweepTweak files' ($toolsText -match 'function Get-SweepTweakSelfRoots' -and $toolsText -match 'function Test-SweepTweakSelfPath' -and $toolsText -match 'Собственный файл SweepTweak' -and $toolsText -match 'Test-SweepTweakSelfPath -Path \$file\.FullName')
    $helperText = [IO.File]::ReadAllText((Join-Path $root 'rust\src\update_helper.rs'))
    $mainRustText = [IO.File]::ReadAllText((Join-Path $root 'rust\src\main.rs'))
    Check 'Native updater has backup/rollback' ($helperText -match 'backup_root' -and $helperText -match 'rolling back update')
    Check 'Native updater clears pending state' ($helperText -match 'fn remove_pending')
    Check 'Native updater mode is wired' ($mainRustText -match '--apply-update' -and $mainRustText -match 'update_helper::run')
    $speedRustText = [IO.File]::ReadAllText((Join-Path $root 'rust\src\speed.rs'))
    $avRustText = [IO.File]::ReadAllText((Join-Path $root 'rust\src\av.rs'))
    $updateRustText = [IO.File]::ReadAllText((Join-Path $root 'rust\src\update.rs'))
    Check 'Speedtest uses 12 download and 12 upload streams' ($speedRustText -match 'let down_streams = 12usize;' -and $speedRustText -match 'let up_streams = 12usize;')
    Check 'Speedtest download is continuous streaming with window median' ($speedRustText -match 'down_deadline' -and $speedRustText -match 'trimmed_median' -and $speedRustText -match 'VecDeque' -and $speedRustText -notmatch 'down_chunk')
    Check 'Speedtest upload uses adaptive chunk sizes' ($speedRustText -match 'let up_min_chunk: usize = 64 \* 1024;' -and $speedRustText -match 'let up_max_chunk: usize = 8 \* 1024 \* 1024;' -and $speedRustText -match 'req_secs < 0\.35')
    Check 'AV refuses misleading partial folder scans' ($avRustText -match 'selected\.len\(\) as u64 != total' -and $avRustText -match 'Полная проверка диска отключена')
    Check 'Updater prefers exact release ZIP over legacy bridge' ($updateRustText -match 'SweepTweak-v\{tag\}\.zip' -and $updateRustText -match 'legacy')
    Check 'Legacy upgrade stubs are cleaned at startup' ($mainRustText -match 'LEGACY_STUB_MARKER' -and $mainRustText -match 'cleanup_legacy_update_stubs')
    $mainFormText = [IO.File]::ReadAllText((Join-Path $root 'desktop\SweepTweak.Desktop\MainForm.cs'))
    Check 'GPU frame pacing flags are not shipped' ($mainFormText -notmatch 'disable-frame-rate-limit|disable-gpu-vsync')
    Check 'Theme switch uses View Transitions without global transition' ($appText -match 'startViewTransition' -and $appText -notmatch 'theme-transition' -and $cssText -notmatch '\.theme-transition\s*\*')
    Check 'Desktop backdrop blur is disabled for smoother compositing' ($appCssText -match 'html\.is-desktop[\s\S]{0,200}backdrop-filter: none !important')
    Check 'Minimize hides the WebView composition surface' ($mainFormText -match 'MinimizeToTaskbar' -and $mainFormText -match '_webView\.Visibility = Visibility\.Hidden')
    Check 'Graphite active navigation uses matte border and shadow' ($cssText.Contains('html[data-style="graphite"] .app-header .nav-item.is-active { border-color: rgba(152,176,194,.30);') -and $cssText.Contains('html[data-style="graphite"] .app-header .nav-item:hover { background: rgba(142,157,177,.09);'))
    Check 'Graphite custom selects no longer use neon cyan' ($cssText.Contains('html[data-style="graphite"] .st-select-option:hover, html[data-style="graphite"] .st-select-option:focus-visible { background: rgba(141,179,196,.12); }'))
    Check 'Tray menu uses compact dark palette without custom header' ($mainFormText -match 'new Forms\.ToolStripProfessionalRenderer\(new TrayColorTable\(\)\)' -and $mainFormText -notmatch 'TrayMenuRenderer' -and $mainFormText -notmatch 'локальный движок')
    Check 'Tray opens on left and right click' ($mainFormText -match 'MouseClick' -and $mainFormText -match 'Forms\.MouseButtons\.Left' -and $mainFormText -match 'ShowTrayMenu\(' -and $mainFormText -match '_tray\.ContextMenuStrip = menu')
    Check 'Tools use independent columns and bounded scroll results' ($indexText -match 'class="tools-board"' -and $indexText -match 'tools-card--big' -and $indexText -match 'class="card-body tools-result' -and $cssText -match '\.tools-board \{ display: grid' -and $cssText -match '\.tools-result \{ max-height: min\(362px, 43vh\); overflow-y: auto')
    Check 'Tools wheel scroll chains and forwards from card header' ($cssText -notmatch '\.tools-result \{[^}]*overscroll-behavior:\s*contain' -and $appText -match "addEventListener\('wheel'" -and $appText -notmatch 'host\.scrollTop = 0;')
    Check 'Graphite cleanup toolbar filters use matte tokens' ($cssText -match 'html\[data-style="graphite"\] \{ --g-text: var\(--text\); \}' -and $cssText -match 'html\[data-style="graphite"\] \.toolbar\.card \{ background: rgba\(12, 16, 22, \.62\)')
    $jobsRustText = [IO.File]::ReadAllText((Join-Path $root 'rust\src\jobs.rs'))
    $maintRustText = [IO.File]::ReadAllText((Join-Path $root 'rust\src\maintenance.rs'))
    Check 'Scan and clean planning are parallelized with rayon' ($jobsRustText -match 'use rayon::prelude::\*' -and $jobsRustText -match 'work\.par_iter\(\)' -and $jobsRustText -match 'targets\.par_iter\(\)\.map')
    Check 'Top folders and big files scans are parallelized' ($maintRustText -match 'dirs\.par_iter\(\)' -and $maintRustText -match 'tasks\.par_iter\(\)')
    Check 'AV folder file analysis is parallelized' ($avRustText -match 'selected\.par_iter\(\)' -and $avRustText -match 'use rayon::prelude::\*')

    Check 'Update check is API-free capable (HTML fallback)' ($serverText -match 'function Get-ReleaseInfoFallback' -and $serverText -match 'releases/latest' -and $serverText -match 'expanded_assets' -and $serverText -match 'Prefer public release pages')
    $optDataText = [IO.File]::ReadAllText((Join-Path $root 'web\optimize-data.js'))
    Check 'Optimization chooser and novice questionnaire are wired' ($appText -match 'function openOptimizationChooser' -and $appText -match 'function quizAsk' -and $appText -match 'function quizConfirm' -and $appText -match "b\.id === 'hero-optimize-btn'")
    Check 'Questionnaire has 23 questions and real tweak mappings' ($optDataText -match 'var OPT_QUIZ = \[' -and ([regex]::Matches($optDataText, 'question:')).Count -ge 23 -and $optDataText -match 'spooler-off' -and $optDataText -match 'game-mode' -and $optDataText -match 'search-indexing' -and $optDataText -match 'window-animations')
    Check 'Questionnaire styles exist' ($cssText -match '\.quiz-question' -and $cssText -match '\.quiz-progressbar' -and $cssText -match '\.quiz-changes')
    $zip = Join-Path $root ('dist\SweepTweak-v' + $version + '.zip')
    $setup = Join-Path $root ('dist\SweepTweak-v' + $version + '-Setup.exe')
    Check 'Release ZIP exists' (Test-Path -LiteralPath $zip)
    Check 'Setup exists' (Test-Path -LiteralPath $setup)
    if (-not (Test-Path -LiteralPath $zip) -or -not (Test-Path -LiteralPath $setup)) { throw 'Build artifacts are missing; run tools\build-release.ps1 first' }

    foreach ($artifact in @($zip, $setup)) {
        $sumPath = $artifact + '.sha256'
        $sumOk = $false
        if (Test-Path -LiteralPath $sumPath) {
            $line = [IO.File]::ReadAllText($sumPath).Trim()
            $sumOk = ($line.Split(' ')[0] -eq (Get-FileHash -LiteralPath $artifact -Algorithm SHA256).Hash)
        }
        Check ('SHA-256 file matches: ' + (Split-Path -Leaf $artifact)) $sumOk
    }
    $stageDir = Join-Path $root 'dist\github-release'
    if (Test-Path -LiteralPath $stageDir) {
        foreach ($leaf in @(
            ('SweepTweak-v' + $version + '.zip'),
            ('SweepTweak-v' + $version + '-Setup.exe'),
            ('SweepTweak-v' + $version + '.zip.sha256'),
            ('SweepTweak-v' + $version + '-Setup.exe.sha256')
        )) {
            $staged = Join-Path $stageDir $leaf
            $rootFile = Join-Path $root ('dist\' + $leaf)
            $sameStaged = (Test-Path -LiteralPath $staged) -and (Test-Path -LiteralPath $rootFile) -and
                ((Get-FileHash -LiteralPath $staged -Algorithm SHA256).Hash -eq (Get-FileHash -LiteralPath $rootFile -Algorithm SHA256).Hash)
            Check ('Staged copy matches: ' + $leaf) $sameStaged
        }
    } else {
        Write-Host 'SKIP Staged copy checks: dist\github-release is not in a clean checkout' -ForegroundColor Yellow
    }
    $notesPath = Join-Path $root 'dist\RELEASE_NOTES.md'
    if (Test-Path -LiteralPath $notesPath) {
        $notesText = [IO.File]::ReadAllText($notesPath)
    Check 'Release notes include current ZIP hash' ($notesText -match [regex]::Escape((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash))
    Check 'Release notes include current Setup hash' ($notesText -match [regex]::Escape((Get-FileHash -LiteralPath $setup -Algorithm SHA256).Hash))
    } else {
        Write-Host 'SKIP Release notes hash check: dist\RELEASE_NOTES.md is not in a clean checkout' -ForegroundColor Yellow
    }
    foreach ($signedArtifact in @($setup, (Join-Path $root ('dist\SweepTweak-v' + $version + '\SweepTweak.Desktop.exe')), (Join-Path $root ('dist\SweepTweak-v' + $version + '\runtime\engine\SweepTweak.Engine.exe')))) {
        $sig = Get-AuthenticodeSignature -LiteralPath $signedArtifact
        Check ('Signed: ' + (Split-Path -Leaf $signedArtifact)) ($sig.SignatureType -eq 'Authenticode' -and $null -ne $sig.SignerCertificate)
    }

    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $archive = [IO.Compression.ZipFile]::OpenRead($zip)
    try {
        $names = @($archive.Entries | ForEach-Object { $_.FullName })
        $base = 'SweepTweak-v' + $version + '\'
        foreach ($rel in @(
            'SweepTweak.Desktop.exe',
            'runtime\web\redesign.css',
            'runtime\web\app.js',
            'runtime\web\index.html',
            'runtime\engine\SweepTweak.Engine.exe',
            'CHANGELOG.md',
            'README.md'
        )) {
            Check ('ZIP contains ' + $rel) ($names -contains ($base + $rel))
        }
        $psEntries = @($names | Where-Object { $_ -match '\.(ps1|psd1|psm1)$' })
        Check 'ZIP contains no PowerShell runtime' ($psEntries.Count -eq 0)
        foreach ($pair in @(
            @('runtime\web\app.js', 'web\app.js'),
            @('runtime\web\redesign.css', 'web\redesign.css'),
            @('runtime\web\index.html', 'web\index.html')
        )) {
            $entry = $archive.GetEntry($base + $pair[0])
            $entryHash = ''
            if ($entry) {
                $sha = [Security.Cryptography.SHA256]::Create()
                $es = $entry.Open()
                try { $entryHash = [BitConverter]::ToString($sha.ComputeHash($es)).Replace('-', '') }
                finally { $es.Dispose(); $sha.Dispose() }
            }
            $srcHash = (Get-FileHash -LiteralPath (Join-Path $root $pair[1]) -Algorithm SHA256).Hash
            Check ('ZIP matches source: ' + $pair[0]) ($entryHash -eq $srcHash)
        }
        Check 'ZIP has no dev data profile' (($names -notcontains ($base + 'data-dir.txt')) -and ($names -notcontains ($base + 'desktop.log')))
    } finally {
        $archive.Dispose()
    }
    $legacyZip = Join-Path $root ('dist\SweepTweak-v' + $version + '-legacy-from-1.6.zip')
    Check 'Legacy bridge ZIP exists' (Test-Path -LiteralPath $legacyZip)
    if (Test-Path -LiteralPath $legacyZip) {
        $legacySum = $legacyZip + '.sha256'
        $legacySumOk = (Test-Path -LiteralPath $legacySum) -and (([IO.File]::ReadAllText($legacySum).Trim().Split(' ')[0]) -eq (Get-FileHash -LiteralPath $legacyZip -Algorithm SHA256).Hash)
        Check 'Legacy bridge SHA-256 matches' $legacySumOk
        $legacyArchive = [IO.Compression.ZipFile]::OpenRead($legacyZip)
        try {
            $legacyNames = @($legacyArchive.Entries | ForEach-Object { $_.FullName })
            $legacyBase = 'SweepTweak-v' + $version + '\'
            Check 'Legacy bridge contains 1.6 compatibility stubs' (($legacyNames -contains ($legacyBase + 'runtime\web\server.ps1')) -and ($legacyNames -contains ($legacyBase + 'runtime\engine\Engine.ps1')))
        } finally { $legacyArchive.Dispose() }
    }

    & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'rollback-smoke.ps1')
    Check 'Rollback smoke test' ($LASTEXITCODE -eq 0)
}
finally {
    Pop-Location
}

if ($failed -gt 0) {
    Write-Host ('SMOKE TESTS FAILED: ' + $failed) -ForegroundColor Red
    exit 1
}
Write-Host 'SMOKE TESTS PASSED' -ForegroundColor Green
exit 0
