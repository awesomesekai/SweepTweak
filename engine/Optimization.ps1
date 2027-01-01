# ==================================================================
#  SweepTweak v1.7.0 — оптимизация Windows
#  Бесплатные твики с локальным бэкапом и откатом.
#  Все изменения обратимы; исходные значения хранятся в каталоге данных.
# ==================================================================

$script:OptUltimatePowerGuid = 'e9a42b02-d5df-448d-aa00-03f14749eb61'

$script:OptimizeDefs = [ordered]@{
    'ultimate-power' = @{
        Kind = 'power'; RequiresAdmin = $true
    }
    'sysmain-off' = @{
        Kind = 'registry'; RequiresAdmin = $true; ServiceName = 'SysMain'
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SYSTEM\CurrentControlSet\Services\SysMain'; Name = 'Start'; ValueKind = 'DWord'; Value = 4 }
        )
    }
    'power-throttling' = @{
        Kind = 'registry'; RequiresAdmin = $true
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SYSTEM\CurrentControlSet\Control\Power\PowerThrottling'; Name = 'PowerThrottlingOff'; ValueKind = 'DWord'; Value = 1 }
        )
    }
    'startup-delay' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\Explorer\Serialize'; Name = 'StartupDelayInMSec'; ValueKind = 'DWord'; Value = 0 }
        )
    }
    'hags' = @{
        Kind = 'registry'; RequiresAdmin = $true
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SYSTEM\CurrentControlSet\Control\GraphicsDrivers'; Name = 'HwSchMode'; ValueKind = 'DWord'; Value = 2 }
        )
    }
    'game-dvr' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'System\GameConfigStore'; Name = 'GameDVR_Enabled'; ValueKind = 'DWord'; Value = 0 }
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\GameDVR'; Name = 'AppCaptureEnabled'; ValueKind = 'DWord'; Value = 0 }
        )
    }
    'win32-priority' = @{
        Kind = 'registry'; RequiresAdmin = $true
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SYSTEM\CurrentControlSet\Control\PriorityControl'; Name = 'Win32PrioritySeparation'; ValueKind = 'DWord'; Value = 38 }
        )
    }
    'mouse-accel' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'Control Panel\Mouse'; Name = 'MouseSpeed'; ValueKind = 'String'; Value = '0' }
            @{ Hive = 'HKCU'; Key = 'Control Panel\Mouse'; Name = 'MouseThreshold1'; ValueKind = 'String'; Value = '0' }
            @{ Hive = 'HKCU'; Key = 'Control Panel\Mouse'; Name = 'MouseThreshold2'; ValueKind = 'String'; Value = '0' }
        )
    }
    'telemetry' = @{
        Kind = 'registry'; RequiresAdmin = $true; ServiceName = 'DiagTrack'
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SYSTEM\CurrentControlSet\Services\DiagTrack'; Name = 'Start'; ValueKind = 'DWord'; Value = 4 }
            @{ Hive = 'HKLM'; Key = 'SOFTWARE\Policies\Microsoft\Windows\DataCollection'; Name = 'AllowTelemetry'; ValueKind = 'DWord'; Value = 0 }
        )
    }
    'advertising-id' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\AdvertisingInfo'; Name = 'Enabled'; ValueKind = 'DWord'; Value = 0 }
        )
    }
    'search-indexing' = @{
        Kind = 'registry'; RequiresAdmin = $true; ServiceName = 'WSearch'
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SYSTEM\CurrentControlSet\Services\WSearch'; Name = 'Start'; ValueKind = 'DWord'; Value = 4 }
        )
    }
    'fast-startup-off' = @{
        Kind = 'registry'; RequiresAdmin = $true
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SYSTEM\CurrentControlSet\Control\Session Manager\Power'; Name = 'HiberbootEnabled'; ValueKind = 'DWord'; Value = 0 }
        )
    }
    'game-mode' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\GameBar'; Name = 'AutoGameModeEnabled'; ValueKind = 'DWord'; Value = 1 }
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\GameBar'; Name = 'AllowAutoGameMode'; ValueKind = 'DWord'; Value = 1 }
        )
    }
    'network-throttling' = @{
        Kind = 'registry'; RequiresAdmin = $true
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile'; Name = 'NetworkThrottlingIndex'; ValueKind = 'DWord'; Value = -1 }
        )
    }
    'system-responsiveness' = @{
        Kind = 'registry'; RequiresAdmin = $true
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile'; Name = 'SystemResponsiveness'; ValueKind = 'DWord'; Value = 10 }
        )
    }
    'llmnr-off' = @{
        Kind = 'registry'; RequiresAdmin = $true
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SOFTWARE\Policies\Microsoft\Windows NT\DNSClient'; Name = 'EnableMulticast'; ValueKind = 'DWord'; Value = 0 }
        )
    }
    'background-apps' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\BackgroundAccessApplications'; Name = 'GlobalUserDisabled'; ValueKind = 'DWord'; Value = 1 }
        )
    }
    'tailored-experiences' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\ContentDeliveryManager'; Name = 'SubscribedContent-338389Enabled'; ValueKind = 'DWord'; Value = 0 }
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\ContentDeliveryManager'; Name = 'SubscribedContent-338388Enabled'; ValueKind = 'DWord'; Value = 0 }
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\ContentDeliveryManager'; Name = 'SubscribedContent-338393Enabled'; ValueKind = 'DWord'; Value = 0 }
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\ContentDeliveryManager'; Name = 'SubscribedContent-353694Enabled'; ValueKind = 'DWord'; Value = 0 }
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\ContentDeliveryManager'; Name = 'SubscribedContent-353696Enabled'; ValueKind = 'DWord'; Value = 0 }
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\ContentDeliveryManager'; Name = 'SystemPaneSuggestionsEnabled'; ValueKind = 'DWord'; Value = 0 }
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\ContentDeliveryManager'; Name = 'SilentInstalledAppsEnabled'; ValueKind = 'DWord'; Value = 0 }
        )
    }
    'error-reporting' = @{
        Kind = 'registry'; RequiresAdmin = $true; ServiceName = 'WerSvc'
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SOFTWARE\Policies\Microsoft\Windows\Windows Error Reporting'; Name = 'Disabled'; ValueKind = 'DWord'; Value = 1 }
            @{ Hive = 'HKLM'; Key = 'SYSTEM\CurrentControlSet\Services\WerSvc'; Name = 'Start'; ValueKind = 'DWord'; Value = 4 }
        )
    }
    'file-ext' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced'; Name = 'HideFileExt'; ValueKind = 'DWord'; Value = 0 }
        )
    }
    'hidden-files' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced'; Name = 'Hidden'; ValueKind = 'DWord'; Value = 1 }
        )
    }
    'transparency-off' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\Themes\Personalize'; Name = 'EnableTransparency'; ValueKind = 'DWord'; Value = 0 }
        )
    }
    'window-animations' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'Control Panel\Desktop\WindowMetrics'; Name = 'MinAnimate'; ValueKind = 'String'; Value = '0' }
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced'; Name = 'TaskbarAnimations'; ValueKind = 'DWord'; Value = 0 }
        )
    }
    'menu-delay' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'Control Panel\Desktop'; Name = 'MenuShowDelay'; ValueKind = 'String'; Value = '0' }
        )
    }
    'taskbar-seconds' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced'; Name = 'ShowSecondsInSystemClock'; ValueKind = 'DWord'; Value = 1 }
        )
    }
    'taskbar-left' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced'; Name = 'TaskbarAl'; ValueKind = 'DWord'; Value = 0 }
        )
    }
    'taskbar-end-task' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced'; Name = 'TaskbarEndTask'; ValueKind = 'DWord'; Value = 1 }
        )
    }
    'launch-this-pc' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced'; Name = 'LaunchTo'; ValueKind = 'DWord'; Value = 1 }
        )
    }
    'web-search-off' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'Software\Policies\Microsoft\Windows\Explorer'; Name = 'DisableSearchBoxSuggestions'; ValueKind = 'DWord'; Value = 1 }
        )
    }
    'widgets-off' = @{
        Kind = 'registry'; RequiresAdmin = $true
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SOFTWARE\Policies\Microsoft\Dsh'; Name = 'AllowNewsAndInterests'; ValueKind = 'DWord'; Value = 0 }
        )
    }
    'copilot-off' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'Software\Policies\Microsoft\Windows\WindowsCopilot'; Name = 'TurnOffWindowsCopilot'; ValueKind = 'DWord'; Value = 1 }
        )
    }
    'spooler-off' = @{
        Kind = 'registry'; RequiresAdmin = $true; ServiceName = 'Spooler'
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SYSTEM\CurrentControlSet\Services\Spooler'; Name = 'Start'; ValueKind = 'DWord'; Value = 4 }
        )
    }
    'mapsbroker-off' = @{
        Kind = 'registry'; RequiresAdmin = $true; ServiceName = 'MapsBroker'
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SYSTEM\CurrentControlSet\Services\MapsBroker'; Name = 'Start'; ValueKind = 'DWord'; Value = 4 }
        )
    }
    'remote-registry-off' = @{
        Kind = 'registry'; RequiresAdmin = $true; ServiceName = 'RemoteRegistry'
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SYSTEM\CurrentControlSet\Services\RemoteRegistry'; Name = 'Start'; ValueKind = 'DWord'; Value = 4 }
        )
    }
    'dmwappush-off' = @{
        Kind = 'registry'; RequiresAdmin = $true; ServiceName = 'dmwappushservice'
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SYSTEM\CurrentControlSet\Services\dmwappushservice'; Name = 'Start'; ValueKind = 'DWord'; Value = 4 }
        )
    }
    'wmpnetworksvc-off' = @{
        Kind = 'registry'; RequiresAdmin = $true; ServiceName = 'WMPNetworkSvc'
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SYSTEM\CurrentControlSet\Services\WMPNetworkSvc'; Name = 'Start'; ValueKind = 'DWord'; Value = 4 }
        )
    }
    'auto-maintenance' = @{
        Kind = 'registry'; RequiresAdmin = $true
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SOFTWARE\Microsoft\Windows NT\CurrentVersion\Schedule\Maintenance'; Name = 'MaintenanceDisabled'; ValueKind = 'DWord'; Value = 1 }
        )
    }
    'delivery-optimization' = @{
        Kind = 'registry'; RequiresAdmin = $true
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SOFTWARE\Policies\Microsoft\Windows\DeliveryOptimization'; Name = 'DODownloadMode'; ValueKind = 'DWord'; Value = 0 }
        )
    }
    'driver-updates' = @{
        Kind = 'registry'; RequiresAdmin = $true
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SOFTWARE\Microsoft\Windows\CurrentVersion\DriverSearching'; Name = 'SearchOrderConfig'; ValueKind = 'DWord'; Value = 0 }
        )
    }
    'store-auto-update' = @{
        Kind = 'registry'; RequiresAdmin = $true
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SOFTWARE\Policies\Microsoft\WindowsStore'; Name = 'AutoDownload'; ValueKind = 'DWord'; Value = 2 }
        )
    }
    'classic-context-menu' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'Software\Classes\CLSID\{86ca1aa0-34aa-4e8b-a509-50c905bae2a2}\InprocServer32'; Name = ''; ValueKind = 'String'; Value = '' }
        )
    }
    'desktop-this-pc' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\Explorer\HideDesktopIcons\NewStartPanel'; Name = '{20D04FE0-3AEA-1069-A2D8-08002B30309D}'; ValueKind = 'DWord'; Value = 0 }
        )
    }
    'track-recent' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced'; Name = 'Start_TrackDocs'; ValueKind = 'DWord'; Value = 0 }
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced'; Name = 'Start_TrackProgs'; ValueKind = 'DWord'; Value = 0 }
        )
    }
    'windows-feedback' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Siuf\Rules'; Name = 'NumberOfSIUFInPeriod'; ValueKind = 'DWord'; Value = 0 }
        )
    }
    'qos-reserve' = @{
        Kind = 'registry'; RequiresAdmin = $true
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SOFTWARE\Policies\Microsoft\Windows\Psched'; Name = 'NonBestEffortLimit'; ValueKind = 'DWord'; Value = 0 }
        )
    }
    'long-paths' = @{
        Kind = 'registry'; RequiresAdmin = $true
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SYSTEM\CurrentControlSet\Control\FileSystem'; Name = 'LongPathsEnabled'; ValueKind = 'DWord'; Value = 1 }
        )
    }
    'ntfs-last-access' = @{
        Kind = 'registry'; RequiresAdmin = $true
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SYSTEM\CurrentControlSet\Control\FileSystem'; Name = 'NtfsDisableLastAccessUpdate'; ValueKind = 'DWord'; Value = 1 }
        )
    }
    'ntfs-8dot3' = @{
        Kind = 'registry'; RequiresAdmin = $true
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SYSTEM\CurrentControlSet\Control\FileSystem'; Name = 'NtfsDisable8dot3NameCreation'; ValueKind = 'DWord'; Value = 1 }
        )
    }
    'large-system-cache' = @{
        Kind = 'registry'; RequiresAdmin = $true
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SYSTEM\CurrentControlSet\Control\Session Manager\Memory Management'; Name = 'LargeSystemCache'; ValueKind = 'DWord'; Value = 1 }
        )
    }
    'disable-paging-executive' = @{
        Kind = 'registry'; RequiresAdmin = $true
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SYSTEM\CurrentControlSet\Control\Session Manager\Memory Management'; Name = 'DisablePagingExecutive'; ValueKind = 'DWord'; Value = 1 }
        )
    }
    'activity-history' = @{
        Kind = 'registry'; RequiresAdmin = $true
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SOFTWARE\Policies\Microsoft\Windows\System'; Name = 'EnableActivityFeed'; ValueKind = 'DWord'; Value = 0 }
            @{ Hive = 'HKLM'; Key = 'SOFTWARE\Policies\Microsoft\Windows\System'; Name = 'PublishUserActivities'; ValueKind = 'DWord'; Value = 0 }
            @{ Hive = 'HKLM'; Key = 'SOFTWARE\Policies\Microsoft\Windows\System'; Name = 'UploadUserActivities'; ValueKind = 'DWord'; Value = 0 }
        )
    }
    'remote-assistance' = @{
        Kind = 'registry'; RequiresAdmin = $true
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SYSTEM\CurrentControlSet\Control\Remote Assistance'; Name = 'fAllowToGetHelp'; ValueKind = 'DWord'; Value = 0 }
        )
    }
    'service-remoteaccess' = @{
        Kind = 'registry'; RequiresAdmin = $true; ServiceName = 'RemoteAccess'
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SYSTEM\CurrentControlSet\Services\RemoteAccess'; Name = 'Start'; ValueKind = 'DWord'; Value = 4 }
        )
    }
    'service-pcasvc' = @{
        Kind = 'registry'; RequiresAdmin = $true; ServiceName = 'PcaSvc'
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SYSTEM\CurrentControlSet\Services\PcaSvc'; Name = 'Start'; ValueKind = 'DWord'; Value = 4 }
        )
    }
    'service-trkwks' = @{
        Kind = 'registry'; RequiresAdmin = $true; ServiceName = 'TrkWks'
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SYSTEM\CurrentControlSet\Services\TrkWks'; Name = 'Start'; ValueKind = 'DWord'; Value = 4 }
        )
    }
    'service-wpnservice' = @{
        Kind = 'registry'; RequiresAdmin = $true; ServiceName = 'WpnService'
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SYSTEM\CurrentControlSet\Services\WpnService'; Name = 'Start'; ValueKind = 'DWord'; Value = 4 }
        )
    }
    'service-tabletinput' = @{
        Kind = 'registry'; RequiresAdmin = $true; ServiceName = 'TabletInputService'
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SYSTEM\CurrentControlSet\Services\TabletInputService'; Name = 'Start'; ValueKind = 'DWord'; Value = 4 }
        )
    }
    'service-fax' = @{
        Kind = 'registry'; RequiresAdmin = $true; ServiceName = 'Fax'
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SYSTEM\CurrentControlSet\Services\Fax'; Name = 'Start'; ValueKind = 'DWord'; Value = 4 }
        )
    }
    'app-location' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\location'; Name = 'Value'; ValueKind = 'String'; Value = 'Deny' }
        )
    }
    'app-contacts' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\contacts'; Name = 'Value'; ValueKind = 'String'; Value = 'Deny' }
        )
    }
    'app-appointments' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\appointments'; Name = 'Value'; ValueKind = 'String'; Value = 'Deny' }
        )
    }
    'app-email' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\email'; Name = 'Value'; ValueKind = 'String'; Value = 'Deny' }
        )
    }
    'app-chat' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\chat'; Name = 'Value'; ValueKind = 'String'; Value = 'Deny' }
        )
    }
    'app-phone-calls' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\phoneCall'; Name = 'Value'; ValueKind = 'String'; Value = 'Deny' }
        )
    }
    'app-call-history' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\phoneCallHistory'; Name = 'Value'; ValueKind = 'String'; Value = 'Deny' }
        )
    }
    'app-radios' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\radios'; Name = 'Value'; ValueKind = 'String'; Value = 'Deny' }
        )
    }
    'app-diagnostics' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\appDiagnostics'; Name = 'Value'; ValueKind = 'String'; Value = 'Deny' }
        )
    }
    'app-documents' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\documentsLibrary'; Name = 'Value'; ValueKind = 'String'; Value = 'Deny' }
        )
    }
    'app-pictures' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\picturesLibrary'; Name = 'Value'; ValueKind = 'String'; Value = 'Deny' }
        )
    }
    'app-videos' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\videosLibrary'; Name = 'Value'; ValueKind = 'String'; Value = 'Deny' }
        )
    }
    'app-file-system' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\broadFileSystemAccess'; Name = 'Value'; ValueKind = 'String'; Value = 'Deny' }
        )
    }
    'app-account-info' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\userAccountInformation'; Name = 'Value'; ValueKind = 'String'; Value = 'Deny' }
        )
    }
    'location-provider-off' = @{
        Kind = 'registry'; RequiresAdmin = $true; ServiceName = 'lfsvc'
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SYSTEM\CurrentControlSet\Services\lfsvc'; Name = 'Start'; ValueKind = 'DWord'; Value = 4 }
            @{ Hive = 'HKLM'; Key = 'SOFTWARE\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\location'; Name = 'Value'; ValueKind = 'String'; Value = 'Deny' }
        )
    }
    'ceip-sqm-off' = @{
        Kind = 'registry'; RequiresAdmin = $true
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SOFTWARE\Microsoft\SQMClient\Windows'; Name = 'CEIPEnable'; ValueKind = 'DWord'; Value = 0 }
            @{ Hive = 'HKLM'; Key = 'SOFTWARE\Policies\Microsoft\SQMClient\Windows'; Name = 'CEIPEnable'; ValueKind = 'DWord'; Value = 0 }
        )
    }
    'ink-typing-personalization-off' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\InputPersonalization'; Name = 'RestrictImplicitTextCollection'; ValueKind = 'DWord'; Value = 1 }
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\InputPersonalization'; Name = 'RestrictImplicitInkCollection'; ValueKind = 'DWord'; Value = 1 }
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\InputPersonalization\TrainedDataStore'; Name = 'HarvestContacts'; ValueKind = 'DWord'; Value = 0 }
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Personalization\Settings'; Name = 'AcceptedPrivacyPolicy'; ValueKind = 'DWord'; Value = 0 }
        )
    }
    'task-view-off' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced'; Name = 'ShowTaskViewButton'; ValueKind = 'DWord'; Value = 0 }
        )
    }
    'taskbar-chat-off' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced'; Name = 'TaskbarMn'; ValueKind = 'DWord'; Value = 0 }
        )
    }
    'taskbar-tray-all' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\Explorer'; Name = 'EnableAutoTray'; ValueKind = 'DWord'; Value = 0 }
        )
    }
    'cortana-off' = @{
        Kind = 'registry'; RequiresAdmin = $true
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SOFTWARE\Policies\Microsoft\Windows\Windows Search'; Name = 'AllowCortana'; ValueKind = 'DWord'; Value = 0 }
        )
    }
    'lock-screen-off' = @{
        Kind = 'registry'; RequiresAdmin = $true
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SOFTWARE\Policies\Microsoft\Windows\Personalization'; Name = 'NoLockScreen'; ValueKind = 'DWord'; Value = 1 }
        )
    }
    'mobility-center-off' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\Policies\MobilityCenter'; Name = 'NoMobilityCenter'; ValueKind = 'DWord'; Value = 1 }
        )
    }
    'spotlight-off' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\ContentDeliveryManager'; Name = 'RotatingLockScreenEnabled'; ValueKind = 'DWord'; Value = 0 }
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\ContentDeliveryManager'; Name = 'RotatingLockScreenOverlayEnabled'; ValueKind = 'DWord'; Value = 0 }
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\ContentDeliveryManager'; Name = 'SubscribedContent-338387Enabled'; ValueKind = 'DWord'; Value = 0 }
        )
    }
    'wallpaper-quality' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'Control Panel\Desktop'; Name = 'JPEGImportQuality'; ValueKind = 'DWord'; Value = 100 }
        )
    }
    'start-show-frequent-off' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\Start'; Name = 'ShowFrequentList'; ValueKind = 'DWord'; Value = 0 }
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\Start'; Name = 'ShowRecentList'; ValueKind = 'DWord'; Value = 0 }
        )
    }
    'toast-notifications-off' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\PushNotifications'; Name = 'ToastEnabled'; ValueKind = 'DWord'; Value = 0 }
        )
    }
    'start-recommendations-off' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced'; Name = 'Start_IrisRecommendations'; ValueKind = 'DWord'; Value = 0 }
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced'; Name = 'Start_AccountNotifications'; ValueKind = 'DWord'; Value = 0 }
        )
    }
    'taskbar-search-hidden' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'Software\Microsoft\Windows\CurrentVersion\Search'; Name = 'SearchboxTaskbarMode'; ValueKind = 'DWord'; Value = 0 }
        )
    }
    'global-fso-off' = @{
        Kind = 'registry'; RequiresAdmin = $false
        Values = @(
            @{ Hive = 'HKCU'; Key = 'System\GameConfigStore'; Name = 'GameDVR_FSEBehaviorMode'; ValueKind = 'DWord'; Value = 2 }
            @{ Hive = 'HKCU'; Key = 'System\GameConfigStore'; Name = 'GameDVR_HonorUserFSEBehaviorMode'; ValueKind = 'DWord'; Value = 1 }
            @{ Hive = 'HKCU'; Key = 'System\GameConfigStore'; Name = 'GameDVR_DXGIHonorFSEWindowsCompatible'; ValueKind = 'DWord'; Value = 1 }
        )
    }
    'hibernation-off' = @{
        Kind = 'registry'; RequiresAdmin = $true
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SYSTEM\CurrentControlSet\Control\Power'; Name = 'HibernateEnabled'; ValueKind = 'DWord'; Value = 0 }
        )
    }
    'xbox-auth-off' = @{
        Kind = 'registry'; RequiresAdmin = $true; ServiceName = 'XblAuthManager'
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SYSTEM\CurrentControlSet\Services\XblAuthManager'; Name = 'Start'; ValueKind = 'DWord'; Value = 4 }
        )
    }
    'xbox-save-off' = @{
        Kind = 'registry'; RequiresAdmin = $true; ServiceName = 'XblGameSave'
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SYSTEM\CurrentControlSet\Services\XblGameSave'; Name = 'Start'; ValueKind = 'DWord'; Value = 4 }
        )
    }
    'xbox-gip-off' = @{
        Kind = 'registry'; RequiresAdmin = $true; ServiceName = 'XboxGipSvc'
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SYSTEM\CurrentControlSet\Services\XboxGipSvc'; Name = 'Start'; ValueKind = 'DWord'; Value = 4 }
        )
    }
    'xbox-netapi-off' = @{
        Kind = 'registry'; RequiresAdmin = $true; ServiceName = 'XboxNetApiSvc'
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SYSTEM\CurrentControlSet\Services\XboxNetApiSvc'; Name = 'Start'; ValueKind = 'DWord'; Value = 4 }
        )
    }
    'retail-demo-off' = @{
        Kind = 'registry'; RequiresAdmin = $true; ServiceName = 'RetailDemo'
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SYSTEM\CurrentControlSet\Services\RetailDemo'; Name = 'Start'; ValueKind = 'DWord'; Value = 4 }
        )
    }
    'alljoyn-router-off' = @{
        Kind = 'registry'; RequiresAdmin = $true; ServiceName = 'AJRouter'
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SYSTEM\CurrentControlSet\Services\AJRouter'; Name = 'Start'; ValueKind = 'DWord'; Value = 4 }
        )
    }
    'edge-background-mode-off' = @{
        Kind = 'registry'; RequiresAdmin = $true
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SOFTWARE\Policies\Microsoft\Edge'; Name = 'BackgroundModeEnabled'; ValueKind = 'DWord'; Value = 0 }
        )
    }
    'edge-startup-boost-off' = @{
        Kind = 'registry'; RequiresAdmin = $true
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SOFTWARE\Policies\Microsoft\Edge'; Name = 'StartupBoostEnabled'; ValueKind = 'DWord'; Value = 0 }
        )
    }
    'edge-network-prediction-off' = @{
        Kind = 'registry'; RequiresAdmin = $true
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SOFTWARE\Policies\Microsoft\Edge'; Name = 'NetworkPredictionOptions'; ValueKind = 'DWord'; Value = 2 }
        )
    }
    'onedrive-sync-off' = @{
        Kind = 'registry'; RequiresAdmin = $true
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SOFTWARE\Policies\Microsoft\Windows\OneDrive'; Name = 'DisableFileSyncNGSC'; ValueKind = 'DWord'; Value = 1 }
        )
    }
    'windows-update-off' = @{
        Kind = 'registry'; RequiresAdmin = $true; ServiceName = 'wuauserv'
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SYSTEM\CurrentControlSet\Services\wuauserv'; Name = 'Start'; ValueKind = 'DWord'; Value = 4 }
        )
    }
    'account-sync-off' = @{
        Kind = 'registry'; RequiresAdmin = $true
        Values = @(
            @{ Hive = 'HKLM'; Key = 'SOFTWARE\Policies\Microsoft\Windows\SettingSync'; Name = 'DisableSettingSync'; ValueKind = 'DWord'; Value = 2 }
            @{ Hive = 'HKLM'; Key = 'SOFTWARE\Policies\Microsoft\Windows\SettingSync'; Name = 'DisableSettingSyncUserOverride'; ValueKind = 'DWord'; Value = 1 }
        )
    }
}

function Get-OptimizeBackupPath([string]$Id) {
    return (Join-Path (Get-DataDir) ('optimization-' + $Id + '.json'))
}

function Get-OptimizeBackup([string]$Id) {
    $file = Get-OptimizeBackupPath $Id
    if (-not (Test-Path -LiteralPath $file)) { return $null }
    try { return (Get-Content -LiteralPath $file -Raw -Encoding UTF8 | ConvertFrom-Json) } catch { return $null }
}

function Set-OptimizeBackup([string]$Id, $Backup) {
    $file = Get-OptimizeBackupPath $Id
    try {
        $json = $Backup | ConvertTo-Json -Depth 6
        [IO.File]::WriteAllText($file, $json, [Text.UTF8Encoding]::new($false))
        return $true
    } catch {
        Write-Log ("Не удалось сохранить бэкап твика " + $Id + ": " + $_.Exception.Message) -Level Warn
        return $false
    }
}

function Remove-OptimizeBackup([string]$Id) {
    try { Remove-Item -LiteralPath (Get-OptimizeBackupPath $Id) -Force -ErrorAction SilentlyContinue } catch { }
}

function Get-OptRegBase([string]$Hive) {
    if ($Hive -eq 'HKLM') { return [Microsoft.Win32.Registry]::LocalMachine }
    return [Microsoft.Win32.Registry]::CurrentUser
}

function Get-OptRegValue([string]$Hive, [string]$Key, [string]$Name) {
    $k = $null
    try {
        $k = (Get-OptRegBase $Hive).OpenSubKey($Key, $false)
        if ($null -eq $k) { return @{ Exists = $false; Value = $null; ValueKind = '' } }
        if (@($k.GetValueNames()) -notcontains $Name) { return @{ Exists = $false; Value = $null; ValueKind = '' } }
        $v = $k.GetValue($Name, $null, [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames)
        $kind = ''
        try { $kind = [string]$k.GetValueKind($Name) } catch { }
        return @{ Exists = $true; Value = $v; ValueKind = $kind }
    } catch {
        return @{ Exists = $false; Value = $null; ValueKind = '' }
    } finally {
        if ($null -ne $k) { try { $k.Dispose() } catch { } }
    }
}

function Set-OptRegValue([string]$Hive, [string]$Key, [string]$Name, [string]$ValueKind, $Value) {
    $base = Get-OptRegBase $Hive
    $k = $base.CreateSubKey($Key)
    if ($null -eq $k) { throw ('registry key unavailable: ' + $Key) }
    try {
        if ($ValueKind -eq 'String') {
            $k.SetValue($Name, [string]$Value, [Microsoft.Win32.RegistryValueKind]::String)
        } else {
            $k.SetValue($Name, [int]$Value, [Microsoft.Win32.RegistryValueKind]::DWord)
        }
    } finally {
        try { $k.Dispose() } catch { }
    }
}

function Remove-OptRegValue([string]$Hive, [string]$Key, [string]$Name) {
    $k = $null
    try {
        $k = (Get-OptRegBase $Hive).OpenSubKey($Key, $true)
        if ($null -ne $k) { $k.DeleteValue($Name, $false) }
    } finally {
        if ($null -ne $k) { try { $k.Dispose() } catch { } }
    }
}

function Test-OptimizeRegistryActive($Def) {
    foreach ($v in @($Def.Values)) {
        $cur = Get-OptRegValue $v.Hive $v.Key $v.Name
        if (-not $cur.Exists) { return $false }
        if ($v.ValueKind -eq 'String') {
            if ([string]$cur.Value -ne [string]$v.Value) { return $false }
        } else {
            try { if ([int64]$cur.Value -ne [int64]$v.Value) { return $false } } catch { return $false }
        }
    }
    return $true
}

function Get-OptPowerCfgPath {
    $p = Join-Path $env:SystemRoot 'System32\powercfg.exe'
    if (Test-Path -LiteralPath $p) { return $p }
    return 'powercfg.exe'
}

function Get-OptActivePowerGuid {
    try {
        $out = (& (Get-OptPowerCfgPath) -getactivescheme 2>$null | Out-String)
        if ($out -match '([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})') {
            return $Matches[1].ToLowerInvariant()
        }
    } catch { }
    return ''
}

function Get-OptPowerSchemeGuids {
    $list = @()
    try {
        $out = (& (Get-OptPowerCfgPath) -list 2>$null | Out-String)
        foreach ($m in [regex]::Matches($out, '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}')) {
            $list += $m.Value.ToLowerInvariant()
        }
    } catch { }
    return $list
}

function Test-OptimizePowerActive {
    return ((Get-OptActivePowerGuid) -eq $script:OptUltimatePowerGuid)
}

function Test-OptimizeDefActive($Def) {
    if ($Def.Kind -eq 'power') { return (Test-OptimizePowerActive) }
    return (Test-OptimizeRegistryActive $Def)
}

function Get-OptimizationErrorResult($ErrorRecord) {
    $msg = [string]$ErrorRecord.Exception.Message
    $code = 'apply_failed'
    if ($ErrorRecord.Exception -is [System.UnauthorizedAccessException] -or
        $ErrorRecord.Exception -is [System.Security.SecurityException] -or
        $msg -match 'доступ|запрещ|отказано|denied|access') {
        $code = 'access_denied'
    }
    return @{ ok = $false; error = $code; detail = $msg }
}

function Set-OptimizationServiceStart([string]$Name, [int]$StartValue) {
    $map = @{ 0 = 'boot'; 1 = 'system'; 2 = 'auto'; 3 = 'demand'; 4 = 'disabled' }
    $arg = $map[[int]$StartValue]
    if (-not $arg) { throw ('unsupported service start type: ' + $StartValue) }
    $out = (& sc.exe config $Name 'start=' $arg 2>&1 | Out-String)
    if ($LASTEXITCODE -ne 0) { throw ('sc config failed (' + $LASTEXITCODE + '): ' + $out.Trim()) }
}

function Restore-OptimizeRegistryValues($Def, $Backup) {
    $restoreStart = $null
    foreach ($saved in @($Backup.values)) {
        if ($Def.ServiceName -and [string]$saved.Name -eq 'Start') {
            try { $restoreStart = [int]$saved.Value } catch { }
            continue
        }
        if ($saved.Exists) {
            Set-OptRegValue $saved.Hive $saved.Key $saved.Name $saved.ValueKind $saved.Value
        } else {
            Remove-OptRegValue $saved.Hive $saved.Key $saved.Name
        }
    }
    if ($Def.ServiceName) {
        if ($null -ne $restoreStart) { Set-OptimizationServiceStart $Def.ServiceName $restoreStart }
        $hasSavedRunState = $false
        $wasRunning = $false
        if ($Backup -is [System.Collections.IDictionary]) {
            if ($Backup.Contains('serviceWasRunning')) { $hasSavedRunState = $true; $wasRunning = [bool]$Backup['serviceWasRunning'] }
        } else {
            $runProp = $Backup.PSObject.Properties['serviceWasRunning']
            if ($null -ne $runProp) { $hasSavedRunState = $true; $wasRunning = [bool]$runProp.Value }
        }
        if ($restoreStart -ne 4 -and (-not $hasSavedRunState -or $wasRunning)) {
            try { Start-Service -Name $Def.ServiceName -ErrorAction SilentlyContinue } catch { }
        }
    }
}

function Get-OptimizationState {
    $items = @()
    foreach ($id in $script:OptimizeDefs.Keys) {
        $def = $script:OptimizeDefs[$id]
        $available = $true
        if ($def.Kind -eq 'power') { $available = (Test-Path -LiteralPath (Get-OptPowerCfgPath)) }
        if ($def.ServiceName) {
            try {
                if (-not (Get-Service -Name $def.ServiceName -ErrorAction SilentlyContinue)) { $available = $false }
            } catch { $available = $false }
        }
        $active = $false
        try { $active = [bool](Test-OptimizeDefActive $def) } catch { }
        $items += [pscustomobject]@{
            id = [string]$id
            active = $active
            hasBackup = [bool](Test-Path -LiteralPath (Get-OptimizeBackupPath $id))
            available = $available
            requiresAdmin = [bool]$def.RequiresAdmin
        }
    }
    return @{
        ok = $true
        admin = [bool](Test-Admin)
        tweaks = $items
        snapshots = @(Get-OptimizationSnapshots)
    }
}

function Invoke-OptimizationApply([string]$Id, [switch]$NoState) {
    if (-not $script:OptimizeDefs.Contains($Id)) { return @{ ok = $false; error = 'unknown_tweak' } }
    $def = $script:OptimizeDefs[$Id]
    if ($def.RequiresAdmin -and -not (Test-Admin)) { return @{ ok = $false; error = 'admin_required' } }
    if ($def.ServiceName) {
        try {
            if (-not (Get-Service -Name $def.ServiceName -ErrorAction SilentlyContinue)) { return @{ ok = $false; error = 'service_unavailable' } }
        } catch { return @{ ok = $false; error = 'service_unavailable' } }
    }

    if (Test-OptimizeDefActive $def) {
        if ($NoState) { return @{ ok = $true; unchanged = $true } }
        return @{ ok = $true; unchanged = $true; state = (Get-OptimizationState) }
    }

    $backup = Get-OptimizeBackup $Id
    if ($def.Kind -eq 'power') {
        $active = Get-OptActivePowerGuid
        if (-not $active) { return @{ ok = $false; error = 'powercfg_unavailable' } }
        $cfg = Get-OptPowerCfgPath
        $created = ''
        $target = $script:OptUltimatePowerGuid
        if (-not $backup) {
            $existing = @(Get-OptPowerSchemeGuids)
            if ($existing -notcontains $target) {
                try {
                    $out = (& $cfg -duplicatescheme $target 2>&1 | Out-String)
                    if ($out -match '([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})') {
                        $target = $Matches[1].ToLowerInvariant()
                        $created = $target
                    }
                } catch { $target = '' }
                if (-not $target) { return @{ ok = $false; error = 'ultimate_power_unavailable' } }
            }
            $backup = @{ kind = 'power'; previousGuid = $active; createdGuid = $created }
            if (-not (Set-OptimizeBackup $Id $backup)) { return @{ ok = $false; error = 'backup_failed' } }
        } else {
            $target = [string]$backup.createdGuid
            if (-not $target) { $target = $script:OptUltimatePowerGuid }
        }
        try {
            & $cfg -setactive $target 2>$null | Out-Null
            if ((Get-OptActivePowerGuid) -ne $target) { throw 'powercfg setactive failed' }
            Write-Log ('Твик применён: ' + $Id)
            if ($NoState) { return @{ ok = $true } }
            return @{ ok = $true; state = (Get-OptimizationState) }
        } catch {
            Write-Log ('Не удалось применить твик ' + $Id + ': ' + $_.Exception.Message) -Level Warn
            return (Get-OptimizationErrorResult $_)
        }
    }

    # Registry-backed tweaks
    if (-not $backup) {
        $saved = @()
        foreach ($v in @($def.Values)) {
            $cur = Get-OptRegValue $v.Hive $v.Key $v.Name
            $kind = [string]$v.ValueKind
            if ($cur.Exists -and $cur.ValueKind) { $kind = [string]$cur.ValueKind }
            $saved += @{ Hive = [string]$v.Hive; Key = [string]$v.Key; Name = [string]$v.Name; ValueKind = $kind; Exists = [bool]$cur.Exists; Value = $cur.Value }
        }
        if ($def.ServiceName) {
            $svcBefore = Get-Service -Name $def.ServiceName -ErrorAction SilentlyContinue
            $backup = @{ kind = 'registry'; values = @($saved); serviceWasRunning = [bool]($svcBefore -and [string]$svcBefore.Status -eq 'Running') }
        } else {
            $backup = @{ kind = 'registry'; values = @($saved) }
        }
        if (-not (Set-OptimizeBackup $Id $backup)) { return @{ ok = $false; error = 'backup_failed' } }
    }

    try {
        foreach ($v in @($def.Values)) {
            if ($def.ServiceName -and [string]$v.Name -eq 'Start') { continue }
            Set-OptRegValue $v.Hive $v.Key $v.Name $v.ValueKind $v.Value
        }
        if ($def.ServiceName) {
            $startValue = 4
            foreach ($v in @($def.Values)) { if ([string]$v.Name -eq 'Start') { $startValue = [int]$v.Value; break } }
            Set-OptimizationServiceStart $def.ServiceName $startValue
            try { Stop-Service -Name $def.ServiceName -Force -ErrorAction SilentlyContinue } catch { }
        }
        Write-Log ('Твик применён: ' + $Id)
        if ($NoState) { return @{ ok = $true } }
        return @{ ok = $true; state = (Get-OptimizationState) }
    } catch {
        try { Restore-OptimizeRegistryValues $def $backup } catch { }
        Write-Log ('Не удалось применить твик ' + $Id + ': ' + $_.Exception.Message) -Level Warn
        return (Get-OptimizationErrorResult $_)
    }
}

function Invoke-OptimizationRevert([string]$Id) {
    if (-not $script:OptimizeDefs.Contains($Id)) { return @{ ok = $false; error = 'unknown_tweak' } }
    $def = $script:OptimizeDefs[$Id]
    $backup = Get-OptimizeBackup $Id
    if (-not $backup) { return @{ ok = $false; error = 'no_backup' } }

    try {
        if ($def.Kind -eq 'power') {
            $cfg = Get-OptPowerCfgPath
            $prev = [string]$backup.previousGuid
            if ($prev) { & $cfg -setactive $prev 2>$null | Out-Null }
            $created = [string]$backup.createdGuid
            if ($created) { try { & $cfg -delete $created 2>$null | Out-Null } catch { } }
        } else {
            Restore-OptimizeRegistryValues $def $backup
        }
        Remove-OptimizeBackup $Id
        Write-Log ('Твик откатан: ' + $Id)
        return @{ ok = $true; state = (Get-OptimizationState) }
    } catch {
        Write-Log ('Не удалось откатить твик ' + $Id + ': ' + $_.Exception.Message) -Level Warn
        return (Get-OptimizationErrorResult $_)
    }
}

function Invoke-OptimizationApplyMany([string[]]$Ids) {
    $applied = @()
    $failed = @()
    foreach ($id in @($Ids)) {
        if (-not $id) { continue }
        $result = Invoke-OptimizationApply ([string]$id) -NoState
        if ($result.ok) {
            $applied += [string]$id
        } else {
            $failed += @{ id = [string]$id; error = [string]$result.error; detail = [string]$result.detail }
        }
    }
    return @{
        ok = $true
        applied = @($applied)
        failed = @($failed)
        state = (Get-OptimizationState)
    }
}

function Get-OptimizationSnapshotFile {
    return (Join-Path (Get-DataDir) 'optimization-snapshots.json')
}

function Get-OptimizationSnapshots {
    $file = Get-OptimizationSnapshotFile
    if (-not (Test-Path -LiteralPath $file)) { return @() }
    try {
        $raw = [IO.File]::ReadAllText($file, [Text.Encoding]::UTF8)
        if (-not $raw.Trim()) { return @() }
        $data = $raw | ConvertFrom-Json
        if ($null -eq $data) { return @() }
        return @($data)
    } catch { return @() }
}

function Save-OptimizationSnapshots($Snapshots) {
    try {
        $arr = @($Snapshots)
        if ($arr.Count -eq 0) { $json = '[]' } else { $json = ConvertTo-Json -InputObject $arr -Depth 5 }
        [IO.File]::WriteAllText((Get-OptimizationSnapshotFile), $json, [Text.UTF8Encoding]::new($false))
        return $true
    } catch {
        Write-Log ('Не удалось сохранить резервные копии твиков: ' + $_.Exception.Message) -Level Warn
        return $false
    }
}

function New-OptimizationSnapshot([string]$Name) {
    $Name = ([string]$Name).Trim()
    if (-not $Name) { $Name = 'Копия ' + (Get-Date).ToString('dd.MM.yyyy HH:mm') }
    if ($Name.Length -gt 80) { $Name = $Name.Substring(0, 80) }
    $state = Get-OptimizationState
    $active = @()
    foreach ($t in @($state.tweaks)) { if ($t.active) { $active += [string]$t.id } }
    $snapshot = [pscustomobject]@{
        id = [guid]::NewGuid().ToString('N')
        name = $Name
        createdAt = [DateTime]::UtcNow.ToString('o')
        active = @($active)
    }
    $all = @(Get-OptimizationSnapshots) + @($snapshot)
    if (-not (Save-OptimizationSnapshots $all)) { return @{ ok = $false; error = 'snapshot_save_failed' } }
    Write-Log ('Создана резервная копия твиков: ' + $Name)
    return @{ ok = $true; snapshot = $snapshot; snapshots = @(Get-OptimizationSnapshots) }
}

function Remove-OptimizationSnapshot([string]$Id) {
    $all = @(Get-OptimizationSnapshots)
    $kept = @($all | Where-Object { [string]$_.id -ne [string]$Id })
    if ($kept.Count -eq $all.Count) { return @{ ok = $false; error = 'snapshot_not_found' } }
    if (-not (Save-OptimizationSnapshots $kept)) { return @{ ok = $false; error = 'snapshot_save_failed' } }
    return @{ ok = $true; snapshots = @(Get-OptimizationSnapshots) }
}

function Restore-OptimizationSnapshot([string]$Id) {
    $snapshots = @(Get-OptimizationSnapshots)
    $snapshot = @($snapshots | Where-Object { [string]$_.id -eq [string]$Id }) | Select-Object -First 1
    if ($null -eq $snapshot) { return @{ ok = $false; error = 'snapshot_not_found' } }
    $target = @{}
    foreach ($aid in @($snapshot.active)) { if ($aid) { $target[[string]$aid] = $true } }
    $state = Get-OptimizationState
    $applied = @()
    $reverted = @()
    $failed = @()
    foreach ($id in $script:OptimizeDefs.Keys) {
        $cur = @($state.tweaks | Where-Object { [string]$_.id -eq [string]$id }) | Select-Object -First 1
        if ($null -eq $cur) { continue }
        $want = $target.ContainsKey([string]$id)
        if ($want -and -not [bool]$cur.active) {
            $r = Invoke-OptimizationApply ([string]$id)
            if ($r.ok) { $applied += [string]$id }
            else { $failed += @{ id = [string]$id; error = [string]$r.error; detail = [string]$r.detail } }
        } elseif (-not $want -and [bool]$cur.active) {
            $r = Invoke-OptimizationRevert ([string]$id)
            if ($r.ok) { $reverted += [string]$id }
            else { $failed += @{ id = [string]$id; error = [string]$r.error; detail = [string]$r.detail } }
        }
    }
    Write-Log ('Восстановлена резервная копия твиков: ' + [string]$snapshot.name)
    return @{
        ok = $true
        applied = @($applied)
        reverted = @($reverted)
        failed = @($failed)
        state = (Get-OptimizationState)
    }
}
