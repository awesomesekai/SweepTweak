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
