// Content Script for AVIS Historia Clínica (runs in all_frames: true)
// 1. MEAP frame (#frmListaMeap): targets ONLY #cmbAnamnesis, #cmbExploracion, and #cmbActuacion
//    (never touches #cmbMotivos or #cmbDiagnostico).
// 2. Parámetros Clínicos frame (FormListadoP / Lista Parámetros): targets ONLY homologous inputs:
//    - Peso (kg): txtIngreso1
//    - Talla (cm): txtIngreso2
//    - PAS (mmHg, before '/'): txtIngreso20
//    - PAD (mmHg, after '/'): txtIngreso21
//    - Frecuencia Cardíaca (lpm): txtIngreso22
//    - Circunferencia Cintura (cm): txtIngreso32
//    - Temperatura Axilar (°C): txtIngreso34
//    - Saturación O2 (%): txtIngreso49

(function () {
  if (window.__PORTAL_MEDICO_AVIS_SYNC_LOADED__) return;
  window.__PORTAL_MEDICO_AVIS_SYNC_LOADED__ = true;

  const FIELD_IDS = {
    anamnesis: 'cmbAnamnesis',
    exploracion: 'cmbExploracion',
    actuacion: 'cmbActuacion',
  };

  const PARAM_FIELD_MAP = {
    peso: 'txtIngreso1',
    talla: 'txtIngreso2',
    pas: 'txtIngreso20',
    pad: 'txtIngreso21',
    fc: 'txtIngreso22',
    cc: 'txtIngreso32',
    temp: 'txtIngreso34',
    satO2: 'txtIngreso49',
  };

  function getMeapFieldsInDoc(doc) {
    if (!doc) return null;
    const anamnesis = doc.getElementById(FIELD_IDS.anamnesis);
    const exploracion = doc.getElementById(FIELD_IDS.exploracion);
    const actuacion = doc.getElementById(FIELD_IDS.actuacion);
    if (anamnesis || exploracion || actuacion) {
      return { anamnesis, exploracion, actuacion, doc };
    }
    return null;
  }

  function getParamFieldsInDoc(doc) {
    if (!doc) return null;
    const form = doc.getElementById('FormListadoP');
    const found = {};
    let count = 0;
    for (const [key, id] of Object.entries(PARAM_FIELD_MAP)) {
      const el = doc.getElementById(id);
      if (el && el.tagName === 'INPUT' && el.type !== 'hidden') {
        found[key] = el;
        count++;
      }
    }
    if (count > 0 || form) {
      return count > 0 ? { fields: found, doc } : null;
    }
    return null;
  }

  // Fallback traversal from outer HC.cfm if same-origin
  function findMeapFields() {
    const direct = getMeapFieldsInDoc(document);
    if (direct) return direct;

    try {
      const hcDerecha = document.getElementById('hc_derecha');
      if (hcDerecha && hcDerecha.contentDocument) {
        const inDerecha = getMeapFieldsInDoc(hcDerecha.contentDocument);
        if (inDerecha) return inDerecha;

        const frmListaMeap = hcDerecha.contentDocument.getElementById('frmListaMeap');
        if (frmListaMeap && frmListaMeap.contentDocument) {
          const inMeap = getMeapFieldsInDoc(frmListaMeap.contentDocument);
          if (inMeap) return inMeap;
        }
      }
    } catch (_) {}

    try {
      const frmListaMeap = document.getElementById('frmListaMeap');
      if (frmListaMeap && frmListaMeap.contentDocument) {
        const inMeap = getMeapFieldsInDoc(frmListaMeap.contentDocument);
        if (inMeap) return inMeap;
      }
    } catch (_) {}

    return null;
  }

  function setNativeFieldValue(el, value, triggerKeyup = true) {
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

    const events = triggerKeyup ? ['input', 'change', 'keyup'] : ['input', 'change'];
    for (const evName of events) {
      try {
        if (evName === 'keyup') {
          el.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, cancelable: true }));
        } else {
          el.dispatchEvent(new Event(evName, { bubbles: true, cancelable: true }));
        }
      } catch (_) {}
    }

    // Notify jQuery if present on the page (AVIS uses jQuery 1.11.1)
    try {
      const win = el.ownerDocument && el.ownerDocument.defaultView;
      if (win && win.jQuery) {
        win.jQuery(el).trigger('input').trigger('change');
      }
    } catch (_) {}

    return true;
  }

  let notifiedMeap = false;
  let notifiedParams = false;

  function getTopTitle() {
    let pageTitle = document.title || '';
    try {
      if (window.top && window.top.document && window.top.document.title) {
        pageTitle = window.top.document.title;
      }
    } catch (_) {}
    return pageTitle;
  }

  function announceIfAvisFrame() {
    const meap = getMeapFieldsInDoc(document);
    if (meap && !notifiedMeap) {
      notifiedMeap = true;
      browser.runtime.sendMessage({
        type: 'AVIS_FRAME_READY',
        frameKind: 'meap',
        title: getTopTitle(),
      }).catch(() => {});
    }

    const params = getParamFieldsInDoc(document);
    if (params && !notifiedParams) {
      notifiedParams = true;
      browser.runtime.sendMessage({
        type: 'AVIS_FRAME_READY',
        frameKind: 'params',
        title: getTopTitle(),
      }).catch(() => {});
    }
  }

  announceIfAvisFrame();
  const observer = new MutationObserver(() => {
    if (!notifiedMeap || !notifiedParams) {
      announceIfAvisFrame();
    }
  });
  if (document.documentElement) {
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }
  setTimeout(() => {
    if (!notifiedMeap && !notifiedParams) observer.disconnect();
  }, 15000);

  // Listen for live sync updates from background.js (works even when Firefox is minimized!)
  browser.runtime.onMessage.addListener((msg) => {
    if (!msg || msg.type !== 'AVIS_APPLY_FIELDS') return;

    const payload = msg.payload || {};
    const allowEmpty = Boolean(msg.syncEmpty);
    let foundAny = false;
    let updatedCount = 0;

    // 1. Apply MEAP fields (Anamnesis, Exploración, Actuación)
    const meap = getMeapFieldsInDoc(document) || findMeapFields();
    if (meap) {
      foundAny = true;
      if (meap.anamnesis && (allowEmpty || payload.anamnesis !== '')) {
        if (setNativeFieldValue(meap.anamnesis, payload.anamnesis)) updatedCount++;
      }
      if (meap.exploracion && (allowEmpty || payload.exploracion !== '')) {
        if (setNativeFieldValue(meap.exploracion, payload.exploracion)) updatedCount++;
      }
      if (meap.actuacion && (allowEmpty || payload.actuacion !== '')) {
        if (setNativeFieldValue(meap.actuacion, payload.actuacion)) updatedCount++;
      }
    }

    // 2. Apply Clinical Parameters (Parámetros Clínicos: Peso, Talla, PAS, PAD, FC, CC, T. Axilar, Sat O2)
    const paramsInfo = getParamFieldsInDoc(document);
    const p = payload.parametros || {};
    if (paramsInfo) {
      foundAny = true;
      let triggeredImc = false;
      let triggeredPa = false;

      for (const [key, el] of Object.entries(paramsInfo.fields)) {
        const val = p[key];
        if (val !== undefined && val !== '') {
          if (setNativeFieldValue(el, val, true)) {
            updatedCount++;
            if (key === 'peso' || key === 'talla') triggeredImc = true;
            if (key === 'pas' || key === 'pad' || key === 'talla') triggeredPa = true;
          }
        }
      }

      // Explicitly invoke AVIS's built-in IMC(), PAM(), PA_Infantil() calculators if present
      try {
        const win = paramsInfo.doc && paramsInfo.doc.defaultView;
        if (win) {
          if (triggeredImc && typeof win.IMC === 'function') win.IMC();
          if (triggeredPa && typeof win.PAM === 'function') win.PAM();
          if (triggeredPa && typeof win.PA_Infantil === 'function') win.PA_Infantil();
        }
      } catch (_) {}
    }

    if (!foundAny) return;
    return Promise.resolve({ found: true, updatedCount });
  });
})();
