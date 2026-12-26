# ==================================================================
#  SweepTweak v1.5.1 — ядро (чистый PowerShell, без компиляции C#)
#  Конфиг, локализация, цели, параллельный скан, безопасное удаление,
#  отчёты, история, журнал, уведомления.
#  Совместимо с Windows PowerShell 5.1 и PowerShell 7 на Windows.
# ==================================================================

$script:EngineDir = $PSScriptRoot
$script:AppRoot = Split-Path -Parent $PSScriptRoot
$script:Version = '1.5.1'
$script:AppName = 'SweepTweak'
$script:IsPS7 = ($PSVersionTable.PSVersion.Major -ge 6)
$script:Settings = $null
$script:Strings = @{}
$script:Language = 'ru'
$script:Targets = @()
$script:TargetIndex = @{}
$script:LogFile = $null
$script:RunStarted = (Get-Date).ToString('s')
$script:OnLog = $null
$script:Workers = 4

# ------------------------------------------------------------------
#  Данные, конфиг, локализация
# ------------------------------------------------------------------
function Copy-LegacyData {
    param([string]$OldDir, [string]$NewDir, [string]$Label)
    if (-not (Test-Path -LiteralPath $OldDir)) { return }
    $marker = Join-Path $NewDir ('.migrated-from-' + $Label)
    if (Test-Path -LiteralPath $marker) { return }
    try {
        $hasSettings = Test-Path -LiteralPath (Join-Path $NewDir 'settings.json')
        if (-not $hasSettings) {
            [void](New-Item -ItemType Directory -Force -Path $NewDir -ErrorAction Stop)
            Get-ChildItem -LiteralPath $OldDir -Force -ErrorAction Stop | ForEach-Object {
                # A running old instance has its own runtime/port; never copy it.
                if ($_.Name -ieq 'runtime.json' -or $_.Name -like '.migrated*') { return }
                $dest = Join-Path $NewDir $_.Name
                if (-not (Test-Path -LiteralPath $dest)) {
                    Copy-Item -LiteralPath $_.FullName -Destination $dest -Recurse -Force -ErrorAction SilentlyContinue
                }
            }
        }
        Set-Content -LiteralPath $marker -Value (Get-Date -Format 's') -Encoding ASCII -ErrorAction SilentlyContinue
    } catch { }
}

function Get-DataDir {
    $migrate = $false
    if ($env:SWEEPTWEAK_DATA_DIR) { $dir = $env:SWEEPTWEAK_DATA_DIR }
    elseif ($env:LC_DATA_DIR) { $dir = $env:LC_DATA_DIR }
    elseif ($env:PCC_DATA_DIR) { $dir = $env:PCC_DATA_DIR }
    elseif ($env:LOCALAPPDATA) { $dir = Join-Path $env:LOCALAPPDATA 'SweepTweak'; $migrate = $true }
    else { $dir = Join-Path $env:TEMP 'SweepTweak'; $migrate = $true }
    if ($migrate) {
        $base = if ($env:LOCALAPPDATA) { $env:LOCALAPPDATA } else { $env:TEMP }
        # SweepTweak inherits settings/history from LocalCleaner and, older, PCCleaner.
        Copy-LegacyData (Join-Path $base 'LocalCleaner') $dir 'localcleaner'
        Copy-LegacyData (Join-Path $base 'PCCleaner') $dir 'pccleaner'
    }
    foreach ($sub in @('', 'reports', 'logs', 'backup')) {
        $full = if ($sub) { Join-Path $dir $sub } else { $dir }
        if (-not (Test-Path -LiteralPath $full)) {
            try { [void](New-Item -ItemType Directory -Force -Path $full -ErrorAction Stop) } catch { }
        }
    }
    return $dir
}

function Get-DefaultSettings {
    return [ordered]@{
        version           = $script:Version
        language          = 'ru'
        theme             = 'auto'
        style             = 'aurora'
        lite              = $false
        updateSkip        = ''
        fontSize          = 13
        scanMode          = 'fast'
        workers           = 4
        notify            = $true
        reportAfter       = $true
        openReport        = $false
        confirmHistory    = $true
        historyLimit      = 300
        extraAllowedRoots = @()
        excludedIds       = @()
        lastSeenVersion   = ''
    }
}

function Get-Settings {
    if ($script:Settings) { return $script:Settings }
    $file = Join-Path (Get-DataDir) 'settings.json'
    $defaults = Get-DefaultSettings
    $loaded = $null
    if (Test-Path -LiteralPath $file) {
        try { $loaded = Get-Content -LiteralPath $file -Raw -Encoding UTF8 | ConvertFrom-Json } catch { $loaded = $null }
    }
    $result = [ordered]@{}
    foreach ($k in $defaults.Keys) {
        $value = $defaults[$k]
        if ($null -ne $loaded -and $null -ne $loaded.PSObject.Properties[$k]) { $value = $loaded.$k }
        $result[$k] = $value
    }
    $settingsChanged = $false
    if (@('aurora', 'graphite') -cnotcontains [string]$result.style) { $result.style = 'aurora'; $settingsChanged = $true }
    if (@('ru', 'en') -cnotcontains [string]$result.language) { $result.language = 'ru'; $settingsChanged = $true }
    if (@('auto', 'light', 'dark') -cnotcontains [string]$result.theme) { $result.theme = 'auto'; $settingsChanged = $true }
    if (@('fast', 'thorough') -cnotcontains [string]$result.scanMode) { $result.scanMode = 'fast'; $settingsChanged = $true }
    $versionChanged = ([string]$result.version -ne [string]$script:Version)
    $result.version = [string]$script:Version
    $script:Settings = $result
    $script:Language = [string]$result.language
    $script:Workers = [int]$result.workers
    if ($versionChanged -or $settingsChanged) { $null = Save-Settings }
    return $script:Settings
}

function Save-Settings {
    $file = Join-Path (Get-DataDir) 'settings.json'
    $tmp = $file + '.tmp'
    try {
        ($script:Settings | ConvertTo-Json -Depth 6) | Set-Content -LiteralPath $tmp -Encoding UTF8 -ErrorAction Stop
        Move-Item -LiteralPath $tmp -Destination $file -Force -ErrorAction Stop
        return $true
    }
    catch {
        try { if (Test-Path -LiteralPath $tmp) { Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue } } catch { }
        Write-Log "Не удалось сохранить настройки: $($_.Exception.Message)" -Level Warn
        return $false
    }
}

function Set-Setting([string]$Key, $Value) {
    $null = Get-Settings
    $had = $script:Settings.Contains($Key)
    $old = if ($had) { $script:Settings[$Key] } else { $null }
    $oldLang = $script:Language
    $oldWorkers = $script:Workers
    $script:Settings[$Key] = $Value
    if ($Key -eq 'language') { $script:Language = [string]$Value; Import-Strings }
    if ($Key -eq 'workers') { $script:Workers = [int]$Value }
    $ok = Save-Settings
    if (-not $ok) {
        if ($had) { $script:Settings[$Key] = $old } else { $script:Settings.Remove($Key) }
        if ($Key -eq 'language') { $script:Language = $oldLang; try { Import-Strings } catch { } }
        if ($Key -eq 'workers') { $script:Workers = $oldWorkers }
    }
    return $ok
}

function Import-Strings {
    $file = Join-Path $script:EngineDir 'Strings.psd1'
    $all = Import-PowerShellDataFile -LiteralPath $file
    $lang = $script:Language
    if ($lang -notin @('ru', 'en')) { $lang = 'ru' }
    $script:Strings = @{}
    if ($all.ContainsKey('ru')) { foreach ($k in $all['ru'].Keys) { $script:Strings[$k] = $all['ru'][$k] } }
    if ($lang -eq 'en' -and $all.ContainsKey('en')) {
        foreach ($k in $all['en'].Keys) { $script:Strings[$k] = $all['en'][$k] }
    }
    $script:Language = $lang
}

function T([string]$Key) {
    $s = $script:Strings[$Key]
    if ($null -eq $s) { return $Key }
    if ($args.Count -gt 0) {
        try { return ($s -f $args) } catch { return $s }
    }
    return $s
}

function Tf([string]$Key, [object[]]$Values) {
    $s = $script:Strings[$Key]
    if ($null -eq $s) { return $Key }
    try { return ([string]::Format($s, $Values)) } catch { return $s }
}

function Get-Targets {
    $file = Join-Path $script:EngineDir 'Targets.psd1'
    $data = Import-PowerShellDataFile -LiteralPath $file
    $script:Targets = @($data.Targets)
    $script:TargetIndex = @{}
    foreach ($t in $script:Targets) { $script:TargetIndex[$t.Id] = $t }
    $excluded = @()
    try { $excluded = @((Get-Settings).excludedIds) } catch { }
    return @($script:Targets | Where-Object { $excluded -notcontains $_.Id })
}

function Get-TargetById([string]$Id) {
    if ($script:TargetIndex.Count -eq 0) { $null = Get-Targets }
    if ($script:TargetIndex.ContainsKey($Id)) { return $script:TargetIndex[$Id] }
    return $null
}

function Get-TargetName($Target) { return (T $Target.Key) }

function Get-GroupName([string]$Group) { return (T ('g_' + $Group)) }

function Initialize-App {
    $null = Get-Settings
    Import-Strings
    $null = Get-Targets
    $script:LogFile = Join-Path (Get-DataDir) ('logs\sweeptweak-{0}.log' -f (Get-Date -Format 'yyyyMMdd'))
    Set-LowPriority
    Write-Log ('Запуск SweepTweak v' + $script:Version + ' (PS ' + $PSVersionTable.PSVersion.ToString() + ')')
}

function Set-LowPriority {
    try { [System.Diagnostics.Process]::GetCurrentProcess().PriorityClass = [System.Diagnostics.ProcessPriorityClass]::BelowNormal } catch { }
}

# ------------------------------------------------------------------
#  Журнал и утилиты
# ------------------------------------------------------------------
function Write-Log([string]$Message, [string]$Level = 'Info') {
    if (-not $script:LogFile) {
    $script:LogFile = Join-Path (Get-DataDir) ('logs\sweeptweak-{0}.log' -f (Get-Date -Format 'yyyyMMdd'))
    }
    try {
        $line = '{0} [{1}] {2}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $Level, $Message
        Add-Content -LiteralPath $script:LogFile -Value $line -Encoding UTF8
    } catch { }
    if ($script:OnLog) { & $script:OnLog $Level $Message }
}

function Test-Admin {
    try {
        $id = [Security.Principal.WindowsIdentity]::GetCurrent()
        $pr = New-Object Security.Principal.WindowsPrincipal($id)
        return $pr.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
    } catch { return $false }
}

function Format-Bytes([double]$Bytes) {
    if ($null -eq $Bytes -or $Bytes -lt 0) { return (T 'val.na') }
    if ($Bytes -ge 1GB) { return ('{0:N2} ГБ' -f ($Bytes / 1GB)) }
    if ($Bytes -ge 1MB) { return ('{0:N1} МБ' -f ($Bytes / 1MB)) }
    if ($Bytes -ge 1KB) { return ('{0:N0} КБ' -f ($Bytes / 1KB)) }
    return ('{0:N0} Б' -f $Bytes)
}

function Get-FixedDrives {
    $drives = @()
    try {
        $drives = @(Get-CimInstance -ClassName Win32_LogicalDisk -Filter 'DriveType=3' -ErrorAction Stop |
            Select-Object -ExpandProperty DeviceID)
    }
    catch {
        try {
            $drives = @([IO.DriveInfo]::GetDrives() | Where-Object { $_.IsReady -and $_.DriveType -eq 'Fixed' } |
                ForEach-Object { $_.Name.TrimEnd('\') })
        }
        catch { $drives = @($env:SystemDrive) }
    }
    if ($drives.Count -eq 0) { $drives = @($env:SystemDrive) }
    return $drives
}

function Get-FreeBytes([string]$Drive = '') {
    if (-not $Drive) { $Drive = $env:SystemDrive }
    try {
        $di = New-Object System.IO.DriveInfo($Drive.TrimEnd('\'))
        return [long]$di.AvailableFreeSpace
    }
    catch { return -1 }
}

# ------------------------------------------------------------------
#  Пути: токены, длинные пути, ссылки, whitelist
# ------------------------------------------------------------------
function Get-PathTokens {
    return @{
        '%TEMP%' = [string]$env:TEMP
        '%LA%'   = [string]$env:LOCALAPPDATA
        '%RA%'   = [string]$env:APPDATA
        '%UP%'   = [string]$env:USERPROFILE
        '%PD%'   = [string]$env:ProgramData
        '%SR%'   = [string]$env:SystemRoot
        '%SD%'   = [string]$env:SystemDrive
        '%PF%'   = [string]$env:ProgramFiles
        '%PF86%' = [string]${env:ProgramFiles(x86)}
    }
}

function Expand-PathTokens([string]$Path) {
    if ([string]::IsNullOrWhiteSpace($Path)) { return $Path }
    $tokens = Get-PathTokens
    $result = $Path
    foreach ($key in $tokens.Keys) {
        if ($tokens[$key]) { $result = $result.Replace($key, $tokens[$key]) }
    }
    try { $result = [Environment]::ExpandEnvironmentVariables($result) } catch { }
    return $result
}

function Convert-LongPath([string]$Path) {
    if ([string]::IsNullOrWhiteSpace($Path)) { return $Path }
    if ($Path.StartsWith('\\?\')) { return $Path }
    $full = $Path
    try { $full = [IO.Path]::GetFullPath($Path) } catch { }
    if ($full.StartsWith('\\')) { return '\\?\UNC\' + $full.Substring(2) }
    return '\\?\' + $full
}

function Test-PathExists([string]$Path) {
    if ([string]::IsNullOrWhiteSpace($Path)) { return $false }
    try { $null = [IO.File]::GetAttributes((Convert-LongPath $Path)); return $true } catch { return $false }
}

function Test-ReparsePoint([string]$Path) {
    if ([string]::IsNullOrWhiteSpace($Path)) { return $false }
    try {
        $attr = [IO.File]::GetAttributes((Convert-LongPath $Path))
        return (($attr -band [IO.FileAttributes]::ReparsePoint) -ne 0)
    }
    catch { return $false }
}

function Get-TargetRoots($Target) {
    $roots = New-Object System.Collections.Generic.List[string]
    foreach ($raw in @($Target.Paths)) {
        if ($raw -eq '@drives') {
            foreach ($d in Get-FixedDrives) { $roots.Add((Join-Path $d '$Recycle.Bin')) }
            continue
        }
        $p = Expand-PathTokens $raw
        $star = $p.IndexOf('*')
        if ($star -gt 0) {
            $p = $p.Substring(0, $star)
            $slash = $p.LastIndexOf('\')
            if ($slash -gt 0) { $p = $p.Substring(0, $slash) }
        }
        $p = $p.TrimEnd('\')
        if ($p) { $roots.Add($p) }
    }
    return $roots.ToArray()
}

function Test-AllowedPath([string]$Path, [string[]]$Roots) {
    if (-not $Path) { return $false }
    $full = $Path
    try { $full = [IO.Path]::GetFullPath($Path) } catch { }
    foreach ($r in $Roots) {
        if (-not $r) { continue }
        $rr = $r.TrimEnd('\')
        if ($full -eq $rr) { return $true }
        if ($full -like ($rr + '\*')) { return $true }
    }
    foreach ($raw in @((Get-Settings).extraAllowedRoots)) {
        if (-not $raw) { continue }
        $rr = (Expand-PathTokens $raw).TrimEnd('\')
        if ($full -eq $rr -or $full -like ($rr + '\*')) { return $true }
    }
    return $false
}

function Resolve-TargetPaths($Target) {
    $result = New-Object System.Collections.Generic.List[string]
    foreach ($raw in @($Target.Paths)) {
        if ($null -eq $raw -or $raw -eq '') { continue }
        if ($raw -eq '@drives') {
            foreach ($d in Get-FixedDrives) {
                $bin = Join-Path $d '$Recycle.Bin'
                if (Test-PathExists $bin) { $result.Add($bin) }
            }
            continue
        }
        $p = Expand-PathTokens $raw
        if ($Target.Kind -eq 'glob') {
            try {
                foreach ($item in @(Get-Item -Path $p -Force -ErrorAction SilentlyContinue)) { $result.Add($item.FullName) }
            } catch { }
        }
        else {
            if (Test-PathExists $p) { $result.Add($p) }
        }
    }
    return $result.ToArray()
}

# ------------------------------------------------------------------
#  Размеры и удаление
# ------------------------------------------------------------------
$script:SizeScript = {
    param([string]$Path)
    $lp = if ($Path.StartsWith('\\?\')) { $Path } elseif ($Path.StartsWith('\\')) { '\\?\UNC\' + $Path.Substring(2) } else { '\\?\' + $Path }
    try { $attr = [IO.File]::GetAttributes($lp) } catch { return -1 }
    if (($attr -band [IO.FileAttributes]::Directory) -eq 0) {
        try { return [long](New-Object IO.FileInfo($lp)).Length } catch { return -1 }
    }
    $sum = [long]0
    $stack = New-Object 'System.Collections.Generic.Stack[string]'
    $stack.Push($lp)
    while ($stack.Count -gt 0) {
        $dir = $stack.Pop()
        try {
            $da = [IO.File]::GetAttributes($dir)
            if (($da -band [IO.FileAttributes]::ReparsePoint) -ne 0) { continue }
            foreach ($f in [IO.Directory]::EnumerateFiles($dir)) {
                try { $sum += [long](New-Object IO.FileInfo($f)).Length } catch { }
            }
            foreach ($sd in [IO.Directory]::EnumerateDirectories($dir)) { $stack.Push($sd) }
        }
        catch { }
    }
    return $sum
}

function Invoke-Parallel {
    param(
        [scriptblock]$Script,
        [object[]]$Items,
        [int]$Workers = 4
    )
    if (-not $Items -or $Items.Count -eq 0) { return @() }
    $limit = [Math]::Max(1, [Math]::Min($Workers, $Items.Count))
    $pool = [runspacefactory]::CreateRunspacePool(1, $limit)
    $pool.Open()
    $jobs = New-Object System.Collections.Generic.List[object]
    foreach ($item in $Items) {
        $ps = [powershell]::Create()
        $ps.RunspacePool = $pool
        [void]$ps.AddScript($Script).AddArgument($item)
        $jobs.Add([pscustomobject]@{ PS = $ps; Handle = $ps.BeginInvoke(); Item = $item })
    }
    $results = New-Object System.Collections.Generic.List[object]
    foreach ($j in $jobs) {
        try {
            $res = @($j.PS.EndInvoke($j.Handle))
            if ($res.Count -gt 0) { $results.Add($res[0]) } else { $results.Add($null) }
        }
        catch { $results.Add($null) }
        finally { $j.PS.Dispose() }
    }
    $pool.Close()
    $pool.Dispose()
    return $results.ToArray()
}

function Get-SizesParallel {
    param([string[]]$Paths, [int]$Workers = 4)
    $sizes = @{}
    if (-not $Paths -or $Paths.Count -eq 0) { return $sizes }
    $vals = @(Invoke-Parallel -Script $script:SizeScript -Items $Paths -Workers $Workers)
    for ($i = 0; $i -lt $Paths.Count; $i++) {
        $v = $vals[$i]
        if ($null -eq $v) { $sizes[$Paths[$i]] = [long]-1 }
        else { $sizes[$Paths[$i]] = [long]$v }
    }
    return $sizes
}

function Get-PathSize([string]$Path) {
    $r = @(Invoke-Parallel -Script $script:SizeScript -Items @($Path) -Workers 1)
    if ($r.Count -gt 0 -and $null -ne $r[0]) { return [long]$r[0] }
    return [long]-1
}

function Remove-PathTree {
    param([string]$Path)
    $lp = Convert-LongPath $Path
    $errors = 0
    try { $attr = [IO.File]::GetAttributes($lp) } catch { return 0 }
    if (($attr -band [IO.FileAttributes]::ReparsePoint) -ne 0) { return 0 }
    if (($attr -band [IO.FileAttributes]::Directory) -eq 0) {
        try {
            if ($attr -band [IO.FileAttributes]::ReadOnly) { [IO.File]::SetAttributes($lp, [IO.FileAttributes]::Normal) }
            [IO.File]::Delete($lp)
        }
        catch { $errors++ }
        return $errors
    }
    $stack = New-Object 'System.Collections.Generic.Stack[string]'
    $stack.Push($lp)
    $dirs = New-Object 'System.Collections.Generic.List[string]'
    while ($stack.Count -gt 0) {
        $dir = $stack.Pop()
        try {
            $da = [IO.File]::GetAttributes($dir)
            if (($da -band [IO.FileAttributes]::ReparsePoint) -ne 0) { continue }
            foreach ($f in [IO.Directory]::EnumerateFiles($dir)) {
                try {
                    $fa = [IO.File]::GetAttributes($f)
                    if ($fa -band [IO.FileAttributes]::ReadOnly) { [IO.File]::SetAttributes($f, [IO.FileAttributes]::Normal) }
                    [IO.File]::Delete($f)
                }
                catch { $errors++ }
            }
            foreach ($sd in [IO.Directory]::EnumerateDirectories($dir)) {
                $stack.Push($sd)
                $dirs.Add($sd)
            }
        }
        catch { $errors++ }
    }
    foreach ($sd in @($dirs | Sort-Object -Property Length -Descending)) {
        try { [IO.Directory]::Delete($sd, $false) } catch { }
    }
    return $errors
}

# ------------------------------------------------------------------
#  Скан и очистка
# ------------------------------------------------------------------
function Get-ScanWorkers {
    $s = Get-Settings
    $w = [int]$s.workers
    if ($w -lt 1) { $w = 1 }
    if ($w -gt 8) { $w = 8 }
    # "Аккуратный" used to force one worker, doubling scan time with no gain.
    if ([string]$s.scanMode -eq 'thorough') { return [Math]::Min($w, 4) }
    return $w
}
function Invoke-Scan {
    param(
        [object[]]$Targets,
        [int]$Workers = 4
    )
    $plan = New-Object System.Collections.Generic.List[object]
    $allPaths = New-Object System.Collections.Generic.List[string]
    $claimed = @{}

    foreach ($t in $Targets) {
        $resolved = @(Resolve-TargetPaths $t | Select-Object -Unique)
        $paths = @($resolved | Where-Object { -not $claimed.ContainsKey($_) })
        $plan.Add([pscustomobject]@{
                Target = $t
                Paths  = $paths
                Bytes  = [long]0
                Found  = 0
                Status = 'pending'
            })
        foreach ($p in $paths) { $claimed[$p] = $true; $allPaths.Add($p) }
    }

    $unique = @($allPaths | Select-Object -Unique)
    $sizes = @{}
    if ($unique.Count -gt 0) { $sizes = Get-SizesParallel -Paths $unique -Workers $Workers }

    foreach ($item in $plan) {
        $sum = [long]0
        $found = 0
        foreach ($p in $item.Paths) {
            if ($sizes.ContainsKey($p) -and $sizes[$p] -ge 0) { $sum += [long]$sizes[$p]; $found++ }
        }
        $item.Bytes = $sum
        $item.Found = $found
        if ($item.Target.Kind -eq 'action') { $item.Status = 'action' }
        elseif ($found -gt 0) { $item.Status = 'found' }
        else { $item.Status = 'empty' }
    }
    return $plan
}

function Get-PlanTotals($Plan) {
    $bytes = [long]0
    $found = 0
    foreach ($item in $Plan) {
        $bytes += [long]$item.Bytes
        if ($item.Found -gt 0) { $found++ }
    }
    return [pscustomobject]@{ Bytes = $bytes; Found = $found }
}

function Invoke-Clean {
    param(
        [object[]]$Plan,
        [scriptblock]$Progress,
        [switch]$DryRun
    )
    $results = New-Object System.Collections.Generic.List[object]
    $index = 0
    $total = @($Plan).Count

    foreach ($item in $Plan) {
        $index++
        $t = $item.Target
        $before = [long]$item.Bytes
        $reason = ''
        $errors = 0

        if (-not $DryRun) {
            Invoke-Hooks -Target $t -Phase 'pre'
            $roots = @(Get-TargetRoots $t)
            foreach ($p in $item.Paths) {
                if (-not (Test-AllowedPath $p $roots)) {
                    $reason = 'whitelist'
                    Write-Log "Вне разрешённых путей, пропущено: $p" -Level Warn
                    continue
                }
                if (Test-ReparsePoint $p) {
                    $reason = 'reparse'
                    Write-Log "Ссылка или точка монтирования, пропущено: $p" -Level Warn
                    continue
                }
                try { $errors += (Remove-PathTree -Path $p) }
                catch {
                    $errors++
                    Write-Log "Ошибка удаления $p : $($_.Exception.Message)" -Level Error
                }
            }
            if ($t.Action) { Invoke-Action -Target $t }
            Invoke-Hooks -Target $t -Phase 'post'
        }

        $after = $before
        if (-not $DryRun -and $item.Paths.Count -gt 0) {
            $sum = [long]0
            $afterSizes = Get-SizesParallel -Paths @($item.Paths) -Workers 4
            foreach ($p in $item.Paths) {
                if ($afterSizes.ContainsKey($p) -and $afterSizes[$p] -gt 0) { $sum += [long]$afterSizes[$p] }
            }
            $after = $sum
        }

        $freed = [Math]::Max([long]0, $before - $after)
        $status = 'ok'
        if ($DryRun) { $status = 'dry' }
        elseif ($reason -eq 'whitelist') { $status = 'blocked' }
        elseif ($reason -eq 'reparse') { $status = 'reparse' }
        elseif ($before -le 0 -and $t.Kind -ne 'action') { $status = 'empty' }
        elseif ($after -gt 0 -and $freed -eq 0) { $status = 'busy' }
        elseif ($after -gt 0 -and $freed -gt 0) { $status = 'partial' }

        $row = [pscustomobject]@{
            Id     = $t.Id
            Group  = $t.Group
            Name   = (Get-TargetName $t)
            Kind   = $t.Kind
            Risk   = [int]$t.Risk
            Before = $before
            After  = $after
            Freed  = $freed
            Status = $status
            Errors = $errors
        }
        $results.Add($row)
        Write-Log ('{0}: {1}, освобождено {2}' -f $t.Id, $status, (Format-Bytes $freed))
        if ($Progress) { & $Progress $row $index $total | Out-Null }
    }
    return $results
}

function Invoke-Hooks {
    param($Target, [string]$Phase)
    if ($Phase -eq 'pre') {
        if ($Target.Id -eq 'winupdate_dl') { Stop-UpdateServices }
        if ($Target.Id -eq 'recycle') { Clear-RecycleBinAll }
    }
    if ($Phase -eq 'post') {
        if ($Target.Id -eq 'winupdate_dl') { Start-UpdateServices }
    }
}

function Stop-UpdateServices {
    if (-not (Test-Admin)) { return }
    foreach ($svc in @('wuauserv', 'bits', 'dosvc')) {
        try { Stop-Service -Name $svc -Force -ErrorAction SilentlyContinue } catch { }
    }
}

function Start-UpdateServices {
    if (-not (Test-Admin)) { return }
    foreach ($svc in @('wuauserv', 'bits', 'dosvc')) {
        try { Start-Service -Name $svc -ErrorAction SilentlyContinue } catch { }
    }
}

function Clear-RecycleBinAll {
    foreach ($d in Get-FixedDrives) {
        $letter = $d.TrimEnd(':').TrimEnd('\')
        try { Clear-RecycleBin -DriveLetter $letter -Force -ErrorAction SilentlyContinue } catch { }
    }
}

function Invoke-Action {
    param($Target)
    if (-not $Target.Action) { return }
    switch ($Target.Action) {
        'DnsFlush' { Invoke-DnsFlush }
        'DismCleanup' { Invoke-DismCleanup }
        'EventLogs' { Invoke-EventLogs }
        'VssOld' { Invoke-VssOld }
        'Hibernate' { Invoke-Hibernate }
        'RecycleAllDrives' { Clear-RecycleBinAll }
        'SfcDism' { Invoke-SfcDism }
        'NetworkReset' { Invoke-NetworkReset }
        'OrphanUninstallers' { $null = Invoke-OrphanCleanup }
        'OrphanDrivers' { $null = Invoke-DriverCleanup }
        default { Write-Log "Неизвестное действие: $($Target.Action)" -Level Warn }
    }
}

function Invoke-DnsFlush {
    try { & ipconfig /flushdns 2>&1 | Out-Null; Write-Log 'Сброшен DNS-кэш' } catch { }
}

function Invoke-DismCleanup {
    if (-not (Test-Admin)) { throw 'admin required' }
    $null = Invoke-ExternalTool -File "$env:SystemRoot\System32\Dism.exe" -Arguments @('/Online', '/Cleanup-Image', '/StartComponentCleanup') -Label 'dism'
}

function Invoke-EventLogs {
    if (-not (Test-Admin)) { throw 'admin required' }
    foreach ($n in @(& wevtutil el 2>$null)) { & wevtutil cl "$n" 2>&1 | Out-Null }
    Write-Log 'Очищены журналы событий'
}

function Invoke-VssOld {
    if (-not (Test-Admin)) { throw 'admin required' }
    & vssadmin delete shadows /for=$env:SystemDrive /all /quiet 2>&1 | Out-Null
    Write-Log 'Удалены точки восстановления'
}

function Invoke-Hibernate {
    if (-not (Test-Admin)) { throw 'admin required' }
    & powercfg /hibernate off 2>&1 | Out-Null
    Write-Log 'Гибернация отключена'
}

# ------------------------------------------------------------------
#  Отчёты и история
# ------------------------------------------------------------------
function New-Report {
    param([string]$Mode, [object[]]$Items, [object]$Extra = $null)
    $now = Get-Date
    $totalBefore = [long]0
    $totalFreed = [long]0
    foreach ($i in $Items) { $totalBefore += [long]$i.Before; $totalFreed += [long]$i.Freed }
    return [pscustomobject]@{
        app        = $script:AppName
        version    = $script:Version
        mode       = $Mode
        language   = $script:Language
        startedAt  = $script:RunStarted
        finishedAt = $now.ToString('s')
        freed      = $totalFreed
        freedText  = (Format-Bytes $totalFreed)
        before     = $totalBefore
        beforeText = (Format-Bytes $totalBefore)
        items      = @($Items | ForEach-Object {
                [pscustomobject]@{
                    id = $_.Id; group = $_.Group; name = $_.Name
                    before = $_.Before; after = $_.After; freed = $_.Freed
                    freedText = (Format-Bytes $_.Freed); status = $_.Status
                }
            })
        extra      = $Extra
    }
}

function Save-Report {
    param($Report, [string]$Name = 'report')
    $dir = Join-Path (Get-DataDir) 'reports'
    $base = Join-Path $dir ('{0}-{1}' -f $Name, (Get-Date -Format 'yyyyMMdd-HHmmss'))
    $json = $base + '.json'
    try { $Report | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $json -Encoding UTF8; return $json } catch { return $null }
}

function Save-CsvReport {
    param($Report, [string]$Path)
    if (-not $Path) {
        $Path = Join-Path (Join-Path (Get-DataDir) 'reports') ('report-{0}.csv' -f (Get-Date -Format 'yyyyMMdd-HHmmss'))
    }
    $rows = @()
    foreach ($i in $Report.items) {
        $rows += [pscustomobject]@{
            Id = $i.id; Group = $i.group; Name = $i.name
            Before = $i.before; After = $i.after; Freed = $i.freed; Status = $i.status
        }
    }
    try { $rows | Export-Csv -LiteralPath $Path -NoTypeInformation -Encoding UTF8; return $Path } catch { return $null }
}

function ConvertTo-HtmlText([string]$Text) {
    if ($null -eq $Text) { return '' }
    return [System.Net.WebUtility]::HtmlEncode([string]$Text)
}

function Save-HtmlReport {
    param($Report, [string]$Path)
    if (-not $Path) {
        $Path = Join-Path (Join-Path (Get-DataDir) 'reports') ('report-{0}.html' -f (Get-Date -Format 'yyyyMMdd-HHmmss'))
    }
    $maxFreed = 1
    foreach ($i in $Report.items) { if ([long]$i.freed -gt $maxFreed) { $maxFreed = [long]$i.freed } }
    $rows = ''
    $items = @($Report.items | Sort-Object -Property @{ Expression = { [long]$_.freed }; Descending = $true })
    foreach ($i in $items) {
        $pct = 0
        if ([long]$i.freed -gt 0) { $pct = [int](100.0 * [long]$i.freed / $maxFreed) }
        $rows += '<tr><td>' + (ConvertTo-HtmlText $i.name) + '</td><td>' + (ConvertTo-HtmlText (Get-GroupName ([string]$i.group))) + '</td><td class="num">' + (ConvertTo-HtmlText (Format-Bytes ([long]$i.before))) + '</td><td class="num">' + (ConvertTo-HtmlText (Format-Bytes ([long]$i.freed))) + '</td><td><div class="bar"><span style="width:' + $pct + '%"></span></div></td><td class="' + $i.status + '">' + (ConvertTo-HtmlText (T ('status.' + $i.status))) + '</td></tr>'
    }
    $historyRows = ''
    foreach ($h in (Get-HistorySummary)) {
        $historyRows += '<tr><td>' + (ConvertTo-HtmlText $h.at) + '</td><td class="num">' + (ConvertTo-HtmlText $h.freedText) + '</td><td class="num">' + $h.items + '</td></tr>'
    }
    $css = 'body{font-family:Segoe UI,Arial,sans-serif;background:#f4f6f9;color:#17233d;margin:0;padding:24px}h1{font-size:24px;margin:0 0 4px}.sub{color:#6b7688;margin:0 0 18px}.card{background:#fff;border:1px solid #e2e7f0;border-radius:10px;padding:16px;margin-bottom:18px}table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:8px 10px;border-bottom:1px solid #eef1f5;font-size:13px}th{color:#8a93a6;font-weight:600;font-size:11px;text-transform:uppercase}td.num{text-align:right;white-space:nowrap}.bar{background:#eef1f5;border-radius:4px;height:8px;width:100%;max-width:220px}.bar span{display:block;height:8px;border-radius:4px;background:#2d6cdf}.ok{color:#1c7a3e}.busy{color:#96650f}.partial{color:#1c7a3e}.blocked,.reparse{color:#b3541e}.dry{color:#6b7688}.empty{color:#8a93a6}.total{font-size:20px;font-weight:600;color:#1c7a3e}'
    $html = '<!DOCTYPE html><html lang="' + $script:Language + '"><head><meta charset="utf-8"><title>' + (T 'rep.title') + '</title><style>' + $css + '</style></head><body>' +
    '<h1>' + (T 'rep.title') + '</h1><p class="sub">' + (ConvertTo-HtmlText $Report.finishedAt) + ' · ' + $Report.version + '</p>' +
    '<div class="card"><div class="total">' + (T 'rep.total') + ': ' + (ConvertTo-HtmlText $Report.freedText) + '</div><p class="sub">' + (T 'rep.before') + ': ' + (ConvertTo-HtmlText $Report.beforeText) + '</p></div>' +
    '<div class="card"><table><thead><tr><th>' + (T 'rep.colName') + '</th><th>' + (T 'rep.colGroup') + '</th><th>' + (T 'rep.colBefore') + '</th><th>' + (T 'rep.colFreed') + '</th><th></th><th>' + (T 'rep.colStatus') + '</th></tr></thead><tbody>' + $rows + '</tbody></table></div>' +
    '<div class="card"><h2 style="font-size:15px">' + (T 'rep.historyTitle') + '</h2><table><thead><tr><th>' + (T 'rep.colDate') + '</th><th>' + (T 'rep.colFreed') + '</th><th>' + (T 'rep.colItems') + '</th></tr></thead><tbody>' + $historyRows + '</tbody></table></div>' +
    '</body></html>'
    try { Set-Content -LiteralPath $Path -Value $html -Encoding UTF8; return $Path } catch { return $null }
}

function Get-HistoryFile { return (Join-Path (Get-DataDir) 'history.json') }

function Add-History($Report) {
    $file = Get-HistoryFile
    $mutex = $null
    $locked = $false
    try {
        # Jobs run in parallel runspaces; serialise the read-modify-write so
        # two cleanups cannot overwrite each other's history entry.
        $mutex = New-Object System.Threading.Mutex($false, 'Local\SweepTweak-History')
        try { $locked = $mutex.WaitOne(5000) }
        catch [System.Threading.AbandonedMutexException] { $locked = $true }
        if (-not $locked) { return }
        $list = @()
        if (Test-Path -LiteralPath $file) {
            try {
                $parsed = Get-Content -LiteralPath $file -Raw -Encoding UTF8 | ConvertFrom-Json
                if ($null -ne $parsed) { $list = @($parsed) }
            }
            catch { $list = @() }
        }
        $list += [pscustomobject]@{
            at         = $Report.finishedAt
            freed      = [long]$Report.freed
            freedText  = [string]$Report.freedText
            items      = @($Report.items).Count
            reportFile = if ($Report.PSObject.Properties['reportFile']) { [string]$Report.reportFile } else { $null }
        }
        $limit = 300
        try { $limit = [int](Get-Settings).historyLimit } catch { }
        if ($list.Count -gt $limit) { $list = $list[($list.Count - $limit)..($list.Count - 1)] }
        try {
            $tmp = $file + '.tmp'
            $json = $list | ConvertTo-Json -Depth 4
            [IO.File]::WriteAllText($tmp, $json, [Text.UTF8Encoding]::new($true))
            Move-Item -LiteralPath $tmp -Destination $file -Force
        }
        catch { }
    }
    finally {
        if ($mutex) {
            if ($locked) { try { $mutex.ReleaseMutex() } catch { } }
            try { $mutex.Dispose() } catch { }
        }
    }
}

function Get-HistorySummary {
    $file = Get-HistoryFile
    if (-not (Test-Path -LiteralPath $file)) { return @() }
    try {
        $parsed = Get-Content -LiteralPath $file -Raw -Encoding UTF8 | ConvertFrom-Json
        if ($null -ne $parsed) { return @($parsed) }
    }
    catch { }
    return @()
}

function Get-HistoryTotals {
    $list = @(Get-HistorySummary)
    $bytes = [long]0
    foreach ($h in $list) { $bytes += [long]$h.freed }
    return [pscustomobject]@{ Runs = $list.Count; Bytes = $bytes; Text = (Format-Bytes $bytes) }
}

function Send-Notification([string]$Title, [string]$Text) {
    try { if (-not (Get-Settings).notify) { return } } catch { }
    try {
        Add-Type -AssemblyName System.Windows.Forms -ErrorAction Stop
        Add-Type -AssemblyName System.Drawing -ErrorAction Stop
        $ni = New-Object System.Windows.Forms.NotifyIcon
        $ni.Icon = [System.Drawing.SystemIcons]::Information
        $ni.BalloonTipTitle = $Title
        $ni.BalloonTipText = $Text
        $ni.Visible = $true
        $ni.ShowBalloonTip(4000)
        Start-Sleep -Milliseconds 600
        $ni.Dispose()
    }
    catch { Write-Log "Уведомление не показано: $($_.Exception.Message)" -Level Warn }
}

function Open-PathSafe([string]$Path) {
    try { Start-Process -FilePath $Path | Out-Null; return $true } catch { return $false }
}
