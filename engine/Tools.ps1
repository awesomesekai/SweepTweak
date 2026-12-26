# ==================================================================
#  SweepTweak v1.5.1 — инструменты обслуживания (чистый PowerShell)
#  Здоровье ПК, топ папок, большие файлы, «хвосты» деинсталляции,
#  старые драйверы, sfc/DISM, сброс сети, ярлыки.
# ==================================================================

$script:BigFileScript = {
    param($Job)
    $Root = [string]$Job.Root
    $MinBytes = [long]$Job.Min
    $lp = if ($Root.StartsWith('\\?\')) { $Root } elseif ($Root.StartsWith('\\')) { '\\?\UNC\' + $Root.Substring(2) } else { '\\?\' + $Root }
    $out = New-Object 'System.Collections.Generic.List[string]'
    $stack = New-Object 'System.Collections.Generic.Stack[string]'
    $stack.Push($lp)
    while ($stack.Count -gt 0) {
        $dir = $stack.Pop()
        try {
            $da = [IO.File]::GetAttributes($dir)
            if (($da -band [IO.FileAttributes]::ReparsePoint) -ne 0) { continue }
            foreach ($f in [IO.Directory]::EnumerateFiles($dir)) {
                try {
                    $fi = New-Object IO.FileInfo($f)
                    if ($fi.Length -ge $MinBytes) { $out.Add($fi.Length.ToString() + "`t" + $f) }
                }
                catch { }
            }
            foreach ($sd in [IO.Directory]::EnumerateDirectories($dir)) { $stack.Push($sd) }
        }
        catch { }
    }
    # Wrap in a unary comma so PowerShell does not enumerate the result:
    # Invoke-Parallel keeps the first output object of each worker.
    return ,$out.ToArray()
}

function Get-HealthReport {
    $h = [ordered]@{
        os            = ''
        uptime        = ''
        ramFree       = ''
        disks         = @()
        diskHealth    = ''
        restorePoints = -1
        lastRestore   = ''
        pendingReboot = ''
        defender      = ''
        problems      = @()
        ok            = $true
    }
    try {
        $os = Get-CimInstance Win32_OperatingSystem -ErrorAction Stop
        $h.os = ('{0} {1}' -f $os.Caption, $os.Version).Trim()
        $up = (Get-Date) - $os.LastBootUpTime
        $h.uptime = '{0} {1} {2} {3}' -f [int]$up.Days, (T 'heal.d'), [int]$up.Hours, (T 'heal.h')
        $h.ramFree = '{0} / {1}' -f (Format-Bytes ([double]$os.FreePhysicalMemory * 1KB)), (Format-Bytes ([double]$os.TotalVisibleMemorySize * 1KB))
    }
    catch { $h.ok = $false }

    foreach ($d in Get-FixedDrives) {
        try {
            $di = New-Object System.IO.DriveInfo($d.TrimEnd('\'))
            if (-not $di.IsReady) { continue }
            $free = [double]$di.AvailableFreeSpace
            $total = [double]$di.TotalSize
            $pct = 0
            if ($total -gt 0) { $pct = [int](100 * $free / $total) }
            $h.disks += [pscustomobject]@{
                drive = $d; free = $free; total = $total
                freeText = (Format-Bytes $free); totalText = (Format-Bytes $total); pct = $pct
            }
            if ($total -gt 0 -and ($free / $total) -lt 0.1) {
                $h.problems += (Tf 'heal.lowSpace' @($d, (Format-Bytes $free)))
            }
        }
        catch { }
    }

    try {
        $pd = @(Get-PhysicalDisk -ErrorAction Stop)
        $bad = @($pd | Where-Object { $_.HealthStatus -ne 'Healthy' })
        if ($bad.Count -gt 0) {
            $h.diskHealth = ($bad | ForEach-Object { '{0}: {1}' -f $_.FriendlyName, $_.HealthStatus }) -join '; '
            $h.problems += $h.diskHealth
        }
        else { $h.diskHealth = (T 'heal.healthy') }
    }
    catch { $h.diskHealth = (T 'val.na') }

    try {
        $rp = @(Get-ComputerRestorePoint -ErrorAction Stop)
        $h.restorePoints = $rp.Count
        if ($rp.Count -gt 0) {
            $last = $rp | Sort-Object -Property CreationTime -Descending | Select-Object -First 1
            $h.lastRestore = $last.ConvertToDateTime($last.CreationTime).ToString('dd.MM.yyyy HH:mm')
        }
    }
    catch { $h.restorePoints = -1 }

    $pending = @()
    if (Test-Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Component Based Servicing\RebootPending') { $pending += 'CBS' }
    if (Test-Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate\Auto Update\RebootRequired') { $pending += 'WU' }
    if ($pending.Count -gt 0) {
        $h.pendingReboot = ($pending -join ', ')
        $h.problems += (T 'heal.reboot')
    }
    else { $h.pendingReboot = (T 'val.no') }

    try {
        $mp = Get-MpComputerStatus -ErrorAction Stop
        $state = if ($mp.RealTimeProtectionEnabled) { (T 'val.on') } else { (T 'val.off') }
        $h.defender = '{0}: {1}' -f (T 'heal.defRealTime'), $state
        if (-not $mp.RealTimeProtectionEnabled) { $h.problems += (T 'heal.defOff') }
    }
    catch { $h.defender = (T 'val.na') }

    if ($h.problems.Count -gt 0) { $h.ok = $false }
    return [pscustomobject]$h
}

function Get-TopFoldersReport {
    param([int]$Top = 20, [switch]$IncludeSystem)
    $skip = @('Windows', 'Program Files', 'Program Files (x86)', 'ProgramData', '$Recycle.Bin', 'System Volume Information', 'Recovery', 'PerfLogs', '$WinREAgent', 'Windows.old')
    $candidates = New-Object 'System.Collections.Generic.List[string]'
    foreach ($d in Get-FixedDrives) {
        $driveRoot = $d.TrimEnd('\') + '\'
        try {
            foreach ($dir in @(Get-ChildItem -LiteralPath $driveRoot -Directory -Force -ErrorAction SilentlyContinue)) {
                if (-not $IncludeSystem -and ($skip -contains $dir.Name)) { continue }
                if ($dir.Attributes -band [IO.FileAttributes]::ReparsePoint) { continue }
                $subs = @(Get-ChildItem -LiteralPath $dir.FullName -Directory -Force -ErrorAction SilentlyContinue |
                    Where-Object { -not ($_.Attributes -band [IO.FileAttributes]::ReparsePoint) })
                if ($subs.Count -eq 0) { $candidates.Add($dir.FullName) }
                else {
                    foreach ($sub in $subs) { $candidates.Add($sub.FullName) }
                }
            }
        }
        catch { }
    }
    if ($candidates.Count -eq 0) { return @() }
    $sizes = Get-SizesParallel -Paths ([string[]]$candidates.ToArray()) -Workers 4
    $rows = @()
    foreach ($p in $sizes.Keys) {
        if ($sizes[$p] -le 0) { continue }
        $rows += [pscustomobject]@{ Path = $p; Bytes = [long]$sizes[$p]; Text = (Format-Bytes ([long]$sizes[$p])) }
    }
    return @($rows | Sort-Object -Property Bytes -Descending | Select-Object -First $Top)
}

function Find-BigFilesReport {
    param([double]$MinBytes = 1GB, [int]$Max = 60)
    $skip = @('Windows', 'Program Files', 'Program Files (x86)', 'ProgramData', '$Recycle.Bin', 'System Volume Information', 'Recovery', 'PerfLogs', '$WinREAgent')
    $roots = New-Object 'System.Collections.Generic.List[string]'
    foreach ($d in Get-FixedDrives) {
        $driveRoot = $d.TrimEnd('\') + '\'
        try {
            foreach ($dir in @(Get-ChildItem -LiteralPath $driveRoot -Directory -Force -ErrorAction SilentlyContinue)) {
                if ($skip -contains $dir.Name) { continue }
                if ($dir.Attributes -band [IO.FileAttributes]::ReparsePoint) { continue }
                $roots.Add($dir.FullName)
            }
        }
        catch { }
    }
    if ($roots.Count -eq 0) { return @() }
    $jobs = @(foreach ($root in $roots) { [pscustomobject]@{ Root = $root; Min = [long]$MinBytes } })
    $lines = New-Object 'System.Collections.Generic.List[string]'
    $results = @(Invoke-Parallel -Script $script:BigFileScript -Items $jobs -Workers 4)
    foreach ($r in $results) {
        if ($null -eq $r) { continue }
        foreach ($line in @($r)) { if ($line) { $lines.Add([string]$line) } }
    }
    $rows = @()
    foreach ($line in $lines) {
        $i = $line.IndexOf("`t")
        if ($i -lt 1) { continue }
        $bytes = [long]$line.Substring(0, $i)
        if ($bytes -lt $MinBytes) { continue }
        $path = $line.Substring($i + 1)
        $path = $path -replace '^\\\\\?\\UNC\\', '\\\\'
        $path = $path -replace '^\\\\\?\\', ''
        $rows += [pscustomobject]@{ Path = $path; Bytes = $bytes; Text = (Format-Bytes $bytes) }
    }
    return @($rows | Sort-Object -Property Bytes -Descending | Select-Object -First $Max)
}

# ------------------------------------------------------------------
#  «Хвосты» деинсталляции
# ------------------------------------------------------------------
function Get-UninstallKeys {
    $roots = @(
        'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall',
        'HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall',
        'HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall'
    )
    $result = @()
    foreach ($root in $roots) {
        if (-not (Test-Path -LiteralPath $root)) { continue }
        foreach ($key in @(Get-ChildItem -LiteralPath $root -ErrorAction SilentlyContinue)) {
            $p = $null
            try { $p = Get-ItemProperty -LiteralPath $key.PSPath -ErrorAction Stop } catch { continue }
            if (-not $p.DisplayName) { continue }
            $est = [long]0
            try { if ($null -ne $p.EstimatedSize) { $est = [long]$p.EstimatedSize } } catch { }
            $sysComp = 0
            try { if ($null -ne $p.SystemComponent) { $sysComp = [int]$p.SystemComponent } } catch { }
            $noRemove = 0
            try { if ($null -ne $p.NoRemove) { $noRemove = [int]$p.NoRemove } } catch { }
            $winInst = 0
            try { if ($null -ne $p.WindowsInstaller) { $winInst = [int]$p.WindowsInstaller } } catch { }
            $result += [pscustomobject]@{
                Key                 = $key.PSPath
                RegistryPath        = $key.Name
                DisplayName         = [string]$p.DisplayName
                Publisher           = [string]$p.Publisher
                DisplayVersion      = [string]$p.DisplayVersion
                InstallLocation     = [string]$p.InstallLocation
                UninstallString     = [string]$p.UninstallString
                QuietUninstallString = [string]$p.QuietUninstallString
                EstimatedSize       = $est
                ReleaseType         = [string]$p.ReleaseType
                SystemComponent     = $sysComp
                ParentKeyName       = [string]$p.ParentKeyName
                NoRemove            = $noRemove
                WindowsInstaller    = $winInst
            }
        }
    }
    return $result
}

function Get-ProgramId([string]$RegistryPath) {
    $sha = [System.Security.Cryptography.SHA1]::Create()
    try {
        $bytes = $sha.ComputeHash([Text.Encoding]::UTF8.GetBytes([string]$RegistryPath))
        return ([System.BitConverter]::ToString($bytes) -replace '-', '').ToLowerInvariant().Substring(0, 16)
    } catch { return '' } finally { try { $sha.Dispose() } catch { } }
}

function Get-InstalledPrograms {
    $rows = @()
    foreach ($e in Get-UninstallKeys) {
        if (-not $e.DisplayName) { continue }
        if ([int]$e.SystemComponent -eq 1) { continue }
        if ($e.ParentKeyName) { continue }
        if ([int]$e.NoRemove -eq 1) { continue }
        if ($e.ReleaseType -and ([string]$e.ReleaseType -match '(?i)update|hotfix|security')) { continue }
        if ($e.DisplayName -match '(?i)^(KB\d+|Security Update|Update for|Hotfix)') { continue }
        if (-not $e.UninstallString -and -not $e.QuietUninstallString) { continue }
        if ($e.DisplayName -match '(?i)^SweepTweak$') { continue }
        $id = Get-ProgramId $e.RegistryPath
        if (-not $id) { continue }
        $rows += [pscustomobject]@{
            id = $id
            name = [string]$e.DisplayName
            publisher = [string]$e.Publisher
            version = [string]$e.DisplayVersion
            sizeBytes = [long]$e.EstimatedSize * 1024
            keyPath = [string]$e.Key
            registryPath = [string]$e.RegistryPath
            uninstallString = [string]$e.UninstallString
            quietUninstallString = [string]$e.QuietUninstallString
            windowsInstaller = [int]$e.WindowsInstaller
        }
    }
    return @($rows | Sort-Object -Property name)
}

function ConvertFrom-UninstallCommand([string]$Command) {
    $raw = ([string]$Command).Trim()
    if (-not $raw) { return $null }
    try { $raw = [Environment]::ExpandEnvironmentVariables($raw) } catch { }
    $file = ''
    $arguments = ''
    if ($raw -match '^"([^"]+)"\s*(.*)$') {
        $file = $Matches[1]
        $arguments = $Matches[2]
    } elseif ($raw -match '^(.*?\.(?:exe|cmd|bat|com))(?:\s+(.*))?$') {
        $file = $Matches[1]
        $arguments = $Matches[2]
    } else {
        $parts = $raw -split '\s+', 2
        $file = $parts[0]
        if ($parts.Count -gt 1) { $arguments = $parts[1] }
    }
    $file = $file.Trim('"')
    if (-not $file) { return $null }
    if ($file -notmatch '^[A-Za-z]:\\|^\\\\|^\.{1,2}\\') {
        $found = $false
        foreach ($candidate in @((Join-Path $env:SystemRoot ('System32\' + $file)), (Join-Path $env:SystemRoot $file))) {
            if (Test-PathExists $candidate) { $file = $candidate; $found = $true; break }
        }
        if (-not $found) {
            try {
                $cmd = Get-Command $file -ErrorAction SilentlyContinue | Select-Object -First 1
                if ($cmd -and $cmd.Source) { $file = $cmd.Source }
            } catch { }
        }
    }
    return [pscustomobject]@{ File = $file; Args = $arguments }
}

function Invoke-ProgramUninstall {
    param($Program)
    $id = [string]$Program.id
    $name = [string]$Program.name
    $status = 'error'
    $exitCode = -1
    $stillInstalled = $false
    try {
        $command = if ($Program.quietUninstallString) { [string]$Program.quietUninstallString } else { [string]$Program.uninstallString }
        if (-not $command) { return [pscustomobject]@{ id = $id; name = $name; status = 'error'; exitCode = -1; stillInstalled = $true } }
        $parsed = ConvertFrom-UninstallCommand $command
        if (-not $parsed -or -not $parsed.File) { return [pscustomobject]@{ id = $id; name = $name; status = 'error'; exitCode = -1; stillInstalled = $true } }
        $file = $parsed.File
        $arguments = $parsed.Args
        if ($file -match '(?i)\\msiexec\.exe$' -and $arguments -match '(\{[0-9A-Fa-f-]{36}\})') {
            $productCode = $Matches[1]
            if (-not $Program.quietUninstallString) { $arguments = '/x ' + $productCode + ' /qn /norestart' }
            elseif ($arguments -match '(?i)(^|\s)/I(?=\s|$)') {
                $arguments = ($arguments -replace '(?i)(^|\s)/I(?=\s|$)', '$1/x')
                if ($arguments -notmatch '(?i)/q') { $arguments += ' /qn /norestart' }
            }
            elseif ($arguments -notmatch '/q') { $arguments = $arguments + ' /qn /norestart' }
        }
        $params = @{ FilePath = $file; PassThru = $true; ErrorAction = 'Stop' }
        if ($arguments) { $params.ArgumentList = $arguments }
        $proc = Start-Process @params
        $exited = $proc.WaitForExit(120000)
        if (-not $exited) {
            try { & taskkill.exe /PID $proc.Id /T /F 2>$null | Out-Null } catch { }
            try { Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue } catch { }
            $status = 'timeout'
        } else {
            $exitCode = [int]$proc.ExitCode
            if ($exitCode -in @(0, 3010, 1641)) { $status = 'ok' }
            elseif ($exitCode -in @(1602, 1223)) { $status = 'cancelled' }
            else { $status = 'error' }
        }
        try { $stillInstalled = Test-Path -LiteralPath ([string]$Program.keyPath) } catch { $stillInstalled = $false }
        if ($status -eq 'ok' -and $stillInstalled) {
            for ($i = 0; $i -lt 10; $i++) {
                Start-Sleep -Milliseconds 500
                try { if (-not (Test-Path -LiteralPath ([string]$Program.keyPath))) { $stillInstalled = $false; break } } catch { $stillInstalled = $false; break }
            }
            if ($stillInstalled) { $status = 'partial' }
        }
    } catch {
        $status = 'error'
        $exitCode = -1
        Write-Log ("Не удалось удалить программу {0}: {1}" -f $name, $_.Exception.Message) -Level Warn
    }
    return [pscustomobject]@{ id = $id; name = $name; status = $status; exitCode = $exitCode; stillInstalled = $stillInstalled }
}

function Get-OrphanedUninstallers {
    $rows = @()
    foreach ($e in Get-UninstallKeys) {
        $bad = $false
        if ($e.InstallLocation) {
            $loc = $e.InstallLocation.Trim('"').Trim()
            if ($loc -and -not (Test-PathExists $loc)) { $bad = $true }
        }
        if (-not $bad -and $e.UninstallString) {
            $exe = $e.UninstallString
            if ($exe -match '^"([^"]+)"') { $exe = $Matches[1] }
            elseif ($exe -match '^(\S+\.exe)') { $exe = $Matches[1] }
            try { $exe = [Environment]::ExpandEnvironmentVariables($exe) } catch { }
            if ($exe -and $exe -match '\.exe$') {
                if ($exe -match '^[A-Za-z]:\\|^\\\\') {
                    if (-not (Test-PathExists $exe)) { $bad = $true }
                } else {
                    # MsiExec.exe/rundll32.exe и другие команды из PATH — это не «сироты».
                    $found = $false
                    try {
                        $sysExe = Join-Path $env:SystemRoot ('System32\' + $exe)
                        if (Test-PathExists $sysExe) { $found = $true }
                    } catch { }
                    if (-not $found) {
                        try {
                            $cmd = Get-Command $exe -ErrorAction SilentlyContinue | Select-Object -First 1
                            if ($cmd) { $found = $true }
                        } catch { }
                    }
                    if (-not $found) { $bad = $true }
                }
            }
        }
        if ($bad) {
            $rows += [pscustomobject]@{ Name = $e.DisplayName; Key = $e.Key; RegistryPath = $e.RegistryPath; Location = $e.InstallLocation }
        }
    }
    return $rows
}

function Export-RegistryKey {
    param([string]$RegistryPath, [string]$BackupDir)
    if (-not (Test-Path -LiteralPath $BackupDir)) { [void](New-Item -ItemType Directory -Force -Path $BackupDir) }
    $safe = ($RegistryPath -replace '[\\/:*?"<>|]', '_')
    $file = Join-Path $BackupDir ($safe + '.reg')
    try {
        & reg.exe export "$RegistryPath" "$file" /y 2>&1 | Out-Null
        if ($LASTEXITCODE -ne 0) { return $null }
        if (-not (Test-Path -LiteralPath $file)) { return $null }
        if ((Get-Item -LiteralPath $file).Length -le 0) { return $null }
        return $file
    }
    catch { return $null }
}

function Invoke-OrphanCleanup {
    $items = @(Get-OrphanedUninstallers)
    if ($items.Count -eq 0) { return 0 }
    if (-not (Test-Admin)) { throw 'admin required' }
    $backup = Join-Path (Get-DataDir) ('backup\orphans-{0}' -f (Get-Date -Format 'yyyyMMdd-HHmmss'))
    $deleted = 0
    foreach ($it in $items) {
        $backupFile = Export-RegistryKey -RegistryPath $it.RegistryPath -BackupDir $backup
        if (-not $backupFile) {
            Write-Log ("Не удалось создать бэкап реестра, запись оставлена: " + $it.Name) -Level Warn
            continue
        }
        try {
            Remove-Item -LiteralPath $it.Key -Recurse -Force -ErrorAction Stop
            $deleted++
            Write-Log "Удалена запись деинсталляции: $($it.Name)"
        }
        catch { Write-Log "Не удалось удалить $($it.Name): $($_.Exception.Message)" -Level Warn }
    }
    return $deleted
}

# ------------------------------------------------------------------
#  Старые драйверы
# ------------------------------------------------------------------
function Get-OrphanedDrivers {
    if (-not (Test-Admin)) { return @() }
    $drivers = @()
    try { $drivers = @(Get-WindowsDriver -Online -ErrorAction Stop) } catch { return @() }
    $used = @{}
    try {
        # One CIM query is faster than Get-PnpDeviceProperty per device
        # (the old per-device path took ~22s and made the Tools tab look frozen).
        foreach ($row in @(Get-CimInstance Win32_PnPSignedDriver -ErrorAction Stop)) {
            $infName = [string]$row.InfName
            if ($infName -and $infName -match '(?i)^oem\d+\.inf$') { $used[$infName.ToLowerInvariant()] = $true }
        }
    }
    catch {
        try {
            foreach ($dev in @(Get-PnpDevice -ErrorAction SilentlyContinue)) {
                try {
                    $prop = Get-PnpDeviceProperty -InstanceId $dev.InstanceId -KeyName 'DEVPKEY_Device_DriverInfPath' -ErrorAction Stop
                    if ($prop -and $prop.Data) { $used[([string]$prop.Data).ToLowerInvariant()] = $true }
                } catch { }
            }
        } catch { }
    }
    $orphans = @()
    foreach ($d in $drivers) {
        $inf = [string]$d.Driver
        if ($inf -notmatch '^oem\d+\.inf$') { continue }
        if ($used.ContainsKey($inf.ToLowerInvariant())) { continue }
        $orphans += [pscustomobject]@{
            Driver   = $inf
            Provider = [string]$d.ProviderName
            Class    = [string]$d.ClassName
            Version  = [string]$d.Version
        }
    }
    return $orphans
}

function Invoke-DriverCleanup {
    if (-not (Test-Admin)) { throw 'admin required' }
    $items = @(Get-OrphanedDrivers)
    $deleted = 0
    foreach ($d in $items) {
        try {
            Remove-WindowsDriver -Online -Driver $d.Driver -ErrorAction Stop | Out-Null
            $deleted++
            Write-Log "Удалён неиспользуемый драйвер $($d.Driver) ($($d.Provider))"
        }
        catch { Write-Log "Драйвер $($d.Driver) не удалён: $($_.Exception.Message)" -Level Warn }
    }
    return $deleted
}

# ------------------------------------------------------------------
#  Внешние инструменты, лечение системы и сеть
# ------------------------------------------------------------------
function Invoke-ExternalTool {
    param([string]$File, [string[]]$Arguments, [string]$Label)
    Write-Log ("Запуск: {0} {1}" -f $File, ($Arguments -join ' '))
    try {
        $psi = New-Object System.Diagnostics.ProcessStartInfo
        $psi.FileName = $File
        $psi.Arguments = ($Arguments -join ' ')
        $psi.UseShellExecute = $false
        $psi.RedirectStandardOutput = $true
        $psi.RedirectStandardError = $true
        $psi.CreateNoWindow = $true
        $proc = [System.Diagnostics.Process]::Start($psi)
        # Asynchronous reading of both pipes prevents stderr deadlock.
        $outTask = $proc.StandardOutput.ReadToEndAsync()
        $errTask = $proc.StandardError.ReadToEndAsync()
        if (-not $proc.WaitForExit(1800000)) {
            try { $proc.Kill() } catch { }
            Write-Log ("{0}: timeout" -f $Label) -Level Warn
            return -1
        }
        $outText = ''
        $errText = ''
        try { if ($outTask.Wait(5000)) { $outText = [string]$outTask.Result } } catch { }
        try { if ($errTask.Wait(5000)) { $errText = [string]$errTask.Result } } catch { }
        foreach ($l in ($outText -split "`r?`n")) {
            if ($l) { Write-Log ("{0}: {1}" -f $Label, $l) }
        }
        foreach ($l in ($errText -split "`r?`n")) {
            if ($l) { Write-Log ("{0}: {1}" -f $Label, $l) -Level Warn }
        }
        $proc.WaitForExit()
        return $proc.ExitCode
    }
    catch {
        Write-Log ("{0}: {1}" -f $Label, $_.Exception.Message) -Level Error
        return -1
    }
}

function Invoke-SfcDism {
    if (-not (Test-Admin)) { throw 'admin required' }
    $null = Invoke-ExternalTool -File "$env:SystemRoot\System32\sfc.exe" -Arguments @('/scannow') -Label 'sfc'
    $null = Invoke-ExternalTool -File "$env:SystemRoot\System32\Dism.exe" -Arguments @('/Online', '/Cleanup-Image', '/RestoreHealth') -Label 'dism'
    Write-Log 'Проверка sfc и DISM завершена'
}

function Invoke-NetworkReset {
    if (-not (Test-Admin)) { throw 'admin required' }
    $null = Invoke-ExternalTool -File "$env:SystemRoot\System32\ipconfig.exe" -Arguments @('/flushdns') -Label 'dns'
    $null = Invoke-ExternalTool -File "$env:SystemRoot\System32\netsh.exe" -Arguments @('winsock', 'reset') -Label 'winsock'
    $null = Invoke-ExternalTool -File "$env:SystemRoot\System32\netsh.exe" -Arguments @('winhttp', 'reset', 'proxy') -Label 'proxy'
    $null = Invoke-ExternalTool -File "$env:SystemRoot\System32\arp.exe" -Arguments @('-d', '*') -Label 'arp'
    $null = Invoke-ExternalTool -File "$env:SystemRoot\System32\nbtstat.exe" -Arguments @('-R') -Label 'nbtstat'
    Write-Log 'Сброс сетевых кэшей выполнен'
}

# ------------------------------------------------------------------
#  Ярлыки
# ------------------------------------------------------------------
function New-AppShortcuts {
    $created = @()
    try {
        $ws = New-Object -ComObject WScript.Shell
        $desktop = [Environment]::GetFolderPath('Desktop')
        $programs = [Environment]::GetFolderPath('Programs')
        $appDir = Split-Path -Parent $script:Root
        $exe = Join-Path $appDir 'SweepTweak.Desktop.exe'
        $icon = Join-Path (Join-Path $script:Root 'web') 'favicon.ico'
        if (-not (Test-Path -LiteralPath $icon)) { $icon = Join-Path $env:SystemRoot 'System32\cleanmgr.exe' }
        if (-not (Test-Path -LiteralPath $exe)) { Write-Log 'Не найден SweepTweak.Desktop.exe для ярлыка' -Level Warn; return $created }
        $desc = 'SweepTweak — очистка Windows от временных файлов и кэшей'

        # Убираем старые ярлыки прежней версии
        foreach ($dir in @($desktop, $programs)) {
            if (-not $dir) { continue }
            foreach ($old in @('Очистка ПК.lnk', 'Очистка ПК - консоль.lnk', 'LocalCleaner.lnk')) {
                $oldPath = Join-Path $dir $old
                if (Test-Path -LiteralPath $oldPath) {
                    try { Remove-Item -LiteralPath $oldPath -Force -ErrorAction SilentlyContinue } catch { }
                }
            }
        }

        # Create the shortcut in our writable profile first, then copy it to
        # Desktop / Start Menu. If a valid SweepTweak shortcut already exists,
        # leave it in place and report success without another write attempt.
        $shortcutDir = Join-Path $script:DataDir 'shortcuts'
        if (-not (Test-Path -LiteralPath $shortcutDir)) { [void](New-Item -ItemType Directory -Force -Path $shortcutDir -ErrorAction SilentlyContinue) }
        $master = Join-Path $shortcutDir 'SweepTweak.lnk'
        $lnk = $ws.CreateShortcut($master)
        $lnk.TargetPath = $exe
        $lnk.Arguments = ''
        $lnk.WorkingDirectory = $appDir
        $lnk.IconLocation = "$icon,0"
        $lnk.Description = $desc
        $lnk.Save()
        Write-Log ('Ярлык подготовлен: ' + $master)

        foreach ($dir in @($desktop, $programs)) {
            if (-not $dir) { continue }
            $path = Join-Path $dir 'SweepTweak.lnk'
            $ok = $false
            try {
                $existing = $ws.CreateShortcut($path)
                if ($existing.TargetPath -and
                    $existing.TargetPath -like '*SweepTweak.Desktop.exe' -and
                    (Test-Path -LiteralPath $existing.TargetPath)) { $ok = $true }
            } catch { }
            if (-not $ok) {
                try {
                    Copy-Item -LiteralPath $master -Destination $path -Force -ErrorAction Stop
                    try {
                        $check = $ws.CreateShortcut($path)
                        if ($check.TargetPath -eq $exe) { $ok = $true }
                    } catch { }
                    if ($ok) { Write-Log ('Ярлык скопирован: ' + $path) }
                } catch {
                    Write-Log ('Не удалось скопировать ярлык в ' + $path + ': ' + $_.Exception.Message) -Level Warn
                }
            }
            if ($ok -and -not $created.Contains($path)) {
                $created += $path
            }
        }
        if ($created.Count -gt 0) {
            try {
                if (-not ('SweepTweakShellNotify' -as [type])) {
                    Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public static class SweepTweakShellNotify { [DllImport("shell32.dll")] public static extern void SHChangeNotify(int wEventId, uint uFlags, IntPtr dwItem1, IntPtr dwItem2); }'
                }
                [SweepTweakShellNotify]::SHChangeNotify(0x08000000, 0, [IntPtr]::Zero, [IntPtr]::Zero)
            } catch { }
        }
    }
    catch { Write-Log "Ошибка создания ярлыков: $($_.Exception.Message)" -Level Warn }
    return $created
}

# ------------------------------------------------------------------
#  Интернетометр
# ------------------------------------------------------------------
function Get-SpeedLatencyStat {
    param([double[]]$Values)
    if (-not $Values -or $Values.Count -eq 0) {
        return [pscustomobject]@{ count = 0; min = 0; avg = 0; max = 0; median = 0; jitter = 0 }
    }
    $avg = [math]::Round((($Values | Measure-Object -Average).Average), 1)
    $min = [math]::Round((($Values | Measure-Object -Minimum).Minimum), 1)
    $max = [math]::Round((($Values | Measure-Object -Maximum).Maximum), 1)
    $sum = 0
    for ($i = 1; $i -lt $Values.Count; $i++) { $sum += [math]::Abs($Values[$i] - $Values[$i - 1]) }
    $jitter = 0
    if ($Values.Count -gt 1) { $jitter = [math]::Round(($sum / ($Values.Count - 1)), 1) }
    $sorted = @($Values | Sort-Object)
    if ($Values.Count % 2 -eq 1) { $median = $sorted[[int](($Values.Count - 1) / 2)] }
    else { $median = ($sorted[$Values.Count / 2 - 1] + $sorted[$Values.Count / 2]) / 2 }
    $median = [math]::Round([double]$median, 1)
    return [pscustomobject]@{ count = $Values.Count; min = $min; avg = $avg; max = $max; median = $median; jitter = $jitter }
}

function Invoke-SpeedTest {
    param(
        [scriptblock]$Progress = $null,
        [double]$DownloadSeconds = 8,
        [double]$UploadSeconds = 8
    )
    $emit = { param($stage, $data) if ($Progress) { try { & $Progress $stage $data } catch { } } }
    $started = Get-Date
    $oldProgress = $ProgressPreference
    $ProgressPreference = 'SilentlyContinue'
    try {
        try { [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12 } catch { }
        try { Add-Type -AssemblyName System.Net.Http -ErrorAction Stop } catch { }
        try {
            if ([Net.ServicePointManager]::DefaultConnectionLimit -lt 32) { [Net.ServicePointManager]::DefaultConnectionLimit = 32 }
        } catch { }

        # The public Yandex Internetometer probe API. This is the same set of
        # latency/download/upload endpoints used by yandex.ru/internet.
        $ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36'
        $headers = @{ 'User-Agent' = $ua; 'Referer' = 'https://yandex.ru/internet/' }
        & $emit 'ping' $null
        try {
            $probeResp = Invoke-WebRequest -Uri 'https://yandex.ru/internet/api/v0/get-probes' -UseBasicParsing -Headers $headers -TimeoutSec 20 -ErrorAction Stop
            $probes = $probeResp.Content | ConvertFrom-Json
        } catch {
            throw ('Не удалось получить серверы Яндекс.Интернетометра: ' + $_.Exception.Message)
        }

        $latencyProbes = @($probes.latency.probes | Where-Object { $_.url } | Select-Object -First 3)
        if ($latencyProbes.Count -eq 0) { throw 'Яндекс.Интернетометр не вернул серверы задержки.' }

        # Yandex's LatencyTest measures 4 sequential XHRs per latency host and
        # reports the minimum Resource Timing TTFB (responseStart - requestStart).
        # Browser Resource Timing excludes DNS/TCP/TLS. Emulate that with one
        # pooled HttpClient and ResponseHeadersRead (do not recreate a
        # connection for every sample, and do not average in connect time).
        $latencyClient = New-Object System.Net.Http.HttpClient
        $latencyClient.Timeout = [TimeSpan]::FromSeconds(20)
        $latencyClient.DefaultRequestHeaders.UserAgent.ParseAdd($ua)
        $latencyClient.DefaultRequestHeaders.Referrer = [Uri]'https://yandex.ru/internet/'
        $latencyValues = New-Object System.Collections.ArrayList
        try {
            foreach ($lp in $latencyProbes) {
                $lu = [string]$lp.url
                try {
                    $wr = New-Object System.Net.Http.HttpRequestMessage([System.Net.Http.HttpMethod]::Get, $lu)
                    $wresp = $latencyClient.SendAsync($wr, [System.Net.Http.HttpCompletionOption]::ResponseHeadersRead).GetAwaiter().GetResult()
                    try { $null = $wresp.Content.ReadAsByteArrayAsync().GetAwaiter().GetResult() } catch { }
                    $wresp.Dispose(); $wr.Dispose()
                } catch { }
                for ($li = 0; $li -lt 4; $li++) {
                    $lr = New-Object System.Net.Http.HttpRequestMessage([System.Net.Http.HttpMethod]::Get, $lu)
                    $lsw = [Diagnostics.Stopwatch]::StartNew()
                    try {
                        $lresp = $latencyClient.SendAsync($lr, [System.Net.Http.HttpCompletionOption]::ResponseHeadersRead).GetAwaiter().GetResult()
                        $lsw.Stop()
                        if ($lresp.IsSuccessStatusCode) { [void]$latencyValues.Add([double]$lsw.Elapsed.TotalMilliseconds) }
                        try { $null = $lresp.Content.ReadAsByteArrayAsync().GetAwaiter().GetResult() } catch { }
                        $lresp.Dispose(); $lr.Dispose()
                    } catch { try { $lr.Dispose() } catch { }; break }
                }
            }
        } finally { try { $latencyClient.Dispose() } catch { } }
        if ($latencyValues.Count -eq 0) { throw 'Не удалось измерить задержку до Яндекс CDN.' }
        $pings = @($latencyValues | ForEach-Object { [double]$_ })
        $rawPing = Get-SpeedLatencyStat $pings
        $pingStat = [pscustomobject]@{ count = $rawPing.count; min = $rawPing.min; avg = $rawPing.min; max = $rawPing.max; median = $rawPing.min; jitter = $rawPing.jitter }
        $pingLoss = 0.0
        $livePing = @{ avg = $pingStat.avg; jitter = $pingStat.jitter; loss = 0; samples = $pingStat.count }
        & $emit 'ping' @{ stage = 'ping'; ping = $livePing }

        # Download: 3 parallel workers take 4 MB ranges from Yandex's 50 MB
        # probes. Each worker cycles over all probe hosts; the aggregate rate
        # is emitted after every round for the live gauges.
        & $emit 'download' $null
        $downUrls = @($probes.download.probes | Where-Object { $_.url } | ForEach-Object { [string]$_.url })
        if ($downUrls.Count -eq 0) { throw 'Яндекс.Интернетометр не вернул download-пробы.' }
        $downTarget = [math]::Max(1.0, $DownloadSeconds)
        $downMax = 240MB
        $downChunk = 4MB
        $downStreams = [Math]::Min(6, $downUrls.Count)
        $downTotal = [long]0
        $downCount = 0
        $downStart = 0
        $downSamples = New-Object System.Collections.ArrayList
        $rng = New-Object System.Random
        $downClient = New-Object System.Net.Http.HttpClient
        $downClient.Timeout = [TimeSpan]::FromSeconds(120)
        $downClient.DefaultRequestHeaders.UserAgent.ParseAdd($ua)
        $downClient.DefaultRequestHeaders.Referrer = [Uri]'https://yandex.ru/internet/'
        # Warm TLS/HTTP connections; the browser Resource Timing reference also
        # excludes connection setup from its throughput window.
        foreach ($du in @($downUrls | Select-Object -Unique)) {
            try {
                $wreq = New-Object System.Net.Http.HttpRequestMessage([System.Net.Http.HttpMethod]::Get, $du)
                if ($du -notmatch '100kb') { [void]$wreq.Headers.TryAddWithoutValidation('Range', 'bytes=0-0') }
                $wresp = $downClient.SendAsync($wreq, [System.Net.Http.HttpCompletionOption]::ResponseHeadersRead).GetAwaiter().GetResult()
                try { $null = $wresp.Content.ReadAsByteArrayAsync().GetAwaiter().GetResult() } catch { }
                $wresp.Dispose(); $wreq.Dispose()
            } catch { }
        }
        $downSw = [Diagnostics.Stopwatch]::StartNew()
        try {
            while ($downSw.Elapsed.TotalSeconds -lt $downTarget -and ($downTotal + ($downStreams * $downChunk)) -le $downMax -and $downCount -lt 80) {
                $roundSw = [Diagnostics.Stopwatch]::StartNew()
                $tasks = @()
                $reqs = @()
                for ($s = 0; $s -lt $downStreams; $s++) {
                    $u = $downUrls[$s % $downUrls.Count]
                    $req = New-Object System.Net.Http.HttpRequestMessage([System.Net.Http.HttpMethod]::Get, $u)
                    if ($u -notmatch '100kb') { [void]$req.Headers.TryAddWithoutValidation('Range', ('bytes=' + $downStart + '-' + ($downStart + $downChunk - 1))) }
                    $reqs += $req
                    $tasks += $downClient.SendAsync($req)
                }
                try {
                    [Threading.Tasks.Task]::WaitAll([Threading.Tasks.Task[]]$tasks)
                } catch {
                    throw ('Не удалось измерить загрузку: ' + $_.Exception.GetBaseException().Message)
                }
                $gotRound = [long]0
                foreach ($task in $tasks) {
                    if ($task.IsFaulted) { throw ('Не удалось измерить загрузку: ' + $task.Exception.GetBaseException().Message) }
                    $resp = $task.Result
                    try {
                        if (-not $resp.IsSuccessStatusCode) { throw ('Не удалось измерить загрузку: HTTP ' + [int]$resp.StatusCode) }
                        $bytes = $resp.Content.ReadAsByteArrayAsync().Result
                        $gotRound += [long]$bytes.Length
                    } finally { $resp.Dispose() }
                }
                foreach ($req in $reqs) { try { $req.Dispose() } catch { } }
                if ($gotRound -le 0) { throw 'Яндекс CDN вернул пустой ответ загрузки.' }
                $downTotal += $gotRound
                $downCount++
                $roundSw.Stop()
                if ($roundSw.Elapsed.TotalSeconds -gt 0) { [void]$downSamples.Add((([double]$gotRound * 8 / $roundSw.Elapsed.TotalSeconds) / 1000000)) }
                $downStart += $downChunk
                if (($downStart + $downChunk) -gt (50 * 1024 * 1024)) { $downStart = 0 }
                $downElapsed = $downSw.Elapsed.TotalSeconds
                if ($downElapsed -le 0) { throw 'Не удалось определить время загрузки.' }
                $downLiveMbps = [math]::Round((([double]$downTotal * 8 / $downElapsed) / 1000000), 2)
                & $emit 'download' @{ stage = 'download'; ping = $livePing; download = @{ mbps = $downLiveMbps; bytes = $downTotal; seconds = [math]::Round($downElapsed, 2) } }
            }
        } finally {
            $downSw.Stop()
            try { $downClient.Dispose() } catch { }
        }
        if ($downTotal -le 0 -or $downSw.Elapsed.TotalSeconds -le 0) { throw 'Не удалось измерить загрузку через Яндекс CDN.' }
        $downSec = [math]::Round($downSw.Elapsed.TotalSeconds, 2)
        $downUsable = @($downSamples | Select-Object -Skip 1)
        if ($downUsable.Count -eq 0) { $downUsable = @($downSamples) }
        $downTail = @($downUsable | Select-Object -Last 6 | Sort-Object)
        if ($downTail.Count -gt 0) { $downMbps = [math]::Round([double]$downTail[[int][Math]::Floor($downTail.Count / 2)], 2) }
        else { $downMbps = [math]::Round((([double]$downTotal * 8 / $downSw.Elapsed.TotalSeconds) / 1000000), 2) }
        $liveDownload = @{ mbps = $downMbps; bytes = $downTotal; seconds = $downSec; samples = $downCount; streams = $downStreams }
        & $emit 'download' @{ stage = 'download'; ping = $livePing; download = $liveDownload }

        # Upload: Yandex's upload-http endpoints (one per CDN host), POSTed in parallel.
        & $emit 'upload' $null
        $upUrls = @($probes.upload.probes | Where-Object { $_.postUrl -and $_.size -gt 20000 } | ForEach-Object { [string]$_.postUrl })
        if ($upUrls.Count -eq 0) { throw 'Яндекс.Интернетометр не вернул upload-пробы.' }
        $upTarget = [math]::Max(1.0, $UploadSeconds)
        $upMax = 384MB
        $upChunk = 8MB
        $upStreams = 6
        $upTotal = [long]0
        $upCount = 0
        $upSamples = New-Object System.Collections.ArrayList
        $upBuffer = New-Object byte[] ([int]$upChunk)
        $rng.NextBytes($upBuffer)
        $upClient = New-Object System.Net.Http.HttpClient
        $upClient.Timeout = [TimeSpan]::FromSeconds(120)
        $upClient.DefaultRequestHeaders.UserAgent.ParseAdd($ua)
        $upClient.DefaultRequestHeaders.ExpectContinue = $false
        $upSw = [Diagnostics.Stopwatch]::StartNew()
        try {
            while ($upSw.Elapsed.TotalSeconds -lt $upTarget -and ($upTotal + ($upStreams * $upChunk)) -le $upMax -and $upCount -lt 80) {
                $upRoundStart = $upSw.Elapsed.TotalSeconds
                $tasks = @()
                $contents = @()
                for ($s = 0; $s -lt $upStreams; $s++) {
                    $content = New-Object System.Net.Http.ByteArrayContent(, $upBuffer)
                    $content.Headers.ContentType = [System.Net.Http.Headers.MediaTypeHeaderValue]::Parse('application/octet-stream')
                    $contents += $content
                    $tasks += $upClient.PostAsync($upUrls[$s % $upUrls.Count], $content)
                }
                try {
                    [Threading.Tasks.Task]::WaitAll([Threading.Tasks.Task[]]$tasks)
                } catch {
                    throw ('Не удалось измерить отдачу: ' + $_.Exception.GetBaseException().Message)
                }
                foreach ($task in $tasks) {
                    if ($task.IsFaulted) { throw ('Не удалось измерить отдачу: ' + $task.Exception.GetBaseException().Message) }
                    $resp = $task.Result
                    try {
                        if (-not $resp.IsSuccessStatusCode) { throw ('Не удалось измерить отдачу: HTTP ' + [int]$resp.StatusCode) }
                    } finally { $resp.Dispose() }
                }
                foreach ($content in $contents) { try { $content.Dispose() } catch { } }
                $upTotal += [long]($upStreams * $upChunk)
                $upCount++
                $upElapsed = $upSw.Elapsed.TotalSeconds
                if ($upElapsed -le 0) { throw 'Не удалось определить время отдачи.' }
                $upRoundElapsed = $upElapsed - $upRoundStart
                if ($upRoundElapsed -gt 0) { [void]$upSamples.Add((([double]($upStreams * $upChunk) * 8 / $upRoundElapsed) / 1000000)) }
                $upLiveMbps = [math]::Round((([double]$upTotal * 8 / $upElapsed) / 1000000), 2)
                & $emit 'upload' @{ stage = 'upload'; ping = $livePing; download = $liveDownload; upload = @{ mbps = $upLiveMbps; bytes = $upTotal; seconds = [math]::Round($upElapsed, 2) } }
            }
        } finally {
            $upSw.Stop()
            try { $upClient.Dispose() } catch { }
        }
        if ($upTotal -le 0 -or $upSw.Elapsed.TotalSeconds -le 0) { throw 'Не удалось измерить отдачу через Яндекс CDN.' }
        $upSec = [math]::Round($upSw.Elapsed.TotalSeconds, 2)
        $upUsable = @($upSamples | Select-Object -Skip 1)
        if ($upUsable.Count -eq 0) { $upUsable = @($upSamples) }
        $upTail = @($upUsable | Select-Object -Last 4 | Sort-Object)
        if ($upTail.Count -gt 0) { $upMbps = [math]::Round([double]$upTail[[int][Math]::Floor($upTail.Count / 2)], 2) }
        else { $upMbps = [math]::Round((([double]$upTotal * 8 / $upSw.Elapsed.TotalSeconds) / 1000000), 2) }
        $liveUpload = @{ mbps = $upMbps; bytes = $upTotal; seconds = $upSec; samples = $upCount; streams = $upStreams }
        & $emit 'upload' @{ stage = 'upload'; ping = $livePing; download = $liveDownload; upload = $liveUpload }

        & $emit 'info' $null
        $conn = [ordered]@{ ip = ''; provider = ''; city = ''; region = ''; country = ''; colo = ''; protocol = ''; server = 'Yandex CDN' }
        try {
            $picked = [Uri]$bestUrl
            $conn.colo = $picked.Host
            $conn.protocol = 'HTTPS'
        } catch { }
        try {
            $ipinfo = Invoke-WebRequest -Uri 'https://ipinfo.io/json' -UseBasicParsing -TimeoutSec 8 -Headers @{ 'User-Agent' = $ua } -ErrorAction Stop
            $ij = $ipinfo.Content | ConvertFrom-Json
            if ($ij.ip) { $conn.ip = [string]$ij.ip }
            if ($ij.org) { $conn.provider = [string]$ij.org }
            if ($ij.city) { $conn.city = [string]$ij.city }
            if ($ij.region) { $conn.region = [string]$ij.region }
            if ($ij.country) { $conn.country = [string]$ij.country }
        } catch { }
        $duration = [math]::Round(((Get-Date) - $started).TotalMilliseconds)
        return [pscustomobject]@{
            ok         = $true
            at         = (Get-Date).ToString('o')
            durationMs = $duration
            ping       = [pscustomobject]@{
                source = 'yandex'
                avg = $pingStat.avg; min = $pingStat.min; max = $pingStat.max
                jitter = $pingStat.jitter; loss = $pingLoss; samples = $pingStat.count
            }
            http       = [pscustomobject]@{
                avg = $pingStat.avg; median = $pingStat.median; min = $pingStat.min; max = $pingStat.max
                jitter = $pingStat.jitter; loss = $pingLoss; samples = $pingStat.count
            }
            download   = [pscustomobject]@{ mbps = $downMbps; bytes = $downTotal; seconds = $downSec; samples = $downCount; streams = $downStreams }
            upload     = [pscustomobject]@{ mbps = $upMbps; bytes = $upTotal; seconds = $upSec; samples = $upCount; streams = $upStreams }
            connection = [pscustomobject]$conn
        }
    } finally {
        $ProgressPreference = $oldProgress
    }
}

# ------------------------------------------------------------------
#  Built-in local scanner (no API key, no file upload)
# ------------------------------------------------------------------
function Get-AntivirusEngineStatus {
    $defenderAvailable = $false
    $defenderSignature = ''
    $defenderUpdated = ''
    $defenderNote = 'Служба Защитника Windows отключена или недоступна.'
    try {
        $status = Get-MpComputerStatus -ErrorAction Stop
        if ($status.AntivirusEnabled) {
            $defenderAvailable = $true
            $defenderSignature = [string]$status.AntivirusSignatureVersion
            try { if ($status.AntivirusSignatureLastUpdated) { $defenderUpdated = ([datetime]$status.AntivirusSignatureLastUpdated).ToString('o') } } catch { }
            $defenderNote = 'Доступен как дополнительный движок.'
        } else {
            $defenderNote = 'Защитник Windows выключен.'
        }
    } catch {
        try {
            $svc = Get-Service WinDefend -ErrorAction Stop
            if ($svc.Status -ne 'Running') { $defenderNote = 'Служба Защитника Windows не запущена.' }
        } catch { }
    }
    return [pscustomobject]@{
        ok = $true
        defenderAvailable = $defenderAvailable
        defenderSignature = $defenderSignature
        defenderUpdated = $defenderUpdated
        defenderNote = $defenderNote
        layers = @('heuristics', 'hashlookup', 'openphish', 'urlscan')
    }
}

function Get-FileSha256 {
    param([string]$Path)
    $sha = [Security.Cryptography.SHA256]::Create()
    $stream = [IO.File]::Open($Path, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::ReadWrite)
    try { return ([BitConverter]::ToString($sha.ComputeHash($stream))).Replace('-', '').ToLowerInvariant() }
    finally { $stream.Dispose(); $sha.Dispose() }
}

function Get-FileBytesPrefix {
    param([string]$Path, [int]$MaxBytes = 1048576)
    $fs = [IO.File]::Open($Path, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::ReadWrite)
    try {
        $take = [int][Math]::Min([long]$fs.Length, [long]$MaxBytes)
        $buf = New-Object byte[] $take
        $offset = 0
        while ($offset -lt $take) {
            $read = $fs.Read($buf, $offset, $take - $offset)
            if ($read -le 0) { break }
            $offset += $read
        }
        if ($offset -lt $take) {
            $trim = New-Object byte[] $offset
            [Array]::Copy($buf, $trim, $offset)
            return ,$trim
        }
        return ,$buf
    } finally { $fs.Dispose() }
}

function Get-ContentFindings {
    param([byte[]]$Bytes, [string]$Name = 'file', [string]$Extension = '')
    $findings = New-Object System.Collections.ArrayList
    if ($null -eq $Bytes -or $Bytes.Length -eq 0) { return @() }
    $lowerName = ([string]$Name).ToLowerInvariant()
    $ext = [string]$Extension
    if (-not $ext) { $ext = [IO.Path]::GetExtension($lowerName) }
    if ($ext) { $ext = $ext.ToLowerInvariant() }
    $ascii = [Text.Encoding]::ASCII.GetString($Bytes)
    $unicode = [Text.Encoding]::Unicode.GetString($Bytes)
    $all = $ascii + "`n" + $unicode

    if ($lowerName -match '\.(pdf|docx?|xlsx?|pptx?|jpe?g|png|gif|bmp|txt|rtf|mp3|mp4|avi|mkv|zip|rar|7z)\.(exe|scr|pif|bat|cmd|com|js|jse|vbs|vbe|ps1|hta|lnk)$') {
        [void]$findings.Add([pscustomobject]@{ severity = 'suspicious'; name = 'Двойное расширение файла'; detail = $Name })
    }
    if ($Name -match '[\u202A-\u202E\u2066-\u2069]') {
        [void]$findings.Add([pscustomobject]@{ severity = 'suspicious'; name = 'Невидимые символы направления текста в имени'; detail = 'Имя файла может скрывать настоящее расширение.' })
    }

    $eicar = 'X5O!P%@AP[4\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*'
    if ($ascii.IndexOf($eicar, [StringComparison]::Ordinal) -ge 0) {
        [void]$findings.Add([pscustomobject]@{ severity = 'malicious'; name = 'EICAR тестовый вирус'; detail = 'Найдена стандартная безопасная сигнатура для проверки антивируса.' })
    }

    $isPe = ($Bytes.Length -ge 2 -and $Bytes[0] -eq 0x4D -and $Bytes[1] -eq 0x5A)
    if ($isPe) {
        $execExt = @('.exe', '.dll', '.scr', '.sys', '.ocx', '.cpl', '.com', '.efi', '.mui', '.ax')
        if ($ext -and ($execExt -notcontains $ext) -and ($ext -match '^\.(pdf|docx?|xlsx?|pptx?|jpe?g|png|gif|bmp|txt|rtf|zip|rar|7z|mp3|mp4|avi|mkv|html?|js|vbs|ps1|bat|cmd)$')) {
            [void]$findings.Add([pscustomobject]@{ severity = 'suspicious'; name = 'PE-файл с расширением ' + $ext; detail = 'Содержимое является исполняемым, хотя расширение говорит о документе или медиа.' })
        }
        if ($ascii -match 'UPX0|UPX1|UPX!') {
            [void]$findings.Add([pscustomobject]@{ severity = 'suspicious'; name = 'Признак упаковщика UPX'; detail = 'Секция или маркер UPX может скрывать настоящий код.' })
        }
        $apiHits = 0
        foreach ($api in @('VirtualAllocEx', 'WriteProcessMemory', 'CreateRemoteThread', 'SetWindowsHookEx', 'URLDownloadToFile', 'WinExec')) {
            if ($ascii.IndexOf($api, [StringComparison]::OrdinalIgnoreCase) -ge 0) { $apiHits++ }
        }
        if ($apiHits -ge 3) {
            [void]$findings.Add([pscustomobject]@{ severity = 'suspicious'; name = 'Набор опасных Windows API'; detail = 'Найдено ' + $apiHits + ' признаков: VirtualAllocEx, WriteProcessMemory, CreateRemoteThread и другими.' })
        }
    }

    if (@('.ps1', '.psm1', '.bat', '.cmd', '.vbs', '.vbe', '.js', '.jse', '.wsf', '.wsh', '.hta') -contains $ext) {
        $downloads = $all -match '(?i)(DownloadString|DownloadFile|Net\.WebClient|Invoke-WebRequest|Invoke-RestMethod|bitsadmin\s+/transfer|certutil(\.exe)?\s+-urlcache|Start-BitsTransfer)'
        $executes = $all -match '(?i)(IEX\b|Invoke-Expression\b|FromBase64String|WScript\.Shell|ActiveXObject|ShellExecute)'
        if ($downloads) {
            [void]$findings.Add([pscustomobject]@{ severity = 'suspicious'; name = 'Скрипт загружает данные из сети'; detail = 'Найдены вызовы загрузки файлов или команд.' })
        }
        if ($downloads -and $executes) {
            [void]$findings.Add([pscustomobject]@{ severity = 'suspicious'; name = 'Загрузка и выполнение кода в одном скрипте'; detail = 'Комбинация загрузки и запуска часто используется для доставки вредоносных программ.' })
        }
        if ($all -match '(?i)(-WindowStyle\s+Hidden|\s-w\s+h(?:idden)?\b|-enc(?:odedcommand)?\s+[A-Za-z0-9+/=]{16,})') {
            [void]$findings.Add([pscustomobject]@{ severity = 'suspicious'; name = 'Скрытый или закодированный запуск'; detail = 'Найдены параметры скрытого окна или закодированной команды.' })
        }
        if ($all -match '(?i)(WScript\.Shell|ActiveXObject)') {
            [void]$findings.Add([pscustomobject]@{ severity = 'suspicious'; name = 'Использование WScript.Shell / ActiveXObject'; detail = 'Скрипт может запускать другие программы.' })
        }
        if ($all -match '(?i)[A-Za-z0-9+/]{400,}={0,2}') {
            [void]$findings.Add([pscustomobject]@{ severity = 'suspicious'; name = 'Очень длинный base64-блок'; detail = 'Возможно, внутри скрипта скрыт закодированный код.' })
        }
    }

    if (@('.docm', '.xlsm', '.pptm', '.dotm', '.xlsb', '.doc', '.xls', '.ppt') -contains $ext) {
        if ($all -match '(?i)AutoOpen|Auto_Open|Workbook_Open|Document_Open') {
            [void]$findings.Add([pscustomobject]@{ severity = 'suspicious'; name = 'Автозапуск макроса в документе'; detail = 'Найдены признаки макроса, который запускается при открытии.' })
        }
        if ($all -match '(?i)(WScript\.Shell|CreateObject\s*\(|Shell\s*\()') {
            [void]$findings.Add([pscustomobject]@{ severity = 'suspicious'; name = 'Макрос запускает внешние команды'; detail = 'Найдены CreateObject/Shell в документе.' })
        }
    }
    return @($findings)
}

function Get-ZipScanDetails {
    param([string]$Path)
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $findings = New-Object System.Collections.ArrayList
    $entries = 0
    $checked = 0
    $skipped = 0
    $truncated = $false
    $opened = $false
    try {
        $zip = [IO.Compression.ZipFile]::OpenRead($Path)
        $opened = $true
        try {
            $budget = 32MB
            foreach ($entry in $zip.Entries) {
                $full = [string]$entry.FullName
                if (-not $full -or $full.EndsWith('/')) { continue }
                if ($entries -ge 200) { $truncated = $true; break }
                $entries++
                if ($full -match '(^|[\\/])\.\.([\\/]|$)') {
                    [void]$findings.Add([pscustomobject]@{ severity = 'suspicious'; name = 'Путь архива с выходом из папки'; detail = $full })
                }
                if ($full -match '(?i)\.(pdf|docx?|xlsx?|pptx?|jpe?g|png|gif|bmp|txt|rtf|mp3|mp4|avi|mkv|zip|rar|7z)\.(exe|scr|pif|bat|cmd|com|js|jse|vbs|vbe|ps1|hta|lnk)$') {
                    [void]$findings.Add([pscustomobject]@{ severity = 'suspicious'; name = 'Двойное расширение внутри архива'; detail = $full })
                }
                if ($full -match '(?i)(^|[\\/])vbaProject\.bin$') {
                    [void]$findings.Add([pscustomobject]@{ severity = 'suspicious'; name = 'Документ содержит макросы vbaProject.bin'; detail = $full })
                }
                if ($entry.Length -gt 0 -and $entry.Length -le 1MB -and $budget -gt 0) {
                    $es = $entry.Open()
                    try {
                        $ms = New-Object IO.MemoryStream
                        $buf = New-Object byte[] 65536
                        $readTotal = 0
                        while ($readTotal -lt 1MB) {
                            $r = $es.Read($buf, 0, [Math]::Min(65536, 1MB - $readTotal))
                            if ($r -le 0) { break }
                            $ms.Write($buf, 0, $r)
                            $readTotal += $r
                        }
                        $entryBytes = $ms.ToArray()
                        $ms.Dispose()
                        $budget -= $entryBytes.Length
                        $checked++
                        $sub = @(Get-ContentFindings -Bytes $entryBytes -Name ([IO.Path]::GetFileName($full)) -Extension ([IO.Path]::GetExtension($full)))
                        foreach ($f in $sub) {
                            [void]$findings.Add([pscustomobject]@{ severity = $f.severity; name = ($f.name + ' [внутри архива: ' + $full + ']'); detail = $f.detail })
                        }
                    } finally { $es.Dispose() }
                } else {
                    $skipped++
                }
            }
        } finally { $zip.Dispose() }
    } catch {
        return [pscustomobject]@{ opened = $false; entries = $entries; checked = $checked; skipped = $skipped; truncated = $truncated; findings = @($findings); error = $_.Exception.Message }
    }
    return [pscustomobject]@{ opened = $opened; entries = $entries; checked = $checked; skipped = $skipped; truncated = $truncated; findings = @($findings); error = '' }
}

function Get-HashLookupInfo {
    param([string]$Sha256)
    try {
        $uri = 'https://hashlookup.circl.lu/lookup/sha256/' + $Sha256.ToLowerInvariant()
        $resp = Invoke-WebRequest -Uri $uri -UseBasicParsing -Headers @{ 'User-Agent' = 'SweepTweak/1.5.1' } -TimeoutSec 10 -ErrorAction Stop
        if ($resp.StatusCode -ne 200) { return [pscustomobject]@{ status = 'unknown'; detail = 'hashlookup: HTTP ' + $resp.StatusCode; fileName = '' } }
        $info = $resp.Content | ConvertFrom-Json
        $mal = [string]$info.KnownMalicious
        if ($mal -and $mal -notmatch '^(?i:false|none|no)$') {
            return [pscustomobject]@{ status = 'malicious'; detail = ('KnownMalicious: ' + $mal); fileName = [string]$info.FileName }
        }
        $known = [string]$info.FileName
        if ($known) { return [pscustomobject]@{ status = 'found'; detail = ('Есть в открытой базе: ' + $known); fileName = $known } }
        return [pscustomobject]@{ status = 'found'; detail = 'Хэш есть в открытой базе hashlookup'; fileName = '' }
    } catch {
        $code = 0
        try { $code = [int]$_.Exception.Response.StatusCode.value__ } catch { }
        if ($code -eq 404) { return [pscustomobject]@{ status = 'notfound'; detail = 'В открытой базе hashlookup не найден'; fileName = '' } }
        return [pscustomobject]@{ status = 'unknown'; detail = ('hashlookup недоступен: ' + $_.Exception.Message); fileName = '' }
    }
}

function Join-LocalScanResult {
    param([string]$Kind, [string]$Target, [string]$DisplayName, [string]$Sha256, [long]$Size, $Detections, $Checks, [int]$FilesScanned, [int]$SkippedFiles, [int]$TotalFiles, [double]$DurationSec)
    $mal = @($Detections | Where-Object { $_.category -eq 'malicious' }).Count
    $sus = @($Detections | Where-Object { $_.category -eq 'suspicious' }).Count
    $verdict = 'clean'
    if ($mal -gt 0) { $verdict = 'malicious' }
    elseif ($sus -gt 0) { $verdict = 'suspicious' }
    return [pscustomobject]@{
        ok = $true
        kind = $Kind
        target = $Target
        displayName = $DisplayName
        sha256 = $Sha256
        size = $Size
        verdict = $verdict
        detections = @($Detections)
        checks = @($Checks)
        filesScanned = $FilesScanned
        skippedFiles = $SkippedFiles
        totalFiles = $TotalFiles
        durationSec = [math]::Round($DurationSec, 1)
        scannedAt = (Get-Date).ToString('o')
    }
}

function Get-SweepTweakSelfRoots {
    $roots = New-Object System.Collections.Generic.List[string]
    try {
        if ($PSScriptRoot) {
            $here = [IO.Path]::GetFullPath($PSScriptRoot).TrimEnd([char[]]@('\', '/'))
            $parent = Split-Path -Parent $here
            if ($parent) {
                if ((Split-Path -Leaf $parent) -ieq 'runtime') {
                    $appRoot = Split-Path -Parent $parent
                    if ($appRoot) { $roots.Add($appRoot.TrimEnd([char[]]@('\', '/')) + [IO.Path]::DirectorySeparatorChar) }
                }
                $roots.Add($parent.TrimEnd([char[]]@('\', '/')) + [IO.Path]::DirectorySeparatorChar)
            }
        }
    } catch { }
    foreach ($base in @($env:ProgramFiles, ${env:ProgramFiles(x86)})) {
        if (-not $base) { continue }
        try {
            $candidate = Join-Path $base 'SweepTweak'
            if (Test-Path -LiteralPath $candidate -PathType Container) {
                $roots.Add(([IO.Path]::GetFullPath($candidate).TrimEnd([char[]]@('\', '/')) + [IO.Path]::DirectorySeparatorChar))
            }
        } catch { }
    }
    return @($roots | Select-Object -Unique)
}

function Test-SweepTweakSelfPath {
    param([string]$Path)
    if (-not $Path) { return $false }
    try {
        $full = [IO.Path]::GetFullPath($Path)
        foreach ($root in @(Get-SweepTweakSelfRoots)) {
            if ($full.StartsWith($root, [StringComparison]::OrdinalIgnoreCase)) { return $true }
        }
    } catch { }
    return $false
}

function Invoke-LocalFileScan {
    param([string]$Path, [scriptblock]$Progress = $null, [string]$Kind = 'file', [string]$DisplayName = '', [switch]$SkipHashLookup)
    $emit = { param($stage) if ($Progress) { try { & $Progress $stage } catch { } } }
    $sw = [Diagnostics.Stopwatch]::StartNew()
    if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) { throw ('Файл не найден: ' + $Path) }
    $file = Get-Item -LiteralPath $Path
    if ($file.Length -le 0) { throw 'Файл пустой — проверять нечего.' }
    if (-not $DisplayName) { $DisplayName = $file.Name }
    if (Test-SweepTweakSelfPath -Path $file.FullName) {
        $sha = Get-FileSha256 $file.FullName
        $sw.Stop()
        $selfChecks = @([pscustomobject]@{ name = 'Собственный файл SweepTweak'; status = 'ok'; detail = 'Файл входит в состав SweepTweak — эвристики к нему не применяются.' })
        return Join-LocalScanResult -Kind $Kind -Target $file.FullName -DisplayName $DisplayName -Sha256 $sha -Size $file.Length -Detections @() -Checks $selfChecks -FilesScanned 1 -SkippedFiles 0 -TotalFiles 1 -DurationSec $sw.Elapsed.TotalSeconds
    }
    & $emit 'av-hash'
    $sha = Get-FileSha256 $file.FullName
    & $emit 'av-heuristics'
    $bytes = Get-FileBytesPrefix -Path $file.FullName -MaxBytes 1MB
    $findings = @(Get-ContentFindings -Bytes $bytes -Name $file.Name -Extension ([IO.Path]::GetExtension($file.FullName)))
    $detections = New-Object System.Collections.ArrayList
    $checks = New-Object System.Collections.ArrayList
    foreach ($finding in $findings) {
        [void]$detections.Add([pscustomobject]@{ engine = 'SweepTweak Heuristics'; category = $finding.severity; result = $finding.name })
    }
    $archive = $null
    $ext = ([IO.Path]::GetExtension($file.FullName)).ToLowerInvariant()
    if ($ext -eq '.zip' -and $file.Length -le 300MB) {
        $archive = Get-ZipScanDetails -Path $file.FullName
        if ($archive.opened) {
            foreach ($finding in $archive.findings) {
                [void]$detections.Add([pscustomobject]@{ engine = 'SweepTweak ZIP'; category = $finding.severity; result = $finding.name })
            }
        }
    }
    $susp = @($detections | Where-Object { $_.category -eq 'suspicious' }).Count
    $mal = @($detections | Where-Object { $_.category -eq 'malicious' }).Count
    $hstatus = 'ok'; $hdetail = 'Подозрительных признаков не найдено.'
    if ($mal -gt 0) { $hstatus = 'bad'; $hdetail = 'Найдено угроз: ' + $mal }
    elseif ($susp -gt 0) { $hstatus = 'warn'; $hdetail = 'Подозрительных признаков: ' + $susp }
    [void]$checks.Add([pscustomobject]@{ name = 'Эвристика SweepTweak'; status = $hstatus; detail = $hdetail })
    if ($archive) {
        if ($archive.opened) {
            $ast = 'ok'; $adet = ('ZIP: файлов ' + $archive.entries + ', проверено ' + $archive.checked)
            if ($archive.findings.Count -gt 0) { $ast = 'warn' } elseif ($archive.skipped -gt 0 -or $archive.truncated) { $ast = 'unknown' }
            if ($archive.skipped -gt 0) { $adet += ', пропущено крупных ' + $archive.skipped }
            if ($archive.truncated) { $adet += ', лимит 200 записей' }
            [void]$checks.Add([pscustomobject]@{ name = 'Архив ZIP'; status = $ast; detail = $adet })
        } else {
            [void]$checks.Add([pscustomobject]@{ name = 'Архив ZIP'; status = 'unknown'; detail = ('Не удалось открыть: ' + $archive.error) })
        }
    } elseif (@('.rar', '.7z', '.tar', '.gz', '.bz2', '.xz') -contains $ext) {
        [void]$checks.Add([pscustomobject]@{ name = 'Архив'; status = 'unknown'; detail = 'Содержимое RAR/7z/TAR не разбирается без внешнего движка; проверен сам архив по хэшу.' })
    }
    if (-not $SkipHashLookup) {
        & $emit 'av-reputation'
        $rep = Get-HashLookupInfo -Sha256 $sha
        if ($rep.status -eq 'malicious') {
            [void]$detections.Add([pscustomobject]@{ engine = 'CIRCL hashlookup'; category = 'malicious'; result = ('Хэш известен как вредоносный (' + $rep.detail + ')') })
        }
        $rstatus = 'unknown'
        if ($rep.status -eq 'malicious') { $rstatus = 'bad' }
        elseif ($rep.status -eq 'found') { $rstatus = 'ok' }
        [void]$checks.Add([pscustomobject]@{ name = 'Хэш-репутация CIRCL'; status = $rstatus; detail = $rep.detail })
    }
    $sw.Stop()
    return Join-LocalScanResult -Kind $Kind -Target $file.FullName -DisplayName $DisplayName -Sha256 $sha -Size $file.Length -Detections @($detections) -Checks @($checks) -FilesScanned 1 -SkippedFiles 0 -TotalFiles 1 -DurationSec $sw.Elapsed.TotalSeconds
}

function Invoke-LocalFolderScan {
    param([string]$Path, [scriptblock]$Progress = $null)
    $emit = { param($stage, $info) if ($Progress) { try { & $Progress $stage $info } catch { } } }
    $sw = [Diagnostics.Stopwatch]::StartNew()
    if (-not (Test-Path -LiteralPath $Path -PathType Container)) { throw ('Папка не найдена: ' + $Path) }
    $root = (Resolve-Path -LiteralPath $Path).Path
    $all = @(Get-ChildItem -LiteralPath $root -Recurse -File -Force -ErrorAction SilentlyContinue)
    if ($all.Count -eq 0) { throw 'В папке нет файлов для проверки.' }
    $limit = 1200
    $selected = @($all | Select-Object -First $limit)
    $filesScanned = 0
    $ownFiles = 0
    $errors = 0
    $detections = New-Object System.Collections.ArrayList
    $hashCandidates = New-Object System.Collections.ArrayList
    $checkPaths = @{ '.exe' = $true; '.dll' = $true; '.scr' = $true; '.sys' = $true; '.ocx' = $true; '.cpl' = $true; '.com' = $true; '.msi' = $true; '.ps1' = $true; '.bat' = $true; '.cmd' = $true; '.vbs' = $true; '.js' = $true; '.hta' = $true; '.jar' = $true; '.zip' = $true }
    $i = 0
    foreach ($file in $selected) {
        $i++
        if (Test-SweepTweakSelfPath -Path $file.FullName) {
            $ownFiles++
            $filesScanned++
            if (($i % 50) -eq 0) { & $emit 'av-folder' @{ index = $i; total = $selected.Count } }
            continue
        }
        try {
            $ext = ([IO.Path]::GetExtension($file.FullName)).ToLowerInvariant()
            $bytes = Get-FileBytesPrefix -Path $file.FullName -MaxBytes 262144
            $findings = @(Get-ContentFindings -Bytes $bytes -Name $file.Name -Extension $ext)
            $archive = $null
            if ($ext -eq '.zip' -and $file.Length -le 200MB) {
                $archive = Get-ZipScanDetails -Path $file.FullName
                if ($archive.opened) {
                    foreach ($finding in $archive.findings) { $findings += [pscustomobject]@{ severity = $finding.severity; name = ($finding.name + ' [в ' + $file.Name + ']'); detail = $finding.detail } }
                }
            }
            foreach ($finding in $findings) {
                [void]$detections.Add([pscustomobject]@{ engine = 'SweepTweak Heuristics'; category = $finding.severity; result = ($finding.name + ' — ' + $file.Name) })
            }
            if ($findings.Count -gt 0 -or $checkPaths.ContainsKey($ext)) {
                [void]$hashCandidates.Add([pscustomobject]@{ file = $file; findings = $findings.Count; sha = '' })
            }
        } catch { $errors++ }
        $filesScanned++
        if (($i % 50) -eq 0) { & $emit 'av-folder' @{ index = $i; total = $selected.Count } }
    }
    $lookupCount = 0
    $lookupMal = 0
    $lookupCandidates = @($hashCandidates | Where-Object { $_.file.Length -le 200MB } | Sort-Object { if ($_.findings -gt 0) { 0 } else { 1 } } | Select-Object -First 8)
    if ($lookupCandidates.Count -gt 0) {
        & $emit 'av-reputation' $null
        foreach ($candidate in $lookupCandidates) {
            try {
                $candidate.sha = Get-FileSha256 $candidate.file.FullName
                $rep = Get-HashLookupInfo -Sha256 $candidate.sha
                $lookupCount++
                if ($rep.status -eq 'malicious') {
                    $lookupMal++
                    [void]$detections.Add([pscustomobject]@{ engine = 'CIRCL hashlookup'; category = 'malicious'; result = ('Хэш известен как вредоносный: ' + $candidate.file.Name + ' (' + $rep.detail + ')') })
                }
            } catch { $errors++ }
        }
    }
    $skipped = [Math]::Max(0, $all.Count - $filesScanned)
    $mal = @($detections | Where-Object { $_.category -eq 'malicious' }).Count
    $sus = @($detections | Where-Object { $_.category -eq 'suspicious' }).Count
    $checks = @(
        [pscustomobject]@{ name = 'Файлы'; status = $(if ($mal -gt 0 -or $sus -gt 0) { 'warn' } else { 'ok' }); detail = ('Проверено ' + $filesScanned + ' из ' + $all.Count) },
        [pscustomobject]@{ name = 'Хэш-репутация CIRCL'; status = $(if ($lookupMal -gt 0) { 'bad' } elseif ($lookupCount -gt 0) { 'ok' } else { 'unknown' }); detail = $(if ($lookupCount -gt 0) { 'Проверено файлов: ' + $lookupCount + ', вредоносных: ' + $lookupMal } else { 'Подходящих файлов для хэш-проверки не найдено' }) },
        [pscustomobject]@{ name = 'Ошибки чтения'; status = $(if ($errors -gt 0) { 'unknown' } else { 'ok' }); detail = $(if ($errors -gt 0) { 'Не удалось прочитать файлов: ' + $errors } else { 'Ошибок чтения нет' }) }
    )
    if ($ownFiles -gt 0) {
        $checks += [pscustomobject]@{ name = 'Собственные файлы SweepTweak'; status = 'ok'; detail = ('Доверено файлов SweepTweak: ' + $ownFiles) }
    }
    $sw.Stop()
    return Join-LocalScanResult -Kind 'folder' -Target $root -DisplayName (Split-Path -Leaf $root) -Sha256 '' -Size 0 -Detections @($detections) -Checks $checks -FilesScanned $filesScanned -SkippedFiles $skipped -TotalFiles $all.Count -DurationSec $sw.Elapsed.TotalSeconds
}

function Invoke-LocalUrlScan {
    param([string]$Url, [scriptblock]$Progress = $null)
    try { Add-Type -AssemblyName System.Net.Http -ErrorAction Stop } catch { }
    $emit = { param($stage) if ($Progress) { try { & $Progress $stage } catch { } } }
    $sw = [Diagnostics.Stopwatch]::StartNew()
    $uri = $null
    if (-not [Uri]::TryCreate($Url, [UriKind]::Absolute, [ref]$uri) -or ($uri.Scheme -ne 'http' -and $uri.Scheme -ne 'https')) {
        throw 'Введите полный http(s)-адрес ссылки.'
    }
    $checks = New-Object System.Collections.ArrayList
    $detections = New-Object System.Collections.ArrayList
    $targetUrl = $uri.AbsoluteUri
    $hostName = $uri.Host

    $flags = New-Object System.Collections.ArrayList
    if ($uri.Scheme -ne 'https') { [void]$flags.Add('нет HTTPS') }
    $ip = $null
    if ([Net.IPAddress]::TryParse($hostName, [ref]$ip)) { [void]$flags.Add('IP-адрес вместо домена') }
    if ($hostName.StartsWith('xn--') -or $hostName.Contains('.xn--')) { [void]$flags.Add('punycode-домен') }
    if ($uri.UserInfo) { [void]$flags.Add('логин или пароль в адресе') }
    if ($uri.Port -ne 80 -and $uri.Port -ne 443) { [void]$flags.Add('нестандартный порт') }
    if ($targetUrl.Length -gt 200) { [void]$flags.Add('очень длинный адрес') }
    $hostLower = $hostName.ToLowerInvariant()
    if ($hostLower -match '(?i)(^|\.)(bit\.ly|tinyurl\.com|t\.co|is\.gd|v\.gd|cutt\.ly|shorturl\.at|s\.id|clck\.ru)$') { [void]$flags.Add('сокращатель ссылок') }
    if ($hostLower -match '\.(top|xyz|click|work|gq|tk|ml|cf|buzz|rest|cam|monster|quest|sbs|cfd|icu|lol|shop|live|support|club)$') { [void]$flags.Add('домен повышенного риска') }
    if (($targetUrl -match '(?i)(login|signin|verify|account|secure|update|confirm|password|wallet)') -and ($hostLower -match '\d' -or $hostLower.Split('.').Count -ge 4)) { [void]$flags.Add('фишинговые слова в адресе') }
    $urlStatus = 'ok'; $urlDetail = 'Явных признаков фишинга не найдено.'
    if ($flags.Count -ge 2) {
        $urlStatus = 'warn'; $urlDetail = 'Подозрительные признаки: ' + ($flags -join ', ')
        [void]$detections.Add([pscustomobject]@{ engine = 'Анализ ссылки'; category = 'suspicious'; result = $urlDetail })
    } elseif ($flags.Count -eq 1) {
        $urlStatus = 'ok'; $urlDetail = 'Есть особенность: ' + $flags[0]
    }
    [void]$checks.Add([pscustomobject]@{ name = 'Анализ ссылки'; status = $urlStatus; detail = $urlDetail })

    & $emit 'av-url'
    $phishStatus = 'unknown'; $phishDetail = 'Фишинг-фид недоступен.'
    try {
        $feed = Invoke-WebRequest -Uri 'https://openphish.com/feed.txt' -UseBasicParsing -TimeoutSec 15 -ErrorAction Stop
        $lines = @($feed.Content -split "`r?`n" | ForEach-Object { $_.Trim() } | Where-Object { $_ })
        $matched = $false
        foreach ($line in $lines) {
            if ($line -eq $targetUrl -or $line -eq $Url.Trim()) { $matched = $true; break }
            try {
                $lu = [Uri]$line
                if ($lu.Host -eq $hostName -and $targetUrl.StartsWith($line.TrimEnd('/'), [StringComparison]::OrdinalIgnoreCase)) { $matched = $true; break }
            } catch { }
        }
        if ($matched) {
            $phishStatus = 'bad'; $phishDetail = 'Ссылка найдена в OpenPhish.'
            [void]$detections.Add([pscustomobject]@{ engine = 'OpenPhish'; category = 'malicious'; result = 'Ссылка есть в актуальном фишинг-фиде.' })
        } else {
            $phishStatus = 'ok'; $phishDetail = 'В OpenPhish не найдена (фид ' + $lines.Count + ' ссылок).'
        }
    } catch { $phishDetail = 'OpenPhish недоступен: ' + $_.Exception.Message }
    [void]$checks.Add([pscustomobject]@{ name = 'OpenPhish'; status = $phishStatus; detail = $phishDetail })

    $urlscanStatus = 'unknown'; $urlscanDetail = 'urlscan.io недоступен.'
    try {
        $q = [Uri]::EscapeDataString('domain:' + $hostName)
        $us = Invoke-RestMethod -Uri ('https://urlscan.io/api/v1/search/?q=' + $q + '&size=5') -Headers @{ 'User-Agent' = 'SweepTweak/1.5.1' } -TimeoutSec 10 -ErrorAction Stop
        if (@($us.results).Count -gt 0) {
            $bad = $false
            foreach ($res in @($us.results)) {
                try { if ($res.verdicts.overall.malicious) { $bad = $true; break } } catch { }
            }
            if ($bad) {
                $urlscanStatus = 'bad'; $urlscanDetail = 'В публичных отчётах urlscan.io есть вредоносная оценка.'
                [void]$detections.Add([pscustomobject]@{ engine = 'urlscan.io'; category = 'suspicious'; result = $urlscanDetail })
            } else {
                $urlscanStatus = 'ok'; $urlscanDetail = 'Публичные отчёты urlscan.io без вредоносной оценки.'
            }
        } else { $urlscanStatus = 'unknown'; $urlscanDetail = 'В urlscan.io нет публичных отчётов по домену.' }
    } catch { $urlscanDetail = 'urlscan.io недоступен: ' + $_.Exception.Message }
    [void]$checks.Add([pscustomobject]@{ name = 'urlscan.io'; status = $urlscanStatus; detail = $urlscanDetail })

    & $emit 'av-download'
    $tmp = Join-Path ([IO.Path]::GetTempPath()) ('SweepTweak-url-' + [guid]::NewGuid().ToString('N') + '.bin')
    $downloaded = $false
    $contentSha = ''
    $contentSize = 0
    $downloadStatus = 'unknown'
    $downloadDetail = ''
    $client = $null
    $resp = $null
    $fs = $null
    try {
        $client = New-Object System.Net.Http.HttpClient
        $client.Timeout = [TimeSpan]::FromSeconds(25)
        $client.DefaultRequestHeaders.UserAgent.ParseAdd('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36')
        $resp = $client.GetAsync($uri, [System.Net.Http.HttpCompletionOption]::ResponseHeadersRead).GetAwaiter().GetResult()
        if (-not $resp.IsSuccessStatusCode) {
            $downloadDetail = 'Сервер вернул HTTP ' + [int]$resp.StatusCode + ' — содержимое не скачано.'
        } else {
            $contentType = ''
            try { if ($resp.Content.Headers.ContentType) { $contentType = $resp.Content.Headers.ContentType.MediaType } } catch { }
            $len = $resp.Content.Headers.ContentLength
            if ($len -and $len -gt 20MB) {
                $downloadDetail = 'Ответ больше 20 МБ — содержимое не скачано, проверены только ссылка и фиды.'
            } else {
                $stream = $resp.Content.ReadAsStreamAsync().GetAwaiter().GetResult()
                $fs = [IO.File]::Create($tmp)
                $buf = New-Object byte[] 65536
                $total = [long]0
                $tooBig = $false
                while (($r = $stream.Read($buf, 0, 65536)) -gt 0) {
                    $total += $r
                    if ($total -gt 20MB) { $tooBig = $true; break }
                    $fs.Write($buf, 0, $r)
                }
                if ($tooBig) {
                    $downloadDetail = 'Содержимое больше 20 МБ — скачивание остановлено, проверены только ссылка и фиды.'
                } else {
                    $downloaded = $true
                    $contentSize = $total
                    $downloadStatus = 'ok'
                    $downloadDetail = 'Скачано ' + [math]::Round($total / 1KB, 1) + ' КБ (' + $contentType + ').'
                }
            }
        }
    } catch { $downloadDetail = 'Не удалось скачать содержимое: ' + $_.Exception.Message }
    finally {
        if ($fs) { try { $fs.Dispose() } catch { } }
        if ($resp) { try { $resp.Dispose() } catch { } }
        if ($client) { try { $client.Dispose() } catch { } }
    }
    [void]$checks.Add([pscustomobject]@{ name = 'Содержимое ссылки'; status = $downloadStatus; detail = $downloadDetail })
    if ($downloaded) {
        try {
            $fileResult = Invoke-LocalFileScan -Path $tmp -Progress $Progress -Kind 'file' -DisplayName $hostName
            foreach ($d in $fileResult.detections) { [void]$detections.Add($d) }
            foreach ($c in $fileResult.checks) { [void]$checks.Add($c) }
            $contentSha = $fileResult.sha256
            $contentSize = [long]$fileResult.size
        } catch {
            [void]$checks.Add([pscustomobject]@{ name = 'Локальный анализ содержимого'; status = 'unknown'; detail = $_.Exception.Message })
        } finally { try { Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue } catch { } }
    }
    $sw.Stop()
    return Join-LocalScanResult -Kind 'url' -Target $Url -DisplayName $hostName -Sha256 $contentSha -Size $contentSize -Detections @($detections) -Checks @($checks) -FilesScanned $(if ($downloaded) { 1 } else { 0 }) -SkippedFiles 0 -TotalFiles $(if ($downloaded) { 1 } else { 0 }) -DurationSec $sw.Elapsed.TotalSeconds
}
