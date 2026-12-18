#Requires -Version 5.1
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$helper = Join-Path $root 'desktop\SweepTweak.Desktop\Update-Desktop.ps1'
$tmp = Join-Path $env:TEMP ('sweeptweak-rollback-' + [guid]::NewGuid().ToString('N'))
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
    $app = Join-Path $tmp 'app'
    $data = Join-Path $tmp 'data'
    $updates = Join-Path $data 'updates'
    $package = Join-Path $updates 'pending-test'
    $pkgRuntimeWeb = Join-Path $package 'runtime\web'
    $pkgRuntimeEngine = Join-Path $package 'runtime\engine'
    $appRuntimeWeb = Join-Path $app 'runtime\web'
    New-Item -ItemType Directory -Force -Path $pkgRuntimeWeb, $pkgRuntimeEngine, $appRuntimeWeb, $updates | Out-Null

    $oldExe = 'OLD-EXE-CONTENT'
    $oldServer = 'OLD-SERVER-CONTENT'
    Set-Content -LiteralPath (Join-Path $app 'SweepTweak.Desktop.exe') -Value $oldExe -Encoding ASCII
    Set-Content -LiteralPath (Join-Path $appRuntimeWeb 'server.ps1') -Value $oldServer -Encoding ASCII
    Set-Content -LiteralPath (Join-Path $app 'keep.txt') -Value 'KEEP-ME' -Encoding ASCII

    Set-Content -LiteralPath (Join-Path $package 'SweepTweak.Desktop.exe') -Value 'NEW-EXE-CONTENT' -Encoding ASCII
    Set-Content -LiteralPath (Join-Path $package 'A-newfile.txt') -Value 'NEW-FILE' -Encoding ASCII
    Set-Content -LiteralPath (Join-Path $pkgRuntimeWeb 'server.ps1') -Value 'NEW-SERVER-CONTENT' -Encoding ASCII
    Set-Content -LiteralPath (Join-Path $pkgRuntimeEngine 'Engine.ps1') -Value 'NEW-ENGINE-CONTENT' -Encoding ASCII
    Set-Content -LiteralPath (Join-Path $updates 'pending.json') -Value '{"package":"test","version":"0.0.0"}' -Encoding ASCII
    [IO.File]::WriteAllText((Join-Path $package 'Update-Desktop.ps1'), [IO.File]::ReadAllText($helper), [Text.UTF8Encoding]::new($true))

    $helperText = [IO.File]::ReadAllText($helper)
    $filesMarker = '$files = @(Get-ChildItem -LiteralPath $source -Recurse -File -Force)'
    $injected = $helperText.Replace($filesMarker, $filesMarker + '; Write-UpdateLog ("QA files=" + $files.Count)')
    $insert = '$copied++; if ($copied -ge $files.Count) { throw ''QA injected copy failure'' }'
    $injected = $injected.Replace('$copied++', $insert)
    if ($injected -eq $helperText -or -not $injected.Contains('QA injected copy failure')) { throw 'Could not inject test failure into helper copy' }
    $testHelper = Join-Path $tmp 'Update-Desktop.test.ps1'
    [IO.File]::WriteAllText($testHelper, $injected, [Text.UTF8Encoding]::new($true))
    $logPath = Join-Path $data 'logs\rollback.log'

    & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $testHelper -ParentPid 999999 -Package $package -AppDir $app -DataDir $data -LogPath $logPath
    $exitCode = $LASTEXITCODE
    Check 'helper exits non-zero after injected failure' ($exitCode -ne 0)

    $log = if (Test-Path -LiteralPath $logPath) { Get-Content -LiteralPath $logPath -Raw -Encoding UTF8 } else { '' }
    if ($log) { Write-Host ('HELPER LOG: ' + (($log -split '\r?\n' | Where-Object { $_.Trim() }) -join ' | ')) }
    Check 'log says rolling back' ($log -match 'rolling back update')
    Check 'rollback finished without errors' ($log -match 'rollback finished; restored=\d+; rollbackErrors=0')
    Check 'old exe restored' ((Get-Content -LiteralPath (Join-Path $app 'SweepTweak.Desktop.exe') -Raw).Trim() -eq $oldExe)
    Check 'old server restored' ((Get-Content -LiteralPath (Join-Path $appRuntimeWeb 'server.ps1') -Raw).Trim() -eq $oldServer)
    Check 'new file removed' (-not (Test-Path -LiteralPath (Join-Path $app 'A-newfile.txt')))
    Check 'not-yet-copied engine absent' (-not (Test-Path -LiteralPath (Join-Path $app 'runtime\engine\Engine.ps1')))
    Check 'unrelated file untouched' ((Get-Content -LiteralPath (Join-Path $app 'keep.txt') -Raw).Trim() -eq 'KEEP-ME')
    Check 'pending manifest removed' (-not (Test-Path -LiteralPath (Join-Path $updates 'pending.json')))
    Check 'pending package removed' (-not (Test-Path -LiteralPath $package))

    $backup = Get-ChildItem -LiteralPath (Join-Path $data 'backup') -Directory -Filter 'update-desktop-*' -ErrorAction SilentlyContinue | Select-Object -First 1
    Check 'backup directory created' ($null -ne $backup)
    if ($backup) {
        $backupFiles = @(Get-ChildItem -LiteralPath $backup.FullName -Recurse -File -ErrorAction SilentlyContinue)
        $backupExe = @($backupFiles | Where-Object { $_.Name -eq 'SweepTweak.Desktop.exe' } | Select-Object -First 1)
        if ($backupExe.Count -eq 0) {
            Write-Host ('Backup files: ' + (($backupFiles | ForEach-Object { $_.FullName.Substring($backup.FullName.Length).TrimStart('\') }) -join ', ')) -ForegroundColor Yellow
        }
        Check 'backup has old exe' ($backupExe.Count -gt 0 -and ((Get-Content -LiteralPath $backupExe[0].FullName -Raw).Trim() -eq $oldExe))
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
