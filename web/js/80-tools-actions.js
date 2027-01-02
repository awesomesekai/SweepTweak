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

  // Wheel over a tools card header/controls should scroll that card's result list.
  // Inside the list native scrolling is kept; at its end the page chains naturally.
  document.addEventListener('wheel', function (e) {
    if (e.ctrlKey || e.shiftKey || e.altKey) return;
    var card = e.target && e.target.closest ? e.target.closest('.tools-card') : null;
    if (!card) return;
    var host = card.querySelector('.tools-result');
    if (!host || host.contains(e.target)) return;
    if (host.scrollHeight <= host.clientHeight + 1) return;
    var delta = e.deltaY;
    if (e.deltaMode === 1) delta *= 16;
    else if (e.deltaMode === 2) delta *= host.clientHeight;
    var before = host.scrollTop;
    host.scrollTop += delta;
    if (host.scrollTop !== before) e.preventDefault();
  }, { passive: false });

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
    row.__stHtml = undefined;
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

  function renderDiskOpt() {
    var sel = $('#disk-opt-drive');
    if (!sel) return;
    var drives = arr(S.state && S.state.drives);
    var btn = $('#disk-opt-run');
    if (!drives.length) {
      sel.innerHTML = '<option value="">' + esc(t('diskOpt.noDrives')) + '</option>';
      sel.disabled = true;
      if (btn) btn.disabled = true;
      if (sel.__stSync) sel.__stSync();
      return;
    }
    var old = sel.value;
    var html = drives.map(function (d) {
      var bits = [String(d.drive || ''), String(d.label || '').trim(), fmtBytes(Number(d.free) || 0)];
      return '<option value="' + esc(d.drive) + '">' + esc(bits.filter(Boolean).join(' · ')) + '</option>';
    }).join('');
    if (sel.__stDiskHtml !== html) { sel.innerHTML = html; sel.__stDiskHtml = html; }
    var sys = String((S.state && S.state.systemDrive) || 'C:').toUpperCase();
    if (old && drives.some(function (d) { return String(d.drive).toUpperCase() === old.toUpperCase(); })) sel.value = old;
    else if (drives.some(function (d) { return String(d.drive).toUpperCase() === sys; })) sel.value = sys;
    else sel.value = String(drives[0].drive || '');
    sel.disabled = !!S.diskBusy;
    if (btn) btn.disabled = !!S.diskBusy;
    if (sel.__stSync) sel.__stSync();
  }

  function optimizeSelectedDisk() {
    if (S.diskBusy) return Promise.resolve();
    var sel = $('#disk-opt-drive');
    var drive = String(sel && sel.value || '').toUpperCase();
    if (!/^[A-Z]:$/.test(drive)) return Promise.resolve();
    var resultHost = $('#disk-opt-result');
    return openModal({
      title: t('diskOpt.confirmTitle', { drive: drive }),
      body: '<p>' + esc(t('diskOpt.confirmBody')) + '</p>',
      icon: 'i-disk', accent: true,
      actions: [
        { label: t('btn.cancel'), kind: 'quiet', value: false },
        { label: t('diskOpt.run'), kind: 'primary', value: true }
      ]
    }).then(function (r) {
      if (r !== true) return null;
      S.diskBusy = true;
      renderDiskOpt();
      if (resultHost) resultHost.textContent = '';
      setStatus(t('diskOpt.working'), true);
      return runJob('disk-optimize', { drive: drive }).then(function (st) {
        var res = st && st.result || {};
        var code = res.exitCode != null ? res.exitCode : '';
        if (res.ok) {
          toast(t('diskOpt.done'), 'ok');
          if (resultHost) {
            resultHost.innerHTML = '<pre style="white-space:pre-wrap;margin:0">' + esc(t('diskOpt.done') + (res.output ? '\n\n' + t('diskOpt.output') + ':\n' + String(res.output).slice(0, 3000) : '')) + '</pre>';
          }
        } else {
          toast(t('diskOpt.failed', { code: code }), 'err');
          if (resultHost) resultHost.textContent = t('diskOpt.failed', { code: code });
        }
        setStatus(t('status.ready'), false);
        return st;
      }).catch(function (e) {
        toast(t('toast.error', { msg: e.message || String(e) }), 'err');
        if (resultHost) resultHost.textContent = e.message || String(e);
        setStatus(t('status.ready'), false);
      }).then(function () {
        S.diskBusy = false;
        renderDiskOpt();
      });
    });
  }
