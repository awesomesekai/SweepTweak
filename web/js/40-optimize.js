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
    var itemKeys = items.map(function (def) { return def.id; });
    var itemHtmls = items.map(function (def) { return optItemHtml(def, states[def.id] || {}); });
    var listEl = host.querySelector('.opt-list');
    var patched = false;
    if (listEl && !entering && listEl.children.length === itemKeys.length) {
      patched = patchKeyedNodes(listEl.children, 'data-opt-item', itemKeys, itemHtmls);
    }
    if (!patched) {
      host.innerHTML = '<div class="opt-list' + (entering ? ' is-enter' : '') + '">' + itemHtmls.join('') + '</div>';
      listEl = host.querySelector('.opt-list');
      for (var oi = 0; oi < listEl.children.length; oi++) listEl.children[oi].__stHtml = itemHtmls[oi];
    }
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
