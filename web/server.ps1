# ==================================================================
#  SweepTweak v1.7.3 — локальный веб-сервер для браузерного интерфейса
#  Работает на встроенном .NET (TcpListener), без Python/Node.
#  Слушает только 127.0.0.1, API защищён одноразовым токеном.
# ==================================================================
param(
    [int]$Port = 0,
    [switch]$Restart,
    [string]$DataDir = ''
)

$ErrorActionPreference = 'Stop'
if ($DataDir) { $env:SWEEPTWEAK_DATA_DIR = $DataDir }
$script:Root = Split-Path -Parent $PSScriptRoot
$script:EngineDir = Join-Path $script:Root 'engine'
$script:WebDir = $PSScriptRoot

. (Join-Path $script:EngineDir 'Engine.ps1')
. (Join-Path $script:EngineDir 'Tools.ps1')
. (Join-Path $script:EngineDir 'Optimization.ps1')
Initialize-App

$script:Token = [guid]::NewGuid().ToString('N')
$script:Jobs = @{}
$script:Stopping = $false
$script:StartedAt = Get-Date
$script:DataDir = Get-DataDir
$script:RuntimePath = Join-Path $script:DataDir 'runtime.json'
$script:CatalogCache = @{ At = [datetime]::MinValue; Items = @() }
$script:DriveCache = @{ At = [datetime]::MinValue; List = @() }
$script:UpdateRepoDefault = 'awesomesekai/SweepTweak'
$script:ReleaseInfoCache = @{}
$script:ReleaseInfoCacheSeconds = 600
$script:ReleaseInfoErrorCache = @{}
$script:ReleaseInfoErrorSeconds = 20
$script:PcProfileCache = $null

function Get-Mime([string]$Path) {
    switch ([IO.Path]::GetExtension($Path).ToLowerInvariant()) {
        '.html' { 'text/html; charset=utf-8' }
        '.css' { 'text/css; charset=utf-8' }
        '.js' { 'text/javascript; charset=utf-8' }
        '.svg' { 'image/svg+xml' }
        '.png' { 'image/png' }
        '.ico' { 'image/x-icon' }
        '.json' { 'application/json; charset=utf-8' }
        default { 'application/octet-stream' }
    }
}

function Get-PcProfile {
    if ($null -ne $script:PcProfileCache) { return $script:PcProfileCache }
    $p = [ordered]@{
        cpu = ''; cores = $null; threads = $null; ramBytes = $null; ramSpeedMhz = $null
        gpu = ''; gpuDriver = ''; board = ''; bios = ''; os = ''
        display = ''; power = ''; diskModel = ''
        defender = $null; secureBoot = $null; tpm = $null; vbs = $null
    }
    try {
        $cpu = Get-CimInstance Win32_Processor -ErrorAction Stop | Select-Object -First 1
        if ($cpu) {
            $p.cpu = ([string]$cpu.Name).Trim()
            $p.cores = [int]$cpu.NumberOfCores
            $p.threads = [int]$cpu.NumberOfLogicalProcessors
        }
    } catch { }
    try {
        $cs = Get-CimInstance Win32_ComputerSystem -ErrorAction Stop
        if ($cs -and $cs.TotalPhysicalMemory) { $p.ramBytes = [long]$cs.TotalPhysicalMemory }
    } catch { }
    try {
        $mem = @(Get-CimInstance Win32_PhysicalMemory -ErrorAction Stop)
        if ($mem.Count -gt 0) {
            $speed = $mem | ForEach-Object { [int]$_.Speed } | Where-Object { $_ -gt 0 } | Select-Object -First 1
            if ($speed) { $p.ramSpeedMhz = [int]$speed }
        }
    } catch { }
    try {
        $gpu = Get-CimInstance Win32_VideoController -ErrorAction Stop | Where-Object { $_.Name -and $_.Name -notmatch 'Basic Display|Basic Render' } | Select-Object -First 1
        if (-not $gpu) { $gpu = Get-CimInstance Win32_VideoController -ErrorAction Stop | Select-Object -First 1 }
        if ($gpu) {
            $p.gpu = ([string]$gpu.Name).Trim()
            $p.gpuDriver = ([string]$gpu.DriverVersion).Trim()
            $w = [int]$gpu.CurrentHorizontalResolution
            $hh = [int]$gpu.CurrentVerticalResolution
            $hz = [int]$gpu.CurrentRefreshRate
            if ($w -gt 0 -and $hh -gt 0) {
                $p.display = "$w × $hh"
                if ($hz -gt 0) { $p.display += " · $hz Hz" }
            }
        }
    } catch { }
    try {
        $board = Get-CimInstance Win32_BaseBoard -ErrorAction Stop | Select-Object -First 1
        if ($board) { $p.board = (([string]$board.Manufacturer + ' ' + [string]$board.Product).Trim()) }
    } catch { }
    try {
        $bios = Get-CimInstance Win32_BIOS -ErrorAction Stop | Select-Object -First 1
        if ($bios) { $p.bios = ([string]$bios.SMBIOSBIOSVersion).Trim() }
    } catch { }
    try {
        $os = Get-CimInstance Win32_OperatingSystem -ErrorAction Stop
        if ($os) {
            $caption = ([string]$os.Caption -replace '^Microsoft\s+', '').Trim()
            $build = [string]$os.BuildNumber
            $p.os = ($caption + $(if ($build) { ' (' + $build + ')' } else { '' })).Trim()
        }
    } catch { }
    try {
        $plan = (& powercfg.exe /getactivescheme 2>$null | Out-String).Trim()
        if ($plan -match '\(([^()]+)\)') { $p.power = [string]$Matches[1] }
    } catch { }
    try {
        $pd = Get-PhysicalDisk -ErrorAction Stop | Select-Object -First 1
        if ($pd) { $p.diskModel = ([string]$pd.FriendlyName).Trim() }
    } catch { }
    try { $p.defender = [bool](Get-MpComputerStatus -ErrorAction Stop).RealTimeProtectionEnabled } catch { }
    try { $p.secureBoot = [bool](Confirm-SecureBootUEFI -ErrorAction Stop) } catch { }
    try { $tpm = Get-Tpm -ErrorAction Stop; $p.tpm = [bool]$tpm.TpmPresent } catch { }
    try {
        $dg = Get-CimInstance -Namespace 'root\Microsoft\Windows\DeviceGuard' -ClassName Win32_DeviceGuard -ErrorAction Stop
        if ($null -ne $dg.VirtualizationBasedSecurityStatus) { $p.vbs = ([int]$dg.VirtualizationBasedSecurityStatus -gt 0) }
    } catch { }
    $script:PcProfileCache = [pscustomobject]$p
    return $script:PcProfileCache
}

function Write-Response($Stream, [int]$Status, [string]$ContentType, [byte[]]$Body) {
    $reason = switch ($Status) {
        200 { 'OK' }
        204 { 'No Content' }
        400 { 'Bad Request' }
        401 { 'Unauthorized' }
        403 { 'Forbidden' }
        404 { 'Not Found' }
        405 { 'Method Not Allowed' }
        500 { 'Internal Server Error' }
        default { 'OK' }
    }
    $sb = New-Object System.Text.StringBuilder
    [void]$sb.Append("HTTP/1.1 $Status $reason`r`n")
    [void]$sb.Append("Content-Type: $ContentType`r`n")
    [void]$sb.Append("Content-Length: $($Body.Length)`r`n")
    [void]$sb.Append("Cache-Control: no-store`r`n")
    [void]$sb.Append("X-Content-Type-Options: nosniff`r`n")
    [void]$sb.Append("Referrer-Policy: no-referrer`r`n")
    [void]$sb.Append("X-Frame-Options: DENY`r`n")
    [void]$sb.Append("Content-Security-Policy: default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'`r`n")
    [void]$sb.Append("Connection: close`r`n`r`n")
    $head = [Text.Encoding]::ASCII.GetBytes($sb.ToString())
    $Stream.Write($head, 0, $head.Length)
    if ($Body.Length -gt 0) { $Stream.Write($Body, 0, $Body.Length) }
    $Stream.Flush()
}

function Write-Json($Stream, $Object, [int]$Status = 200) {
    $json = $Object | ConvertTo-Json -Depth 8 -Compress
    $bytes = [Text.Encoding]::UTF8.GetBytes($json)
    Write-Response $Stream $Status 'application/json; charset=utf-8' $bytes
}

function Write-Text($Stream, [string]$Text, [int]$Status = 200, [string]$Type = 'text/plain; charset=utf-8') {
    Write-Response $Stream $Status $Type ([Text.Encoding]::UTF8.GetBytes($Text))
}

function Get-CatalogForClient {
    if (((Get-Date) - $script:CatalogCache.At).TotalSeconds -lt 30 -and $script:CatalogCache.Items.Count -gt 0) {
        return $script:CatalogCache.Items
    }
    $items = @()
    foreach ($t in @(Get-Targets)) {
        $items += [pscustomobject]@{
            id    = $t.Id
            group = $t.Group
            groupName = (Get-GroupName $t.Group)
            name  = (Get-TargetName $t)
            risk  = [int]$t.Risk
            def   = [int]$t.Def
            kind  = $t.Kind
        }
    }
    $script:CatalogCache.At = Get-Date
    $script:CatalogCache.Items = $items
    return $items
}

function Get-DriveListForClient {
    if (((Get-Date) - $script:DriveCache.At).TotalSeconds -lt 5 -and $script:DriveCache.List.Count -gt 0) {
        return $script:DriveCache.List
    }
    $list = @()
    foreach ($d in Get-FixedDrives) {
        try {
            $di = New-Object System.IO.DriveInfo($d.TrimEnd('\'))
            if (-not $di.IsReady) { continue }
            $list += [pscustomobject]@{
                drive = $d
                free  = [long]$di.AvailableFreeSpace
                total = [long]$di.TotalSize
            }
        }
        catch { }
    }
    $script:DriveCache.At = Get-Date
    $script:DriveCache.List = $list
    return $list
}

function Get-UpdateRepo {
    # Официальный репозиторий обновлений фиксирован.
    return $script:UpdateRepoDefault
}

function Test-VersionGreater([string]$Latest, [string]$Current) {
    $lp = @(($Latest -replace '^[vV]', '').Split('.') | ForEach-Object { $m = [regex]::Match($_, '^\d+'); if ($m.Success) { [int]$m.Value } else { 0 } })
    $cp = @(($Current -replace '^[vV]', '').Split('.') | ForEach-Object { $m = [regex]::Match($_, '^\d+'); if ($m.Success) { [int]$m.Value } else { 0 } })
    $n = [Math]::Max($lp.Count, $cp.Count)
    for ($i = 0; $i -lt $n; $i++) {
        $lv = if ($i -lt $lp.Count) { $lp[$i] } else { 0 }
        $cv = if ($i -lt $cp.Count) { $cp[$i] } else { 0 }
        if ($lv -gt $cv) { return $true }
        if ($lv -lt $cv) { return $false }
    }
    return $false
}

function Get-LocalChangelog([string]$Version) {
    $path = Join-Path $script:Root 'CHANGELOG.md'
    if (-not (Test-Path -LiteralPath $path)) { return '' }
    try {
        $lines = @(Get-Content -LiteralPath $path -Encoding UTF8)
        $need = ([string]$Version).Trim().TrimStart('v', 'V')
        $in = $false
        $out = New-Object System.Collections.Generic.List[string]
        foreach ($line in $lines) {
            if ($line -match '^\s*##\s+v?([0-9][0-9A-Za-z\.\-]*)\b') {
                if ($in) { break }
                if ($Matches[1].Trim() -eq $need) { $in = $true; continue }
            }
            if ($in) { $out.Add($line) }
        }
        return (($out -join "`n").Trim())
    } catch {
        return ''
    }
}

function Get-ReleaseInfoFallback {
    param([string]$Repo, [string]$Current)
    $info = [ordered]@{
        ok = $false; repo = $Repo; currentVersion = $Current; latestVersion = ''
        hasUpdate = $false; url = ''; name = ''; publishedAt = ''; notes = ''
        changelog = ''; assetUrl = ''; assetName = ''; zipUrl = ''
        noReleases = $false; error = ''
    }
    try {
        # github.com/releases/latest redirects to the newest release without
        # using api.github.com, so an anonymous API rate limit (403) cannot
        # break update checks. This is the fallback for exactly that case.
        $headers = @{ 'User-Agent' = ('SweepTweak/' + $script:Version) }
        $page = Invoke-WebRequest -Uri ('https://github.com/' + $Repo + '/releases/latest') -UseBasicParsing -Headers $headers -TimeoutSec 8 -ErrorAction Stop
        $final = ''
        try { $final = [string]$page.BaseResponse.ResponseUri.AbsoluteUri } catch { }
        $tag = ''
        if ($final -match '/releases/tag/([^/?#]+)') { $tag = [Uri]::UnescapeDataString($Matches[1]) }
        if (-not $tag -and [string]$page.Content -match '/releases/tag/([^"''<>/?#]+)') { $tag = [Uri]::UnescapeDataString($Matches[1]) }
        if (-not $tag) { return $null }
        $clean = $tag.Trim().TrimStart('v', 'V')
        if (-not $clean) { return $null }
        $info.ok = $true
        $info.latestVersion = $clean
        $info.name = $clean
        $info.url = if ($final) { $final } else { 'https://github.com/' + $Repo + '/releases/tag/' + $tag }
        if ([string]$page.Content -match '<relative-time[^>]*datetime="([^"]+)"') { $info.publishedAt = [string]$Matches[1] }
        $assetHrefs = [regex]::Matches([string]$page.Content, 'href="([^"]*?/releases/download/[^"#?]+)"')
        foreach ($m in $assetHrefs) {
            $candidate = [System.Net.WebUtility]::HtmlDecode([string]$m.Groups[1].Value)
            if ($candidate.StartsWith('/')) { $candidate = 'https://github.com' + $candidate }
            $leaf = [Uri]::UnescapeDataString(($candidate -split '/')[-1])
            if ($leaf -match '\.zip$' -and $leaf -match 'SweepTweak' -and $leaf -notmatch 'Setup') {
                $info.assetUrl = $candidate
                $info.assetName = $leaf
                break
            }
        }
        if (-not $info.assetUrl) {
            # The release page loads its Assets block lazily from this fragment.
            try {
                $assetPage = Invoke-WebRequest -Uri ('https://github.com/' + $Repo + '/releases/expanded_assets/' + $tag) -UseBasicParsing -Headers $headers -TimeoutSec 8 -ErrorAction Stop
                $fragHrefs = [regex]::Matches([string]$assetPage.Content, 'href="([^"]*?/releases/download/[^"#?]+)"')
                foreach ($m in $fragHrefs) {
                    $candidate = [System.Net.WebUtility]::HtmlDecode([string]$m.Groups[1].Value)
                    if ($candidate.StartsWith('/')) { $candidate = 'https://github.com' + $candidate }
                    $leaf = [Uri]::UnescapeDataString(($candidate -split '/')[-1])
                    if ($leaf -match '\.zip$' -and $leaf -match 'SweepTweak' -and $leaf -notmatch 'Setup') {
                        $info.assetUrl = $candidate
                        $info.assetName = $leaf
                        break
                    }
                }
            } catch { }
        }
        if (-not $info.assetUrl) {
            # Release assets follow a stable name; verify it exists before use.
            $guess = 'https://github.com/{0}/releases/download/{1}/SweepTweak-{2}.zip' -f $Repo, $tag, $clean
            try {
                $h = Invoke-WebRequest -Uri $guess -Method Head -UseBasicParsing -Headers $headers -TimeoutSec 8 -ErrorAction Stop
                if ($h.StatusCode -eq 200) { $info.assetUrl = $guess; $info.assetName = 'SweepTweak-' + $clean + '.zip' }
            } catch { }
        }
        $info.hasUpdate = Test-VersionGreater $info.latestVersion $Current
        return [pscustomobject]$info
    } catch {
        return $null
    }
}

function Get-ReleaseInfo {
    param([string]$Repo)
    $repoName = if ($Repo) { $Repo } else { Get-UpdateRepo }
    $current = [string]$script:Version
    $info = [ordered]@{
        ok = $false
        repo = $repoName
        currentVersion = $current
        latestVersion = ''
        hasUpdate = $false
        url = ''
        name = ''
        publishedAt = ''
        notes = ''
        changelog = ''
        assetUrl = ''
        assetName = ''
        zipUrl = ''
        noReleases = $false
        error = ''
    }
    $info.changelog = Get-LocalChangelog $current
    if (-not $repoName) {
        $info.error = 'repo_not_configured'
        return [pscustomobject]$info
    }
    try { [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12 } catch { }
    $headers = @{ 'User-Agent' = ('SweepTweak/' + $script:Version); 'Accept' = 'application/vnd.github+json' }
    try {
        # Prefer public release pages: no anonymous GitHub API rate limit (403).
        $htmlInfo = Get-ReleaseInfoFallback $repoName $current
        if ($htmlInfo -and $htmlInfo.ok) { return $htmlInfo }
    } catch { }
    $checkError = ''
    $tagError = ''
    $release = $null
    try {
        $release = Invoke-RestMethod -Uri ("https://api.github.com/repos/{0}/releases/latest" -f $repoName) -Headers $headers -TimeoutSec 6 -ErrorAction Stop
    } catch {
        $checkError = $_.Exception.Message
    }
    if ($release) {
        $info.ok = $true
        $info.latestVersion = ([string]$release.tag_name).Trim().TrimStart('v', 'V')
        $info.url = [string]$release.html_url
        $info.name = [string]$release.name
        $info.publishedAt = [string]$release.published_at
        $info.notes = [string]$release.body
        $info.zipUrl = [string]$release.zipball_url
        $assets = @($release.assets)
        if ($assets.Count -gt 0) {
            $zips = @($assets | Where-Object { $_.name -and ([string]$_.name) -match '\.zip$' })
            $pick = @($zips | Where-Object { ([string]$_.name) -match 'SweepTweak' }) | Select-Object -First 1
            if ($null -eq $pick) { $pick = $zips | Select-Object -First 1 }
            if ($null -ne $pick) {
                $info.assetUrl = [string]$pick.browser_download_url
                $info.assetName = [string]$pick.name
            }
        }
        $info.hasUpdate = Test-VersionGreater $info.latestVersion $current
        return [pscustomobject]$info
    }
    try {
        $tags = @(Invoke-RestMethod -Uri ("https://api.github.com/repos/{0}/tags" -f $repoName) -Headers $headers -TimeoutSec 6 -ErrorAction Stop)
        if ($tags.Count -gt 0 -and $null -ne $tags[0] -and $tags[0].name) {
            $latestTag = [string]$tags[0].name
            $info.ok = $true
            $info.latestVersion = $latestTag.Trim().TrimStart('v', 'V')
            $info.name = $latestTag
            $info.url = 'https://github.com/' + $repoName + '/releases'
            $info.hasUpdate = $false
            $info.noReleases = $true
            return [pscustomobject]$info
        }
    } catch {
        $tagError = $_.Exception.Message
    }
    $is404 = (($checkError + ' ' + $tagError) -match '404|Not Found|не найден|Не найден')
    if ($is404) {
        $info.ok = $true
        $info.noReleases = $true
        $info.url = 'https://github.com/' + $repoName + '/releases'
        return [pscustomobject]$info
    }
    try {
        $fallback = Get-ReleaseInfoFallback $repoName $current
        if ($fallback -and $fallback.ok) { return $fallback }
    } catch { }
    $info.error = ($(if ($checkError) { $checkError } else { $tagError }) -replace '\s+$', '')
    return [pscustomobject]$info
}

function Get-ReleaseInfoCached {
    param([string]$Repo, [switch]$Force)
    $repoName = if ($Repo) { $Repo } else { Get-UpdateRepo }
    $key = $repoName + '|' + [string]$script:Version
    $now = Get-Date
    if (-not $Force) {
        $hit = $script:ReleaseInfoCache[$key]
        if ($hit -and ($now - $hit.At).TotalSeconds -lt $script:ReleaseInfoCacheSeconds) { return $hit.Info }
        $miss = $script:ReleaseInfoErrorCache[$key]
        if ($miss -and ($now - $miss.At).TotalSeconds -lt $script:ReleaseInfoErrorSeconds) { return $miss.Info }
    }
    $info = Get-ReleaseInfo $repoName
    if ($info -and $info.ok -and -not $info.noReleases -and (-not $info.hasUpdate -or $info.assetUrl -or $info.zipUrl)) {
        $script:ReleaseInfoCache[$key] = @{ At = Get-Date; Info = $info }
        $script:ReleaseInfoErrorCache.Remove($key)
    } elseif ($info -and -not $info.ok) {
        $script:ReleaseInfoErrorCache[$key] = @{ At = Get-Date; Info = $info }
    }
    return $info
}

function Prepare-DesktopUpdate {
    $repo = Get-UpdateRepo
    $info = Get-ReleaseInfoCached $repo
    if (-not $info.ok) { return @{ ok = $false; error = $(if ($info.error) { $info.error } else { 'update_check_failed' }) } }
    if ($info.noReleases) { return @{ ok = $false; error = 'no_releases' } }
    if (-not $info.hasUpdate) { return @{ ok = $false; error = 'up_to_date'; currentVersion = [string]$script:Version } }
    $downloadUrl = if ($info.assetUrl) { $info.assetUrl } elseif ($info.zipUrl) { $info.zipUrl } else { '' }
    if (-not $downloadUrl) { return @{ ok = $false; error = 'no_update_asset' } }

    $stamp = [guid]::NewGuid().ToString('N').Substring(0, 8)
    $updatesRoot = Join-Path $script:DataDir 'updates'
    $work = Join-Path $updatesRoot ('download-' + $stamp)
    $zip = Join-Path $work 'update.zip'
    $stage = Join-Path $work 'stage'
    [void](New-Item -ItemType Directory -Force -Path $stage -ErrorAction SilentlyContinue)
    try {
        try { [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12 } catch { }
        $headers = @{ 'User-Agent' = ('SweepTweak/' + $script:Version) }
        try {
            Invoke-WebRequest -Uri $downloadUrl -OutFile $zip -Headers $headers -UseBasicParsing -TimeoutSec 120 -ErrorAction Stop
        } catch {
            if ($info.zipUrl -and $downloadUrl -ne $info.zipUrl) {
                Invoke-WebRequest -Uri $info.zipUrl -OutFile $zip -Headers $headers -UseBasicParsing -TimeoutSec 120 -ErrorAction Stop
            } else { throw }
        }
        if (-not (Test-Path -LiteralPath $zip) -or ((Get-Item -LiteralPath $zip).Length -le 0)) { throw 'download failed' }
        Add-Type -AssemblyName System.IO.Compression.FileSystem -ErrorAction SilentlyContinue
        $archive = [IO.Compression.ZipFile]::OpenRead($zip)
        try {
            foreach ($entry in $archive.Entries) {
                if ([IO.Path]::IsPathRooted($entry.FullName) -or $entry.FullName -match '(^|[\\/])\.\.([\\/]|$)') { throw 'unsafe archive entry' }
            }
        } finally { $archive.Dispose() }
        Expand-Archive -LiteralPath $zip -DestinationPath $stage -Force -ErrorAction Stop

        $package = $null
        $candidates = @($stage)
        $candidates += @(Get-ChildItem -LiteralPath $stage -Directory -Force -ErrorAction SilentlyContinue | ForEach-Object { $_.FullName })
        foreach ($candidate in $candidates) {
            if ((Test-Path -LiteralPath (Join-Path $candidate 'SweepTweak.Desktop.exe')) -and
                (Test-Path -LiteralPath (Join-Path $candidate 'runtime\web\server.ps1')) -and
                (Test-Path -LiteralPath (Join-Path $candidate 'runtime\engine\Engine.ps1'))) {
                $package = $candidate
                break
            }
        }
        if (-not $package) { throw 'archive does not contain SweepTweak Desktop files' }

        $stagedVersion = ''
        $stagedEngine = Join-Path $package 'runtime\engine\Engine.ps1'
        $engineText = Get-Content -LiteralPath $stagedEngine -Raw -Encoding UTF8
        if ($engineText -match '\$script:Version\s*=\s*''([^'']+)''') { $stagedVersion = [string]$Matches[1] }
        if (-not $stagedVersion) { throw 'update version not found' }
        $stagedClean = $stagedVersion.Trim().TrimStart('v', 'V')
        $latestClean = ([string]$info.latestVersion).Trim().TrimStart('v', 'V')
        if ($stagedClean -ne $latestClean) { throw ('update version mismatch: archive ' + $stagedClean + ', release ' + $latestClean) }
        if (-not (Test-VersionGreater $stagedClean $script:Version)) { throw 'update is not newer than current version' }

        $pendingDir = Join-Path $updatesRoot ('pending-' + $stamp)
        Move-Item -LiteralPath $package -Destination $pendingDir -Force
        if (-not (Test-Path -LiteralPath (Join-Path $pendingDir 'SweepTweak.Desktop.exe'))) { throw 'update staging failed' }
        $manifestPath = Join-Path $updatesRoot 'pending.json'
        $manifestJson = ([ordered]@{ package = $pendingDir; version = $stagedClean; createdAt = (Get-Date).ToString('o') } | ConvertTo-Json -Compress)
        $manifestTmp = $manifestPath + '.tmp'
        [IO.File]::WriteAllText($manifestTmp, $manifestJson, [Text.UTF8Encoding]::new($false))
        Move-Item -LiteralPath $manifestTmp -Destination $manifestPath -Force
        Get-ChildItem -LiteralPath $updatesRoot -Directory -Filter 'pending-*' -ErrorAction SilentlyContinue |
            Where-Object { $_.FullName -ne $pendingDir } |
            ForEach-Object { try { Remove-Item -LiteralPath $_.FullName -Recurse -Force -ErrorAction SilentlyContinue } catch { } }

        $cacheKey = $repo + '|' + [string]$script:Version
        $script:ReleaseInfoCache.Remove($cacheKey)
        $script:ReleaseInfoErrorCache.Remove($cacheKey)
        return @{ ok = $true; version = $stagedVersion; desktopUpdate = $true; restartRequired = $true; package = $pendingDir }
    } catch {
        return @{ ok = $false; error = $_.Exception.Message }
    } finally {
        try { Remove-Item -LiteralPath $work -Recurse -Force -ErrorAction SilentlyContinue } catch { }
    }
}

function Start-JobRun([string]$Op, $Payload) {
    $jobId = [guid]::NewGuid().ToString('N')
    $state = [hashtable]::Synchronized(@{
            finished = $false
            phase    = 'queued'
            done     = 0
            total    = 0
            current  = ''
            freed    = [long]0
            error    = ''
            items    = $null
            result   = $null
            live     = $null
        })
    $script:Jobs[$jobId] = @{ State = $state; Done = $false; At = Get-Date }

    $jobScript = $null
    $scriptText = @'
param($state, $op, $payload, $engineDir, $dataDir, $appRoot)
$ErrorActionPreference = 'Continue'
$env:SWEEPTWEAK_DATA_DIR = $dataDir
try { Set-Location -LiteralPath $appRoot } catch { }
try {
    . (Join-Path $engineDir 'Engine.ps1')
    . (Join-Path $engineDir 'Tools.ps1')
    Initialize-App
    $state['phase'] = $op

    switch ($op) {
        'scan' {
            $targets = @(Get-Targets)
            if ($payload.ids -and @($payload.ids).Count -gt 0) {
                $targets = @($targets | Where-Object { @($payload.ids) -contains $_.Id })
            }
            $plan = @(Invoke-Scan -Targets $targets -Workers (Get-ScanWorkers))
            $state['result'] = @($plan | ForEach-Object {
                    [pscustomobject]@{ id = $_.Target.Id; bytes = [long]$_.Bytes; found = [int]$_.Found }
                })
            try { ($state['result'] | ConvertTo-Json -Depth 4) | Set-Content -LiteralPath (Join-Path $dataDir 'last-scan.json') -Encoding UTF8 } catch { }
        }
        'clean' {
            $targets = @(Get-Targets)
            if ($payload.ids -and @($payload.ids).Count -gt 0) {
                $targets = @($targets | Where-Object { @($payload.ids) -contains $_.Id })
            }
            $plan = @(Invoke-Scan -Targets $targets -Workers (Get-ScanWorkers))
            $state['total'] = @($plan).Count
            $dryRun = [bool]$payload.dryRun
            $progress = {
                param($row, $index, $totalCount)
                $state['done'] = $index
                $state['total'] = $totalCount
                $state['current'] = $row.Name
                $state['freed'] = [long]$state['freed'] + [long]$row.Freed
                $list = $state['items']
                if ($null -eq $list) { $list = [System.Collections.ArrayList]::Synchronized((New-Object System.Collections.ArrayList)) }
                [void]$list.Add([pscustomobject]@{
                        id = $row.Id; status = $row.Status
                        freed = [long]$row.Freed; freedText = (Format-Bytes $row.Freed)
                        after = [long]$row.After
                    })
                $state['items'] = $list
            }
            $results = @(Invoke-Clean -Plan $plan -DryRun:$dryRun -Progress $progress)
            $report = New-Report -Mode 'web' -Items $results
            if ($dryRun) { $report | Add-Member -NotePropertyName dryRun -NotePropertyValue $true -Force }
            $json = Save-Report -Report $report -Name 'web'
            $html = $null
            try { if ((Get-Settings).reportAfter) { $html = Save-HtmlReport -Report $report } } catch { }
            if ($json) { $report | Add-Member -NotePropertyName reportFile -NotePropertyValue ([IO.Path]::GetFileName($json)) -Force }
            if (-not $dryRun) { Add-History $report }
            if (-not $dryRun -and [long]$report.freed -gt 0 -and (Get-Settings).notify) {
                try { Send-Notification (T 'app.title') ((T 'notify.freed') + ': ' + [string]$report.freedText) } catch { }
            }
            try {
                $cache = @($results | ForEach-Object { [pscustomobject]@{ id = $_.Id; bytes = [long]$_.After; found = 1 } })
                ($cache | ConvertTo-Json -Depth 4) | Set-Content -LiteralPath (Join-Path $dataDir 'last-scan.json') -Encoding UTF8
            } catch { }
            $state['result'] = [pscustomobject]@{
                freed = [long]$report.freed; freedText = [string]$report.freedText
                before = [long]$report.before; beforeText = [string]$report.beforeText
                html = $html; json = $json; dryRun = $dryRun
                freeBytes = [long](Get-FreeBytes)
            }
        }
        'health' { $state['result'] = Get-HealthReport }
        'topfolders' { $state['result'] = @(Get-TopFoldersReport -Top 25) }
        'bigfiles' {
            $min = 1GB
            if ($payload.minGb) { $min = [double]$payload.minGb * 1GB }
            $state['result'] = @(Find-BigFilesReport -MinBytes $min -Max 60)
            try {
                $allowedPaths = @($state['result'] | ForEach-Object { [string]$_.Path })
                ($allowedPaths | ConvertTo-Json -Depth 3) | Set-Content -LiteralPath (Join-Path $dataDir 'bigfiles-allowed.json') -Encoding UTF8
            } catch { }
        }
        'action' {
            $target = Get-TargetById ([string]$payload.actionId)
            if (-not $target) { throw (T 'cli.noTargets') }
            Invoke-Action -Target $target
            $state['result'] = [pscustomobject]@{ ok = $true; action = [string]$payload.actionId }
        }
        'orphans' { $state['result'] = @(Get-OrphanedUninstallers) }
        'drivers' { $state['result'] = @(Get-OrphanedDrivers) }
        'programs' {
            $list = @(Get-InstalledPrograms)
            $state['total'] = $list.Count
            $state['result'] = @($list | ForEach-Object {
                    [pscustomobject]@{
                        id = [string]$_.id
                        name = [string]$_.name
                        publisher = [string]$_.publisher
                        version = [string]$_.version
                        sizeBytes = [long]$_.sizeBytes
                    }
                })
        }
        'speedtest' {
            $state['phase'] = 'speedtest'
            $state['total'] = 4
            $state['done'] = 0
            $state['current'] = 'ping'
            $stageIndex = @{ ping = 1; download = 2; upload = 3; info = 4 }
            $progressCallback = {
                param($stageName, $liveData)
                $stageKey = [string]$stageName
                if ($stageIndex.ContainsKey($stageKey)) {
                    $state['current'] = $stageKey
                    $state['done'] = [int]$stageIndex[$stageKey]
                }
                if ($null -ne $liveData) { $state['live'] = $liveData }
            }
            $state['result'] = Invoke-SpeedTest -Progress $progressCallback
            $state['live'] = $null
            try {
                $speedFile = Join-Path $dataDir 'speedtest.json'
                $speedTmp = $speedFile + '.tmp'
                $speedJson = $state['result'] | ConvertTo-Json -Depth 8 -Compress
                [IO.File]::WriteAllText($speedTmp, $speedJson, [Text.UTF8Encoding]::new($false))
                Move-Item -LiteralPath $speedTmp -Destination $speedFile -Force
            } catch { }
        }
        'av-file' {
            $state['phase'] = 'antivirus'
            $state['current'] = 'av-hash'
            $avProgress = { param($stage) $state['current'] = [string]$stage }
            $state['result'] = Invoke-LocalFileScan -Path ([string]$payload.path) -Progress $avProgress
        }
        'av-folder' {
            $state['phase'] = 'antivirus'
            $state['current'] = 'av-folder'
            $avProgress = { param($stage, $info) $state['current'] = [string]$stage; if ($info) { $state['live'] = $info } }
            $state['result'] = Invoke-LocalFolderScan -Path ([string]$payload.path) -Progress $avProgress
            $state['live'] = $null
        }
        'av-url' {
            $state['phase'] = 'antivirus'
            $state['current'] = 'av-url'
            $avProgress = { param($stage) $state['current'] = [string]$stage }
            $state['result'] = Invoke-LocalUrlScan -Url ([string]$payload.url) -Progress $avProgress
        }
        'uninstall' {
            $all = @(Get-InstalledPrograms)
            $map = @{}
            foreach ($p in $all) { $map[[string]$p.id] = $p }
            $targets = @()
            $seenIds = @{}
            foreach ($rawId in @($payload.ids)) {
                $id = [string]$rawId
                if ($seenIds.ContainsKey($id)) { continue }
                if ($map.ContainsKey($id)) { $seenIds[$id] = $true; $targets += $map[$id] }
            }
            $state['phase'] = 'uninstall'
            $state['total'] = $targets.Count
            $results = @()
            $index = 0
            foreach ($program in $targets) {
                $index++
                $state['done'] = $index - 1
                $state['current'] = [string]$program.name
                $result = Invoke-ProgramUninstall -Program $program
                $results += $result
                $state['done'] = $index
                $itemList = $state['items']
                if ($null -eq $itemList) { $itemList = [System.Collections.ArrayList]::Synchronized((New-Object System.Collections.ArrayList)) }
                [void]$itemList.Add([pscustomobject]@{ id = [string]$program.id; name = [string]$program.name; status = [string]$result.status })
                $state['items'] = $itemList
            }
            $state['result'] = @($results)
        }
        default { throw "Unknown operation: $op" }
    }
}
catch {
    $state['error'] = [string]$_.Exception.Message
}
finally {
    $state['finished'] = $true
}
'@

    $ps = [powershell]::Create()
    [void]$ps.AddScript($scriptText)
    [void]$ps.AddArgument($state)
    [void]$ps.AddArgument($Op)
    [void]$ps.AddArgument($Payload)
    [void]$ps.AddArgument($script:EngineDir)
    [void]$ps.AddArgument($script:DataDir)
    [void]$ps.AddArgument($script:Root)
    $handle = $ps.BeginInvoke()
    $script:Jobs[$jobId].PS = $ps
    $script:Jobs[$jobId].Handle = $handle
    return $jobId
}

function Read-Request($Client) {
    $stream = $Client.GetStream()
    $stream.ReadTimeout = 5000
    $deadline = [DateTime]::UtcNow.AddSeconds(10)
    $maxHeaderBytes = 65536
    $maxBodyBytes = 1048576
    $buffer = New-Object byte[] 65536
    $memory = New-Object System.IO.MemoryStream
    $headerEnd = -1
    while ($headerEnd -lt 0) {
        if ($memory.Length -ge $maxHeaderBytes -or [DateTime]::UtcNow -gt $deadline) { return $null }
        $read = $stream.Read($buffer, 0, $buffer.Length)
        if ($read -le 0) { return $null }
        $memory.Write($buffer, 0, $read)
        $bytes = $memory.ToArray()
        $text = [Text.Encoding]::ASCII.GetString($bytes)
        $headerEnd = $text.IndexOf("`r`n`r`n")
    }
    $all = $memory.ToArray()
    $text = [Text.Encoding]::ASCII.GetString($all)
    $idx = $text.IndexOf("`r`n`r`n")
    $head = $text.Substring(0, $idx)
    $bodyBytes = $all.Length - ($idx + 4)
    $lines = $head -split "`r`n"
    $requestLine = $lines[0] -split ' '
    $method = $requestLine[0]
    $path = $requestLine[1]
    $headers = @{}
    for ($i = 1; $i -lt $lines.Length; $i++) {
        $colon = $lines[$i].IndexOf(':')
        if ($colon -gt 0) { $headers[$lines[$i].Substring(0, $colon).Trim().ToLowerInvariant()] = $lines[$i].Substring($colon + 1).Trim() }
    }
    $contentLength = 0
    if ($headers.ContainsKey('transfer-encoding')) {
        try { Write-Text $stream 'Length required' 411 } catch { }
        return $null
    }
    if ($headers.ContainsKey('content-length')) {
        $parsedLength = [long]0
        if (-not [long]::TryParse([string]$headers['content-length'], [ref]$parsedLength) -or $parsedLength -lt 0 -or $parsedLength -gt $maxBodyBytes) { return $null }
        $contentLength = [int]$parsedLength
    }
    $body = New-Object byte[] $contentLength
    $copied = [Math]::Min($bodyBytes, $contentLength)
    if ($copied -gt 0) { [Array]::Copy($all, $idx + 4, $body, 0, $copied) }
    $remaining = $contentLength - $copied
    $offset = $copied
    while ($remaining -gt 0) {
        if ([DateTime]::UtcNow -gt $deadline) { return $null }
        $read = $stream.Read($body, $offset, $remaining)
        if ($read -le 0) { break }
        $offset += $read
        $remaining -= $read
    }
    if ($remaining -gt 0) { return $null }
    return [pscustomobject]@{
        Stream = $stream
        Method = $method
        Path   = $path
        Headers = $headers
        Body   = [Text.Encoding]::UTF8.GetString($body)
    }
}

function Get-JobState([string]$Id) {
    if (-not $script:Jobs.ContainsKey($Id)) { return $null }
    $job = $script:Jobs[$Id]
    $state = $job.State
    $items = $null
    if ($null -ne $state['items']) {
        try { $items = @($state['items'].ToArray()) } catch { $items = @($state['items']) }
    }
    if ($state['finished'] -and $job.PS) {
        try { $job.PS.Dispose() } catch { }
        $job.PS = $null
    }
    return [pscustomobject]@{
        id       = $Id
        finished = [bool]$state['finished']
        phase    = [string]$state['phase']
        done     = [int]$state['done']
        total    = [int]$state['total']
        current  = [string]$state['current']
        freed    = [long]$state['freed']
        freedText = Format-Bytes ([long]$state['freed'])
        error    = [string]$state['error']
        items    = $items
        result   = $state['result']
        live     = $state['live']
    }
}

function Remove-OldJobs {
    foreach ($key in @($script:Jobs.Keys)) {
        $job = $script:Jobs[$key]
        if ($job -and $job.State -and $job.State['finished'] -and ((Get-Date) - $job.At).TotalMinutes -gt 15) {
            try { if ($job.PS) { $job.PS.Dispose() } } catch { }
            $script:Jobs.Remove($key)
        }
    }
}

function Stop-AllJobs {
    foreach ($key in @($script:Jobs.Keys)) {
        $job = $script:Jobs[$key]
        try { if ($job.PS) { $job.PS.Stop(); $job.PS.Dispose() } } catch { }
    }
    $script:Jobs = @{}
}

# ------------------------------------------------------------------
#  Обработка запросов
# ------------------------------------------------------------------
function Handle-Request($Request) {
    try { return (Handle-RequestCore $Request) }
    catch {
        Write-Log ("Ошибка обработчика запроса: " + $_.Exception.Message) -Level Warn
        if ($Request -and $Request.Stream) {
            try { Write-Json $Request.Stream @{ ok = $false; error = 'internal_error' } 500 } catch { }
        }
        return $false
    }
}

function Handle-RequestCore($Request) {
    $stream = $Request.Stream
    $method = $Request.Method
    $path = $Request.Path
    $queryIndex = $path.IndexOf('?')
    $query = ''
    if ($queryIndex -ge 0) { $query = $path.Substring($queryIndex + 1); $path = $path.Substring(0, $queryIndex) }
    $path = [Uri]::UnescapeDataString($path)
    # Route checks below are case-insensitive in PowerShell, so normalize the
    # path once instead of letting /API/... bypass the $isApi auth branch.
    $path = $path.ToLowerInvariant()

    $hostHeader = ''
    if ($Request.Headers.ContainsKey('host')) { $hostHeader = [string]$Request.Headers['host'] }
    if ($hostHeader -and ($hostHeader -notmatch '^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$')) {
        Write-Text $stream 'Forbidden' 403
        return $false
    }
    $originHeader = ''
    if ($Request.Headers.ContainsKey('origin')) { $originHeader = [string]$Request.Headers['origin'] }
    if ($originHeader -and ($originHeader -notmatch '^https?://(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$')) {
        Write-Text $stream 'Forbidden' 403
        return $false
    }

    $isApi = $path.StartsWith('/api/')
    if ($isApi) {
        $token = ''
        if ($Request.Headers.ContainsKey('x-token')) { $token = $Request.Headers['x-token'] }
        if ($token -ne $script:Token) { Write-Json $stream @{ error = 'unauthorized' } 401; return $false }
        if (-not (Test-Admin) -and $path -ne '/api/quit') {
            Write-Json $stream @{ ok = $false; error = 'admin_required' } 403
            return $false
        }
    }

    if ($method -eq 'GET' -and ($path -eq '/' -or $path -eq '/index.html')) {
        $queryToken = ''
        if ($query -match '(?:^|&)token=([^&]+)') { $queryToken = [Uri]::UnescapeDataString($Matches[1]) }
        if ($queryToken -ne $script:Token) { Write-Text $stream 'Forbidden' 403; return $false }
        $index = Join-Path $script:WebDir 'index.html'
        if (-not (Test-Path -LiteralPath $index)) { Write-Text $stream 'index.html not found' 404; return $false }
        $html = [IO.File]::ReadAllText($index, [Text.Encoding]::UTF8)
        $pageSettings = Get-Settings
        $pageTheme = [string]$pageSettings.theme
        $pageStyle = [string]$pageSettings.style
        $pageLite = if ($pageSettings.lite) { '1' } else { '0' }
        $pageAdmin = if (Test-Admin) { 'true' } else { 'false' }
        $html = $html.Replace('__TOKEN__', $script:Token).Replace('__LANG__', $script:Language).Replace('__VERSION__', $script:Version).Replace('__THEME__', $pageTheme).Replace('__STYLE__', $pageStyle).Replace('__LITE__', $pageLite).Replace('__ADMIN__', $pageAdmin)
        Write-Text $stream $html 200 'text/html; charset=utf-8'
        return $false
    }

    if ($method -eq 'GET' -and $path -in @('/app.css', '/redesign.css', '/fx.css', '/app.js', '/optimize-data.js', '/theme.js', '/favicon.svg', '/favicon.ico', '/i18n/ru.js', '/i18n/en.js')) {
        $file = Join-Path $script:WebDir $path.TrimStart('/')
        if (-not (Test-Path -LiteralPath $file)) { Write-Text $stream 'not found' 404; return $false }
        Write-Response $stream 200 (Get-Mime $file) ([IO.File]::ReadAllBytes($file))
        return $false
    }

    if ($method -eq 'GET' -and $path -eq '/api/state') {
        $settings = Get-Settings
        $driveList = @(Get-DriveListForClient)
        $cachedSizes = @{}
        $cacheFile = Join-Path $script:DataDir 'last-scan.json'
        if (Test-Path -LiteralPath $cacheFile) {
            try {
                $parsedRows = Get-Content -LiteralPath $cacheFile -Raw -Encoding UTF8 | ConvertFrom-Json
                if ($null -ne $parsedRows) {
                    foreach ($row in $parsedRows) {
                        $cachedSizes[[string]$row.id] = [long]$row.bytes
                    }
                }
            }
            catch { }
        }
        Write-Json $stream @{
            version   = $script:Version
            admin     = (Test-Admin)
            lang      = $script:Language
            theme     = [string]$settings.theme
            style     = [string]$settings.style
            lite      = [bool]$settings.lite
            updateSkip = [string]$settings.updateSkip
            scanMode  = [string]$settings.scanMode
            notify    = [bool]$settings.notify
            reportAfter = [bool]$settings.reportAfter
            dataDir   = $script:DataDir
            freeBytes = [long](Get-FreeBytes)
            targets   = @(Get-CatalogForClient)
            sizes     = $cachedSizes
            drives    = $driveList
            systemDrive = $env:SystemDrive
            history   = @(Get-HistorySummary | Select-Object -Last 30)
            historyTotal = (Get-HistoryTotals)
            lastSeenVersion = [string]$settings.lastSeenVersion
        }
        return $false
    }

    if ($method -eq 'POST' -and $path -eq '/api/scan') {
        $payload = $Request.Body | ConvertFrom-Json
        $targets = @(Get-Targets)
        if ($payload.ids -and @($payload.ids).Count -gt 0) {
            $targets = @($targets | Where-Object { @($payload.ids) -contains $_.Id })
        }
        $plan = @(Invoke-Scan -Targets $targets -Workers (Get-ScanWorkers))
        $result = @($plan | ForEach-Object { [pscustomobject]@{ id = $_.Target.Id; bytes = [long]$_.Bytes; found = [int]$_.Found } })
        try { ($result | ConvertTo-Json -Depth 4) | Set-Content -LiteralPath (Join-Path $script:DataDir 'last-scan.json') -Encoding UTF8 } catch { }
        $sizes = @{}
        foreach ($row in $result) { $sizes[$row.id] = $row.bytes }
        Write-Json $stream @{ sizes = $sizes }
        return $false
    }

    if ($method -eq 'POST' -and $path -eq '/api/job') {
        $payload = $null
        try { $payload = $Request.Body | ConvertFrom-Json } catch { $payload = $null }
        if (-not $payload) { Write-Json $stream @{ error = 'bad payload' } 400; return $false }
        $op = [string]$payload.op
        $id = Start-JobRun $op $payload
        Write-Json $stream @{ id = $id }
        return $false
    }

    if ($method -eq 'GET' -and $path -like '/api/job/*') {
        $id = $path.Substring('/api/job/'.Length)
        $job = Get-JobState $id
        if (-not $job) { Write-Json $stream @{ error = 'not found' } 404; return $false }
        Write-Json $stream $job
        return $false
    }

    if ($method -eq 'POST' -and $path -eq '/api/whats-new-seen') {
        $payload = $Request.Body | ConvertFrom-Json
        $ver = [string]$payload.version
        if (-not $ver) { Write-Json $stream @{ ok = $false; error = 'version required' } 400; return $false }
        if ($ver -ne [string]$script:Version) { Write-Json $stream @{ ok = $false; error = 'version mismatch' } 400; return $false }
        if (-not (Set-Setting 'lastSeenVersion' $ver)) { Write-Json $stream @{ ok = $false; error = 'settings_save_failed' } 500; return $false }
        Write-Json $stream @{ ok = $true; version = $ver }
        return $false
    }

    if ($method -eq 'POST' -and $path -eq '/api/settings') {
        $payload = $Request.Body | ConvertFrom-Json
        $saveOk = $true
        if ($payload.PSObject.Properties['language']) {
            $lv = [string]$payload.language
            if (@('ru', 'en') -ccontains $lv) { if (-not (Set-Setting 'language' $lv)) { $saveOk = $false } }
        }
        if ($payload.PSObject.Properties['scanMode']) {
            $mv = [string]$payload.scanMode
            if (@('fast', 'thorough') -ccontains $mv) { if (-not (Set-Setting 'scanMode' $mv)) { $saveOk = $false } }
        }
        if ($payload.PSObject.Properties['updateSkip']) {
            if (-not (Set-Setting 'updateSkip' ([string]$payload.updateSkip))) { $saveOk = $false }
        }
        if ($payload.PSObject.Properties['theme']) {
            $tv = [string]$payload.theme
            if (@('auto', 'light', 'dark') -ccontains $tv) { if (-not (Set-Setting 'theme' $tv)) { $saveOk = $false } }
        }
        if ($payload.PSObject.Properties['style']) {
            $sv = [string]$payload.style
            if (@('aurora', 'graphite') -ccontains $sv) { if (-not (Set-Setting 'style' $sv)) { $saveOk = $false } }
        }
        foreach ($name in @('notify', 'reportAfter', 'lite')) {
            if ($payload.PSObject.Properties[$name]) { if (-not (Set-Setting $name ([bool]$payload.$name))) { $saveOk = $false } }
        }
        if (-not $saveOk) { Write-Json $stream @{ ok = $false; error = 'settings_save_failed' } 500; return $false }
        $script:CatalogCache.At = [datetime]::MinValue
        Write-Json $stream @{ ok = $true; lang = $script:Language }
        return $false
    }

    if ($method -eq 'POST' -and $path -eq '/api/open') {
        $payload = $Request.Body | ConvertFrom-Json
        $target = [string]$payload.path
        $targetId = [string]$payload.targetId
        $ok = $false
        $opened = ''
        if ($targetId) {
            $t = Get-TargetById $targetId
            if ($t) {
                $resolved = @(Resolve-TargetPaths $t)
                if ($resolved.Count -gt 0) {
                    $first = [string]$resolved[0]
                    $candidate = $first
                    try {
                        if (-not ([IO.File]::GetAttributes((Convert-LongPath $first)) -band [IO.FileAttributes]::Directory)) {
                            $candidate = [IO.Path]::GetDirectoryName($first)
                        }
                    }
                    catch { }
                    if ($candidate -and (Test-PathExists $candidate)) { $ok = Open-PathSafe $candidate; $opened = $candidate }
                }
            }
        }
        elseif ($target -eq 'data') { $ok = Open-PathSafe $script:DataDir }
        elseif ($target -eq 'reports') { $ok = Open-PathSafe (Join-Path $script:DataDir 'reports') }
        elseif ($target -eq 'last-report') {
            $last = Get-ChildItem -LiteralPath (Join-Path $script:DataDir 'reports') -Filter '*.html' -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1
            if ($last) { $ok = Open-PathSafe $last.FullName; $opened = $last.FullName }
        }
        elseif ($target) {
            try {
                $dataRoot = [IO.Path]::GetFullPath($script:DataDir).TrimEnd('\')
                $candidate = [IO.Path]::GetFullPath($target)
                if ($candidate.StartsWith($dataRoot + '\', [StringComparison]::OrdinalIgnoreCase) -and (Test-PathExists $candidate)) {
                    $ok = Open-PathSafe $candidate
                    $opened = $candidate
                }
            } catch { }
        }
        Write-Json $stream @{ ok = $ok; path = $opened }
        return $false
    }

    if ($method -eq 'POST' -and $path -eq '/api/shortcuts') {
        $created = @(New-AppShortcuts)
        $ok = ($created.Count -ge 2)
        Write-Json $stream @{ ok = $ok; created = $created }
        return $false
    }

    if ($method -eq 'POST' -and $path -eq '/api/delete-files') {
        $payload = $Request.Body | ConvertFrom-Json
        try { Add-Type -AssemblyName Microsoft.VisualBasic -ErrorAction SilentlyContinue } catch { }
        $allowedFile = Join-Path $script:DataDir 'bigfiles-allowed.json'
        $allowed = @{}
        if (Test-Path -LiteralPath $allowedFile) {
            try {
                $parsedAllowed = @(Get-Content -LiteralPath $allowedFile -Raw -Encoding UTF8 | ConvertFrom-Json)
                foreach ($p in $parsedAllowed) {
                    try { $allowed[[IO.Path]::GetFullPath([string]$p)] = $true } catch { }
                }
            } catch { }
        }
        $deleted = 0
        $skipped = 0
        $freed = [long]0
        foreach ($item in @($payload.files)) {
            try {
                $full = [IO.Path]::GetFullPath([string]$item.path)
                if (-not $allowed.ContainsKey($full)) { $skipped++; continue }
                if (-not (Test-Path -LiteralPath $full -PathType Leaf)) { $skipped++; continue }
                $actualSize = [long](Get-Item -LiteralPath $full -ErrorAction Stop).Length
                [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($full, 'OnlyErrorDialogs', 'SendToRecycleBin')
                $deleted++
                $freed += $actualSize
                $allowed.Remove($full)
            }
            catch { Write-Log ("Не удалось удалить: " + [string]$item.path) -Level Warn; $skipped++ }
        }
        try {
            $remaining = @($allowed.Keys)
            ($remaining | ConvertTo-Json -Depth 3) | Set-Content -LiteralPath $allowedFile -Encoding UTF8
        } catch { }
        Write-Json $stream @{ ok = ($deleted -gt 0); deleted = $deleted; skipped = $skipped; freed = $freed; freedText = (Format-Bytes $freed) }
        return $false
    }

    if ($method -eq 'GET' -and $path -eq '/api/browsers') {
        $names = @('chrome', 'msedge', 'firefox', 'opera', 'brave', 'vivaldi', 'browser', 'yandex')
        $running = @(Get-Process -ErrorAction SilentlyContinue | Where-Object { $names -contains $_.ProcessName.ToLower() } | Select-Object -ExpandProperty ProcessName -Unique)
        Write-Json $stream @{ running = $running }
        return $false
    }

    if ($method -eq 'GET' -and $path -eq '/api/pc') {
        try { Write-Json $stream (Get-PcProfile) }
        catch { Write-Json $stream @{ error = 'pc_profile_unavailable' } 500 }
        return $false
    }

    if ($method -eq 'GET' -and $path -eq '/api/speedtest') {
        $speedFile = Join-Path $script:DataDir 'speedtest.json'
        $savedSpeed = $null
        if (Test-Path -LiteralPath $speedFile) {
            try { $savedSpeed = (Get-Content -LiteralPath $speedFile -Raw -Encoding UTF8) | ConvertFrom-Json } catch { $savedSpeed = $null }
        }
        Write-Json $stream @{ ok = $true; result = $savedSpeed }
        return $false
    }

    if ($method -eq 'GET' -and $path -eq '/api/antivirus') {
        try { Write-Json $stream (Get-AntivirusEngineStatus) }
        catch { Write-Json $stream @{ ok = $false; error = 'antivirus_status_failed' } 500 }
        return $false
    }

    if ($method -eq 'GET' -and $path -eq '/api/about') {
        $uptime = [int]((Get-Date) - $script:StartedAt).TotalSeconds
        Write-Json $stream @{
            version    = $script:Version
            dataDir    = $script:DataDir
            logsDir    = (Join-Path $script:DataDir 'logs')
            reportsDir = (Join-Path $script:DataDir 'reports')
            startedAt  = $script:StartedAt.ToString('yyyy-MM-dd HH:mm:ss')
            uptimeSec  = $uptime
            host       = $env:COMPUTERNAME
            os         = [System.Environment]::OSVersion.VersionString
            ps         = $PSVersionTable.PSVersion.ToString()
            admin      = (Test-Admin)
        }
        return $false
    }

    if ($method -eq 'GET' -and $path -eq '/api/optimize') {
        Write-Json $stream (Get-OptimizationState)
        return $false
    }

    if ($method -eq 'POST' -and ($path -eq '/api/optimize/apply' -or $path -eq '/api/optimize/revert')) {
        $payload = $Request.Body | ConvertFrom-Json
        $oid = [string]$payload.id
        if ($oid -notmatch '^[a-z0-9-]{1,40}$') { Write-Json $stream @{ ok = $false; error = 'invalid_tweak_id' } 400; return $false }
        if ($path -eq '/api/optimize/apply') { $result = Invoke-OptimizationApply $oid }
        else { $result = Invoke-OptimizationRevert $oid }
        if (-not $result.ok) { Write-Json $stream $result 400; return $false }
        Write-Json $stream $result
        return $false
    }

    if ($method -eq 'POST' -and $path -eq '/api/optimize/apply-many') {
        $payload = $Request.Body | ConvertFrom-Json
        $ids = @($payload.ids | ForEach-Object { [string]$_ })
        if ($ids.Count -lt 1 -or $ids.Count -gt 200) { Write-Json $stream @{ ok = $false; error = 'invalid_tweak_list' } 400; return $false }
        foreach ($tid in $ids) {
            if ($tid -notmatch '^[a-z0-9-]{1,40}$') { Write-Json $stream @{ ok = $false; error = 'invalid_tweak_id' } 400; return $false }
        }
        Write-Json $stream (Invoke-OptimizationApplyMany $ids)
        return $false
    }

    if ($method -eq 'POST' -and $path -eq '/api/optimize/reboot') {
        try {
            Start-Process -FilePath (Join-Path $env:SystemRoot 'System32\shutdown.exe') -ArgumentList '/r','/t','3' -WindowStyle Hidden | Out-Null
            Write-Json $stream @{ ok = $true; delaySec = 3 }
        } catch {
            Write-Json $stream @{ ok = $false; error = $_.Exception.Message } 500
        }
        return $false
    }

    if ($method -eq 'GET' -and $path -eq '/api/optimize/snapshots') {
        Write-Json $stream @{ ok = $true; snapshots = @(Get-OptimizationSnapshots) }
        return $false
    }

    if ($method -eq 'POST' -and $path -eq '/api/optimize/snapshots/create') {
        $payload = $Request.Body | ConvertFrom-Json
        $snapName = ''
        if ($null -ne $payload) { $snapName = [string]$payload.name }
        $result = New-OptimizationSnapshot $snapName
        if (-not $result.ok) { Write-Json $stream $result 400; return $false }
        Write-Json $stream $result
        return $false
    }

    if ($method -eq 'POST' -and ($path -eq '/api/optimize/snapshots/restore' -or $path -eq '/api/optimize/snapshots/delete')) {
        $payload = $Request.Body | ConvertFrom-Json
        $sid = [string]$payload.id
        if ($sid -notmatch '^[a-f0-9]{32}$') { Write-Json $stream @{ ok = $false; error = 'invalid_snapshot_id' } 400; return $false }
        if ($path -eq '/api/optimize/snapshots/restore') { $result = Restore-OptimizationSnapshot $sid }
        else { $result = Remove-OptimizationSnapshot $sid }
        if (-not $result.ok) { Write-Json $stream $result 400; return $false }
        Write-Json $stream $result
        return $false
    }

    if ($method -eq 'GET' -and $path -eq '/api/logs') {
        $logsDir = Join-Path $script:DataDir 'logs'
        $lines = @()
        $file = ''
        if (Test-Path -LiteralPath $logsDir) {
            $latest = Get-ChildItem -LiteralPath $logsDir -Filter 'sweeptweak-*.log' -File -ErrorAction SilentlyContinue |
                Sort-Object LastWriteTime -Descending | Select-Object -First 1
            if ($latest) {
                $file = $latest.FullName
                try {
                    $fs = [IO.File]::Open($file, 'Open', 'Read', 'ReadWrite')
                    try {
                        $len = $fs.Length
                        $take = [int][Math]::Min(262144, $len)
                        [void]$fs.Seek($len - $take, 'Begin')
                        $buf = New-Object byte[] $take
                        $read = 0
                        while ($read -lt $take) {
                            $n = $fs.Read($buf, $read, $take - $read)
                            if ($n -le 0) { break }
                            $read += $n
                        }
                        $text = [Text.Encoding]::UTF8.GetString($buf, 0, $read)
                        $lines = @($text -split "`r?`n" | Where-Object { $_ -ne '' } | Select-Object -Last 250)
                    }
                    finally { $fs.Close() }
                }
                catch { $lines = @() }
            }
        }
        Write-Json $stream @{ file = $file; count = $lines.Count; lines = $lines }
        return $false
    }

    if ($method -eq 'GET' -and $path -eq '/api/report') {
        $name = ''
        if ($query -match '(?:^|&)name=([^&]+)') { $name = [Uri]::UnescapeDataString($Matches[1]) }
        if ($name -notmatch '^[a-zA-Z0-9][a-zA-Z0-9._-]{0,150}$') { Write-Json $stream @{ error = 'invalid report name' } 400; return $false }
        $reportsDir = Join-Path $script:DataDir 'reports'
        $file = Join-Path $reportsDir $name
        $full = [IO.Path]::GetFullPath($file)
        if (-not $full.StartsWith([IO.Path]::GetFullPath($reportsDir), [StringComparison]::OrdinalIgnoreCase) -or
            -not (Test-Path -LiteralPath $full -PathType Leaf)) {
            Write-Json $stream @{ error = 'report not found' } 404; return $false
        }
        try {
            $report = Get-Content -LiteralPath $full -Raw -Encoding UTF8 | ConvertFrom-Json
            Write-Json $stream $report
        } catch { Write-Json $stream @{ error = $_.Exception.Message } 500 }
        return $false
    }

    if ($method -eq 'POST' -and $path -eq '/api/export-csv') {
        $rows = @()
        $cacheFile = Join-Path $script:DataDir 'last-scan.json'
        if (Test-Path -LiteralPath $cacheFile) {
            try {
                $parsed = Get-Content -LiteralPath $cacheFile -Raw -Encoding UTF8 | ConvertFrom-Json
                foreach ($row in $parsed) {
                    $target = Get-TargetById ([string]$row.id)
                    $name = if ($target) { Get-TargetName $target } else { [string]$row.id }
                    $group = if ($target) { Get-GroupName $target.Group } else { '' }
                    $rows += [pscustomobject]@{
                        Id = [string]$row.id; Group = $group; Name = $name
                        Bytes = [long]$row.bytes; SizeText = (Format-Bytes ([long]$row.bytes)); Status = 'scan'
                    }
                }
            }
            catch { }
        }
        $path = Join-Path (Join-Path $script:DataDir 'reports') ('sizes-{0}.csv' -f (Get-Date -Format 'yyyyMMdd-HHmmss'))
        try {
            $rows | Export-Csv -LiteralPath $path -NoTypeInformation -Encoding UTF8
            Write-Json $stream @{ ok = $true; path = $path }
        }
        catch { Write-Json $stream @{ ok = $false; error = $_.Exception.Message } }
        return $false
    }
    if ($method -eq 'POST' -and $path -eq '/api/quit') {
        Write-Json $stream @{ ok = $true }
        return $true
    }

    if ($method -eq 'GET' -and $path -eq '/api/update-check') {
        $freshCheck = $query -match '(?:^|&)(?:fresh|force)=1'
        $info = if ($freshCheck) { Get-ReleaseInfoCached (Get-UpdateRepo) -Force } else { Get-ReleaseInfoCached (Get-UpdateRepo) }
        Write-Json $stream $info
        return $false
    }

    if ($method -eq 'POST' -and $path -eq '/api/update-install') {
        Write-Json $stream (Prepare-DesktopUpdate)
        return $false
    }

    Write-Json $stream @{ error = 'not found' } 404
    return $false
}

# ------------------------------------------------------------------
#  Один экземпляр сервера на каталог данных
# ------------------------------------------------------------------
function Get-InstanceMutexName {
    try {
        $sha = [System.Security.Cryptography.SHA1]::Create()
        try {
            $bytes = $sha.ComputeHash([Text.Encoding]::UTF8.GetBytes(([IO.Path]::GetFullPath($script:DataDir)).ToLowerInvariant()))
            $hash = ([System.BitConverter]::ToString($bytes) -replace '-', '').Substring(0, 16)
            return 'Local\SweepTweak-' + $hash
        }
        finally { $sha.Dispose() }
    }
    catch { return 'Local\SweepTweak' }
}

function Get-RuntimeInfo {
    try {
        if (-not (Test-Path -LiteralPath $script:RuntimePath -PathType Leaf)) { return $null }
        $raw = Get-Content -LiteralPath $script:RuntimePath -Raw -Encoding UTF8
        if (-not $raw) { return $null }
        return ($raw | ConvertFrom-Json)
    }
    catch { return $null }
}

function Test-RunningInstance {
    param($Info)
    if (-not $Info) { return $false }
    $procId = 0
    if (-not [int]::TryParse([string]$Info.pid, [ref]$procId)) { return $false }
    if ($procId -le 0 -or $procId -eq $PID) { return $false }
    try {
        $proc = Get-Process -Id $procId -ErrorAction Stop
        if ($Info.processStart) {
            if ([string]$proc.StartTime.ToFileTimeUtc() -ne [string]$Info.processStart) { return $false }
        }
        $existingUrl = [string]$Info.url
        if ($existingUrl -notmatch '^http://127\.0\.0\.1:\d+/\?token=[0-9a-f]+$') { return $false }
        return $true
    }
    catch { return $false }
}

function Save-RuntimeInfo {
    param([string]$Url, [int]$Port)
    try {
        $startTime = ''
        try { $startTime = [string](Get-Process -Id $PID).StartTime.ToFileTimeUtc() } catch { }
        $info = [ordered]@{
            pid = $PID
            processStart = $startTime
            port = $Port
            token = $script:Token
            url = $Url
            startedAt = (Get-Date).ToString('o')
        }
        $json = $info | ConvertTo-Json -Compress
        $tmp = $script:RuntimePath + '.tmp'
        [IO.File]::WriteAllText($tmp, $json, [Text.UTF8Encoding]::new($false))
        Move-Item -LiteralPath $tmp -Destination $script:RuntimePath -Force
        $script:OwnsRuntime = $true
    }
    catch {
        if ($env:SWEEPTWEAK_DESKTOP) { Write-Host ("  [desktop] runtime save failed: " + $_.Exception.Message) }
    }
}

function Remove-OwnRuntime {
    try {
        $info = Get-RuntimeInfo
        if (-not $info) { return }
        if ([string]$info.pid -ne [string]$PID) { return }
        Remove-Item -LiteralPath $script:RuntimePath -Force -ErrorAction SilentlyContinue
    }
    catch { }
}

function Stop-LegacyInstances {
    if ($env:SWEEPTWEAK_DATA_DIR -or $env:LC_DATA_DIR -or $env:PCC_DATA_DIR) { return }
    try {
        $serverPath = [IO.Path]::GetFullPath((Join-Path $script:WebDir 'server.ps1'))
        $procs = Get-CimInstance Win32_Process -Filter "Name = 'powershell.exe'" -ErrorAction SilentlyContinue
        foreach ($proc in @($procs)) {
            $procId = [int]$proc.ProcessId
            if ($procId -eq $PID) { continue }
            $cmd = [string]$proc.CommandLine
            if (-not $cmd) { continue }
            if ($cmd.IndexOf($serverPath, [StringComparison]::OrdinalIgnoreCase) -lt 0) { continue }
            try { Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue } catch { }
        }
    }
    catch { }
}

# ------------------------------------------------------------------
#  Запуск
# ------------------------------------------------------------------
$instanceMutex = $null
$instanceMutexHeld = $false
$existingInstance = $null
$listener = $null
$script:OwnsRuntime = $false

try {
    try {
        $instanceMutex = New-Object System.Threading.Mutex($false, (Get-InstanceMutexName))
        try { $instanceMutexHeld = $instanceMutex.WaitOne(15000) }
        catch [System.Threading.AbandonedMutexException] { $instanceMutexHeld = $true }
    }
    catch {
        $instanceMutex = $null
        $instanceMutexHeld = $false
    }

    if (-not $Restart) {
        $runtimeInfo = Get-RuntimeInfo
        if (Test-RunningInstance $runtimeInfo) { $existingInstance = $runtimeInfo }
    }

    if ($existingInstance) {
        $existingUrl = [string]$existingInstance.url
        $existingSafeUrl = $existingUrl -replace '(?i)\?token=[^&]+', ''
        Write-Host ''
        Write-Host '  SweepTweak уже запущен.' -ForegroundColor DarkGray
        Write-Host ("  Адрес: {0}" -f $existingSafeUrl) -ForegroundColor White
        Write-Host ''
        Write-Host '  Это локальный сервер SweepTweak Desktop.' -ForegroundColor DarkGray
    }
    else {
        if ($instanceMutexHeld -and -not $Restart) { Stop-LegacyInstances }

        $listener = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Loopback, $Port)
        $listener.Start()
        $actualPort = $listener.LocalEndpoint.Port
        $url = "http://127.0.0.1:$actualPort/?token=$($script:Token)"
        $displayUrl = "http://127.0.0.1:$actualPort/"
        Save-RuntimeInfo -Url $url -Port $actualPort
        if ($env:SWEEPTWEAK_DESKTOP) {
            Write-Host ("  [desktop] dataDir={0}; runtimePath={1}; runtimeExists={2}; env={3}" -f $script:DataDir, $script:RuntimePath, (Test-Path -LiteralPath $script:RuntimePath), $env:SWEEPTWEAK_DATA_DIR)
        }
        if ($instanceMutexHeld) {
            try { $instanceMutex.ReleaseMutex() } catch { }
            $instanceMutexHeld = $false
        }

        Write-Host ''
        Write-Host '  SweepTweak — локальный сервер запущен' -ForegroundColor Cyan
        Write-Host ("  Адрес: {0}" -f $displayUrl) -ForegroundColor White
        Write-Host '  Остановить: закройте окно SweepTweak Desktop.' -ForegroundColor DarkGray
        Write-Host ''

        # The public 1.1.1 updater copied the desktop release next to its old
        # root and restarted this top-level web\server.ps1 with -Restart. It has
        # no way to open the new window itself, so do it here. The desktop
        # wrapper starts its server from runtime\web and sets
        # SWEEPTWEAK_DESKTOP, which keeps that normal path out of this branch.
        if ($Restart -and -not $env:SWEEPTWEAK_DESKTOP) {
            $legacyDesktop = Join-Path $script:Root 'SweepTweak.Desktop.exe'
            if ((Test-Path -LiteralPath $legacyDesktop) -and
                (Test-Path -LiteralPath (Join-Path $script:Root 'runtime\web\server.ps1'))) {
                try {
                    Start-Sleep -Milliseconds 200
                    Start-Process -FilePath $legacyDesktop -WorkingDirectory $script:Root | Out-Null
                    Write-Host '  Запускаю окно SweepTweak Desktop...' -ForegroundColor DarkGray
                } catch { }
            }
        }

        try {
            while (-not $script:Stopping) {
                $client = $listener.AcceptTcpClient()
                try {
                    $request = Read-Request $client
                    if ($request) {
                        $stop = Handle-Request $request
                        if ($stop) { $script:Stopping = $true }
                    }
                }
                catch {
                    Write-Log ("HTTP ошибка: " + $_.Exception.Message) -Level Warn
                }
                finally {
                    try { $client.Close() } catch { }
                }
                try { Remove-OldJobs } catch { }
            }
        }
        finally {
            Stop-AllJobs
            try { if ($listener) { $listener.Stop() } } catch { }
            Write-Host '  Сервер остановлен.' -ForegroundColor DarkGray
        }
    }
}
finally {
    if ($instanceMutexHeld) {
        try { $instanceMutex.ReleaseMutex() } catch { }
        $instanceMutexHeld = $false
    }
    if ($instanceMutex) {
        try { $instanceMutex.Dispose() } catch { }
    }
    Remove-OwnRuntime
}
