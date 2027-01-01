#Requires -Version 5.1
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$helper = Join-Path $root 'dist\SweepTweak-v1.7.2\runtime\engine\SweepTweak.Engine.exe'
if (-not (Test-Path -LiteralPath $helper)) { $helper = Join-Path $root 'rust\target\release\sweeptweak-engine.exe' }
$tmp = Join-Path $root ('tests\.rollback-tmp-' + [guid]::NewGuid().ToString('N').Substring(0, 8))
$failed = 0

function Check([string]$Name, [bool]$Condition) {
    if ($Condition) {
        Write-Host ('PASS ' + $Name) -ForegroundColor Green
    } else {
        Write-Host ('FAIL ' + $Name) -ForegroundColor Red
        $script:failed++
    }
}

try {
    if (-not (Test-Path -LiteralPath $helper)) { throw 'Native engine not built; run build-release.ps1 first.' }
    $app = Join-Path $tmp 'app'
    $data = Join-Path $tmp 'data'
    $updates = Join-Path $data 'updates'
    $package = Join-Path $updates 'pending-test'
    $pkgRuntimeEngine = Join-Path $package 'runtime\engine'
    $appRuntimeWeb = Join-Path $app 'runtime\web'
    New-Item -ItemType Directory -Force -Path $pkgRuntimeEngine, (Join-Path $package 'runtime\web'), $appRuntimeWeb, $updates | Out-Null

    $oldWeb = 'OLD-WEB-CONTENT'
    Copy-Item -LiteralPath "$env:SystemRoot\System32\where.exe" -Destination (Join-Path $app 'SweepTweak.Desktop.exe')
    $oldExeHash = (Get-FileHash -LiteralPath (Join-Path $app 'SweepTweak.Desktop.exe') -Algorithm SHA256).Hash
    Set-Content -LiteralPath (Join-Path $appRuntimeWeb 'app.js') -Value $oldWeb -Encoding ASCII
    Set-Content -LiteralPath (Join-Path $app 'keep.txt') -Value 'KEEP-ME' -Encoding ASCII

    Copy-Item -LiteralPath "$env:SystemRoot\System32\whoami.exe" -Destination (Join-Path $package 'SweepTweak.Desktop.exe')
    Set-Content -LiteralPath (Join-Path $package 'A-newfile.txt') -Value 'NEW-FILE' -Encoding ASCII
    Set-Content -LiteralPath (Join-Path $package 'runtime\web\app.js') -Value 'NEW-WEB-CONTENT' -Encoding ASCII
    Set-Content -LiteralPath (Join-Path $pkgRuntimeEngine 'SweepTweak.Engine.exe') -Value 'NEW-ENGINE-CONTENT' -Encoding ASCII
    Set-Content -LiteralPath (Join-Path $updates 'pending.json') -Value '{"package":"test","version":"0.0.0"}' -Encoding ASCII

    # A destination that is a directory makes fs::copy fail after some files were copied,
    # exercising the rollback path of the native updater.
    New-Item -ItemType Directory -Force -Path (Join-Path $app 'blocked.txt') | Out-Null
    Set-Content -LiteralPath (Join-Path $package 'blocked.txt') -Value 'BLOCK' -Encoding ASCII

    $logPath = Join-Path $data 'logs\rollback.log'
    $proc = Start-Process -FilePath $helper -ArgumentList @('--apply-update', '--parent-pid', '0', '--package', $package, '--app-dir', $app, '--data-dir', $data, '--log-path', $logPath) -PassThru -Wait -WindowStyle Hidden
    $exitCode = $proc.ExitCode
    Check 'helper exits non-zero after copy failure' ($exitCode -ne 0)

    $log = if (Test-Path -LiteralPath $logPath) { Get-Content -LiteralPath $logPath -Raw -Encoding UTF8 } else { '' }
    if ($log) { Write-Host ('HELPER LOG: ' + (($log -split '\r?\n' | Where-Object { $_.Trim() }) -join ' | ')) }
    Check 'log says rolling back' ($log -match 'rolling back update')
    Check 'rollback finished without errors' ($log -match 'rollback finished; restored=\d+; rollbackErrors=0')
    Check 'old exe restored' ((Get-FileHash -LiteralPath (Join-Path $app 'SweepTweak.Desktop.exe') -Algorithm SHA256).Hash -eq $oldExeHash)
    Check 'old web file restored' ((Get-Content -LiteralPath (Join-Path $appRuntimeWeb 'app.js') -Raw).Trim() -eq $oldWeb)
    Check 'new file removed' (-not (Test-Path -LiteralPath (Join-Path $app 'A-newfile.txt')))
    Check 'unrelated file untouched' ((Get-Content -LiteralPath (Join-Path $app 'keep.txt') -Raw).Trim() -eq 'KEEP-ME')
    Check 'pending manifest removed' (-not (Test-Path -LiteralPath (Join-Path $updates 'pending.json')))
    Check 'pending package removed' (-not (Test-Path -LiteralPath $package))

    $backup = Get-ChildItem -LiteralPath (Join-Path $data 'backup') -Directory -Filter 'update-desktop-*' -ErrorAction SilentlyContinue | Select-Object -First 1
    Check 'backup directory created' ($null -ne $backup)
    if ($backup) {
        $backupExe = Join-Path $backup.FullName 'SweepTweak.Desktop.exe'
        Check 'backup has old exe' ((Test-Path -LiteralPath $backupExe) -and ((Get-FileHash -LiteralPath $backupExe -Algorithm SHA256).Hash -eq $oldExeHash))
    }
}
finally {
    if (Test-Path -LiteralPath $tmp) { Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue }
}

if ($failed -gt 0) {
    Write-Host ('ROLLBACK TEST FAILED: ' + $failed) -ForegroundColor Red
    exit 1
}
Write-Host 'ROLLBACK TEST PASSED' -ForegroundColor Green
exit 0
