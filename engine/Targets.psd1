# ==================================================================
#  Каталог целей SweepTweak v1.4.1
#
#  Id     — стабильный код (используется в CLI и отчётах)
#  Group  — группа для интерфейса
#  Risk   — 1 = необратимо, требуется подтверждение
#  Def    — 1 = входит в «рекомендуемое»
#  Key    — ключ названия в Strings.psd1
#  Kind   — path (папка/файл), glob (шаблон), action (действие)
#  Paths  — пути с токенами: %TEMP% %LA% %RA% %UP% %PD% %SR% %SD% %PF% %PF86%
#           и @drives — корзина на каждом локальном диске
#  Action — действие движка для Kind=action
# ==================================================================
@{
    Version = '1.4.1'

    Targets = @(
        # ---------------- пользовательские временные ----------------
        @{ Id = 'temp';        Group = 'user'; Risk = 0; Def = 1; Kind = 'path'; Key = 't_temp';        Paths = @('%TEMP%') }
        @{ Id = 'temp_local';  Group = 'user'; Risk = 0; Def = 1; Kind = 'path'; Key = 't_temp_local';  Paths = @('%LA%\Temp') }
        @{ Id = 'inetcache';   Group = 'user'; Risk = 0; Def = 1; Kind = 'path'; Key = 't_inetcache';   Paths = @('%LA%\Microsoft\Windows\INetCache') }
        @{ Id = 'webcache';    Group = 'user'; Risk = 0; Def = 1; Kind = 'path'; Key = 't_webcache';    Paths = @('%LA%\Microsoft\Windows\WebCache') }
        @{ Id = 'shellcache';  Group = 'user'; Risk = 0; Def = 1; Kind = 'path'; Key = 't_shellcache';  Paths = @('%LA%\Microsoft\Windows\Caches') }
        @{ Id = 'crashdumps';  Group = 'user'; Risk = 0; Def = 1; Kind = 'path'; Key = 't_crashdumps';  Paths = @('%LA%\CrashDumps') }
        @{ Id = 'wer_user';    Group = 'user'; Risk = 0; Def = 1; Kind = 'path'; Key = 't_wer_user';    Paths = @('%LA%\Microsoft\Windows\WER') }
        @{ Id = 'd3dcache';    Group = 'user'; Risk = 0; Def = 1; Kind = 'path'; Key = 't_d3dcache';    Paths = @('%LA%\D3DSCache') }
        @{ Id = 'gpu_amd';     Group = 'user'; Risk = 0; Def = 1; Kind = 'path'; Key = 't_gpu_amd';     Paths = @('%LA%\AMD\DxCache', '%LA%\AMD\GLCache', '%LA%\AMD\DxcCache', '%LA%\AMD\VkCache') }
        @{ Id = 'gpu_nvidia';  Group = 'user'; Risk = 0; Def = 1; Kind = 'path'; Key = 't_gpu_nvidia';  Paths = @('%LA%\NVIDIA\DXCache', '%LA%\NVIDIA\GLCache', '%LA%\NVIDIA\VkCache') }
        @{ Id = 'gpu_intel';   Group = 'user'; Risk = 0; Def = 1; Kind = 'path'; Key = 't_gpu_intel';   Paths = @('%LA%\Intel\ShaderCache') }
        @{ Id = 'recent';      Group = 'user'; Risk = 0; Def = 1; Kind = 'path'; Key = 't_recent';      Paths = @('%RA%\Microsoft\Windows\Recent') }
        @{ Id = 'thumbs';      Group = 'user'; Risk = 0; Def = 1; Kind = 'glob'; Key = 't_thumbs';      Paths = @('%LA%\Microsoft\Windows\Explorer\thumbcache_*.db', '%LA%\Microsoft\Windows\Explorer\iconcache_*.db') }
        @{ Id = 'uwp_cache';   Group = 'user'; Risk = 0; Def = 0; Kind = 'glob'; Key = 't_uwp_cache';   Paths = @('%LA%\Packages\*\LocalCache') }
        @{ Id = 'uwp_temp';    Group = 'user'; Risk = 0; Def = 0; Kind = 'glob'; Key = 't_uwp_temp';    Paths = @('%LA%\Packages\*\TempState') }

        # ---------------- приложения ----------------
        @{ Id = 'telegram';    Group = 'apps'; Risk = 0; Def = 1; Kind = 'path'; Key = 't_telegram';    Paths = @('%RA%\Telegram Desktop\tdata\dumps', '%RA%\Telegram Desktop\tdata\user_data\cache') }
        @{ Id = 'discord';     Group = 'apps'; Risk = 0; Def = 1; Kind = 'glob'; Key = 't_discord';     Paths = @('%RA%\discord\Cache', '%RA%\discord\Code Cache', '%RA%\discord\GPUCache', '%RA%\discord\logs', '%RA%\discord\*\Cache', '%RA%\discord\*\Code Cache') }
        @{ Id = 'slack';       Group = 'apps'; Risk = 0; Def = 1; Kind = 'path'; Key = 't_slack';       Paths = @('%RA%\Slack\Cache', '%RA%\Slack\Code Cache', '%RA%\Slack\GPUCache', '%RA%\Slack\logs', '%RA%\Slack\Service Worker') }
        @{ Id = 'teams';       Group = 'apps'; Risk = 0; Def = 1; Kind = 'glob'; Key = 't_teams';       Paths = @('%RA%\Microsoft\Teams\Cache', '%RA%\Microsoft\Teams\Code Cache', '%RA%\Microsoft\Teams\GPUCache', '%RA%\Microsoft\Teams\logs', '%LA%\Packages\MSTeams_*\LocalCache') }

        # ---------------- игры ----------------
        @{ Id = 'steam';       Group = 'games'; Risk = 0; Def = 1; Kind = 'path'; Key = 't_steam';      Paths = @('%PF86%\Steam\steamapps\shadercache', '%PF86%\Steam\steamapps\downloading', '%PF86%\Steam\logs', '%PF%\Steam\steamapps\shadercache', '%PF%\Steam\steamapps\downloading', '%PF%\Steam\logs') }
        @{ Id = 'epic';        Group = 'games'; Risk = 0; Def = 1; Kind = 'path'; Key = 't_epic';       Paths = @('%LA%\EpicGamesLauncher\Saved\webcache', '%LA%\EpicGamesLauncher\Saved\Logs', '%LA%\EpicGamesLauncher\Saved\Crashes') }
        @{ Id = 'battlenet';   Group = 'games'; Risk = 0; Def = 0; Kind = 'path'; Key = 't_battlenet';  Paths = @('%RA%\Battle.net\Cache', '%RA%\Battle.net\Logs', '%PD%\Battle.net\Cache') }
        @{ Id = 'riot';        Group = 'games'; Risk = 0; Def = 0; Kind = 'path'; Key = 't_riot';       Paths = @('%LA%\Riot Games\Riot Client\Logs', '%LA%\VALORANT\Saved\Logs', '%LA%\VALORANT\Saved\Crashes', '%LA%\League of Legends\Logs') }
        @{ Id = 'xbox';        Group = 'games'; Risk = 0; Def = 0; Kind = 'glob'; Key = 't_xbox';       Paths = @('%LA%\Packages\Microsoft.GamingApp_*\LocalCache', '%LA%\Packages\Microsoft.XboxApp_*\LocalCache') }

        # ---------------- разработка ----------------
        @{ Id = 'npm';         Group = 'dev'; Risk = 0; Def = 1; Kind = 'path'; Key = 't_npm';         Paths = @('%LA%\npm-cache', '%RA%\npm-cache') }
        @{ Id = 'pnpm';        Group = 'dev'; Risk = 0; Def = 1; Kind = 'path'; Key = 't_pnpm';        Paths = @('%LA%\pnpm-store', '%LA%\pnpm\store') }
        @{ Id = 'yarn';        Group = 'dev'; Risk = 0; Def = 1; Kind = 'path'; Key = 't_yarn';        Paths = @('%LA%\Yarn\Cache', '%LA%\Yarn\Berry\cache') }

        # ---------------- система ----------------
        @{ Id = 'systemp';     Group = 'system'; Risk = 0; Def = 1; Kind = 'path'; Key = 't_systemp';     Paths = @('%SR%\Temp') }
        @{ Id = 'prefetch';    Group = 'system'; Risk = 0; Def = 1; Kind = 'path'; Key = 't_prefetch';    Paths = @('%SR%\Prefetch') }
        @{ Id = 'cbs_logs';    Group = 'system'; Risk = 0; Def = 1; Kind = 'path'; Key = 't_cbs_logs';    Paths = @('%SR%\Logs\CBS') }
        @{ Id = 'dism_logs';   Group = 'system'; Risk = 0; Def = 1; Kind = 'path'; Key = 't_dism_logs';   Paths = @('%SR%\Logs\DISM') }
        @{ Id = 'minidump';    Group = 'system'; Risk = 0; Def = 1; Kind = 'path'; Key = 't_minidump';    Paths = @('%SR%\Minidump') }
        @{ Id = 'livekernel';  Group = 'system'; Risk = 0; Def = 1; Kind = 'path'; Key = 't_livekernel';  Paths = @('%SR%\LiveKernelReports') }
        @{ Id = 'panther';     Group = 'system'; Risk = 0; Def = 1; Kind = 'path'; Key = 't_panther';     Paths = @('%SR%\Panther') }
        @{ Id = 'wer_system';  Group = 'system'; Risk = 0; Def = 1; Kind = 'path'; Key = 't_wer_system';  Paths = @('%PD%\Microsoft\Windows\WER') }
        @{ Id = 'wer_queue';   Group = 'system'; Risk = 0; Def = 1; Kind = 'path'; Key = 't_wer_queue';   Paths = @('%PD%\Microsoft\Windows\WER\ReportQueue') }
        @{ Id = 'updatelogs';  Group = 'system'; Risk = 0; Def = 1; Kind = 'path'; Key = 't_updatelogs';  Paths = @('%SR%\Logs\WindowsUpdate', '%SR%\WindowsUpdate.log') }
        @{ Id = 'defender';    Group = 'system'; Risk = 0; Def = 0; Kind = 'path'; Key = 't_defender';    Paths = @('%PD%\Microsoft\Windows Defender\Scans\History') }
        @{ Id = 'fontcache';   Group = 'system'; Risk = 0; Def = 0; Kind = 'path'; Key = 't_fontcache';   Paths = @('%SR%\ServiceProfiles\LocalService\AppData\Local\FontCache') }
        @{ Id = 'memdump';     Group = 'system'; Risk = 0; Def = 0; Kind = 'path'; Key = 't_memdump';     Paths = @('%SR%\MEMORY.DMP') }
        @{ Id = 'winre_agent'; Group = 'system'; Risk = 0; Def = 0; Kind = 'path'; Key = 't_winre_agent'; Paths = @('%SD%\$WinREAgent') }
        @{ Id = 'winupdate_dl'; Group = 'system'; Risk = 0; Def = 1; Kind = 'path'; Key = 't_winupdate_dl'; Paths = @('%SR%\SoftwareDistribution\Download') }
        @{ Id = 'deliveryopt'; Group = 'system'; Risk = 0; Def = 1; Kind = 'path'; Key = 't_deliveryopt'; Paths = @('%PD%\Microsoft\Windows\DeliveryOptimization\Cache') }
        @{ Id = 'recycle';     Group = 'system'; Risk = 1; Def = 0; Kind = 'action'; Key = 't_recycle';    Action = 'RecycleAllDrives'; Paths = @('@drives') }

        # ---------------- браузеры ----------------
        @{ Id = 'chrome';      Group = 'browser'; Risk = 0; Def = 1; Kind = 'glob'; Key = 't_chrome';   Paths = @('%LA%\Google\Chrome\User Data\*\Cache', '%LA%\Google\Chrome\User Data\*\Code Cache', '%LA%\Google\Chrome\User Data\*\GPUCache', '%LA%\Google\Chrome\User Data\*\Service Worker\CacheStorage') }
        @{ Id = 'edge';        Group = 'browser'; Risk = 0; Def = 1; Kind = 'glob'; Key = 't_edge';     Paths = @('%LA%\Microsoft\Edge\User Data\*\Cache', '%LA%\Microsoft\Edge\User Data\*\Code Cache', '%LA%\Microsoft\Edge\User Data\*\GPUCache', '%LA%\Microsoft\Edge\User Data\*\Service Worker\CacheStorage') }
        @{ Id = 'brave';       Group = 'browser'; Risk = 0; Def = 1; Kind = 'glob'; Key = 't_brave';    Paths = @('%LA%\BraveSoftware\Brave-Browser\User Data\*\Cache', '%LA%\BraveSoftware\Brave-Browser\User Data\*\Code Cache', '%LA%\BraveSoftware\Brave-Browser\User Data\*\GPUCache') }
        @{ Id = 'vivaldi';     Group = 'browser'; Risk = 0; Def = 0; Kind = 'glob'; Key = 't_vivaldi';  Paths = @('%LA%\Vivaldi\User Data\*\Cache', '%LA%\Vivaldi\User Data\*\Code Cache', '%LA%\Vivaldi\User Data\*\GPUCache') }
        @{ Id = 'yandex';      Group = 'browser'; Risk = 0; Def = 0; Kind = 'glob'; Key = 't_yandex';   Paths = @('%LA%\Yandex\YandexBrowser\User Data\*\Cache', '%LA%\Yandex\YandexBrowser\User Data\*\Code Cache', '%LA%\Yandex\YandexBrowser\User Data\*\GPUCache') }
        @{ Id = 'chromium';    Group = 'browser'; Risk = 0; Def = 0; Kind = 'glob'; Key = 't_chromium'; Paths = @('%LA%\Chromium\User Data\*\Cache', '%LA%\Chromium\User Data\*\Code Cache') }
        @{ Id = 'opera';       Group = 'browser'; Risk = 0; Def = 0; Kind = 'path'; Key = 't_opera';     Paths = @('%RA%\Opera Software\Opera Stable\Cache', '%RA%\Opera Software\Opera Stable\Code Cache', '%RA%\Opera Software\Opera Stable\GPUCache', '%LA%\Opera Software\Opera Stable\Cache') }
        @{ Id = 'firefox';     Group = 'browser'; Risk = 0; Def = 0; Kind = 'glob'; Key = 't_firefox';  Paths = @('%LA%\Mozilla\Firefox\Profiles\*\cache2', '%LA%\Mozilla\Firefox\Profiles\*\startupCache') }

        # ---------------- личные данные ----------------
        @{ Id = 'browser_history'; Group = 'personal'; Risk = 1; Def = 0; Kind = 'glob'; Key = 't_browser_history'; Paths = @(
                '%LA%\Google\Chrome\User Data\*\History', '%LA%\Google\Chrome\User Data\*\History-journal', '%LA%\Google\Chrome\User Data\*\Cookies', '%LA%\Google\Chrome\User Data\*\Cookies-journal', '%LA%\Google\Chrome\User Data\*\Visited Links', '%LA%\Google\Chrome\User Data\*\Top Sites',
                '%LA%\Microsoft\Edge\User Data\*\History', '%LA%\Microsoft\Edge\User Data\*\History-journal', '%LA%\Microsoft\Edge\User Data\*\Cookies', '%LA%\Microsoft\Edge\User Data\*\Visited Links',
                '%LA%\BraveSoftware\Brave-Browser\User Data\*\History', '%LA%\BraveSoftware\Brave-Browser\User Data\*\Cookies',
                '%LA%\Yandex\YandexBrowser\User Data\*\History', '%LA%\Yandex\YandexBrowser\User Data\*\Cookies',
                '%LA%\Vivaldi\User Data\*\History', '%LA%\Vivaldi\User Data\*\Cookies',
                '%RA%\Opera Software\Opera Stable\History', '%RA%\Opera Software\Opera Stable\Cookies',
                '%LA%\Mozilla\Firefox\Profiles\*\places.sqlite', '%LA%\Mozilla\Firefox\Profiles\*\cookies.sqlite', '%LA%\Mozilla\Firefox\Profiles\*\downloads.sqlite'
            ) }

        # ---------------- обновления ----------------
        @{ Id = 'dns';         Group = 'update'; Risk = 0; Def = 0; Kind = 'action'; Key = 't_dns'; Action = 'DnsFlush' }

        # ---------------- обслуживание ----------------
        @{ Id = 'sfc';         Group = 'service'; Risk = 0; Def = 0; Kind = 'action'; Key = 't_sfc';      Action = 'SfcDism' }
        @{ Id = 'netreset';    Group = 'service'; Risk = 1; Def = 0; Kind = 'action'; Key = 't_netreset'; Action = 'NetworkReset' }
        @{ Id = 'orphans';     Group = 'service'; Risk = 1; Def = 0; Kind = 'action'; Key = 't_orphans';  Action = 'OrphanUninstallers' }
        @{ Id = 'drivers';     Group = 'service'; Risk = 1; Def = 0; Kind = 'action'; Key = 't_drivers';  Action = 'OrphanDrivers' }

        # ---------------- действия ----------------
        @{ Id = 'dism';        Group = 'action'; Risk = 1; Def = 0; Kind = 'action'; Key = 't_dism';      Action = 'DismCleanup' }
        @{ Id = 'eventlogs';   Group = 'action'; Risk = 1; Def = 0; Kind = 'action'; Key = 't_eventlogs'; Action = 'EventLogs' }

        # ---------------- сложная очистка ----------------
        @{ Id = 'winold';      Group = 'hard'; Risk = 1; Def = 0; Kind = 'path'; Key = 't_winold';    Paths = @('%SD%\Windows.old') }
        @{ Id = 'winold_bt';   Group = 'hard'; Risk = 1; Def = 0; Kind = 'path'; Key = 't_winold_bt'; Paths = @('%SD%\$Windows.~BT') }
        @{ Id = 'winold_ws';   Group = 'hard'; Risk = 1; Def = 0; Kind = 'path'; Key = 't_winold_ws'; Paths = @('%SD%\$Windows.~WS') }
        @{ Id = 'vss_old';     Group = 'hard'; Risk = 1; Def = 0; Kind = 'action'; Key = 't_vss_old';   Action = 'VssOld' }
        @{ Id = 'hibernate';   Group = 'hard'; Risk = 1; Def = 0; Kind = 'action'; Key = 't_hibernate'; Action = 'Hibernate' }
    )
}
