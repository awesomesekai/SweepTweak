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
