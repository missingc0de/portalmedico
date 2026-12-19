// Content Script that detects Portal Médico opened in any Firefox tab (web version or localhost)
// and streams Anamnesis, Exploración, and Actuación directly to background.js in real time.

(function () {
  if (window.__PORTAL_MEDICO_WEB_READER_LOADED__) return;
  window.__PORTAL_MEDICO_WEB_READER_LOADED__ = true;

  // Only run in top-level window for Portal Médico web tabs
  if (window !== window.top) return;

  function normalizeLabel(text) {
    return (text || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[:*]/g, '')
      .trim()
      .toUpperCase();
  }

  function isPortalMedicoPage() {
    const title = (document.title || '').toUpperCase();
    if (title.includes('PORTAL MÉDICO') || title.includes('PORTAL MEDICO')) return true;
    const host = (location.hostname || '').toLowerCase();
    if (host.includes('portalmedico')) return true;
    return false;
  }

  function findSummaryTextareas() {
    const result = { anamnesis: null, exploracion: null, actuacion: null };

    const byId = {
      anamnesis: document.getElementById('anamnesisText'),
      exploracion: document.getElementById('exploracionText'),
      actuacion: document.getElementById('actuacionText'),
    };
    if (byId.anamnesis && byId.anamnesis.tagName === 'TEXTAREA') result.anamnesis = byId.anamnesis;
    if (byId.exploracion && byId.exploracion.tagName === 'TEXTAREA') result.exploracion = byId.exploracion;
    if (byId.actuacion && byId.actuacion.tagName === 'TEXTAREA') result.actuacion = byId.actuacion;

    if (result.anamnesis && result.exploracion && result.actuacion) return result;

    const targetMap = {
      ANAMNESIS: 'anamnesis',
      EXPLORACION: 'exploracion',
      ACTUACION: 'actuacion',
    };

    const labels = Array.from(document.querySelectorAll('label'));
    for (const label of labels) {
      const norm = normalizeLabel(label.textContent || '');
      const key = targetMap[norm];
      if (!key) continue;

      let container = label.parentElement;
      let candidate = null;
      for (let depth = 0; depth < 3 && container; depth++) {
        const textareas = container.querySelectorAll('textarea');
        if (textareas.length === 1) {
          candidate = textareas[0];
          break;
        }
        container = container.parentElement;
      }
      if (!candidate) continue;

      const isSummaryStyle = (candidate.className || '').includes('font-mono') || !candidate.closest('form');
      if (!result[key] || isSummaryStyle) {
        result[key] = candidate;
      }
    }

    return result;
  }

  if (!isPortalMedicoPage()) {
    // Re-check once after SPA hydration (React sets document.title = 'PORTAL MÉDICO')
    setTimeout(() => {
      if (isPortalMedicoPage()) startWatching();
    }, 1500);
    return;
  }

  startWatching();

  function startWatching() {
    if (window.__PORTAL_MEDICO_WEB_WATCHING__) return;
    window.__PORTAL_MEDICO_WEB_WATCHING__ = true;

    let lastSerialized = '';
    let debounceTimer = null;

    // Announce that Portal Médico Web is open in this tab
    browser.runtime.sendMessage({ type: 'PORTAL_WEB_READY' }).catch(() => {});

    function readAndSend(force) {
      const { anamnesis, exploracion, actuacion } = findSummaryTextareas();
      if (!anamnesis && !exploracion && !actuacion) return;

      const payload = {
        anamnesis: anamnesis ? anamnesis.value : '',
        exploracion: exploracion ? exploracion.value : '',
        actuacion: actuacion ? actuacion.value : '',
        source: 'Portal Médico Web',
      };

      const serialized = `${payload.anamnesis}\u0000${payload.exploracion}\u0000${payload.actuacion}`;
      if (!force && serialized === lastSerialized) return;
      lastSerialized = serialized;

      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        browser.runtime.sendMessage({
          type: 'PORTAL_WEB_UPDATE',
          payload,
          force: Boolean(force),
        }).catch(() => {});
      }, force ? 0 : 180);
    }

    setInterval(() => readAndSend(false), 350);
    document.addEventListener('input', () => readAndSend(false), true);

    browser.runtime.onMessage.addListener((msg) => {
      if (msg && msg.type === 'PORTAL_WEB_PULL') {
        readAndSend(true);
        return Promise.resolve({ ok: true });
      }
    });
  }
})();
