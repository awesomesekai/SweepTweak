# ==================================================================
#  LocalCleaner v1.0 — инструменты обслуживания (чистый PowerShell)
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
    return $out.ToArray()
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
            $result += [pscustomobject]@{
                Key             = $key.PSPath
                RegistryPath    = $key.Name
                DisplayName     = [string]$p.DisplayName
                InstallLocation = [string]$p.InstallLocation
                UninstallString = [string]$p.UninstallString
            }
        }
    }
    return $result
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
                    // MsiExec.exe/rundll32.exe и другие команды из PATH — это не «сироты».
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
        foreach ($dev in @(Get-PnpDevice -ErrorAction SilentlyContinue)) {
            try {
                $prop = Get-PnpDeviceProperty -InstanceId $dev.InstanceId -KeyName 'DEVPKEY_Device_DriverInfPath' -ErrorAction Stop
                if ($prop -and $prop.Data) { $used[[string]$prop.Data] = $true }
            }
            catch { }
        }
    }
    catch { }
    $orphans = @()
    foreach ($d in $drivers) {
        $inf = [string]$d.Driver
        if ($inf -notmatch '^oem\d+\.inf$') { continue }
        if ($used.ContainsKey($inf)) { continue }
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
        $server = Join-Path $script:AppRoot 'web\server.ps1'
        $icon = Join-Path $script:AppRoot 'web\favicon.ico'
        if (-not (Test-Path -LiteralPath $icon)) { $icon = Join-Path $env:SystemRoot 'System32\cleanmgr.exe' }
        $ps = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
        if (-not (Test-Path -LiteralPath $ps)) { $ps = 'powershell.exe' }
        $args = '-NoLogo -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + $server + '"'
        $desc = 'LocalCleaner — очистка Windows от временных файлов и кэшей'

        # Убираем старые ярлыки прежней версии
        foreach ($dir in @($desktop, $programs)) {
            if (-not $dir) { continue }
            foreach ($old in @('Очистка ПК.lnk', 'Очистка ПК - консоль.lnk')) {
                $oldPath = Join-Path $dir $old
                if (Test-Path -LiteralPath $oldPath) {
                    try { Remove-Item -LiteralPath $oldPath -Force -ErrorAction SilentlyContinue } catch { }
                }
            }
        }

        foreach ($dir in @($desktop, $programs)) {
            if (-not $dir) { continue }
            $path = Join-Path $dir 'LocalCleaner.lnk'
            $lnk = $ws.CreateShortcut($path)
            $lnk.TargetPath = $ps
            $lnk.Arguments = $args
            $lnk.WorkingDirectory = $script:AppRoot
            $lnk.IconLocation = "$icon,0"
            $lnk.Description = $desc
            $lnk.Save()
            $created += $path
        }
    }
    catch { Write-Log "Ошибка создания ярлыков: $($_.Exception.Message)" -Level Warn }
    return $created
}
