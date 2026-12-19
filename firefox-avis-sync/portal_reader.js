// Content Script for Portal Médico opened in Firefox (Web version or localhost)
// Only transmits Anamnesis, Exploración, and Actuación when the user explicitly clicked
// "INICIAR SINCRONIZACIÓN CON AVIS" in Portal Médico (dataset.avisSyncActive === 'true').

(function () {
  if (window.__PORTAL_MEDICO_WEB_READER_LOADED__) return;
  window.__PORTAL_MEDICO_WEB_READER_LOADED__ = true;

  if (window !== window.top) return;

  function isPortalMedicoPage() {
    const title = (document.title || '').toUpperCase();
    if (title.includes('PORTAL MÉDICO') || title.includes('PORTAL MEDICO')) return true;
    const host = (location.hostname || '').toLowerCase();
    if (host.includes('portalmedico')) return true;
    return false;
  }

  function startListening() {
    if (window.__PORTAL_MEDICO_WEB_WATCHING__) return;
    window.__PORTAL_MEDICO_WEB_WATCHING__ = true;

    browser.runtime.sendMessage({ type: 'PORTAL_WEB_READY' }).catch(() => {});

    // Instant zero-latency listener for Portal Médico's Start/Update/Stop events
    window.addEventListener('portalmedico-avis-sync', (ev) => {
      const detail = (ev && ev.detail) || {};
      browser.runtime.sendMessage({
        type: 'PORTAL_WEB_UPDATE',
        payload: {
          active: Boolean(detail.active),
          anamnesis: String(detail.anamnesis || ''),
          exploracion: String(detail.exploracion || ''),
          actuacion: String(detail.actuacion || ''),
          parametros: (detail.parametros && typeof detail.parametros === 'object') ? detail.parametros : {},
          source: detail.source || 'Portal Médico Web',
        },
        force: Boolean(detail.force),
      }).catch(() => {});
    });

    // Notify stop if tab is closed or navigated away
    window.addEventListener('pagehide', () => {
      browser.runtime.sendMessage({
        type: 'PORTAL_WEB_UPDATE',
        payload: { active: false, anamnesis: '', exploracion: '', actuacion: '', source: '' },
      }).catch(() => {});
    });
  }

  if (isPortalMedicoPage()) {
    startListening();
  } else {
    setTimeout(() => {
      if (isPortalMedicoPage()) startListening();
    }, 1500);
  }
})();
