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
    $manifestVersion = if ($manifest -match 'assemblyIdentity[^>]+version="([^"]+)"') { $Matches[1] } else { '' }
    Check 'Manifest version matches' ($manifestVersion -eq ($version + '.0'))
    $targetsCatalog = Import-PowerShellDataFile -LiteralPath (Join-Path $root 'engine\Targets.psd1')
    Check 'Targets catalog version matches' ([string]$targetsCatalog.Version -eq $version)

    Check 'LICENSE exists (MIT)' ((Test-Path -LiteralPath (Join-Path $root 'LICENSE')) -and ([IO.File]::ReadAllText((Join-Path $root 'LICENSE')) -match '^MIT License'))
    Check 'CHANGELOG has current version' ([IO.File]::ReadAllText((Join-Path $root 'CHANGELOG.md')) -match ('(?m)^##\s+' + [regex]::Escape($version) + '\b'))

    if (Get-Command node.exe -ErrorAction SilentlyContinue) {
        & node.exe --check (Join-Path $root 'web\app.js') 2>$null
        Check 'node --check web/app.js' ($LASTEXITCODE -eq 0)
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
    } else {
        Write-Host 'SKIP Release notes hash check: dist\RELEASE_NOTES.md is not in a clean checkout' -ForegroundColor Yellow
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
            'runtime\web\redesign.css',
            'runtime\web\app.js',
            'runtime\engine\Engine.ps1',
            'Update-Desktop.ps1',
            'web\server.ps1',
            'engine\Engine.ps1'
        )) {
            Check ('ZIP contains ' + $rel) ($names -contains ($base + $rel))
        }
        foreach ($pair in @(
            @('runtime\web\server.ps1', 'web\server.ps1'),
            @('runtime\web\app.js', 'web\app.js'),
            @('runtime\web\redesign.css', 'web\redesign.css'),
            @('runtime\web\index.html', 'web\index.html'),
            @('runtime\engine\Engine.ps1', 'engine\Engine.ps1')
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
