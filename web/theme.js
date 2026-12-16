/* Тема и стиль применяются до отрисовки — без вспышки. */
(function () {
  try {
    var store = window.localStorage;
    function meta(name) {
      var el = document.querySelector('meta[name="' + name + '"]');
      return el ? String(el.getAttribute('content') || '') : '';
    }
    var serverTheme = meta('st-theme');
    var pref = serverTheme || store.getItem('st.theme') || store.getItem('lc.theme') || store.getItem('pcc.theme') || 'auto';
    if (pref !== 'auto' && pref !== 'light' && pref !== 'dark') pref = 'auto';
    var dark = pref === 'dark' ||
      (pref === 'auto' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.documentElement.dataset.themePref = pref;

    var styles = ['aurora', 'graphite'];
    var serverStyle = meta('st-style');
    var style = serverStyle || store.getItem('st.style') || store.getItem('lc.style') || 'aurora';
    if (styles.indexOf(style) < 0) style = 'aurora';
    document.documentElement.dataset.style = style;

    var serverLite = meta('st-lite');
    var lite;
    if (serverLite === '1' || serverLite.toLowerCase() === 'true') lite = true;
    else if (serverLite === '0' || serverLite.toLowerCase() === 'false') lite = false;
    else lite = store.getItem('st.lite') === '1' || store.getItem('lc.lite') === '1';
    if (lite) document.documentElement.dataset.lite = '1';
  } catch (e) {
    document.documentElement.dataset.theme = 'light';
    document.documentElement.dataset.style = 'aurora';
  }
})();
