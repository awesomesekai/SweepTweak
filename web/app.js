/* ==================================================================
   SweepTweak — браузерный интерфейс
   Локальный сервер: /api/state, /api/job, /api/settings, /api/open, ...
   Без библиотек и внешних зависимостей.
   ================================================================== */
(function () {
  'use strict';

  /* ---------------- helpers ---------------- */
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var TOKEN = (document.querySelector('meta[name="st-token"]') || {}).content || '';
  var IS_ADMIN = (document.querySelector('meta[name="st-admin"]') || {}).content === 'true';
  var params = new URLSearchParams(location.search);
  var FORCED_THEME = params.get('theme');
  var FORCED_VIEW = params.get('view');
  var NOFX = params.get('nofx') === '1';

  var ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return ESC_MAP[c]; }); }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function afterPaintFor(view, fn) {
    requestAnimationFrame(function () {
      setTimeout(function () { if (S.view === view) fn(); }, 0);
    });
  }
  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
  function isArr(v) { return Array.isArray(v); }
  function arr(v) { return isArr(v) ? v : (v == null ? [] : [v]); }

  /* ---------------- i18n ---------------- */
  var I18N = {
    ru: {
      'page.clean.title': 'Очистка',
      'page.clean.sub': 'Временные файлы и кэши. Документы, история и пароли не затрагиваются.',
      'page.tools.title': 'Инструменты',
      'page.tools.sub': 'Состояние системы, тяжёлые папки и файлы, обслуживание.',
      'page.optimize.title': 'Оптимизация',
      'page.optimize.sub': 'Безопасные твики Windows: производительность, игры и приватность.',
      'page.uninstall.title': 'Удаление программ',
      'page.uninstall.sub': 'Установленные приложения Windows. Выберите программы и удалите их по очереди.',
      'page.reports.title': 'Отчёты',
      'page.reports.sub': 'История очисток: когда, сколько и сколько пунктов.',
      'page.settings.title': 'Настройки',
      'page.settings.sub': 'Тема, язык и поведение утилиты.',
      'main.optimizeCta': 'Оптимизировать ПК',
      'quiz.chooseTitle': 'Как оптимизировать ПК?',
      'quiz.chooseBody': 'Ответьте на несколько вопросов — или откройте полный список твиков и настройте всё вручную.',
      'quiz.eyebrow': 'Настройка под ваш сценарий',
      'quiz.recommended': 'Рекомендуем',
      'quiz.expertKicker': 'Для уверенных пользователей',
      'quiz.noviceDesc': 'Простые вопросы о том, как вы пользуетесь ПК. На их основе я соберу безопасный набор настроек.',
      'quiz.expertDesc': 'Полный каталог твиков: изучайте описания и риски, выбирайте нужное вручную.',
      'quiz.noviceMeta': '{n} вопроса · около 2 минут',
      'quiz.expertMeta': '{n} твиков · полный контроль',
      'quiz.noviceCta': 'Подобрать настройки',
      'quiz.expertCta': 'Открыть все твики',
      'quiz.trust': 'Ничего не применится без вашего подтверждения. Изменения можно откатить.',
      'quiz.changesLabel': 'Что изменится',
      'quiz.backHint': 'Ответ можно изменить кнопкой «Назад».',
      'quiz.novice': 'Неопытный',
      'quiz.expert': 'Эксперт',
      'quiz.title': 'Оптимизатор',
      'quiz.stepTitle': 'Вопрос {n} из {total}',
      'quiz.yes': 'Да',
      'quiz.no': 'Нет',
      'quiz.back': 'Назад',
      'quiz.confirmTitle': 'Подтвердить оптимизацию?',
      'quiz.confirmBody': 'Будут применены настройки ({n}):',
      'quiz.confirmNone': 'Изменения не требуются: подходящие настройки уже применены или недоступны.',
      'quiz.confirmBtn': 'Подтвердить оптимизацию',
      'quiz.confirmHint': 'После применения изменения можно откатить в разделе «Оптимизация» — там сохраняется снимок.',
      'main.safeNote': 'Безопасно · резервные копии перед изменениями',
      'main.pcQuickAria': 'Состояние защиты ПК',
      'intel.pcTitle': 'Этот ПК',
      'intel.planTitle': 'Что будет очищено',
      'intel.live': 'Онлайн',
      'intel.cpu': 'Процессор',
      'intel.cores': 'Ядра / потоки',
      'intel.ram': 'Оперативная память',
      'intel.gpu': 'Видеокарта',
      'intel.gpuDriver': 'Драйвер видеокарты',
      'intel.board': 'Материнская плата',
      'intel.bios': 'BIOS',
      'intel.os': 'Windows',
      'intel.display': 'Дисплей',
      'intel.power': 'План питания',
      'intel.disk': 'Системный диск',
      'intel.defender': 'Защитник Windows',
      'intel.planTotal': 'Можно освободить',
      'intel.safe': 'Документы, история и пароли не затрагиваются.',
      'intel.planEmpty': 'Запустите сканирование — здесь появится план очистки.',
      'intel.planMore': 'И ещё категорий: {n}',
      'intel.on': 'Вкл',
      'intel.off': 'Выкл',
      'intel.mhz': 'МГц',

      'nav.clean': 'Очистка',
      'nav.tools': 'Инструменты',
      'nav.optimize': 'Оптимизация',
      'nav.uninstall': 'Удаление программ',
      'nav.reports': 'Отчёты',
      'nav.settings': 'Настройки',
      'nav.logs': 'Журнал',
      'nav.about': 'Об утилите',
      'optimize.kicker': 'Твики Windows',
      'optimize.lead': 'Безопасные изменения Windows с локальным бэкапом. Применяйте по одному и возвращайте исходное состояние в любой момент.',
      'optimize.catsTitle': 'Категории',
      'optimize.catsLead': 'Выберите раздел — твики откроются справа.',
      'optimize.close': 'Закрыть',
      'optimize.applied': 'Активно: {n} из {total}',
      'optimize.backupNote': 'Исходные значения сохраняются перед изменением',
      'optimize.adminBanner': 'Часть твиков требует прав администратора. Запустите SweepTweak.Desktop.exe от имени администратора, чтобы они стали доступны.',
      'optimize.apply': 'Применить',
      'optimize.revert': 'Вернуть',
      'optimize.active': 'Активно',
      'optimize.activeSystem': 'Уже включено в системе',
      'optimize.inactive': 'Не применено',
      'optimize.adminRequired': 'Нужны права администратора',
      'optimize.unavailable': 'Недоступно',
      'optimize.details': 'Подробнее',
      'optimize.hide': 'Свернуть',
      'optimize.what': 'Что делает',
      'optimize.why': 'Чем полезен',
      'optimize.caution': 'Важно',
      'optimize.reboot': 'Нужна перезагрузка',
      'optimize.tagAdmin': 'Нужен админ',
      'optimize.tagReboot': 'Перезагрузка',
      'optimize.tier.rec': 'Рекомендовано',
      'optimize.tier.sit': 'Ситуативно',
      'optimize.tier.risk': 'Риск',
      'optimize.legendTitle': 'Маркеры',
      'optimize.tierWhyLabel': 'Почему маркер:',
      'optimize.tierWhy.rec': 'Безопасно для большинства ПК: понятная польза и минимальные побочные эффекты.',
      'optimize.tierWhy.sit': 'Стоит почитать подробности об этом твике: не понимая, что именно он делает, можно сделать только хуже.',
      'optimize.tierWhy.risk': 'Твик может дать значительный прирост и уменьшение задержки, но почти всегда нужно будет чем-то пожертвовать. Стоит внимательно читать подробности перед тем, как включать твик.',
      'optimize.select': 'Выбрать',
      'optimize.deselect': 'Убрать из выбранных',
      'optimize.selected': 'Выбрано',
      'optimize.batchCount': 'Выбрано: {n}',
      'optimize.batchApply': 'Применить',
      'optimize.batchClear': 'Снять выбор',
      'optimize.batchBusy': 'Применяю…',
      'optimize.batchDone': 'Применено твиков: {n}',
      'optimize.batchFailed': 'Не удалось применить: {n}',
      'optimize.rebootTitle': 'Перезагрузка ПК',
      'optimize.rebootBody': 'Твики применены. Перезагрузите компьютер, чтобы изменения вступили в силу.',
      'optimize.rebootNow': 'Перезагрузить',
      'optimize.rebootLater': 'Позже',
      'optimize.rebooting': 'Перезагрузка…',
      'optimize.backups': 'Резервные копии',
      'optimize.snapshotsTitle': 'Резервные копии твиков',
      'optimize.snapshotsLead': 'Сохраните текущую конфигурацию включённых твиков и вернитесь к ней позже.',
      'optimize.snapshotNamePh': 'Название копии (необязательно)',
      'optimize.snapshotCreate': 'Создать резервную копию',
      'optimize.snapshotsEmpty': 'Резервных копий пока нет. Нажмите «Создать резервную копию».',
      'optimize.snapshotDefaultName': 'Копия {date}',
      'optimize.snapshotCreated': 'Резервная копия создана.',
      'optimize.snapshotDeleted': 'Резервная копия удалена.',
      'optimize.snapshotRestore': 'Восстановить',
      'optimize.snapshotDelete': 'Удалить',
      'optimize.snapshotRestoreConfirm': 'Восстановить конфигурацию из копии «{name}»?',
      'optimize.snapshotDeleteConfirm': 'Удалить резервную копию «{name}»?',
      'optimize.snapshotRestored': 'Конфигурация восстановлена. Изменено твиков: {n}.',
      'optimize.snapshotUnchanged': 'Конфигурация уже соответствует этой копии.',
      'optimize.snapshotFailed': 'Не удалось восстановить твиков: {n}',
      'optimize.snapshotActive': 'Активно твиков: {n}',
      'optimize.snapshotNoActive': 'Нет активных твиков',
      'optimize.snapshotRebootBody': 'Конфигурация восстановлена. Перезагрузите компьютер, чтобы изменения вступили в силу.',
      'optimize.failTitle': 'Не удалось применить',
      'optimize.failRestoreTitle': 'Не удалось восстановить',
      'optimize.failLead': 'Эти твики не изменились. Причина:',
      'optimize.failRestoreLead': 'Эти твики не удалось восстановить. Причина:',
      'optimize.failClose': 'Понятно',
      'optimize.errAdmin': 'Нужны права администратора. Запустите SweepTweak.Desktop.exe от имени администратора.',
      'optimize.errAccessDenied': 'Windows не разрешила изменить параметр: доступ к нему защищён. Возможно, им управляет система или другая программа.',
      'optimize.errServiceUnavailable': 'Служба не найдена в этой версии Windows.',
      'optimize.errPowerPlan': 'Не удалось переключить план питания на этой системе.',
      'optimize.errBackup': 'Не удалось сохранить резервную копию исходного значения.',
      'optimize.errNoBackup': 'Нет сохранённой резервной копии для отката.',
      'optimize.errUnknown': 'Неизвестная ошибка.',
      'optimize.loading': 'Загружаю твики…',
      'optimize.empty': 'Не удалось загрузить список твиков.',
      'optimize.appliedToast': 'Твик применён. Исходные значения сохранены.',
      'optimize.revertedToast': 'Твик откатан — исходные значения восстановлены.',
      'optimize.hasBackup': 'Бэкап сохранён',
      'optimize.error': 'Не удалось выполнить: {msg}',
      'optimize.confirm': 'Применить этот твик? Исходные значения будут сохранены, откат доступен здесь же.',
      'optimize.confirmBatch': 'Среди выбранных есть рискованные твики. Применить выбранное? Исходные значения будут сохранены.',
      'optimize.category.perf': 'Производительность',
      'optimize.category.games': 'Игры',
      'optimize.category.privacy': 'Приватность',
      'a11y.nav': 'Навигация',
      'a11y.theme': 'Тема',
      'a11y.clear': 'Очистить поиск',
      'a11y.sort': 'Сортировка',
      'page.logs.title': 'Журнал',
      'page.logs.sub': 'Последние действия, очистки и ошибки.',
      'page.about.title': 'Об утилите',
      'page.about.sub': 'Версия, пути и горячие клавиши.',
      'row.zero': '0 Б',
      'row.unknown': 'н/д',
      'row.unknownHint': 'Размер ещё не измерен — запустите сканирование',
      'modal.browser.list': 'Запущены:',
      'modal.browser.close': 'Закрыть браузеры и очистить',
      'toast.browsersClosed': 'Закрыто процессов браузеров: {n}',
      'about.diag': 'Диагностика',
      'app.env': 'Локально',
      'boot.loading': 'Подготовка интерфейса',
      'boot.tagline': 'Очистка Windows · Удаление программ · Отчёты',
      'boot.status1': 'Инициализация',
      'boot.status2': 'Загрузка модулей',
      'boot.status3': 'Подключение к серверу',
      'boot.status4': 'Загрузка данных',
      'boot.status5': 'Почти готово',
      'boot.sub': 'Локальная очистка Windows',
      'boot.step1': 'Подключение к серверу',
      'boot.step2': 'Загрузка данных',
      'boot.step3': 'Подготовка интерфейса',
      'boot.ready': 'Готово',
      'boot.hint': 'Локальный сервер · 127.0.0.1',
      'uninstall.refresh': 'Обновить',
      'uninstall.search': 'Поиск по программам',
      'uninstall.count': 'Программ: {n}',
      'uninstall.loading': 'Загружаю список программ…',
      'uninstall.empty': 'Программы не найдены',
      'uninstall.note': 'Список Win32/MSI-программ из реестра Windows. Для системных программ нужны права администратора; часть деинсталляторов открывает собственное окно.',
      'uninstall.selectAll': 'Выбрать все',
      'uninstall.clear': 'Снять',
      'uninstall.remove': 'Удалить выбранные',
      'uninstall.removeCount': 'Удалить выбранные ({n})',
      'uninstall.queue': 'Очередь:',
      'uninstall.queueEmpty': 'Программы не выбраны',
      'uninstall.confirmTitle': 'Удалить выбранные программы?',
      'uninstall.confirmBody': 'Будут запущены штатные деинсталляторы для программ: {n}. Некоторые могут открыть собственное окно. Продолжить?',
      'uninstall.confirmBtn': 'Удалить',
      'uninstall.starting': 'Запуск удаления…',
      'uninstall.running': 'Удаление: {name}',
      'uninstall.runningShort': 'Удаление программ',
      'uninstall.done': 'Удаление завершено',
      'uninstall.resultTitle': 'Удаление завершено',
      'uninstall.resultSummary': 'Успешно удалено: {ok} из {total}',
      'uninstall.status.ok': 'Удалено',
      'uninstall.status.partial': 'Команда выполнена, запись осталась',
      'uninstall.status.error': 'Ошибка',
      'uninstall.status.cancelled': 'Отменено',
      'uninstall.status.timeout': 'Таймаут',
      'logs.title': 'Журнал',
      'logs.sub': 'Последние действия, очистки и ошибки',
      'logs.refresh': 'Обновить',
      'logs.openFolder': 'Папка журналов',
      'logs.empty': 'Журнал пока пуст — запустите сканирование.',
      'logs.lines': 'показано {shown} из {total}',
      'logs.total': 'строк: {n}',
      'logs.searchPh': 'Поиск в журнале',
      'logs.all': 'Все',
      'logs.info': 'Инфо',
      'logs.warn': 'Важное',
      'logs.err': 'Ошибки',
      'logs.copy': 'Копировать',
      'logs.copied': 'Журнал скопирован',
      'logs.copyFailed': 'Не удалось скопировать журнал',
      'logs.noMatch': 'По фильтру ничего не найдено',
      'about.title': 'Об утилите',
      'about.sub': 'Версия, пути и горячие клавиши',
      'about.version': 'Версия',
      'about.admin': 'Права администратора',
      'about.ps': 'PowerShell',
      'about.os': 'Система',
      'about.host': 'Компьютер',
      'about.port': 'Порт',
      'about.started': 'Сервер запущен',
      'about.uptime': 'Аптайм',
      'about.dataDir': 'Папка данных',
      'about.reportsDir': 'Папка отчётов',
      'about.logsDir': 'Папка журналов',
      'about.yes': 'да',
      'about.no': 'нет',
      'about.hotkeys': 'Горячие клавиши',
      'hotkey.search': 'Фокус в поиск',
      'hotkey.esc': 'Закрыть диалог / сбросить поиск',
      'hotkey.enter': 'Подтвердить в диалоге',
      'hotkey.tab': 'Перемещение фокуса внутри диалога',

      'app.admin': 'Администратор',
      'app.adminHint': 'Системные папки доступны',
      'app.adminOff': 'Обычный режим',
      'app.adminOffHint': 'Только папки пользователя',
      'gate.title': 'Нужны права администратора',
      'gate.body': 'SweepTweak запущен без прав администратора. Пользоваться утилитой сейчас нельзя.',
      'gate.step1': 'Закройте окно приложения.',
      'gate.step2': 'Нажмите правой кнопкой по SweepTweak.Desktop.exe → «Запуск от имени администратора».',
      'gate.step3': 'Запустите SweepTweak.Desktop.exe от имени администратора.',
      'gate.stop': 'Остановить сервер',
      'gate.stopping': 'Останавливаю…',
      'gate.stopped': 'Приложение остановлено. Закройте окно и запустите SweepTweak.Desktop.exe от имени администратора.',
      'server.stop': 'Остановить сервер',
      'server.stopTitle': 'Остановить локальный сервер и завершить фоновые процессы',
      'server.stopping': 'Останавливаю сервер…',
      'settings.quit': 'Остановить сервер',
      'quit.close': 'Закрыть окно',

      'hero.junk': 'Найдено мусора',
      'hero.junkNote': 'Обновите, чтобы посчитать размеры.',
      'hero.junkNoteCached': 'Размеры прошлого скана. Обновите, чтобы проверить.',
      'hero.junkNoteStale': 'После очистки данные устарели — обновите, чтобы увидеть остатки.',
      'hero.junkNoteFresh': 'Скан завершён только что.',
      'hero.junkNoteEmpty': 'Мусора не найдено — всё чисто.',
      'hero.free': 'свободно',
      'hero.freeSpace': 'Свободно на C:',
      'hero.breakdown': 'Структура мусора',
      'hero.breakdownHint': 'Нажмите на категорию, чтобы отфильтровать',
      'hero.selected': 'К очистке',
      'hero.noneSelected': 'Ничего не выбрано',
      'hero.selectedCount': '{n} из {total} пунктов',
      'hero.lowSpace': 'Мало свободного места',

      'btn.scan': 'Обновить',
      'btn.scanning': 'Сканирую…',
      'btn.clean': 'Очистить выбранное',
      'btn.cleaning': 'Очищаю…',
      'btn.dry': 'Тест-режим',
      'btn.default': 'Рекомендуемое',
      'btn.run': 'Запустить',
      'btn.clear': 'Снять',
      'btn.cancel': 'Отмена',
      'btn.close': 'Закрыть',

      'search.placeholder': 'Поиск по названию',
      'sort.group': 'По группам',
      'sort.sizeDesc': 'Крупные сначала',
      'sort.sizeAsc': 'Мелкие сначала',
      'sort.name': 'По названию',
      'toolbar.all': 'Все',
      'toolbar.invert': 'Инвертировать',

      'list.emptyTitle': 'Ничего не найдено',
      'list.emptyDesc': 'Измените запрос или сбросьте фильтр.',
      'list.clearFilter': 'Сбросить фильтр',
      'list.title': 'Цели очистки',
      'list.countLabel': 'Всего',
      'row.open': 'Открыть папку',
      'risk.badge': 'риск',

      'tool.health': 'Здоровье ПК',
      'tool.healthDesc': 'Место, память, диски, защита',
      'tool.top': 'Топ папок',
      'tool.topDesc': 'Самые тяжёлые папки',
      'tool.big': 'Крупные файлы',
      'tool.bigDesc': 'Больше 1 ГБ вне системных папок',
      'tool.maint': 'Обслуживание',
      'tool.maintDesc': 'DNS, журналы, сеть, sfc, драйверы',
      'tool.idle': 'Запустите, чтобы получить данные.',
      'tool.running': 'Работаю…',
      'tool.empty': 'Ничего не найдено.',
      'tool.noData': 'Нет данных',

      'maint.dns': 'Сбросить DNS',
      'maint.logs': 'Очистить журналы',
      'maint.net': 'Сброс сети',
      'maint.dism': 'Очистить WinSxS',
      'maint.sfc': 'sfc + DISM',
      'maint.orphans': 'Хвосты деинсталляции',
      'maint.drivers': 'Старые драйверы',

      'health.os': 'Система',
      'health.uptime': 'Аптайм',
      'health.ram': 'Память',
      'health.disks': 'Диски',
      'health.diskHealth': 'Здоровье дисков',
      'health.restore': 'Точки восстановления',
      'health.defender': 'Защитник',
      'health.reboot': 'Перезагрузка',
      'health.problems': 'Замечания',
      'health.none': 'Замечаний нет',
      'health.needReboot': 'Требуется перезагрузка',

      'reports.title': 'Отчёты и история',
      'reports.sub': 'Сколько освобождено за всё время',
      'reports.total': 'Всего освобождено',
      'reports.runs': 'Запусков: {n}',
      'reports.noHistory': 'Очисток ещё не было.',
      'reports.exportCsv': 'CSV размеров',
      'reports.openFolder': 'Папка отчётов',
      'reports.openLast': 'Последний HTML',
      'reports.colDate': 'Дата',
      'reports.colItems': 'Пунктов',
      'reports.colSize': 'Освобождено',
      'reportStatus.ok': 'удалено',
      'reportStatus.partial': 'частично',
      'reportStatus.blocked': 'заблокировано',
      'reportStatus.busy': 'занято',
      'reportStatus.dry': 'тест',
      'reportStatus.empty': 'пусто',
      'reportStatus.error': 'ошибка',
      'reportStatus.found': 'найдено',
      'reportStatus.reparse': 'ссылка',
      'reportStatus.scan': 'скан',
      'reportStatus.action': 'действие',
      'reportStatus.pending': 'ожидание',
      'reports.details': 'Что было очищено',
      'reports.item': 'Пункт',
      'reports.before': 'Было',
      'reports.freed': 'Освобождено',
      'reports.status': 'Статус',
      'reports.noDetails': 'Детали этого запуска не найдены. Полный отчёт мог быть удалён.',
      'reports.openJson': 'Открыть полный отчёт',

      'settings.title': 'Настройки',
      'settings.sub': 'Тема, язык и поведение',
      'settings.appearance': 'Внешний вид',
      'settings.theme': 'Тема',
      'settings.themeHint': 'Авто следует за системой',
      'settings.themeAuto': 'Авто',
      'settings.themeLight': 'Светлая',
      'settings.themeDark': 'Тёмная',
      'settings.style': 'Стиль',
      'settings.styleHint': 'Акцент и фон — сохраняется в настройках',
      'style.aurora': 'Обычный',
      'style.graphite': 'Матовый',
      'settings.lite': 'Лёгкий режим',
      'settings.liteHint': 'Меньше анимаций и фона — для слабых ПК',
      'settings.updates': 'Обновления',
      'settings.updateCurrent': 'Текущая версия',
      'settings.checkUpdates': 'Проверить обновления',
      'update.checking': 'Проверяю обновления…',
      'update.latest': 'У вас последняя версия',
      'update.available': 'Доступна новая версия {version}',
      'update.error': 'Не удалось проверить обновления: {msg}',
      'update.open': 'Открыть релиз',
      'update.noReleases': 'Релизов пока нет — новая версия появится во вкладке Releases',
      'update.openReleases': 'Открыть Releases',
      'update.autoTitle': 'Доступно обновление {version}',
      'update.autoBody': 'В GitHub уже есть новая версия. Установить её сейчас? Файлы утилиты обновятся автоматически, данные и настройки сохранятся.',
      'update.install': 'Установить обновление',
      'update.later': 'Позже',
      'update.installing': 'Скачиваю и устанавливаю обновление…',
      'update.installed': 'Обновление установлено. Перезапускаю сервер…',
      'update.installManual': 'Обновление установлено. Закройте приложение, чтобы завершить установку.',
      'update.installedClose': 'Обновление установлено. Оно применится при следующем закрытии приложения.',
      'update.installFailed': 'Не удалось установить обновление: {msg}',
      'update.noAsset': 'В релизе нет ZIP-архива для установки',
      'update.notes': 'Что нового',
      'update.published': 'Опубликовано {date}',
      'settings.lang': 'Язык',
      'settings.langHint': 'Применяется сразу',
      'settings.behavior': 'Поведение',
      'settings.scan': 'Режим скана',
      'settings.scanHint': 'Скорость или аккуратность',
      'settings.scanFast': 'Быстрый',
      'settings.scanThorough': 'Аккуратный',
      'settings.notify': 'Уведомления',
      'settings.notifyHint': 'Результат в трее',
      'settings.report': 'Сохранять отчёт',
      'settings.reportHint': 'HTML после очистки',
      'settings.system': 'Система',
      'settings.shortcuts': 'Ярлыки',
      'settings.shortcutsHint': 'Рабочий стол и Пуск — SweepTweak',
      'settings.shortcutsBtn': 'Создать',
      'settings.data': 'Папка данных',
      'settings.dataBtn': 'Открыть',
      'settings.quitHint': 'Остановит сервер и фоновые задачи',
      'settings.stopServer': 'Остановить сервер',
      'settings.stopServerBtn': 'Остановить',
      'toast.browsersUnknown': 'Не удалось проверить запущенные браузеры — продолжаю без проверки.',

      'quit.title': 'SweepTweak остановлен',
      'quit.body': 'Фоновые процессы завершены. Окно можно закрыть — запустить SweepTweak снова можно через ярлык.',

    'status.ready': 'Готово к работе.',
    'aria.progress': 'Прогресс',
      'status.stopping': 'Останавливаю сервер…',
      'status.cleaningNamed': 'Очистка: {name}',
      'status.cleanDry': 'Тест завершён. Освободилось бы {size}',
      'status.action': 'Выполняется: {name}',
      'status.health': 'Проверяю здоровье ПК…',
      'status.topfolders': 'Считаю папки…',
      'status.bigfiles': 'Ищу крупные файлы…',
      'status.orphans': 'Ищу хвосты деинсталляции…',
      'status.drivers': 'Ищу старые драйверы…',
      'toast.offline': 'Нет связи с локальным сервером. Перезапустите SweepTweak.',
      'toast.orphansNone': 'Хвостов не найдено.',
      'toast.driversNone': 'Старых драйверов не найдено.',
      'big.delete': 'Удалить в корзину',
      'status.scanning': 'Сканирую…',
      'status.cleaning': 'Очищаю…',
      'status.cleanDone': 'Готово. Освобождено {size}.',
      'status.scanDone': 'Скан завершён: {size}.',
      'result.title': 'Очистка завершена',
      'result.dryTitle': 'Тестовый прогон завершён',
      'result.freed': 'Освобождено',
      'result.wouldFree': 'Освободилось бы',
      'result.dry': 'Файлы не удалялись — это тест-режим.',
      'result.items': 'Очищено пунктов: {n}',
      'result.itemsTitle': 'Что очищено',
      'result.noItems': 'Детали появятся в отчёте.',
      'result.openHtml': 'Открыть HTML-отчёт',
      'whatsNew.title': 'Что нового в v{version}',
      'whatsNew.sub': 'Вот что изменилось в новой версии:',

      'toast.scanDone': 'Скан завершён: {size}',
      'toast.busyWait': 'Дождитесь завершения текущей операции — действие начнётся автоматически.',
      'toast.cleanDone': 'Освобождено {size}',
      'toast.cleanDry': 'Тест: освободилось бы {size}',
      'toast.cleanNothing': 'Нечего очищать',
      'toast.saved': 'Настройки сохранены',
      'toast.error': 'Ошибка: {msg}',
      'toast.shortcuts': 'Ярлыки созданы',
      'toast.shortcutFailed': 'Не удалось создать ярлыки — проверьте права',
    'toast.deleted': 'В корзину: {n} файлов, {size}',
    'toast.deleteNone': 'Файл не удалён: возможно, он уже отсутствует или изменился.',
      'toast.actionDone': 'Готово: {name}',
      'toast.exported': 'CSV сохранён',
      'toast.opened': 'Открыто в проводнике',
      'toast.openFailed': 'Не удалось открыть',
      'toast.logsDirUnknown': 'Не удалось определить папку журналов',
      'toast.exportFailed': 'Не удалось экспортировать',
      'unit.day': 'д',
      'unit.hour': 'ч',
      'unit.min': 'мин',
      'browser.yandex': 'Яндекс Браузер',
      'browser.other': 'Браузер',

      'modal.clean.title': 'Очистить выбранное?',
      'modal.clean.body': 'Будет удалено {n} пунктов на {size}.',
      'modal.clean.confirm': 'Очистить',
      'modal.dry.title': 'Тестовый прогон',
      'modal.dry.body': 'Файлы не удаляются. Покажу, что и сколько освободилось бы.',
      'modal.dry.confirm': 'Запустить тест',
      'modal.risky.title': 'Есть рискованные пункты',
      'modal.close': 'Закрыть',
      'modal.risky.body': 'Среди выбранного есть пункты, которые могут сбросить настройки или потребовать перезагрузки.',
      'modal.risky.listTitle': 'Рискованные:',
      'modal.risky.word': 'Введите {word}, чтобы подтвердить',
      'modal.risky.confirm': 'Подтвердить очистку',
      'modal.browser.title': 'Браузеры запущены',
      'modal.browser.body': 'Пока браузеры открыты, их кэш занят и часть файлов не удалится. Закройте их и повторите — или очистите остальное.',
      'modal.browser.skip': 'Без браузеров',
      'modal.browser.continue': 'Всё равно очистить',
      'modal.orphans.title': 'Хвосты деинсталляции',
      'modal.orphans.body': 'Найдено {n} записей об удалённых программах. Их можно удалить.',
      'modal.orphans.confirm': 'Удалить записи',
      'modal.drivers.title': 'Старые драйверы',
      'modal.drivers.body': 'Найдено {n} неиспользуемых драйверов. Их можно удалить.',
      'modal.drivers.confirm': 'Удалить драйверы',
      'modal.action.title': 'Выполнить действие?',
      'modal.action.body': '«{name}» — системное действие. Оно может занять время.',
      'modal.action.confirm': 'Выполнить',
      'modal.delete.title': 'Удалить файлы?',
      'modal.delete.body': 'Файлы будут отправлены в корзину. Освободится {size}.',
      'modal.delete.confirm': 'В корзину',
      'modal.quit.title': 'Остановить сервер?',
      'modal.quit.body': 'Сервер и все его фоновые процессы будут остановлены. Страница перестанет обновляться; данные, настройки и отчёты сохранятся.',
      'modal.quit.busy': 'Сейчас выполняется операция — она будет прервана.',
      'modal.quit.confirm': 'Остановить',
      'modal.word': 'УДАЛИТЬ',
      'modal.deleteWord': 'УДАЛИТЬ',
      'nav.internet': 'Интернетометр',
      'page.internet.title': 'Интернетометр',
      'page.internet.sub': 'Скорость, задержка и стабильность соединения.',
      'net.headline': 'Скорость интернета',
      'net.lead': 'Пинг, скорость загрузки и отдачи — в одном тесте.',
      'net.run': 'Запустить тест',
      'net.rerun': 'Повторить тест',
      'net.running': 'Идёт тест…',
      'net.download': 'Загрузка',
      'net.upload': 'Отдача',
      'net.ping': 'Пинг',
      'net.mbps': 'Мбит/с',
      'net.ms': 'мс',
      'net.downloadNote': 'Входящая скорость',
      'net.uploadNote': 'Исходящая скорость',
      'net.pingNote': 'Сетевая задержка — меньше значит лучше',
      'net.detailsTitle': 'Подробности замера',
      'net.detailsSub': 'Скорость, задержка и объём переданных данных',
      'net.connectionTitle': 'Соединение',
      'net.connectionSub': 'IP, провайдер и узел, через который идёт тест',
      'net.empty': 'Запустите тест, чтобы увидеть результат.',
      'net.emptyHint': 'Около 20 секунд · до 200 МБ трафика.',
      'net.liveHint': 'Цифры на спидометрах обновляются в реальном времени.',
      'net.loading': 'Загружаю последний результат…',
      'net.stage.ping': 'Проверяю задержку…',
      'net.stage.download': 'Измеряю загрузку…',
      'net.stage.upload': 'Измеряю отдачу…',
      'net.stage.info': 'Собираю данные о соединении…',
      'net.errorTitle': 'Не удалось выполнить тест',
      'net.jitter': 'Джиттер',
      'net.loss': 'Потери пакетов',
      'net.httpLatency': 'Медианная задержка',
      'net.downloadTime': 'Время загрузки',
      'net.uploadTime': 'Время отдачи',
      'net.duration': 'Длительность теста',
      'net.testedAt': 'Дата теста',
      'net.ip': 'IP-адрес',
      'net.provider': 'Провайдер',
      'net.city': 'Город',
      'net.region': 'Регион',
      'net.country': 'Страна',
      'net.server': 'Сервер теста',
      'net.colo': 'CDN-узел',
      'net.protocol': 'Протокол',
      'net.downloaded': 'Скачано',
      'net.uploaded': 'Отправлено',
      'net.quality': 'Качество',
      'net.qualityExcellent': 'Отличное',
      'net.qualityGood': 'Хорошее',
      'net.qualityFair': 'Среднее',
      'net.qualityBad': 'Слабое',
      'net.sourceYandex': 'Яндекс CDN',
      'net.downloadAria': 'Скорость загрузки',
      'net.uploadAria': 'Скорость отдачи',
      'net.pingAria': 'Задержка сети',
      'net.noData': '—',
      'nav.antivirus': 'Проверка на вирусы',
      'page.antivirus.title': 'Проверка на вирусы',
      'page.antivirus.sub': 'Локальная проверка файлов, архивов, папок и ссылок.',
      'av.headline': 'Проверка на вирусы',
      'av.lead': 'Файлы, архивы, папки и ссылки. Без API-ключей.',
      'av.statusTitle': 'Встроенная проверка',
      'av.statusLoading': 'Проверяю…',
      'av.statusError': 'Не удалось получить статус.',
      'av.statusSummaryLocal': 'Встроенные проверки готовы.',
      'av.statusSummaryDefender': 'Встроенные проверки готовы.',
      'av.layerHeuristics': 'Эвристика SweepTweak',
      'av.layerHash': 'CIRCL hashlookup',
      'av.layerPhish': 'OpenPhish',
      'av.layerUrlscan': 'urlscan.io',
      'av.layerDefender': 'Windows Defender',
      'av.layerDefenderAvailable': 'Windows Defender не используется',
      'av.layerDefenderOff': 'Windows Defender недоступен',
      'av.refresh': 'Обновить',
      'av.fileTitle': 'Файл или архив',
      'av.fileDesc': 'EXE, DLL, документы, архивы.',
      'av.folderTitle': 'Папка',
      'av.folderDesc': 'Рекурсивно, включая вложенные ZIP.',
      'av.urlTitle': 'Ссылка',
      'av.urlDesc': 'OpenPhish, urlscan.io и содержимое до 20 МБ.',
      'av.filePath': 'Полный путь к файлу',
      'av.folderPath': 'Полный путь к папке',
      'av.urlPlaceholder': 'https://example.com',
      'av.chooseFile': 'Выбрать файл',
      'av.chooseFolder': 'Выбрать папку',
      'av.checkFile': 'Проверить файл',
      'av.checkFolder': 'Проверить папку',
      'av.checkUrl': 'Проверить ссылку',
      'av.needFile': 'Выберите файл или введите путь.',
      'av.needFolder': 'Выберите папку или введите путь.',
      'av.needUrl': 'Введите ссылку http(s).',
      'av.checking': 'Проверка…',
      'av.busy': 'Идёт проверка…',
      'av.stage.av-hash': 'Считаю SHA-256…',
      'av.stage.av-heuristics': 'Проверяю файл эвристиками…',
      'av.stage.av-reputation': 'Проверяю хэш в открытой базе…',
      'av.stage.av-folder': 'Проверяю файлы в папке…',
      'av.stage.av-url': 'Проверяю ссылку и фиды…',
      'av.stage.av-download': 'Скачиваю содержимое ссылки для проверки…',
      'av.folderProgress': '({done} из {total})',
      'av.progressHint': 'Файл не загружается в облако.',
      'av.errorTitle': 'Не удалось выполнить проверку',
      'av.empty': 'Выберите файл, папку или ссылку для проверки.',
      'av.emptyHint': 'ZIP проверяется изнутри.',
      'av.verdict': 'Вердикт',
      'av.clean': 'Угроз не найдено',
      'av.suspicious': 'Есть подозрительные признаки',
      'av.malicious': 'Обнаружена угроза',
      'av.kindFile': 'Файл',
      'av.kindFolder': 'Папка',
      'av.kindUrl': 'Ссылка',
      'av.statThreats': 'Угрозы',
      'av.statSuspicious': 'Подозрительно',
      'av.statScanned': 'Проверено файлов',
      'av.statSkipped': 'Пропущено',
      'av.detections': 'Находки: {n}',
      'av.sha': 'SHA-256',
      'av.size': 'Размер',
      'av.duration': 'Длительность',
      'av.sec': 'с',
      'av.scannedAt': 'Проверено',
      'av.target': 'Объект проверки',
      'av.resultTitle': 'Результат',
      'av.resultSub': 'Вердикт и подробности проверки',
      'av.pickUnavailable': 'Выбор файла доступен только в приложении SweepTweak.',
      'titlebar.minimize': 'Свернуть',
      'titlebar.maximize': 'Развернуть',
      'titlebar.restore': 'Восстановить',
      'titlebar.close': 'Закрыть'
    },
    en: {
      'page.clean.title': 'Clean',
      'page.clean.sub': 'Temporary files and caches. Documents, history and passwords are untouched.',
      'page.tools.title': 'Tools',
      'page.tools.sub': 'System health, heavy folders and files, maintenance.',
      'page.optimize.title': 'Optimization',
      'page.optimize.sub': 'Safe Windows tweaks: performance, gaming and privacy.',
      'page.uninstall.title': 'Uninstall programs',
      'page.uninstall.sub': 'Installed Windows programs. Select programs and uninstall them in order.',
      'page.reports.title': 'Reports',
      'page.reports.sub': 'Cleanup history: when, how much and how many items.',
      'page.settings.title': 'Settings',
      'page.settings.sub': 'Theme, language and behavior of the utility.',
      'main.optimizeCta': 'Optimize PC',
      'quiz.chooseTitle': 'How should we optimize this PC?',
      'quiz.chooseBody': 'Answer a few simple questions — or open the full tweak list and configure everything manually.',
      'quiz.eyebrow': 'Tailored to how you use your PC',
      'quiz.recommended': 'Recommended',
      'quiz.expertKicker': 'For confident users',
      'quiz.noviceDesc': 'Simple questions about how you use this PC. I will use them to build a safe set of settings.',
      'quiz.expertDesc': 'The complete tweak catalogue: read descriptions and risks, then pick exactly what you need.',
      'quiz.noviceMeta': '{n} questions · about 2 minutes',
      'quiz.expertMeta': '{n} tweaks · full control',
      'quiz.noviceCta': 'Build my preset',
      'quiz.expertCta': 'Open all tweaks',
      'quiz.trust': 'Nothing is applied without your confirmation. Every change can be reverted.',
      'quiz.changesLabel': 'What will change',
      'quiz.backHint': 'Use Back to change a previous answer.',
      'quiz.novice': 'Novice',
      'quiz.expert': 'Expert',
      'quiz.title': 'Optimizer',
      'quiz.stepTitle': 'Question {n} of {total}',
      'quiz.yes': 'Yes',
      'quiz.no': 'No',
      'quiz.back': 'Back',
      'quiz.confirmTitle': 'Confirm optimization?',
      'quiz.confirmBody': 'These settings will be applied ({n}):',
      'quiz.confirmNone': 'No changes needed: suitable tweaks are already applied or unavailable.',
      'quiz.confirmBtn': 'Confirm optimization',
      'quiz.confirmHint': 'You can revert the changes in Optimization — a snapshot is saved automatically.',
      'main.safeNote': 'Safe · backups before changes',
      'main.pcQuickAria': 'PC protection status',
      'intel.pcTitle': 'This PC',
      'intel.planTitle': 'What will be cleaned',
      'intel.live': 'Live',
      'intel.cpu': 'Processor',
      'intel.cores': 'Cores / threads',
      'intel.ram': 'Memory',
      'intel.gpu': 'Graphics',
      'intel.gpuDriver': 'Graphics driver',
      'intel.board': 'Motherboard',
      'intel.bios': 'BIOS',
      'intel.os': 'Windows',
      'intel.display': 'Display',
      'intel.power': 'Power plan',
      'intel.disk': 'System drive',
      'intel.defender': 'Windows Security',
      'intel.planTotal': 'Can be freed',
      'intel.safe': 'Documents, history and passwords are not touched.',
      'intel.planEmpty': 'Run a scan — your cleanup plan will appear here.',
      'intel.planMore': 'And {n} more categories',
      'intel.on': 'On',
      'intel.off': 'Off',
      'intel.mhz': 'MHz',

      'nav.clean': 'Clean',
      'nav.tools': 'Tools',
      'nav.optimize': 'Optimization',
      'nav.uninstall': 'Uninstall programs',
      'nav.reports': 'Reports',
      'nav.settings': 'Settings',
      'nav.logs': 'Log',
      'nav.about': 'About',
      'optimize.kicker': 'Windows tweaks',
      'optimize.lead': 'Safe Windows changes with local backups. Apply one at a time and restore the original state whenever you want.',
      'optimize.catsTitle': 'Categories',
      'optimize.catsLead': 'Pick a section — its tweaks appear on the right.',
      'optimize.close': 'Close',
      'optimize.applied': '{n} of {total} active',
      'optimize.backupNote': 'Original values are saved before each change',
      'optimize.adminBanner': 'Some tweaks require administrator rights. Run SweepTweak.Desktop.exe as administrator to make them available.',
      'optimize.apply': 'Apply',
      'optimize.revert': 'Revert',
      'optimize.active': 'Active',
      'optimize.activeSystem': 'Already active in Windows',
      'optimize.inactive': 'Not applied',
      'optimize.adminRequired': 'Administrator rights required',
      'optimize.unavailable': 'Unavailable',
      'optimize.details': 'Details',
      'optimize.hide': 'Hide',
      'optimize.what': 'What it does',
      'optimize.why': 'Why it helps',
      'optimize.caution': 'Caution',
      'optimize.reboot': 'Restart required',
      'optimize.tagAdmin': 'Admin required',
      'optimize.tagReboot': 'Restart',
      'optimize.tier.rec': 'Recommended',
      'optimize.tier.sit': 'Situational',
      'optimize.tier.risk': 'Risk',
      'optimize.legendTitle': 'Markers',
      'optimize.tierWhyLabel': 'Why this marker:',
      'optimize.tierWhy.rec': 'Safe for most PCs: clear benefit and minimal side effects.',
      'optimize.tierWhy.sit': 'Read the details first: without understanding what the tweak does, you can make things worse.',
      'optimize.tierWhy.risk': 'This tweak can give a significant performance and latency boost, but almost always at a cost. Read the details carefully before enabling it.',
      'optimize.select': 'Select',
      'optimize.deselect': 'Remove from selection',
      'optimize.selected': 'Selected',
      'optimize.batchCount': 'Selected: {n}',
      'optimize.batchApply': 'Apply',
      'optimize.batchClear': 'Clear selection',
      'optimize.batchBusy': 'Applying…',
      'optimize.batchDone': 'Tweaks applied: {n}',
      'optimize.batchFailed': 'Could not apply: {n}',
      'optimize.rebootTitle': 'Restart your PC',
      'optimize.rebootBody': 'Tweaks applied. Restart your computer so the changes take effect.',
      'optimize.rebootNow': 'Restart now',
      'optimize.rebootLater': 'Later',
      'optimize.rebooting': 'Restarting…',
      'optimize.backups': 'Backups',
      'optimize.snapshotsTitle': 'Tweak backups',
      'optimize.snapshotsLead': 'Save the current set of enabled tweaks and return to it later.',
      'optimize.snapshotNamePh': 'Backup name (optional)',
      'optimize.snapshotCreate': 'Create backup',
      'optimize.snapshotsEmpty': 'No backups yet. Click “Create backup”.',
      'optimize.snapshotDefaultName': 'Backup {date}',
      'optimize.snapshotCreated': 'Backup created.',
      'optimize.snapshotDeleted': 'Backup deleted.',
      'optimize.snapshotRestore': 'Restore',
      'optimize.snapshotDelete': 'Delete',
      'optimize.snapshotRestoreConfirm': 'Restore the configuration from “{name}”?',
      'optimize.snapshotDeleteConfirm': 'Delete the backup “{name}”?',
      'optimize.snapshotRestored': 'Configuration restored. Tweaks changed: {n}.',
      'optimize.snapshotUnchanged': 'The configuration already matches this backup.',
      'optimize.snapshotFailed': 'Could not restore tweaks: {n}',
      'optimize.snapshotActive': 'Active tweaks: {n}',
      'optimize.snapshotNoActive': 'No active tweaks',
      'optimize.snapshotRebootBody': 'Configuration restored. Restart your computer so the changes take effect.',
      'optimize.failTitle': 'Could not apply',
      'optimize.failRestoreTitle': 'Could not restore',
      'optimize.failLead': 'These tweaks were not changed. Reason:',
      'optimize.failRestoreLead': 'These tweaks could not be restored. Reason:',
      'optimize.failClose': 'OK',
      'optimize.errAdmin': 'Administrator rights required. Run SweepTweak.Desktop.exe as administrator.',
      'optimize.errAccessDenied': 'Windows did not allow this change: access is protected. System policy or another program may manage it.',
      'optimize.errServiceUnavailable': 'The service is not available in this Windows version.',
      'optimize.errPowerPlan': 'Could not switch the power plan on this system.',
      'optimize.errBackup': 'Could not save a backup of the original value.',
      'optimize.errNoBackup': 'No saved backup is available to roll back.',
      'optimize.errUnknown': 'Unknown error.',
      'optimize.loading': 'Loading tweaks…',
      'optimize.empty': 'Could not load the tweak list.',
      'optimize.appliedToast': 'Tweak applied. Original values saved.',
      'optimize.revertedToast': 'Tweak reverted — original values restored.',
      'optimize.hasBackup': 'Backup saved',
      'optimize.error': 'Could not complete: {msg}',
      'optimize.confirm': 'Apply this tweak? Original values will be saved and can be restored here.',
      'optimize.confirmBatch': 'Some selected tweaks are marked as risky. Apply the selection? Original values will be saved.',
      'optimize.category.perf': 'Performance',
      'optimize.category.games': 'Gaming',
      'optimize.category.privacy': 'Privacy',
      'a11y.nav': 'Navigation',
      'a11y.theme': 'Theme',
      'a11y.clear': 'Clear search',
      'a11y.sort': 'Sort',
      'page.logs.title': 'Log',
      'page.logs.sub': 'Recent actions, cleanups and errors.',
      'page.about.title': 'About',
      'page.about.sub': 'Version, folders and hotkeys.',
      'row.zero': '0 B',
      'row.unknown': 'n/a',
      'row.unknownHint': 'Size not measured yet — run a scan',
      'modal.browser.list': 'Running:',
      'modal.browser.close': 'Close browsers and clean',
      'toast.browsersClosed': 'Browser processes closed: {n}',
      'about.diag': 'Diagnostics',
      'app.env': 'Local only',
      'boot.loading': 'Preparing interface',
      'boot.tagline': 'Windows cleanup · Uninstall programs · Reports',
      'boot.status1': 'Initializing',
      'boot.status2': 'Loading modules',
      'boot.status3': 'Connecting to server',
      'boot.status4': 'Loading data',
      'boot.status5': 'Almost ready',
      'boot.sub': 'Local Windows cleanup',
      'boot.step1': 'Connecting to server',
      'boot.step2': 'Loading data',
      'boot.step3': 'Preparing interface',
      'boot.ready': 'Ready',
      'boot.hint': 'Local server · 127.0.0.1',
      'uninstall.refresh': 'Refresh',
      'uninstall.search': 'Search programs',
      'uninstall.count': 'Programs: {n}',
      'uninstall.loading': 'Loading program list…',
      'uninstall.empty': 'No programs found',
      'uninstall.note': 'Win32/MSI programs from the Windows registry. System programs require administrator rights; some uninstallers open their own window.',
      'uninstall.selectAll': 'Select all',
      'uninstall.clear': 'Clear',
      'uninstall.remove': 'Uninstall selected',
      'uninstall.removeCount': 'Uninstall selected ({n})',
      'uninstall.queue': 'Queue:',
      'uninstall.queueEmpty': 'No programs selected',
      'uninstall.confirmTitle': 'Uninstall selected programs?',
      'uninstall.confirmBody': 'The standard uninstallers will be started for {n} programs. Some may open their own window. Continue?',
      'uninstall.confirmBtn': 'Uninstall',
      'uninstall.starting': 'Starting uninstall…',
      'uninstall.running': 'Uninstalling: {name}',
      'uninstall.runningShort': 'Uninstalling programs',
      'uninstall.done': 'Uninstall finished',
      'uninstall.resultTitle': 'Uninstall finished',
      'uninstall.resultSummary': 'Successfully removed: {ok} of {total}',
      'uninstall.status.ok': 'Removed',
      'uninstall.status.partial': 'Command completed, entry remains',
      'uninstall.status.error': 'Error',
      'uninstall.status.cancelled': 'Cancelled',
      'uninstall.status.timeout': 'Timeout',
      'logs.title': 'Log',
      'logs.sub': 'Recent actions, cleanups and errors',
      'logs.refresh': 'Refresh',
      'logs.openFolder': 'Logs folder',
      'logs.empty': 'The log is empty so far — run a scan.',
      'logs.lines': 'showing {shown} of {total}',
      'logs.total': 'lines: {n}',
      'logs.searchPh': 'Search log',
      'logs.all': 'All',
      'logs.info': 'Info',
      'logs.warn': 'Important',
      'logs.err': 'Errors',
      'logs.copy': 'Copy',
      'logs.copied': 'Log copied',
      'logs.copyFailed': 'Could not copy the log',
      'logs.noMatch': 'No matching log lines',
      'about.title': 'About',
      'about.sub': 'Version, folders and hotkeys',
      'about.version': 'Version',
      'about.admin': 'Administrator',
      'about.ps': 'PowerShell',
      'about.os': 'System',
      'about.host': 'Computer',
      'about.port': 'Port',
      'about.started': 'Server started',
      'about.uptime': 'Uptime',
      'about.dataDir': 'Data folder',
      'about.reportsDir': 'Reports folder',
      'about.logsDir': 'Logs folder',
      'about.yes': 'yes',
      'about.no': 'no',
      'about.hotkeys': 'Hotkeys',
      'hotkey.search': 'Focus search',
      'hotkey.esc': 'Close dialog / clear search',
      'hotkey.enter': 'Confirm in a dialog',
      'hotkey.tab': 'Move focus inside a dialog',

      'app.admin': 'Administrator',
      'app.adminHint': 'System folders available',
      'app.adminOff': 'Standard mode',
      'app.adminOffHint': 'User folders only',
      'gate.title': 'Administrator rights required',
      'gate.body': 'SweepTweak is running without administrator rights. The utility cannot be used right now.',
      'gate.step1': 'Close the app window.',
      'gate.step2': 'Right-click SweepTweak.Desktop.exe and choose “Run as administrator”.',
      'gate.step3': 'Run SweepTweak.Desktop.exe as administrator.',
      'gate.stop': 'Stop server',
      'gate.stopping': 'Stopping…',
      'gate.stopped': 'The app has stopped. Close this window and run SweepTweak.Desktop.exe as administrator.',
      'server.stop': 'Stop server',
      'server.stopTitle': 'Stop the local server and finish background processes',
      'server.stopping': 'Stopping server…',
      'settings.quit': 'Stop server',
      'quit.close': 'Close window',

      'hero.junk': 'Junk found',
      'hero.junkNote': 'Refresh to measure sizes.',
      'hero.junkNoteCached': 'Sizes from the last scan. Refresh to verify.',
      'hero.junkNoteStale': 'After cleaning these numbers are stale — refresh to see what is left.',
      'hero.junkNoteFresh': 'Scan finished just now.',
      'hero.junkNoteEmpty': 'No junk found — everything is clean.',
      'hero.free': 'free',
      'hero.freeSpace': 'Free on C:',
      'hero.breakdown': 'Junk breakdown',
      'hero.breakdownHint': 'Click a category to filter',
      'hero.selected': 'To clean',
      'hero.noneSelected': 'Nothing selected',
      'hero.selectedCount': '{n} of {total} items',
      'hero.lowSpace': 'Low free space',

      'btn.scan': 'Refresh',
      'btn.scanning': 'Scanning…',
      'btn.clean': 'Clean selected',
      'btn.cleaning': 'Cleaning…',
      'btn.dry': 'Dry run',
      'btn.default': 'Recommended',
      'btn.run': 'Run',
      'btn.clear': 'Clear',
      'btn.cancel': 'Cancel',
      'btn.close': 'Close',

      'search.placeholder': 'Search by name',
      'sort.group': 'By group',
      'sort.sizeDesc': 'Largest first',
      'sort.sizeAsc': 'Smallest first',
      'sort.name': 'By name',
      'toolbar.all': 'All',
      'toolbar.invert': 'Invert',

      'list.emptyTitle': 'Nothing found',
      'list.emptyDesc': 'Change the query or reset the filter.',
      'list.clearFilter': 'Reset filter',
      'list.title': 'Cleanup targets',
      'list.countLabel': 'Total',
      'row.open': 'Open folder',
      'risk.badge': 'risk',

      'tool.health': 'PC health',
      'tool.healthDesc': 'Space, memory, disks, protection',
      'tool.top': 'Top folders',
      'tool.topDesc': 'Heaviest folders',
      'tool.big': 'Large files',
      'tool.bigDesc': 'Over 1 GB outside system folders',
      'tool.maint': 'Maintenance',
      'tool.maintDesc': 'DNS, logs, network, sfc, drivers',
      'tool.idle': 'Run to get data.',
      'tool.running': 'Working…',
      'tool.empty': 'Nothing found.',
      'tool.noData': 'No data',

      'maint.dns': 'Flush DNS',
      'maint.logs': 'Clear event logs',
      'maint.net': 'Reset network',
      'maint.dism': 'Clean WinSxS',
      'maint.sfc': 'sfc + DISM',
      'maint.orphans': 'Uninstall leftovers',
      'maint.drivers': 'Old drivers',

      'health.os': 'System',
      'health.uptime': 'Uptime',
      'health.ram': 'Memory',
      'health.disks': 'Disks',
      'health.diskHealth': 'Disk health',
      'health.restore': 'Restore points',
      'health.defender': 'Defender',
      'health.reboot': 'Reboot pending',
      'health.problems': 'Notes',
      'health.none': 'No issues',
      'health.needReboot': 'Reboot required',

      'reports.title': 'Reports and history',
      'reports.sub': 'Freed over time',
      'reports.total': 'Total freed',
      'reports.runs': 'Runs: {n}',
      'reports.noHistory': 'No cleanups yet.',
      'reports.exportCsv': 'CSV of sizes',
      'reports.openFolder': 'Reports folder',
      'reports.openLast': 'Latest HTML',
      'reports.colDate': 'Date',
      'reports.colItems': 'Items',
      'reports.colSize': 'Freed',
      'reportStatus.ok': 'done',
      'reportStatus.partial': 'partial',
      'reportStatus.blocked': 'blocked',
      'reportStatus.busy': 'in use',
      'reportStatus.dry': 'dry run',
      'reportStatus.empty': 'empty',
      'reportStatus.error': 'error',
      'reportStatus.found': 'found',
      'reportStatus.reparse': 'link',
      'reportStatus.scan': 'scan',
      'reportStatus.action': 'action',
      'reportStatus.pending': 'pending',
      'reports.details': 'What was cleaned',
      'reports.item': 'Item',
      'reports.before': 'Before',
      'reports.freed': 'Freed',
      'reports.status': 'Status',
      'reports.noDetails': 'Details for this run were not found. The full report may have been removed.',
      'reports.openJson': 'Open full report',

      'settings.title': 'Settings',
      'settings.sub': 'Theme, language and behavior',
      'settings.appearance': 'Appearance',
      'settings.theme': 'Theme',
      'settings.themeHint': 'Auto follows the system',
      'settings.themeAuto': 'Auto',
      'settings.themeLight': 'Light',
      'settings.themeDark': 'Dark',
      'settings.style': 'Style',
      'settings.styleHint': 'Accent and background — saved in settings',
      'style.aurora': 'Regular',
      'style.graphite': 'Matte',
      'settings.lite': 'Lite mode',
      'settings.liteHint': 'Less animation and background — for slow PCs',
      'settings.updates': 'Updates',
      'settings.updateCurrent': 'Current version',
      'settings.checkUpdates': 'Check for updates',
      'update.checking': 'Checking for updates…',
      'update.latest': 'You are up to date',
      'update.available': 'New version {version} is available',
      'update.error': 'Could not check updates: {msg}',
      'update.open': 'Open release',
      'update.noReleases': 'No releases yet — the new version will appear in the Releases tab',
      'update.openReleases': 'Open Releases',
      'update.autoTitle': 'Update {version} is available',
      'update.autoBody': 'A new version is already on GitHub. Install it now? Utility files will be updated automatically; data and settings are kept.',
      'update.install': 'Install update',
      'update.later': 'Later',
      'update.installing': 'Downloading and installing the update…',
      'update.installed': 'Update installed. Restarting the server…',
      'update.installManual': 'Update installed. Close the app to finish installing it.',
      'update.installedClose': 'Update installed. It will be applied the next time you close the app.',
      'update.installFailed': 'Could not install the update: {msg}',
      'update.noAsset': 'The release has no ZIP archive to install',
      'update.notes': 'What’s new',
      'update.published': 'Published {date}',
      'settings.lang': 'Language',
      'settings.langHint': 'Applies immediately',
      'settings.behavior': 'Behavior',
      'settings.scan': 'Scan mode',
      'settings.scanHint': 'Speed or thoroughness',
      'settings.scanFast': 'Fast',
      'settings.scanThorough': 'Thorough',
      'settings.notify': 'Notifications',
      'settings.notifyHint': 'Result in the tray',
      'settings.report': 'Keep report',
      'settings.reportHint': 'HTML after cleaning',
      'settings.system': 'System',
      'settings.shortcuts': 'Shortcuts',
      'settings.shortcutsHint': 'Desktop and Start menu — SweepTweak',
      'settings.shortcutsBtn': 'Create',
      'settings.data': 'Data folder',
      'settings.dataBtn': 'Open',
      'settings.quitHint': 'Stops the server and background tasks',
      'settings.stopServer': 'Stop server',
      'settings.stopServerBtn': 'Stop',
      'toast.browsersUnknown': 'Could not check running browsers — continuing without the check.',

      'quit.title': 'SweepTweak stopped',
      'quit.body': 'Background processes are finished. You can close this window — launch SweepTweak again from its shortcut.',

    'status.ready': 'Ready.',
    'aria.progress': 'Progress',
      'status.stopping': 'Stopping server…',
      'status.cleaningNamed': 'Cleaning: {name}',
      'status.cleanDry': 'Dry run finished. Would free {size}',
      'status.action': 'Running: {name}',
      'status.health': 'Checking PC health…',
      'status.topfolders': 'Measuring folders…',
      'status.bigfiles': 'Looking for large files…',
      'status.orphans': 'Looking for uninstall leftovers…',
      'status.drivers': 'Looking for old drivers…',
      'toast.offline': 'No connection to the local server. Restart SweepTweak.',
      'toast.orphansNone': 'No leftovers found.',
      'toast.driversNone': 'No old drivers found.',
      'big.delete': 'Delete to Recycle Bin',
      'status.scanning': 'Scanning…',
      'status.cleaning': 'Cleaning…',
      'status.cleanDone': 'Done. Freed {size}.',
      'status.scanDone': 'Scan finished: {size}.',
      'result.title': 'Cleanup complete',
      'result.dryTitle': 'Dry run complete',
      'result.freed': 'Freed',
      'result.wouldFree': 'Would free',
      'result.dry': 'No files were deleted — this was a test run.',
      'result.items': 'Items cleaned: {n}',
      'result.itemsTitle': 'What was cleaned',
      'result.noItems': 'Details are in the report.',
      'result.openHtml': 'Open HTML report',
      'whatsNew.title': 'What’s new in v{version}',
      'whatsNew.sub': 'Here is what changed in the new version:',

      'toast.scanDone': 'Scan finished: {size}',
      'toast.busyWait': 'Please wait for the current operation — your action will start automatically.',
      'toast.cleanDone': 'Freed {size}',
      'toast.cleanDry': 'Dry run: would free {size}',
      'toast.cleanNothing': 'Nothing to clean',
      'toast.saved': 'Settings saved',
      'toast.error': 'Error: {msg}',
      'toast.shortcuts': 'Shortcuts created',
      'toast.shortcutFailed': 'Could not create shortcuts — check permissions',
    'toast.deleted': 'To recycle bin: {n} files, {size}',
    'toast.deleteNone': 'Nothing was deleted: the file may be missing or has changed.',
      'toast.actionDone': 'Done: {name}',
      'toast.exported': 'CSV saved',
      'toast.opened': 'Opened in Explorer',
      'toast.openFailed': 'Could not open',
      'toast.logsDirUnknown': 'Could not determine the logs folder',
      'toast.exportFailed': 'Could not export',
      'unit.day': 'd',
      'unit.hour': 'h',
      'unit.min': 'min',
      'browser.yandex': 'Yandex Browser',
      'browser.other': 'Browser',

      'modal.clean.title': 'Clean the selection?',
      'modal.clean.body': '{n} items will be removed, {size}.',
      'modal.clean.confirm': 'Clean',
      'modal.dry.title': 'Dry run',
      'modal.dry.body': 'Nothing is deleted. You will see what would be freed.',
      'modal.dry.confirm': 'Run dry run',
      'modal.risky.title': 'Risky items selected',
      'modal.close': 'Close',
      'modal.risky.body': 'Some selected items may reset settings or require a reboot.',
      'modal.risky.listTitle': 'Risky:',
      'modal.risky.word': 'Type {word} to confirm',
      'modal.risky.confirm': 'Confirm cleanup',
      'modal.browser.title': 'Browsers are running',
      'modal.browser.body': 'While browsers are open their cache is locked and some files will not be removed. Close them and retry, or clean the rest.',
      'modal.browser.skip': 'Skip browsers',
      'modal.browser.continue': 'Clean anyway',
      'modal.orphans.title': 'Uninstall leftovers',
      'modal.orphans.body': 'Found {n} records of removed programs. They can be deleted.',
      'modal.orphans.confirm': 'Delete records',
      'modal.drivers.title': 'Old drivers',
      'modal.drivers.body': 'Found {n} unused drivers. They can be deleted.',
      'modal.drivers.confirm': 'Delete drivers',
      'modal.action.title': 'Run this action?',
      'modal.action.body': '“{name}” is a system action and may take a while.',
      'modal.action.confirm': 'Run',
      'modal.delete.title': 'Delete files?',
      'modal.delete.body': 'Files will go to the recycle bin. {size} will be freed.',
      'modal.delete.confirm': 'To recycle bin',
      'modal.quit.title': 'Stop the server?',
      'modal.quit.body': 'The server and all its background processes will be stopped. This page will stop updating; data, settings and reports are kept.',
      'modal.quit.busy': 'An operation is running right now — it will be interrupted.',
      'modal.quit.confirm': 'Stop',
      'modal.word': 'DELETE',
      'modal.deleteWord': 'DELETE',
      'nav.internet': 'Speed test',
      'page.internet.title': 'Speed test',
      'page.internet.sub': 'Speed, latency and connection stability.',
      'net.headline': 'Internet speed',
      'net.lead': 'Ping, download and upload speed — one test.',
      'net.run': 'Start test',
      'net.rerun': 'Test again',
      'net.running': 'Testing…',
      'net.download': 'Download',
      'net.upload': 'Upload',
      'net.ping': 'Ping',
      'net.mbps': 'Mbps',
      'net.ms': 'ms',
      'net.downloadNote': 'Incoming speed',
      'net.uploadNote': 'Outgoing speed',
      'net.pingNote': 'Network latency — lower is better',
      'net.detailsTitle': 'Test details',
      'net.detailsSub': 'Speed, latency and transferred data',
      'net.connectionTitle': 'Connection',
      'net.connectionSub': 'IP, provider and the endpoint used for the test',
      'net.empty': 'Run a test to see the result.',
      'net.emptyHint': 'About 20 seconds · up to 200 MB of traffic.',
      'net.liveHint': 'The gauges update live while the test runs.',
      'net.loading': 'Loading the latest result…',
      'net.stage.ping': 'Checking latency…',
      'net.stage.download': 'Measuring download…',
      'net.stage.upload': 'Measuring upload…',
      'net.stage.info': 'Reading connection details…',
      'net.errorTitle': 'Could not complete the test',
      'net.jitter': 'Jitter',
      'net.loss': 'Packet loss',
      'net.httpLatency': 'Median latency',
      'net.downloadTime': 'Download time',
      'net.uploadTime': 'Upload time',
      'net.duration': 'Test duration',
      'net.testedAt': 'Test date',
      'net.ip': 'IP address',
      'net.provider': 'Provider',
      'net.city': 'City',
      'net.region': 'Region',
      'net.country': 'Country',
      'net.server': 'Test server',
      'net.colo': 'CDN node',
      'net.protocol': 'Protocol',
      'net.downloaded': 'Downloaded',
      'net.uploaded': 'Uploaded',
      'net.quality': 'Quality',
      'net.qualityExcellent': 'Excellent',
      'net.qualityGood': 'Good',
      'net.qualityFair': 'Fair',
      'net.qualityBad': 'Weak',
      'net.sourceYandex': 'Yandex CDN',
      'net.downloadAria': 'Download speed',
      'net.uploadAria': 'Upload speed',
      'net.pingAria': 'Network latency',
      'net.noData': '—',
      'nav.antivirus': 'Virus scan',
      'page.antivirus.title': 'Virus scan',
      'page.antivirus.sub': 'Local scanning for files, archives, folders and links.',
      'av.headline': 'Virus scan',
      'av.lead': 'Files, archives, folders and links. No API keys.',
      'av.statusTitle': 'Built-in scan',
      'av.statusLoading': 'Checking…',
      'av.statusError': 'Could not read status.',
      'av.statusSummaryLocal': 'Built-in checks are ready.',
      'av.statusSummaryDefender': 'Built-in checks are ready.',
      'av.layerHeuristics': 'SweepTweak heuristics',
      'av.layerHash': 'CIRCL hashlookup',
      'av.layerPhish': 'OpenPhish',
      'av.layerUrlscan': 'urlscan.io',
      'av.layerDefender': 'Windows Defender',
      'av.layerDefenderAvailable': 'Windows Defender unused',
      'av.layerDefenderOff': 'Windows Defender unavailable',
      'av.refresh': 'Refresh',
      'av.fileTitle': 'File or archive',
      'av.fileDesc': 'EXE, DLL, documents, archives.',
      'av.folderTitle': 'Folder',
      'av.folderDesc': 'Recursive, including nested ZIPs.',
      'av.urlTitle': 'Link',
      'av.urlDesc': 'OpenPhish, urlscan.io and content up to 20 MB.',
      'av.filePath': 'Full path to the file',
      'av.folderPath': 'Full path to the folder',
      'av.urlPlaceholder': 'https://example.com',
      'av.chooseFile': 'Choose file',
      'av.chooseFolder': 'Choose folder',
      'av.checkFile': 'Check file',
      'av.checkFolder': 'Check folder',
      'av.checkUrl': 'Check link',
      'av.needFile': 'Choose a file or enter its path.',
      'av.needFolder': 'Choose a folder or enter its path.',
      'av.needUrl': 'Enter an http(s) link.',
      'av.checking': 'Checking…',
      'av.busy': 'Scanning…',
      'av.stage.av-hash': 'Calculating SHA-256…',
      'av.stage.av-heuristics': 'Running file heuristics…',
      'av.stage.av-reputation': 'Checking hash reputation…',
      'av.stage.av-folder': 'Scanning files in the folder…',
      'av.stage.av-url': 'Checking the link and feeds…',
      'av.stage.av-download': 'Downloading the link content for inspection…',
      'av.folderProgress': '({done} of {total})',
      'av.progressHint': 'The file is not uploaded.',
      'av.errorTitle': 'Could not complete the scan',
      'av.empty': 'Choose a file, folder or link to scan.',
      'av.emptyHint': 'ZIP contents are inspected.',
      'av.verdict': 'Verdict',
      'av.clean': 'No threats found',
      'av.suspicious': 'Suspicious signs found',
      'av.malicious': 'Threat detected',
      'av.kindFile': 'File',
      'av.kindFolder': 'Folder',
      'av.kindUrl': 'Link',
      'av.statThreats': 'Threats',
      'av.statSuspicious': 'Suspicious',
      'av.statScanned': 'Files scanned',
      'av.statSkipped': 'Skipped',
      'av.detections': 'Findings: {n}',
      'av.sha': 'SHA-256',
      'av.size': 'Size',
      'av.duration': 'Duration',
      'av.sec': 's',
      'av.scannedAt': 'Scanned',
      'av.target': 'Scanned object',
      'av.resultTitle': 'Result',
      'av.resultSub': 'Verdict and scan details',
      'av.pickUnavailable': 'File picking is available only in the SweepTweak application.',
      'titlebar.minimize': 'Minimize',
      'titlebar.maximize': 'Maximize',
      'titlebar.restore': 'Restore',
      'titlebar.close': 'Close'
    }
  };

  var OPT_TWEAKS = [
    {
      id: 'ultimate-power', cat: 'power', admin: true, reboot: true, risk: false,
      ru: {
        title: 'План питания «Максимальная производительность»',
        summary: 'Отключает энергосберегающие паузы процессора и дисков.',
        what: 'Создаёт и включает скрытый план питания Windows «Максимальная производительность»: минимальные задержки и отключение энергосберегающих пауз для процессора, дисков и PCI Express.',
        why: 'Может уменьшить микрозадержки и просадки в играх и тяжёлых задачах на стационарном ПК. На ноутбуке расход батареи и нагрев заметно вырастут.',
        caution: 'Лучше для ПК с питанием от сети. Ноутбукам может не подойти.'
      },
      en: {
        title: 'Maximum Performance power plan',
        summary: 'Removes processor and disk power-saving pauses.',
        what: 'Creates and activates the hidden Windows Maximum Performance power plan: minimum latency and no energy-saving pauses for the processor, disks and PCI Express.',
        why: 'Can reduce micro-stutters and drops in games and heavy tasks on a desktop PC. On a laptop, battery drain and heat will increase noticeably.',
        caution: 'Best for desktop PCs on AC power. May not suit laptops.'
      }
    },
    {
      id: 'sysmain-off', cat: 'perf', admin: true, reboot: true, risk: false,
      ru: {
        title: 'Служба SysMain (Superfetch)',
        summary: 'Отключает фоновое кэширование часто используемых программ.',
        what: 'Переводит службу SysMain в отключённое состояние и останавливает её. Windows перестаёт заранее подгружать часто используемые приложения в свободную память.',
        why: 'На SSD может освободить часть оперативной памяти и снизить фоновую активность диска. На HDD служба обычно полезна — отключать её не стоит.',
        caution: 'На HDD и слабых ПК с малым объёмом RAM может стать медленнее. Нужна перезагрузка.'
      },
      en: {
        title: 'SysMain (Superfetch) service',
        summary: 'Disables background caching of frequently used apps.',
        what: 'Disables and stops the SysMain service. Windows stops preloading frequently used apps into free memory.',
        why: 'On an SSD it can free some RAM and reduce background disk activity. On an HDD the service is usually useful and should stay enabled.',
        caution: 'Can make an HDD or a low-RAM PC slower. A restart is required.'
      }
    },
    {
      id: 'power-throttling', cat: 'power', admin: true, reboot: true, risk: false,
      ru: {
        title: 'Отключить Power Throttling',
        summary: 'Не позволяет Windows ограничивать питание фоновых задач.',
        what: 'Устанавливает PowerThrottlingOff = 1: система перестаёт переводить фоновые процессы в энергосберегающий режим.',
        why: 'Может помочь стабильности игр, стримов и фоновых задач; Windows будет реже снижать их частоту. На ноутбуках расход энергии может вырасти.',
        caution: 'Ноутбукам и устройствам от батареи — с осторожностью.'
      },
      en: {
        title: 'Disable Power Throttling',
        summary: 'Stops Windows from throttling background tasks.',
        what: 'Sets PowerThrottlingOff = 1: Windows no longer moves background processes into a power-saving mode.',
        why: 'May help games, streams and background tasks stay consistent; Windows is less likely to lower their clock speeds. Laptop power use may increase.',
        caution: 'Use with care on laptops and battery-powered devices.'
      }
    },
    {
      id: 'startup-delay', cat: 'perf', admin: false, reboot: true, risk: false,
      ru: {
        title: 'Задержка запуска программ',
        summary: 'Убирает искусственную задержку при входе в Windows.',
        what: 'Устанавливает StartupDelayInMSec = 0 в Explorer: приложения из автозагрузки стартуют сразу, без стандартной задержки Windows.',
        why: 'Рабочий стол и нужные программы могут быть готовы быстрее после входа в систему. На слабом диске вход может ощущаться более загруженным.',
        caution: 'Изменение вступит в силу после перезапуска Проводника или выхода из системы.'
      },
      en: {
        title: 'Startup app delay',
        summary: 'Removes the artificial delay when logging in to Windows.',
        what: 'Sets StartupDelayInMSec = 0 in Explorer: startup apps launch immediately, without the standard Windows delay.',
        why: 'The desktop and required apps may become ready sooner after sign-in. On a slow disk, sign-in may feel busier.',
        caution: 'Takes effect after restarting Explorer or signing out.'
      }
    },
    {
      id: 'hags', cat: 'games', admin: true, reboot: true, risk: false,
      ru: {
        title: 'Аппаратное планирование GPU (HAGS)',
        summary: 'Отдаёт планирование задач видеокарте вместо планировщика Windows.',
        what: 'Включает Hardware-accelerated GPU scheduling (HwSchMode = 2): очередь GPU-задач формирует сама видеокарта.',
        why: 'На подходящих GPU и драйверах может снизить задержку вывода и уменьшить нагрузку на CPU в играх.',
        caution: 'Нужны Windows 10 2004+, совместимая видеокарта и драйвер. Эффект зависит от системы; после изменения нужна перезагрузка.'
      },
      en: {
        title: 'Hardware-accelerated GPU scheduling (HAGS)',
        summary: 'Lets the graphics card schedule GPU work instead of Windows.',
        what: 'Enables Hardware-accelerated GPU scheduling (HwSchMode = 2): the GPU builds its own task queue.',
        why: 'On supported GPUs and drivers it may reduce output latency and CPU load in games.',
        caution: 'Requires Windows 10 2004+ and a compatible GPU and driver. Results depend on the system; a restart is required.'
      }
    },
    {
      id: 'game-dvr', cat: 'games', admin: false, reboot: false, risk: false,
      ru: {
        title: 'Game DVR / фоновая запись',
        summary: 'Отключает запись игрового клипа в фоне.',
        what: 'Отключает Game DVR и фоновый захват экрана (GameDVR_Enabled = 0, AppCaptureEnabled = 0).',
        why: 'Убирает фоновую запись и связанную с ней нагрузку. Может помочь в играх и на слабых ПК; функции записи клипов перестанут работать.',
        caution: 'Без перезапуска игры изменения могут не примениться. Запись через Game DVR будет недоступна.'
      },
      en: {
        title: 'Game DVR / background recording',
        summary: 'Turns off recording game clips in the background.',
        what: 'Disables Game DVR and background capture (GameDVR_Enabled = 0, AppCaptureEnabled = 0).',
        why: 'Removes background recording and its load. May help games and low-end PCs; clip recording will stop working.',
        caution: 'Restart the game after changing this. Game DVR recording will no longer be available.'
      }
    },
    {
      id: 'win32-priority', cat: 'games', admin: true, reboot: true, risk: false,
      ru: {
        title: 'Приоритет приложений Win32',
        summary: 'Меняет квант времени активных программ при конкуренции с фоном.',
        what: 'Устанавливает Win32PrioritySeparation = 38: активное окно получает более выгодное распределение квантов процессорного времени по сравнению с фоновыми задачами.',
        why: 'В некоторых играх и нагруженных задачах может улучшить отзывчивость активного приложения.',
        caution: 'Эффект зависит от CPU и нагрузки. Для возврата к исходному значению используйте откат; нужна перезагрузка.'
      },
      en: {
        title: 'Win32 application priority',
        summary: 'Changes the time quantum for active apps competing with the background.',
        what: 'Sets Win32PrioritySeparation = 38: the active window gets a more favourable share of processor time compared with background tasks.',
        why: 'May improve the responsiveness of the active app in some games and heavy workloads.',
        caution: 'Results depend on the CPU and load. Use rollback to restore the original value; a restart is required.'
      }
    },
    {
      id: 'mouse-accel', cat: 'games', admin: false, reboot: true, risk: false,
      ru: {
        title: 'Отключить ускорение мыши',
        summary: 'Убирает зависимость скорости курсора от резкости движения.',
        what: 'Обнуляет MouseSpeed, MouseThreshold1 и MouseThreshold2 — Windows перестаёт добавлять ускорение к движениям мыши.',
        why: 'Прицеливание и работа с графикой становятся предсказуемее: одинаковое движение даёт одинаковый путь курсора. Особенно полезно в шутерах.',
        caution: 'Чтобы настройка применилась ко всем приложениям, выйдите из системы или перезагрузитесь. Привычная скорость курсора изменится.'
      },
      en: {
        title: 'Disable mouse acceleration',
        summary: 'Stops pointer speed from depending on how fast you move the mouse.',
        what: 'Zeroes MouseSpeed, MouseThreshold1 and MouseThreshold2 — Windows no longer adds acceleration to mouse movement.',
        why: 'Aiming and graphics work become more predictable: the same movement always produces the same pointer path. Especially useful in shooters.',
        caution: 'Sign out or restart for the setting to reach all apps. Your usual pointer speed will change.'
      }
    },
    {
      id: 'telemetry', cat: 'privacy', admin: true, reboot: false, risk: false,
      ru: {
        title: 'Телеметрия Windows',
        summary: 'Останавливает службу DiagTrack и запрещает отправку телеметрии.',
        what: 'Отключает службу DiagTrack и задаёт политику AllowTelemetry = 0. Windows перестаёт отправлять диагностические данные в настроенном объёме.',
        why: 'Меньше фоновая активность и сетевой трафик; выше приватность. Некоторые корпоративные функции диагностики могут перестать работать.',
        caution: 'Windows Update может вернуть службу после крупного обновления. Нужны права администратора.'
      },
      en: {
        title: 'Windows telemetry',
        summary: 'Stops the DiagTrack service and disables telemetry sending.',
        what: 'Disables the DiagTrack service and sets AllowTelemetry = 0. Windows stops sending diagnostic data at the configured level.',
        why: 'Less background activity and network traffic; better privacy. Some corporate diagnostic features may stop working.',
        caution: 'Windows Update may re-enable the service after a major update. Administrator rights are required.'
      }
    },
    {
      id: 'advertising-id', cat: 'privacy', admin: false, reboot: false, risk: false,
      ru: {
        title: 'Рекламный идентификатор',
        summary: 'Запрещает приложениям использовать рекламный ID для персонализации.',
        what: 'Выключает рекламный идентификатор Windows (AdvertisingInfo\\Enabled = 0). Приложения больше не получают ваш рекламный ID.',
        why: 'Меньше данных для рекламных профилей; полезно для приватности и не влияет на производительность.',
        caution: 'Некоторые приложения могут показывать менее релевантную рекламу.'
      },
      en: {
        title: 'Advertising ID',
        summary: 'Stops apps from using the advertising ID for personalisation.',
        what: 'Turns off the Windows advertising ID (AdvertisingInfo\\Enabled = 0). Apps no longer receive your advertising ID.',
        why: 'Less data for advertising profiles; good for privacy and no effect on performance.',
        caution: 'Some apps may show less relevant ads.'
      }
    }
  ];
  OPT_TWEAKS = OPT_TWEAKS.concat(OPT_EXTRA || []);

  var LANG = (function () {
    try {
      var saved = localStorage.getItem('st.lang') || localStorage.getItem('lc.lang') || localStorage.getItem('pcc.lang');
      if (saved === 'ru' || saved === 'en') return saved;
    } catch (e) { }
    var html = (document.documentElement.lang || 'ru').toLowerCase();
    return html.indexOf('en') === 0 ? 'en' : 'ru';
  })();

  function t(key, vars) {
    var dict = I18N[LANG] || I18N.ru;
    var s = dict[key];
    if (s == null) s = (I18N.ru[key] != null ? I18N.ru[key] : key);
    if (vars) {
      Object.keys(vars).forEach(function (k) {
        s = s.split('{' + k + '}').join(String(vars[k]));
      });
    }
    return s;
  }

  /* ---------------- formatting ---------------- */
  var UNITS = { ru: ['Б', 'КБ', 'МБ', 'ГБ', 'ТБ'], en: ['B', 'KB', 'MB', 'GB', 'TB'] };
  var LOCALE = { ru: 'ru-RU', en: 'en-US' };

  function fmtParts(bytes) {
    var b = Number(bytes) || 0;
    var units = UNITS[LANG] || UNITS.ru;
    if (b <= 0) return { n: '0', u: units[0] };
    var i = 0;
    var v = b;
    while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
    var dec = i === 0 ? 0 : (v >= 100 ? 0 : 1);
    var n;
    try {
      n = v.toLocaleString(LOCALE[LANG] || 'ru-RU', { minimumFractionDigits: dec, maximumFractionDigits: dec });
    } catch (e) {
      n = v.toFixed(dec);
    }
    return { n: n, u: units[i] };
  }

  function fmtBytes(bytes) {
    var p = fmtParts(bytes);
    return p.n + ' ' + p.u;
  }

  function fmtDate(iso) {
    if (!iso) return '—';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    try {
      return d.toLocaleString(LOCALE[LANG] || 'ru-RU', {
        day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
      });
    } catch (e) {
      return d.toLocaleString();
    }
  }

  /* ---------------- group meta ---------------- */
  var GROUP_COLORS = {
    user: '#2b62e0',
    apps: '#6b4fd8',
    games: '#c2543f',
    dev: '#2f8f7d',
    system: '#b07a2b',
    browser: '#2f7fa8',
    personal: '#a34a7a',
    update: '#4a6b8a',
    service: '#7a7f8c',
    action: '#3f7f4f',
    hard: '#a83f3f'
  };
  var GROUP_ORDER = ['user', 'apps', 'games', 'dev', 'system', 'browser', 'personal', 'update', 'service', 'action', 'hard'];
  var OTHER_COLOR = '#8a919e';

  function groupColor(id) { return GROUP_COLORS[id] || OTHER_COLOR; }
  function groupRank(id) {
    var i = GROUP_ORDER.indexOf(id);
    return i < 0 ? 99 : i;
  }

  /* ---------------- state ---------------- */
  var S = {
    booted: false,
    state: null,
    targets: [],
    byId: {},
    sizes: {},
    selected: new Set(),
    q: '',
    group: null,
    sort: 'group',
    view: 'clean',
    busy: false,
    scanAt: 0,
    scanNote: 'none',
    health: null,
    top: null,
    big: null,
    logs: null,
    logLevel: 'all',
    logQ: '',
    about: null,
    pc: null,
    pcLoading: false,
    speed: null,
    speedLoaded: false,
    speedLoading: false,
    speedError: '',
    speedStage: '',
    speedLive: null,
    speedScale: null,
    avStatus: null,
    avStatusLoaded: false,
    avStatusLoading: false,
    avStatusError: '',
    avBusy: false,
    avKind: '',
    avStage: '',
    avLive: null,
    avResult: null,
    avError: '',
    programs: [],
    programsById: {},
    programsLoaded: false,
    programsLoading: false,
    programsError: '',
    programQ: '',
    programSelected: new Set(),
    modalOpen: false,
    pendingTool: null,
    stopping: false,
    updateResult: null,
    lastFreed: 0,
    optimize: null,
    optOpen: {},
    optBusy: {},
    optCat: 'perf',
    optDetail: null,
    optAnimate: true,
    optSelected: {},
    optBatchBusy: false,
    snapshots: [],
    optSnapBusy: false
  };

  /* ---------------- API ---------------- */
  function api(path, opts) {
    opts = opts || {};
    var headers = Object.assign({ 'X-Token': TOKEN }, opts.headers || {});
    if (opts.body) headers['Content-Type'] = 'application/json';
    var timeoutId = 0;
    var controller = null;
    if (opts.timeoutMs && window.AbortController) {
      controller = new AbortController();
      timeoutId = setTimeout(function () { try { controller.abort(); } catch (e) { } }, Number(opts.timeoutMs) || 15000);
    }
    var request = fetch(path, {
      method: opts.method || 'GET',
      headers: headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      cache: 'no-store',
      signal: controller ? controller.signal : undefined
    }).then(function (res) {
      if (res.status === 401) throw new Error('unauthorized');
      return res.json().then(function (data) {
        if (!res.ok) throw new Error((data && data.error) || ('HTTP ' + res.status));
        return data;
      });
    }, function (err) {
      if (err && err.name === 'AbortError') throw new Error('timeout');
      throw err;
    });
    if (!timeoutId) return request;
    return request.then(function (value) { clearTimeout(timeoutId); return value; }, function (err) { clearTimeout(timeoutId); throw err; });
  }

  function runJob(op, payload, onTick, timeoutMs) {
    var started = Date.now();
    // sfc + DISM can legitimately run for tens of minutes; 15 minutes made the
    // UI report a timeout while the server-side job was still working.
    var limit = Number(timeoutMs) || 5400000;
    return api('/api/job', { method: 'POST', body: Object.assign({ op: op }, payload || {}), timeoutMs: 20000 })
      .then(function (res) {
        var id = res.id;
        if (!id) throw new Error('job id missing');
        function poll() {
          return api('/api/job/' + encodeURIComponent(id), { timeoutMs: 15000 }).then(function (st) {
            if (onTick) { try { onTick(st); } catch (e) { } }
            if (st.error) throw new Error(st.error);
            if (st.finished) return st;
            if (Date.now() - started > limit) throw new Error('timeout');
            return sleep(350).then(poll);
          });
        }
        return poll();
      });
  }

  /* ---------------- theme ---------------- */
  function systemDark() {
    try { return window.matchMedia('(prefers-color-scheme: dark)').matches; } catch (e) { return false; }
  }

  function metaPref(name) {
    try {
      var el = document.querySelector('meta[name="' + name + '"]');
      return el ? String(el.getAttribute('content') || '') : '';
    } catch (e) { return ''; }
  }

  function themePref() {
    if (FORCED_THEME) return FORCED_THEME;
    if (S.state && (S.state.theme === 'auto' || S.state.theme === 'light' || S.state.theme === 'dark')) return S.state.theme;
    var m = metaPref('st-theme');
    if (m === 'auto' || m === 'light' || m === 'dark') return m;
    try {
      var v = localStorage.getItem('st.theme') || localStorage.getItem('lc.theme') || localStorage.getItem('pcc.theme') || 'auto';
      return (v === 'auto' || v === 'light' || v === 'dark') ? v : 'auto';
    } catch (e) { return 'auto'; }
  }

  var STYLE_OPTIONS = ['aurora', 'graphite'];

  function stylePref() {
    if (S.state && STYLE_OPTIONS.indexOf(S.state.style) >= 0) return S.state.style;
    var m = metaPref('st-style');
    if (STYLE_OPTIONS.indexOf(m) >= 0) return m;
    try {
      var v = localStorage.getItem('st.style') || localStorage.getItem('lc.style') || 'aurora';
      return STYLE_OPTIONS.indexOf(v) >= 0 ? v : 'aurora';
    } catch (e) { return 'aurora'; }
  }

  function applyStyle(pref, persist) {
    var p = STYLE_OPTIONS.indexOf(pref) >= 0 ? pref : 'aurora';
    document.documentElement.dataset.style = p;
    if (S.state) S.state.style = p;
    $$('[data-style-opt]').forEach(function (b) {
      var on = b.dataset.styleOpt === p;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    if (persist) { try { localStorage.setItem('st.style', p); } catch (e) { } }
  }

  function litePref() {
    if (S.state && typeof S.state.lite === 'boolean') return S.state.lite;
    var m = metaPref('st-lite');
    if (m === '1' || m.toLowerCase() === 'true') return true;
    if (m === '0' || m.toLowerCase() === 'false') return false;
    try { return localStorage.getItem('st.lite') === '1' || localStorage.getItem('lc.lite') === '1'; } catch (e) { return false; }
  }

  function applyLite(on, persist) {
    var v = !!on;
    var root = document.documentElement;
    if (v) root.dataset.lite = '1'; else root.removeAttribute('data-lite');
    if (S.state) S.state.lite = v;
    var sw = $('#set-lite');
    if (sw) sw.checked = v;
    if (persist) { try { localStorage.setItem('st.lite', v ? '1' : '0'); } catch (e) { } }
  }

  function updateSkipPref() {
    if (S.state && S.state.updateSkip) return String(S.state.updateSkip);
    try { return localStorage.getItem('st.updateSkip') || localStorage.getItem('lc.updateSkip') || ''; } catch (e) { return ''; }
  }

  function syncFxPaused() {
    try { document.documentElement.classList.toggle('fx-paused', !!(S.modalOpen || document.hidden)); } catch (e) { }
  }

  var themeTimer = 0;
  var themeTransTimer = 0;

  function applyTheme(pref, persist) {
    var p = pref || 'auto';
    var dark = p === 'dark' || (p === 'auto' && systemDark());
    var root = document.documentElement;

    clearTimeout(themeTimer);
    clearTimeout(themeTransTimer);
    // Анимация плавного перехода темы
    if (root.dataset.theme && root.dataset.theme !== (dark ? 'dark' : 'light')) {
      root.classList.add('theme-transition');
      themeTimer = setTimeout(function () {
        root.dataset.theme = dark ? 'dark' : 'light';
        document.documentElement.dataset.themePref = p;
        themeTransTimer = setTimeout(function () {
          root.classList.remove('theme-transition');
        }, 450); // чуть дольше перехода (400мс), чтобы не оборвать его на последних 50мс
      }, 50);
    } else {
      root.classList.remove('theme-transition');
      root.dataset.theme = dark ? 'dark' : 'light';
      document.documentElement.dataset.themePref = p;
    }
    
    $$('[data-theme-set]').forEach(function (b) {
      var on = b.dataset.themeSet === p;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    $$('[data-theme-opt]').forEach(function (b) {
      var on = b.dataset.themeOpt === p;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    if (S.state) S.state.theme = p;
    if (persist) {
    try { localStorage.setItem('st.theme', p); localStorage.removeItem('lc.theme'); localStorage.removeItem('pcc.theme'); } catch (e) { }
      api('/api/settings', { method: 'POST', body: { theme: p } }).catch(function () { });
    }
  }

  /* ---------------- toasts ---------------- */
  var ICONS = {
    ok: 'i-check',
    err: 'i-alert',
    info: 'i-shield',
    warn: 'i-warning'
  };

  function toast(msg, kind) {
    var host = $('#toasts');
    if (!host) return;
    var kindNorm = (kind || 'info').toLowerCase();
    var el = document.createElement('div');
    el.className = 'toast is-' + kindNorm;
    
    var icon = kindNorm === 'ok' ? 'i-check' : 
               kindNorm === 'warn' ? 'i-warning' : 
               kindNorm === 'err' ? 'i-alert' : 'i-info';
    
    el.innerHTML = '<svg class="icon"><use href="#' + icon + '"/></svg><span class="toast-message">' + esc(msg) + '</span><button class="toast-close" aria-label="' + esc(t('modal.close')) + '">&times;</button>';
    
    host.appendChild(el);
    
    // Close button handler
    el.querySelector('.toast-close').addEventListener('click', function() {
      disarm();
      el.classList.add('is-out');
      setTimeout(function() { if (el.parentNode) el.parentNode.removeChild(el); }, 220);
    });
    
    var duration = kindNorm === 'err' ? 5200 : 3200;
    var timer = 0;
    function hideToast() {
      if (!el.parentNode) return;
      el.classList.add('is-out');
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 220);
    }
    function arm() { clearTimeout(timer); timer = setTimeout(hideToast, duration); }
    function disarm() { clearTimeout(timer); }
    arm();
    // Не терять тост, пока на нём курсор или фокус (важно для клавиатуры)
    el.addEventListener('mouseenter', disarm);
    el.addEventListener('mouseleave', arm);
    el.addEventListener('focusin', disarm);
    el.addEventListener('focusout', arm);
  }

  /* ---------------- status ---------------- */
  function setStatus(text, busy, mode) {
    var st = $('#status-text');
    var displayText = text || t('status.ready');
    var idle = !busy && displayText === t('status.ready');
    if (st) st.textContent = idle ? '' : displayText;
    var bar = $('#statusbar');
    if (bar) bar.classList.toggle('is-idle', idle);
    var dot = $('#status-dot');
    if (dot) {
      dot.classList.toggle('is-ok', !busy);
      dot.classList.toggle('is-warn', !!busy);
    }
    var prog = $('.progress');
    if (prog) {
      prog.classList.toggle('is-busy', !!busy && mode !== 'percent');
      prog.classList.remove('is-indeterminate');
    }
    if (busy && mode !== 'percent') {
      // Неопределённый прогресс: чистим инлайн-ширину, чтобы работал CSS-бегунок
      var fill = $('#progress-fill');
      if (fill) fill.style.width = '';
    }
    if (!busy) setProgress(null);
  }

  function setProgress(frac) {
    var fill = $('#progress-fill');
    var prog = $('.progress');
    if (!fill) return;
    if (frac == null) {
      fill.style.width = '0%';
      if (prog) prog.setAttribute('aria-valuenow', '0');
      if (prog) prog.classList.remove('is-busy');
      return;
    }
    if (prog) prog.classList.remove('is-busy');
    if (prog) prog.setAttribute('aria-valuenow', String(Math.round(clamp(frac, 0, 1) * 100)));
    fill.style.width = clamp(frac * 100, 0, 100).toFixed(1) + '%';
  }

  function setBusy(on, label) {
    S.busy = !!on;
    var scanBtn = $('#btn-scan');
    var cleanBtn = $('#btn-clean');
    if (scanBtn) {
      scanBtn.disabled = !!on;
      var sp = scanBtn.querySelector('span');
      if (sp) sp.textContent = on ? t('btn.scanning') : t('btn.scan');
    }
    if (cleanBtn) cleanBtn.disabled = !!on;
    if (on) setStatus(label || t('status.scanning'), true);
    else setStatus(t('status.ready'), false);
    if (typeof updateProgramsControls === 'function') updateProgramsControls();
    if (!on) setTimeout(flushPendingTool, 60);
  }

  function flushPendingTool() {
    if (!S.pendingTool || S.busy || S.modalOpen) return;
    var fn = S.pendingTool;
    S.pendingTool = null;
    setTimeout(function () {
      if (S.busy || S.modalOpen) {
        if (!S.pendingTool) S.pendingTool = fn;
        return;
      }
      try { fn(); } catch (e) { }
    }, 60);
  }

  /* ---------------- modal ---------------- */
  function openModal(cfg) {
    if (S.modalOpen) return Promise.resolve(false);
    return new Promise(function (resolve) {
      var root = $('#modal-root');
      if (!root) { resolve(false); return; }
      S.modalOpen = true; // не даём открыть второй диалог поверх первого
      syncFxPaused();
      var id = 'm' + Math.random().toString(36).slice(2);
      var icon = cfg.icon || 'i-alert';
      var iconClass = cfg.danger ? 'is-danger' : (cfg.accent ? 'is-accent' : '');
      var actions = cfg.actions || [];
      var modalClass = cfg.className ? (' ' + String(cfg.className).replace(/[^a-zA-Z0-9 _-]/g, '')) : '';
      var actionsHtml = actions.map(function (a, i) {
        var kind = a.kind === 'primary' ? 'btn-primary' : a.kind === 'danger' ? 'btn-danger' : 'btn-secondary';
        return '<button class="btn ' + kind + '" data-act="' + i + '">' + esc(a.label) + '</button>';
      }).join('');
      var wordHtml = '';
      if (cfg.requireWord) {
        wordHtml = '<div class="modal-field">' +
          '<label for="' + id + '-w">' + esc(t('modal.risky.word', { word: cfg.requireWord })) + '</label>' +
          '<input class="modal-input" id="' + id + '-w" autocomplete="off" spellcheck="false" placeholder="' + esc(cfg.requireWord) + '">' +
          '</div>';
      }
      var opener = document.activeElement; // куда вернуть фокус после закрытия
      root.innerHTML =
        '<div class="modal-backdrop" data-modal="' + id + '">' +
        '<div class="modal-card' + modalClass + '" role="dialog" aria-modal="true" aria-label="' + esc(cfg.title) + '">' +
        '<div class="modal-header">' +
        '<span class="modal-icon ' + iconClass + '"><svg class="icon"><use href="#' + icon + '"/></svg></span>' +
        '<h2 class="modal-title">' + esc(cfg.title) + '</h2>' +
        '<button class="modal-close" type="button" aria-label="' + esc(t('modal.close')) + '"><svg class="icon"><use href="#i-x"/></svg></button>' +
        '</div>' +
        (cfg.body || wordHtml ? '<div class="modal-body">' + (cfg.body || '') + wordHtml + '</div>' : '') +
        '<div class="modal-footer">' + actionsHtml + '</div>' +
        '</div></div>';

      root.classList.add('show');
      
      var backdrop = root.querySelector('.modal-backdrop');
      var wordInput = wordHtml ? root.querySelector('#' + id + '-w') : null;
      var buttons = $$('[data-act]', root);
      var closeBtn = root.querySelector('.modal-close');
      if (closeBtn) closeBtn.addEventListener('click', function () { close(-1); });
      function actionValue(index) {
        var action = actions[index] || {};
        return action.value === undefined ? index : action.value;
      }

      function close(result) {
        root.classList.remove('show');
        clearTimeout(root._clearTimer);
        root._clearTimer = setTimeout(function () {
          // не затираем новую модалку, если её успели открыть раньше, чем истёк таймер
          if (root && !root.classList.contains('show')) root.innerHTML = '';
        }, 180);
        document.removeEventListener('keydown', onKey);
        try { if (opener && opener.focus) opener.focus(); } catch (e) { }
        S.modalOpen = false;
        syncFxPaused();
        resolve(result);
        setTimeout(flushPendingTool, 60);
      }

      function syncWord() {
        if (!cfg.requireWord) return;
        var ok = wordInput && wordInput.value.trim().toUpperCase() === String(cfg.requireWord).toUpperCase();
        buttons.forEach(function (b) {
          if (b.dataset.confirm === '1') b.disabled = !ok;
        });
      }

      buttons.forEach(function (b) {
        var idx = Number(b.dataset.act);
        var a = actions[idx] || {};
        if (cfg.requireWord && a.kind === 'primary') { b.dataset.confirm = '1'; b.disabled = true; }
        b.addEventListener('click', function () {
          if (b.disabled) return;
          close(actionValue(idx));
        });
      });

      if (wordInput) {
        wordInput.addEventListener('input', syncWord);
        setTimeout(function () { wordInput.focus(); }, 40);
      }

      function onKey(e) {
        if (e.key === 'Escape') { e.preventDefault(); close(-1); }
        if (e.key === 'Enter' && cfg.requireWord && wordInput) {
          var ok = wordInput.value.trim().toUpperCase() === String(cfg.requireWord).toUpperCase();
          var primaryIndex = actions.findIndex(function (a) { return a.kind === 'primary'; });
          if (ok && primaryIndex >= 0) close(actionValue(primaryIndex));
        }
        if (e.key === 'Tab') {
          // Простая фокус-ловушка: Tab не уходит за пределы диалога
          var items = $$('a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])', root).filter(function (el) {
            return !el.disabled && el.offsetParent !== null;
          });
          if (!items.length) return;
          e.preventDefault();
          var at = items.indexOf(document.activeElement);
          var next = at + (e.shiftKey ? -1 : 1);
          if (next < 0) next = items.length - 1;
          if (next >= items.length) next = 0;
          items[next].focus();
        }
      }
      document.addEventListener('keydown', onKey);

      backdrop.addEventListener('click', function (e) {
        if (e.target === backdrop) close(-1);
      });
      var defaultBtn = buttons.filter(function (b) {
        var a = actions[Number(b.dataset.act)] || {};
        return a.kind === 'primary' || a.kind === 'danger';
      })[0];
      var first = defaultBtn || root.querySelector('.modal-footer .btn') || closeBtn;
      if (first && !cfg.requireWord) setTimeout(function () { first.focus(); }, 40);
    });
  }

  var customDialogFocus = {};

  function trapFocus(e, container) {
    var items = $$('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])', container).filter(function (el) {
      return el.offsetParent !== null;
    });
    if (!items.length) return;
    e.preventDefault();
    var at = items.indexOf(document.activeElement);
    var next = at + (e.shiftKey ? -1 : 1);
    if (next < 0) next = items.length - 1;
    if (next >= items.length) next = 0;
    items[next].focus();
  }

  function customDialogOpened(key) {
    customDialogFocus[key] = document.activeElement;
    var app = document.querySelector('.app');
    if (app) app.setAttribute('inert', '');
  }

  function customDialogClosed(key) {
    var app = document.querySelector('.app');
    if (app) {
      var another = document.querySelector('#opt-overlay:not([hidden]), #opt-reboot-modal:not([hidden]), #opt-snapshots-modal:not([hidden]), #opt-fail-modal:not([hidden])');
      if (!another) app.removeAttribute('inert');
    }
    var back = customDialogFocus[key];
    customDialogFocus[key] = null;
    try {
      if (back && back !== document.body && document.body.contains(back) && back.offsetParent !== null) back.focus();
    } catch (e) { }
  }

  /* ---------------- rendering: shell ---------------- */
  function applyI18n() {
    document.documentElement.lang = LANG;
    $$('[data-i18n]').forEach(function (el) {
      if (S.busy && (el.id === 'status-text' || (el.closest && el.closest('#btn-scan')))) return;
      var k = el.dataset.i18n;
      if (k) el.textContent = t(k);
    });
    $$('[data-i18n-ph]').forEach(function (el) {
      var k = el.dataset.i18nPh;
      if (k) el.placeholder = t(k);
    });
    $$('input[type="search"], #opt-snap-name').forEach(function (el) {
      if (el.placeholder) el.setAttribute('aria-label', el.placeholder);
    });
    $$('[data-i18n-title]').forEach(function (el) {
      var k = el.dataset.i18nTitle;
      if (k) el.title = t(k);
    });
    $$('[data-i18n-aria-label]').forEach(function (el) {
      var k = el.dataset.i18nAriaLabel;
      if (k) el.setAttribute('aria-label', t(k));
    });
    $$('option[data-i18n]').forEach(function (el) {
      var k = el.dataset.i18n;
      if (k) el.textContent = t(k);
    });
    $$('[data-lang]').forEach(function (b) {
      var on = b.dataset.lang === LANG;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    updatePageHead();
    if (S.pc) renderPcProfile();
    renderToolResults();
    if (S.logs) renderLogs();
    if (S.programsLoaded) renderPrograms(true);
  }

  function setView(view) {
    var nextView = view || 'clean';
    var viewChanged = nextView !== S.view;
    S.view = nextView;
    if (viewChanged && S.booted) { try { window.scrollTo(0, 0); } catch (e) { } }
    document.documentElement.classList.toggle('is-optimize-view', S.view === 'optimize');
    if (S.view !== 'optimize' && S.optDetail) closeOptDrawer();
    $$('.nav-item').forEach(function (b) {
      var on = b.dataset.view === S.view;
      b.classList.toggle('is-active', on);
      if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    $$('.view').forEach(function (v) {
      var on = v.dataset.view === S.view;
      v.hidden = !on;
      v.classList.toggle('is-active', on);
    });
    updatePageHead();
    if (S.view === 'reports') afterPaintFor('reports', renderReports);
    if (S.view === 'settings') afterPaintFor('settings', renderSettings);
    if (S.view === 'logs') afterPaintFor('logs', loadLogs);
    if (S.view === 'uninstall') afterPaintFor('uninstall', loadPrograms);
    if (S.view === 'about') afterPaintFor('about', loadAbout);
    if (S.view === 'optimize') afterPaintFor('optimize', loadOptimize);
    if (S.view === 'internet') afterPaintFor('internet', loadInternet);
    if (S.view === 'antivirus') afterPaintFor('antivirus', loadAntivirusStatus);
  }

  function updatePageHead() {
    var title = $('#page-title');
    var sub = $('#page-sub');
    if (title) title.textContent = t('page.' + S.view + '.title');
    if (sub) sub.textContent = t('page.' + S.view + '.sub');
  }

  /* ---------------- local antivirus scan ---------------- */
  var avStatusFetch = null;

  function loadAntivirusStatus(force) {
    if (S.avStatusLoading && avStatusFetch) return avStatusFetch;
    if (!force && S.avStatusLoaded) { renderAntivirus(); return Promise.resolve(S.avStatus); }
    S.avStatusLoading = true;
    S.avStatusError = '';
    renderAntivirus();
    avStatusFetch = api('/api/antivirus').then(function (res) {
      if (!res || !res.ok) throw new Error('av_status_failed');
      S.avStatus = res;
      S.avStatusLoaded = true;
      return res;
    }).catch(function (err) {
      S.avStatusLoaded = true;
      S.avStatusError = (err && err.message) || t('av.statusError');
      return null;
    }).then(function (value) {
      S.avStatusLoading = false;
      avStatusFetch = null;
      renderAntivirus();
      return value;
    });
    return avStatusFetch;
  }

  function avStageText(stage) {
    if (!stage) return t('av.checking');
    var key = 'av.stage.' + stage;
    var value = t(key);
    return value === key ? t('av.checking') : value;
  }

  function avStageLine(stage) {
    var text = avStageText(stage);
    if (stage === 'av-folder' && S.avLive && S.avLive.total) {
      text += ' ' + t('av.folderProgress', { done: S.avLive.index || 0, total: S.avLive.total });
    }
    return text;
  }

  function avPickPath(kind) {
    if (window.chrome && window.chrome.webview) {
      window.chrome.webview.postMessage({ type: 'avscan', action: kind === 'folder' ? 'pickFolder' : 'pickFile' });
    } else {
      toast(t('av.pickUnavailable'), 'err');
    }
  }

  window.stAvPicked = function (data) {
    try {
      if (typeof data === 'string') data = JSON.parse(data);
      if (!data || !data.path) return;
      var input = $(data.kind === 'folder' ? '#av-folder-path' : '#av-file-path');
      if (input) input.value = data.path;
    } catch (e) { }
  };

  function startAvScan(kind) {
    if (S.avBusy) return;
    var op = 'av-file', payload = {}, stage = 'av-hash';
    if (kind === 'file') {
      var fileInput = $('#av-file-path');
      var path = (fileInput && fileInput.value || '').trim();
      if (!path) { toast(t('av.needFile'), 'err'); if (fileInput) fileInput.focus(); return; }
      payload.path = path;
      op = 'av-file';
    } else if (kind === 'folder') {
      var folderInput = $('#av-folder-path');
      var folder = (folderInput && folderInput.value || '').trim();
      if (!folder) { toast(t('av.needFolder'), 'err'); if (folderInput) folderInput.focus(); return; }
      payload.path = folder;
      op = 'av-folder';
      stage = 'av-folder';
    } else if (kind === 'url') {
      var urlInput = $('#av-url-input');
      var link = (urlInput && urlInput.value || '').trim();
      if (!/^https?:\/\//i.test(link)) { toast(t('av.needUrl'), 'err'); if (urlInput) urlInput.focus(); return; }
      payload.url = link;
      op = 'av-url';
      stage = 'av-url';
    } else { return; }
    S.avBusy = true;
    S.avKind = kind;
    S.avStage = stage;
    S.avLive = null;
    S.avResult = null;
    S.avError = '';
    renderAntivirus();
    setStatus(avStageLine(stage), true);
    runJob(op, payload, function (st) {
      var next = String(st.current || '');
      S.avLive = st.live || null;
      if (next && next !== S.avStage) {
        S.avStage = next;
        var label = avStageLine(next);
        setStatus(label, true);
      }
      renderAntivirus();
    }, 1800000).then(function (st) {
      S.avBusy = false;
      S.avStage = '';
      S.avLive = null;
      S.avResult = st.result || null;
      S.avError = '';
      setStatus(t('status.ready'), false);
      renderAntivirus();
    }).catch(function (err) {
      S.avBusy = false;
      S.avStage = '';
      S.avLive = null;
      S.avError = (err && err.message) || String(err);
      setStatus(t('status.ready'), false);
      renderAntivirus();
      toast(t('av.errorTitle') + ': ' + S.avError, 'err');
    });
  }

  function avVerdictText(verdict) {
    return t(verdict === 'malicious' ? 'av.malicious' : verdict === 'suspicious' ? 'av.suspicious' : 'av.clean');
  }

  function avMetaItem(label, value, mono) {
    return '<div class="av-meta-item"><span class="k">' + esc(label) + '</span><span class="v' + (mono ? ' mono' : '') + '">' + esc(String(value == null ? '—' : value)) + '</span></div>';
  }

  function renderAntivirus() {
    var summary = $('#av-status-summary');
    if (!summary) return;
    var refresh = $('#av-refresh');
    if (refresh) refresh.disabled = !!S.avStatusLoading || !!S.avBusy;
    if (S.avStatusLoading) {
      summary.textContent = t('av.statusLoading');
    } else if (S.avStatusError) {
      summary.textContent = S.avStatusError;
    } else if (S.avStatus) {
      summary.textContent = S.avStatus.defenderAvailable ? t('av.statusSummaryDefender') : t('av.statusSummaryLocal');
    } else {
      summary.textContent = t('av.statusLoading');
    }
    var chips = $('#av-engine-chips');
    if (chips) {
      var list = [
        { label: t('av.layerHeuristics'), cls: 'is-ok' },
        { label: t('av.layerHash'), cls: 'is-ok' },
        { label: t('av.layerPhish'), cls: 'is-ok' },
        { label: t('av.layerUrlscan'), cls: 'is-ok' }
      ];
      if (S.avStatus) {
          list.push({ label: S.avStatus.defenderAvailable ? t('av.layerDefenderAvailable') : t('av.layerDefenderOff'), cls: 'is-off' });
      }
      chips.innerHTML = list.map(function (x) { return '<span class="av-chip ' + x.cls + '">' + esc(x.label) + '</span>'; }).join('');
    }

    var busy = !!S.avBusy;
    ['#av-file-pick', '#av-folder-pick', '#av-file-scan', '#av-folder-scan', '#av-url-scan'].forEach(function (selector) {
      var el = $(selector);
      if (el) el.disabled = busy;
    });
    var runState = $('#av-run-state');
    if (runState) runState.textContent = busy ? t('av.busy') : (S.avResult ? avVerdictText(S.avResult.verdict) : '');

    var host = $('#av-result');
    if (!host) return;
    if (busy) {
      host.innerHTML = '<div class="av-progress"><span class="av-spinner" aria-hidden="true"></span><div><strong>' + esc(avStageLine(S.avStage)) + '</strong><small>' + esc(t('av.progressHint')) + '</small></div></div>';
      return;
    }
    if (S.avError) {
      host.innerHTML = '<div class="av-error"><svg class="icon"><use href="#i-alert"/></svg><span>' + esc(S.avError) + '</span></div>';
      return;
    }
    var r = S.avResult;
    if (!r) {
      host.innerHTML = '<p class="av-empty">' + esc(t('av.empty')) + '<small>' + esc(t('av.emptyHint')) + '</small></p>';
      return;
    }
    var verdict = ['clean', 'suspicious', 'malicious'].indexOf(r.verdict) >= 0 ? r.verdict : 'clean';
    var verdictText = avVerdictText(verdict);
    var detections = Array.isArray(r.detections) ? r.detections : [];
    var checks = Array.isArray(r.checks) ? r.checks : [];
    var malCount = detections.filter(function (d) { return d.category === 'malicious'; }).length;
    var susCount = detections.filter(function (d) { return d.category === 'suspicious'; }).length;
    var icon = verdict === 'clean' ? 'i-shield-check' : 'i-alert';
    var html = '<div class="av-res is-' + verdict + '">';
    html += '<div class="av-res-head"><span class="av-res-icon"><svg class="icon"><use href="#' + icon + '"/></svg></span><div class="av-res-title"><span class="av-res-kicker">' + esc(t('av.verdict')) + '</span><h3>' + esc(verdictText) + '</h3><div class="av-res-name">' + esc(r.displayName || r.target || '') + '</div></div><span class="av-res-badge">' + esc(t(r.kind === 'url' ? 'av.kindUrl' : r.kind === 'folder' ? 'av.kindFolder' : 'av.kindFile')) + '</span></div>';
    html += '<div class="av-stats">' +
      '<div class="av-stat is-bad"><span class="k">' + esc(t('av.statThreats')) + '</span><strong>' + malCount + '</strong></div>' +
      '<div class="av-stat is-warn"><span class="k">' + esc(t('av.statSuspicious')) + '</span><strong>' + susCount + '</strong></div>' +
      '<div class="av-stat is-good"><span class="k">' + esc(t('av.statScanned')) + '</span><strong>' + (Number(r.filesScanned) || 0) + '</strong></div>' +
      '<div class="av-stat"><span class="k">' + esc(t('av.statSkipped')) + '</span><strong>' + (Number(r.skippedFiles) || 0) + '</strong></div>' +
      '</div>';
    if (checks.length) {
      html += '<div class="av-checks">' + checks.map(function (c) {
        return '<div class="av-check is-' + esc(c.status || 'unknown') + '"><span class="av-check-dot" aria-hidden="true"></span><div class="av-check-text"><strong>' + esc(c.name || '') + '</strong><span>' + esc(c.detail || '') + '</span></div></div>';
      }).join('') + '</div>';
    }
    if (detections.length) {
      var rows = detections.slice(0, 80).map(function (d) {
        return '<li class="' + (d.category === 'malicious' ? 'is-malicious' : 'is-suspicious') + '"><strong>' + esc(d.engine || '') + '</strong><span>' + esc(d.result || '') + '</span></li>';
      }).join('');
      html += '<details class="av-dets" open><summary>' + esc(t('av.detections', { n: detections.length })) + '</summary><ul>' + rows + '</ul></details>';
    }
    var meta = [];
    if (r.sha256) meta.push(avMetaItem(t('av.sha'), r.sha256, true));
    if (r.size) meta.push(avMetaItem(t('av.size'), fmtBytes(Number(r.size)), false));
    if (r.durationSec != null) meta.push(avMetaItem(t('av.duration'), Number(r.durationSec).toFixed(1) + ' ' + t('av.sec'), false));
    if (r.scannedAt) {
      var d = new Date(r.scannedAt);
      if (!isNaN(d.getTime())) meta.push(avMetaItem(t('av.scannedAt'), d.toLocaleString(LANG === 'en' ? 'en-GB' : 'ru-RU'), false));
    }
    if (r.target) meta.push(avMetaItem(t('av.target'), r.target, false));
    if (meta.length) html += '<div class="av-meta">' + meta.join('') + '</div>';
    html += '</div>';
    host.innerHTML = html;
  }

  function bindAntivirusEvents() {
    var refresh = $('#av-refresh');
    if (refresh) refresh.addEventListener('click', function () { loadAntivirusStatus(true); });
    var filePick = $('#av-file-pick');
    if (filePick) filePick.addEventListener('click', function () { avPickPath('file'); });
    var folderPick = $('#av-folder-pick');
    if (folderPick) folderPick.addEventListener('click', function () { avPickPath('folder'); });
    var fileScan = $('#av-file-scan');
    if (fileScan) fileScan.addEventListener('click', function () { startAvScan('file'); });
    var folderScan = $('#av-folder-scan');
    if (folderScan) folderScan.addEventListener('click', function () { startAvScan('folder'); });
    var urlScan = $('#av-url-scan');
    if (urlScan) urlScan.addEventListener('click', function () { startAvScan('url'); });
  }

  /* ---------------- desktop window titlebar ---------------- */

  function titlebarSend(action) {
    try {
      if (window.chrome && window.chrome.webview) window.chrome.webview.postMessage({ type: 'titlebar', action: action });
    } catch (e) { }
  }

  function bindDesktopTitlebar() {
    var bar = $('#app-titlebar');
    if (!bar) return;
    bar.addEventListener('mousedown', function (e) {
      if (e.button !== 0 || (e.target.closest && e.target.closest('button'))) return;
      titlebarSend('drag');
    });
    bar.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('[data-window-action]') : null;
      if (!btn || !bar.contains(btn)) return;
      var action = btn.dataset.windowAction;
      if (action === 'minimize') titlebarSend('minimize');
      else if (action === 'close') titlebarSend('close');
    });
  }

  /* ---------------- internetometer ---------------- */
  var speedFetch = null;

  function loadInternet() {
    if (S.speedLoading) { renderInternet(); return Promise.resolve(S.speed); }
    if (S.speedLoaded) { renderInternet(); return Promise.resolve(S.speed); }
    if (speedFetch) return speedFetch;
    renderInternet();
    speedFetch = api('/api/speedtest').then(function (res) {
      if (res && res.result && res.result.ok) S.speed = res.result;
      S.speedLoaded = true;
      renderInternet();
      return S.speed;
    }).catch(function () {
      S.speedLoaded = true;
      renderInternet();
      return null;
    }).then(function (value) { speedFetch = null; return value; });
    return speedFetch;
  }

  function startSpeedTest() {
    if (S.speedLoading) return Promise.resolve();
    S.speedLoading = true;
    S.speedError = '';
    S.speedStage = 'ping';
    S.speedLive = null;
    S.speedScale = {};
    renderInternet();
    setStatus(t('net.stage.ping'), true);
    return runJob('speedtest', {}, function (st) {
      var stage = String(st.current || st.phase || '');
      if (['ping', 'download', 'upload', 'info'].indexOf(stage) < 0) stage = 'ping';
      S.speedStage = stage;
      if (st.live && typeof st.live === 'object') S.speedLive = st.live;
      renderInternet();
      var label = t('net.stage.' + stage);
      if (label.indexOf('net.stage.') === 0) label = t('net.running');
      setStatus(label, true);
    }, 300000).then(function (st) {
      S.speedLoading = false;
      S.speedStage = '';
      S.speedLive = null;
      S.speedScale = null;
      S.speed = st.result || null;
      S.speedLoaded = true;
      setStatus(t('status.ready'), false);
      renderInternet();
      return S.speed;
    }).catch(function (e) {
      S.speedLoading = false;
      S.speedStage = '';
      S.speedLive = null;
      S.speedScale = null;
      S.speedError = e.message || String(e);
      setStatus(t('status.ready'), false);
      renderInternet();
      toast(t('net.errorTitle') + ': ' + S.speedError, 'err');
    });
  }

  function netSpeedText(v) {
    var n = Number(v);
    if (!isFinite(n) || n < 0) return '—';
    return n >= 100 ? String(Math.round(n)) : n.toFixed(1);
  }

  function netMsText(v) {
    var n = Number(v);
    if (!isFinite(n) || n < 0) return '—';
    return n < 10 ? n.toFixed(1) : String(Math.round(n));
  }

  function netSecondsText(v) {
    var n = Number(v);
    if (!isFinite(n) || n < 0) return '—';
    return n.toFixed(n < 10 ? 1 : 0) + ' ' + (LANG === 'en' ? 's' : 'с');
  }

  function netDateText(v) {
    if (!v) return '—';
    var d = new Date(v);
    if (isNaN(d.getTime())) return String(v);
    try { return d.toLocaleString(LANG === 'en' ? 'en-GB' : 'ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
    catch (e) { return d.toLocaleString(); }
  }

  function netCountryName(code) {
    if (!code) return '—';
    try { if (window.Intl && Intl.DisplayNames) return new Intl.DisplayNames([LANG === 'en' ? 'en' : 'ru'], { type: 'region' }).of(code) || code; } catch (e) { }
    return code;
  }

  function netGaugeMax(v) {
    var n = Number(v);
    if (!isFinite(n) || n <= 0) return 10;
    var steps = [1, 2, 5, 10, 20, 25, 50, 75, 100, 150, 200, 250, 500, 750, 1000, 1500, 2000, 2500, 5000, 7500, 10000, 15000, 25000, 50000, 100000];
    for (var i = 0; i < steps.length; i++) if (steps[i] >= n) return steps[i];
    return Math.pow(10, Math.ceil(Math.log(n) / Math.LN10));
  }

  function netSetGauge(name, value, stableScale) {
    var root = document.querySelector('[data-net-gauge="' + name + '"]');
    if (!root) return;
    var has = typeof value === 'number' && isFinite(value) && value >= 0;
    var max = 10;
    if (has) {
      if (stableScale) {
        S.speedScale = S.speedScale || {};
        var current = Number(S.speedScale[name]) || 0;
        if (!current || value > current * 0.98) {
          current = Math.max(netGaugeMax(value * 2.2), current);
          S.speedScale[name] = current;
        }
        max = current;
      } else {
        max = netGaugeMax(value);
      }
    }
    var pct = has ? clamp(value / max * 100, 0, 100) : 0;
    var num = root.querySelector('.net-gauge-readout strong');
    var fill = root.querySelector('.net-gauge-fill');
    if (num) num.textContent = has ? (name === 'ping' ? netMsText(value) : netSpeedText(value)) : '—';
    if (fill) {
      fill.style.strokeDashoffset = String(100 - pct);
      fill.style.opacity = pct > 0 ? '1' : '0';
    }
  }

  function netQuality(result) {
    var dl = Number(result.download && result.download.mbps) || 0;
    var ul = Number(result.upload && result.upload.mbps) || 0;
    var ping = Number(result.ping && result.ping.avg) || 0;
    if (dl >= 100 && ul >= 20 && ping <= 40) return 'excellent';
    if (dl >= 30 && ul >= 10 && ping <= 80) return 'good';
    if (dl >= 10 && ul >= 5 && ping <= 150) return 'fair';
    return 'bad';
  }

  function netFactHtml(label, value) {
    return '<div class="net-fact"><span class="k">' + esc(label) + '</span><span class="v">' + esc(value == null || value === '' ? t('net.noData') : String(value)) + '</span></div>';
  }

  function renderInternet() {
    var run = $('#net-run');
    if (!run) return;
    var loading = !!S.speedLoading;
    var result = loading ? null : S.speed;
    var live = S.speedLive || {};
    var state = $('#net-run-state');
    var runSpan = run.querySelector('span');
    var stageKey = S.speedStage || 'ping';
    var stageText = t('net.stage.' + stageKey);
    if (stageText.indexOf('net.stage.') === 0) stageText = t('net.running');

    run.disabled = loading;
    if (runSpan) runSpan.textContent = loading ? t('net.running') : (result ? t('net.rerun') : t('net.run'));
    if (state) {
      state.classList.toggle('is-error', !!S.speedError && !loading);
      if (loading) state.textContent = stageText;
      else if (S.speedError) state.textContent = t('net.errorTitle') + ': ' + S.speedError;
      else if (result) state.textContent = t('net.testedAt') + ': ' + netDateText(result.at);
      else state.textContent = '';
    }

    var details = $('#net-details');
    var conn = $('#net-connection');
    var quality = $('#net-quality');

    if (loading) {
      var lp = live.ping || {};
      var ld = live.download || {};
      var lu = live.upload || {};
      netSetGauge('download', ld.mbps == null ? null : Number(ld.mbps), true);
      netSetGauge('upload', lu.mbps == null ? null : Number(lu.mbps), true);
      netSetGauge('ping', lp.avg == null ? null : Number(lp.avg), true);
      if (quality) quality.hidden = true;
      if (details) details.innerHTML = '<p class="net-empty">' + esc(stageText) + '<small>' + esc(t('net.liveHint')) + '</small></p>';
      if (conn) conn.innerHTML = '<p class="muted">' + esc(t('net.noData')) + '</p>';
      return;
    }

    if (!result) {
      netSetGauge('download', null);
      netSetGauge('upload', null);
      netSetGauge('ping', null);
      if (quality) quality.hidden = true;
      if (details) {
        details.innerHTML = S.speedError
          ? '<div class="net-error"><svg class="icon"><use href="#i-alert"/></svg><span>' + esc(S.speedError) + '</span></div>'
          : '<p class="net-empty">' + esc(t('net.empty')) + '<small>' + esc(t('net.emptyHint')) + '</small></p>';
      }
      if (conn) conn.innerHTML = '<p class="muted">' + esc(t('net.noData')) + '</p>';
      return;
    }

    var p = result.ping || {};
    var h = result.http || {};
    var d = result.download || {};
    var u = result.upload || {};
    var c = result.connection || {};
    netSetGauge('download', Number(d.mbps) || 0);
    netSetGauge('upload', Number(u.mbps) || 0);
    netSetGauge('ping', Number(p.avg) || 0);

    if (details) {
      var errHtml = S.speedError ? '<div class="net-error" style="margin-bottom:12px"><svg class="icon"><use href="#i-alert"/></svg><span>' + esc(S.speedError) + '</span></div>' : '';
      var httpMedian = h.median != null ? h.median : h.avg;
      var facts = [
        [t('net.jitter'), netMsText(p.jitter) + ' ' + t('net.ms')],
        [t('net.loss'), (Number(p.loss) || 0).toFixed(1).replace(/\.0$/, '') + ' %'],
        [t('net.httpLatency'), netMsText(httpMedian) + ' ' + t('net.ms')],
        [t('net.duration'), netSecondsText((Number(result.durationMs) || 0) / 1000)],
        [t('net.downloaded'), fmtBytes(Number(d.bytes) || 0) + ' · ' + netSecondsText(d.seconds)],
        [t('net.uploaded'), fmtBytes(Number(u.bytes) || 0) + ' · ' + netSecondsText(u.seconds)],
        [t('net.testedAt'), netDateText(result.at)],
        [t('net.ping'), p.source === 'yandex' ? t('net.sourceYandex') : (p.source || '—')]
      ];
      details.innerHTML = errHtml + '<div class="net-fact-grid">' + facts.map(function (f) { return netFactHtml(f[0], f[1]); }).join('') + '</div>';
    }

    if (conn) {
      var cf = [
        [t('net.ip'), c.ip || '—'],
        [t('net.provider'), c.provider || '—'],
        [t('net.city'), c.city || '—'],
        [t('net.region'), c.region || '—'],
        [t('net.country'), netCountryName(c.country)],
        [t('net.server'), c.server || t('net.sourceYandex')],
        [t('net.colo'), c.colo || '—'],
        [t('net.protocol'), c.protocol || '—']
      ];
      conn.innerHTML = '<div class="net-fact-grid">' + cf.map(function (f) { return netFactHtml(f[0], f[1]); }).join('') + '</div>';
    }

    if (quality) {
      var q = netQuality(result);
      quality.hidden = false;
      quality.className = 'net-quality ' + (q === 'excellent' || q === 'good' ? 'is-good' : q === 'fair' ? 'is-ok' : 'is-bad');
      quality.textContent = t(q === 'excellent' ? 'net.qualityExcellent' : q === 'good' ? 'net.qualityGood' : q === 'fair' ? 'net.qualityFair' : 'net.qualityBad');
    }
  }

  /* ---------------- rendering: hero ---------------- */
  function groupTotals() {
    var map = new Map();
    S.targets.forEach(function (tg) {
      var b = Number(S.sizes[tg.id]) || 0;
      if (b <= 0) return;
      map.set(tg.group, (map.get(tg.group) || 0) + b);
    });
    return Array.from(map.entries()).sort(function (a, b) { return b[1] - a[1]; });
  }

  function junkTotal() {
    var sum = 0;
    S.targets.forEach(function (tg) { sum += Number(S.sizes[tg.id]) || 0; });
    return sum;
  }

  function renderHero() {
    var total = junkTotal();
    var p = fmtParts(total);
    var jv = $('#junk-value');
    var ju = $('#junk-unit');
    if (jv) jv.textContent = total > 0 ? p.n : '—';
    if (ju) ju.textContent = total > 0 ? p.u : '';

    var note = $('#junk-note');
    if (note) {
      if (total <= 0) {
        note.textContent = S.scanNote === 'fresh' ? t('hero.junkNoteEmpty') : t('hero.junkNote');
      } else if (S.scanNote === 'fresh') {
        note.textContent = t('hero.junkNoteFresh');
      } else if (S.scanNote === 'cached') {
        note.textContent = t('hero.junkNoteCached');
      } else if (S.scanNote === 'stale') {
        note.textContent = t('hero.junkNoteStale');
      } else {
        note.textContent = t('hero.junkNote');
      }
    }

    var stack = $('#junk-stack');
    var legend = $('#junk-legend');
    var groups = groupTotals();
    // Если выбранная группа обнулилась после скана/очистки — снимаем фильтр.
    if (S.group && !groups.some(function (g) { return g[0] === S.group; })) S.group = null;
    if (stack) {
      if (!groups.length) {
        stack.innerHTML = '';
        stack.classList.add('is-empty');
      } else {
        stack.classList.remove('is-empty');
        var top = groups.slice(0, 5);
        var rest = groups.slice(5).reduce(function (a, g) { return a + g[1]; }, 0);
        var parts = top.map(function (g) {
          return { color: groupColor(g[0]), bytes: g[1] };
        });
        if (rest > 0) parts.push({ color: OTHER_COLOR, bytes: rest });
        stack.innerHTML = parts.map(function (pt) {
          var w = total > 0 ? (pt.bytes / total * 100) : 0;
          return '<span style="width:0%;background:' + pt.color + '" data-w="' + w.toFixed(2) + '"></span>';
        }).join('');
        requestAnimationFrame(function () {
          $$('#junk-stack > span').forEach(function (s) {
            s.style.width = (s.dataset.w || '0') + '%';
          });
        });
      }
    }

    if (legend) {
      if (!groups.length) {
        legend.innerHTML = '';
      } else {
        legend.innerHTML = groups.map(function (g) {
          var tg = S.targets.find(function (x) { return x.group === g[0]; });
          var name = tg ? tg.groupName : g[0];
          var on = S.group === g[0];
          return '<button class="legend-chip' + (on ? ' is-active' : '') + '" aria-pressed="' + (on ? 'true' : 'false') + '" data-group="' + esc(g[0]) + '">' +
            '<span class="swatch" style="background:' + groupColor(g[0]) + '"></span>' +
            '<span class="chip-name">' + esc(name) + '</span>' +
            '<span class="chip-val">' + esc(fmtBytes(g[1])) + '</span>' +
            '</button>';
        }).join('');
      }
    }

    renderDisk();
    renderSelection();
    renderCleanPlan(groups, total);
  }

  function renderDisk() {
    var st = S.state || {};
    var drives = arr(st.drives);
    var sys = String(st.systemDrive || 'C:');
    var sysDrive = drives.find(function (d) { return String(d.drive || '').toUpperCase().indexOf(sys.toUpperCase()) === 0; }) || drives[0];

    var ring = $('#ring-fill');
    var rv = $('#ring-value');
    var rs = $('#ring-sub');
    var note = $('#disk-note');
    var dm = $('#disk-meter-fill');
    var C = 326.73;

    if (sysDrive) {
      var total = Number(sysDrive.total) || 0;
      var free = Number(sysDrive.free) || 0;
      var used = Math.max(0, total - free);
      var frac = total > 0 ? used / total : 0;
      var pctFree = total > 0 ? Math.round(free / total * 100) : 0;
      if (ring) {
        ring.style.strokeDashoffset = String(C * (1 - frac));
        ring.classList.toggle('is-low', pctFree < 15 && pctFree >= 8);
        ring.classList.toggle('is-critical', pctFree < 8);
      }
      if (rv) rv.textContent = pctFree + '%';
      if (rs) rs.textContent = fmtBytes(free);
      if (dm) dm.style.width = (total > 0 ? pctFree : 0) + '%';
      if (note) {
        note.textContent = pctFree < 8
          ? t('hero.lowSpace') + ' · ' + fmtBytes(used) + ' / ' + fmtBytes(total)
          : fmtBytes(used) + ' / ' + fmtBytes(total);
      }
    } else {
      if (ring) ring.style.strokeDashoffset = String(C);
      if (rv) rv.textContent = '—';
      if (rs) rs.textContent = '';
      if (dm) dm.style.width = '0%';
      if (note) note.textContent = '';
    }

    var host = $('#disk-list');
    if (host) {
      if (!drives.length) {
        host.innerHTML = '';
      } else {
        host.innerHTML = drives.map(function (d) {
          var total = Number(d.total) || 0;
          var free = Number(d.free) || 0;
          var used = Math.max(0, total - free);
          var pct = total > 0 ? Math.round(free / total * 100) : 0;
          var cls = pct < 8 ? 'is-critical' : (pct < 15 ? 'is-low' : '');
          var w = total > 0 ? (used / total * 100) : 0;
          return '<div class="disk-row">' +
            '<span class="drive">' + esc(String(d.drive || '').replace(/\\$/, '')) + '</span>' +
            '<span class="bar"><span class="' + cls + '" style="width:' + w.toFixed(1) + '%"></span></span>' +
            '<span class="disk-text">' + esc(fmtBytes(free)) + '</span>' +
            '</div>';
        }).join('');
      }
    }
  }

  function renderSelection() {
    var sel = S.targets.filter(function (tg) { return S.selected.has(tg.id); });
    var sum = 0;
    var byGroup = new Map();
    sel.forEach(function (tg) {
      var b = Number(S.sizes[tg.id]) || 0;
      sum += b;
      var g = tg.group;
      if (!byGroup.has(g)) byGroup.set(g, { n: 0, b: 0, name: tg.groupName });
      var o = byGroup.get(g);
      o.n += 1;
      o.b += b;
    });

    var p = fmtParts(sum);
    var sv = $('#sel-value');
    var su = $('#sel-unit');
    if (sv) sv.textContent = sum > 0 ? p.n : '0';
    if (su) su.textContent = sum > 0 ? p.u : '';
    var sm = $('#sel-meter-fill');
    if (sm) {
      var totalBytes = 0;
      S.targets.forEach(function (tg) { totalBytes += Number(S.sizes[tg.id]) || 0; });
      sm.style.width = (totalBytes > 0 ? Math.min(100, sum / totalBytes * 100) : 0).toFixed(1) + '%';
    }

    var note = $('#sel-note');
    if (note) {
      note.textContent = sel.length
        ? t('hero.selectedCount', { n: sel.length, total: S.targets.length })
        : t('hero.noneSelected');
    }

    var chips = $('#sel-chips');
    if (chips) {
      var groups = Array.from(byGroup.entries()).sort(function (a, b) { return b[1].b - a[1].b; }).slice(0, 3);
      chips.innerHTML = groups.filter(function (e) { return e[1].b > 0; }).map(function (e) {
        var g = e[0], o = e[1];
        return '<span class="pick-chip" title="' + esc(o.name + ' — ' + fmtBytes(o.b)) + '"><span class="swatch" style="width:7px;height:7px;border-radius:2px;background:' + groupColor(g) + '"></span>' +
          '<span class="pick-name">' + esc(o.name) + '</span><b>' + esc(fmtBytes(o.b)) + '</b></span>';
      }).join('');
    }

    var cleanBtn = $('#btn-clean');
    if (cleanBtn) {
      var span = cleanBtn.querySelector('span');
      if (span) span.textContent = S.busy ? t('btn.cleaning') : t('btn.clean');
      cleanBtn.disabled = S.busy || !sel.length;
    }
  }

  function renderCleanPlan(groups, total) {
    var host = $('#clean-plan-list');
    var totalEl = $('#plan-total');
    if (totalEl) totalEl.textContent = fmtBytes(total || 0);
    if (!host) return;
    if (!groups || !groups.length) {
      host.innerHTML = '<p class="plan-empty">' + esc(t('intel.planEmpty')) + '</p>';
      return;
    }
    var top = groups.slice(0, 5);
    var html = top.map(function (g) {
      var tg = S.targets.find(function (x) { return x.group === g[0]; });
      var name = tg ? tg.groupName : g[0];
      var on = S.group === g[0];
      return '<button type="button" class="plan-item' + (on ? ' is-active' : '') + '" data-group="' + esc(g[0]) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
        '<span class="plan-item-dot" style="background:' + groupColor(g[0]) + '"></span>' +
        '<span class="plan-item-name">' + esc(name) + '</span>' +
        '<span class="plan-item-value">' + esc(fmtBytes(g[1])) + '</span>' +
        '</button>';
    }).join('');
    if (groups.length > top.length) {
      html += '<p class="plan-more">' + esc(t('intel.planMore', { n: groups.length - top.length })) + '</p>';
    }
    host.innerHTML = html;
  }

  function setPcText(id, value) {
    var el = document.getElementById(id);
    if (!el) return;
    var text = value == null ? '' : String(value).trim();
    el.textContent = text || '—';
  }

  function renderPcProfile() {
    var p = S.pc;
    if (!p || typeof p !== 'object') return;

    setPcText('pc-cpu', p.cpu);
    setPcText('pc-cores', p.cores != null ? String(p.cores) + ' / ' + (p.threads != null ? String(p.threads) : '—') : '');
    var ram = p.ramBytes ? fmtBytes(p.ramBytes) : '';
    if (ram && p.ramSpeedMhz) ram += ' · ' + p.ramSpeedMhz + ' ' + t('intel.mhz');
    setPcText('pc-ram', ram);
    setPcText('pc-gpu', p.gpu);
    setPcText('pc-gpu-driver', p.gpuDriver);
    setPcText('pc-board', p.board);
    setPcText('pc-bios', p.bios);
    setPcText('pc-os', p.os ? String(p.os).replace(/^(Майкрософт|Microsoft)\s+/i, '') : '');
    setPcText('pc-display', p.display);
    setPcText('pc-power', p.power);

    var disk = p.diskModel || '';
    var drives = arr(S.state && S.state.drives);
    var sys = String((S.state && S.state.systemDrive) || 'C:').slice(0, 1).toUpperCase();
    var drive = drives.find(function (d) { return String(d.drive || '').toUpperCase().indexOf(sys) === 0; }) || drives[0];
    if (drive) {
      var freeText = fmtBytes(drive.free) + ' / ' + fmtBytes(drive.total);
      disk = disk ? disk + ' · ' + freeText : freeText;
    }
    setPcText('pc-disk', disk);
    setPcText('pc-defender', p.defender === true ? t('intel.on') : (p.defender === false ? t('intel.off') : ''));

    ['secureBoot', 'tpm', 'vbs'].forEach(function (key) {
      var chip = document.querySelector('.pc-chip[data-pc-chip="' + key + '"]');
      if (!chip) return;
      var v = p[key];
      chip.classList.toggle('is-on', v === true);
      chip.classList.toggle('is-off', v === false);
      chip.classList.toggle('is-na', v !== true && v !== false);
      var b = chip.querySelector('b');
      if (b) b.textContent = v === true ? t('intel.on') : (v === false ? t('intel.off') : '—');
    });
  }

  function loadPcProfile(force) {
    if (force) S.pc = null;
    if (S.pc || S.pcLoading) return Promise.resolve(S.pc);
    S.pcLoading = true;
    return api('/api/pc').then(function (p) {
      S.pc = p || {};
      S.pcLoading = false;
      renderPcProfile();
      return S.pc;
    }).catch(function () {
      S.pc = null;
      S.pcLoading = false;
      return null;
    });
  }

  /* ---------------- rendering: optimization ---------------- */
  function optDef(id) {
    for (var i = 0; i < OPT_TWEAKS.length; i++) if (OPT_TWEAKS[i].id === id) return OPT_TWEAKS[i];
    return null;
  }

  function optCat(id) {
    for (var i = 0; i < OPT_CATS.length; i++) if (OPT_CATS[i].id === id) return OPT_CATS[i];
    return null;
  }

  function optText(def) {
    return (LANG === 'en' ? def.en : def.ru) || def.ru;
  }

  function optState(id) {
    var list = arr(S.optimize && S.optimize.tweaks);
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  function optTier(def) {
    return (typeof OPT_TIERS !== 'undefined' && OPT_TIERS[def.id]) || 'sit';
  }

  function optTierHtml(def) {
    var tier = optTier(def);
    return '<span class="opt-tier is-' + tier + '">' + esc(t('optimize.tier.' + tier)) + '</span>';
  }

  function loadOptimize(force) {
    var host = $('#opt-groups');
    if (!host) return Promise.resolve(null);
    if (S.optimize && !force) { renderOptimize(); return Promise.resolve(S.optimize); }
    if (!S.optimize) host.innerHTML = '<div class="opt-empty">' + esc(t('optimize.loading')) + '</div>';
    return api('/api/optimize').then(function (res) {
      S.optimize = res || null;
      S.snapshots = arr(S.optimize && S.optimize.snapshots);
      if (!optCat(S.optCat)) S.optCat = OPT_CATS[0].id;
      renderOptimize();
      return S.optimize;
    }).catch(function () {
      S.optimize = null;
      host.innerHTML = '<div class="opt-empty">' + esc(t('optimize.empty')) + '</div>';
      return null;
    });
  }

  function optSelectedIds() {
    var result = [];
    if (!S.optSelected) return result;
    Object.keys(S.optSelected).forEach(function (id) {
      var def = optDef(id);
      var st = optState(id);
      if (!def || !st || st.active || st.available === false) return;
      if (def.admin && !(S.optimize && S.optimize.admin)) return;
      result.push(id);
    });
    return result;
  }

  function optActionInfo(def, st) {
    var active = !!st.active;
    var hasBackup = !!st.hasBackup;
    var available = st.available !== false;
    var adminOk = !!(S.optimize && S.optimize.admin) || !def.admin;
    var selected = !!(S.optSelected && S.optSelected[def.id]);
    var busy = !!(S.optBatchBusy || (S.optBusy && S.optBusy[def.id]));
    var canSelect = !active && available && adminOk;
    var switchLabel;
    var switchTitle;
    var stateText;
    var stateClass;
    var action;
    if (active) {
      switchLabel = hasBackup ? t('optimize.revert') : t('optimize.active');
      switchTitle = hasBackup ? t('optimize.revert') : t('optimize.activeSystem');
      stateText = t('optimize.active');
      stateClass = 'is-on';
      action = hasBackup ? 'revert' : '';
    } else if (canSelect) {
      switchLabel = selected ? t('optimize.deselect') : t('optimize.select');
      switchTitle = switchLabel;
      stateText = selected ? t('optimize.selected') : t('optimize.inactive');
      stateClass = selected ? 'is-selected' : '';
      action = 'select';
    } else {
      switchLabel = available ? t('optimize.adminRequired') : t('optimize.unavailable');
      switchTitle = switchLabel;
      stateText = switchLabel;
      stateClass = 'is-muted';
      action = '';
    }
    return {
      active: active, hasBackup: hasBackup, available: available, adminOk: adminOk,
      busy: busy, selected: selected, canSelect: canSelect,
      switchLabel: switchLabel, switchTitle: switchTitle,
      disabled: busy || !action,
      stateText: stateText, stateClass: stateClass, action: action
    };
  }

  function optItemHtml(def, st) {
    var d = optText(def);
    var a = optActionInfo(def, st);
    return '<article class="opt-item' + (a.active ? ' is-active' : '') + '" data-opt-item="' + def.id + '">' +
      '<div class="opt-row">' +
        '<div class="opt-info"><div class="opt-title-line"><h4 class="opt-title">' + esc(d.title) + '</h4>' + optTierHtml(def) +
          '<span class="opt-state ' + a.stateClass + '">' + esc(a.stateText) + '</span></div>' +
          '<p class="opt-summary">' + esc(d.summary) + '</p></div>' +
        '<div class="opt-controls">' +
          '<button type="button" class="opt-info-btn" data-opt-details="' + def.id + '" aria-label="' + esc(t('optimize.details') + ' — ' + d.title) + '" title="' + esc(t('optimize.details')) + '"><svg class="icon"><use href="#i-info"/></svg></button>' +
          '<button type="button" class="opt-switch' + ((a.active || a.selected) ? ' is-on' : '') + '" role="switch" aria-checked="' + ((a.active || a.selected) ? 'true' : 'false') + '" aria-label="' + esc(d.title + ': ' + a.switchLabel) + '" title="' + esc(a.switchTitle) + '"' + (a.disabled ? ' disabled' : '') + (a.busy ? ' aria-busy="true"' : '') + ' data-opt-toggle="' + def.id + '"><span></span></button>' +
        '</div>' +
      '</div>' +
    '</article>';
  }

  function optTagsHtml(def, st) {
    var tags = '';
    if (st.hasBackup) tags += '<span class="opt-tag is-ok">' + esc(t('optimize.hasBackup')) + '</span>';
    if (def.reboot) tags += '<span class="opt-tag">' + esc(t('optimize.tagReboot')) + '</span>';
    if (def.admin) tags += '<span class="opt-tag">' + esc(t('optimize.tagAdmin')) + '</span>';
    return tags ? '<div class="opt-tags">' + tags + '</div>' : '';
  }

  function optDrawerHtml(def, st) {
    var d = optText(def);
    var a = optActionInfo(def, st);
    var cat = optCat(def.cat);
    var ct = cat ? optText(cat) : { title: '' };
    var tags = optTagsHtml(def, st);
    var caution = d.caution ? '<p class="opt-caution"><strong>' + esc(t('optimize.caution')) + ':</strong> ' + esc(d.caution) + '</p>' : '';
    var actionLabel = a.switchLabel;
    var actionClass = 'btn btn-sm ' + ((a.action === 'select' && !a.selected) ? 'btn-primary' : '');
    return '<header class="opt-drawer-head">' +
        '<div class="opt-drawer-kicker"><svg class="icon"><use href="#' + (cat ? cat.icon : 'i-gauge') + '"/></svg><span>' + esc(ct.title) + '</span></div>' +
        '<button type="button" class="opt-drawer-close" id="opt-drawer-close" aria-label="' + esc(t('optimize.close')) + '" title="' + esc(t('optimize.close')) + '"><svg class="icon"><use href="#i-x"/></svg></button>' +
        '<h3 id="opt-drawer-title">' + esc(d.title) + '</h3>' +
        '<p class="opt-drawer-summary">' + esc(d.summary) + '</p>' +
        '<div class="opt-drawer-badges">' + optTierHtml(def) + '<span class="opt-state ' + a.stateClass + '">' + esc(a.stateText) + '</span></div>' +
        '<p class="opt-tier-why is-' + optTier(def) + '"><strong>' + esc(t('optimize.tierWhyLabel')) + '</strong> ' + esc(t('optimize.tierWhy.' + optTier(def))) + '</p>' +
      '</header>' +
      '<div class="opt-drawer-body">' +
        '<section class="opt-drawer-section"><h5>' + esc(t('optimize.what')) + '</h5><p>' + esc(d.what) + '</p></section>' +
        '<section class="opt-drawer-section"><h5>' + esc(t('optimize.why')) + '</h5><p>' + esc(d.why) + '</p></section>' +
        caution + tags +
      '</div>' +
      '<footer class="opt-drawer-foot">' +
        '<button type="button" class="' + actionClass + '" data-opt-action="' + def.id + '"' + (a.disabled ? ' disabled' : '') + '>' + esc(actionLabel) + '</button>' +
      '</footer>';
  }

  function renderOptCats() {
    var host = $('#opt-cats');
    if (!host) return;
    var html = '';
    OPT_CATS.forEach(function (c) {
      var count = OPT_TWEAKS.filter(function (d) { return d.cat === c.id; }).length;
      var on = c.id === S.optCat;
      html += '<button type="button" class="opt-cat' + (on ? ' is-active' : '') + '" data-opt-cat="' + c.id + '"' + (on ? ' aria-current="true"' : '') + '>' +
        '<svg class="icon"><use href="#' + c.icon + '"/></svg><span class="opt-cat-name">' + esc(optText(c).title) + '</span><span class="opt-cat-count">' + count + '</span></button>';
    });
    host.innerHTML = html;
  }

  function renderOptDrawer() {
    var overlay = $('#opt-overlay');
    var content = $('#opt-drawer-content');
    if (!overlay || !content) return;
    if (!S.optDetail) {
      overlay.hidden = true;
      content.innerHTML = '';
      document.documentElement.classList.remove('opt-drawer-open');
      return;
    }
    var def = optDef(S.optDetail);
    if (!def) { S.optDetail = null; renderOptDrawer(); return; }
    var st = optState(def.id) || {};
    content.innerHTML = optDrawerHtml(def, st);
    overlay.hidden = false;
    document.documentElement.classList.add('opt-drawer-open');
  }

  function openOptDrawer(id) {
    if (!optDef(id)) return;
    customDialogOpened('opt-drawer');
    S.optDetail = id;
    renderOptDrawer();
    var btn = $('#opt-drawer-close');
    if (btn) btn.focus();
  }

  function closeOptDrawer() {
    var id = S.optDetail;
    if (!id) return;
    S.optDetail = null;
    renderOptDrawer();
    customDialogClosed('opt-drawer');
    if (id) {
      var back = document.querySelector('[data-opt-details="' + id + '"]');
      if (back) back.focus();
    }
  }

  function renderOptimize() {
    var host = $('#opt-groups');
    if (!host || !S.optimize) return;
    if (!optCat(S.optCat)) S.optCat = OPT_CATS[0].id;
    renderOptCats();
    var cat = optCat(S.optCat);
    var ct = optText(cat);
    var title = $('#opt-main-title');
    var desc = $('#opt-main-desc');
    if (title) title.textContent = ct.title;
    if (desc) desc.textContent = ct.desc;
    var states = {};
    arr(S.optimize.tweaks).forEach(function (st) { states[st.id] = st; });
    var activeCount = 0;
    OPT_TWEAKS.forEach(function (def) { if (states[def.id] && states[def.id].active) activeCount++; });
    var progress = $('#opt-progress');
    if (progress) progress.textContent = t('optimize.applied', { n: activeCount, total: OPT_TWEAKS.length });
    var banner = $('#opt-banner');
    if (banner) {
      if (S.optimize.admin) { banner.hidden = true; banner.innerHTML = ''; }
      else {
        banner.hidden = false;
        banner.innerHTML = '<svg class="icon"><use href="#i-shield"/></svg><span>' + esc(t('optimize.adminBanner')) + '</span>';
      }
    }
    var items = OPT_TWEAKS.filter(function (def) { return def.cat === cat.id; });
    var entering = !!S.optAnimate;
    S.optAnimate = false;
    host.innerHTML = '<div class="opt-list' + (entering ? ' is-enter' : '') + '">' + items.map(function (def) { return optItemHtml(def, states[def.id] || {}); }).join('') + '</div>';
    var selectedIds = optSelectedIds();
    var batchCount = $('#opt-batch-count');
    if (batchCount) batchCount.textContent = t('optimize.batchCount', { n: selectedIds.length });
    var batchApply = $('#opt-batch-apply');
    if (batchApply) {
      batchApply.disabled = S.optBatchBusy || !selectedIds.length;
      batchApply.textContent = S.optBatchBusy ? t('optimize.batchBusy') : t('optimize.batchApply');
    }
    var batchClear = $('#opt-batch-clear');
    if (batchClear) batchClear.disabled = S.optBatchBusy || !selectedIds.length;
    var batchBar = $('#opt-batchbar');
    if (batchBar) batchBar.classList.toggle('has-selection', selectedIds.length > 0);
    var snapCount = $('#opt-snapshots-count');
    if (snapCount) snapCount.textContent = String(arr(S.snapshots).length);
    renderOptSnapshots();
    renderOptDrawer();
  }

  function toggleOptimizationSelection(id) {
    var def = optDef(id);
    var st = optState(id);
    if (!def || !st) return;
    if (st.active || st.available === false) return;
    if (def.admin && !(S.optimize && S.optimize.admin)) return;
    S.optSelected = S.optSelected || {};
    if (S.optSelected[id]) delete S.optSelected[id]; else S.optSelected[id] = true;
    renderOptimize();
  }

  function toggleOptimizationTweak(id) {
    var def = optDef(id);
    var st = optState(id);
    if (!def || !st || (S.optBusy && S.optBusy[id]) || S.optBatchBusy) return;
    var info = optActionInfo(def, st);
    if (info.action === 'select') { toggleOptimizationSelection(id); return; }
    if (info.action !== 'revert') return;
    S.optBusy = S.optBusy || {};
    S.optBusy[id] = true;
    renderOptimize();
    api('/api/optimize/revert', { method: 'POST', body: { id: id } }).then(function (res) {
      S.optBusy[id] = false;
      if (res && res.state) { S.optimize = res.state; S.snapshots = arr(res.state.snapshots); renderOptimize(); }
      else { S.optimize = null; return loadOptimize(true); }
      toast(t('optimize.revertedToast'), 'ok');
    }).catch(function (e) {
      S.optBusy[id] = false;
      var msg = String(e.message || e);
      if (msg === 'admin_required') msg = t('optimize.adminRequired');
      else if (msg === 'service_unavailable' || msg === 'ultimate_power_unavailable' || msg === 'powercfg_unavailable') msg = t('optimize.unavailable');
      toast(t('optimize.error', { msg: msg }), 'err');
      S.optimize = null;
      loadOptimize(true);
    });
  }

  function showRebootModal(bodyKey) {
    var modal = $('#opt-reboot-modal');
    if (!modal) return;
    if (modal.hidden) customDialogOpened('opt-reboot');
    var now = $('#opt-reboot-now');
    var later = $('#opt-reboot-later');
    var body = $('#opt-reboot-body');
    if (body) {
      body.setAttribute('data-i18n', bodyKey || 'optimize.rebootBody');
      body.textContent = t(bodyKey || 'optimize.rebootBody');
    }
    if (now) { now.disabled = false; now.textContent = t('optimize.rebootNow'); }
    if (later) later.disabled = false;
    modal.hidden = false;
    document.documentElement.classList.add('opt-reboot-open');
    if (later) later.focus();
  }

  function hideRebootModal() {
    var modal = $('#opt-reboot-modal');
    if (!modal) return;
    modal.hidden = true;
    document.documentElement.classList.remove('opt-reboot-open');
    customDialogClosed('opt-reboot');
  }

  function rebootComputer() {
    var btn = $('#opt-reboot-now');
    if (!btn || btn.disabled) return;
    var later = $('#opt-reboot-later');
    btn.disabled = true;
    btn.textContent = t('optimize.rebooting');
    if (later) later.disabled = true;
    api('/api/optimize/reboot', { method: 'POST', body: {} }).then(function (res) {
      if (!res || !res.ok) throw new Error((res && res.error) || 'reboot_failed');
    }).catch(function (e) {
      btn.disabled = false;
      btn.textContent = t('optimize.rebootNow');
      if (later) later.disabled = false;
      toast(t('optimize.error', { msg: String(e.message || e) }), 'err');
    });
  }

  function applyOptimizationSelection() {
    if (S.optBatchBusy) return;
    var ids = optSelectedIds();
    if (!ids.length) return;
    var hasRisk = ids.some(function (id) { var d = optDef(id); return d && d.risk; });
    if (hasRisk && !window.confirm(t('optimize.confirmBatch'))) return;
    S.optBatchBusy = true;
    renderOptimize();
    api('/api/optimize/apply-many', { method: 'POST', body: { ids: ids } }).then(function (res) {
      S.optBatchBusy = false;
      if (res && res.state) { S.optimize = res.state; S.snapshots = arr(res.state.snapshots); }
      var applied = arr(res && res.applied);
      var failed = arr(res && res.failed);
      applied.forEach(function (id) { if (S.optSelected) delete S.optSelected[id]; });
      if (!res || !res.state) { S.optimize = null; loadOptimize(true); }
      else { renderOptimize(); }
      if (applied.length) toast(t('optimize.batchDone', { n: applied.length }), 'ok');
      if (failed.length) {
        toast(t('optimize.batchFailed', { n: failed.length }), 'err');
        showOptFailures(failed, false);
      }
      if (applied.length && !failed.length) showRebootModal();
    }).catch(function (e) {
      S.optBatchBusy = false;
      toast(t('optimize.error', { msg: String(e.message || e) }), 'err');
      renderOptimize();
    });
  }

  function optSnapById(id) {
    var list = arr(S.snapshots);
    for (var i = 0; i < list.length; i++) if (String(list[i].id) === String(id)) return list[i];
    return null;
  }

  function optSnapDate(iso) {
    try {
      var d = new Date(iso);
      if (isNaN(d.getTime())) return String(iso || '');
      return d.toLocaleString(LANG === 'en' ? 'en-GB' : 'ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch (e) { return String(iso || ''); }
  }

  function optSnapPreview(snap) {
    var names = [];
    arr(snap && snap.active).forEach(function (id) { var d = optDef(id); if (d) names.push(optText(d).title); });
    if (!names.length) return '';
    if (names.length > 3) return names.slice(0, 3).join(' · ') + ' +' + (names.length - 3);
    return names.join(' · ');
  }

  function renderOptSnapshots() {
    var host = $('#opt-snap-list');
    if (!host) return;
    var list = arr(S.snapshots).slice().sort(function (a, b) { return String(b.createdAt || '').localeCompare(String(a.createdAt || '')); });
    if (!list.length) {
      host.innerHTML = '<div class="opt-snap-empty">' + esc(t('optimize.snapshotsEmpty')) + '</div>';
      return;
    }
    host.innerHTML = list.map(function (s) {
      var count = arr(s.active).length;
      var countText = count ? t('optimize.snapshotActive', { n: count }) : t('optimize.snapshotNoActive');
      var preview = optSnapPreview(s);
      return '<article class="opt-snap-item" data-snap-id="' + esc(String(s.id)) + '">' +
        '<div class="opt-snap-info"><h3>' + esc(String(s.name || '')) + '</h3>' +
        '<p class="opt-snap-meta">' + esc(optSnapDate(s.createdAt)) + ' · ' + esc(countText) + '</p>' +
        (preview ? '<p class="opt-snap-preview">' + esc(preview) + '</p>' : '') +
        '</div>' +
        '<div class="opt-snap-actions">' +
          '<button type="button" class="btn btn-sm" data-snap-restore="' + esc(String(s.id)) + '">' + esc(t('optimize.snapshotRestore')) + '</button>' +
          '<button type="button" class="btn btn-quiet btn-sm" data-snap-delete="' + esc(String(s.id)) + '">' + esc(t('optimize.snapshotDelete')) + '</button>' +
        '</div></article>';
    }).join('');
  }

  function openOptSnapshots() {
    var modal = $('#opt-snapshots-modal');
    if (!modal) return;
    if (modal.hidden) customDialogOpened('opt-snapshots');
    modal.hidden = false;
    document.documentElement.classList.add('opt-snapshots-open');
    renderOptSnapshots();
    var input = $('#opt-snap-name');
    if (input) input.focus();
    api('/api/optimize/snapshots').then(function (res) {
      S.snapshots = arr(res && res.snapshots);
      renderOptSnapshots();
      var count = $('#opt-snapshots-count');
      if (count) count.textContent = String(S.snapshots.length);
    }).catch(function () { });
  }

  function closeOptSnapshots() {
    var modal = $('#opt-snapshots-modal');
    if (!modal) return;
    modal.hidden = true;
    document.documentElement.classList.remove('opt-snapshots-open');
    customDialogClosed('opt-snapshots');
  }

  function createOptimizationSnapshot(ev) {
    if (ev) ev.preventDefault();
    if (S.optSnapBusy) return;
    var input = $('#opt-snap-name');
    var name = input ? input.value.trim() : '';
    if (!name) {
      var when = new Date().toLocaleString(LANG === 'en' ? 'en-GB' : 'ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
      name = t('optimize.snapshotDefaultName', { date: when });
    }
    S.optSnapBusy = true;
    var btn = $('#opt-snap-create');
    if (btn) btn.disabled = true;
    api('/api/optimize/snapshots/create', { method: 'POST', body: { name: name } }).then(function (res) {
      S.optSnapBusy = false;
      if (btn) btn.disabled = false;
      S.snapshots = arr(res.snapshots);
      if (S.optimize) S.optimize.snapshots = S.snapshots;
      if (input) input.value = '';
      renderOptSnapshots();
      var count = $('#opt-snapshots-count');
      if (count) count.textContent = String(S.snapshots.length);
      toast(t('optimize.snapshotCreated'), 'ok');
    }).catch(function (e) {
      S.optSnapBusy = false;
      if (btn) btn.disabled = false;
      toast(t('optimize.error', { msg: String(e.message || e) }), 'err');
    });
  }

  function restoreOptimizationSnapshot(id) {
    if (S.optSnapBusy) return;
    var snap = optSnapById(id);
    if (!snap) return;
    if (!window.confirm(t('optimize.snapshotRestoreConfirm', { name: String(snap.name || '') }))) return;
    S.optSnapBusy = true;
    api('/api/optimize/snapshots/restore', { method: 'POST', body: { id: String(id) } }).then(function (res) {
      S.optSnapBusy = false;
      if (res && res.state) {
        S.optimize = res.state;
        S.snapshots = arr(res.state.snapshots);
      } else {
        S.optimize = null;
        return loadOptimize(true);
      }
      S.optSelected = {};
      renderOptimize();
      closeOptSnapshots();
      var changed = arr(res.applied).length + arr(res.reverted).length;
      var failed = arr(res.failed);
      if (changed) toast(t('optimize.snapshotRestored', { n: changed }), 'ok');
      else if (!failed.length) toast(t('optimize.snapshotUnchanged'), 'info');
      if (failed.length) {
        toast(t('optimize.snapshotFailed', { n: failed.length }), 'err');
        showOptFailures(failed, true);
      }
      if (changed && !failed.length) showRebootModal('optimize.snapshotRebootBody');
    }).catch(function (e) {
      S.optSnapBusy = false;
      toast(t('optimize.error', { msg: String(e.message || e) }), 'err');
    });
  }

  function deleteOptimizationSnapshot(id) {
    if (S.optSnapBusy) return;
    var snap = optSnapById(id);
    if (!snap) return;
    if (!window.confirm(t('optimize.snapshotDeleteConfirm', { name: String(snap.name || '') }))) return;
    S.optSnapBusy = true;
    api('/api/optimize/snapshots/delete', { method: 'POST', body: { id: String(id) } }).then(function (res) {
      S.optSnapBusy = false;
      S.snapshots = arr(res.snapshots);
      if (S.optimize) S.optimize.snapshots = S.snapshots;
      renderOptSnapshots();
      var count = $('#opt-snapshots-count');
      if (count) count.textContent = String(S.snapshots.length);
      toast(t('optimize.snapshotDeleted'), 'ok');
    }).catch(function (e) {
      S.optSnapBusy = false;
      toast(t('optimize.error', { msg: String(e.message || e) }), 'err');
    });
  }

  function optErrorText(err) {
    var code = String((err && err.error) || '');
    var detail = (err && err.detail) ? String(err.detail) : '';
    var keys = {
      admin_required: 'optimize.errAdmin',
      access_denied: 'optimize.errAccessDenied',
      service_unavailable: 'optimize.errServiceUnavailable',
      ultimate_power_unavailable: 'optimize.errPowerPlan',
      powercfg_unavailable: 'optimize.errPowerPlan',
      backup_failed: 'optimize.errBackup',
      no_backup: 'optimize.errNoBackup'
    };
    var base = keys[code] ? t(keys[code]) : '';
    if (!base) base = detail || t('optimize.errUnknown');
    else if (detail && detail !== base) base += ' (' + detail + ')';
    return base;
  }

  function showOptFailures(failed, restore) {
    var modal = $('#opt-fail-modal');
    if (!modal) return;
    if (modal.hidden) customDialogOpened('opt-fail');
    var titleKey = restore ? 'optimize.failRestoreTitle' : 'optimize.failTitle';
    var leadKey = restore ? 'optimize.failRestoreLead' : 'optimize.failLead';
    var title = $('#opt-fail-title');
    if (title) { title.setAttribute('data-i18n', titleKey); title.textContent = t(titleKey); }
    var lead = $('#opt-fail-lead');
    if (lead) { lead.setAttribute('data-i18n', leadKey); lead.textContent = t(leadKey); }
    var list = $('#opt-fail-list');
    if (list) {
      list.innerHTML = arr(failed).map(function (f) {
        var def = optDef(f && f.id);
        var name = def ? optText(def).title : String((f && f.id) || '');
        return '<div class="opt-fail-item"><h3>' + esc(name) + '</h3><p>' + esc(optErrorText(f)) + '</p></div>';
      }).join('');
    }
    modal.hidden = false;
    document.documentElement.classList.add('opt-fail-open');
    var close = $('#opt-fail-close');
    if (close) close.focus();
  }

  function hideOptFailures() {
    var modal = $('#opt-fail-modal');
    if (!modal) return;
    modal.hidden = true;
    document.documentElement.classList.remove('opt-fail-open');
    customDialogClosed('opt-fail');
  }

  /* ---------------- novice optimization questionnaire ---------------- */
  function openOptimizationChooser() {
    if (S.modalOpen) return Promise.resolve(null);
    var noviceCard =
      '<button type="button" class="opt-mode-card is-novice" data-act="0">' +
        '<span class="opt-mode-aura" aria-hidden="true"></span>' +
        '<span class="opt-mode-top">' +
          '<span class="opt-mode-icon"><svg class="icon"><use href="#i-spark"/></svg></span>' +
          '<span class="opt-mode-badge">' + esc(t('quiz.recommended')) + '</span>' +
        '</span>' +
        '<span class="opt-mode-name">' + esc(t('quiz.novice')) + '</span>' +
        '<span class="opt-mode-desc">' + esc(t('quiz.noviceDesc')) + '</span>' +
        '<span class="opt-mode-meta"><svg class="icon"><use href="#i-clock"/></svg>' +
          esc(t('quiz.noviceMeta', { n: OPT_QUIZ.length })) + '</span>' +
        '<span class="opt-mode-go">' + esc(t('quiz.noviceCta')) +
          '<svg class="icon"><use href="#i-chevron-right"/></svg></span>' +
      '</button>';
    var expertCard =
      '<button type="button" class="opt-mode-card is-expert" data-act="1">' +
        '<span class="opt-mode-aura" aria-hidden="true"></span>' +
        '<span class="opt-mode-top">' +
          '<span class="opt-mode-icon"><svg class="icon"><use href="#i-sliders"/></svg></span>' +
          '<span class="opt-mode-kicker">' + esc(t('quiz.expertKicker')) + '</span>' +
        '</span>' +
        '<span class="opt-mode-name">' + esc(t('quiz.expert')) + '</span>' +
        '<span class="opt-mode-desc">' + esc(t('quiz.expertDesc')) + '</span>' +
        '<span class="opt-mode-meta"><svg class="icon"><use href="#i-layers"/></svg>' +
          esc(t('quiz.expertMeta', { n: OPT_TWEAKS.length })) + '</span>' +
        '<span class="opt-mode-go">' + esc(t('quiz.expertCta')) +
          '<svg class="icon"><use href="#i-chevron-right"/></svg></span>' +
      '</button>';
    var body =
      '<div class="opt-mode-lead">' +
        '<span class="opt-mode-eyebrow">' + esc(t('quiz.eyebrow')) + '</span>' +
        '<p>' + esc(t('quiz.chooseBody')) + '</p>' +
      '</div>' +
      '<div class="opt-mode-grid">' + noviceCard + expertCard + '</div>' +
      '<div class="opt-mode-trust">' +
        '<svg class="icon"><use href="#i-shield-check"/></svg>' +
        '<span>' + esc(t('quiz.trust')) + '</span>' +
      '</div>';
    return openModal({
      title: t('quiz.chooseTitle'),
      body: body,
      icon: 'i-bolt',
      accent: true,
      className: 'opt-mode-modal',
      actions: [
        { label: t('quiz.novice'), kind: 'primary', value: 'novice' },
        { label: t('quiz.expert'), kind: 'quiet', value: 'expert' },
        { label: t('btn.cancel'), kind: 'quiet', value: false }
      ]
    }).then(function (choice) {
      if (choice === 'expert') { setView('optimize'); return null; }
      if (choice === 'novice') {
        return loadOptimize(true).then(function () { return quizAsk(0, {}); });
      }
      return null;
    });
  }

  function quizAsk(index, answers) {
    if (index >= OPT_QUIZ.length) return quizConfirm(answers);
    if (S.modalOpen) return Promise.resolve(null);
    var q = OPT_QUIZ[index];
    var loc = (LANG === 'en' ? q.en : q.ru) || q.ru;
    var total = OPT_QUIZ.length;
    var pad2 = function (n) { return (n < 10 ? '0' : '') + n; };
    var segs = '';
    for (var si = 0; si < total; si++) {
      segs += '<span class="quiz-seg' + (si < index ? ' is-done' : (si === index ? ' is-current' : '')) + '"></span>';
    }
    var body = '<div class="quiz-shell">' +
      '<div class="quiz-top">' +
        '<span class="quiz-eyebrow">' + esc(t('quiz.eyebrow')) + '</span>' +
        '<span class="quiz-count"><b>' + pad2(index + 1) + '</b><span>/ ' + pad2(total) + '</span></span>' +
      '</div>' +
      '<div class="quiz-progressbar" role="progressbar" aria-label="' + esc(t('quiz.stepTitle', { n: index + 1, total: total })) + '" aria-valuemin="1" aria-valuemax="' + total + '" aria-valuenow="' + (index + 1) + '">' + segs + '</div>' +
      '<div class="quiz-stage">' +
        '<span class="quiz-stage-icon"><svg class="icon"><use href="#' + (q.icon || 'i-spark') + '"/></svg></span>' +
        '<h3 class="quiz-question">' + esc(loc.question) + '</h3>' +
        '<p class="quiz-hint">' + esc(loc.hint) + '</p>' +
      '</div>' +
      '<p class="quiz-footnote"><svg class="icon"><use href="#i-' + (index > 0 ? 'chevron-left' : 'shield-check') + '"/></svg>' +
        esc(index > 0 ? t('quiz.backHint') : t('quiz.trust')) + '</p>' +
    '</div>';
    var actions = [];
    if (index > 0) actions.push({ label: t('quiz.back'), kind: 'quiet', value: 'back' });
    actions.push({ label: t('quiz.yes'), kind: 'primary', value: true });
    actions.push({ label: t('quiz.no'), kind: 'quiet', value: false });
    return openModal({ title: t('quiz.title'), body: body, icon: 'i-spark', accent: true, className: 'quiz-modal', actions: actions })
      .then(function (answer) {
        if (answer === 'back' && index > 0) return quizAsk(index - 1, answers);
        if (answer === true || answer === false) {
          answers[q.id] = answer;
          return quizAsk(index + 1, answers);
        }
        return null;
      });
  }

  function quizWantedIds(answers) {
    var wanted = {};
    OPT_QUIZ.forEach(function (q) {
      var answer = answers[q.id];
      var ids = answer === true ? q.yes : (answer === false ? q.no : []);
      arr(ids).forEach(function (id) { wanted[id] = true; });
    });
    return Object.keys(wanted).filter(function (id) {
      var def = optDef(id);
      var st = optState(id);
      if (!def || !st || st.active || st.available === false) return false;
      if (def.admin && !(S.optimize && S.optimize.admin)) return false;
      return true;
    });
  }

  function quizConfirm(answers) {
    if (S.modalOpen) return Promise.resolve(null);
    var ids = quizWantedIds(answers);
    if (!ids.length) {
      return openModal({
        title: t('quiz.confirmTitle'),
        body: '<div class="quiz-empty"><span class="quiz-empty-icon"><svg class="icon"><use href="#i-check"/></svg></span><p>' + esc(t('quiz.confirmNone')) + '</p></div>',
        icon: 'i-check',
        accent: true,
        className: 'quiz-confirm-modal',
        actions: [{ label: t('btn.close'), kind: 'primary', value: true }]
      });
    }
    var changes = ids.map(function (id) {
      var def = optDef(id);
      var cat = optCat(def.cat);
      var catName = cat ? optText(cat).title : '';
      return '<div class="quiz-change">' +
        '<span class="quiz-change-mark"><svg class="icon"><use href="#i-check"/></svg></span>' +
        '<span class="quiz-change-copy"><b>' + esc(optText(def).title) + '</b>' +
          (catName ? '<span>' + esc(catName) + '</span>' : '') + '</span></div>';
    }).join('');
    var body = '<div class="quiz-confirm-summary">' +
        '<span class="quiz-confirm-icon"><svg class="icon"><use href="#i-shield-check"/></svg></span>' +
        '<div><p class="quiz-confirm-lead">' + esc(t('quiz.confirmBody', { n: ids.length })) + '</p>' +
        '<p class="quiz-hint">' + esc(t('quiz.confirmHint')) + '</p></div>' +
      '</div>' +
      '<div class="quiz-changes-head"><span>' + esc(t('quiz.changesLabel')) + '</span><span class="quiz-changes-count">' + ids.length + '</span></div>' +
      '<div class="quiz-changes">' + changes + '</div>';
    return openModal({
      title: t('quiz.confirmTitle'),
      body: body,
      icon: 'i-shield-check',
      accent: true,
      className: 'quiz-confirm-modal',
      actions: [
        { label: t('btn.cancel'), kind: 'quiet', value: false },
        { label: t('quiz.confirmBtn'), kind: 'primary', value: true }
      ]
    }).then(function (answer) {
      if (answer !== true) return null;
      S.optSelected = {};
      ids.forEach(function (id) { S.optSelected[id] = true; });
      setView('optimize');
      applyOptimizationSelection();
      return null;
    });
  }

  function bindOptimizeEvents() {
    var view = document.querySelector('.view[data-view="optimize"]');
    if (!view) return;
    function onClick(e) {
      var closest = e.target.closest ? e.target.closest.bind(e.target) : null;
      if (!closest) return;
      var cat = closest('[data-opt-cat]');
      if (cat) { S.optCat = cat.getAttribute('data-opt-cat'); S.optAnimate = true; renderOptimize(); return; }
      var details = closest('[data-opt-details]');
      if (details) { openOptDrawer(details.getAttribute('data-opt-details')); return; }
      if (closest('#opt-drawer-close')) { closeOptDrawer(); return; }
      var action = closest('[data-opt-action], [data-opt-toggle]');
      if (action && !action.disabled) {
        var id = action.getAttribute('data-opt-action') || action.getAttribute('data-opt-toggle');
        toggleOptimizationTweak(id);
        return;
      }
      if (e.target && e.target.id === 'opt-overlay') closeOptDrawer();
    }
    view.addEventListener('click', onClick);
    var overlay = $('#opt-overlay');
    if (overlay) overlay.addEventListener('click', onClick);
    var applyBtn = $('#opt-batch-apply');
    if (applyBtn) applyBtn.addEventListener('click', applyOptimizationSelection);
    var clearBtn = $('#opt-batch-clear');
    if (clearBtn) clearBtn.addEventListener('click', function () {
      if (S.optBatchBusy) return;
      S.optSelected = {};
      renderOptimize();
    });
    var later = $('#opt-reboot-later');
    if (later) later.addEventListener('click', hideRebootModal);
    var now = $('#opt-reboot-now');
    if (now) now.addEventListener('click', rebootComputer);
    var rebootModal = $('#opt-reboot-modal');
    if (rebootModal) rebootModal.addEventListener('click', function (e) {
      if (e.target === rebootModal) hideRebootModal();
    });
    var failClose = $('#opt-fail-close');
    if (failClose) failClose.addEventListener('click', hideOptFailures);
    var failModal = $('#opt-fail-modal');
    if (failModal) failModal.addEventListener('click', function (e) {
      if (e.target === failModal) hideOptFailures();
    });
    var snapshotsOpen = $('#opt-snapshots-open');
    if (snapshotsOpen) snapshotsOpen.addEventListener('click', openOptSnapshots);
    var snapshotsClose = $('#opt-snapshots-close');
    if (snapshotsClose) snapshotsClose.addEventListener('click', closeOptSnapshots);
    var snapshotsModal = $('#opt-snapshots-modal');
    if (snapshotsModal) snapshotsModal.addEventListener('click', function (e) {
      if (e.target === snapshotsModal) closeOptSnapshots();
    });
    var snapCreateForm = $('#opt-snap-create-form');
    if (snapCreateForm) snapCreateForm.addEventListener('submit', createOptimizationSnapshot);
    var snapList = $('#opt-snap-list');
    if (snapList) snapList.addEventListener('click', function (e) {
      var restore = e.target.closest ? e.target.closest('[data-snap-restore]') : null;
      if (restore) { restoreOptimizationSnapshot(restore.getAttribute('data-snap-restore')); return; }
      var del = e.target.closest ? e.target.closest('[data-snap-delete]') : null;
      if (del) deleteOptimizationSnapshot(del.getAttribute('data-snap-delete'));
    });
    document.addEventListener('keydown', function (e) {
      var failModal = $('#opt-fail-modal');
      var snapModal = $('#opt-snapshots-modal');
      var modal = $('#opt-reboot-modal');
      var activeDialog = null;
      if (failModal && !failModal.hidden) activeDialog = failModal;
      else if (snapModal && !snapModal.hidden) activeDialog = snapModal;
      else if (modal && !modal.hidden) activeDialog = modal;
      else if (S.optDetail && S.view === 'optimize') activeDialog = $('#opt-overlay');
      if (e.key === 'Escape') {
        if (failModal && !failModal.hidden) { hideOptFailures(); return; }
        if (snapModal && !snapModal.hidden) { closeOptSnapshots(); return; }
        if (modal && !modal.hidden) { hideRebootModal(); return; }
        if (S.optDetail && S.view === 'optimize') closeOptDrawer();
      }
      if (e.key === 'Tab' && activeDialog) trapFocus(e, activeDialog);
    });
  }

  /* ---------------- rendering: list ---------------- */

  function visibleTargets() {
    var q = S.q.trim().toLowerCase();
    var list = S.targets.filter(function (tg) {
      if (S.group && tg.group !== S.group) return false;
      if (!q) return true;
      var hay = (tg.name + ' ' + tg.groupName + ' ' + tg.id).toLowerCase();
      return hay.indexOf(q) >= 0;
    });
    if (S.sort === 'sizeDesc') {
      list.sort(function (a, b) { return (Number(S.sizes[b.id]) || 0) - (Number(S.sizes[a.id]) || 0); });
    } else if (S.sort === 'sizeAsc') {
      list.sort(function (a, b) { return (Number(S.sizes[a.id]) || 0) - (Number(S.sizes[b.id]) || 0); });
    } else if (S.sort === 'name') {
      list.sort(function (a, b) { return String(a.name).localeCompare(String(b.name), LANG); });
    } else {
      list.sort(function (a, b) {
        var ra = groupRank(a.group), rb = groupRank(b.group);
        if (ra !== rb) return ra - rb;
        return (Number(S.sizes[b.id]) || 0) - (Number(S.sizes[a.id]) || 0);
      });
    }
    return list;
  }

  function rowHtml(tg, maxSize) {
    var hasSize = Object.prototype.hasOwnProperty.call(S.sizes, tg.id);
    var size = hasSize ? Math.max(0, Number(S.sizes[tg.id]) || 0) : 0;
    var on = S.selected.has(tg.id);
    var risk = Number(tg.risk) >= 1;
    var color = groupColor(tg.group);
    var share = hasSize && size > 0 && maxSize > 0 ? Math.max(3, Math.round(size / maxSize * 100)) : 0;
    return '<div class="row' + (on ? ' is-selected' : '') + '" role="listitem" data-id="' + esc(tg.id) + '">' +
      '<button class="row-check" role="checkbox" aria-checked="' + (on ? 'true' : 'false') + '" aria-label="' + esc(tg.name) + '" data-check="' + esc(tg.id) + '">' +
      '<svg class="icon"><use href="#i-check"/></svg></button>' +
      '<div class="row-main">' +
      '<span class="row-name" title="' + esc(tg.name) + '">' + esc(tg.name) + '</span>' +
      '<span class="row-sub"><span class="rs-dot" style="background:' + color + '"></span><span class="rs-group">' + esc(tg.groupName) + '</span>' +
      (risk ? '<span class="badge is-risk">' + esc(t('risk.badge')) + '</span>' : '') +
      '</span>' +
      (share > 0 ? '<span class="row-meter" aria-hidden="true"><span style="width:' + share + '%;background:' + color + '"></span></span>' : '') +
      '</div>' +
      '<span class="row-size nums' + (size > 0 ? '' : ' is-zero') + '"' + (hasSize ? '' : ' title="' + esc(t('row.unknownHint')) + '"') + '>' + (hasSize ? esc(fmtBytes(size)) : esc(t('row.unknown'))) + '</span>' +
      '<button class="row-open" data-open="' + esc(tg.id) + '" title="' + esc(t('row.open')) + '" aria-label="' + esc(t('row.open')) + '">' +
      '<svg class="icon"><use href="#i-folder"/></svg></button>' +
      '</div>';
  }

  function renderList() {
    var host = $('#list');
    var empty = $('#list-empty');
    if (!host) return;
    var list = visibleTargets();
    var maxSize = 0;
    list.forEach(function (tg) { var b = Number(S.sizes[tg.id]) || 0; if (b > maxSize) maxSize = b; });

    if (!list.length) {
      host.innerHTML = '';
      if (empty) {
        empty.hidden = false;
        var title = $('#empty-title');
        var desc = $('#empty-desc');
        if (title) title.textContent = t('list.emptyTitle');
        if (desc) desc.textContent = t('list.emptyDesc');
      }
      return;
    }
    if (empty) empty.hidden = true;

    var html = '';
    if (S.sort === 'group') {
      var groups = new Map();
      list.forEach(function (tg) {
        if (!groups.has(tg.group)) groups.set(tg.group, []);
        groups.get(tg.group).push(tg);
      });
      Array.from(groups.keys()).sort(function (a, b) { return groupRank(a) - groupRank(b); }).forEach(function (g) {
        var items = groups.get(g);
        var sum = items.reduce(function (a, tg) { return a + (Number(S.sizes[tg.id]) || 0); }, 0);
        html += '<div class="group-head">' +
          '<span class="gh-dot" style="background:' + groupColor(g) + '"></span>' +
          '<span class="gh-name">' + esc(items[0].groupName) + '</span>' +
          '<span class="gh-count">' + esc(fmtBytes(sum)) + '</span>' +
          '</div>';
        html += items.map(function (tg) { return rowHtml(tg, maxSize); }).join('');
      });
    } else {
      html = list.map(function (tg) { return rowHtml(tg, maxSize); }).join('');
    }

    // Вход анимируем только при первом рендере (не при каждом вводе поиска/пересортировке)
    var firstRender = !host.querySelector('.row, .group-head');
    host.innerHTML = html;

    if (firstRender) {
      var rows = host.querySelectorAll('.row, .group-head');
      rows.forEach(function (el, i) {
        el.style.setProperty('--appear-delay', (Math.min(i, 12) * 25) + 'ms');
        el.classList.add('appear');
      });
    }
  }

  /* ---------------- rendering: logs & about ---------------- */
  function fmtUptime(sec) {
    var s = Number(sec) || 0;
    var d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
    var dWord = t('unit.day'), hWord = t('unit.hour'), mWord = t('unit.min');
    if (d > 0) return d + ' ' + dWord + ' ' + h + ' ' + hWord;
    if (h > 0) return h + ' ' + hWord + ' ' + m + ' ' + mWord;
    return m + ' ' + mWord;
  }

  function loadLogs(force) {
    var box = $('#logs-box');
    if (!box) return Promise.resolve();
    if (S.logs && !force) { renderLogs(); return Promise.resolve(); }
    box.innerHTML = '<p class="muted">' + esc(t('tool.running')) + '</p>';
    return api('/api/logs').then(function (d) {
      S.logs = d;
      renderLogs();
    }).catch(function (e) {
      box.innerHTML = '<div class="problem"><svg class="icon"><use href="#i-alert"/></svg><span>' +
        esc(e.message || String(e)) + '</span></div>';
    });
  }

  function logKind(line) {
    var s = String(line);
    var bracket = s.match(/\[([^\]]+)\]/);
    var tag = bracket ? bracket[1].toLowerCase() : '';
    if (/error|ошибка|fail|err/.test(tag)) return 'err';
    if (/warn|предупр/.test(tag)) return 'warn';
    if (/info|инфо/.test(tag)) return 'info';
    if (/error|ошибка|fail/i.test(s)) return 'err';
    if (/warn|предупр/i.test(s)) return 'warn';
    return 'info';
  }

  function visibleLogLines() {
    var q = String(S.logQ || '').trim().toLowerCase();
    var level = S.logLevel || 'all';
    return arr(S.logs && S.logs.lines).filter(function (l) {
      var s = String(l).replace(/^\uFEFF/, '');
      return (level === 'all' || logKind(s) === level) && (!q || s.toLowerCase().indexOf(q) >= 0);
    });
  }

  function renderLogs() {
    var box = $('#logs-box');
    var d = S.logs;
    if (!box || !d) return;
    var all = arr(d.lines);
    if (!all.length) {
      box.innerHTML = '<p class="muted">' + esc(t('logs.empty')) + '</p>';
      return;
    }
    var lines = visibleLogLines();
    var name = (d.file || '').split('\\').pop();
    var meta = name + ' · ' + t('logs.total', { n: all.length }) + ' · ' + t('logs.lines', { shown: lines.length, total: all.length });
    box.innerHTML = '<div class="log-meta">' + esc(meta) + '</div>' + (lines.length
      ? '<div class="log-list">' + lines.map(function (l) {
        var s = String(l).replace(/^\uFEFF/, '');
        return '<div class="log-line is-' + logKind(s) + '">' + esc(s) + '</div>';
      }).join('') + '</div>'
      : '<p class="muted">' + esc(t('logs.noMatch')) + '</p>');
  }

  function copyVisibleLogs() {
    var text = visibleLogLines().join('\r\n');
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      var ok = false; try { ok = document.execCommand('copy'); } catch (e) { }
      ta.remove();
      return ok;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { toast(t('logs.copied'), 'ok'); })
        .catch(function () { var ok = fallback(); toast(t(ok ? 'logs.copied' : 'logs.copyFailed'), ok ? 'ok' : 'err'); });
    }
    var ok = fallback();
    toast(t(ok ? 'logs.copied' : 'logs.copyFailed'), ok ? 'ok' : 'err');
    return Promise.resolve();
  }

  /* ---------------- uninstall programs ---------------- */
  function programById(id) {
    return (S.programsById && S.programsById[id]) ? S.programsById[id] : null;
  }

  function programStatusText(status, result) {
    var key = 'uninstall.status.' + String(status || 'error');
    var label = t(key);
    if (label === key) label = t('uninstall.status.error');
    if (status === 'error' && result && result.exitCode != null && Number(result.exitCode) >= 0) {
      label += ' (' + result.exitCode + ')';
    }
    return label;
  }

  function visiblePrograms() {
    var q = String(S.programQ || '').trim().toLowerCase();
    if (!q) return S.programs.slice();
    return S.programs.filter(function (p) {
      var hay = [p.name, p.publisher, p.version].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }

  function programRowHtml(p) {
    var on = S.programSelected.has(p.id);
    var size = Number(p.sizeBytes) || 0;
    var sub = [p.publisher, p.version].filter(Boolean).join(' · ');
    return '<div class="row program-row' + (on ? ' is-selected' : '') + '" role="listitem" data-program-id="' + esc(p.id) + '">' +
      '<button class="row-check" type="button" role="checkbox" aria-checked="' + (on ? 'true' : 'false') + '" aria-label="' + esc(p.name) + '" data-program-check="' + esc(p.id) + '"><svg class="icon"><use href="#i-check"/></svg></button>' +
      '<div class="row-main"><span class="row-name" title="' + esc(p.name) + '">' + esc(p.name) + '</span>' +
      (sub ? '<span class="row-sub"><span class="rs-group">' + esc(sub) + '</span></span>' : '') + '</div>' +
      '<span class="row-size nums' + (size > 0 ? '' : ' is-zero') + '">' + (size > 0 ? esc(fmtBytes(size)) : '—') + '</span>' +
      '</div>';
  }

  function renderPrograms(keepScroll) {
    var host = $('#program-list');
    if (!host) return;
    var scrollTop = keepScroll ? host.scrollTop : 0;
    if (S.programsLoading && !S.programsLoaded) {
      host.innerHTML = '<p class="muted program-empty">' + esc(t('uninstall.loading')) + '</p>';
      updateProgramsControls();
      return;
    }
    if (S.programsError && !S.programsLoaded) {
      host.innerHTML = '<div class="problem"><svg class="icon"><use href="#i-alert"/></svg><span>' + esc(S.programsError) + '</span></div>';
      var errorCount = $('#program-count');
      if (errorCount) errorCount.textContent = '';
      updateProgramsControls();
      return;
    }
    var list = visiblePrograms();
    host.innerHTML = list.length ? list.map(programRowHtml).join('') : '<p class="muted program-empty">' + esc(t('uninstall.empty')) + '</p>';
    if (keepScroll) host.scrollTop = scrollTop;
    var count = $('#program-count');
    if (count) count.textContent = t('uninstall.count', { n: S.programs.length });
    updateProgramsControls();
  }

  function updateProgramsControls() {
    var selected = Array.from(S.programSelected).map(function (id) { return programById(id); }).filter(Boolean);
    var btn = $('#btn-uninstall');
    if (btn) {
      btn.disabled = !selected.length || S.busy || S.programsLoading;
      var label = btn.querySelector('span');
      if (label) label.textContent = selected.length ? t('uninstall.removeCount', { n: selected.length }) : t('uninstall.remove');
    }
    var busy = S.busy || S.programsLoading;
    ['#programs-refresh', '#programs-all', '#programs-clear'].forEach(function (sel) {
      var el = $(sel);
      if (el) el.disabled = busy;
    });
    var queue = $('#program-queue');
    if (queue) {
      if (!selected.length) {
        queue.innerHTML = '<span class="queue-label">' + esc(t('uninstall.queue')) + '</span>' + esc(t('uninstall.queueEmpty'));
      } else {
        var names = selected.slice(0, 8).map(function (p, i) { return (i + 1) + '. ' + p.name; }).join(' · ');
        if (selected.length > 8) names += ' … +' + (selected.length - 8);
        queue.innerHTML = '<span class="queue-label">' + esc(t('uninstall.queue')) + '</span>' + esc(names);
      }
    }
  }

  var programLoadSeq = 0;

  function loadPrograms(force) {
    if (S.programsLoading && !force) {
      if (S.view === 'uninstall') renderPrograms();
      return Promise.resolve();
    }
    if (S.programsLoaded && !force) {
      if (S.view === 'uninstall') renderPrograms();
      return Promise.resolve();
    }
    var seq = ++programLoadSeq;
    S.programsLoading = true;
    S.programsError = '';
    if (S.view === 'uninstall') renderPrograms();
    return runJob('programs', {}, function (st) {
      if (seq === programLoadSeq && S.view === 'uninstall') setStatus(t('uninstall.loading'), true);
    }, 60000).then(function (st) {
      if (seq !== programLoadSeq) return S.programs;
      S.programsLoading = false;
      S.programs = arr(st.result).map(function (p) {
        return {
          id: String(p.id || ''),
          name: String(p.name || ''),
          publisher: String(p.publisher || ''),
          version: String(p.version || ''),
          sizeBytes: Number(p.sizeBytes) || 0
        };
      }).filter(function (p) { return p.id && p.name; });
      S.programsById = {};
      S.programs.forEach(function (p) { S.programsById[p.id] = p; });
      Array.from(S.programSelected).forEach(function (id) { if (!S.programsById[id]) S.programSelected.delete(id); });
      S.programsLoaded = true;
      S.programsError = '';
      if (!S.busy) setStatus(t('status.ready'), false);
      if (S.view === 'uninstall') renderPrograms();
      return S.programs;
    }).catch(function (e) {
      if (seq !== programLoadSeq) return;
      S.programsLoading = false;
      if (!S.busy) setStatus(t('status.ready'), false);
      if (!S.programsLoaded) S.programsError = e.message || String(e);
      if (S.view === 'uninstall') renderPrograms();
      toast(t('toast.error', { msg: e.message || String(e) }), 'err');
    });
  }

  function toggleProgram(id) {
    if (S.programsLoading || !programById(id)) return;
    if (S.programSelected.has(id)) S.programSelected.delete(id); else S.programSelected.add(id);
    renderPrograms(true);
  }

  function selectVisiblePrograms() {
    if (S.programsLoading) return;
    visiblePrograms().forEach(function (p) { S.programSelected.add(p.id); });
    renderPrograms(true);
  }

  function clearProgramSelection() {
    if (S.programsLoading) return;
    S.programSelected.clear();
    renderPrograms(true);
  }

  function showUninstallResult(results) {
    var total = results.length;
    var ok = results.filter(function (r) { return r.status === 'ok'; }).length;
    var body = '<p>' + esc(t('uninstall.resultSummary', { ok: ok, total: total })) + '</p>';
    if (total) {
      body += '<div class="program-result-list">' + results.map(function (r) {
        return '<div class="program-result"><b>' + esc(r.name || r.id || '') + '</b><span>' + esc(programStatusText(r.status, r)) + '</span></div>';
      }).join('') + '</div>';
    }
    return openModal({
      title: t('uninstall.resultTitle'),
      body: body,
      icon: ok === total ? 'i-check' : 'i-alert',
      accent: ok === total,
      actions: [{ label: t('btn.close'), kind: 'primary', value: true }]
    });
  }

  function uninstallSelected() {
    if (S.busy || S.modalOpen || S.programsLoading) return;
    var ids = Array.from(S.programSelected).filter(function (id) { return !!programById(id); });
    if (!ids.length) return;
    var lines = ids.slice(0, 24).map(function (id, i) {
      return '<div>' + (i + 1) + '. ' + esc(programById(id).name) + '</div>';
    }).join('');
    if (ids.length > 24) lines += '<div>…</div>';
    openModal({
      title: t('uninstall.confirmTitle'),
      body: '<p>' + esc(t('uninstall.confirmBody', { n: ids.length })) + '</p><div class="modal-list">' + lines + '</div>',
      icon: 'i-alert',
      danger: true,
      actions: [
        { label: t('btn.cancel'), kind: 'quiet', value: false },
        { label: t('uninstall.confirmBtn'), kind: 'primary', value: true }
      ]
    }).then(function (r) {
      if (r === true) return runUninstall(ids);
    });
  }

  function runUninstall(ids) {
    if (S.busy) return Promise.resolve();
    setBusy(true, t('uninstall.runningShort'));
    setStatus(t('uninstall.starting'), true, 'percent');
    setProgress(0);
    return runJob('uninstall', { ids: ids }, function (st) {
      var total = Number(st.total) || ids.length;
      var done = Number(st.done) || 0;
      if (total > 0) setProgress(done / total);
      if (st.current) setStatus(t('uninstall.running', { name: st.current }), true, 'percent');
    }, 5400000).then(function (st) {
      var results = arr(st.result);
      setProgress(null);
      setBusy(false);
      S.programSelected.clear();
      setStatus(t('uninstall.done'), false);
      return loadPrograms(true).then(function () {
        return showUninstallResult(results);
      });
    }).catch(function (e) {
      setProgress(null);
      setBusy(false);
      setStatus(t('toast.error', { msg: e.message || String(e) }), false);
      toast(t('toast.error', { msg: e.message || String(e) }), 'err');
      updateProgramsControls();
    });
  }

  function loadAbout(force) {
    if (S.about && !force) { renderAbout(); return Promise.resolve(); }
    var grid = $('#about-grid');
    if (grid) grid.innerHTML = '<p class="muted">' + esc(t('tool.running')) + '</p>';
    return api('/api/about').then(function (d) {
      S.about = d;
      renderAbout();
    }).catch(function () { });
  }

  function renderAbout() {
    var grid = $('#about-grid');
    var diag = $('#about-diag-grid');
    var hk = $('#hotkey-list');
    var a = S.about;
    function factHtml(f) {
      var label = esc(f[0]);
      var val = esc(String(f[1]));
      var isPath = /[\\/]/.test(String(f[1])) && String(f[1]).length > 18;
      return '<div class="fact"><span class="fact-label">' + label + '</span>' +
        '<span class="fact-value"' + (isPath ? ' title="' + val + '"' : '') + '>' + val + '</span></div>';
    }
    if (grid) {
      if (!a) {
        grid.innerHTML = '<p class="muted">' + esc(t('tool.idle')) + '</p>';
      } else {
        var main = [
          [t('about.version'), a.version],
          [t('about.admin'), a.admin ? t('about.yes') : t('about.no')],
          [t('about.os'), a.os],
          [t('about.host'), a.host],
          [t('about.dataDir'), a.dataDir],
          [t('about.reportsDir'), a.reportsDir],
          [t('about.logsDir'), a.logsDir]
        ].filter(function (f) { return f[1] != null && String(f[1]).trim() !== ''; });
        grid.innerHTML = main.map(factHtml).join('');
      }
    }
    if (diag) {
      var extra = a ? [
        [t('about.ps'), a.ps],
        [t('about.port'), location.port],
        [t('about.started'), a.startedAt],
        [t('about.uptime'), fmtUptime(a.uptimeSec)]
      ].filter(function (f) { return f[1] != null && String(f[1]).trim() !== ''; }) : [];
      diag.innerHTML = extra.map(factHtml).join('');
    }
    if (hk) {
      var keys = [
        ['/', t('hotkey.search')],
        ['Esc', t('hotkey.esc')],
        ['Enter', t('hotkey.enter')]
      ];
      hk.innerHTML = keys.map(function (k) {
        return '<div class="hotkey"><kbd>' + esc(k[0]) + '</kbd><span>' + esc(k[1]) + '</span></div>';
      }).join('');
    }
  }

  function renderAll() {
    renderHero();
    renderList();
    renderReports();
    renderSettings();
    renderOptimize();
    var count = $('#list-count');
    if (count) count.textContent = String(S.targets.length);
    loadPcProfile();
    renderInternet();
    renderAntivirus();
  }

  /* ---------------- rendering: reports ---------------- */
  function reportFileFor(r) {
    if (r.reportFile) return String(r.reportFile);
    var d = new Date(r.at);
    if (isNaN(d.getTime())) return '';
    function p(n) { return String(n).padStart(2, '0'); }
    return 'web-' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()) + '.json';
  }

  function statusLabel(status) {
    var raw = String(status || '').toLowerCase();
    if (!raw) return '';
    var key = 'reportStatus.' + raw;
    var value = t(key);
    return value === key ? String(status) : value;
  }

  function openReportDetails(r) {
    if (S.modalOpen) return;
    var file = reportFileFor(r);
    var loading = openModal({
      title: t('reports.details'),
      body: '<p class="muted">' + esc(t('tool.running')) + '</p>',
      icon: 'i-clock', accent: true,
      actions: [{ label: t('btn.close'), kind: 'quiet', value: false }]
    });
    var targetBody = $('#modal-root .modal-body');
    if (targetBody) {
      api('/api/report?name=' + encodeURIComponent(file)).then(function (report) {
        var items = arr(report.items).slice().sort(function (a, b) { return (Number(b.freed) || 0) - (Number(a.freed) || 0); });
        var body = '<div class="report-summary"><b>' + esc(fmtBytes(Number(report.freed) || 0)) + '</b><span>' + esc(fmtDate(report.finishedAt)) + '</span></div>';
        body += items.length ? '<div class="report-items">' + items.map(function (it) {
          return '<div class="report-item"><div class="report-item-name">' + esc(it.name || it.id) + '<small>' + esc(groupLabelFor(it)) + '</small></div>' +
            '<span class="report-before">' + esc(fmtBytes(Number(it.before) || 0)) + '</span><b>' + esc(fmtBytes(Number(it.freed) || 0)) + '</b>' +
            '<span class="report-status">' + esc(statusLabel(it.status)) + '</span></div>';
        }).join('') + '</div>' : '<p class="muted">' + esc(t('reports.noDetails')) + '</p>';
        // Обновляем только тот диалог, который запрашивал отчёт.
        if (document.body.contains(targetBody)) targetBody.innerHTML = body;
      }).catch(function () {
        if (document.body.contains(targetBody)) targetBody.innerHTML = '<p class="muted">' + esc(t('reports.noDetails')) + '</p>';
      });
    }
    return loading;
  }

  function groupLabelFor(it) {
    if (it && it.id && S.byId && S.byId[it.id] && S.byId[it.id].groupName) return S.byId[it.id].groupName;
    var g = it && it.group ? String(it.group) : '';
    var key = 'group.' + g;
    var label = t(key);
    return label !== key ? label : g;
  }

  function showCleanResult(res, dry) {
    res = res || {};
    var freed = dry ? (Number(res.before) || 0) : (Number(res.freed) || 0);
    var freedText = fmtBytes(freed);
    var jsonName = String(res.json || '').split(/[\\/]/).pop();
    var actions = [];
    if (res.html) actions.push({ label: t('result.openHtml'), kind: 'quiet', value: 'open' });
    actions.push({ label: t('btn.close'), kind: 'primary', value: true });
    var body = '<div class="clean-result">' +
      '<div class="clean-result-value">' + esc(freedText) + '</div>' +
      '<div class="clean-result-label">' + esc(dry ? t('result.wouldFree') : t('result.freed')) + '</div>' +
      (dry ? '<p class="muted">' + esc(t('result.dry')) + '</p>' : '') +
      (res.itemCount != null ? '<div class="clean-result-meta">' + esc(t('result.items', { n: res.itemCount })) + '</div>' : '') +
      '<div id="clean-result-items" class="report-items"></div>' +
      '</div>';
    var p = openModal({
      title: dry ? t('result.dryTitle') : t('result.title'),
      body: body,
      icon: dry ? 'i-shield' : 'i-check',
      accent: !dry,
      actions: actions
    });
    if (jsonName) {
      api('/api/report?name=' + encodeURIComponent(jsonName)).then(function (report) {
        var host = $('#clean-result-items');
        if (!host) return;
        var valueField = dry ? 'before' : 'freed';
        var items = arr(report.items).slice().sort(function (a, b) { return (Number(b[valueField]) || 0) - (Number(a[valueField]) || 0); });
        if (!items.length) { host.innerHTML = '<p class="muted">' + esc(t('result.noItems')) + '</p>'; return; }
        host.innerHTML = '<h3 class="group-title">' + esc(t('result.itemsTitle')) + '</h3>' + items.slice(0, 20).map(function (it) {
          return '<div class="report-item"><div class="report-item-name">' + esc(it.name || it.id) + '<small>' + esc(groupLabelFor(it)) + '</small></div>' +
            '<b>' + esc(fmtBytes(Number(it[valueField]) || 0)) + '</b></div>';
        }).join('');
      }).catch(function () { });
    }
    return p.then(function (r) {
      if (r === 'open' && res.html) {
        api('/api/open', { method: 'POST', body: { path: res.html } })
          .then(function (out) {
            if (out && out.ok === false) toast(t('toast.error', { msg: out.error || t('toast.openFailed') }), 'err');
            else toast(t('toast.opened'), 'ok');
          })
          .catch(function (e) { toast(t('toast.error', { msg: e.message || String(e) }), 'err'); });
      }
    });
  }

  function renderReports() {
    var st = S.state || {};
    var total = st.historyTotal || {};
    var bytes = Number(total.bytes != null ? total.bytes : total.Bytes) || 0;
    var runs = Number(total.runs != null ? total.runs : total.Runs) || 0;

    var tv = $('#history-total');
    if (tv) tv.textContent = fmtBytes(bytes);
    var rv = $('#history-runs');
    if (rv) rv.textContent = t('reports.runs', { n: runs });

    var hist = arr(st.history);
    var chart = $('#history-chart');
    if (chart) {
      var last = hist.slice(-12);
      if (!last.length) {
        chart.innerHTML = '';
      } else {
        var max = last.reduce(function (a, r) { return Math.max(a, Number(r.freed) || 0); }, 0) || 1;
        chart.innerHTML = last.map(function (r) {
          var v = Number(r.freed) || 0;
          var h = Math.max(4, Math.round(v / max * 68));
          var d = new Date(r.at);
          var cap = isNaN(d.getTime()) ? '' : String(d.getDate()).padStart(2, '0') + '.' + String(d.getMonth() + 1).padStart(2, '0');
          return '<button class="chart-col" data-report-at="' + esc(r.at) + '" title="' + esc(fmtDate(r.at) + ' · ' + fmtBytes(v)) + '">' +
            '<span class="chart-value">' + esc(fmtBytes(v)) + '</span>' +
            '<span class="chart-bar" style="height:' + h + '%"></span>' +
            '<span class="chart-cap">' + esc(cap) + '</span></button>';
        }).join('');
      }
    }

    var table = $('#history-table');
    if (table) {
      if (!hist.length) {
        table.innerHTML = '<div class="table-row"><span class="tr-date">' + esc(t('reports.noHistory')) + '</span><span class="tr-items"></span><span class="tr-size"></span></div>';
      } else {
        var rows = hist.slice().reverse().slice(0, 40);
        table.innerHTML = '<div class="table-head"><span>' + esc(t('reports.colDate')) + '</span><span>' + esc(t('reports.colItems')) + '</span><span>' + esc(t('reports.colSize')) + '</span></div>' +
          rows.map(function (r) {
            return '<button class="table-row" data-report-at="' + esc(r.at) + '">' +
              '<span class="tr-date">' + esc(fmtDate(r.at)) + '</span>' +
              '<span class="tr-items">' + esc(String(r.items != null ? r.items : '—')) + '</span>' +
              '<span class="tr-size">' + esc(fmtBytes(Number(r.freed) || 0)) + '</span>' +
              '</button>';
          }).join('');
      }
    }
  }

  /* ---------------- rendering: settings ---------------- */
  function renderSettings() {
    var st = S.state || {};
    var pref = themePref();
    $$('[data-theme-opt]').forEach(function (b) { b.classList.toggle('is-active', b.dataset.themeOpt === pref); });
    $$('[data-theme-set]').forEach(function (b) { b.classList.toggle('is-active', b.dataset.themeSet === pref); });
    $$('[data-style-opt]').forEach(function (b) { b.classList.toggle('is-active', b.dataset.styleOpt === stylePref()); });
    $$('[data-lang]').forEach(function (b) { b.classList.toggle('is-active', b.dataset.lang === LANG); });
    $$('[data-scan]').forEach(function (b) {
      var on = b.dataset.scan === String(st.scanMode || 'fast');
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });

    var notify = $('#set-notify');
    if (notify) notify.checked = !!st.notify;
    var rep = $('#set-report');
    if (rep) rep.checked = !!st.reportAfter;
    applyLite(litePref(), false);

    var uc = $('#update-current');
    if (uc) uc.textContent = st.version ? 'v' + st.version : '—';

    var dp = $('#data-path');
    if (dp) dp.textContent = st.dataDir || '—';
    if (S.updateResult) renderUpdateResult(S.updateResult);
  }

  function renderReleaseNotes(text) {
    var lines = String(text || '').replace(/\r\n/g, '\n').split('\n');
    var html = '';
    var inList = false;
    var para = [];
    function inline(s) {
      var out = esc(s);
      out = out.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
      out = out.replace(/`(.+?)`/g, '<code>$1</code>');
      out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
      return out;
    }
    function flushPara() {
      if (para.length) { html += '<p>' + para.map(inline).join('<br>') + '</p>'; para = []; }
    }
    function closeList() {
      if (inList) { html += '</ul>'; inList = false; }
    }
    lines.forEach(function (line) {
      var tLine = line.trim();
      if (!tLine) { flushPara(); closeList(); return; }
      var h = tLine.match(/^(#{1,4})\s+(.+)$/);
      if (h) {
        flushPara(); closeList();
        var level = Math.min(5, h[1].length + 1);
        html += '<h' + level + '>' + inline(h[2]) + '</h' + level + '>';
        return;
      }
      if (/^[-*]\s+/.test(tLine)) {
        flushPara();
        if (!inList) { html += '<ul>'; inList = true; }
        html += '<li>' + inline(tLine.replace(/^[-*]\s+/, '')) + '</li>';
        return;
      }
      para.push(tLine);
    });
    flushPara();
    closeList();
    return html || '<p>' + esc(text || '') + '</p>';
  }

  function renderUpdateResult(res) {
    var box = $('#update-result');
    if (!box) return;
    if (!res) { box.hidden = true; return; }
    box.hidden = false;
    if (!res.ok) {
      var msg = String(res.error || '');
      box.innerHTML = '<div class="update-msg is-err">' + esc(t('update.error', { msg: msg })) + '</div>';
      return;
    }
    var html = '';
    if (res.noReleases) {
      html += '<div class="update-head"><b>' + esc(t('update.noReleases')) + '</b>';
      if (res.url) html += '<a class="btn btn-quiet btn-sm" href="' + esc(res.url) + '" target="_blank" rel="noopener">' + esc(t('update.openReleases')) + '</a>';
      html += '</div>';
    } else if (res.hasUpdate) {
      html += '<div class="update-head"><b>' + esc(t('update.available', { version: res.latestVersion })) + '</b>';
      html += '<div class="update-actions"><button class="btn btn-primary btn-sm" type="button" data-update-install="1">' + esc(t('update.install')) + '</button>';
      if (res.url) html += '<a class="btn btn-quiet btn-sm" href="' + esc(res.url) + '" target="_blank" rel="noopener">' + esc(t('update.open')) + '</a>';
      html += '</div></div>';
    } else {
      html += '<div class="update-head"><b>' + esc(t('update.latest')) + '</b></div>';
    }
    if (res.publishedAt) html += '<div class="update-meta">' + esc(t('update.published', { date: fmtDate(res.publishedAt) })) + '</div>';
    if (res.notes) html += '<details class="update-notes"><summary>' + esc(t('update.notes')) + '</summary><div class="update-body">' + renderReleaseNotes(String(res.notes).slice(0, 5000)) + '</div></details>';
    box.innerHTML = html;
  }

  function checkUpdates() {
    var box = $('#update-result');
    if (box) { box.hidden = false; box.innerHTML = '<div class="update-msg">' + esc(t('update.checking')) + '</div>'; }
    return api('/api/update-check').then(function (res) {
      S.updateResult = res;
      renderUpdateResult(res);
      return res;
    }).catch(function (e) {
      S.updateResult = { ok: false, error: e.message || String(e) };
      renderUpdateResult(S.updateResult);
      return S.updateResult;
    });
  }

  function installUpdate() {
    if (S.updateInstalling) return Promise.resolve();
    S.updateInstalling = true;
    var box = $('#update-result');
    if (box) { box.hidden = false; box.innerHTML = '<div class="update-msg">' + esc(t('update.installing')) + '</div>'; }
    setStatus(t('update.installing'), true);
    return api('/api/update-install', { method: 'POST', body: {} }).then(function (res) {
      S.updateInstalling = false;
      if (!res || !res.ok) {
        var msg = res && res.error ? String(res.error) : 'unknown error';
        if (msg === 'no_releases') msg = t('update.noReleases');
        if (msg === 'up_to_date') msg = t('update.latest');
        if (msg === 'no_update_asset') msg = t('update.noAsset');
        var html = '<div class="update-msg is-err">' + esc(t('update.installFailed', { msg: msg })) + '</div>';
        if (box) { box.hidden = false; box.innerHTML = html; }
        setStatus(t('status.ready'), false);
        toast(t('update.installFailed', { msg: msg }), 'err');
        return res;
      }
      try { localStorage.removeItem('st.updateSkip'); } catch (e) { }
      if (S.state) S.state.updateSkip = '';
      api('/api/settings', { method: 'POST', body: { updateSkip: '' } }).catch(function () { });
      if (res.desktopUpdate) {
        toast(t('update.installedClose'), 'ok');
        if (box) { box.hidden = false; box.innerHTML = '<div class="update-msg">' + esc(t('update.installedClose')) + '</div>'; }
        setStatus(t('status.ready'), false);
        return res;
      }
      if (res.restarting && res.newUrl) {
        toast(t('update.installed'), 'ok');
        setTimeout(function () { location.href = res.newUrl; }, 1200);
      } else {
        toast(t('update.installManual'), 'ok');
        setStatus(t('status.ready'), false);
      }
      return res;
    }).catch(function (e) {
      S.updateInstalling = false;
      var msg = e.message || String(e);
      if (box) { box.hidden = false; box.innerHTML = '<div class="update-msg is-err">' + esc(t('update.installFailed', { msg: msg })) + '</div>'; }
      setStatus(t('status.ready'), false);
      toast(t('update.installFailed', { msg: msg }), 'err');
      return null;
    });
  }

  function promptUpdate(info) {
    if (S.modalOpen) return Promise.resolve();
    var notes = info.notes ? '<details class="update-notes"><summary>' + esc(t('update.notes')) + '</summary><div class="update-body">' + renderReleaseNotes(String(info.notes).slice(0, 3000)) + '</div></details>' : '';
    return openModal({
      title: t('update.autoTitle', { version: info.latestVersion }),
      body: '<p>' + esc(t('update.autoBody')) + '</p>' + notes,
      icon: 'i-download', accent: true,
      actions: [
        { label: t('update.later'), kind: 'quiet', value: false },
        { label: t('update.install'), kind: 'primary', value: true }
      ]
    }).then(function (r) {
      if (r === true) return installUpdate();
      var ver = String(info.latestVersion || '');
      try { localStorage.setItem('st.updateSkip', ver); } catch (e) { }
      if (S.state) S.state.updateSkip = ver;
      api('/api/settings', { method: 'POST', body: { updateSkip: ver } }).catch(function () { });
      return null;
    });
  }

  function promptWhatsNew(version, notes, url) {
    if (S.modalOpen) return Promise.resolve();
    var body = '<p class="muted">' + esc(t('whatsNew.sub')) + '</p>' +
      '<div class="update-body whats-new-notes">' + renderReleaseNotes(notes) + '</div>';
    if (url) {
      body += '<div class="whats-new-link"><a class="btn btn-quiet btn-sm" href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(t('update.openReleases')) + '</a></div>';
    }
    return openModal({
      title: t('whatsNew.title', { version: version }),
      body: body,
      icon: 'i-spark', accent: true,
      actions: [{ label: t('modal.close'), kind: 'primary', value: true }]
    }).then(function () {
      if (S.state) S.state.lastSeenVersion = version;
      api('/api/whats-new-seen', { method: 'POST', body: { version: version } }).catch(function () { });
    });
  }

  function autoCheckUpdates() {
    return api('/api/update-check').then(function (res) {
      if (!res) return res;
      if (res.ok === false && !res.changelog) return res;
      if (res.hasUpdate) {
        var skip = updateSkipPref();
        if (skip !== String(res.latestVersion || '')) promptUpdate(res);
        return res;
      }
      // После обновления (или первого запуска новой версии) показываем «Что нового».
      var version = String(res.currentVersion || res.latestVersion || '');
      var latest = String(res.latestVersion || '');
      var notes = (latest && latest === version) ? String(res.notes || '') : '';
      if (!notes) notes = String(res.changelog || '');
      var seen = String((S.state && S.state.lastSeenVersion) || '');
      if (version && notes && seen !== version && !S.modalOpen) {
        promptWhatsNew(version, notes, res.url);
      }
      return res;
    }).catch(function () { return null; });
  }

  /* ---------------- rendering: tools ---------------- */
  function renderHealth(h) {
    var host = $('#health-body');
    if (!host) return;
    if (!h) { host.innerHTML = '<p class="muted">' + esc(t('tool.idle')) + '</p>'; return; }
    var rbText = String(h.pendingReboot == null ? '' : h.pendingReboot);
    var rbOff = h.pendingReboot === false || h.pendingReboot == null || /^(no|нет|false|0)$/i.test(rbText);
    var facts = [
      { k: t('health.os'), v: h.os },
      { k: t('health.uptime'), v: h.uptime },
      { k: t('health.ram'), v: h.ramFree != null ? h.ramFree : h.ram },
      { k: t('health.diskHealth'), v: h.diskHealth },
      { k: t('health.restore'), v: (Number(h.restorePoints) < 0 ? null : h.restorePoints) },
      { k: t('health.defender'), v: h.defender },
      { k: t('health.reboot'), v: rbOff ? null : t('health.needReboot') }
    ].filter(function (f) { return f.v != null && String(f.v).trim() !== ''; });

    var problems = arr(h.problems);
    var html = '<div class="health-grid">';
    html += '<div class="health-facts">' + facts.map(function (f) {
      return '<div class="fact"><span class="fact-label">' + esc(f.k) + '</span><span class="fact-value">' + esc(String(f.v)) + '</span></div>';
    }).join('') + '</div>';

    if (problems.length) {
      html += '<div class="health-problems">' + problems.map(function (p) {
        return '<div class="problem"><svg class="icon"><use href="#i-alert"/></svg><span>' + esc(String(p)) + '</span></div>';
      }).join('') + '</div>';
    } else {
      html += '<div class="problem is-ok"><svg class="icon"><use href="#i-check"/></svg><span>' + esc(t('health.none')) + '</span></div>';
    }
    html += '</div>';
    host.innerHTML = html;
  }

  function renderBars(host, rows, opts) {
    if (!host) return;
    opts = opts || {};
    if (!rows.length) {
      host.innerHTML = '<p class="muted">' + esc(t('tool.empty')) + '</p>';
      return;
    }
    var max = rows.reduce(function (a, r) { return Math.max(a, Number(r.Bytes) || 0); }, 0) || 1;
    host.innerHTML = '<div class="bar-list">' + rows.map(function (r) {
      var b = Number(r.Bytes) || 0;
      var w = Math.max(2, Math.round(b / max * 100));
      var name = String(r.Path || '');
      var base = name.split(/[\\/]/).filter(Boolean).pop() || name;
      return '<div class="bar-item">' +
        '<div class="bar-top"><span class="bar-name" title="' + esc(name) + '">' + esc(base) + '</span>' +
        '<span class="bar-val">' + esc(fmtBytes(b)) + '</span></div>' +
        '<span class="bar-track"><span class="bar-fill" style="width:' + w + '%"></span></span>' +
        '<span class="bar-sub" title="' + esc(name) + '">' + esc(name) + '</span>' +
        '</div>';
    }).join('') + '</div>';
  }

  function renderBigFiles(rows) {
    var host = $('#big-body');
    if (!host) return;
    if (!rows.length) {
      host.innerHTML = '<p class="muted">' + esc(t('tool.empty')) + '</p>';
      return;
    }
    host.innerHTML = rows.map(function (r) {
      var b = Number(r.Bytes) || 0;
      var p = String(r.Path || '');
      var base = p.split(/[\\/]/).filter(Boolean).pop() || p;
      var dir = p.slice(0, Math.max(0, p.length - base.length - 1));
      return '<div class="file-item">' +
        '<div class="fi-main"><span class="fi-name" title="' + esc(p) + '">' + esc(base) + '</span>' +
        '<span class="fi-path" title="' + esc(p) + '">' + esc(dir) + '</span></div>' +
        '<span class="fi-size">' + esc(fmtBytes(b)) + '</span>' +
        '<button class="fi-btn" data-del="' + esc(p) + '" data-bytes="' + b + '" title="' + esc(t('big.delete')) + '">' +
        '<svg class="icon"><use href="#i-trash"/></svg></button>' +
        '</div>';
    }).join('');
  }

  function appendMaintLine(text, kind) {
    var host = $('#maint-log');
    if (!host) return;
    var icon = kind === 'ok' ? 'i-check' : kind === 'err' ? 'i-alert' : 'i-shield';
    var line = document.createElement('div');
    line.className = 'log-line' + (kind ? ' is-' + kind : '');
    line.innerHTML = '<svg class="icon"><use href="#' + icon + '"/></svg><span>' + esc(text) + '</span>';
    host.appendChild(line);
    host.scrollTop = host.scrollHeight;
  }

  function maintLog(text, kind, key, params) {
    S.maint = S.maint || [];
    S.maint.push({ text: text || '', kind: kind || '', key: key || '', params: params || null });
    appendMaintLine(key ? t(key, params || {}) : text, kind);
  }

  function renderToolResults() {
    if (S.health) renderHealth(S.health);
    if (S.top) renderBars($('#top-body'), S.top);
    if (S.big) renderBigFiles(S.big);
    if (S.maint && S.maint.length) {
      var host = $('#maint-log');
      if (host) host.innerHTML = '';
      S.maint.forEach(function (entry) {
        appendMaintLine(entry.key ? t(entry.key, entry.params || {}) : entry.text, entry.kind);
      });
    }
  }

  /* ---------------- actions ---------------- */
  function toggleSelect(id) {
    if (S.selected.has(id)) S.selected.delete(id);
    else S.selected.add(id);
    var row = $('.row[data-id="' + cssEscape(id) + '"]');
    if (row) {
      var on = S.selected.has(id);
      row.classList.toggle('is-selected', on);
      var chk = row.querySelector('.row-check');
      if (chk) chk.setAttribute('aria-checked', on ? 'true' : 'false');
    }
    renderSelection();
  }

  function cssEscape(s) {
    return String(s).replace(/["\\]/g, '\\$&');
  }

  function selectVisible(mode) {
    var list = visibleTargets();
    if (mode === 'all') list.forEach(function (tg) { S.selected.add(tg.id); });
    else if (mode === 'none') list.forEach(function (tg) { S.selected.delete(tg.id); });
    else if (mode === 'invert') list.forEach(function (tg) {
      if (S.selected.has(tg.id)) S.selected.delete(tg.id); else S.selected.add(tg.id);
    });
    else if (mode === 'default') {
      S.selected.clear();
      S.targets.forEach(function (tg) { if (tg.def) S.selected.add(tg.id); });
    }
    renderList();
    renderSelection();
  }

  function selectedTargets() {
    return S.targets.filter(function (tg) { return S.selected.has(tg.id); });
  }

  function doScan() {
    if (S.modalOpen) return Promise.resolve();
    if (S.busy) { toast(t('toast.busyWait'), 'info'); return Promise.resolve(); }
    setBusy(true, t('status.scanning'));
    var prog = $('.progress');
    if (prog) prog.classList.add('is-busy');
    return runJob('scan', {}, function (st) {
      if (st.phase) setStatus(t('status.scanning'), true);
    }).then(function (st) {
      var rows = arr(st.result);
      var sizes = {};
      rows.forEach(function (r) { if (r && r.id) sizes[r.id] = Number(r.bytes) || 0; });
      S.sizes = sizes;
      S.scanAt = Date.now();
      S.scanNote = 'fresh';
      if (prog) prog.classList.remove('is-busy');
      setProgress(null);
      setBusy(false);
      var total = junkTotal();
      setStatus(t('status.scanDone', { size: fmtBytes(total) }), false);
      renderAll();
      toast(t('toast.scanDone', { size: fmtBytes(total) }), 'ok');
      return refreshState();
    }).catch(function (e) {
      var prog2 = $('.progress');
      if (prog2) prog2.classList.remove('is-busy');
      setBusy(false);
      renderSelection();
      toast(t('toast.error', { msg: e.message || String(e) }), 'err');
      setStatus(t('toast.error', { msg: e.message || String(e) }), false);
    });
  }

  function refreshState() {
    return api('/api/state').then(function (st) {
      S.state = st;
      return st;
    }).catch(function () { return null; });
  }

  function fetchRunningBrowsers() {
    return api('/api/browsers')
      .then(function (r) { return arr(r && r.running).filter(Boolean); })
      .catch(function () { return null; }); // null = проверить не удалось
  }

  function doClean() {
    if (S.busy || S.modalOpen) return Promise.resolve();
    var sel = selectedTargets();
    if (!sel.length) { toast(t('toast.cleanNothing'), 'info'); return Promise.resolve(); }

    var isBrowser = function (tg) { return tg && tg.group === 'browser'; };
    var hasBrowserSel = sel.some(isBrowser);

    // GET /api/browsers — только если выбраны браузерные кэши; null = проверить не удалось
    return (hasBrowserSel ? fetchRunningBrowsers() : Promise.resolve([])).then(function (running) {
      // While the browser check was in flight the user could untick items.
      sel = selectedTargets();
      if (!sel.length) { toast(t('toast.cleanNothing'), 'info'); return { abort: true }; }
      if (running === null) {
        // Проверить не удалось: не пугаем тостом под оверлеем, а предупреждаем внутри окна подтверждения
        return { skipBrowsers: false, browserUnknown: true };
      }
      if (!sel.filter(isBrowser).length || !running.length) return { skipBrowsers: false };
      var pretty = { chrome: 'Google Chrome', msedge: 'Microsoft Edge', brave: 'Brave', opera: 'Opera', firefox: 'Firefox', vivaldi: 'Vivaldi', yandex: t('browser.yandex'), browser: t('browser.other') };
      return openModal({
        title: t('modal.browser.title'),
        body: t('modal.browser.body') +
          '<div class="modal-warn" style="display:block">' + esc(t('modal.browser.list')) + '</div>' +
          '<div class="modal-list">' +
          running.slice(0, 8).map(function (p) { return '<code>' + esc(pretty[String(p).toLowerCase()] || String(p)) + '</code>'; }).join('') +
          '</div>',
        icon: 'i-alert',
        actions: [
          { label: t('modal.browser.skip'), kind: 'primary', value: 'skip' },
          { label: t('modal.browser.continue'), kind: 'danger', value: 'all' }
        ]
      }).then(function (r) {
        if (r !== 'skip' && r !== 'all') return { abort: true }; // Esc/фон/X — отменяем очистку целиком
        return { skipBrowsers: r === 'skip' };
      });
    }).then(function (decision) {
      if (!decision || decision.abort) return;
      sel = selectedTargets();
      if (!sel.length) { toast(t('toast.cleanNothing'), 'info'); return; }
      if (decision.skipBrowsers) {
        // Снимаем браузерные кэши с выбора, чтобы «К очистке» совпадало с тем, что реально чистим
        var skipped = [];
        sel.forEach(function (tg) { if (isBrowser(tg)) skipped.push(tg.id); });
        skipped.forEach(function (id) { S.selected.delete(id); });
        sel = sel.filter(function (tg) { return !isBrowser(tg); });
        renderList();
        renderSelection();
      }
      if (!sel.length) { toast(t('toast.cleanNothing'), 'info'); return; }

      var dry = $('#dry') && $('#dry').checked;
      var sum = sel.reduce(function (a, tg) { return a + (Number(S.sizes[tg.id]) || 0); }, 0);
      var risky = sel.filter(function (tg) { return Number(tg.risk) >= 1; });
      var warnHtml = decision.browserUnknown ? '<div class="modal-warn" role="alert">' + esc(t('toast.browsersUnknown')) + '</div>' : '';

      var ask;
      if (dry) {
        ask = openModal({
          title: t('modal.dry.title'),
          body: warnHtml + esc(t('modal.dry.body', { n: sel.length, size: fmtBytes(sum) })),
          icon: 'i-shield',
          accent: true,
          actions: [
            { label: t('btn.cancel'), kind: 'quiet', value: false },
            { label: t('modal.dry.confirm'), kind: 'primary', value: true }
          ]
        });
      } else if (risky.length) {
        ask = openModal({
          title: t('modal.risky.title'),
          body: warnHtml + esc(t('modal.risky.body', { n: risky.length })) + '<div class="modal-list">' +
            risky.slice(0, 8).map(function (tg) { return '<code>' + esc(tg.name) + '</code>'; }).join('') +
            '</div>',
          icon: 'i-alert',
          danger: true,
          requireWord: t('modal.word'),
          actions: [
            { label: t('btn.cancel'), kind: 'quiet', value: false },
            { label: t('modal.risky.confirm'), kind: 'primary', value: true }
          ]
        });
      } else {
        ask = openModal({
          title: t('modal.clean.title'),
          body: warnHtml + esc(t('modal.clean.body', { n: sel.length, size: fmtBytes(sum) })),
          icon: 'i-trash',
          actions: [
            { label: t('btn.cancel'), kind: 'quiet', value: false },
            { label: t('modal.clean.confirm'), kind: 'primary', value: true }
          ]
        });
      }

      return ask.then(function (r) {
        if (r !== true) return;
        var ids = sel.map(function (tg) { return tg.id; });
        setBusy(true, t('status.cleaning'));
        // Реальный процент: отключаем бесконечный бегунок, чтобы setProgress был виден
        setStatus(t('status.cleaning'), true, 'percent');
        setProgress(0);
        var prog = $('.progress');
        return runJob('clean', { ids: ids, dryRun: !!dry }, function (st) {
          var total = Number(st.total) || 0;
          var done = Number(st.done) || 0;
          if (total > 0) setProgress(done / total);
          var cur = st.current ? String(st.current) : '';
          setStatus(cur ? t('status.cleaningNamed', { name: cur }) : t('status.cleaning'), true, 'percent');
          var freed = Number(st.freed) || 0;
          var sf = $('#status-freed');
          if (sf && freed > 0) sf.textContent = fmtBytes(freed);
        }).then(function (st) {
          var res = st.result || {};
          res.itemCount = sel.length;
          var freed = Number(res.freed) || 0;
          var amount = dry ? (Number(res.before) || 0) : freed;
          if (prog) prog.classList.remove('is-busy');
          setProgress(null);
          setBusy(false);
          var sf = $('#status-freed');
          if (sf) sf.textContent = amount > 0 ? fmtBytes(amount) : '';
          setStatus(dry ? t('status.cleanDry', { size: fmtBytes(amount) }) : t('status.cleanDone', { size: fmtBytes(amount) }), false);
          return refreshState().then(function (st) {
            // После очистки сервер пишет только очищенные id — сливаем, а не заменяем целиком.
            if (st && st.sizes) {
              var fresh = {};
              Object.keys(st.sizes).forEach(function (k) { fresh[k] = Number(st.sizes[k]) || 0; });
              S.sizes = Object.assign({}, S.sizes, fresh);
            }
            if (!dry) S.scanNote = 'stale';
            renderHero();
            renderList();
            renderReports();
            // Экран итога + автоматический пересчёт «Найдено мусора» после очистки.
            if (dry) {
              showCleanResult(res, true);
              return null;
            }
            var scanPromise = doScan();
            showCleanResult(res, false);
            return scanPromise;
          });
        });
      });
    }).catch(function (e) {
      var prog = $('.progress');
      if (prog) prog.classList.remove('is-busy');
      setBusy(false);
      toast(t('toast.error', { msg: e.message || String(e) }), 'err');
      setStatus(t('toast.error', { msg: e.message || String(e) }), false);
    });
  }

  function runTool(op, hostId) {
    if (S.modalOpen) return Promise.resolve();
    if (S.busy) { S.pendingTool = function () { return runTool(op, hostId); }; toast(t('toast.busyWait'), 'info'); return Promise.resolve(); }
    S.busy = true;
    var host = hostId ? $('#' + hostId) : null;
    if (host) host.innerHTML = '<p class="muted">' + esc(t('tool.running')) + '</p>';
    var prog = $('.progress');
    if (prog) prog.classList.add('is-busy');
    setStatus(t('status.' + op), true);
    return runJob(op, {}, function () { }).then(function (st) {
      S.busy = false;
      if (prog) prog.classList.remove('is-busy');
      setStatus(t('status.ready'), false);
      return st.result;
    }).catch(function (e) {
      S.busy = false;
      if (prog) prog.classList.remove('is-busy');
      setStatus(t('status.ready'), false);
      if (host) host.innerHTML = '<div class="problem"><svg class="icon"><use href="#i-alert"/></svg><span>' + esc(e.message || String(e)) + '</span></div>';
      toast(t('toast.error', { msg: e.message || String(e) }), 'err');
      return null;
    });
  }

  function toolHealth() {
    return runTool('health', 'health-body').then(function (res) {
      if (res == null) return;
      S.health = res;
      renderHealth(res);
    });
  }

  function toolTop() {
    return runTool('topfolders', 'top-body').then(function (res) {
      if (res == null) return;
      var rows = arr(res);
      S.top = rows;
      renderBars($('#top-body'), rows);
    });
  }

  function toolBig() {
    return runTool('bigfiles', 'big-body').then(function (res) {
      if (res == null) return;
      var rows = arr(res);
      S.big = rows;
      renderBigFiles(rows);
    });
  }

  function doAction(id, name, risky) {
    if (S.modalOpen) return Promise.resolve();
    if (S.busy) { S.pendingTool = function () { return doAction(id, name, risky); }; toast(t('toast.busyWait'), 'info'); return Promise.resolve(); }
    var go = Promise.resolve(true);
    if (risky) {
      go = openModal({
        title: t('modal.action.title'),
        body: esc(t('modal.action.body', { name: name })),
        icon: 'i-alert',
        danger: true,
        actions: [
          { label: t('btn.cancel'), kind: 'quiet', value: false },
          { label: t('modal.action.confirm'), kind: 'primary', value: true }
        ]
      }).then(function (r) { return r === true; });
    }
    return go.then(function (ok) {
      if (!ok) return;
      var prog = $('.progress');
      setBusy(true, t('status.action', { name: name }));
      if (prog) prog.classList.add('is-busy');
      setStatus(t('status.action', { name: name }), true);
      maintLog(t('status.action', { name: name }), 'info', 'status.action', { name: name });
      return runJob('action', { actionId: id }, function () { }).then(function (st) {
        if (prog) prog.classList.remove('is-busy');
        setBusy(false);
        setStatus(t('status.ready'), false);
        maintLog(t('toast.actionDone', { name: name }), 'ok', 'toast.actionDone', { name: name });
        toast(t('toast.actionDone', { name: name }), 'ok');
        return refreshState().then(function () { renderHero(); });
      }).catch(function (e) {
        if (prog) prog.classList.remove('is-busy');
        setBusy(false);
        setStatus(t('status.ready'), false);
        maintLog(t('toast.error', { msg: e.message || String(e) }), 'err', 'toast.error', { msg: e.message || String(e) });
        toast(t('toast.error', { msg: e.message || String(e) }), 'err');
      });
    });
  }

  function previewOrphans() {
    if (S.modalOpen) return Promise.resolve();
    if (S.busy) { S.pendingTool = previewOrphans; toast(t('toast.busyWait'), 'info'); return Promise.resolve(); }
    var prog = $('.progress');
    setBusy(true, t('status.orphans'));
    if (prog) prog.classList.add('is-busy');
    setStatus(t('status.orphans'), true);
    return runJob('orphans', {}, function () { }).then(function (st) {
      if (prog) prog.classList.remove('is-busy');
      setBusy(false);
      setStatus(t('status.ready'), false);
      var rows = arr(st.result);
      if (!rows.length) { toast(t('toast.orphansNone'), 'info'); return; }
      return openModal({
        title: t('modal.orphans.title'),
        body: esc(t('modal.orphans.body', { n: rows.length })) +
          '<div class="modal-list">' + rows.slice(0, 14).map(function (r) {
            return '<code>' + esc(String(r.Name || r.name || '')) + '</code>';
          }).join('') + '</div>',
        icon: 'i-alert',
        danger: true,
        actions: [
          { label: t('btn.cancel'), kind: 'quiet', value: false },
          { label: t('modal.orphans.confirm'), kind: 'primary', value: true }
        ]
      }).then(function (r) {
        if (r !== true) return;
        return doAction('orphans', t('maint.orphans'), false);
      });
    }).catch(function (e) {
      if (prog) prog.classList.remove('is-busy');
      setBusy(false);
      setStatus(t('status.ready'), false);
      toast(t('toast.error', { msg: e.message || String(e) }), 'err');
    });
  }

  function previewDrivers() {
    if (S.modalOpen) return Promise.resolve();
    if (S.busy) { S.pendingTool = previewDrivers; toast(t('toast.busyWait'), 'info'); return Promise.resolve(); }
    var prog = $('.progress');
    setBusy(true, t('status.drivers'));
    if (prog) prog.classList.add('is-busy');
    setStatus(t('status.drivers'), true);
    return runJob('drivers', {}, function () { }).then(function (st) {
      if (prog) prog.classList.remove('is-busy');
      setBusy(false);
      setStatus(t('status.ready'), false);
      var rows = arr(st.result);
      if (!rows.length) { toast(t('toast.driversNone'), 'info'); return; }
      return openModal({
        title: t('modal.drivers.title'),
        body: esc(t('modal.drivers.body', { n: rows.length })) +
          '<div class="modal-list">' + rows.slice(0, 14).map(function (r) {
            return '<code>' + esc(String(r.Driver || r.driver || '')) + ' · ' + esc(String(r.Provider || '')) + '</code>';
          }).join('') + '</div>',
        icon: 'i-alert',
        danger: true,
        actions: [
          { label: t('btn.cancel'), kind: 'quiet', value: false },
          { label: t('modal.drivers.confirm'), kind: 'primary', value: true }
        ]
      }).then(function (r) {
        if (r !== true) return;
        return doAction('drivers', t('maint.drivers'), false);
      });
    }).catch(function (e) {
      if (prog) prog.classList.remove('is-busy');
      setBusy(false);
      setStatus(t('status.ready'), false);
      toast(t('toast.error', { msg: e.message || String(e) }), 'err');
    });
  }

  function deleteFiles(path, bytes) {
    return openModal({
      title: t('modal.delete.title'),
      body: esc(t('modal.delete.body', { size: fmtBytes(bytes) })) + '<div class="modal-list"><code>' + esc(path) + '</code></div>',
      icon: 'i-trash',
      danger: true,
      actions: [
        { label: t('btn.cancel'), kind: 'quiet', value: false },
        { label: t('modal.delete.confirm'), kind: 'primary', value: true }
      ]
    }).then(function (r) {
      if (r !== true) return;
      return api('/api/delete-files', { method: 'POST', body: { files: [{ path: path, bytes: bytes }] } })
        .then(function (res) {
          var deleted = Number(res && res.deleted) || 0;
          if (!deleted) { toast(t('toast.deleteNone'), 'err'); return; }
          toast(t('toast.deleted', { n: deleted, size: res.freedText || fmtBytes(res.freed) }), 'ok');
          if (S.big) {
            S.big = S.big.filter(function (x) { return String(x.Path) !== String(path); });
            renderBigFiles(S.big);
          }
          return refreshState().then(function (st) {
            if (st) S.state = st;
            renderHero();
            return loadPcProfile(true);
          });
        });
    }).catch(function (e) {
      toast(t('toast.error', { msg: e.message || String(e) }), 'err');
    });
  }

  function showStopped() {
    var stopped = $('#stopped');
    if (stopped) stopped.hidden = false;
    var stopBtn = $('#server-stop-btn');
    if (stopBtn) stopBtn.disabled = true;
    try { document.title = t('quit.title') + ' — SweepTweak'; } catch (e) { }
  }

  function quitApp() {
    if (S.stopping || S.modalOpen) return Promise.resolve();
    var body = esc(t('modal.quit.body'));
    if (S.busy) body += '<div class="modal-warn" role="alert">' + esc(t('modal.quit.busy')) + '</div>';
    return openModal({
      title: t('modal.quit.title'),
      body: body,
      icon: 'i-power',
      danger: true,
      actions: [
        { label: t('btn.cancel'), kind: 'quiet', value: false },
        { label: t('modal.quit.confirm'), kind: 'primary', value: true }
      ]
    }).then(function (r) {
      if (r !== true) return;
      S.stopping = true;
      setStatus(t('server.stopping'), false);
      return api('/api/quit', { method: 'POST', body: {} }).then(showStopped).catch(showStopped);
    });
  }

  /* ---------------- events ---------------- */
  function bindEvents() {
    bindOptimizeEvents();
    bindDesktopTitlebar();
    bindAntivirusEvents();
    $$('.nav-item').forEach(function (b) {
      b.addEventListener('click', function () { setView(b.dataset.view); });
    });
    $$('[data-go-view]').forEach(function (b) {
      b.addEventListener('click', function () {
        if (b.id === 'hero-optimize-btn') { openOptimizationChooser(); return; }
        setView(b.getAttribute('data-go-view'));
      });
    });

    var netRun = $('#net-run');
    if (netRun) netRun.addEventListener('click', function () { startSpeedTest(); });

    $$('[data-theme-set]').forEach(function (b) {
      b.addEventListener('click', function () { applyTheme(b.dataset.themeSet, true); });
    });
    $$('[data-theme-opt]').forEach(function (b) {
      b.addEventListener('click', function () { applyTheme(b.dataset.themeOpt, true); });
    });
    $$('[data-style-opt]').forEach(function (b) {
      b.addEventListener('click', function () {
        var style = b.dataset.styleOpt;
        applyStyle(style, true);
        api('/api/settings', { method: 'POST', body: { style: style } })
          .then(function () { toast(t('toast.saved'), 'ok'); })
          .catch(function (e) { toast(t('toast.error', { msg: e.message || String(e) }), 'err'); });
      });
    });
    var lite = $('#set-lite');
    if (lite) lite.addEventListener('change', function () {
      var on = lite.checked;
      applyLite(on, true);
      api('/api/settings', { method: 'POST', body: { lite: on } })
        .then(function () { toast(t('toast.saved'), 'ok'); })
        .catch(function (e) { toast(t('toast.error', { msg: e.message || String(e) }), 'err'); });
    });
    $$('[data-lang]').forEach(function (b) {
      b.addEventListener('click', function () {
        var next = b.dataset.lang;
        if (next === LANG) return;
        LANG = next;
    try { localStorage.setItem('st.lang', next); localStorage.removeItem('lc.lang'); localStorage.removeItem('pcc.lang'); } catch (e) { }
        applyI18n();
        renderAll();
        api('/api/settings', { method: 'POST', body: { language: next } }).then(function () {
          if (S.state) S.state.lang = next;
          return refreshState().then(function (st) {
            if (!st) return;
            S.state = st;
            S.targets = arr(st.targets);
            S.byId = {};
            S.targets.forEach(function (tg) { S.byId[tg.id] = tg; });
            renderAll();
          });
        }).then(function () {
          toast(t('toast.saved'), 'ok');
        }).catch(function (e) {
          toast(t('toast.error', { msg: e.message || String(e) }), 'err');
        });
      });
    });
    $$('[data-scan]').forEach(function (b) {
      b.addEventListener('click', function () {
        var mode = b.dataset.scan;
        $$('[data-scan]').forEach(function (x) {
          x.classList.toggle('is-active', x === b);
          x.setAttribute('aria-pressed', x === b ? 'true' : 'false');
        });
        api('/api/settings', { method: 'POST', body: { scanMode: mode } })
          .then(function () { if (S.state) S.state.scanMode = mode; toast(t('toast.saved'), 'ok'); })
          .catch(function () { });
      });
    });

    var notify = $('#set-notify');
    if (notify) notify.addEventListener('change', function () {
      api('/api/settings', { method: 'POST', body: { notify: notify.checked } })
        .then(function () { if (S.state) S.state.notify = notify.checked; toast(t('toast.saved'), 'ok'); })
        .catch(function () { });
    });
    var rep = $('#set-report');
    if (rep) rep.addEventListener('change', function () {
      api('/api/settings', { method: 'POST', body: { reportAfter: rep.checked } })
        .then(function () { if (S.state) S.state.reportAfter = rep.checked; toast(t('toast.saved'), 'ok'); })
        .catch(function () { });
    });

    var uc = $('#update-check');
    if (uc) uc.addEventListener('click', checkUpdates);
    var updateResult = $('#update-result');
    if (updateResult) updateResult.addEventListener('click', function (e) {
      if (e.target.closest('[data-update-install]')) installUpdate();
    });

    var historyTable = $('#history-table');
    if (historyTable) historyTable.addEventListener('click', function (e) {
      var row = e.target.closest('[data-report-at]');
      if (!row) return;
      var r = arr(S.state && S.state.history).find(function (x) { return String(x.at) === row.dataset.reportAt; });
      if (r) openReportDetails(r);
    });
    var historyChart = $('#history-chart');
    if (historyChart) historyChart.addEventListener('click', function (e) {
      var col = e.target.closest('[data-report-at]');
      if (!col) return;
      var r = arr(S.state && S.state.history).find(function (x) { return String(x.at) === col.dataset.reportAt; });
      if (r) openReportDetails(r);
    });

    var logsRefresh = $('#logs-refresh');
    if (logsRefresh) logsRefresh.addEventListener('click', function () { loadLogs(true); });
    var logsSearch = $('#logs-search');
    if (logsSearch) {
      var logsTimer = 0;
      logsSearch.addEventListener('input', function () {
        S.logQ = logsSearch.value;
        clearTimeout(logsTimer);
        logsTimer = setTimeout(renderLogs, 110);
      });
    }
    $$('[data-log-level]').forEach(function (b) {
      b.addEventListener('click', function () {
        S.logLevel = b.dataset.logLevel;
        $$('[data-log-level]').forEach(function (x) {
          x.classList.toggle('is-active', x === b);
          x.setAttribute('aria-pressed', x === b ? 'true' : 'false');
        });
        renderLogs();
      });
    });
    var logsCopy = $('#logs-copy');
    if (logsCopy) logsCopy.addEventListener('click', copyVisibleLogs);
    var logsOpen = $('#logs-open');
    if (logsOpen) logsOpen.addEventListener('click', function () {
      Promise.resolve(S.about || loadAbout().then(function () { return S.about; })).then(function (a) {
        var dir = a && a.logsDir;
        if (!dir) { toast(t('toast.error', { msg: t('toast.logsDirUnknown') }), 'err'); return; }
        return api('/api/open', { method: 'POST', body: { path: dir } }).then(function (r) {
          if (!r || r.ok === false) toast(t('toast.error', { msg: (r && r.error) || t('toast.openFailed') }), 'err');
          else toast(t('toast.opened'), 'ok');
        });
      }).catch(function (e) { toast(t('toast.error', { msg: e.message || String(e) }), 'err'); });
    });

    var programsRefresh = $('#programs-refresh');
    if (programsRefresh) programsRefresh.addEventListener('click', function () { loadPrograms(true); });
    var programSearch = $('#program-search');
    if (programSearch) {
      var programTimer = 0;
      programSearch.addEventListener('input', function () {
        S.programQ = programSearch.value;
        clearTimeout(programTimer);
        programTimer = setTimeout(renderPrograms, 120);
      });
    }
    var programsAll = $('#programs-all');
    if (programsAll) programsAll.addEventListener('click', selectVisiblePrograms);
    var programsClear = $('#programs-clear');
    if (programsClear) programsClear.addEventListener('click', clearProgramSelection);
    var btnUninstall = $('#btn-uninstall');
    if (btnUninstall) btnUninstall.addEventListener('click', uninstallSelected);
    var programList = $('#program-list');
    if (programList) {
      programList.addEventListener('click', function (e) {
        var chk = e.target.closest('[data-program-check]');
        if (chk) { toggleProgram(chk.dataset.programCheck); return; }
        var row = e.target.closest('.program-row');
        if (row && row.dataset.programId) toggleProgram(row.dataset.programId);
      });
    }

    var scanBtn = $('#btn-scan');
    if (scanBtn) scanBtn.addEventListener('click', function () { doScan(); });
    var cleanBtn = $('#btn-clean');
    if (cleanBtn) cleanBtn.addEventListener('click', function () { doClean(); });

    var search = $('#search');
    var clear = $('#search-clear');
    if (search) {
      var searchTimer = 0;
      search.addEventListener('input', function () {
        S.q = search.value;
        if (clear) clear.hidden = !search.value;
        clearTimeout(searchTimer);
        searchTimer = setTimeout(renderList, 140); // debounce: не перерисовываем на каждый символ
      });
      search.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { search.value = ''; S.q = ''; if (clear) clear.hidden = true; renderList(); }
      });
    }
    if (clear) clear.addEventListener('click', function () {
      if (search) search.value = '';
      S.q = '';
      clear.hidden = true;
      renderList();
      if (search) search.focus();
    });

    var sort = $('#sort');
    if (sort) sort.addEventListener('change', function () { S.sort = sort.value; renderList(); });

    var bd = $('#btn-default'); if (bd) bd.addEventListener('click', function () { selectVisible('default'); });
    var ba = $('#btn-all'); if (ba) ba.addEventListener('click', function () { selectVisible('all'); });
    var bi = $('#btn-invert'); if (bi) bi.addEventListener('click', function () { selectVisible('invert'); });
    var bc = $('#btn-clear'); if (bc) bc.addEventListener('click', function () { selectVisible('none'); });
    var eb = $('#empty-btn'); if (eb) eb.addEventListener('click', function () {
      if (search) search.value = '';
      S.q = '';
      S.group = null;
      if (clear) clear.hidden = true;
      renderHero();
      renderList();
    });

    var list = $('#list');
    if (list) {
      list.addEventListener('click', function (e) {
        var chk = e.target.closest('[data-check]');
        if (chk) { toggleSelect(chk.dataset.check); return; }
        var open = e.target.closest('[data-open]');
        if (open) {
          var id = open.dataset.open;
          api('/api/open', { method: 'POST', body: { targetId: id } })
            .then(function (out) {
              if (out && out.ok === false) toast(t('toast.error', { msg: out.error || t('toast.openFailed') }), 'err');
              else toast(t('toast.opened'), 'ok');
            })
            .catch(function (e2) { toast(t('toast.error', { msg: e2.message || String(e2) }), 'err'); });
          return;
        }
        var row = e.target.closest('.row');
        if (row && row.dataset.id) toggleSelect(row.dataset.id);
      });
    }

    var legend = $('#junk-legend');
    if (legend) {
      legend.addEventListener('click', function (e) {
        var chip = e.target.closest('[data-group]');
        if (!chip) return;
        var g = chip.dataset.group;
        S.group = S.group === g ? null : g;
        renderHero();
        renderList();
      });
    }
    var planList = $('#clean-plan-list');
    if (planList) {
      planList.addEventListener('click', function (e) {
        var item = e.target.closest('[data-group]');
        if (!item) return;
        var g = item.dataset.group;
        S.group = S.group === g ? null : g;
        renderHero();
        renderList();
      });
    }

    $$('[data-run]').forEach(function (b) {
      b.addEventListener('click', function () {
        var op = b.dataset.run;
        if (op === 'health') toolHealth();
        else if (op === 'topfolders') toolTop();
        else if (op === 'bigfiles') toolBig();
      });
    });

    $$('[data-action]').forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.dataset.action;
        var name = b.textContent.trim();
        var risky = b.dataset.risky === '1';
        if (id === 'orphans') { previewOrphans(); return; }
        if (id === 'drivers') { previewDrivers(); return; }
        doAction(id, name, risky);
      });
    });

    var big = $('#big-body');
    if (big) {
      big.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-del]');
        if (!btn) return;
        deleteFiles(btn.dataset.del, Number(btn.dataset.bytes) || 0);
      });
    }

    var csv = $('#export-csv');
    if (csv) csv.addEventListener('click', function () {
      api('/api/export-csv', { method: 'POST', body: {} })
        .then(function (r) {
          if (r && r.path) toast(t('toast.exported'), 'ok');
          else toast(t('toast.error', { msg: t('toast.exportFailed') }), 'err');
        })
        .catch(function (e) { toast(t('toast.error', { msg: e.message || String(e) }), 'err'); });
    });
    var orf = $('#open-reports-folder');
    if (orf) orf.addEventListener('click', function () {
      api('/api/open', { method: 'POST', body: { path: 'reports' } }).then(function (out) {
        if (out && out.ok === false) toast(t('toast.error', { msg: out.error || t('toast.openFailed') }), 'err');
        else toast(t('toast.opened'), 'ok');
      }).catch(function (e) { toast(t('toast.error', { msg: e.message || String(e) }), 'err'); });
    });
    var olr = $('#open-last-report');
    if (olr) olr.addEventListener('click', function () {
      api('/api/open', { method: 'POST', body: { path: 'last-report' } }).then(function (out) {
        if (out && out.ok === false) toast(t('toast.error', { msg: out.error || t('toast.openFailed') }), 'err');
        else toast(t('toast.opened'), 'ok');
      }).catch(function (e) { toast(t('toast.error', { msg: e.message || String(e) }), 'err'); });
    });

    var sc = $('#btn-shortcuts');
    if (sc) sc.addEventListener('click', function () {
      api('/api/shortcuts', { method: 'POST', body: {} })
        .then(function (r) {
          if (!r || r.ok === false) { toast(t('toast.shortcutFailed'), 'err'); return; }
          toast(t('toast.shortcuts'), 'ok');
        })
        .catch(function (e) { toast(t('toast.error', { msg: e.message || String(e) }), 'err'); });
    });
    var db = $('#btn-data');
    if (db) db.addEventListener('click', function () {
      api('/api/open', { method: 'POST', body: { path: 'data' } }).then(function (out) {
        if (out && out.ok === false) toast(t('toast.error', { msg: out.error || t('toast.openFailed') }), 'err');
        else toast(t('toast.opened'), 'ok');
      }).catch(function (e) { toast(t('toast.error', { msg: e.message || String(e) }), 'err'); });
    });
    var qb = $('#quit-btn');
    if (qb) qb.addEventListener('click', quitApp);
    var qi = $('#btn-quit-inline');
    if (qi) qi.addEventListener('click', quitApp);
    var sb = $('#server-stop-btn');
    if (sb) sb.addEventListener('click', quitApp);
    var stoppedClose = $('#stopped-close');
    if (stoppedClose) stoppedClose.addEventListener('click', function () {
      try { window.close(); } catch (e) { }
      setTimeout(function () {
        try { if (!window.closed) { window.open('', '_self'); window.close(); } } catch (e) { }
      }, 150);
    });

    document.addEventListener('keydown', function (e) {
      var tag = (e.target && e.target.tagName) || '';
      var typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if (e.key === '/' && !typing && !S.modalOpen && !S.optDetail) { e.preventDefault(); if (search) search.focus(); }
      if (e.key === 'Escape') {
        var root = $('#modal-root');
        if (root && root.innerHTML) { root.innerHTML = ''; }
      }
    });

    try {
      window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function () {
        if (themePref() === 'auto') applyTheme('auto', false);
      });
    } catch (e) { }
  }

  /* ---------------- boot ---------------- */
  var bootStartedAt = 0;
  var BOOT_MIN_MS = 7000;
  var bootStatusTimer = 0;

  function startBootStatusRotator() {
    var keys = ['boot.status1', 'boot.status2', 'boot.status3', 'boot.status4', 'boot.status5'];
    var el = $('#boot-status');
    var i = 0;
    function show() {
      if (el) el.textContent = t(keys[i % keys.length]);
    }
    show();
    clearInterval(bootStatusTimer);
    bootStatusTimer = setInterval(function () {
      i++;
      show();
    }, 620);
  }

  function finishBootSplash() {
    clearInterval(bootStatusTimer);
    bootStatusTimer = 0;
    var splash = $('#boot-splash');
    if (!splash) {
      document.documentElement.classList.remove('is-booting');
      return;
    }
    splash.classList.add('is-done');
    setTimeout(function () {
      if (splash && splash.parentNode) splash.parentNode.removeChild(splash);
      document.documentElement.classList.remove('is-booting');
    }, 600);
  }

  function scheduleBootFinish() {
    var elapsed = Date.now() - bootStartedAt;
    var wait = Math.max(0, BOOT_MIN_MS - elapsed);
    setTimeout(finishBootSplash, wait);
  }

  function showAdminGate() {
    document.documentElement.classList.remove('is-booting');
    document.documentElement.classList.add('admin-locked');
    var gate = $('#admin-gate');
    if (gate) gate.hidden = false;
    var app = $('.app');
    if (app) { app.hidden = true; app.setAttribute('aria-hidden', 'true'); }
    var splash = $('#boot-splash');
    if (splash) splash.hidden = true;
    applyTheme(themePref(), false);
    applyStyle(stylePref(), false);
    applyLite(litePref(), false);
    applyI18n();
    var stop = $('#admin-gate-stop');
    if (stop) stop.addEventListener('click', function () {
      if (stop.disabled) return;
      stop.disabled = true;
      var original = stop.textContent;
      stop.textContent = t('gate.stopping');
      fetch('/api/quit', {
        method: 'POST',
        headers: { 'X-Token': TOKEN, 'Content-Type': 'application/json' },
        body: '{}',
        cache: 'no-store'
      }).then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        stop.hidden = true;
        var stopped = $('#admin-gate-stopped');
        if (stopped) stopped.hidden = false;
      }).catch(function (e) {
        stop.disabled = false;
        stop.textContent = original;
        alert(t('optimize.error', { msg: String((e && e.message) || e) }));
      });
    });
  }

  function boot() {
    if (!IS_ADMIN) { showAdminGate(); return; }
    bootStartedAt = Date.now();
    document.documentElement.classList.add('is-booting');
    startBootStatusRotator();
    if (NOFX) document.documentElement.classList.add('no-fx');
    if (FORCED_THEME) { try { localStorage.setItem('st.theme', FORCED_THEME); } catch (e) { } }
    applyTheme(themePref(), false);
    applyStyle(stylePref(), false);
    applyLite(litePref(), false);
    document.addEventListener('visibilitychange', syncFxPaused);
    syncFxPaused();
    applyI18n();
    bindEvents();
    setView(FORCED_VIEW || 'clean');

    refreshState().then(function (st) {
      if (!st) {
        finishBootSplash();
        toast(t('toast.offline'), 'err');
        return;
      }
      S.state = st;
      S.targets = arr(st.targets);
      S.byId = {};
      S.targets.forEach(function (tg) { S.byId[tg.id] = tg; });

      var sizes = st.sizes || {};
      var hasSizes = false;
      S.sizes = {};
      S.targets.forEach(function (tg) {
        var v = Number(sizes[tg.id]);
        if (v > 0) { S.sizes[tg.id] = v; hasSizes = true; }
      });
      S.scanNote = hasSizes ? 'cached' : 'none';

      // Выбор делает только пользователь: по умолчанию ничего не отмечено.
      S.selected = new Set();

      var admin = $('#admin-card');
      var dot = $('#admin-dot');
      var at = $('#admin-title');
      var as = $('#admin-sub');
      if (at) at.textContent = st.admin ? t('app.admin') : t('app.adminOff');
      if (as) as.textContent = st.admin ? t('app.adminHint') : t('app.adminOffHint');
      if (dot) dot.classList.toggle('is-ok', !!st.admin);
      if (admin) admin.title = st.admin ? t('app.adminHint') : t('app.adminOffHint');

      var ver = $('.brand-ver');
      if (ver && st.version) ver.textContent = 'v' + st.version;

      applyTheme(themePref(), false);
      applyStyle(stylePref(), false);
      applyLite(litePref(), false);

      var lang = String(st.lang || '').toLowerCase();
      var hasStoredLang = false;
      try { hasStoredLang = !!(localStorage.getItem('st.lang') || localStorage.getItem('lc.lang') || localStorage.getItem('pcc.lang')); } catch (e) { hasStoredLang = false; }
      if (lang && !hasStoredLang && (lang === 'en' || lang === 'ru') && lang !== LANG) {
        LANG = lang;
        applyI18n();
      }

      S.booted = true;
      renderAll();
      setStatus(t('status.ready'), false);
      scheduleBootFinish();
      // «Найдено мусора» всегда обновляется при заходе на сайт.
      setTimeout(function () {
        var scanPromise = doScan();
        if (scanPromise && scanPromise.then) scanPromise.then(function () { autoCheckUpdates(); });
        else autoCheckUpdates();
      }, 350);
    }).catch(function (e) {
      finishBootSplash();
      toast(t('toast.offline'), 'err');
    });
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
