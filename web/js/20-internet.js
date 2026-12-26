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
