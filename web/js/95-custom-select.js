  /* ---------------- app-styled select controls ---------------- */
  var stOpenSelect = null;

  function stCloseSelect() {
    if (!stOpenSelect) return;
    var o = stOpenSelect;
    stOpenSelect = null;
    o.menu.hidden = true;
    o.btn.setAttribute('aria-expanded', 'false');
    o.wrap.classList.remove('is-open');
  }

  function stEnhanceSelect(sel) {
    if (!sel || sel.__stCustomSelect) return;
    sel.__stCustomSelect = true;
    sel.classList.add('st-select-native');
    sel.tabIndex = -1;
    sel.setAttribute('aria-hidden', 'true');
    var wrap = document.createElement('div');
    wrap.className = 'st-select';
    if (sel.style.flex) wrap.style.flex = sel.style.flex;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'st-select-btn';
    btn.setAttribute('aria-haspopup', 'listbox');
    btn.setAttribute('aria-expanded', 'false');
    var label = document.createElement('span');
    label.className = 'st-select-label';
    var caret = document.createElement('span');
    caret.className = 'st-select-caret';
    caret.setAttribute('aria-hidden', 'true');
    btn.appendChild(label);
    btn.appendChild(caret);
    var menu = document.createElement('div');
    menu.className = 'st-select-menu';
    menu.setAttribute('role', 'listbox');
    menu.hidden = true;
    menu.id = 'st-select-menu-' + Math.random().toString(36).slice(2, 8);
    btn.setAttribute('aria-controls', menu.id);
    sel.parentNode.insertBefore(wrap, sel);
    wrap.appendChild(sel);
    wrap.appendChild(btn);
    document.body.appendChild(menu);

    function selectedOption() {
      if (!sel.options || sel.options.length === 0) return null;
      var i = sel.selectedIndex;
      if (i < 0) i = 0;
      return sel.options[i] || null;
    }

    function sync() {
      var opt = selectedOption();
      label.textContent = opt ? String(opt.textContent || opt.label || opt.value || '') : '';
      btn.disabled = !!sel.disabled;
      btn.tabIndex = sel.disabled ? -1 : 0;
      var aria = sel.getAttribute('aria-label') || '';
      btn.setAttribute('aria-label', aria ? (aria + ': ' + label.textContent) : label.textContent);
      if (stOpenSelect && stOpenSelect.sel === sel && !menu.hidden) buildMenu();
    }

    function buildMenu() {
      menu.innerHTML = '';
      var opts = Array.prototype.slice.call(sel.options || []);
      opts.forEach(function (opt) {
        var item = document.createElement('button');
        item.type = 'button';
        item.className = 'st-select-option';
        item.setAttribute('role', 'option');
        item.setAttribute('aria-selected', opt.selected ? 'true' : 'false');
        item.textContent = String(opt.textContent || opt.label || opt.value || '');
        item.disabled = !!opt.disabled;
        item.addEventListener('click', function (e) {
          e.preventDefault();
          e.stopPropagation();
          var changed = sel.value !== opt.value;
          sel.value = opt.value;
          sync();
          if (changed) {
            try { sel.dispatchEvent(new Event('change', { bubbles: true })); } catch (err) { }
          }
          stCloseSelect();
          try { btn.focus(); } catch (err) { }
        });
        menu.appendChild(item);
      });
    }

    function placeMenu() {
      var r = btn.getBoundingClientRect();
      menu.style.minWidth = Math.max(160, r.width) + 'px';
      menu.style.maxWidth = Math.min(420, window.innerWidth - 16) + 'px';
      menu.style.left = Math.max(8, Math.min(r.left, window.innerWidth - menu.offsetWidth - 8)) + 'px';
      var top = r.bottom + 6;
      if (top + menu.offsetHeight > window.innerHeight - 8) top = Math.max(8, r.top - menu.offsetHeight - 6);
      menu.style.top = top + 'px';
    }

    function openMenu() {
      if (sel.disabled) return;
      if (stOpenSelect && stOpenSelect.sel === sel && !menu.hidden) { stCloseSelect(); return; }
      stCloseSelect();
      buildMenu();
      menu.hidden = false;
      btn.setAttribute('aria-expanded', 'true');
      wrap.classList.add('is-open');
      stOpenSelect = { sel: sel, menu: menu, btn: btn, wrap: wrap };
      placeMenu();
      var first = menu.querySelector('.st-select-option[aria-selected="true"]') || menu.querySelector('.st-select-option');
      if (first) { try { first.focus(); } catch (err) { } }
    }

    btn.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); openMenu(); });
    btn.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault(); openMenu();
      }
    });
    menu.addEventListener('keydown', function (e) {
      var items = Array.prototype.slice.call(menu.querySelectorAll('.st-select-option:not([disabled])'));
      var idx = items.indexOf(document.activeElement);
      if (e.key === 'Escape') { e.preventDefault(); stCloseSelect(); btn.focus(); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); if (items[idx + 1]) items[idx + 1].focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); if (items[idx - 1]) items[idx - 1].focus(); else btn.focus(); }
      else if (e.key === 'Tab') { stCloseSelect(); }
    });
    document.addEventListener('mousedown', function (e) {
      if (stOpenSelect && stOpenSelect.sel === sel && !wrap.contains(e.target) && !menu.contains(e.target)) stCloseSelect();
    });
    window.addEventListener('resize', stCloseSelect);
    window.addEventListener('scroll', function (e) { if (stOpenSelect && !stOpenSelect.menu.contains(e.target)) stCloseSelect(); }, true);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && stOpenSelect) stCloseSelect(); });
    sel.__stSync = sync;
    sel.addEventListener('change', sync);
    if (window.MutationObserver) {
      try {
        new MutationObserver(sync).observe(sel, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['disabled', 'aria-label', 'aria-labelledby'] });
      } catch (err) { }
    }
    sync();
  }

  function stEnhanceSelects(root) {
    var list = (root || document).querySelectorAll ? (root || document).querySelectorAll('select.select') : [];
    Array.prototype.forEach.call(list, stEnhanceSelect);
  }

  document.addEventListener('DOMContentLoaded', function () { stEnhanceSelects(document); });
