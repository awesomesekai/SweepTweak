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
      host.__stListKey = '';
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

    var rowHtmlById = new Map();
    list.forEach(function (tg) { rowHtmlById.set(tg.id, rowHtml(tg, maxSize)); });
    var rowKeys = list.map(function (tg) { return tg.id; });
    var viewKey = LANG + '\u0001' + S.sort + '\u0001' + rowKeys.join('\u0001');
    if (host.__stListKey === viewKey) {
      var currentRows = host.querySelectorAll('.row');
      var rowHtmls = rowKeys.map(function (id) { return rowHtmlById.get(id); });
      if (patchKeyedNodes(currentRows, 'data-id', rowKeys, rowHtmls)) {
        if (S.sort === 'group') {
          var totals = {};
          list.forEach(function (tg) { totals[tg.group] = (totals[tg.group] || 0) + (Number(S.sizes[tg.id]) || 0); });
          $$('.group-head', host).forEach(function (head) {
            var count = head.querySelector('.gh-count');
            if (count) count.textContent = fmtBytes(totals[head.getAttribute('data-group')] || 0);
          });
        }
        return;
      }
    }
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
        html += '<div class="group-head" data-group="' + esc(g) + '">' +
          '<span class="gh-dot" style="background:' + groupColor(g) + '"></span>' +
          '<span class="gh-name">' + esc(items[0].groupName) + '</span>' +
          '<span class="gh-count">' + esc(fmtBytes(sum)) + '</span>' +
          '</div>';
        html += items.map(function (tg) { return rowHtmlById.get(tg.id); }).join('');
      });
    } else {
      html = rowKeys.map(function (id) { return rowHtmlById.get(id); }).join('');
    }

    // Вход анимируем только при первом рендере (не при каждом вводе поиска/пересортировке)
    var firstRender = !host.querySelector('.row, .group-head');
    host.innerHTML = html;
    host.__stListKey = viewKey;
    $$('.row', host).forEach(function (el, i) { el.__stHtml = rowHtmlById.get(list[i].id); });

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
