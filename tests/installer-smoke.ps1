#Requires -Version 5.1
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$version = ([regex]::Match([IO.File]::ReadAllText((Join-Path $root 'rust\Cargo.toml')), '(?m)^\s*version\s*=\s*"([^"]+)"')).Groups[1].Value
$setup = Join-Path $root ('dist\SweepTweak-v' + $version + '-Setup.exe')
$tmp = Join-Path $env:TEMP ('sweeptweak-installer-' + [guid]::NewGuid().ToString('N'))
$appDir = Join-Path $tmp 'SweepTweak'
$failed = 0

function Check([string]$Name, [bool]$Condition) {
    if ($Condition) {
        Write-Host ('PASS ' + $Name) -ForegroundColor Green
    } else {
        Write-Host ('FAIL ' + $Name) -ForegroundColor Red
        $script:failed++
    }
}

function Wait-Exit($Process, [int]$TimeoutMs = 300000) {
    if (-not $Process.WaitForExit($TimeoutMs)) {
        try { $Process.Kill() } catch { }
        throw ('Process timed out: ' + $Process.Id)
    }
    return $Process.ExitCode
}

try {
    Check 'Setup exists' (Test-Path -LiteralPath $setup)
    if (-not (Test-Path -LiteralPath $setup)) { throw 'Setup missing; run tools\build-release.ps1 first' }
    New-Item -ItemType Directory -Force -Path $tmp | Out-Null

    $installLog = Join-Path $tmp 'install.log'
    $install = Start-Process -FilePath $setup -ArgumentList @(
        '/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART',
        ('/LOG=' + $installLog),
        ('/DIR="' + $appDir + '"')
    ) -PassThru
    Check 'Installer exits 0' ((Wait-Exit $install) -eq 0)
    Check 'Installed exe exists' (Test-Path -LiteralPath (Join-Path $appDir 'SweepTweak.Desktop.exe'))
    Check 'Installed Rust engine exists' (Test-Path -LiteralPath (Join-Path $appDir 'runtime\engine\SweepTweak.Engine.exe'))
    Check 'No PowerShell runtime installed' (-not (Test-Path -LiteralPath (Join-Path $appDir 'runtime\web\server.ps1')) -and -not (Test-Path -LiteralPath (Join-Path $appDir 'runtime\engine\Engine.ps1')) -and -not (Test-Path -LiteralPath (Join-Path $appDir 'Update-Desktop.ps1')))
    Check 'Uninstaller exists' (Test-Path -LiteralPath (Join-Path $appDir 'unins000.exe'))

    $uninstaller = Join-Path $appDir 'unins000.exe'
    if (Test-Path -LiteralPath $uninstaller) {
        $uninstallSignature = Get-AuthenticodeSignature -LiteralPath $uninstaller
        Check 'Uninstaller is Authenticode-signed' ($uninstallSignature.SignatureType -eq 'Authenticode')
    }

    $commonDesktop = [Environment]::GetFolderPath('CommonDesktopDirectory')
    $commonPrograms = [Environment]::GetFolderPath('CommonPrograms')
    Check 'Common desktop shortcut exists' (Test-Path -LiteralPath (Join-Path $commonDesktop 'SweepTweak.lnk'))
    $menuDir = Join-Path $commonPrograms 'SweepTweak'
    $menuLinks = @(Get-ChildItem -LiteralPath $menuDir -Filter '*.lnk' -ErrorAction SilentlyContinue)
    Check 'Common Start Menu folder has shortcuts' ($menuLinks.Count -ge 2)

    $uninstallEntry = @()
    foreach ($key in @(
        'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*',
        'HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*',
        'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*'
    )) {
        $uninstallEntry += @(Get-ItemProperty -Path $key -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -like ('SweepTweak ' + $version + '*') })
    }
    Check 'Uninstall registry entry exists' ($uninstallEntry.Count -gt 0)

    $uninstallLog = Join-Path $tmp 'uninstall.log'
    if (Test-Path -LiteralPath $uninstaller) {
        $uninstall = Start-Process -FilePath $uninstaller -ArgumentList @(
            '/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART', ('/LOG=' + $uninstallLog)
        ) -PassThru
        Check 'Uninstaller exits 0' ((Wait-Exit $uninstall) -eq 0)
        Start-Sleep -Seconds 2
    }
    Check 'Install directory removed' (-not (Test-Path -LiteralPath $appDir))
    Check 'Common desktop shortcut removed' (-not (Test-Path -LiteralPath (Join-Path $commonDesktop 'SweepTweak.lnk')))
    Check 'Common Start Menu folder removed' (-not (Test-Path -LiteralPath $menuDir))
}
finally {
    if (Test-Path -LiteralPath (Join-Path $appDir 'unins000.exe')) {
        try {
            $cleanup = Start-Process -FilePath (Join-Path $appDir 'unins000.exe') -ArgumentList '/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART' -PassThru
            [void]$cleanup.WaitForExit(120000)
        } catch { }
    }
    if (Test-Path -LiteralPath $tmp) { Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue }
}

if ($failed -gt 0) {
    Write-Host ('INSTALLER TEST FAILED: ' + $failed) -ForegroundColor Red
    exit 1
}
Write-Host 'INSTALLER TEST PASSED' -ForegroundColor Green
exit 0
