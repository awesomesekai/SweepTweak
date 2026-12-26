/* SweepTweak — дополнительный каталог твиков оптимизации.
   Данные разделены с app.js, чтобы новые твики добавлялись в одном месте. */
var OPT_CATS = [
  { id: 'perf', icon: 'i-gauge', ru: { title: 'Производительность', desc: 'Твики, которые снижают фоновую нагрузку и ускоряют отклик системы.' }, en: { title: 'Performance', desc: 'Reduce background load and improve system responsiveness.' } },
  { id: 'power', icon: 'i-bolt', ru: { title: 'Питание', desc: 'Планы питания и энергосбережение.' }, en: { title: 'Power', desc: 'Power plans and energy saving.' } },
  { id: 'games', icon: 'i-spark', ru: { title: 'Игры', desc: 'Задержки ввода, планирование GPU и фоновая запись.' }, en: { title: 'Gaming', desc: 'Input latency, GPU scheduling and background recording.' } },
  { id: 'network', icon: 'i-refresh', ru: { title: 'Сеть', desc: 'Сетевые ограничения и локальное разрешение имён.' }, en: { title: 'Network', desc: 'Network throttling and local name resolution.' } },
  { id: 'privacy', icon: 'i-shield', ru: { title: 'Приватность', desc: 'Телеметрия, реклама и фоновая активность приложений.' }, en: { title: 'Privacy', desc: 'Telemetry, ads and background app activity.' } },
  { id: 'ui', icon: 'i-layers', ru: { title: 'Интерфейс', desc: 'Проводник, панель задач и визуальные эффекты.' }, en: { title: 'Interface', desc: 'Explorer, taskbar and visual effects.' } },
  { id: 'services', icon: 'i-sliders', ru: { title: 'Службы', desc: 'Необязательные фоновые службы Windows.' }, en: { title: 'Services', desc: 'Optional Windows background services.' } },
  { id: 'system', icon: 'i-cpu', ru: { title: 'Система', desc: 'Обновления, обслуживание и системные функции.' }, en: { title: 'System', desc: 'Updates, maintenance and system features.' } }
];

var OPT_EXTRA = [
  {
    id: 'search-indexing', cat: 'perf', admin: true, reboot: true, risk: false,
    ru: { title: 'Индексация Windows Search', summary: 'Отключает фоновую службу поиска WSearch.', what: 'Переводит службу WSearch в отключённое состояние и останавливает её. Windows перестаёт постоянно обновлять поисковый индекс файлов.', why: 'Снижает фоновую нагрузку на диск и процессор. Поиск по файлам в Проводнике и меню «Пуск» может работать медленнее и находить не всё.', caution: 'Отключайте, только если не пользуетесь поиском по файлам. Для возврата включите твик обратно — SweepTweak восстановит службу.' },
    en: { title: 'Windows Search indexing', summary: 'Disables the background WSearch service.', what: 'Disables and stops WSearch. Windows stops continuously updating the file search index.', why: 'Lowers background disk and CPU activity. File search in Explorer and the Start menu may become slower and miss results.', caution: 'Only disable if you do not rely on file search. Revert the tweak to restore the service.' }
  },
  {
    id: 'fast-startup-off', cat: 'power', admin: true, reboot: true, risk: false,
    ru: { title: 'Быстрый запуск Windows', summary: 'Делает выключение полным, без гибридной гибернации ядра.', what: 'Отключает HiberbootEnabled: при выключении Windows завершает ядро полностью, а не сохраняет его в файл гибернации.', why: 'Помогает, если после выключения накапливаются ошибки или драйверы не обновляются до перезагрузки. Включение после выключения может стать чуть дольше.', caution: 'Особенно заметно на HDD; на ноутбуках меняет сценарий быстрого включения.' },
    en: { title: 'Windows Fast Startup', summary: 'Makes shutdown complete, without kernel hibernation.', what: 'Disables HiberbootEnabled: Windows fully shuts down the kernel instead of saving it to the hibernation file.', why: 'Helps if errors accumulate after shutdown or drivers only update after a restart. Booting after shutdown may take slightly longer.', caution: 'Most noticeable on HDDs; on laptops it changes the quick startup scenario.' }
  },
  {
    id: 'game-mode', cat: 'games', admin: false, reboot: false, risk: false,
    ru: { title: 'Игровой режим Windows', summary: 'Включает автоматический Game Mode для запущенных игр.', what: 'Устанавливает AutoGameModeEnabled и AllowAutoGameMode = 1. Windows автоматически распознаёт игру и выделяет ей ресурсы, приостанавливая часть фоновых задач.', why: 'Может уменьшить фоновые помехи во время игры; эффект на современных ПК зависит от конкретной игры.', caution: 'Не заменяет настройки драйвера. Если Game Mode уже включён системой, твик показан активным без сохранённого отката.' },
    en: { title: 'Windows Game Mode', summary: 'Enables automatic Game Mode for running games.', what: 'Sets AutoGameModeEnabled and AllowAutoGameMode = 1. Windows recognises a game and gives it resources while pausing some background work.', why: 'May reduce background interference during games; the effect on modern PCs depends on the game.', caution: 'Does not replace driver settings. If Game Mode is already on, the tweak is shown active without a saved rollback.' }
  },
  {
    id: 'system-responsiveness', cat: 'games', admin: true, reboot: true, risk: false,
    ru: { title: 'Отзывчивость мультимедиа (MMCSS)', summary: 'Уменьшает резерв CPU для фоновых мультимедиа-задач.', what: 'Устанавливает SystemResponsiveness = 10: Windows резервирует меньшую долю процессорного времени для низкоприоритетных мультимедиа-потоков.', why: 'Активные игры и приложения получают больше CPU; может помочь при микрозадержках.', caution: 'Слишком низкое значение иногда ухудшает фоновое воспроизведение аудио и видео.' },
    en: { title: 'Multimedia responsiveness (MMCSS)', summary: 'Reduces CPU reserved for low-priority multimedia tasks.', what: 'Sets SystemResponsiveness = 10: Windows reserves a smaller share of CPU time for low-priority multimedia threads.', why: 'Active games and apps get more CPU; may help with micro-stutters.', caution: 'A very low value can sometimes degrade background audio or video playback.' }
  },
  {
    id: 'network-throttling', cat: 'network', admin: true, reboot: true, risk: false,
    ru: { title: 'Снятие сетевого троттлинга', summary: 'Отключает ограничение сетевого трафика для мультимедиа-задач.', what: 'Устанавливает NetworkThrottlingIndex = 0xFFFFFFFF: Windows перестаёт ограничивать мультимедийный сетевой трафик до 100 пакетов в миллисекунду.', why: 'Может снизить рывки и задержки в онлайн-играх и потоковом видео при активной сети.', caution: 'Ограничение было защитой от перегрузки. На слабом CPU или проблемной сети эффект может быть обратным.' },
    en: { title: 'Disable network throttling', summary: 'Removes the network traffic limit for multimedia tasks.', what: 'Sets NetworkThrottlingIndex = 0xFFFFFFFF: Windows stops limiting multimedia network traffic to 100 packets per millisecond.', why: 'May reduce stutters and latency in online games and streaming video on a busy network.', caution: 'The limit protects against overload. On a slow CPU or unstable network the effect may be opposite.' }
  },
  {
    id: 'llmnr-off', cat: 'network', admin: true, reboot: true, risk: false,
    ru: { title: 'LLMNR (локальное разрешение имён)', summary: 'Отключает multicast-разрешение имён в локальной сети.', what: 'Задаёт EnableMulticast = 0 в политике DNS-клиента: Windows перестаёт рассылать LLMNR-запросы для имён, которые не удалось разрешить через DNS.', why: 'Меньше широковещательного трафика и одна из распространённых техник атаки локальной сети закрыта.', caution: 'Старые сетевые устройства и общие папки без DNS могут перестать находиться по имени.' },
    en: { title: 'LLMNR (local name resolution)', summary: 'Disables multicast name resolution on the local network.', what: 'Sets EnableMulticast = 0 in the DNS client policy: Windows stops sending LLMNR queries for names DNS could not resolve.', why: 'Less broadcast traffic and one common local-network attack technique is closed.', caution: 'Older network devices and shared folders without DNS may no longer resolve by name.' }
  },
  {
    id: 'background-apps', cat: 'privacy', admin: false, reboot: false, risk: false,
    ru: { title: 'Фоновые приложения UWP', summary: 'Запрещает магазинным приложениям работать в фоне.', what: 'Устанавливает GlobalUserDisabled = 1 для BackgroundAccessApplications: приложения из Microsoft Store не могут выполнять фоновые задачи.', why: 'Меньше фоновой нагрузки и пробуждений; полезно для батареи и приватности.', caution: 'Могут перестать приходить push-уведомления и обновляться данные почты и календаря в фоне.' },
    en: { title: 'UWP background apps', summary: 'Stops Store apps from running in the background.', what: 'Sets GlobalUserDisabled = 1 for BackgroundAccessApplications: Microsoft Store apps cannot run background tasks.', why: 'Less background load and fewer wake-ups; good for battery and privacy.', caution: 'Push notifications and background mail or calendar updates may stop.' }
  },
  {
    id: 'tailored-experiences', cat: 'privacy', admin: false, reboot: false, risk: false,
    ru: { title: 'Персонализированные рекомендации', summary: 'Отключает советы, предложения и автоматическую установку приложений.', what: 'Обнуляет набор параметров ContentDeliveryManager: подсказки Windows, предложения в меню «Пуск» и Параметрах, молчаливую установку рекомендованных приложений.', why: 'Меньше рекламы и лишних фоновых загрузок; интерфейс становится спокойнее.', caution: 'Некоторые советы и рекомендованные приложения не появятся автоматически — их можно установить вручную.' },
    en: { title: 'Personalised suggestions', summary: 'Turns off tips, suggestions and automatic app installation.', what: 'Clears a set of ContentDeliveryManager values: Windows tips, Start and Settings suggestions, and silent installation of recommended apps.', why: 'Less advertising and background downloading; a calmer interface.', caution: 'Some tips and recommended apps will not appear automatically — install them manually if needed.' }
  },
  {
    id: 'error-reporting', cat: 'privacy', admin: true, reboot: false, risk: false,
    ru: { title: 'Отчёты об ошибках Windows', summary: 'Отключает службу WerSvc и отправку отчётов об ошибках.', what: 'Устанавливает политику Disabled = 1 для Windows Error Reporting и переводит службу WerSvc в отключённое состояние.', why: 'Меньше фоновой активности и отправляемых диагностических данных; выше приватность.', caution: 'Microsoft не будет получать автоматические отчёты о сбоях; диагностировать проблемы придётся по журналам.' },
    en: { title: 'Windows Error Reporting', summary: 'Disables the WerSvc service and crash report uploads.', what: 'Sets the Windows Error Reporting Disabled policy to 1 and disables the WerSvc service.', why: 'Less background activity and fewer diagnostic uploads; better privacy.', caution: 'Microsoft will not receive automatic crash reports; troubleshoot with logs instead.' }
  },
  {
    id: 'file-ext', cat: 'ui', admin: false, reboot: false, risk: false,
    ru: { title: 'Показывать расширения файлов', summary: 'Делает расширения видимыми в Проводнике.', what: 'Устанавливает HideFileExt = 0 в параметрах Проводника.', why: 'Проще понимать тип файла и не открыть по ошибке подозрительный документ.', caution: 'Ни на что не влияет, кроме отображения.' },
    en: { title: 'Show file extensions', summary: 'Makes file extensions visible in Explorer.', what: 'Sets HideFileExt = 0 in Explorer settings.', why: 'Makes file types clear and avoids opening an unexpected document by mistake.', caution: 'Display only; nothing else changes.' }
  },
  {
    id: 'hidden-files', cat: 'ui', admin: false, reboot: false, risk: false,
    ru: { title: 'Показывать скрытые файлы', summary: 'Включает показ скрытых файлов и папок.', what: 'Устанавливает Hidden = 1 в параметрах Проводника.', why: 'Удобно для обслуживания системы и поиска забытых данных.', caution: 'Будьте аккуратнее при удалении: можно случайно затронуть служебные файлы.' },
    en: { title: 'Show hidden files', summary: 'Shows hidden files and folders.', what: 'Sets Hidden = 1 in Explorer settings.', why: 'Useful for system maintenance and finding forgotten data.', caution: 'Be careful when deleting files: service files may become visible.' }
  },
  {
    id: 'transparency-off', cat: 'ui', admin: false, reboot: false, risk: false,
    ru: { title: 'Отключить прозрачность', summary: 'Убирает полупрозрачные панели и акриловый эффект.', what: 'Устанавливает EnableTransparency = 0 в параметрах персонализации.', why: 'Снижает нагрузку на GPU и делает интерфейс строже; полезно на слабых ПК.', caution: 'Внешний вид станет менее эффектным; значки и темы не меняются.' },
    en: { title: 'Turn off transparency', summary: 'Removes translucent panels and the acrylic effect.', what: 'Sets EnableTransparency = 0 in personalisation settings.', why: 'Reduces GPU load and makes the interface stricter; useful on low-end PCs.', caution: 'The look becomes less flashy; icons and themes are unchanged.' }
  },
  {
    id: 'window-animations', cat: 'ui', admin: false, reboot: true, risk: false,
    ru: { title: 'Анимации окон и панели задач', summary: 'Отключает плавное сворачивание окон и анимации панели задач.', what: 'Устанавливает MinAnimate = 0 и TaskbarAnimations = 0. Окна и панель задач меняются без анимации.', why: 'Интерфейс может ощущаться быстрее, особенно на слабом ПК.', caution: 'После изменения может потребоваться перезапуск Проводника или выход из системы.' },
    en: { title: 'Window and taskbar animations', summary: 'Disables smooth window transitions and taskbar animations.', what: 'Sets MinAnimate = 0 and TaskbarAnimations = 0. Windows and the taskbar switch without animation.', why: 'The interface may feel faster, especially on a low-end PC.', caution: 'Restart Explorer or sign out after changing.' }
  },
  {
    id: 'menu-delay', cat: 'ui', admin: false, reboot: false, risk: false,
    ru: { title: 'Задержка контекстного меню', summary: 'Убирает паузу перед появлением меню.', what: 'Устанавливает MenuShowDelay = 0: контекстные меню и подменю открываются без задержки.', why: 'Меню реагируют быстрее, меньше ощущения залипания.', caution: 'Может понадобиться выход из системы.' },
    en: { title: 'Context menu delay', summary: 'Removes the pause before menus appear.', what: 'Sets MenuShowDelay = 0: context menus and submenus open without delay.', why: 'Menus respond faster with less perceived lag.', caution: 'Signing out may be required.' }
  },
  {
    id: 'taskbar-seconds', cat: 'ui', admin: false, reboot: false, risk: false,
    ru: { title: 'Секунды в часах на панели задач', summary: 'Показывает секунды рядом с часами (Windows 11).', what: 'Устанавливает ShowSecondsInSystemClock = 1.', why: 'Удобно для точного времени и диагностики.', caution: 'На Windows 10 параметр может не действовать. Изменение вступает в силу сразу или после перезапуска Проводника.' },
    en: { title: 'Taskbar clock seconds', summary: 'Shows seconds next to the clock (Windows 11).', what: 'Sets ShowSecondsInSystemClock = 1.', why: 'Handy for precise time and diagnostics.', caution: 'May have no effect on Windows 10. It applies immediately or after restarting Explorer.' }
  },
  {
    id: 'taskbar-left', cat: 'ui', admin: false, reboot: false, risk: false,
    ru: { title: 'Панель задач слева', summary: 'Выравнивает кнопки панели задач по левому краю (Windows 11).', what: 'Устанавливает TaskbarAl = 0.', why: 'Привычнее тем, кто перешёл с Windows 10; меньше движения мыши.', caution: 'Windows 10 игнорирует параметр. В Windows 11 применится после перезапуска Проводника.' },
    en: { title: 'Left-aligned taskbar', summary: 'Aligns taskbar buttons to the left (Windows 11).', what: 'Sets TaskbarAl = 0.', why: 'Familiar for people coming from Windows 10 and requires less mouse travel.', caution: 'Windows 10 ignores this value. Windows 11 applies it after Explorer restarts.' }
  },
  {
    id: 'taskbar-end-task', cat: 'ui', admin: false, reboot: false, risk: false,
    ru: { title: '«Завершить задачу» в меню панели задач', summary: 'Добавляет команду завершения приложения в контекстное меню панели задач.', what: 'Устанавливает TaskbarEndTask = 1.', why: 'Позволяет быстро закрыть зависшее приложение правой кнопкой по кнопке на панели задач.', caution: 'Работает в Windows 11 22H2 и новее.' },
    en: { title: '“End task” on the taskbar', summary: 'Adds an End task command to the taskbar context menu.', what: 'Sets TaskbarEndTask = 1.', why: 'Right-click an app button to close a frozen app quickly.', caution: 'Available on Windows 11 22H2 and newer.' }
  },
  {
    id: 'launch-this-pc', cat: 'ui', admin: false, reboot: false, risk: false,
    ru: { title: 'Проводник открывает «Этот компьютер»', summary: 'Меняет стартовую папку Проводника на список дисков.', what: 'Устанавливает LaunchTo = 1.', why: 'Сразу видны диски и папки — не нужно переходить из «Домой» или загрузок.', caution: 'Некоторые сборки Windows 11 могут игнорировать параметр.' },
    en: { title: 'Explorer opens “This PC”', summary: 'Changes the Explorer starting folder to the drive list.', what: 'Sets LaunchTo = 1.', why: 'Drives and folders are immediately visible instead of Home or Downloads.', caution: 'Some Windows 11 builds may ignore this value.' }
  },
  {
    id: 'web-search-off', cat: 'ui', admin: false, reboot: false, risk: false,
    ru: { title: 'Веб-подсказки в поиске', summary: 'Отключает веб-предложения в поиске меню «Пуск».', what: 'Устанавливает DisableSearchBoxSuggestions = 1 в пользовательской политике Проводника.', why: 'Поиск по приложениям и файлам идёт без веб-ссылок и рекламы, интерфейс чище.', caution: 'Веб-поиск через браузер продолжит работать. На некоторых сборках Windows параметр может не применяться.' },
    en: { title: 'Web suggestions in search', summary: 'Turns off web suggestions in the Start menu search.', what: 'Sets DisableSearchBoxSuggestions = 1 in the Explorer user policy.', why: 'App and file search stays free of web links and ads; a cleaner interface.', caution: 'Web search in a browser still works. Some Windows builds may ignore this policy.' }
  },
  {
    id: 'widgets-off', cat: 'ui', admin: true, reboot: false, risk: false,
    ru: { title: 'Виджеты Windows', summary: 'Отключает панель виджетов (Windows 11).', what: 'Устанавливает AllowNewsAndInterests = 0 в политике Dsh.', why: 'Убирает ленты новостей и фоновую загрузку данных; меньше отвлечений.', caution: 'Требует Windows 11; на Windows 10 параметр не действует.' },
    en: { title: 'Windows widgets', summary: 'Disables the widgets panel (Windows 11).', what: 'Sets AllowNewsAndInterests = 0 in the Dsh policy.', why: 'Removes news feeds and background data loading; fewer distractions.', caution: 'Requires Windows 11; it has no effect on Windows 10.' }
  },
  {
    id: 'copilot-off', cat: 'ui', admin: false, reboot: false, risk: false,
    ru: { title: 'Windows Copilot', summary: 'Скрывает и отключает Copilot в Windows 11.', what: 'Устанавливает TurnOffWindowsCopilot = 1 в пользовательской политике.', why: 'Убирает кнопку и фоновые запросы ассистента; больше приватности.', caution: 'В новых сборках Windows 11 функция может управляться иначе. Другие приложения не меняются.' },
    en: { title: 'Windows Copilot', summary: 'Hides and disables Copilot in Windows 11.', what: 'Sets TurnOffWindowsCopilot = 1 in the user policy.', why: 'Removes the button and background assistant requests; better privacy.', caution: 'Newer Windows 11 builds may control the feature differently. Other apps are unaffected.' }
  },
  {
    id: 'spooler-off', cat: 'services', admin: true, reboot: false, risk: false,
    ru: { title: 'Диспетчер печати (Print Spooler)', summary: 'Отключает службу печати Spooler.', what: 'Переводит Spooler в отключённое состояние и останавливает службу.', why: 'Меньше фоновых процессов и меньше поверхность атаки, если принтер не используется.', caution: 'Печать на принтерах и PDF-принтерах перестанет работать до возврата твика.' },
    en: { title: 'Print Spooler service', summary: 'Disables the Spooler printing service.', what: 'Sets Spooler to disabled and stops the service.', why: 'Fewer background processes and less attack surface if no printer is used.', caution: 'Printing to printers and PDF printers stops until the tweak is reverted.' }
  },
  {
    id: 'mapsbroker-off', cat: 'services', admin: true, reboot: false, risk: false,
    ru: { title: 'Загруженные карты (MapsBroker)', summary: 'Отключает службу офлайн-карт.', what: 'Переводит MapsBroker в отключённое состояние и останавливает службу.', why: 'Не используется на ПК без встроенных карт; освобождает небольшой объём памяти.', caution: 'Приложение «Карты» и загрузка офлайн-карт могут перестать работать.' },
    en: { title: 'Offline maps (MapsBroker)', summary: 'Disables the offline maps service.', what: 'Sets MapsBroker to disabled and stops the service.', why: 'Not needed on a PC without built-in maps; frees a small amount of memory.', caution: 'The Maps app and offline map downloads may stop working.' }
  },
  {
    id: 'remote-registry-off', cat: 'services', admin: true, reboot: false, risk: false,
    ru: { title: 'Удалённый реестр (RemoteRegistry)', summary: 'Отключает удалённый доступ к реестру.', what: 'Переводит службу RemoteRegistry в отключённое состояние и останавливает её.', why: 'Снижает поверхность атаки; для домашнего ПК служба обычно не нужна.', caution: 'Удалённая диагностика и администрирование через реестр станут недоступны.' },
    en: { title: 'Remote Registry', summary: 'Disables remote registry access.', what: 'Sets RemoteRegistry to disabled and stops the service.', why: 'Reduces attack surface; a home PC usually does not need this service.', caution: 'Remote diagnostics and administration through the registry become unavailable.' }
  },
  {
    id: 'dmwappush-off', cat: 'services', admin: true, reboot: false, risk: false,
    ru: { title: 'Push-уведомления WAP (dmwappushservice)', summary: 'Отключает вспомогательную службу WAP push.', what: 'Переводит dmwappushservice в отключённое состояние и останавливает её.', why: 'Меньше фоновых служб и диагностического трафика.', caution: 'Некоторые корпоративные сценарии управления устройствами могут не работать.' },
    en: { title: 'WAP push messaging (dmwappushservice)', summary: 'Disables the WAP push helper service.', what: 'Sets dmwappushservice to disabled and stops the service.', why: 'Fewer background services and less diagnostic traffic.', caution: 'Some enterprise device management scenarios may not work.' }
  },
  {
    id: 'wmpnetworksvc-off', cat: 'services', admin: true, reboot: false, risk: false,
    ru: { title: 'Сетевой доступ Windows Media Player', summary: 'Отключает общий доступ к медиабиблиотеке по сети.', what: 'Переводит WMPNetworkSvc в отключённое состояние и останавливает службу.', why: 'Не нужна, если вы не раздаёте музыку и видео по сети; меньше фоновых служб.', caution: 'Сетевой доступ к медиатеке Windows Media Player перестанет работать.' },
    en: { title: 'Windows Media Player Network Sharing', summary: 'Disables media library sharing over the network.', what: 'Sets WMPNetworkSvc to disabled and stops the service.', why: 'Not needed unless you share music and video over the network; fewer background services.', caution: 'Windows Media Player network media sharing stops working.' }
  },
  {
    id: 'auto-maintenance', cat: 'system', admin: true, reboot: false, risk: false,
    ru: { title: 'Автоматическое обслуживание Windows', summary: 'Отключает фоновое обслуживание по расписанию.', what: 'Устанавливает MaintenanceDisabled = 1: Windows перестаёт запускать автоматическое обслуживание по расписанию — фоновую дефрагментацию, обновление компонентов и другие задачи обслуживания.', why: 'Меньше внезапных фоновых нагрузок и пробуждений диска.', caution: 'Некоторые задачи обслуживания придётся запускать вручную. Это не отключает Windows Update.' },
    en: { title: 'Automatic Windows Maintenance', summary: 'Turns off scheduled background maintenance.', what: 'Sets MaintenanceDisabled = 1: Windows stops scheduled maintenance such as background defragmentation and component updates.', why: 'Fewer unexpected background loads and disk wake-ups.', caution: 'Some maintenance tasks will need to be run manually. Windows Update is not disabled.' }
  },
  {
    id: 'delivery-optimization', cat: 'system', admin: true, reboot: false, risk: false,
    ru: { title: 'Delivery Optimization (P2P-обновления)', summary: 'Отключает раздачу обновлений другим ПК.', what: 'Устанавливает DODownloadMode = 0 в политике Delivery Optimization: обновления скачиваются только с серверов Microsoft, без обмена с другими ПК.', why: 'Экономит трафик и не перегружает локальный канал.', caution: 'Загрузка обновлений может идти чуть медленнее. Сами обновления Windows не отключаются.' },
    en: { title: 'Delivery Optimization (P2P updates)', summary: 'Stops sharing updates with other PCs.', what: 'Sets DODownloadMode = 0 in the Delivery Optimization policy: updates come only from Microsoft servers, without peer-to-peer sharing.', why: 'Saves bandwidth and avoids loading the local network.', caution: 'Update downloads may be slightly slower. Windows updates themselves are not disabled.' }
  },
  {
    id: 'driver-updates', cat: 'system', admin: true, reboot: false, risk: false,
    ru: { title: 'Автообновление драйверов через Windows Update', summary: 'Запрещает Windows автоматически искать и ставить драйверы.', what: 'Устанавливает SearchOrderConfig = 0: Windows перестаёт запрашивать драйверы через Windows Update.', why: 'Рабочие драйверы не подменяются неожиданными версиями; меньше риск нестабильности после обновлений.', caution: 'Драйверы придётся обновлять вручную с сайта производителя. Обновления безопасности Windows продолжат устанавливаться.' },
    en: { title: 'Automatic driver updates via Windows Update', summary: 'Stops Windows from automatically finding and installing drivers.', what: 'Sets SearchOrderConfig = 0: Windows stops requesting drivers through Windows Update.', why: 'Working drivers are not replaced by unexpected versions; less risk of instability after updates.', caution: 'Update drivers manually from the vendor website. Windows security updates still install.' }
  },
  {
    id: 'store-auto-update', cat: 'system', admin: true, reboot: false, risk: false,
    ru: { title: 'Автообновление приложений Microsoft Store', summary: 'Запрещает автоматическое скачивание обновлений приложений Store.', what: 'Устанавливает AutoDownload = 2 в политике Microsoft Store.', why: 'Приложения не обновляются внезапно в фоне; обновления можно устанавливать вручную.', caution: 'В Microsoft Store может понадобиться ручное обновление. Некоторые сборки Windows 11 используют другие политики.' },
    en: { title: 'Microsoft Store app auto-updates', summary: 'Stops automatic download of Store app updates.', what: 'Sets AutoDownload = 2 in the Microsoft Store policy.', why: 'Apps are not updated unexpectedly in the background; updates can be installed manually.', caution: 'You may need to update apps manually in Microsoft Store. Some Windows 11 builds use different policies.' }
  }
];


OPT_EXTRA = OPT_EXTRA.concat([
  {
    id: 'classic-context-menu', cat: 'ui', admin: false, reboot: true, risk: false,
    ru: { title: 'Классическое контекстное меню', summary: 'Возвращает меню правой кнопки в стиле Windows 10.', what: 'Отключает новое контекстное меню Windows 11: правая кнопка мыши сразу показывает полный список команд без пункта «Показать дополнительные параметры».', why: 'Быстрее доступ к нужным командам, особенно если вы часто пользуетесь расширениями Проводника.', caution: 'Работает в Windows 11. Для применения перезапустите Проводник или выйдите из системы.' },
    en: { title: 'Classic context menu', summary: 'Brings back the Windows 10-style right-click menu.', what: 'Disables the new Windows 11 context menu: right-click immediately shows the full command list without “Show more options”.', why: 'Faster access to the commands you need, especially for Explorer extensions.', caution: 'Windows 11 only. Restart Explorer or sign out to apply.' }
  },
  {
    id: 'desktop-this-pc', cat: 'ui', admin: false, reboot: false, risk: false,
    ru: { title: 'Значок «Этот компьютер» на рабочем столе', summary: 'Показывает ярлык «Этот компьютер» на рабочем столе.', what: 'Сбрасывает HideDesktopIcons\\NewStartPanel для значка «Этот компьютер»: скрытие отключается.', why: 'Быстрый доступ к дискам и папкам прямо с рабочего стола.', caution: 'Если значок скрыт групповой политикой или другой программой, твик может не сработать.' },
    en: { title: '“This PC” desktop icon', summary: 'Shows the This PC icon on the desktop.', what: 'Clears HideDesktopIcons\\NewStartPanel for This PC so the icon is no longer hidden.', why: 'Quick access to drives and folders straight from the desktop.', caution: 'If the icon is hidden by Group Policy or another program, the tweak may not work.' }
  },
  {
    id: 'track-recent', cat: 'privacy', admin: false, reboot: false, risk: false,
    ru: { title: 'Недавние документы в меню «Пуск»', summary: 'Отключает учёт недавно открытых документов и приложений.', what: 'Обнуляет Start_TrackDocs и Start_TrackProgs: Windows не добавляет недавние документы и программы в список «Пуск».', why: 'Больше приватности и меньше лишних записей в меню «Пуск».', caution: 'История просмотра в других программах не затрагивается; список «Недавние» станет пустым.' },
    en: { title: 'Recent documents in Start', summary: 'Stops tracking recently opened documents and apps.', what: 'Zeroes Start_TrackDocs and Start_TrackProgs: Windows stops adding recent documents and programs to the Start menu.', why: 'More privacy and fewer entries in the Start menu.', caution: 'History in other apps is not affected; the Recent list will become empty.' }
  },
  {
    id: 'windows-feedback', cat: 'privacy', admin: false, reboot: false, risk: false,
    ru: { title: 'Запросы отзывов Windows', summary: 'Запрещает Windows периодически просить отзыв.', what: 'Устанавливает NumberOfSIUFInPeriod = 0 в параметрах Siuf.', why: 'Меньше всплывающих запросов обратной связи.', caution: 'Это не отключает телеметрию полностью — для неё есть отдельный твик.' },
    en: { title: 'Windows feedback prompts', summary: 'Stops Windows from periodically asking for feedback.', what: 'Sets NumberOfSIUFInPeriod = 0 in the Siuf rules.', why: 'Fewer pop-up requests for feedback.', caution: 'This does not disable telemetry completely — use the separate telemetry tweak for that.' }
  },
  {
    id: 'qos-reserve', cat: 'network', admin: true, reboot: false, risk: false,
    ru: { title: 'QoS: резерв пропускной способности', summary: 'Отключает резервирование 20% канала для QoS.', what: 'Устанавливает NonBestEffortLimit = 0 в политике QoS: Windows не оставляет фоновым QoS-потокам резерв канала.', why: 'Вся пропускная способность доступна приложениям и играм, если канал загружен.', caution: 'Современные драйверы и так не резервируют канал постоянно; на быстром интернете эффект может быть незаметен.' },
    en: { title: 'QoS: reserved bandwidth', summary: 'Removes the default 20% QoS bandwidth reservation.', what: 'Sets NonBestEffortLimit = 0 in the QoS policy: Windows no longer reserves a share of the link for background QoS traffic.', why: 'All bandwidth is available to apps and games on a busy connection.', caution: 'Modern drivers rarely reserve bandwidth continuously; the effect may be unnoticeable on a fast connection.' }
  },
  {
    id: 'long-paths', cat: 'system', admin: true, reboot: true, risk: false,
    ru: { title: 'Длинные пути файлов', summary: 'Включает пути к файлам длиннее 260 символов.', what: 'Устанавливает LongPathsEnabled = 1: Windows и приложения с поддержкой этой функции могут работать с длинными путями.', why: 'Глубокие папки и проекты с длинными путями перестают падать с ошибкой «слишком длинный путь».', caution: 'Приложения, не поддерживающие длинные пути, всё равно могут ошибаться. Нужна перезагрузка.' },
    en: { title: 'Long file paths', summary: 'Enables file paths longer than 260 characters.', what: 'Sets LongPathsEnabled = 1: Windows and apps that support this feature can use long paths.', why: 'Deep folders and projects stop failing with “path too long” errors.', caution: 'Apps without long-path support may still fail. A restart is required.' }
  },
  {
    id: 'ntfs-last-access', cat: 'perf', admin: true, reboot: false, risk: false,
    ru: { title: 'Время последнего доступа NTFS', summary: 'Отключает обновление времени последнего доступа к файлам.', what: 'Устанавливает NtfsDisableLastAccessUpdate = 1: NTFS перестаёт обновлять поле последнего доступа при каждом чтении.', why: 'Меньше лишних записей на диск и фоновой активности; обычно не влияет на работу.', caution: 'Некоторые программы резервного копирования и индексаторы могут использовать время последнего доступа.' },
    en: { title: 'NTFS last access time', summary: 'Stops updating the last-access time of files.', what: 'Sets NtfsDisableLastAccessUpdate = 1: NTFS no longer updates the last-access field on every read.', why: 'Fewer disk writes and less background activity; usually no visible impact.', caution: 'Some backup and indexing programs may rely on last-access time.' }
  },
  {
    id: 'ntfs-8dot3', cat: 'perf', admin: true, reboot: true, risk: true,
    ru: { title: 'Короткие имена NTFS 8.3', summary: 'Запрещает создание коротких имён для новых файлов.', what: 'Устанавливает NtfsDisable8dot3NameCreation = 1: NTFS не создаёт дополнительное короткое имя для новых файлов.', why: 'Чуть меньше служебных записей и быстрее операции с большим количеством новых файлов.', caution: 'Старые программы и некоторые установщики могут ожидать короткие имена 8.3. Нужна перезагрузка.' },
    en: { title: 'NTFS 8.3 short names', summary: 'Stops creating short names for new files.', what: 'Sets NtfsDisable8dot3NameCreation = 1: NTFS stops creating an extra short name for each new file.', why: 'Fewer metadata writes and faster operations when creating many files.', caution: 'Legacy apps and some installers may expect 8.3 names. A restart is required.' }
  },
  {
    id: 'large-system-cache', cat: 'perf', admin: true, reboot: true, risk: true,
    ru: { title: 'Большой системный кэш', summary: 'Смещает баланс памяти в сторону файлового кэша.', what: 'Устанавливает LargeSystemCache = 1: Windows выделяет больший кэш для файлов и дисковых операций.', why: 'Может ускорить частое чтение файлов и работу с большими массивами данных.', caution: 'На ПК с 8 ГБ RAM и меньше может уменьшить память, доступную приложениям. Нужна перезагрузка.' },
    en: { title: 'Large system cache', summary: 'Shifts the memory balance toward the file cache.', what: 'Sets LargeSystemCache = 1: Windows gives more cache to file and disk operations.', why: 'May speed up frequent file reads and work with large data sets.', caution: 'On a PC with 8 GB RAM or less it can reduce memory available to apps. A restart is required.' }
  },
  {
    id: 'disable-paging-executive', cat: 'perf', admin: true, reboot: true, risk: true,
    ru: { title: 'Ядро без выгрузки в файл подкачки', summary: 'Запрещает выгружать часть ядра Windows в pagefile.', what: 'Устанавливает DisablePagingExecutive = 1: драйверы и код ядра остаются в оперативной памяти.', why: 'Может уменьшить задержки, связанные с обращением к файлу подкачки.', caution: 'Требует достаточно RAM. На системах с малым объёмом памяти может ухудшить отзывчивость. Нужна перезагрузка.' },
    en: { title: 'Keep kernel out of the pagefile', summary: 'Stops Windows from paging part of the kernel to disk.', what: 'Sets DisablePagingExecutive = 1: drivers and kernel code stay in RAM.', why: 'May reduce latency caused by pagefile access.', caution: 'Needs enough RAM. On low-memory systems it can hurt responsiveness. A restart is required.' }
  },
  {
    id: 'activity-history', cat: 'privacy', admin: true, reboot: false, risk: false,
    ru: { title: 'История действий Windows', summary: 'Отключает журнал действий и загрузку истории в облако.', what: 'Устанавливает EnableActivityFeed, PublishUserActivities и UploadUserActivities = 0 в политике Windows.', why: 'Меньше истории для «Хронологии» и меньше данных, которые отправляются в Microsoft.', caution: 'Если раньше использовалась «Хронология», прошлые записи могут остаться в профиле.' },
    en: { title: 'Windows activity history', summary: 'Turns off the activity feed and cloud history upload.', what: 'Sets EnableActivityFeed, PublishUserActivities and UploadUserActivities = 0 in the Windows policy.', why: 'Less History data and less information sent to Microsoft.', caution: 'Past entries may stay in your profile if Timeline was used before.' }
  },
  {
    id: 'remote-assistance', cat: 'privacy', admin: true, reboot: false, risk: false,
    ru: { title: 'Удалённый помощник', summary: 'Запрещает приглашать других специалистов для удалённой помощи.', what: 'Устанавливает fAllowToGetHelp = 0: Windows отклоняет запросы на подключение через «Удалённый помощник».', why: 'Меньше возможностей для нежелательного удалённого доступа; домашнему ПК обычно не нужен.', caution: 'Удалённая помощь через этот механизм перестанет работать. RDP не затрагивается.' },
    en: { title: 'Remote Assistance', summary: 'Blocks invitations for Remote Assistance sessions.', what: 'Sets fAllowToGetHelp = 0: Windows rejects Remote Assistance connection requests.', why: 'Less chance of unwanted remote access; most home PCs do not need it.', caution: 'Remote Assistance will stop working through this mechanism. RDP is not affected.' }
  },
  {
    id: 'service-remoteaccess', cat: 'services', admin: true, reboot: true, risk: false,
    ru: { title: 'Маршрутизация и удалённый доступ (RemoteAccess)', summary: 'Отключает службу входящих VPN-подключений и маршрутизации.', what: 'Переводит RemoteAccess в отключённое состояние и останавливает службу.', why: 'Снижает число фоновых служб и поверхность атаки, если ПК не выступает VPN-сервером.', caution: 'Входящие VPN-подключения и маршрутизация Windows перестанут работать.' },
    en: { title: 'Routing and Remote Access (RemoteAccess)', summary: 'Disables incoming VPN and routing service.', what: 'Sets RemoteAccess to disabled and stops the service.', why: 'Fewer background services and less attack surface if the PC is not a VPN server.', caution: 'Incoming VPN connections and Windows routing stop working.' }
  },
  {
    id: 'service-pcasvc', cat: 'services', admin: true, reboot: false, risk: false,
    ru: { title: 'Помощник по совместимости программ (PcaSvc)', summary: 'Отключает службу автоматической проверки совместимости старых программ.', what: 'Переводит PcaSvc в отключённое состояние и останавливает службу.', why: 'Меньше фоновых проверок приложений; для большинства домашних ПК заметных последствий нет.', caution: 'Windows может перестать автоматически предлагать режим совместимости для старых приложений.' },
    en: { title: 'Program Compatibility Assistant (PcaSvc)', summary: 'Disables automatic compatibility checks for older programs.', what: 'Sets PcaSvc to disabled and stops the service.', why: 'Fewer background app checks; most home PCs notice no difference.', caution: 'Windows may stop offering compatibility mode for older apps automatically.' }
  },
  {
    id: 'service-trkwks', cat: 'services', admin: true, reboot: false, risk: false,
    ru: { title: 'Клиент отслеживания ссылок (TrkWks)', summary: 'Отключает службу отслеживания перемещений и ссылок между томами.', what: 'Переводит TrkWks в отключённое состояние и останавливает службу.', why: 'Не нужна большинству домашних ПК; меньше фоновых служб.', caution: 'Ссылки между файлами на разных томах могут перестать обновляться после перемещения файлов.' },
    en: { title: 'Distributed Link Tracking Client (TrkWks)', summary: 'Disables tracking of file moves and links across volumes.', what: 'Sets TrkWks to disabled and stops the service.', why: 'Not needed on most home PCs; fewer background services.', caution: 'Links between files on different volumes may stop updating after a file is moved.' }
  },
  {
    id: 'service-wpnservice', cat: 'services', admin: true, reboot: false, risk: false,
    ru: { title: 'Push-уведомления Windows (WpnService)', summary: 'Отключает системную службу push-уведомлений.', what: 'Переводит WpnService в отключённое состояние и останавливает службу.', why: 'Меньше фоновых подключений и уведомлений.', caution: 'Перестанут приходить уведомления от почты, Telegram, Discord и других приложений, зависящих от Windows Push Notifications.' },
    en: { title: 'Windows Push Notifications (WpnService)', summary: 'Disables the system push notification service.', what: 'Sets WpnService to disabled and stops the service.', why: 'Fewer background connections and notifications.', caution: 'Mail, Telegram, Discord and other apps relying on Windows Push Notifications will stop receiving notifications.' }
  },
  {
    id: 'service-tabletinput', cat: 'services', admin: true, reboot: false, risk: false,
    ru: { title: 'Сенсорная клавиатура и планшет (TabletInputService)', summary: 'Отключает службу ввода для сенсорных экранов и перьев.', what: 'Переводит TabletInputService в отключённое состояние и останавливает службу.', why: 'Не нужна на настольном ПК без сенсорного экрана и графического планшета; меньше фоновых процессов.', caution: 'На планшете или устройстве с сенсорным экраном перестанет работать экранная клавиатура и ввод пером.' },
    en: { title: 'Touch Keyboard and Handwriting Panel (TabletInputService)', summary: 'Disables input service for touch screens and pens.', what: 'Sets TabletInputService to disabled and stops the service.', why: 'Not needed on a desktop PC without a touch screen or pen tablet; fewer background processes.', caution: 'On a tablet or touch device the on-screen keyboard and pen input will stop working.' }
  },
  {
    id: 'service-fax', cat: 'services', admin: true, reboot: false, risk: false,
    ru: { title: 'Факс (Fax)', summary: 'Отключает устаревшую службу отправки и приёма факсов.', what: 'Переводит Fax в отключённое состояние и останавливает службу.', why: 'Не используется современными пользователями; меньше фоновых служб.', caution: 'Встроенный раздел «Факс и сканирование» перестанет работать. Если служба отсутствует, твик показан недоступным.' },
    en: { title: 'Fax service', summary: 'Disables the legacy fax sending and receiving service.', what: 'Sets Fax to disabled and stops the service.', why: 'Not used by modern users; fewer background services.', caution: 'The built-in Fax and Scan feature will stop working. If the service is absent, the tweak is shown as unavailable.' }  },
  {
    "id": "app-location",
    "cat": "privacy",
    "admin": false,
    "reboot": false,
    "risk": false,
    "ru": {
      "title": "Доступ приложений к геолокации",
      "summary": "Запрещает приложениям Магазина получать местоположение.",
      "what": "Устанавливает Deny для разрешения location в ConsentStore пользователя.",
      "why": "Приложения Магазина больше не получают этот доступ; меньше фоновой активности и риска для приватности.",
      "caution": "Приложения, которым нужен этот доступ, могут потерять часть функций. Изменение можно откатить."
    },
    "en": {
      "title": "App access to location",
      "summary": "Blocks Store apps from receiving your location.",
      "what": "Sets Deny for the location permission in the user ConsentStore.",
      "why": "Store apps no longer get this access; less background activity and better privacy.",
      "caution": "Apps that need this access may lose some features. The change can be reverted."
    }
  },
  {
    "id": "app-contacts",
    "cat": "privacy",
    "admin": false,
    "reboot": false,
    "risk": false,
    "ru": {
      "title": "Доступ приложений к контактам",
      "summary": "Запрещает приложениям Магазина читать контакты.",
      "what": "Устанавливает Deny для разрешения contacts в ConsentStore пользователя.",
      "why": "Приложения Магазина больше не получают этот доступ; меньше фоновой активности и риска для приватности.",
      "caution": "Приложения, которым нужен этот доступ, могут потерять часть функций. Изменение можно откатить."
    },
    "en": {
      "title": "App access to contacts",
      "summary": "Blocks Store apps from reading contacts.",
      "what": "Sets Deny for the contacts permission in the user ConsentStore.",
      "why": "Store apps no longer get this access; less background activity and better privacy.",
      "caution": "Apps that need this access may lose some features. The change can be reverted."
    }
  },
  {
    "id": "app-appointments",
    "cat": "privacy",
    "admin": false,
    "reboot": false,
    "risk": false,
    "ru": {
      "title": "Доступ приложений к календарю",
      "summary": "Запрещает приложениям Магазина читать календарь.",
      "what": "Устанавливает Deny для разрешения appointments в ConsentStore пользователя.",
      "why": "Приложения Магазина больше не получают этот доступ; меньше фоновой активности и риска для приватности.",
      "caution": "Приложения, которым нужен этот доступ, могут потерять часть функций. Изменение можно откатить."
    },
    "en": {
      "title": "App access to calendar",
      "summary": "Blocks Store apps from reading the calendar.",
      "what": "Sets Deny for the appointments permission in the user ConsentStore.",
      "why": "Store apps no longer get this access; less background activity and better privacy.",
      "caution": "Apps that need this access may lose some features. The change can be reverted."
    }
  },
  {
    "id": "app-email",
    "cat": "privacy",
    "admin": false,
    "reboot": false,
    "risk": false,
    "ru": {
      "title": "Доступ приложений к почте",
      "summary": "Запрещает приложениям Магазина читать и отправлять почту.",
      "what": "Устанавливает Deny для разрешения email в ConsentStore пользователя.",
      "why": "Приложения Магазина больше не получают этот доступ; меньше фоновой активности и риска для приватности.",
      "caution": "Приложения, которым нужен этот доступ, могут потерять часть функций. Изменение можно откатить."
    },
    "en": {
      "title": "App access to email",
      "summary": "Blocks Store apps from reading and sending email.",
      "what": "Sets Deny for the email permission in the user ConsentStore.",
      "why": "Store apps no longer get this access; less background activity and better privacy.",
      "caution": "Apps that need this access may lose some features. The change can be reverted."
    }
  },
  {
    "id": "app-chat",
    "cat": "privacy",
    "admin": false,
    "reboot": false,
    "risk": false,
    "ru": {
      "title": "Доступ приложений к сообщениям",
      "summary": "Запрещает приложениям Магазина читать и отправлять сообщения.",
      "what": "Устанавливает Deny для разрешения chat в ConsentStore пользователя.",
      "why": "Приложения Магазина больше не получают этот доступ; меньше фоновой активности и риска для приватности.",
      "caution": "Приложения, которым нужен этот доступ, могут потерять часть функций. Изменение можно откатить."
    },
    "en": {
      "title": "App access to messaging",
      "summary": "Blocks Store apps from reading and sending messages.",
      "what": "Sets Deny for the chat permission in the user ConsentStore.",
      "why": "Store apps no longer get this access; less background activity and better privacy.",
      "caution": "Apps that need this access may lose some features. The change can be reverted."
    }
  },
  {
    "id": "app-phone-calls",
    "cat": "privacy",
    "admin": false,
    "reboot": false,
    "risk": false,
    "ru": {
      "title": "Доступ приложений к звонкам",
      "summary": "Запрещает приложениям Магазина совершать звонки.",
      "what": "Устанавливает Deny для разрешения phoneCall в ConsentStore пользователя.",
      "why": "Приложения Магазина больше не получают этот доступ; меньше фоновой активности и риска для приватности.",
      "caution": "Приложения, которым нужен этот доступ, могут потерять часть функций. Изменение можно откатить."
    },
    "en": {
      "title": "App access to phone calls",
      "summary": "Blocks Store apps from making phone calls.",
      "what": "Sets Deny for the phoneCall permission in the user ConsentStore.",
      "why": "Store apps no longer get this access; less background activity and better privacy.",
      "caution": "Apps that need this access may lose some features. The change can be reverted."
    }
  },
  {
    "id": "app-call-history",
    "cat": "privacy",
    "admin": false,
    "reboot": false,
    "risk": false,
    "ru": {
      "title": "Доступ приложений к истории звонков",
      "summary": "Запрещает приложениям Магазина читать историю звонков.",
      "what": "Устанавливает Deny для разрешения phoneCallHistory в ConsentStore пользователя.",
      "why": "Приложения Магазина больше не получают этот доступ; меньше фоновой активности и риска для приватности.",
      "caution": "Приложения, которым нужен этот доступ, могут потерять часть функций. Изменение можно откатить."
    },
    "en": {
      "title": "App access to call history",
      "summary": "Blocks Store apps from reading call history.",
      "what": "Sets Deny for the phoneCallHistory permission in the user ConsentStore.",
      "why": "Store apps no longer get this access; less background activity and better privacy.",
      "caution": "Apps that need this access may lose some features. The change can be reverted."
    }
  },
  {
    "id": "app-radios",
    "cat": "privacy",
    "admin": false,
    "reboot": false,
    "risk": false,
    "ru": {
      "title": "Доступ приложений к радиомодулям",
      "summary": "Запрещает приложениям Магазина управлять Wi‑Fi и Bluetooth.",
      "what": "Устанавливает Deny для разрешения radios в ConsentStore пользователя.",
      "why": "Приложения Магазина больше не получают этот доступ; меньше фоновой активности и риска для приватности.",
      "caution": "Приложения, которым нужен этот доступ, могут потерять часть функций. Изменение можно откатить."
    },
    "en": {
      "title": "App access to radios",
      "summary": "Blocks Store apps from controlling Wi‑Fi and Bluetooth radios.",
      "what": "Sets Deny for the radios permission in the user ConsentStore.",
      "why": "Store apps no longer get this access; less background activity and better privacy.",
      "caution": "Apps that need this access may lose some features. The change can be reverted."
    }
  },
  {
    "id": "app-diagnostics",
    "cat": "privacy",
    "admin": false,
    "reboot": false,
    "risk": false,
    "ru": {
      "title": "Доступ приложений к диагностике",
      "summary": "Запрещает приложениям Магазина получать диагностику других приложений.",
      "what": "Устанавливает Deny для разрешения appDiagnostics в ConsentStore пользователя.",
      "why": "Приложения Магазина больше не получают этот доступ; меньше фоновой активности и риска для приватности.",
      "caution": "Приложения, которым нужен этот доступ, могут потерять часть функций. Изменение можно откатить."
    },
    "en": {
      "title": "App access to diagnostics",
      "summary": "Blocks Store apps from reading diagnostics about other apps.",
      "what": "Sets Deny for the appDiagnostics permission in the user ConsentStore.",
      "why": "Store apps no longer get this access; less background activity and better privacy.",
      "caution": "Apps that need this access may lose some features. The change can be reverted."
    }
  },
  {
    "id": "app-documents",
    "cat": "privacy",
    "admin": false,
    "reboot": false,
    "risk": false,
    "ru": {
      "title": "Доступ приложений к «Документам»",
      "summary": "Запрещает приложениям Магазина читать папку «Документы».",
      "what": "Устанавливает Deny для разрешения documentsLibrary в ConsentStore пользователя.",
      "why": "Приложения Магазина больше не получают этот доступ; меньше фоновой активности и риска для приватности.",
      "caution": "Приложения, которым нужен этот доступ, могут потерять часть функций. Изменение можно откатить."
    },
    "en": {
      "title": "App access to Documents",
      "summary": "Blocks Store apps from reading the Documents folder.",
      "what": "Sets Deny for the documentsLibrary permission in the user ConsentStore.",
      "why": "Store apps no longer get this access; less background activity and better privacy.",
      "caution": "Apps that need this access may lose some features. The change can be reverted."
    }
  },
  {
    "id": "app-pictures",
    "cat": "privacy",
    "admin": false,
    "reboot": false,
    "risk": false,
    "ru": {
      "title": "Доступ приложений к «Изображениям»",
      "summary": "Запрещает приложениям Магазина читать папку «Изображения».",
      "what": "Устанавливает Deny для разрешения picturesLibrary в ConsentStore пользователя.",
      "why": "Приложения Магазина больше не получают этот доступ; меньше фоновой активности и риска для приватности.",
      "caution": "Приложения, которым нужен этот доступ, могут потерять часть функций. Изменение можно откатить."
    },
    "en": {
      "title": "App access to Pictures",
      "summary": "Blocks Store apps from reading the Pictures folder.",
      "what": "Sets Deny for the picturesLibrary permission in the user ConsentStore.",
      "why": "Store apps no longer get this access; less background activity and better privacy.",
      "caution": "Apps that need this access may lose some features. The change can be reverted."
    }
  },
  {
    "id": "app-videos",
    "cat": "privacy",
    "admin": false,
    "reboot": false,
    "risk": false,
    "ru": {
      "title": "Доступ приложений к «Видео»",
      "summary": "Запрещает приложениям Магазина читать папку «Видео».",
      "what": "Устанавливает Deny для разрешения videosLibrary в ConsentStore пользователя.",
      "why": "Приложения Магазина больше не получают этот доступ; меньше фоновой активности и риска для приватности.",
      "caution": "Приложения, которым нужен этот доступ, могут потерять часть функций. Изменение можно откатить."
    },
    "en": {
      "title": "App access to Videos",
      "summary": "Blocks Store apps from reading the Videos folder.",
      "what": "Sets Deny for the videosLibrary permission in the user ConsentStore.",
      "why": "Store apps no longer get this access; less background activity and better privacy.",
      "caution": "Apps that need this access may lose some features. The change can be reverted."
    }
  },
  {
    "id": "app-file-system",
    "cat": "privacy",
    "admin": false,
    "reboot": false,
    "risk": false,
    "ru": {
      "title": "Доступ приложений ко всей файловой системе",
      "summary": "Запрещает приложениям Магазина широкий доступ к файлам вне своих папок.",
      "what": "Устанавливает Deny для разрешения broadFileSystemAccess в ConsentStore пользователя.",
      "why": "Приложения Магазина больше не получают этот доступ; меньше фоновой активности и риска для приватности.",
      "caution": "Приложения, которым нужен этот доступ, могут потерять часть функций. Изменение можно откатить."
    },
    "en": {
      "title": "App access to the file system",
      "summary": "Blocks broad file-system access for Store apps outside their own folders.",
      "what": "Sets Deny for the broadFileSystemAccess permission in the user ConsentStore.",
      "why": "Store apps no longer get this access; less background activity and better privacy.",
      "caution": "Apps that need this access may lose some features. The change can be reverted."
    }
  },
  {
    "id": "app-account-info",
    "cat": "privacy",
    "admin": false,
    "reboot": false,
    "risk": false,
    "ru": {
      "title": "Доступ приложений к данным учётной записи",
      "summary": "Запрещает приложениям Магазина читать имя, фото и другие данные учётной записи.",
      "what": "Устанавливает Deny для разрешения userAccountInformation в ConsentStore пользователя.",
      "why": "Приложения Магазина больше не получают этот доступ; меньше фоновой активности и риска для приватности.",
      "caution": "Приложения, которым нужен этот доступ, могут потерять часть функций. Изменение можно откатить."
    },
    "en": {
      "title": "App access to account information",
      "summary": "Blocks Store apps from reading your name, picture and other account data.",
      "what": "Sets Deny for the userAccountInformation permission in the user ConsentStore.",
      "why": "Store apps no longer get this access; less background activity and better privacy.",
      "caution": "Apps that need this access may lose some features. The change can be reverted."
    }
  },
  {
    "id": "location-provider-off",
    "cat": "privacy",
    "admin": true,
    "reboot": false,
    "risk": false,
    "ru": {
      "title": "Системная геолокация и служба lfsvc",
      "summary": "Отключает службу геолокации и системное разрешение на местоположение.",
      "what": "Останавливает службу lfsvc и ставит Deny для системного ConsentStore\\location.",
      "why": "Приложения и службы не смогут определять местоположение; меньше фоновых запросов.",
      "caution": "Погода, карты, автоматический часовой пояс и «Найти устройство» могут потерять геолокацию. Браузеры используют собственное разрешение."
    },
    "en": {
      "title": "System geolocation and lfsvc service",
      "summary": "Disables the location service and system-wide location consent.",
      "what": "Stops the lfsvc service and sets Deny for the system ConsentStore\\location.",
      "why": "Apps and system services cannot determine your location; fewer background requests.",
      "caution": "Weather, maps, automatic time zone and Find My Device may lose location. Browsers use their own permission."
    }
  },
  {
    "id": "ceip-sqm-off",
    "cat": "privacy",
    "admin": true,
    "reboot": false,
    "risk": false,
    "ru": {
      "title": "CEIP и SQM — сбор статистики использования",
      "summary": "Отключает Customer Experience Improvement Program и SQM.",
      "what": "Устанавливает CEIPEnable=0 в SQMClient\\Windows и в политике SQMClient\\Windows.",
      "why": "Windows перестаёт собирать статистику использования для программы улучшения качества.",
      "caution": "Часть диагностических отчётов станет неполной."
    },
    "en": {
      "title": "CEIP and SQM usage statistics",
      "summary": "Disables the Customer Experience Improvement Program and SQM.",
      "what": "Sets CEIPEnable=0 in SQMClient\\Windows and in the SQMClient policy key.",
      "why": "Windows stops collecting usage statistics for the Customer Experience Improvement Program.",
      "caution": "Some diagnostic reports may become less complete."
    }
  },
  {
    "id": "ink-typing-personalization-off",
    "cat": "privacy",
    "admin": false,
    "reboot": false,
    "risk": false,
    "ru": {
      "title": "Персонализация рукописного и текстового ввода",
      "summary": "Отключает сбор набранного текста и рукописного ввода для словаря и подсказок.",
      "what": "Устанавливает RestrictImplicitTextCollection=1, RestrictImplicitInkCollection=1, AcceptedPrivacyPolicy=0 и HarvestContacts=0.",
      "why": "Ввод не используется для построения персонального словаря и подсказок.",
      "caution": "Персонализированные подсказки ввода могут стать менее точными."
    },
    "en": {
      "title": "Inking and typing personalization",
      "summary": "Stops text and handwriting collection for the personal dictionary and suggestions.",
      "what": "Sets RestrictImplicitTextCollection=1, RestrictImplicitInkCollection=1, AcceptedPrivacyPolicy=0 and HarvestContacts=0.",
      "why": "Your typing and handwriting are no longer used to build a personal dictionary and suggestions.",
      "caution": "Personalized typing suggestions may become less accurate."
    }
  },
  {
    "id": "task-view-off",
    "cat": "ui",
    "admin": false,
    "reboot": false,
    "risk": false,
    "ru": {
      "title": "Кнопка «Представление задач»",
      "summary": "Скрывает кнопку представления задач и рабочих столов на панели задач.",
      "what": "Устанавливает ShowTaskViewButton=0 в настройках Проводника.",
      "why": "Панель задач становится компактнее, если представление задач не используется.",
      "caution": "Открыть представление задач можно сочетанием Win+Tab."
    },
    "en": {
      "title": "Task View button",
      "summary": "Hides the Task View and virtual desktops button from the taskbar.",
      "what": "Sets ShowTaskViewButton=0 in Explorer advanced settings.",
      "why": "The taskbar becomes cleaner if you do not use Task View.",
      "caution": "You can still open Task View with Win+Tab."
    }
  },
  {
    "id": "taskbar-chat-off",
    "cat": "ui",
    "admin": false,
    "reboot": false,
    "risk": false,
    "ru": {
      "title": "Кнопка Chat на панели задач",
      "summary": "Скрывает кнопку чата на панели задач Windows 11.",
      "what": "Устанавливает TaskbarMn=0 в настройках Проводника.",
      "why": "Убирает лишний значок с панели задач.",
      "caution": "Chat останется доступен через меню «Пуск» и приложения. На Windows 10 параметр может не действовать."
    },
    "en": {
      "title": "Taskbar Chat button",
      "summary": "Hides the Chat button from the Windows 11 taskbar.",
      "what": "Sets TaskbarMn=0 in Explorer advanced settings.",
      "why": "Removes an extra icon from the taskbar.",
      "caution": "Chat is still available from the Start menu and apps. On Windows 10 the value may have no effect."
    }
  },
  {
    "id": "taskbar-tray-all",
    "cat": "ui",
    "admin": false,
    "reboot": false,
    "risk": false,
    "ru": {
      "title": "Показывать все значки в области уведомлений",
      "summary": "Отключает сворачивание новых значков панели задач в скрытую область.",
      "what": "Устанавливает EnableAutoTray=0 в настройках Проводника.",
      "why": "Значки работающих приложений всегда видны и не прячутся в стрелку.",
      "caution": "Если приложений много, область уведомлений станет шире."
    },
    "en": {
      "title": "Show all notification-area icons",
      "summary": "Stops new system tray icons from being hidden in the overflow area.",
      "what": "Sets EnableAutoTray=0 in Explorer settings.",
      "why": "Running app icons stay visible instead of hiding in the overflow arrow.",
      "caution": "With many background apps the notification area will become wider."
    }
  },
  {
    "id": "cortana-off",
    "cat": "ui",
    "admin": true,
    "reboot": false,
    "risk": false,
    "ru": {
      "title": "Cortana",
      "summary": "Отключает голосового помощника Cortana политикой Windows Search.",
      "what": "Устанавливает AllowCortana=0 в политике Windows Search.",
      "why": "Cortana не запускается и не работает в фоне.",
      "caution": "Голосовой помощник и его поиск перестанут работать. Действие актуально в основном для Windows 10."
    },
    "en": {
      "title": "Cortana",
      "summary": "Disables the Cortana assistant through Windows Search policy.",
      "what": "Sets AllowCortana=0 in the Windows Search policy.",
      "why": "Cortana no longer starts or runs in the background.",
      "caution": "The assistant and its search will stop working. Mostly relevant on Windows 10."
    }
  },
  {
    "id": "lock-screen-off",
    "cat": "ui",
    "admin": true,
    "reboot": false,
    "risk": false,
    "ru": {
      "title": "Экран блокировки",
      "summary": "Отключает промежуточный экран блокировки при входе в систему.",
      "what": "Устанавливает NoLockScreen=1 в политике персонализации.",
      "why": "После сна или блокировки сразу показывается вход в систему без лишнего экрана.",
      "caution": "С экрана блокировки больше не будут видны часы и заметки; это не отключает пароль."
    },
    "en": {
      "title": "Lock screen",
      "summary": "Disables the intermediate lock screen when signing in.",
      "what": "Sets NoLockScreen=1 in the personalization policy.",
      "why": "After sleep or lock you go straight to sign-in without the extra screen.",
      "caution": "The clock and notes on the lock screen are no longer shown; this does not disable your password."
    }
  },
  {
    "id": "mobility-center-off",
    "cat": "ui",
    "admin": false,
    "reboot": false,
    "risk": false,
    "ru": {
      "title": "Центр мобильности Windows",
      "summary": "Скрывает устаревший центр мобильности из панели управления.",
      "what": "Устанавливает NoMobilityCenter=1 в политике MobilityCenter.",
      "why": "Убирает неиспользуемый элемент для ноутбуков из меню.",
      "caution": "Пригодится, только если вы пользовались центром мобильности."
    },
    "en": {
      "title": "Windows Mobility Center",
      "summary": "Hides the legacy Mobility Center from Control Panel.",
      "what": "Sets NoMobilityCenter=1 in the MobilityCenter policy.",
      "why": "Removes an unused laptop-oriented Control Panel item.",
      "caution": "Only matters if you use Mobility Center."
    }
  },
  {
    "id": "spotlight-off",
    "cat": "ui",
    "admin": false,
    "reboot": false,
    "risk": false,
    "ru": {
      "title": "Windows Spotlight на экране блокировки",
      "summary": "Отключает ротацию рекламных обоев и подсказок Windows Spotlight.",
      "what": "Отключает RotatingLockScreenEnabled, RotatingLockScreenOverlayEnabled и SubscribedContent-338387Enabled.",
      "why": "Экран блокировки не тянет новые изображения и рекламные подсказки.",
      "caution": "Останется выбранный вами фон экрана блокировки."
    },
    "en": {
      "title": "Windows Spotlight on the lock screen",
      "summary": "Disables rotating Spotlight wallpaper and suggestion content.",
      "what": "Turns off RotatingLockScreenEnabled, RotatingLockScreenOverlayEnabled and SubscribedContent-338387Enabled.",
      "why": "The lock screen no longer downloads new pictures and promotional suggestions.",
      "caution": "Your selected lock-screen background will remain."
    }
  },
  {
    "id": "wallpaper-quality",
    "cat": "ui",
    "admin": false,
    "reboot": false,
    "risk": false,
    "ru": {
      "title": "Качество сжатия обоев",
      "summary": "Сохраняет обои в JPEG без потери качества при смене.",
      "what": "Устанавливает JPEGImportQuality=100 для рабочего стола.",
      "why": "Система перестаёт пережимать изображения обоев с потерей качества.",
      "caution": "Обои могут занимать немного больше места в кэше."
    },
    "en": {
      "title": "Wallpaper compression quality",
      "summary": "Keeps wallpapers at full JPEG quality when they are changed.",
      "what": "Sets JPEGImportQuality=100 for the desktop.",
      "why": "Windows stops recompressing wallpaper images with quality loss.",
      "caution": "Wallpapers may use slightly more cache space."
    }
  },
  {
    "id": "start-show-frequent-off",
    "cat": "ui",
    "admin": false,
    "reboot": false,
    "risk": false,
    "ru": {
      "title": "Частые и недавние элементы в меню «Пуск»",
      "summary": "Скрывает списки часто используемых приложений и недавних элементов.",
      "what": "Устанавливает ShowFrequentList=0 и ShowRecentList=0 в разделе Start.",
      "why": "Меньше лишних рекомендаций и элементов в меню «Пуск».",
      "caution": "Приложения и недавние файлы придётся искать вручную."
    },
    "en": {
      "title": "Frequent and recent items in Start",
      "summary": "Hides frequently used apps and recent items from Start.",
      "what": "Sets ShowFrequentList=0 and ShowRecentList=0 under Start.",
      "why": "Less clutter and fewer suggestions in the Start menu.",
      "caution": "You will have to find recent files and apps manually."
    }
  },
  {
    "id": "toast-notifications-off",
    "cat": "ui",
    "admin": false,
    "reboot": false,
    "risk": false,
    "ru": {
      "title": "Всплывающие уведомления Windows",
      "summary": "Отключает toast-уведомления приложений на рабочем столе.",
      "what": "Устанавливает ToastEnabled=0 в разделе PushNotifications.",
      "why": "Никакие приложения не показывают всплывающие баннеры уведомлений.",
      "caution": "Вы можете пропустить сообщения и события. Сами приложения и их фоновые службы не отключаются."
    },
    "en": {
      "title": "Windows toast notifications",
      "summary": "Disables app toast banners on the desktop.",
      "what": "Sets ToastEnabled=0 under PushNotifications.",
      "why": "No app shows pop-up notification banners.",
      "caution": "You may miss messages and events. Apps and their background services are not disabled."
    }
  },
  {
    "id": "start-recommendations-off",
    "cat": "ui",
    "admin": false,
    "reboot": false,
    "risk": false,
    "ru": {
      "title": "Рекомендации в меню «Пуск» (Windows 11)",
      "summary": "Отключает блок рекомендаций и уведомления учётной записи.",
      "what": "Устанавливает Start_IrisRecommendations=0 и Start_AccountNotifications=0.",
      "why": "Меню «Пуск» не подмешивает рекомендованные приложения и рекламные блоки.",
      "caution": "Параметр рассчитан на Windows 11; в Windows 10 он может не действовать."
    },
    "en": {
      "title": "Start menu recommendations (Windows 11)",
      "summary": "Disables the recommended block and account notifications.",
      "what": "Sets Start_IrisRecommendations=0 and Start_AccountNotifications=0.",
      "why": "The Start menu no longer mixes in recommended apps and promotional blocks.",
      "caution": "The setting targets Windows 11; it may have no effect on Windows 10."
    }
  },
  {
    "id": "taskbar-search-hidden",
    "cat": "ui",
    "admin": false,
    "reboot": false,
    "risk": false,
    "ru": {
      "title": "Поле поиска на панели задач",
      "summary": "Полностью скрывает поле поиска с панели задач.",
      "what": "Устанавливает SearchboxTaskbarMode=0 в разделе Search.",
      "why": "Освобождает место на панели задач; поиск остаётся доступен по Win и в меню «Пуск».",
      "caution": "Поле поиска исчезнет с панели задач."
    },
    "en": {
      "title": "Taskbar search box",
      "summary": "Completely hides the search box from the taskbar.",
      "what": "Sets SearchboxTaskbarMode=0 under Search.",
      "why": "Frees space on the taskbar; search remains available via Win and Start.",
      "caution": "The taskbar search box will disappear."
    }
  },
  {
    "id": "global-fso-off",
    "cat": "games",
    "admin": false,
    "reboot": false,
    "risk": false,
    "ru": {
      "title": "Глобально отключить оптимизацию полноэкранных игр",
      "summary": "Переводит игры в эксклюзивный полноэкранный режим вместо FSO.",
      "what": "Меняет GameDVR_FSEBehaviorMode на 2, GameDVR_HonorUserFSEBehaviorMode на 1, GameDVR_DXGIHonorFSEWindowsCompatible на 1.",
      "why": "Оптимизация полноэкранного режима Windows отключается для всех игр.",
      "caution": "Действует на игры, использующие FSO; нужен перезапуск игры. Возможны отличия на разных драйверах и в Windows 11."
    },
    "en": {
      "title": "Disable fullscreen optimizations globally",
      "summary": "Switches games to exclusive fullscreen instead of FSO.",
      "what": "Sets GameDVR_FSEBehaviorMode to 2, GameDVR_HonorUserFSEBehaviorMode to 1 and GameDVR_DXGIHonorFSEWindowsCompatible to 1.",
      "why": "Windows fullscreen optimization is disabled for all games.",
      "caution": "Applies to games that use FSO; restart the game. Results may vary with drivers and Windows 11."
    }
  },
  {
    "id": "hibernation-off",
    "cat": "power",
    "admin": true,
    "reboot": true,
    "risk": false,
    "ru": {
      "title": "Гибернация Windows",
      "summary": "Отключает гибернацию через HibernateEnabled=0.",
      "what": "Устанавливает HibernateEnabled=0 в параметрах питания Windows.",
      "why": "Убирает гибернацию из меню питания и запрещает её использование.",
      "caution": "После перезагрузки гибернация станет недоступна. Файл hiberfil.sys удаляется системой не сразу — для немедленного освобождения места используйте powercfg /h off."
    },
    "en": {
      "title": "Windows hibernation",
      "summary": "Disables hibernation via HibernateEnabled=0.",
      "what": "Sets HibernateEnabled=0 in the Windows power settings.",
      "why": "Removes Hibernate from the power menu and prevents its use.",
      "caution": "Hibernation will be unavailable after a restart. hiberfil.sys is not removed immediately — use powercfg /h off to free the space now."
    }
  },
  {
    "id": "xbox-auth-off",
    "cat": "services",
    "admin": true,
    "reboot": false,
    "risk": false,
    "ru": {
      "title": "Xbox Live Auth Manager",
      "summary": "Служба авторизации Xbox Live.",
      "what": "Переводит службу XblAuthManager в отключённое состояние и останавливает её.",
      "why": "Убирает фоновую службу Xbox, если вы не пользуетесь играми Xbox.",
      "caution": "Не отключайте, если играете в игры Xbox/Game Pass или пользуетесь Xbox Live."
    },
    "en": {
      "title": "Xbox Live Auth Manager",
      "summary": "Xbox Live authorization service.",
      "what": "Sets the XblAuthManager service to disabled and stops it.",
      "why": "Removes a background Xbox service if you do not use Xbox games.",
      "caution": "Do not disable it if you use Xbox Live, Game Pass or games that depend on it."
    }
  },
  {
    "id": "xbox-save-off",
    "cat": "services",
    "admin": true,
    "reboot": false,
    "risk": false,
    "ru": {
      "title": "Xbox Live Game Save",
      "summary": "Служба сохранения игр Xbox Live в облаке.",
      "what": "Переводит службу XblGameSave в отключённое состояние и останавливает её.",
      "why": "Убирает фоновую службу Xbox, если вы не пользуетесь играми Xbox.",
      "caution": "Сохранения Xbox Live перестанут синхронизироваться. Не отключайте, если играете в игры Xbox."
    },
    "en": {
      "title": "Xbox Live Game Save",
      "summary": "Xbox Live cloud game-save service.",
      "what": "Sets the XblGameSave service to disabled and stops it.",
      "why": "Removes a background Xbox service if you do not use Xbox games.",
      "caution": "Do not disable it if you use Xbox Live, Game Pass or games that depend on it."
    }
  },
  {
    "id": "xbox-gip-off",
    "cat": "services",
    "admin": true,
    "reboot": false,
    "risk": false,
    "ru": {
      "title": "Xbox GIP Driver Service",
      "summary": "Служба драйверов игрового ввода Xbox (GIP).",
      "what": "Переводит службу XboxGipSvc в отключённое состояние и останавливает её.",
      "why": "Убирает фоновую службу Xbox, если вы не пользуетесь играми Xbox.",
      "caution": "Перестанут работать контроллеры и аксессуары Xbox, управляемые через GIP."
    },
    "en": {
      "title": "Xbox GIP Driver Service",
      "summary": "Xbox gaming input (GIP) driver service.",
      "what": "Sets the XboxGipSvc service to disabled and stops it.",
      "why": "Removes a background Xbox service if you do not use Xbox games.",
      "caution": "Xbox controllers and accessories managed through GIP will stop working."
    }
  },
  {
    "id": "xbox-netapi-off",
    "cat": "services",
    "admin": true,
    "reboot": false,
    "risk": false,
    "ru": {
      "title": "Xbox Live Networking Service",
      "summary": "Сетевая служба Xbox Live.",
      "what": "Переводит службу XboxNetApiSvc в отключённое состояние и останавливает её.",
      "why": "Убирает фоновую службу Xbox, если вы не пользуетесь играми Xbox.",
      "caution": "Не отключайте, если играете в игры с Xbox Live или Game Pass."
    },
    "en": {
      "title": "Xbox Live Networking Service",
      "summary": "Xbox Live networking service.",
      "what": "Sets the XboxNetApiSvc service to disabled and stops it.",
      "why": "Removes a background Xbox service if you do not use Xbox games.",
      "caution": "Do not disable it if you use Xbox Live, Game Pass or games that depend on it."
    }
  },
  {
    "id": "retail-demo-off",
    "cat": "services",
    "admin": true,
    "reboot": false,
    "risk": false,
    "ru": {
      "title": "Служба Retail Demo",
      "summary": "Отключает демонстрационную службу магазинных устройств.",
      "what": "Переводит службу RetailDemo в отключённое состояние и останавливает её.",
      "why": "Демонстрационный режим Retail Demo не нужен обычному пользователю.",
      "caution": "Магазинный демонстрационный режим перестанет работать."
    },
    "en": {
      "title": "Retail Demo service",
      "summary": "Disables the store-device demonstration service.",
      "what": "Sets the RetailDemo service to disabled and stops it.",
      "why": "The Retail Demo mode is not needed on a regular home PC.",
      "caution": "The retail demonstration mode will stop working."
    }
  },
  {
    "id": "alljoyn-router-off",
    "cat": "services",
    "admin": true,
    "reboot": false,
    "risk": false,
    "ru": {
      "title": "Маршрутизатор AllJoyn (AJRouter)",
      "summary": "Отключает службу AllJoyn Router Service для устройств IoT.",
      "what": "Переводит AJRouter в отключённое состояние и останавливает службу.",
      "why": "Не нужна большинству пользователей без устройств AllJoyn.",
      "caution": "Устройства и приложения AllJoyn перестанут обнаруживаться."
    },
    "en": {
      "title": "AllJoyn Router (AJRouter)",
      "summary": "Disables the AllJoyn Router Service for IoT devices.",
      "what": "Sets AJRouter to disabled and stops it.",
      "why": "Not needed for most users who have no AllJoyn devices.",
      "caution": "AllJoyn devices and apps will no longer be discovered."
    }
  },
  {
    "id": "edge-background-mode-off",
    "cat": "network",
    "admin": true,
    "reboot": false,
    "risk": false,
    "ru": {
      "title": "Microsoft Edge в фоне",
      "summary": "Запрещает Edge работать в фоновом режиме после закрытия.",
      "what": "Устанавливает BackgroundModeEnabled=0 в политике Microsoft Edge.",
      "why": "Edge не остаётся в фоне и не держит процессы после закрытия окна.",
      "caution": "Ускорит закрытие фоновых процессов, но фоновые расширения и уведомления Edge могут не работать."
    },
    "en": {
      "title": "Microsoft Edge background mode",
      "summary": "Stops Edge from continuing to run after its window is closed.",
      "what": "Sets BackgroundModeEnabled=0 in the Microsoft Edge policy.",
      "why": "Edge does not stay in the background after its window is closed.",
      "caution": "Background extensions and Edge notifications may stop working."
    }
  },
  {
    "id": "edge-startup-boost-off",
    "cat": "network",
    "admin": true,
    "reboot": false,
    "risk": false,
    "ru": {
      "title": "Microsoft Edge: ускорение запуска",
      "summary": "Отключает предзагрузку процесса Edge при старте Windows.",
      "what": "Устанавливает StartupBoostEnabled=0 в политике Microsoft Edge.",
      "why": "Меньше фоновых процессов и накопительного потребления памяти при входе.",
      "caution": "Первый запуск Edge может стать чуть медленнее."
    },
    "en": {
      "title": "Microsoft Edge startup boost",
      "summary": "Disables preloading of Edge processes at Windows startup.",
      "what": "Sets StartupBoostEnabled=0 in the Microsoft Edge policy.",
      "why": "Fewer background processes and less memory use after sign-in.",
      "caution": "The first Edge launch may be slightly slower."
    }
  },
  {
    "id": "edge-network-prediction-off",
    "cat": "network",
    "admin": true,
    "reboot": false,
    "risk": false,
    "ru": {
      "title": "Microsoft Edge: предзагрузка страниц",
      "summary": "Отключает сетевые предсказания и предзагрузку страниц Edge.",
      "what": "Устанавливает NetworkPredictionOptions=2 в политике Microsoft Edge.",
      "why": "Браузер заранее не подгружает возможные страницы и не тратит трафик.",
      "caution": "Переходы по страницам могут ощущаться чуть медленнее."
    },
    "en": {
      "title": "Microsoft Edge network prediction",
      "summary": "Disables Edge network prediction and page preloading.",
      "what": "Sets NetworkPredictionOptions=2 in the Microsoft Edge policy.",
      "why": "Edge no longer preloads likely pages or spends extra traffic.",
      "caution": "Navigating to pages may feel slightly slower."
    }
  },
  {
    "id": "onedrive-sync-off",
    "cat": "system",
    "admin": true,
    "reboot": false,
    "risk": false,
    "ru": {
      "title": "Синхронизация OneDrive",
      "summary": "Отключает интеграцию OneDrive для хранения файлов через политику Windows.",
      "what": "Устанавливает DisableFileSyncNGSC=1: Windows запрещает использовать OneDrive для файлов и синхронизации.",
      "why": "OneDrive не синхронизирует файлы и не предлагается как место хранения в Проводнике и диалогах сохранения.",
      "caution": "OneDrive перестанет синхронизироваться и может исчезнуть из Проводника и диалогов сохранения. Облачные файлы не удаляются."
    },
    "en": {
      "title": "OneDrive sync",
      "summary": "Disables OneDrive file-storage integration through Windows policy.",
      "what": "Sets DisableFileSyncNGSC=1: Windows prevents OneDrive from being used for files and sync.",
      "why": "OneDrive stops syncing and is no longer offered as a storage location in Explorer and file dialogs.",
      "caution": "OneDrive will stop syncing and may disappear from Explorer and file dialogs. Cloud files are not deleted."
    }
  },
  {
    "id": "windows-update-off",
    "cat": "system",
    "admin": true,
    "reboot": false,
    "risk": true,
    "ru": {
      "title": "Служба Windows Update",
      "summary": "Отключает службу Windows Update (wuauserv) и её автозапуск — временная мера.",
      "what": "Переводит службу wuauserv в отключённое состояние и останавливает её.",
      "why": "Останавливает автоматическую проверку обновлений, пока служба отключена.",
      "caution": "Службу может снова включить WaaSMedicSvc, а фоновые задачи обновления (UsoSvc) не отключаются. Обновления могут вернуться — контролируйте их отдельно. Это рискованный твик, включайте осознанно."
    },
    "en": {
      "title": "Windows Update service",
      "summary": "Disables the Windows Update service (wuauserv) and its automatic start — a temporary measure.",
      "what": "Sets wuauserv to disabled and stops the service.",
      "why": "Stops automatic update checks while the service is disabled.",
      "caution": "WaaSMedicSvc may enable the service again, and background update tasks (UsoSvc) are not disabled. Updates may return — control them separately. This is a risky tweak — use deliberately."
    }
  },
  {
    "id": "account-sync-off",
    "cat": "privacy",
    "admin": true,
    "reboot": false,
    "risk": false,
    "ru": {
      "title": "Синхронизация параметров учётной записи",
      "summary": "Запрещает синхронизацию параметров Windows с учётной записью Microsoft.",
      "what": "Устанавливает DisableSettingSync=2 и DisableSettingSyncUserOverride=1 в политике SettingSync.",
      "why": "Параметры не отправляются в облако и не переносятся на другие устройства.",
      "caution": "Синхронизация тем, паролей и параметров между устройствами перестанет работать."
    },
    "en": {
      "title": "Account settings sync",
      "summary": "Prevents Windows settings from syncing with a Microsoft account.",
      "what": "Sets DisableSettingSync=2 and DisableSettingSyncUserOverride=1 in the SettingSync policy.",
      "why": "Settings are not uploaded to the cloud or moved to other devices.",
      "caution": "Theme, password and settings sync between devices will stop working."
    }
  }
]);

var OPT_TIERS = {
  'ultimate-power': 'sit',
  'sysmain-off': 'sit',
  'power-throttling': 'sit',
  'startup-delay': 'rec',
  'hags': 'sit',
  'game-dvr': 'sit',
  'win32-priority': 'sit',
  'mouse-accel': 'sit',
  'telemetry': 'rec',
  'advertising-id': 'rec',
  'search-indexing': 'sit',
  'fast-startup-off': 'sit',
  'game-mode': 'sit',
  'network-throttling': 'sit',
  'system-responsiveness': 'sit',
  'llmnr-off': 'sit',
  'background-apps': 'sit',
  'tailored-experiences': 'sit',
  'error-reporting': 'rec',
  'file-ext': 'rec',
  'hidden-files': 'sit',
  'transparency-off': 'sit',
  'window-animations': 'sit',
  'menu-delay': 'rec',
  'taskbar-seconds': 'rec',
  'taskbar-left': 'sit',
  'taskbar-end-task': 'rec',
  'launch-this-pc': 'rec',
  'web-search-off': 'sit',
  'widgets-off': 'sit',
  'copilot-off': 'sit',
  'spooler-off': 'sit',
  'mapsbroker-off': 'sit',
  'remote-registry-off': 'sit',
  'dmwappush-off': 'sit',
  'wmpnetworksvc-off': 'sit',
  'auto-maintenance': 'sit',
  'delivery-optimization': 'sit',
  'driver-updates': 'sit',
  'store-auto-update': 'sit',
  'classic-context-menu': 'sit',
  'desktop-this-pc': 'sit',
  'track-recent': 'sit',
  'windows-feedback': 'rec',
  'qos-reserve': 'sit',
  'long-paths': 'rec',
  'ntfs-last-access': 'rec',
  'ntfs-8dot3': 'risk',
  'large-system-cache': 'risk',
  'disable-paging-executive': 'risk',
  'activity-history': 'sit',
  'remote-assistance': 'sit',
  'service-remoteaccess': 'sit',
  'service-pcasvc': 'sit',
  'service-trkwks': 'sit',
  'service-wpnservice': 'sit',
  'service-tabletinput': 'sit',
  'service-fax': 'sit',
  'app-location': 'sit',
  'app-contacts': 'sit',
  'app-appointments': 'sit',
  'app-email': 'sit',
  'app-chat': 'sit',
  'app-phone-calls': 'sit',
  'app-call-history': 'sit',
  'app-radios': 'sit',
  'app-diagnostics': 'sit',
  'app-documents': 'sit',
  'app-pictures': 'sit',
  'app-videos': 'sit',
  'app-file-system': 'sit',
  'app-account-info': 'sit',
  'location-provider-off': 'sit',
  'ceip-sqm-off': 'sit',
  'ink-typing-personalization-off': 'sit',
  'task-view-off': 'sit',
  'taskbar-chat-off': 'sit',
  'taskbar-tray-all': 'sit',
  'cortana-off': 'sit',
  'lock-screen-off': 'sit',
  'mobility-center-off': 'sit',
  'spotlight-off': 'sit',
  'wallpaper-quality': 'sit',
  'start-show-frequent-off': 'sit',
  'toast-notifications-off': 'sit',
  'start-recommendations-off': 'sit',
  'taskbar-search-hidden': 'sit',
  'global-fso-off': 'sit',
  'hibernation-off': 'sit',
  'xbox-auth-off': 'sit',
  'xbox-save-off': 'sit',
  'xbox-gip-off': 'sit',
  'xbox-netapi-off': 'sit',
  'retail-demo-off': 'sit',
  'alljoyn-router-off': 'sit',
  'edge-background-mode-off': 'sit',
  'edge-startup-boost-off': 'sit',
  'edge-network-prediction-off': 'sit',
  'onedrive-sync-off': 'sit',
  'windows-update-off': 'risk',
  'account-sync-off': 'sit'
};

/* Опросник «Неопытный» для кнопки «Оптимизировать ПК».
   Ответ Да/Нет добавляет соответствующие id твиков в план. */
var OPT_QUIZ = [
  {
    id: 'printer', icon: 'i-file',
    ru: { question: 'Вы пользуетесь принтером или сканером?', hint: 'Если нет — отключим службы печати и факса.' },
    en: { question: 'Do you use a printer or scanner?', hint: 'If not, we will disable the print and fax services.' },
    yes: [], no: ['spooler-off', 'service-fax']
  },
  {
    id: 'touchscreen', icon: 'i-layers',
    ru: { question: 'Используете ли вы сенсорный экран или планшет?', hint: 'Если нет — отключим службу сенсорной клавиатуры и планшета.' },
    en: { question: 'Do you use a touchscreen or tablet?', hint: 'If not, we will disable the touch keyboard and tablet service.' },
    yes: [], no: ['service-tabletinput']
  },
  {
    id: 'maps', icon: 'i-globe',
    ru: { question: 'Нужны ли вам карты и определение местоположения в Windows?', hint: 'Если нет — отключим загружаемые карты MapsBroker.' },
    en: { question: 'Do you need Maps and location services in Windows?', hint: 'If not, we will disable the downloadable maps service.' },
    yes: [], no: ['mapsbroker-off']
  },
  {
    id: 'games', icon: 'i-spark',
    ru: { question: 'Играете ли вы на этом компьютере?', hint: 'Если да — включим игровой режим и уберём фоновые ограничения сети и мультимедиа.' },
    en: { question: 'Do you play games on this computer?', hint: 'If yes, we will enable Game Mode and remove background network and multimedia throttling.' },
    yes: ['game-mode', 'system-responsiveness', 'network-throttling'], no: []
  },
  {
    id: 'search', icon: 'i-search',
    ru: { question: 'Пользуетесь ли вы поиском по файлам в Проводнике?', hint: 'Если нет — отключим фоновую индексацию Windows Search.' },
    en: { question: 'Do you use file search in Explorer?', hint: 'If not, we will disable Windows Search indexing.' },
    yes: [], no: ['search-indexing']
  },
  {
    id: 'networkshare', icon: 'i-globe',
    ru: { question: 'Нужен ли вам общий доступ к файлам по локальной сети?', hint: 'Если нет — отключим LLMNR (разрешение имён в локальной сети).' },
    en: { question: 'Do you need local-network file sharing?', hint: 'If not, we will disable LLMNR (local name resolution).' },
    yes: [], no: ['llmnr-off']
  },
  {
    id: 'longpaths', icon: 'i-folder',
    ru: { question: 'Работаете ли вы с глубоко вложенными папками или длинными путями?', hint: 'Если да — включим поддержку длинных путей Windows.' },
    en: { question: 'Do you work with deeply nested folders or long file paths?', hint: 'If yes, we will enable Windows long-path support.' },
    yes: ['long-paths'], no: []
  },
  {
    id: 'privacy', icon: 'i-shield-check',
    ru: { question: 'Хотите ли вы отключить телеметрию, рекламный ID и запросы отзывов Windows?', hint: 'Если да — уменьшим телеметрию, рекламу, отчёты об ошибках и историю действий.' },
    en: { question: 'Do you want to disable telemetry, the advertising ID and Windows feedback prompts?', hint: 'If yes, we will reduce telemetry, ads, error reports and activity history.' },
    yes: ['telemetry', 'advertising-id', 'tailored-experiences', 'windows-feedback', 'activity-history', 'error-reporting', 'track-recent'], no: []
  },
  {
    id: 'background', icon: 'i-package',
    ru: { question: 'Нужны ли вам фоновые приложения и push-уведомления Магазина?', hint: 'Если нет — отключим фоновые UWP-приложения, WAP и службу push-уведомлений.' },
    en: { question: 'Do you need background Store apps and push notifications?', hint: 'If not, we will disable background UWP apps, WAP and the Windows push notifications service.' },
    yes: [], no: ['background-apps', 'dmwappush-off', 'service-wpnservice']
  },
  {
    id: 'remote', icon: 'i-globe',
    ru: { question: 'Пользуетесь ли вы удалённым доступом к этому ПК?', hint: 'Если нет — отключим удалённый реестр, помощника и RemoteAccess.' },
    en: { question: 'Do you use remote access to this PC?', hint: 'If not, we will disable Remote Registry, Remote Assistance and RemoteAccess.' },
    yes: [], no: ['remote-registry-off', 'remote-assistance', 'service-remoteaccess']
  },
  {
    id: 'delivery', icon: 'i-download',
    ru: { question: 'Хотите ли отключить P2P-раздачу обновлений Windows другим компьютерам?', hint: 'Если да — Delivery Optimization перестанет раздавать обновления по сети.' },
    en: { question: 'Do you want to disable P2P sharing of Windows updates with other PCs?', hint: 'If yes, Delivery Optimization will stop sharing updates over the network.' },
    yes: ['delivery-optimization'], no: []
  },
  {
    id: 'faststartup', icon: 'i-power',
    ru: { question: 'Хотите ли отключить «Быстрый запуск» Windows?', hint: 'Если да — выключение станет полным; это иногда помогает драйверам и обновлениям.' },
    en: { question: 'Do you want to disable Windows Fast Startup?', hint: 'If yes, shutdown will be complete; this may help with drivers and updates.' },
    yes: ['fast-startup-off'], no: []
  },
  {
    id: 'storeupdate', icon: 'i-package',
    ru: { question: 'Нужно ли автоматически обновлять приложения Microsoft Store?', hint: 'Если нет — отключим автообновление приложений Магазина.' },
    en: { question: 'Should Microsoft Store apps update automatically?', hint: 'If not, we will disable automatic Store app updates.' },
    yes: [], no: ['store-auto-update']
  },
  {
    id: 'automaintenance', icon: 'i-auto',
    ru: { question: 'Отключить автоматическое обслуживание Windows в простое?', hint: 'Если да — Windows не будет сама запускать обслуживание и оптимизацию диска.' },
    en: { question: 'Disable automatic Windows maintenance when idle?', hint: 'If yes, Windows will not run maintenance and drive optimization automatically.' },
    yes: ['auto-maintenance'], no: []
  },
  {
    id: 'visual', icon: 'i-layers',
    ru: { question: 'Хотите ли ускорить интерфейс за счёт анимаций и прозрачности?', hint: 'Если да — отключим эффекты окна и панели задач.' },
    en: { question: 'Do you want a snappier interface by reducing animations and transparency?', hint: 'If yes, we will turn off window and taskbar effects.' },
    yes: ['window-animations', 'transparency-off', 'menu-delay'], no: []
  },
  {
    id: 'extensions', icon: 'i-file',
    ru: { question: 'Показывать расширения файлов в Проводнике?', hint: 'Если да — у файлов всегда будет видно расширение (.exe, .txt и другие).' },
    en: { question: 'Show file extensions in Explorer?', hint: 'If yes, file extensions such as .exe and .txt will always be visible.' },
    yes: ['file-ext'], no: []
  },
  {
    id: 'taskbarsec', icon: 'i-clock',
    ru: { question: 'Показывать секунды в часах на панели задач?', hint: 'Если да — в системных часах появятся секунды.' },
    en: { question: 'Show seconds in the taskbar clock?', hint: 'If yes, the system clock will display seconds.' },
    yes: ['taskbar-seconds'], no: []
  },
  {
    id: 'websearch', icon: 'i-search',
    ru: { question: 'Отключить веб-подсказки в поиске Windows?', hint: 'Если да — поиск перестанет отправлять запросы в интернет.' },
    en: { question: 'Disable web suggestions in Windows Search?', hint: 'If yes, Windows Search will stop sending queries to the internet.' },
    yes: ['web-search-off'], no: []
  },
  {
    id: 'widgets', icon: 'i-layers',
    ru: { question: 'Нужны ли вам виджеты Windows?', hint: 'Если нет — отключим панель виджетов в Windows 11.' },
    en: { question: 'Do you need Windows widgets?', hint: 'If not, we will disable the widgets panel in Windows 11.' },
    yes: [], no: ['widgets-off']
  },
  {
    id: 'copilot', icon: 'i-spark',
    ru: { question: 'Пользуетесь ли вы Windows Copilot?', hint: 'Если нет — скроем и отключим Copilot в Windows 11.' },
    en: { question: 'Do you use Windows Copilot?', hint: 'If not, we will hide and disable Copilot in Windows 11.' },
    yes: [], no: ['copilot-off']
  },
  {
    id: 'endtask', icon: 'i-sliders',
    ru: { question: 'Добавить «Завершить задачу» в контекстное меню панели задач?', hint: 'Если да — зависшее приложение можно будет закрыть прямо с панели задач.' },
    en: { question: 'Add “End task” to the taskbar context menu?', hint: 'If yes, you can close a frozen app directly from the taskbar.' },
    yes: ['taskbar-end-task'], no: []
  },
  {
    id: 'launchthispc', icon: 'i-folder',
    ru: { question: 'Открывать «Этот компьютер» по умолчанию в Проводнике?', hint: 'Если да — Проводник будет запускаться со списка дисков, а не с быстрого доступа.' },
    en: { question: 'Open “This PC” by default in Explorer?', hint: 'If yes, Explorer will start with drives instead of Quick Access.' },
    yes: ['launch-this-pc'], no: []
  },
  {
    id: 'hiddenfiles', icon: 'i-file',
    ru: { question: 'Показывать скрытые файлы и папки в Проводнике?', hint: 'Если да — скрытые объекты станут видны (не удаляйте их без необходимости).' },
    en: { question: 'Show hidden files and folders in Explorer?', hint: 'If yes, hidden items become visible (do not delete them unless you know what they are).' },
    yes: ['hidden-files'], no: []
  }
];
