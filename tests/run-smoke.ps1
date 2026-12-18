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
    $engineText = [IO.File]::ReadAllText((Join-Path $root 'engine\Engine.ps1'))
    if ($engineText -notmatch '\$script:Version\s*=\s*''([^'']+)''') { throw 'Version not found in engine\Engine.ps1' }
    $version = [string]$Matches[1]

    foreach ($rel in @(
        'web\server.ps1', 'engine\Engine.ps1', 'engine\Tools.ps1', 'engine\Optimization.ps1',
        'engine\Targets.psd1', 'engine\Strings.psd1', 'tools\build-release.ps1',
        'tools\sign-file.ps1', 'desktop\SweepTweak.Desktop\Update-Desktop.ps1'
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

    Check 'LICENSE exists (MIT)' ((Test-Path -LiteralPath (Join-Path $root 'LICENSE')) -and ([IO.File]::ReadAllText((Join-Path $root 'LICENSE')) -match '^MIT License'))
    Check 'CHANGELOG has current version' ([IO.File]::ReadAllText((Join-Path $root 'CHANGELOG.md')) -match ('(?m)^##\s+' + [regex]::Escape($version) + '\b'))

    if (Get-Command node.exe -ErrorAction SilentlyContinue) {
        & node.exe --check (Join-Path $root 'web\app.js') 2>$null
        Check 'node --check web/app.js' ($LASTEXITCODE -eq 0)
    }

    $serverText = [IO.File]::ReadAllText((Join-Path $root 'web\server.ps1'))
    Check 'Server has legacy desktop bridge' ($serverText -match 'legacyDesktop' -and $serverText -match 'SWEEPTWEAK_DESKTOP')
    $helperText = [IO.File]::ReadAllText((Join-Path $root 'desktop\SweepTweak.Desktop\Update-Desktop.ps1'))
    Check 'Updater has backup/rollback' ($helperText -match 'backupRoot' -and $helperText -match 'rollback finished')
    Check 'Updater clears pending state' ($helperText -match 'Remove-PendingFiles')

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
    foreach ($signedArtifact in @($setup, (Join-Path $root ('dist\SweepTweak-v' + $version + '\SweepTweak.Desktop.exe')))) {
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
            'runtime\web\server.ps1',
            'runtime\engine\Engine.ps1',
            'Update-Desktop.ps1',
            'web\server.ps1',
            'engine\Engine.ps1'
        )) {
            Check ('ZIP contains ' + $rel) ($names -contains ($base + $rel))
        }
        Check 'ZIP has no dev data profile' (($names -notcontains ($base + 'data-dir.txt')) -and ($names -notcontains ($base + 'desktop.log')))
    } finally {
        $archive.Dispose()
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
