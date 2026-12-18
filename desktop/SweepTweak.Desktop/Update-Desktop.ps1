param(
    [Parameter(Mandatory = $true)][int]$ParentPid,
    [Parameter(Mandatory = $true)][string]$Package,
    [Parameter(Mandatory = $true)][string]$AppDir,
    [string]$ExeName = 'SweepTweak.Desktop.exe',
    [string]$DataDir = '',
    [string]$LogPath = ''
)

$ErrorActionPreference = 'Stop'

function Write-UpdateLog([string]$Message) {
    if (-not $LogPath) { return }
    try {
        $dir = Split-Path -Parent $LogPath
        if ($dir -and -not (Test-Path -LiteralPath $dir)) { [void](New-Item -ItemType Directory -Force -Path $dir -ErrorAction SilentlyContinue) }
        Add-Content -LiteralPath $LogPath -Value ((Get-Date -Format 'yyyy-MM-dd HH:mm:ss') + ' ' + $Message) -Encoding UTF8
    } catch { }
}

function Remove-PendingFiles([string]$DataDirectory, [string]$PackagePath) {
    if (-not $DataDirectory) { return }
    $updatesRoot = Join-Path $DataDirectory 'updates'
    try { Remove-Item -LiteralPath (Join-Path $updatesRoot 'pending.json') -Force -ErrorAction SilentlyContinue } catch { }
    try {
        if ($PackagePath -and ((Split-Path -Parent $PackagePath) -eq $updatesRoot)) {
            Remove-Item -LiteralPath $PackagePath -Recurse -Force -ErrorAction SilentlyContinue
        }
    } catch { }
}

function Start-DesktopApp([string]$TargetDir, [string]$Name) {
    try {
        $path = Join-Path $TargetDir $Name
        if (Test-Path -LiteralPath $path) {
            Start-Process -FilePath $path -WorkingDirectory $TargetDir
            return $true
        }
    } catch { }
    return $false
}

try {
    Write-UpdateLog ("update helper started; parent=$ParentPid; package=$Package")
    $deadline = (Get-Date).AddSeconds(60)
    while (Get-Process -Id $ParentPid -ErrorAction SilentlyContinue) {
        if ((Get-Date) -gt $deadline) { throw 'parent process is still running' }
        Start-Sleep -Milliseconds 200
    }
    Start-Sleep -Milliseconds 700

    if (-not (Test-Path -LiteralPath (Join-Path $Package 'SweepTweak.Desktop.exe'))) { throw 'package does not contain SweepTweak.Desktop.exe' }
    if (-not (Test-Path -LiteralPath (Join-Path $Package 'runtime\web\server.ps1'))) { throw 'package does not contain runtime files' }

    # FullName from Get-Item expands 8.3 short names, so it matches child FullName values.
    $source = (Get-Item -LiteralPath $Package).FullName
    $target = (Get-Item -LiteralPath $AppDir).FullName
    $files = @(Get-ChildItem -LiteralPath $source -Recurse -File -Force)

    $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
    $backupRoot = ''
    if ($DataDir) {
        $backupRoot = Join-Path (Join-Path $DataDir 'backup') ('update-desktop-' + $stamp + '-' + [guid]::NewGuid().ToString('N').Substring(0, 6))
        [void](New-Item -ItemType Directory -Force -Path $backupRoot -ErrorAction Stop)
    }

    $backupRels = New-Object System.Collections.Generic.List[string]
    $createdRels = New-Object System.Collections.Generic.List[string]
    $copied = 0

    try {
        foreach ($file in $files) {
            $rel = $file.FullName.Substring($source.Length).TrimStart('\')
            if ($rel -match '^(data|logs)(\\|$)' -or $rel -eq 'data-dir.txt' -or $rel -eq 'desktop.log' -or $rel -eq 'preview.log') { continue }
            $dest = Join-Path $target $rel
            $destDir = Split-Path -Parent $dest
            if (-not (Test-Path -LiteralPath $destDir)) { [void](New-Item -ItemType Directory -Force -Path $destDir -ErrorAction Stop) }

            if (Test-Path -LiteralPath $dest) {
                if (Test-Path -LiteralPath $dest -PathType Leaf) {
                    if ($backupRoot) {
                        $backupFile = Join-Path $backupRoot $rel
                        $backupDir = Split-Path -Parent $backupFile
                        if (-not (Test-Path -LiteralPath $backupDir)) { [void](New-Item -ItemType Directory -Force -Path $backupDir -ErrorAction Stop) }
                        Copy-Item -LiteralPath $dest -Destination $backupFile -Force -ErrorAction Stop
                        $backupRels.Add($rel)
                    }
                }
            } else {
                $createdRels.Add($rel)
            }

            $ok = $false
            for ($attempt = 0; $attempt -lt 20 -and -not $ok; $attempt++) {
                try {
                    Copy-Item -LiteralPath $file.FullName -Destination $dest -Force -ErrorAction Stop
                    $ok = $true
                } catch {
                    Start-Sleep -Milliseconds 300
                }
            }
            if (-not $ok) { throw ('could not replace file: ' + $rel) }
            $copied++
        }
    } catch {
        Write-UpdateLog ('copy failed: ' + $_.Exception.Message)
        Write-UpdateLog 'rolling back update...'
        $restored = 0
        $rollbackErrors = 0
        if ($backupRoot) {
            foreach ($rel in $backupRels) {
                try {
                    $from = Join-Path $backupRoot $rel
                    $to = Join-Path $target $rel
                    $parent = Split-Path -Parent $to
                    if (-not (Test-Path -LiteralPath $parent)) { [void](New-Item -ItemType Directory -Force -Path $parent -ErrorAction SilentlyContinue) }
                    Copy-Item -LiteralPath $from -Destination $to -Force -ErrorAction Stop
                    $restored++
                } catch {
                    $rollbackErrors++
                }
            }
        }
        foreach ($rel in $createdRels) {
            try {
                $createdPath = Join-Path $target $rel
                if (Test-Path -LiteralPath $createdPath) { Remove-Item -LiteralPath $createdPath -Force -ErrorAction Stop }
            } catch {
                $rollbackErrors++
            }
        }
        Write-UpdateLog ("rollback finished; restored=$restored; rollbackErrors=$rollbackErrors")
        Remove-PendingFiles -DataDirectory $DataDir -PackagePath $Package
        if (Start-DesktopApp -TargetDir $target -Name $ExeName) { Write-UpdateLog 'old version relaunched after rollback' }
        exit 1
    }
    Write-UpdateLog ("copied $copied files; backup=$backupRoot")

    try {
        $icacls = Join-Path ([Environment]::SystemDirectory) 'icacls.exe'
        if (Test-Path -LiteralPath $icacls) {
            $previousErrorAction = $ErrorActionPreference
            $ErrorActionPreference = 'Continue'
            try {
                $icOutput = & $icacls $target /setintegritylevel '(OI)(CI)Medium' /T 2>&1 | Out-String
                $icCode = $LASTEXITCODE
            } finally {
                $ErrorActionPreference = $previousErrorAction
            }
            if ($icCode -eq 0) {
                Write-UpdateLog 'integrity labels set to Medium'
            } else {
                Write-UpdateLog ('integrity labels not changed; icacls exit=' + $icCode)
            }
        } else {
            Write-UpdateLog ('icacls not found: ' + $icacls)
        }
    } catch {
        Write-UpdateLog ('integrity step failed: ' + $_.Exception.Message)
    }

    $exe = Join-Path $target $ExeName
    if (-not (Test-Path -LiteralPath $exe)) { throw 'updated exe is missing' }
    Remove-PendingFiles -DataDirectory $DataDir -PackagePath $Package

    if ($backupRoot -and (Test-Path -LiteralPath $backupRoot)) {
        try {
            $backupParentDir = Split-Path -Parent $backupRoot
            Get-ChildItem -LiteralPath $backupParentDir -Directory -Filter 'update-desktop-*' -ErrorAction SilentlyContinue |
                Sort-Object LastWriteTime -Descending | Select-Object -Skip 2 |
                ForEach-Object { try { Remove-Item -LiteralPath $_.FullName -Recurse -Force -ErrorAction SilentlyContinue } catch { } }
        } catch { }
    }

    Start-Process -FilePath $exe -WorkingDirectory $target
    Write-UpdateLog 'desktop relaunched'
}
catch {
    Write-UpdateLog ('update failed: ' + $_.Exception.Message)
    if (-not (Get-Process -Id $ParentPid -ErrorAction SilentlyContinue)) {
        try { [void](Start-DesktopApp -TargetDir $AppDir -Name $ExeName) } catch { }
    }
    exit 1
}
