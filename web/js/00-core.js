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
  // Replace only rows whose rendered HTML changed when keys/order are the same.
  // This keeps selection clicks from rebuilding the whole list and DOM state.
  function patchKeyedNodes(nodes, attr, keys, htmls) {
    if (!nodes || nodes.length !== keys.length) return false;
    for (var i = 0; i < keys.length; i++) if (nodes[i].getAttribute(attr) !== String(keys[i])) return false;
    for (var j = 0; j < keys.length; j++) {
      var el = nodes[j];
      if (el.__stHtml === htmls[j]) continue;
      var tpl = document.createElement('template');
      tpl.innerHTML = htmls[j];
      var fresh = tpl.content.firstElementChild;
      if (!fresh) return false;
      fresh.__stHtml = htmls[j];
      el.parentNode.replaceChild(fresh, el);
    }
    return true;
  }

  /* ---------------- i18n ---------------- */
  /* Словари переводов: web/i18n/ru.js и web/i18n/en.js (window.ST_I18N). */
  var I18N = window.ST_I18N || { ru: {}, en: {} };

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
    var prevPref = (S.state && S.state.theme) ? String(S.state.theme) : (root.dataset.themePref || 'auto');
    if (S.state) S.state.theme = p;
    if (persist) {
    try { localStorage.setItem('st.theme', p); localStorage.removeItem('lc.theme'); localStorage.removeItem('pcc.theme'); } catch (e) { }
      api('/api/settings', { method: 'POST', body: { theme: p } }).catch(function (e) {
        if (S.state && S.state.theme !== p) return;
        if (S.state) S.state.theme = prevPref;
        try { localStorage.setItem('st.theme', prevPref); } catch (err) { }
        applyTheme(prevPref, false);
        toast(t('toast.error', { msg: e.message || String(e) }), 'err');
      });
    }
  }

  /* ---------------- toasts ---------------- */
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
