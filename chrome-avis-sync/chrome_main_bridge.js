// Runs in Chrome MV3 MAIN world on AVIS frames to invoke native AVIS page functions
// (equivalent to Firefox's window.wrappedJSObject).
(function () {
  if (window.__PORTAL_MEDICO_CHROME_MAIN_BRIDGE__) return;
  window.__PORTAL_MEDICO_CHROME_MAIN_BRIDGE__ = true;

  window.addEventListener('pm-avis-main-exec', (ev) => {
    const detail = (ev && ev.detail) || {};
    const fnName = detail.fn;
    const args = Array.isArray(detail.args) ? detail.args : [];
    if (!fnName) return;
    try {
      const fn = window[fnName];
      if (typeof fn === 'function') {
        fn.apply(window, args);
      }
    } catch (_) {}
  });
})();
