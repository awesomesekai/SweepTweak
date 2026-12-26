  /* ---------------- novice optimization questionnaire ---------------- */
  function openOptimizationChooser() {
    if (S.modalOpen) return Promise.resolve(null);
    var noviceCard =
      '<button type="button" class="opt-mode-card is-novice" data-act="0">' +
        '<span class="opt-mode-aura" aria-hidden="true"></span>' +
        '<span class="opt-mode-top">' +
          '<span class="opt-mode-icon"><svg class="icon"><use href="#i-spark"/></svg></span>' +
          '<span class="opt-mode-badge">' + esc(t('quiz.recommended')) + '</span>' +
        '</span>' +
        '<span class="opt-mode-name">' + esc(t('quiz.novice')) + '</span>' +
        '<span class="opt-mode-desc">' + esc(t('quiz.noviceDesc')) + '</span>' +
        '<span class="opt-mode-meta"><svg class="icon"><use href="#i-clock"/></svg>' +
          esc(t('quiz.noviceMeta', { n: OPT_QUIZ.length })) + '</span>' +
        '<span class="opt-mode-go">' + esc(t('quiz.noviceCta')) +
          '<svg class="icon"><use href="#i-chevron-right"/></svg></span>' +
      '</button>';
    var expertCard =
      '<button type="button" class="opt-mode-card is-expert" data-act="1">' +
        '<span class="opt-mode-aura" aria-hidden="true"></span>' +
        '<span class="opt-mode-top">' +
          '<span class="opt-mode-icon"><svg class="icon"><use href="#i-sliders"/></svg></span>' +
          '<span class="opt-mode-kicker">' + esc(t('quiz.expertKicker')) + '</span>' +
        '</span>' +
        '<span class="opt-mode-name">' + esc(t('quiz.expert')) + '</span>' +
        '<span class="opt-mode-desc">' + esc(t('quiz.expertDesc')) + '</span>' +
        '<span class="opt-mode-meta"><svg class="icon"><use href="#i-layers"/></svg>' +
          esc(t('quiz.expertMeta', { n: OPT_TWEAKS.length })) + '</span>' +
        '<span class="opt-mode-go">' + esc(t('quiz.expertCta')) +
          '<svg class="icon"><use href="#i-chevron-right"/></svg></span>' +
      '</button>';
    var body =
      '<div class="opt-mode-lead">' +
        '<span class="opt-mode-eyebrow">' + esc(t('quiz.eyebrow')) + '</span>' +
        '<p>' + esc(t('quiz.chooseBody')) + '</p>' +
      '</div>' +
      '<div class="opt-mode-grid">' + noviceCard + expertCard + '</div>' +
      '<div class="opt-mode-trust">' +
        '<svg class="icon"><use href="#i-shield-check"/></svg>' +
        '<span>' + esc(t('quiz.trust')) + '</span>' +
      '</div>';
    return openModal({
      title: t('quiz.chooseTitle'),
      body: body,
      icon: 'i-bolt',
      accent: true,
      className: 'opt-mode-modal',
      actions: [
        { label: t('quiz.novice'), kind: 'primary', value: 'novice' },
        { label: t('quiz.expert'), kind: 'quiet', value: 'expert' },
        { label: t('btn.cancel'), kind: 'quiet', value: false }
      ]
    }).then(function (choice) {
      if (choice === 'expert') { setView('optimize'); return null; }
      if (choice === 'novice') {
        return loadOptimize(true).then(function () { return quizAsk(0, {}); });
      }
      return null;
    });
  }

  function quizAsk(index, answers) {
    if (index >= OPT_QUIZ.length) return quizConfirm(answers);
    if (S.modalOpen) return Promise.resolve(null);
    var q = OPT_QUIZ[index];
    var loc = (LANG === 'en' ? q.en : q.ru) || q.ru;
    var total = OPT_QUIZ.length;
    var pad2 = function (n) { return (n < 10 ? '0' : '') + n; };
    var segs = '';
    for (var si = 0; si < total; si++) {
      segs += '<span class="quiz-seg' + (si < index ? ' is-done' : (si === index ? ' is-current' : '')) + '"></span>';
    }
    var body = '<div class="quiz-shell">' +
      '<div class="quiz-top">' +
        '<span class="quiz-eyebrow">' + esc(t('quiz.eyebrow')) + '</span>' +
        '<span class="quiz-count"><b>' + pad2(index + 1) + '</b><span>/ ' + pad2(total) + '</span></span>' +
      '</div>' +
      '<div class="quiz-progressbar" role="progressbar" aria-label="' + esc(t('quiz.stepTitle', { n: index + 1, total: total })) + '" aria-valuemin="1" aria-valuemax="' + total + '" aria-valuenow="' + (index + 1) + '">' + segs + '</div>' +
      '<div class="quiz-stage">' +
        '<span class="quiz-stage-icon"><svg class="icon"><use href="#' + (q.icon || 'i-spark') + '"/></svg></span>' +
        '<h3 class="quiz-question">' + esc(loc.question) + '</h3>' +
        '<p class="quiz-hint">' + esc(loc.hint) + '</p>' +
      '</div>' +
      '<p class="quiz-footnote"><svg class="icon"><use href="#i-' + (index > 0 ? 'chevron-left' : 'shield-check') + '"/></svg>' +
        esc(index > 0 ? t('quiz.backHint') : t('quiz.trust')) + '</p>' +
    '</div>';
    var actions = [];
    if (index > 0) actions.push({ label: t('quiz.back'), kind: 'quiet', value: 'back' });
    actions.push({ label: t('quiz.yes'), kind: 'primary', value: true });
    actions.push({ label: t('quiz.no'), kind: 'quiet', value: false });
    return openModal({ title: t('quiz.title'), body: body, icon: 'i-spark', accent: true, className: 'quiz-modal', actions: actions })
      .then(function (answer) {
        if (answer === 'back' && index > 0) return quizAsk(index - 1, answers);
        if (answer === true || answer === false) {
          answers[q.id] = answer;
          return quizAsk(index + 1, answers);
        }
        return null;
      });
  }

  function quizWantedIds(answers) {
    var wanted = {};
    OPT_QUIZ.forEach(function (q) {
      var answer = answers[q.id];
      var ids = answer === true ? q.yes : (answer === false ? q.no : []);
      arr(ids).forEach(function (id) { wanted[id] = true; });
    });
    return Object.keys(wanted).filter(function (id) {
      var def = optDef(id);
      var st = optState(id);
      if (!def || !st || st.active || st.available === false) return false;
      if (def.admin && !(S.optimize && S.optimize.admin)) return false;
      return true;
    });
  }

  function quizConfirm(answers) {
    if (S.modalOpen) return Promise.resolve(null);
    var ids = quizWantedIds(answers);
    if (!ids.length) {
      return openModal({
        title: t('quiz.confirmTitle'),
        body: '<div class="quiz-empty"><span class="quiz-empty-icon"><svg class="icon"><use href="#i-check"/></svg></span><p>' + esc(t('quiz.confirmNone')) + '</p></div>',
        icon: 'i-check',
        accent: true,
        className: 'quiz-confirm-modal',
        actions: [{ label: t('btn.close'), kind: 'primary', value: true }]
      });
    }
    var changes = ids.map(function (id) {
      var def = optDef(id);
      var cat = optCat(def.cat);
      var catName = cat ? optText(cat).title : '';
      return '<div class="quiz-change">' +
        '<span class="quiz-change-mark"><svg class="icon"><use href="#i-check"/></svg></span>' +
        '<span class="quiz-change-copy"><b>' + esc(optText(def).title) + '</b>' +
          (catName ? '<span>' + esc(catName) + '</span>' : '') + '</span></div>';
    }).join('');
    var body = '<div class="quiz-confirm-summary">' +
        '<span class="quiz-confirm-icon"><svg class="icon"><use href="#i-shield-check"/></svg></span>' +
        '<div><p class="quiz-confirm-lead">' + esc(t('quiz.confirmBody', { n: ids.length })) + '</p>' +
        '<p class="quiz-hint">' + esc(t('quiz.confirmHint')) + '</p></div>' +
      '</div>' +
      '<div class="quiz-changes-head"><span>' + esc(t('quiz.changesLabel')) + '</span><span class="quiz-changes-count">' + ids.length + '</span></div>' +
      '<div class="quiz-changes">' + changes + '</div>';
    return openModal({
      title: t('quiz.confirmTitle'),
      body: body,
      icon: 'i-shield-check',
      accent: true,
      className: 'quiz-confirm-modal',
      actions: [
        { label: t('btn.cancel'), kind: 'quiet', value: false },
        { label: t('quiz.confirmBtn'), kind: 'primary', value: true }
      ]
    }).then(function (answer) {
      if (answer !== true) return null;
      S.optSelected = {};
      ids.forEach(function (id) { S.optSelected[id] = true; });
      setView('optimize');
      applyOptimizationSelection();
      return null;
    });
  }

  function bindOptimizeEvents() {
    var view = document.querySelector('.view[data-view="optimize"]');
    if (!view) return;
    function onClick(e) {
      var closest = e.target.closest ? e.target.closest.bind(e.target) : null;
      if (!closest) return;
      var cat = closest('[data-opt-cat]');
      if (cat) { S.optCat = cat.getAttribute('data-opt-cat'); S.optAnimate = true; renderOptimize(); return; }
      var details = closest('[data-opt-details]');
      if (details) { openOptDrawer(details.getAttribute('data-opt-details')); return; }
      if (closest('#opt-drawer-close')) { closeOptDrawer(); return; }
      var action = closest('[data-opt-action], [data-opt-toggle]');
      if (action && !action.disabled) {
        var id = action.getAttribute('data-opt-action') || action.getAttribute('data-opt-toggle');
        toggleOptimizationTweak(id);
        return;
      }
      if (e.target && e.target.id === 'opt-overlay') closeOptDrawer();
    }
    view.addEventListener('click', onClick);
    var overlay = $('#opt-overlay');
    if (overlay) overlay.addEventListener('click', onClick);
    var applyBtn = $('#opt-batch-apply');
    if (applyBtn) applyBtn.addEventListener('click', applyOptimizationSelection);
    var clearBtn = $('#opt-batch-clear');
    if (clearBtn) clearBtn.addEventListener('click', function () {
      if (S.optBatchBusy) return;
      S.optSelected = {};
      renderOptimize();
    });
    var later = $('#opt-reboot-later');
    if (later) later.addEventListener('click', hideRebootModal);
    var now = $('#opt-reboot-now');
    if (now) now.addEventListener('click', rebootComputer);
    var rebootModal = $('#opt-reboot-modal');
    if (rebootModal) rebootModal.addEventListener('click', function (e) {
      if (e.target === rebootModal) hideRebootModal();
    });
    var failClose = $('#opt-fail-close');
    if (failClose) failClose.addEventListener('click', hideOptFailures);
    var failModal = $('#opt-fail-modal');
    if (failModal) failModal.addEventListener('click', function (e) {
      if (e.target === failModal) hideOptFailures();
    });
    var snapshotsOpen = $('#opt-snapshots-open');
    if (snapshotsOpen) snapshotsOpen.addEventListener('click', openOptSnapshots);
    var snapshotsClose = $('#opt-snapshots-close');
    if (snapshotsClose) snapshotsClose.addEventListener('click', closeOptSnapshots);
    var snapshotsModal = $('#opt-snapshots-modal');
    if (snapshotsModal) snapshotsModal.addEventListener('click', function (e) {
      if (e.target === snapshotsModal) closeOptSnapshots();
    });
    var snapCreateForm = $('#opt-snap-create-form');
    if (snapCreateForm) snapCreateForm.addEventListener('submit', createOptimizationSnapshot);
    var snapList = $('#opt-snap-list');
    if (snapList) snapList.addEventListener('click', function (e) {
      var restore = e.target.closest ? e.target.closest('[data-snap-restore]') : null;
      if (restore) { restoreOptimizationSnapshot(restore.getAttribute('data-snap-restore')); return; }
      var del = e.target.closest ? e.target.closest('[data-snap-delete]') : null;
      if (del) deleteOptimizationSnapshot(del.getAttribute('data-snap-delete'));
    });
    document.addEventListener('keydown', function (e) {
      var failModal = $('#opt-fail-modal');
      var snapModal = $('#opt-snapshots-modal');
      var modal = $('#opt-reboot-modal');
      var activeDialog = null;
      if (failModal && !failModal.hidden) activeDialog = failModal;
      else if (snapModal && !snapModal.hidden) activeDialog = snapModal;
      else if (modal && !modal.hidden) activeDialog = modal;
      else if (S.optDetail && S.view === 'optimize') activeDialog = $('#opt-overlay');
      if (e.key === 'Escape') {
        if (failModal && !failModal.hidden) { hideOptFailures(); return; }
        if (snapModal && !snapModal.hidden) { closeOptSnapshots(); return; }
        if (modal && !modal.hidden) { hideRebootModal(); return; }
        if (S.optDetail && S.view === 'optimize') closeOptDrawer();
      }
      if (e.key === 'Tab' && activeDialog) trapFocus(e, activeDialog);
    });
  }
