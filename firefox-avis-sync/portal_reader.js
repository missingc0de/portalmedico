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

    function deliverAgendaToPage(agendaPayload) {
      if (!agendaPayload || !Array.isArray(agendaPayload.patients)) return;
      try {
        localStorage.setItem('portalmedico_avis_agenda_cache', JSON.stringify(agendaPayload));
      } catch (_) {}
      try {
        window.dispatchEvent(new CustomEvent('portalmedico-avis-agenda', { detail: agendaPayload }));
      } catch (_) {}
    }

    // Receive live AVIS Lista de Consulta updates from background.js
    browser.runtime.onMessage.addListener((msg) => {
      if (msg && msg.type === 'PORTAL_WEB_AGENDA' && msg.payload) {
        deliverAgendaToPage(msg.payload);
        return Promise.resolve({ ok: true });
      }
    });

    // Allow Portal Médico Web to request the latest agenda on demand (e.g. when opening Mis Pacientes)
    window.addEventListener('portalmedico-request-avis-agenda', () => {
      browser.runtime.sendMessage({ type: 'PORTAL_WEB_GET_AGENDA' }).then((resp) => {
        if (resp && resp.payload) {
          deliverAgendaToPage(resp.payload);
        }
      }).catch(() => {});
    });

    // Forward remote AVIS actions from Portal Médico Web (Mis Pacientes) to background.js
    window.addEventListener('portalmedico-avis-command', (ev) => {
      const cmd = (ev && ev.detail) || {};
      if (!cmd.action) return;
      browser.runtime.sendMessage({
        type: 'PORTAL_WEB_COMMAND',
        command: cmd,
      }).catch(() => {});
    });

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
