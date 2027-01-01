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
    var itemsHost = $('#clean-result-items');
    if (jsonName) {
      api('/api/report?name=' + encodeURIComponent(jsonName)).then(function (report) {
        if (!itemsHost || !document.body.contains(itemsHost) || $('#clean-result-items') !== itemsHost) return;
        var host = itemsHost;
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
    return api('/api/update-check?fresh=1').then(function (res) {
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
      S.updateResult = null;
      if (res.desktopUpdate) {
        toast(t('update.installedClose'), 'ok');
        if (box) { box.hidden = false; box.innerHTML = '<div class="update-msg">' + esc(t('update.installedClose')) + '</div>'; }
        setStatus(t('status.ready'), false);
        try {
          if (window.chrome && window.chrome.webview) {
            window.chrome.webview.postMessage({ type: 'titlebar', action: 'restartForUpdate' });
          }
        } catch (e) { }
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
