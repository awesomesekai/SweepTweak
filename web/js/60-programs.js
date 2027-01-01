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
      host.__stProgramKey = '';
      updateProgramsControls();
      return;
    }
    if (S.programsError && !S.programsLoaded) {
      host.innerHTML = '<div class="problem"><svg class="icon"><use href="#i-alert"/></svg><span>' + esc(S.programsError) + '</span></div>';
      host.__stProgramKey = '';
      var errorCount = $('#program-count');
      if (errorCount) errorCount.textContent = '';
      updateProgramsControls();
      return;
    }
    var list = visiblePrograms();
    var rowKeys = list.map(function (p) { return p.id; });
    var rowHtmls = list.map(programRowHtml);
    var viewKey = rowKeys.join('\u0001');
    if (host.__stProgramKey === viewKey && patchKeyedNodes(host.querySelectorAll('.row.program-row'), 'data-program-id', rowKeys, rowHtmls)) {
      if (keepScroll) host.scrollTop = scrollTop;
      var sameCount = $('#program-count');
      if (sameCount) sameCount.textContent = t('uninstall.count', { n: S.programs.length });
      updateProgramsControls();
      return;
    }
    if (list.length) {
      host.innerHTML = rowHtmls.join('');
      host.__stProgramKey = viewKey;
      $$('.row.program-row', host).forEach(function (el, i) { el.__stHtml = rowHtmls[i]; });
    } else {
      host.innerHTML = '<p class="muted program-empty">' + esc(t('uninstall.empty')) + '</p>';
      host.__stProgramKey = '';
    }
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
    renderDiskOpt();
  }
