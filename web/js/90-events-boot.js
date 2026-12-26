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
