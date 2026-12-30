// Content Script for Portal Médico opened in Firefox (Web version or localhost)
// Only transmits Anamnesis, Exploración, and Actuación when the user explicitly clicked
// "INICIAR SINCRONIZACIÓN CON AVIS" in Portal Médico (dataset.avisSyncActive === 'true').

(function () {
  if (window.__PORTAL_MEDICO_WEB_READER_LOADED__) return;
  window.__PORTAL_MEDICO_WEB_READER_LOADED__ = true;

  if (window !== window.top) return;

  // Always handle active AVIS patient import requests from Portal Médico Web via window.postMessage
  // (Structured clone avoids Firefox Xray Vision blocking CustomEvent.detail objects across compartments)
  window.addEventListener('message', (ev) => {
    if (ev.source !== window || !ev.data || ev.data.type !== 'PM_AVIS_ACTIVE_PATIENT_REQ') return;
    const requestId = String(ev.data.requestId || '');
    browser.runtime.sendMessage({ type: 'PORTAL_WEB_GET_ACTIVE_PATIENT' }).then((resp) => {
      window.postMessage({
        type: 'PM_AVIS_ACTIVE_PATIENT_RES',
        requestId,
        ok: Boolean(resp && resp.ok && resp.patient),
        patient: (resp && resp.patient) ? {
          nombre: String(resp.patient.nombre || ''),
          rut: String(resp.patient.rut || ''),
          edad: String(resp.patient.edad || ''),
          edadNum: typeof resp.patient.edadNum === 'number' ? resp.patient.edadNum : null,
          sexo: String(resp.patient.sexo || ''),
          prevision: String(resp.patient.prevision || ''),
        } : null,
      }, '*');
    }).catch(() => {
      window.postMessage({
        type: 'PM_AVIS_ACTIVE_PATIENT_RES',
        requestId,
        ok: false,
        patient: null,
      }, '*');
    });
  });

  function findLabFieldsInPage() {
    const dateIds = ['laboratorioFecha', 'ultimoLaboratorioFecha', 'fechaExamenLaboratorio', 'examenesFecha', 'fechaLaboratorio'];
    const textIds = ['laboratorioResultados', 'ultimoLaboratorioResultados', 'resultadosLaboratorio', 'examenes'];
    let dateInput = null;
    for (const k of dateIds) {
      const el = document.getElementById(k) || document.querySelector('input[name="' + k + '"]');
      if (el && el.tagName === 'INPUT') { dateInput = el; break; }
    }
    let textInput = null;
    for (const k of textIds) {
      const el = document.getElementById(k) || document.querySelector('textarea[name="' + k + '"]');
      if (el && el.tagName === 'TEXTAREA') { textInput = el; break; }
    }
    if (!textInput) {
      textInput = document.querySelector('textarea[placeholder*="laboratorio" i]');
    }
    if (!textInput) {
      const headers = Array.from(document.querySelectorAll('label, h3, h4'));
      for (const h of headers) {
        const txt = (h.textContent || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[:*]/g, '').trim().toUpperCase();
        if (txt === 'LABORATORIO' || txt === 'FECHA EXAMEN LABORATORIO') {
          let box = h.parentElement;
          for (let d = 0; d < 3 && box; d++) {
            if (!dateInput) {
              const inp = box.querySelector('input[type="date"]');
              if (inp) dateInput = inp;
            }
            if (!textInput) {
              const ta = box.querySelector('textarea');
              if (ta) textInput = ta;
            }
            if (dateInput && textInput) break;
            box = box.parentElement;
          }
          if (textInput) break;
        }
      }
    }
    return { dateInput, textInput };
  }

  function isPortalMedicoPage() {
    const title = (document.title || '').toUpperCase();
    if (title.includes('PORTAL MÉDICO') || title.includes('PORTAL MEDICO')) return true;
    const host = (location.hostname || '').toLowerCase();
    if (host.includes('portalmedico') || host === 'localhost' || host === '127.0.0.1') {
      if (document.getElementById('root') && (document.querySelector('textarea') || title.includes('PORTAL'))) {
        return true;
      }
    }
    return false;
  }

  // Always respond to live lab ping/import from background.js (even if extension was reloaded after tab opened)
  browser.runtime.onMessage.addListener((msg) => {
    if (!msg) return;
    if (msg.type === 'PORTAL_WEB_PING_LAB') {
      if (!isPortalMedicoPage()) return;
      const hasDataset = document.documentElement.dataset.portalLabActive === 'true';
      const fields = findLabFieldsInPage();
      const active = hasDataset || Boolean(fields.textInput);
      return Promise.resolve({ active, source: document.title || 'Portal Médico' });
    }
    if (msg.type === 'PORTAL_WEB_IMPORT_LAB' && msg.payload) {
      if (!isPortalMedicoPage()) return;
      try {
        window.dispatchEvent(new CustomEvent('portalmedico-import-lab', { detail: msg.payload }));
        // Also ensure direct fill if page listener wasn't mounted yet
        const { dateInput, textInput } = findLabFieldsInPage();
        if (textInput) {
          if (dateInput && msg.payload.dateISO && dateInput.value !== msg.payload.dateISO) {
            const desc = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value');
            if (desc && desc.set) desc.set.call(dateInput, msg.payload.dateISO);
            else dateInput.value = msg.payload.dateISO;
            dateInput.dispatchEvent(new Event('input', { bubbles: true }));
            dateInput.dispatchEvent(new Event('change', { bubbles: true }));
          }
          if (typeof msg.payload.resultsText === 'string' && textInput.value !== msg.payload.resultsText) {
            const desc = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value');
            if (desc && desc.set) desc.set.call(textInput, msg.payload.resultsText);
            else textInput.value = msg.payload.resultsText;
            textInput.dispatchEvent(new Event('input', { bubbles: true }));
            textInput.dispatchEvent(new Event('change', { bubbles: true }));
          }
          return Promise.resolve({ ok: true });
        }
        return Promise.resolve({ ok: document.documentElement.dataset.portalLabActive === 'true' });
      } catch (_) {
        return Promise.resolve({ ok: false });
      }
    }
  });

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

    // Receive live AVIS Lista de Consulta updates & CYB lab imports from background.js
    browser.runtime.onMessage.addListener((msg) => {
      if (msg && msg.type === 'PORTAL_WEB_AGENDA' && msg.payload) {
        deliverAgendaToPage(msg.payload);
        return Promise.resolve({ ok: true });
      }
      if (msg && msg.type === 'PORTAL_WEB_IMPORT_LAB' && msg.payload) {
        try {
          window.dispatchEvent(new CustomEvent('portalmedico-import-lab', { detail: msg.payload }));
          return Promise.resolve({ ok: true });
        } catch (_) {
          return Promise.resolve({ ok: false });
        }
      }
    });

    // Forward active lab form status from Portal Médico Web to background.js
    window.addEventListener('portalmedico-lab-status', (ev) => {
      const detail = (ev && ev.detail) || {};
      browser.runtime.sendMessage({
        type: 'PORTAL_WEB_LAB_STATUS',
        active: Boolean(detail.active),
        source: String(detail.source || 'Portal Médico Web'),
      }).catch(() => {});
    });

    // Emit initial lab status if already active on load
    if (document.documentElement.dataset.portalLabActive === 'true') {
      browser.runtime.sendMessage({
        type: 'PORTAL_WEB_LAB_STATUS',
        active: true,
        source: document.title || 'Portal Médico Web',
      }).catch(() => {});
    }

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
      browser.runtime.sendMessage({
        type: 'PORTAL_WEB_LAB_STATUS',
        active: false,
        source: '',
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
