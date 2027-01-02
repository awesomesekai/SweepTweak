#requires -Version 5.1
<#
.SYNOPSIS
    Собирает релиз SweepTweak Desktop.
.DESCRIPTION
    Публикует WinForms + WebView2 оболочку вместе с runtime\web и runtime\engine,
    затем упаковывает готовое приложение, README, CHANGELOG и LICENSE в ZIP.
#>
param([switch]$Unsigned)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$cargoFile = Join-Path $root 'rust\Cargo.toml'
$cargoText = [IO.File]::ReadAllText($cargoFile, [Text.Encoding]::UTF8)
if ($cargoText -notmatch '(?m)^\s*version\s*=\s*"([^"]+)"') {
    throw 'Не найдена версия в rust\Cargo.toml'
}
$version = [string]$Matches[1]
$releaseName = 'SweepTweak-v' + $version
$distDir = Join-Path $root 'dist'
$stage = Join-Path $distDir ('stage-' + [guid]::NewGuid().ToString('N').Substring(0, 8))
$releaseDir = Join-Path $stage $releaseName
$zip = Join-Path $distDir ($releaseName + '.zip')
$finalDir = Join-Path $distDir $releaseName
$project = Join-Path $root 'desktop\SweepTweak.Desktop\SweepTweak.Desktop.csproj'

# Проверяем, что PowerShell-файлы сохранены с UTF-8 BOM.
$psFiles = @(
    (Join-Path $root 'web\server.ps1'),
    (Join-Path $root 'engine\Engine.ps1'),
    (Join-Path $root 'engine\Tools.ps1'),
    (Join-Path $root 'engine\Optimization.ps1'),
    (Join-Path $root 'engine\Targets.psd1'),
    (Join-Path $root 'engine\Strings.psd1')
)
foreach ($f in $psFiles) {
    $bytes = [IO.File]::ReadAllBytes($f)
    if ($bytes.Length -lt 3 -or $bytes[0] -ne 0xEF -or $bytes[1] -ne 0xBB -or $bytes[2] -ne 0xBF) {
        throw ('PS-файл без UTF-8 BOM: ' + $f)
    }
}

if (-not (Test-Path -LiteralPath $project)) { throw ('Нет проекта desktop: ' + $project) }
$projText = [IO.File]::ReadAllText($project, [Text.Encoding]::UTF8)
if ($projText -notmatch ('<Version>' + [regex]::Escape($version) + '</Version>')) {
    throw ('Версия desktop-проекта не совпадает с engine: ' + $version)
}

Write-Host '  Сборка web-бандла...' -ForegroundColor DarkGray
& (Join-Path $PSScriptRoot 'build-web.ps1')

if (Test-Path -LiteralPath $stage) { Remove-Item -LiteralPath $stage -Recurse -Force }
[void](New-Item -ItemType Directory -Force -Path $releaseDir)

Write-Host '  Публикация SweepTweak.Desktop...' -ForegroundColor DarkGray
& dotnet publish $project -c Release -r win-x64 --self-contained false -o $releaseDir --nologo -v quiet
if ($LASTEXITCODE -ne 0) { throw ('dotnet publish завершился с ошибкой: ' + $LASTEXITCODE) }

Write-Host '  Сборка Rust-движка...' -ForegroundColor DarkGray
$cargo = Join-Path $env:USERPROFILE '.cargo\bin\cargo.exe'
if (-not (Test-Path -LiteralPath $cargo)) {
    $cargoCommand = Get-Command cargo.exe -ErrorAction SilentlyContinue
    if ($cargoCommand) { $cargo = $cargoCommand.Source }
}
if (-not (Test-Path -LiteralPath $cargo)) { throw 'Не найден cargo.exe для сборки Rust-движка.' }
$rustManifest = Join-Path $root 'rust\Cargo.toml'
& $cargo build --release --manifest-path $rustManifest --quiet
if ($LASTEXITCODE -ne 0) { throw ('cargo build завершился с ошибкой: ' + $LASTEXITCODE) }
$rustEngineSource = Join-Path $root 'rust\target\release\sweeptweak-engine.exe'
if (-not (Test-Path -LiteralPath $rustEngineSource)) { throw ('Не собран Rust-движок: ' + $rustEngineSource) }
$rustEngineDest = Join-Path $releaseDir 'runtime\engine\SweepTweak.Engine.exe'
[void](New-Item -ItemType Directory -Force -Path (Split-Path -Parent $rustEngineDest))
Copy-Item -LiteralPath $rustEngineSource -Destination $rustEngineDest -Force

foreach ($item in @('README.md', 'CHANGELOG.md', 'LICENSE', 'SweepTweak.bat')) {
    $src = Join-Path $root $item
    if (-not (Test-Path -LiteralPath $src)) { throw ('Нет обязательного файла/папки: ' + $item) }
    $dst = Join-Path $releaseDir $item
    if (Test-Path -LiteralPath $src -PathType Container) {
        Copy-Item -LiteralPath $src -Destination $dst -Recurse -Force
    } else {
        Copy-Item -LiteralPath $src -Destination $dst -Force
    }
}

foreach ($name in @('data-dir.txt', 'preview.log', 'desktop.log')) {
    $p = Join-Path $releaseDir $name
    if (Test-Path -LiteralPath $p) { Remove-Item -LiteralPath $p -Force }
}

Set-Content -LiteralPath (Join-Path $releaseDir 'VERSION') -Value $version -Encoding ASCII
$runtimeRust = Join-Path $releaseDir 'runtime\engine\SweepTweak.Engine.exe'
$exe = Join-Path $releaseDir 'SweepTweak.Desktop.exe'
foreach ($need in @($runtimeRust, $exe)) {
    if (-not (Test-Path -LiteralPath $need)) { throw ('В релизе нет обязательного файла: ' + $need) }
}

$signing = -not $Unsigned
$signScript = Join-Path $root 'tools\sign-file.ps1'
if ($signing) {
    if (-not (Test-Path -LiteralPath $signScript)) { throw ('Нет скрипта подписи: ' + $signScript) }
    Write-Host '  Подпись exe и управляемой DLL...' -ForegroundColor DarkGray
    foreach ($signFile in @($exe, (Join-Path $releaseDir 'SweepTweak.Desktop.dll'), $rustEngineDest)) {
        & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $signScript -File $signFile
        if ($LASTEXITCODE -ne 0) { throw ('Не удалось подписать: ' + $signFile) }
    }
} else {
    Write-Host '  ВНИМАНИЕ: сборка без подписи (-Unsigned).' -ForegroundColor Yellow
}

if (Test-Path -LiteralPath $zip) { Remove-Item -LiteralPath $zip -Force }
Compress-Archive -LiteralPath $releaseDir -DestinationPath $zip -CompressionLevel Optimal

$hash = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash
$sumFile = $zip + '.sha256'
Set-Content -LiteralPath $sumFile -Value ($hash + '  ' + [IO.Path]::GetFileName($zip)) -Encoding ASCII

if (Test-Path -LiteralPath $finalDir) { Remove-Item -LiteralPath $finalDir -Recurse -Force }
Move-Item -LiteralPath $releaseDir -Destination $finalDir
try { Remove-Item -LiteralPath $stage -Recurse -Force -ErrorAction SilentlyContinue } catch { }

# Legacy bridge for 1.6.0 only: its PowerShell updater requires these two
# files to accept a package. They are NOT part of the main ZIP; the 1.7.3
# engine deletes them on first start after the bridge update.
$legacyName = $releaseName + '-legacy-from-1.6'
$legacyZip = Join-Path $distDir ($legacyName + '.zip')
$legacyWeb = Join-Path $finalDir 'runtime\web\server.ps1'
$legacyEngine = Join-Path $finalDir 'runtime\engine\Engine.ps1'
if ((Test-Path -LiteralPath $legacyWeb) -or (Test-Path -LiteralPath $legacyEngine)) {
    throw 'Legacy bridge would overwrite an existing PowerShell file in the release.'
}
if (Test-Path -LiteralPath $legacyZip) { Remove-Item -LiteralPath $legacyZip -Force }
$stubMarker = 'SweepTweak legacy update compatibility stub'
[IO.File]::WriteAllText($legacyWeb, "# $stubMarker.`r`n# Safe to delete; SweepTweak 1.7.3 removes this on first launch.`r`n", [Text.UTF8Encoding]::new($false))
[IO.File]::WriteAllText($legacyEngine, "# $stubMarker.`r`n`$script:Version = '$version'`r`n", [Text.UTF8Encoding]::new($false))
try {
    Compress-Archive -LiteralPath $finalDir -DestinationPath $legacyZip -CompressionLevel Optimal
} finally {
    Remove-Item -LiteralPath $legacyWeb, $legacyEngine -Force -ErrorAction SilentlyContinue
}
$legacyHash = (Get-FileHash -LiteralPath $legacyZip -Algorithm SHA256).Hash
$legacySum = $legacyZip + '.sha256'
Set-Content -LiteralPath $legacySum -Value ($legacyHash + '  ' + [IO.Path]::GetFileName($legacyZip)) -Encoding ASCII

# Files created inside a low-integrity workspace inherit its Low Mandatory Level.
# Windows then starts even an admin-manifested exe at Low integrity and blocks
# HKCU/HKLM tweaks. Raise the delivered app files to the normal Medium level.
foreach ($appPath in @($finalDir, (Join-Path $root 'desktop\publish'))) {
    if (-not (Test-Path -LiteralPath $appPath)) { continue }
    try {
        & icacls.exe $appPath /setintegritylevel '(OI)(CI)Medium' /T 2>$null | Out-Null
    } catch { }
}

$isccCandidates = @(
    (Join-Path ([Environment]::GetFolderPath('ProgramFilesX86')) 'Inno Setup 6\ISCC.exe'),
    (Join-Path $env:ProgramFiles 'Inno Setup 6\ISCC.exe'),
    (Join-Path $env:LOCALAPPDATA 'Programs\Inno Setup 6\ISCC.exe')
)
$iscc = $isccCandidates | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -First 1
if (-not $iscc) {
    $isccCommand = Get-Command ISCC.exe -ErrorAction SilentlyContinue
    if ($isccCommand) { $iscc = $isccCommand.Source }
}
if (-not $iscc) {
    throw 'Не найден Inno Setup 6 (ISCC.exe). Установите Inno Setup 6 для сборки установщика.'
}
$iss = Join-Path $root 'tools\installer\SweepTweak.iss'
$installerAssets = Join-Path $root 'tools\installer'
$setup = Join-Path $distDir ('SweepTweak-v' + $version + '-Setup.exe')
$bootstrapFiles = @(
    @{ Name = 'MicrosoftEdgeWebView2Setup.exe'; Url = 'https://go.microsoft.com/fwlink/p/?LinkId=2124703' },
    @{ Name = 'windowsdesktop-runtime-8.0.34-win-x64.exe'; Url = 'https://builds.dotnet.microsoft.com/dotnet/WindowsDesktop/8.0.34/windowsdesktop-runtime-8.0.34-win-x64.exe' }
)
foreach ($bootstrap in $bootstrapFiles) {
    $bootstrapPath = Join-Path $installerAssets $bootstrap.Name
    if (-not (Test-Path -LiteralPath $bootstrapPath)) {
        Write-Host ('  Скачивание ' + $bootstrap.Name + '...') -ForegroundColor DarkGray
        try { [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12 } catch { }
        Invoke-WebRequest -Uri $bootstrap.Url -OutFile $bootstrapPath -UseBasicParsing -TimeoutSec 300 -ErrorAction Stop
        if (-not (Test-Path -LiteralPath $bootstrapPath)) { throw ('Не удалось скачать ' + $bootstrap.Name) }
    }
}
Write-Host '  Сборка установщика Inno Setup...' -ForegroundColor DarkGray
$isccArgs = @('/Qp', ('/DAppVersion=' + $version), ('/DSourceDir=' + $finalDir), ('/DOutputDir=' + $distDir), ('/DInstallerAssets=' + $installerAssets))
if ($signing) {
    $signToolCommand = 'powershell.exe -NoProfile -ExecutionPolicy Bypass -File "' + $signScript + '" -File $f'
    $isccArgs += ('/DSigningEnabled=1')
    $isccArgs += ('-sst=' + $signToolCommand)
}
$isccArgs += $iss
& $iscc @isccArgs
if ($LASTEXITCODE -ne 0) { throw ('ISCC завершился с ошибкой: ' + $LASTEXITCODE) }
if (-not (Test-Path -LiteralPath $setup)) { throw ('Установщик не создан: ' + $setup) }
$setupHash = (Get-FileHash -LiteralPath $setup -Algorithm SHA256).Hash
$setupSum = $setup + '.sha256'
Set-Content -LiteralPath $setupSum -Value ($setupHash + '  ' + [IO.Path]::GetFileName($setup)) -Encoding ASCII

Write-Host ''
Write-Host ('  Релиз собран: ' + $zip) -ForegroundColor Cyan
Write-Host ('  Версия: ' + $version) -ForegroundColor White
Write-Host ('  SHA-256: ' + $hash) -ForegroundColor White
Write-Host ('  Установщик: ' + $setup) -ForegroundColor Cyan
Write-Host ('  SHA-256 (Setup): ' + $setupHash) -ForegroundColor White
Write-Host ('  Распакованная сборка: ' + $finalDir) -ForegroundColor DarkGray
Write-Host ('  Контрольная сумма: ' + $sumFile) -ForegroundColor DarkGray
Write-Host ('  Контрольная сумма установщика: ' + $setupSum) -ForegroundColor DarkGray
Write-Host ('  Legacy bridge для 1.6.0: ' + $legacyZip) -ForegroundColor DarkGray
Write-Host ('  SHA-256 (Legacy bridge): ' + $legacyHash) -ForegroundColor DarkGray
Write-Host '  Не забудьте приложить ZIP к GitHub Release и заполнить Release notes.' -ForegroundColor DarkGray
Write-Host ''
