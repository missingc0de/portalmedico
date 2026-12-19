// Content Script for AVIS Historia Clínica (runs in all_frames: true)
// Targets ONLY #cmbAnamnesis, #cmbExploracion, and #cmbActuacion inside AVIS MEAP frame (#frmListaMeap).
// Never touches #cmbMotivos or #cmbDiagnostico.

(function () {
  if (window.__PORTAL_MEDICO_AVIS_SYNC_LOADED__) return;
  window.__PORTAL_MEDICO_AVIS_SYNC_LOADED__ = true;

  const FIELD_IDS = {
    anamnesis: 'cmbAnamnesis',
    exploracion: 'cmbExploracion',
    actuacion: 'cmbActuacion',
  };

  function getTargetFieldsInDoc(doc) {
    if (!doc) return null;
    const anamnesis = doc.getElementById(FIELD_IDS.anamnesis);
    const exploracion = doc.getElementById(FIELD_IDS.exploracion);
    const actuacion = doc.getElementById(FIELD_IDS.actuacion);
    if (anamnesis || exploracion || actuacion) {
      return { anamnesis, exploracion, actuacion, doc };
    }
    return null;
  }

  // Find fields in this frame directly, or traverse AVIS's #hc_derecha -> #frmListaMeap iframes if accessible
  function findAvisFields() {
    const direct = getTargetFieldsInDoc(document);
    if (direct) return direct;

    try {
      const hcDerecha = document.getElementById('hc_derecha');
      if (hcDerecha && hcDerecha.contentDocument) {
        const inDerecha = getTargetFieldsInDoc(hcDerecha.contentDocument);
        if (inDerecha) return inDerecha;

        const frmListaMeap = hcDerecha.contentDocument.getElementById('frmListaMeap');
        if (frmListaMeap && frmListaMeap.contentDocument) {
          const inMeap = getTargetFieldsInDoc(frmListaMeap.contentDocument);
          if (inMeap) return inMeap;
        }
      }
    } catch (_) {
      // Cross-origin frame access ignored
    }

    try {
      const frmListaMeap = document.getElementById('frmListaMeap');
      if (frmListaMeap && frmListaMeap.contentDocument) {
        const inMeap = getTargetFieldsInDoc(frmListaMeap.contentDocument);
        if (inMeap) return inMeap;
      }
    } catch (_) {}

    return null;
  }

  function setNativeFieldValue(el, value) {
    if (!el) return false;
    const strVal = value == null ? '' : String(value);
    if (el.value === strVal) return false;

    const prevScrollTop = el.scrollTop;

    try {
      const proto = el.tagName === 'TEXTAREA'
        ? window.HTMLTextAreaElement.prototype
        : window.HTMLInputElement.prototype;
      const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
      if (descriptor && typeof descriptor.set === 'function') {
        descriptor.set.call(el, strVal);
      } else {
        el.value = strVal;
      }
    } catch (_) {
      el.value = strVal;
    }

    try {
      el.scrollTop = prevScrollTop;
    } catch (_) {}

    // Fire standard DOM events so AVIS / jQuery / ColdFusion listeners detect the change
    const events = ['input', 'change', 'keyup'];
    for (const evName of events) {
      try {
        el.dispatchEvent(new Event(evName, { bubbles: true, cancelable: true }));
      } catch (_) {}
    }

    // Also notify jQuery if present on the page (AVIS uses jQuery 1.11.1)
    try {
      const win = el.ownerDocument && el.ownerDocument.defaultView;
      if (win && win.jQuery) {
        win.jQuery(el).trigger('input').trigger('change');
      }
    } catch (_) {}

    return true;
  }

  let notifiedReady = false;
  function announceIfAvisFrame() {
    const fields = getTargetFieldsInDoc(document);
    if (fields && !notifiedReady) {
      notifiedReady = true;
      let pageTitle = document.title || '';
      try {
        if (window.top && window.top.document && window.top.document.title) {
          pageTitle = window.top.document.title;
        }
      } catch (_) {}
      browser.runtime.sendMessage({
        type: 'AVIS_FRAME_READY',
        title: pageTitle,
      }).catch(() => {});
    }
  }

  // Initial detection + observer for dynamically loaded MEAP forms
  announceIfAvisFrame();
  const observer = new MutationObserver(() => {
    if (!notifiedReady) {
      announceIfAvisFrame();
    }
  });
  if (document.documentElement) {
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }
  // Stop observing non-AVIS pages after 15 seconds to keep zero overhead
  setTimeout(() => {
    if (!notifiedReady) observer.disconnect();
  }, 15000);

  // Listen for live sync updates from background.js (works even when Firefox is minimized!)
  browser.runtime.onMessage.addListener((msg) => {
    if (!msg || msg.type !== 'AVIS_APPLY_FIELDS') return;

    // Prefer acting directly in the frame that owns #cmbAnamnesis / #cmbExploracion / #cmbActuacion
    const fields = getTargetFieldsInDoc(document) || findAvisFields();
    if (!fields) return;

    const payload = msg.payload || {};
    const allowEmpty = Boolean(msg.syncEmpty);
    let updatedCount = 0;

    if (fields.anamnesis && (allowEmpty || payload.anamnesis !== '')) {
      if (setNativeFieldValue(fields.anamnesis, payload.anamnesis)) updatedCount++;
    }
    if (fields.exploracion && (allowEmpty || payload.exploracion !== '')) {
      if (setNativeFieldValue(fields.exploracion, payload.exploracion)) updatedCount++;
    }
    if (fields.actuacion && (allowEmpty || payload.actuacion !== '')) {
      if (setNativeFieldValue(fields.actuacion, payload.actuacion)) updatedCount++;
    }

    return Promise.resolve({ found: true, updatedCount });
  });
})();
