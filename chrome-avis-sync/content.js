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


  function callNativeAvisFn(fnName, args) {
    try {
      const target = window.wrappedJSObject || window;
      if (target && typeof target[fnName] === 'function') {
        target[fnName].apply(target, args || []);
        return true;
      }
    } catch (_) {}
    try {
      window.dispatchEvent(new CustomEvent('pm-avis-main-exec', { detail: { fn: fnName, args: args || [] } }));
      return true;
    } catch (_) {
      return false;
    }
  }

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

  function extractActiveAvisPatient() {
    let targetDoc = null;
    if (document.getElementById('barra') || document.getElementById('EdadPaciente')) {
      targetDoc = document;
    } else {
      try {
        if (window.top && window.top.document && (window.top.document.getElementById('barra') || window.top.document.getElementById('EdadPaciente'))) {
          targetDoc = window.top.document;
        }
      } catch (_) {}
    }

    const title = getTopTitle();
    const isHcTitle = /historia\s+cl[ií]nica/i.test(title);
    if (!targetDoc && !isHcTitle) return null;

    const barraEl = targetDoc ? targetDoc.getElementById('barra') : null;
    const barraText = barraEl ? String(barraEl.textContent || '').replace(/\s+/g, ' ').trim() : '';
    const edadInput = targetDoc ? targetDoc.getElementById('EdadPaciente') : null;

    let nombre = '';
    if (barraText && barraText.includes('|')) {
      nombre = barraText.split('|')[0].trim();
    } else if (isHcTitle) {
      const mTitle = title.match(/\]\s*([^-]+?)\s*-\s*\(/);
      if (mTitle) nombre = mTitle[1].trim();
    }

    let rawRut = '';
    if (barraText) {
      const mRun = barraText.match(/R\.?\s*U\.?\s*[NT]\.?\s*:\s*([0-9.\-kK]+)/i);
      if (mRun) rawRut = mRun[1].trim();
    }
    if (!rawRut && isHcTitle) {
      const mTitleRut = title.match(/\(([0-9.\-kK]+)\)\s*$/);
      if (mTitleRut) rawRut = mTitleRut[1].trim();
    }
    const rut = rawRut ? formatChileanRut(rawRut) : '';

    let edadNum = null;
    if (edadInput && edadInput.value !== '' && !Number.isNaN(Number(edadInput.value))) {
      edadNum = parseInt(edadInput.value, 10);
    }
    if (edadNum === null && barraText) {
      const mAge = barraText.match(/(\d+)\s*a[ñn]os/i);
      if (mAge) {
        edadNum = parseInt(mAge[1], 10);
      }
    }
    const edad = edadNum !== null ? String(edadNum) : '';

    let sexo = '';
    if (barraText) {
      const mSex = barraText.match(/Sexo\s*:\s*([A-Za-zÁÉÍÓÚáéíóúñÑ]+)/i);
      if (mSex) {
        const s = mSex[1].trim().toLowerCase();
        if (/^(mujer|femenin|fem|f$)/.test(s)) sexo = 'Femenino';
        else if (/^(hombre|masculin|masc|var[oó]n|m$)/.test(s)) sexo = 'Masculino';
      }
    }

    let prevision = '';
    if (/\bISAPRE\b/i.test(barraText)) prevision = 'ISAPRE';
    else if (/\bFONASA\b/i.test(barraText)) prevision = 'FONASA';

    if (!nombre) return null;
    return {
      nombre,
      rut,
      edad,
      edadNum,
      sexo,
      prevision,
      title,
      updatedAt: Date.now(),
    };
  }

  function reportActiveAvisPatient() {
    const patient = extractActiveAvisPatient();
    if (!patient) return;
    browser.runtime.sendMessage({
      type: 'AVIS_ACTIVE_PATIENT',
      patient,
    }).catch(() => {});
  }

  function announceIfAvisFrame() {
    reportActiveAvisPatient();
    const meap = getMeapFieldsInDoc(document);
    if (meap) {
      if (meap.anamnesis) {
        initAvisSmartAnamnesis(meap.anamnesis);
      }
      if (meap.exploracion) {
        initAvisSmartExploracion(meap.exploracion);
      }
      if (meap.actuacion) {
        initAvisSmartActuacion(meap.actuacion);
      }
      if (!notifiedMeap) {
        notifiedMeap = true;
        browser.runtime.sendMessage({
          type: 'AVIS_FRAME_READY',
          frameKind: 'meap',
          title: getTopTitle(),
        }).catch(() => {});
      }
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
  if (window === window.top) {
    setTimeout(reportActiveAvisPatient, 600);
    window.addEventListener('focus', reportActiveAvisPatient);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') reportActiveAvisPatient();
    });
  }

  // --- 3A. AVIS Portada (portada_hc.cfm: #FormConsulta + #txtFecha + actualizarCitas()) ---
  const isPortadaFrame = Boolean(
    document.getElementById('FormConsulta') && document.getElementById('txtFecha')
  );
  if (isPortadaFrame) {
    browser.runtime.sendMessage({ type: 'AVIS_PORTADA_READY' }).catch(() => {});
  }

  // --- 3B. AVIS Lista de Consulta (lista_consulta.cfm: tabla_base_general -> Mis Pacientes) ---
  let lastAgendaSignature = '';

  function formatChileanRut(raw) {
    const clean = (raw || '').replace(/[^0-9kK]/g, '').toUpperCase();
    if (clean.length < 7 || clean.length > 9) return (raw || '').trim();
    const body = clean.slice(0, -1);
    const dv = clean.slice(-1);
    const withDots = body.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return `${withDots}-${dv}`;
  }

  function loadRutCache() {
    try {
      const raw = sessionStorage.getItem('portalmedico_avis_rut_cache');
      return raw ? JSON.parse(raw) : {};
    } catch (_) {
      return {};
    }
  }

  function saveRutCache(cache) {
    try {
      sessionStorage.setItem('portalmedico_avis_rut_cache', JSON.stringify(cache));
    } catch (_) {}
  }

  const rutCache = loadRutCache();
  let rutFetchRunning = false;

  function getSessionCfQuery() {
    const qs = location.search || '';
    const cfid = (qs.match(/CFID=([^&]+)/i) || [])[1] || '';
    const cftoken = (qs.match(/CFTOKEN=([^&]+)/i) || [])[1] || '';
    if (cfid && cftoken) return `CFID=${cfid}&CFTOKEN=${cftoken}`;
    try {
      const html = document.documentElement ? document.documentElement.innerHTML : '';
      const m = html.match(/CFID=(\d+)&(?:amp;)?CFTOKEN=(\d+)/i);
      if (m) return `CFID=${m[1]}&CFTOKEN=${m[2]}`;
    } catch (_) {}
    return '';
  }

  async function enrichMissingRuts(patients) {
    if (rutFetchRunning || !Array.isArray(patients) || patients.length === 0) return;
    const missing = patients.filter((p) => p.nhc && !p.rut && !rutCache[p.nhc]);
    if (missing.length === 0) return;

    rutFetchRunning = true;
    const cfQuery = getSessionCfQuery();
    let updatedAny = false;

    try {
      for (const p of missing.slice(0, 30)) {
        try {
          const url = `../../agenda/datos_pendientes.cfm?${cfQuery ? cfQuery + '&' : ''}nhc=${encodeURIComponent(p.nhc)}&editar=0`;
          const resp = await fetch(url, { credentials: 'include', cache: 'force-cache' });
          if (resp.ok) {
            const text = await resp.text();
            // Look for Chilean RUT patterns near "RUT" / "RUN" first, then general fallback
            const nearRut = text.match(/(?:R\.?U\.?[TN]|Rut|RUN)[^0-9]{0,40}(\d{1,2}\.?\d{3}\.?\d{3}-[\dkK]|\d{7,8}-[\dkK])/i);
            const anyRut = nearRut || text.match(/\b(\d{1,2}\.\d{3}\.\d{3}-[\dkK]|\d{7,8}-[\dkK])\b/);
            if (anyRut && anyRut[1]) {
              rutCache[p.nhc] = formatChileanRut(anyRut[1]);
              updatedAny = true;
            } else {
              rutCache[p.nhc] = '';
            }
          }
        } catch (_) {}
        await new Promise((r) => setTimeout(r, 110));
      }
      saveRutCache(rutCache);
    } finally {
      rutFetchRunning = false;
    }

    if (updatedAny) {
      pushAgendaIfChanged(true);
    }
  }

  function cleanCellText(el) {
    if (!el) return '';
    return (el.textContent || '')
      .replace(/\u00a0/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function scrapeAvisAgenda() {
    const table =
      document.querySelector('table.tabla_base_general[summary*="Listado de pacientes"]') ||
      document.querySelector('table.tabla_base_general');
    if (!table) return null;

    const rows = table.querySelectorAll('tbody tr.tabla_det');
    const patients = [];
    if (!rows || rows.length === 0) return patients;
    rows.forEach((tr, idx) => {
      const pacienteTd = tr.querySelector('td[headers="paciente"]');
      const paciente = cleanCellText(pacienteTd);
      if (!paciente) return;

      const nhcInput = tr.querySelector('input[id^="nhc_"]');
      const nsolicInput = tr.querySelector('input[id^="nsolic_"]');
      const estadoInput = tr.querySelector('input[id^="estadocita_"]');
      const puntoSpan = tr.querySelector('span.icon_puntos');
      const kaiserSpan = tr.querySelector('span.icon_kaiser');
      const openLink = tr.querySelector('a[id^="link_"]');
      const checkEnabledImg = tr.querySelector('img.icon-checkenabled');
      const checkDisableImg = tr.querySelector('img.icon-checkdisable');
      const llamarLink = tr.querySelector('a[href*="llamarPaciente"]');

      const estadoCodigo = (estadoInput && estadoInput.value ? estadoInput.value.trim().toUpperCase() : '');
      const estadoLabel =
        (puntoSpan && (puntoSpan.getAttribute('title') || puntoSpan.getAttribute('alt') || puntoSpan.getAttribute('aria-label'))) ||
        (estadoCodigo === 'VI' ? 'Visitado' : estadoCodigo === 'EC' ? 'En consulta' : estadoCodigo === 'NP' ? 'No se presenta' : estadoCodigo === 'NA' ? 'No atendido' : estadoCodigo || 'Citado');

      // Una ficha está sin cerrar / abierta si tiene el check verde habilitado o estado EC (En consulta) o no está cerrada (VI/NP/NA)
      const fichaAbierta = Boolean(openLink || checkEnabledImg || estadoCodigo === 'EC') && !checkDisableImg;

      // Extraer clasificación Kaiser (G0, G1, G2, G3) y su tooltip
      let kaiser = '';
      let kaiserTitle = '';
      if (kaiserSpan) {
        const cls = kaiserSpan.className || '';
        const m = cls.match(/icon_kaiser_(g\d)/i);
        if (m) kaiser = m[1].toUpperCase();
        else {
          const alt = kaiserSpan.getAttribute('alt') || '';
          const m2 = alt.match(/(G\d)/i);
          if (m2) kaiser = m2[1].toUpperCase();
        }
        kaiserTitle = (kaiserSpan.getAttribute('title') || '').replace(/\s+/g, ' ').trim();
      }

      // Extraer RUT si existe en llamarPaciente('NOMBRE','BOX','SECTOR','CENTRO','RUT',...) o caché por NHC
      const nhcVal = nhcInput ? nhcInput.value.trim() : '';
      let rut = '';
      if (llamarLink) {
        const href = llamarLink.getAttribute('href') || '';
        const rutMatch = href.match(/llamarPaciente\([^,]+,[^,]+,[^,]+,[^,]+,\s*'([^']+)'/);
        if (rutMatch && rutMatch[1]) {
          rut = formatChileanRut(rutMatch[1].trim());
          if (nhcVal && rut) {
            rutCache[nhcVal] = rut;
            saveRutCache(rutCache);
          }
        }
      }
      if (!rut && nhcVal && rutCache[nhcVal]) {
        rut = rutCache[nhcVal];
      }

      const hora = cleanCellText(tr.querySelector('td[headers="hora"]'));
      const tipoCita = cleanCellText(tr.querySelector('td[headers="tipo_cita"]'));
      const prestacion = cleanCellText(tr.querySelector('td[headers="prestacion"]'));
      const previsionTd = tr.querySelector('td[headers^="PREVISI"]') || tr.querySelector('td[headers="prevision"]');
      const prevision = cleanCellText(previsionTd);
      const llegada = cleanCellText(tr.querySelector('td[headers="llegada"]'));
      const espera = cleanCellText(tr.querySelector('td[headers="espera"]'));
      const entrada = cleanCellText(tr.querySelector('td[headers="entrada"]'));
      const salida = cleanCellText(tr.querySelector('td[headers="salida"]'));
      const atencionTd = tr.querySelector('td[headers="atencion"]');
      const atencion = cleanCellText(atencionTd);
      const atencionLabelEl = atencionTd ? atencionTd.querySelector('label[title]') : null;
      const atencionTitle = atencionLabelEl ? (atencionLabelEl.getAttribute('title') || '').trim() : '';
      const nota = cleanCellText(tr.querySelector('td[headers="nota"]'));

      const llamadasInput = tr.querySelector('input[id^="llamadasConteo_"]');
      const llamadasConteo = llamadasInput ? parseInt(llamadasInput.value || '0', 10) || 0 : 0;
      const hasLlamar = Boolean(llamarLink);

      const nsolicId = nsolicInput && nsolicInput.id ? nsolicInput.id.replace(/^nsolic_/, '') : '';

      patients.push({
        rowIndex: idx + 1,
        nhc: nhcInput ? nhcInput.value.trim() : '',
        nsolic: nsolicId,
        rut,
        kaiser,
        kaiserTitle,
        hora,
        estadoCodigo,
        estadoLabel: estadoLabel.trim(),
        fichaAbierta,
        hasLlamar,
        llamadasConteo,
        tipoCita,
        paciente,
        prestacion,
        prevision,
        llegada,
        espera,
        entrada,
        salida,
        atencion,
        atencionTitle,
        nota,
      });
    });

    return patients;
  }

  function detectParentAgendaDate() {
    try {
      const pdoc = window.parent && window.parent !== window ? window.parent.document : null;
      if (!pdoc) return '';
      const exact = pdoc.getElementById('txtFecha') || pdoc.getElementById('fechaBusqueda');
      if (exact && exact.value && /^\d{2}[\/\-]\d{2}[\/\-]\d{4}$/.test(exact.value.trim())) {
        return exact.value.trim();
      }
      const dateInputs = pdoc.querySelectorAll('input[type="text"], input[type="date"], input:not([type])');
      for (const inp of dateInputs) {
        const val = (inp.value || '').trim();
        if (/^\d{2}[\/\-]\d{2}[\/\-]\d{4}$/.test(val) || /^\d{4}-\d{2}-\d{2}$/.test(val)) {
          return val;
        }
      }
    } catch (_) {}
    return '';
  }

  function pushAgendaIfChanged(force = false) {
    const patients = scrapeAvisAgenda();
    if (!Array.isArray(patients)) return;
    const agendaDate = detectParentAgendaDate();
    const sig = agendaDate + '|' + JSON.stringify(patients);
    if (!force && sig === lastAgendaSignature) return;
    lastAgendaSignature = sig;
    browser.runtime.sendMessage({
      type: 'AVIS_AGENDA_UPDATE',
      payload: {
        patients,
        agendaDate,
        updatedAt: Date.now(),
        pageUrl: location.href,
      },
    }).catch(() => {});

    // Enrich missing RUTs in the background for closed rows (cached by NHC)
    enrichMissingRuts(patients);
  }

  function findRowByParams(params) {
    const table =
      document.querySelector('table.tabla_base_general[summary*="Listado de pacientes"]') ||
      document.querySelector('table.tabla_base_general');
    if (!table) return null;
    const rows = Array.from(table.querySelectorAll('tbody tr.tabla_det'));
    if (params.nsolic) {
      const bySolic = rows.find((r) => r.querySelector(`input[id="nsolic_${params.nsolic}"]`));
      if (bySolic) return bySolic;
    }
    if (params.nhc) {
      const byNhc = rows.find((r) => {
        const inp = r.querySelector('input[id^="nhc_"]');
        return inp && inp.value.trim() === String(params.nhc).trim();
      });
      if (byNhc) return byNhc;
    }
    if (params.rowIndex && rows[params.rowIndex - 1]) {
      return rows[params.rowIndex - 1];
    }
    return null;
  }

  function formatDDMMYYYY(d) {
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  }

  function parseDateStr(str) {
    const s = (str || '').trim();
    let m = s.match(/^(\d{2})[\/\-](\d{2})[\/\-](\d{4})$/);
    if (m) return { date: new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])), sep: s.includes('-') ? '-' : '/', format: 'dmy' };
    m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) return { date: new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])), sep: '-', format: 'ymd' };
    return null;
  }

  function navigateParentDate(action, targetDateStr) {
    try {
      const pwin = window.parent;
      const pdoc = pwin && pwin !== window ? pwin.document : null;
      if (!pdoc) return false;

      // Exact AVIS portada_hc.cfm date input: #txtFecha (format DD/MM/YYYY) + actualizarCitas()
      const targetInput = pdoc.getElementById('txtFecha') || pdoc.getElementById('fechaBusqueda');
      if (!targetInput) return false;

      const parsed = parseDateStr(targetInput.value) || { date: new Date(), sep: '/', format: 'dmy' };
      let nextDate = new Date(parsed.date.getTime());

      if (action === 'prev_day') nextDate.setDate(nextDate.getDate() - 1);
      else if (action === 'next_day') nextDate.setDate(nextDate.getDate() + 1);
      else if (action === 'today') nextDate = new Date();
      else if (action === 'set_date' && targetDateStr) {
        const customParsed = parseDateStr(targetDateStr);
        if (customParsed) nextDate = customParsed.date;
      }

      const formatted = formatDDMMYYYY(nextDate);
      targetInput.value = formatted;
      const fb = pdoc.getElementById('fechaBusqueda');
      if (fb) fb.value = formatted;

      // Call AVIS's native actualizarCitas() in portada_hc.cfm
      const pageParent = pwin.wrappedJSObject || pwin;
      if (pageParent && typeof pageParent.actualizarCitas === 'function') {
        pageParent.actualizarCitas();
        return true;
      }
      if (pageParent && typeof pageParent.filtrarCitas === 'function') {
        pageParent.filtrarCitas('T');
        return true;
      }
      return false;
    } catch (_) {
      return false;
    }
  }

  function callPageFunction(fnName, ...args) {
    try {
      const pageWin = window.wrappedJSObject || window;
      if (pageWin && typeof pageWin[fnName] === 'function') {
        pageWin[fnName](...args);
        return true;
      }
    } catch (_) {}
    return false;
  }

  function invokeLlamarFromRow(row) {
    if (!row) return false;
    const link = row.querySelector('a[href*="llamarPaciente"]');
    if (!link) return false;
    const href = link.getAttribute('href') || '';
    const m = href.match(/llamarPaciente\((.*)\)/);
    if (m && m[1]) {
      const rawArgs = [];
      const argRe = /'([^']*)'/g;
      let am;
      while ((am = argRe.exec(m[1])) !== null) {
        rawArgs.push(am[1]);
      }
      if (rawArgs.length >= 8 && callPageFunction('llamarPaciente', ...rawArgs)) {
        return true;
      }
    }
    try { link.click(); return true; } catch (_) {}
    return false;
  }

  function handlePortadaCommand(action, params) {
    const txtFecha = document.getElementById('txtFecha');
    const fechaBusq = document.getElementById('fechaBusqueda');
    const pageWin = window.wrappedJSObject || window;

    if (action === 'prev_day' || action === 'next_day' || action === 'today' || action === 'set_date') {
      if (!txtFecha) return false;
      const parsed = parseDateStr(txtFecha.value) || { date: new Date(), sep: '/', format: 'dmy' };
      let nextDate = new Date(parsed.date.getTime());
      if (action === 'prev_day') nextDate.setDate(nextDate.getDate() - 1);
      else if (action === 'next_day') nextDate.setDate(nextDate.getDate() + 1);
      else if (action === 'today') nextDate = new Date();
      else if (action === 'set_date' && params.date) {
        const customParsed = parseDateStr(params.date);
        if (customParsed) nextDate = customParsed.date;
      }
      const formatted = formatDDMMYYYY(nextDate);
      txtFecha.value = formatted;
      if (fechaBusq) fechaBusq.value = formatted;

      try {
        if (pageWin && typeof pageWin.actualizarCitas === 'function') {
          pageWin.actualizarCitas();
          return true;
        }
        if (pageWin && typeof pageWin.filtrarCitas === 'function') {
          pageWin.filtrarCitas('T');
          return true;
        }
      } catch (err) {
        console.warn('[AVIS-Sync] Error calling actualizarCitas:', err);
      }
      return false;
    }

    if (action === 'reload_agenda') {
      try {
        if (pageWin && typeof pageWin.actualizarCitas === 'function') {
          pageWin.actualizarCitas();
          return true;
        }
      } catch (_) {}
      return false;
    }
    if (action === 'open_agenda') {
      return callPageFunction('agendaDoctor');
    }
    if (action === 'open_agrupal') {
      return callPageFunction('aGrupal');
    }
    if (action === 'open_rclinica') {
      return callPageFunction('rClinica');
    }
    return false;
  }

  // Listen for remote AVIS commands from Portal Médico (Mis Pacientes)
  browser.runtime.onMessage.addListener((msg) => {
    if (!msg || msg.type !== 'AVIS_EXEC_COMMAND') return;
    const cmd = msg.command || {};
    const action = cmd.action || '';
    const params = cmd.params || {};

    // Case 1: Command handled directly inside portada_hc.cfm (same-frame, no cross-frame Xray restrictions!)
    if (document.getElementById('FormConsulta') && document.getElementById('txtFecha')) {
      const ok = handlePortadaCommand(action, params);
      if (ok) return Promise.resolve({ executed: true, action, frame: 'portada' });
      return;
    }

    // Case 2: Command handled inside lista_consulta.cfm
    const table = document.querySelector('table.tabla_base_general');
    if (!table) return;

    let executed = false;

    if (action === 'open_hc') {
      const row = findRowByParams(params);
      const link = row && row.querySelector('a[id^="link_"]');
      // Extract exact arguments from href="javascript:hcAPS('nhc','nsolic','nsocial')"
      if (link) {
        const href = link.getAttribute('href') || '';
        const m = href.match(/hcAPS\(\s*'([^']*)'\s*,\s*'([^']*)'\s*,\s*'([^']*)'(?:\s*,\s*(\d+))?\s*\)/);
        if (m) {
          executed = callPageFunction('hcAPS', m[1], m[2], m[3], m[4] ? Number(m[4]) : undefined);
        }
        if (!executed) {
          try { link.click(); executed = true; } catch (_) {}
        }
      } else if (params.nhc && params.nsolic) {
        executed = callPageFunction('hcAPS', String(params.nhc), String(params.nsolic), '');
      }
    } else if (action === 'open_hc_admin') {
      if (params.nhc) {
        executed = callPageFunction('hc', String(params.nhc), 0, '');
      }
      if (!executed) {
        const row = findRowByParams(params);
        const btn = row && row.querySelector('.icon-pconslta');
        if (btn) { btn.click(); executed = true; }
      }
    } else if (action === 'open_pendientes') {
      const row = findRowByParams(params);
      const nhcInp = row && row.querySelector('input[id^="nhc_"]');
      const rowNum = nhcInp ? Number(nhcInp.id.replace('nhc_', '')) : Number(params.rowIndex || 0);
      if (rowNum > 0) {
        executed = callPageFunction('ventana_Pendientes', rowNum);
      }
      if (!executed) {
        const btn = row && row.querySelector('.icon-verpendientes');
        if (btn) { btn.click(); executed = true; }
      }
    } else if (action === 'open_sic') {
      if (params.nsolic) {
        executed = callPageFunction('verificar_sic', String(params.nsolic));
      }
      if (!executed) {
        const row = findRowByParams(params);
        const btn = row && row.querySelector('.icon-maletin');
        if (btn) { btn.click(); executed = true; }
      }
    } else if (action === 'call_patient') {
      const row = findRowByParams(params);
      executed = invokeLlamarFromRow(row);
      if (executed) setTimeout(() => pushAgendaIfChanged(true), 1500);
    } else if (action === 'open_agenda') {
      executed = callPageFunction('agendaDoctor');
    } else if (action === 'open_agrupal') {
      executed = callPageFunction('aGrupal');
    } else if (action === 'open_rclinica') {
      executed = callPageFunction('rClinica');
    } else if (action === 'reload_agenda') {
      window.location.reload();
      executed = true;
    } else if (action === 'prev_day' || action === 'next_day' || action === 'today' || action === 'set_date') {
      executed = navigateParentDate(action, params.date);
    }

    return Promise.resolve({ executed, action, frame: 'lista' });
  });

  pushAgendaIfChanged(true);
  setTimeout(() => pushAgendaIfChanged(false), 1200);
  setInterval(() => pushAgendaIfChanged(false), 5000);

  const observer = new MutationObserver(() => {
    if (!notifiedMeap || !notifiedParams) {
      announceIfAvisFrame();
    }
    pushAgendaIfChanged(false);
  });
  if (document.documentElement) {
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }
  setTimeout(() => {
    if (!notifiedMeap && !notifiedParams && !lastAgendaSignature) observer.disconnect();
  }, 15000);

  // --- 4. Smart @ (Diagnósticos) & # (Fármacos + Frecuencia) en Anamnesis de AVIS ---
  function normalizeSmartText(str) {
    return (str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  function isAmPmInsulinDrug(drug) {
    if (!drug || !drug.m) return false;
    return drug.m.toUpperCase().includes('NPH');
  }

  function initAvisSmartAnamnesis(textarea) {
    if (!textarea || textarea.__pmSmartBound) return;
    const smartData = window.__PORTAL_MEDICO_SMART_DATA__;
    if (!smartData || !Array.isArray(smartData.antecedentes) || !Array.isArray(smartData.farmacos)) return;
    textarea.__pmSmartBound = true;

    const doc = textarea.ownerDocument || document;
    const win = doc.defaultView || window;

    let mode = null; // '@' | '#' | null
    let triggerIndex = -1;
    let cursorAtTrigger = -1;
    let matches = [];
    let activeIndex = 0;
    let selectedDrug = null;
    let dismissedTriggerIndex = -1;

    // Floating container positioned directly ABOVE #cmbAnamnesis, proportional to its width
    const panel = doc.createElement('div');
    panel.id = 'pm-avis-smart-panel';
    panel.style.cssText = [
      'position:fixed',
      'z-index:2147483647',
      'display:none',
      'box-sizing:border-box',
      'font-family:Verdana,Arial,Helvetica,sans-serif',
      'font-size:11px',
      'background:#ffffff',
      'border:1px solid #0284c7',
      'border-radius:6px',
      'box-shadow:0 6px 20px rgba(15,23,42,0.22)',
      'overflow:hidden',
      'color:#0f172a',
    ].join(';');
    doc.body.appendChild(panel);

    function positionPanel() {
      if (panel.style.display === 'none') return;
      const rect = textarea.getBoundingClientRect();
      const vw = win.innerWidth || doc.documentElement.clientWidth || 800;
      const vh = win.innerHeight || doc.documentElement.clientHeight || 600;
      const targetWidth = Math.max(240, Math.min(Math.round(rect.width), vw - 12));
      let left = Math.round(rect.left);
      if (left + targetWidth > vw - 6) left = Math.max(6, vw - targetWidth - 6);
      if (left < 6) left = 6;

      panel.style.width = targetWidth + 'px';
      panel.style.left = left + 'px';

      // Prefer directly ABOVE the Anamnesis field
      const spaceAbove = rect.top - 6;
      if (spaceAbove >= 76) {
        panel.style.top = 'auto';
        panel.style.bottom = Math.round(vh - rect.top + 4) + 'px';
        panel.style.maxHeight = Math.min(220, Math.max(90, Math.floor(spaceAbove))) + 'px';
      } else {
        panel.style.bottom = 'auto';
        panel.style.top = Math.round(rect.bottom + 4) + 'px';
        panel.style.maxHeight = Math.min(220, Math.max(90, Math.floor(vh - rect.bottom - 10))) + 'px';
      }
    }

    function closePanel(refocus) {
      mode = null;
      triggerIndex = -1;
      cursorAtTrigger = -1;
      matches = [];
      activeIndex = 0;
      selectedDrug = null;
      panel.style.display = 'none';
      while (panel.firstChild) panel.removeChild(panel.firstChild);
      if (refocus) {
        try { textarea.focus(); } catch (_) {}
      }
    }

    function insertFormattedLine(formattedLine) {
      const val = textarea.value || '';
      const startIdx = triggerIndex >= 0 ? triggerIndex : (textarea.selectionStart || 0);
      const endIdx = cursorAtTrigger >= startIdx ? cursorAtTrigger : (textarea.selectionStart || startIdx);

      const prefix = val.slice(0, startIdx);
      const suffix = val.slice(endIdx);

      const needLeadingNewline = prefix.length > 0 && !prefix.endsWith('\n');
      const insertion = (needLeadingNewline ? '\n' : '') + formattedLine + '\n';
      const nextVal = prefix + insertion + suffix;
      const nextCursor = prefix.length + insertion.length;

      setNativeFieldValue(textarea, nextVal, true);

      try {
        textarea.focus();
        textarea.setSelectionRange(nextCursor, nextCursor);
        textarea.scrollTop = textarea.scrollHeight;
      } catch (_) {}

      closePanel(true);
    }

    function selectDiagnosis(diagText) {
      const clean = String(diagText || '').trim().replace(/\.$/, '').toUpperCase() + '.';
      insertFormattedLine('- ' + clean);
    }

    function renderFrequencyBox(drug) {
      selectedDrug = drug;
      while (panel.firstChild) panel.removeChild(panel.firstChild);

      const header = doc.createElement('div');
      header.style.cssText = 'background:linear-gradient(90deg,#0284c7,#0369a1);color:#fff;padding:5px 8px;display:flex;align-items:center;justify-content:space-between;gap:6px;font-weight:bold;font-size:10.5px;';

      const titleSpan = doc.createElement('span');
      titleSpan.style.cssText = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
      titleSpan.textContent = drug.m.toUpperCase() + (drug.d ? ' ' + drug.d : '');
      header.appendChild(titleSpan);

      const escHint = doc.createElement('span');
      escHint.style.cssText = 'font-size:9.5px;opacity:0.85;white-space:nowrap;font-weight:normal;';
      escHint.textContent = 'Enter: agregar · Esc: cancelar';
      header.appendChild(escHint);

      panel.appendChild(header);

      const body = doc.createElement('div');
      body.style.cssText = 'padding:6px 8px;background:#f0f9ff;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;';

      const inputsWrap = doc.createElement('div');
      inputsWrap.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;gap:6px;';

      const isInsulin = isAmPmInsulinDrug(drug);
      let firstInput = null;
      let getFormattedDrugLine = null;

      function makeMiniInput(labelTxt, defaultVal, widthPx, placeholderTxt) {
        const lbl = doc.createElement('label');
        lbl.style.cssText = 'display:inline-flex;align-items:center;gap:3px;font-size:10px;font-weight:bold;color:#0c4a6e;';
        if (labelTxt) {
          const sp = doc.createElement('span');
          sp.textContent = labelTxt;
          lbl.appendChild(sp);
        }

        const inp = doc.createElement('input');
        inp.type = 'text';
        inp.value = defaultVal;
        if (placeholderTxt) inp.placeholder = placeholderTxt;
        inp.style.cssText = 'width:' + widthPx + 'px;padding:2px 4px;font-size:11px;font-weight:bold;text-align:center;border:1px solid #38bdf8;border-radius:4px;background:#fff;color:#0f172a;outline:none;';
        lbl.appendChild(inp);
        inputsWrap.appendChild(lbl);
        return inp;
      }

      function addDashSeparator() {
        const dash = doc.createElement('span');
        dash.textContent = '-';
        dash.style.cssText = 'font-weight:bold;color:#64748b;font-size:11px;user-select:none;';
        inputsWrap.appendChild(dash);
      }

      if (isInsulin) {
        const inpAm = makeMiniInput('AM:', '', 44, 'UI');
        const inpPm = makeMiniInput('PM:', '', 44, 'UI');
        firstInput = inpAm;

        getFormattedDrugLine = () => {
          const parts = [];
          const cleanAm = inpAm.value.trim().replace(/[^0-9.]/g, '');
          const cleanPm = inpPm.value.trim().replace(/[^0-9.]/g, '');
          if (cleanAm && cleanAm !== '0') parts.push(cleanAm + ' UI AM');
          if (cleanPm && cleanPm !== '0') parts.push(cleanPm + ' UI PM');
          const doseText = parts.length > 0 ? ' ' + parts.join(' / ') : '';
          return '- INSULINA NPH' + doseText + '.';
        };
      } else {
        const inpAm = makeMiniInput('', '0', 34, '0');
        addDashSeparator();
        const inpPm = makeMiniInput('', '0', 34, '0');
        addDashSeparator();
        const inpNoche = makeMiniInput('', '0', 34, '0');
        firstInput = inpAm;

        const sosLbl = doc.createElement('label');
        sosLbl.style.cssText = 'display:inline-flex;align-items:center;gap:3px;font-size:10px;font-weight:bold;color:#0369a1;cursor:pointer;margin-left:2px;';
        const sosChk = doc.createElement('input');
        sosChk.type = 'checkbox';
        sosChk.style.cssText = 'margin:0;cursor:pointer;';
        sosLbl.appendChild(sosChk);
        const sosTxt = doc.createElement('span');
        sosTxt.textContent = 'SOS';
        sosLbl.appendChild(sosTxt);
        inputsWrap.appendChild(sosLbl);

        getFormattedDrugLine = () => {
          const scheme = sosChk.checked
            ? 'SOS'
            : (inpAm.value.trim() || '0') + '-' + (inpPm.value.trim() || '0') + '-' + (inpNoche.value.trim() || '0');
          let cleanDosage = drug.d ? drug.d.trim().replace(/\.$/, '') : '';
          if (/ui\/ml/i.test(cleanDosage)) cleanDosage = '';
          const dosageStr = cleanDosage ? cleanDosage + ' ' : '';
          return '- ' + drug.m.toUpperCase() + ' ' + dosageStr + scheme + '.';
        };
      }

      body.appendChild(inputsWrap);

      const btnWrap = doc.createElement('div');
      btnWrap.style.cssText = 'display:inline-flex;align-items:center;gap:4px;';

      const addBtn = doc.createElement('button');
      addBtn.type = 'button';
      addBtn.textContent = 'Agregar';
      addBtn.style.cssText = 'padding:3px 9px;font-size:10.5px;font-weight:bold;color:#fff;background:#0284c7;border:1px solid #0369a1;border-radius:4px;cursor:pointer;';
      addBtn.addEventListener('click', () => {
        if (getFormattedDrugLine) insertFormattedLine(getFormattedDrugLine());
      });

      const cancelBtn = doc.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.textContent = 'Cancelar';
      cancelBtn.style.cssText = 'padding:3px 7px;font-size:10.5px;font-weight:bold;color:#475569;background:#fff;border:1px solid #cbd5e1;border-radius:4px;cursor:pointer;';
      cancelBtn.addEventListener('click', () => closePanel(true));

      btnWrap.appendChild(addBtn);
      btnWrap.appendChild(cancelBtn);
      body.appendChild(btnWrap);

      panel.appendChild(body);
      panel.style.display = 'block';
      positionPanel();

      body.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          ev.stopPropagation();
          if (getFormattedDrugLine) insertFormattedLine(getFormattedDrugLine());
        } else if (ev.key === 'Escape') {
          ev.preventDefault();
          ev.stopPropagation();
          closePanel(true);
        }
      });

      if (firstInput) {
        setTimeout(() => {
          try {
            firstInput.focus();
            firstInput.select();
          } catch (_) {}
        }, 10);
      }
    }

    function renderSuggestions() {
      while (panel.firstChild) panel.removeChild(panel.firstChild);

      const header = doc.createElement('div');
      const isDiag = mode === '@';
      header.style.cssText =
        'padding:4px 8px;font-size:10px;font-weight:bold;display:flex;align-items:center;justify-content:space-between;' +
        (isDiag
          ? 'background:#e0f2fe;color:#0369a1;border-bottom:1px solid #bae6fd;'
          : 'background:#ecfdf5;color:#047857;border-bottom:1px solid #a7f3d0;');

      const leftTitle = doc.createElement('span');
      leftTitle.textContent = isDiag
        ? '@ Diagnósticos / Antecedentes'
        : '# Fármacos (Enter para frecuencia)';
      header.appendChild(leftTitle);

      const rightHint = doc.createElement('span');
      rightHint.style.cssText = 'font-weight:normal;opacity:0.85;font-size:9.5px;';
      rightHint.textContent = '↑↓ · Enter · Esc';
      header.appendChild(rightHint);
      panel.appendChild(header);

      const list = doc.createElement('div');
      list.style.cssText = 'max-height:175px;overflow-y:auto;';

      matches.forEach((item, idx) => {
        const row = doc.createElement('div');
        const isActive = idx === activeIndex;
        row.style.cssText =
          'padding:4px 8px;cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:8px;border-bottom:1px solid #f1f5f9;' +
          (isActive ? 'background:#0284c7;color:#ffffff;font-weight:bold;' : 'background:#ffffff;color:#1e293b;');

        const mainTxt = doc.createElement('span');
        mainTxt.style.cssText = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
        mainTxt.textContent = isDiag ? item : item.m;
        row.appendChild(mainTxt);

        if (!isDiag && item.d) {
          const doseTxt = doc.createElement('span');
          doseTxt.style.cssText = 'font-size:10px;white-space:nowrap;opacity:' + (isActive ? '0.95' : '0.7') + ';';
          doseTxt.textContent = item.d;
          row.appendChild(doseTxt);
        }

        row.addEventListener('mouseenter', () => {
          if (activeIndex !== idx) {
            activeIndex = idx;
            renderSuggestions();
          }
        });

        row.addEventListener('mousedown', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          if (isDiag) {
            selectDiagnosis(item);
          } else {
            renderFrequencyBox(item);
          }
        });

        list.appendChild(row);
      });

      panel.appendChild(list);
      panel.style.display = 'block';
      positionPanel();
    }

    function evaluateTrigger() {
      if (selectedDrug) return;
      const val = textarea.value || '';
      const cursor = textarea.selectionStart || 0;
      const before = val.slice(0, cursor);

      const lastAt = before.lastIndexOf('@');
      const lastHash = before.lastIndexOf('#');
      const idx = Math.max(lastAt, lastHash);

      if (idx === -1) {
        dismissedTriggerIndex = -1;
        if (panel.style.display !== 'none') closePanel(false);
        return;
      }

      if (idx === dismissedTriggerIndex) {
        if (panel.style.display !== 'none') closePanel(false);
        return;
      }
      dismissedTriggerIndex = -1;

      const trigChar = before.charAt(idx);
      const query = before.slice(idx + 1);

      // Stop if there is a newline or excessively long text after trigger
      if (query.includes('\n') || query.length > 35) {
        if (panel.style.display !== 'none') closePanel(false);
        return;
      }

      const normQ = normalizeSmartText(query.trim());
      let filtered = [];

      if (trigChar === '@') {
        filtered = normQ
          ? smartData.antecedentes.filter((a) => normalizeSmartText(a).includes(normQ)).slice(0, 7)
          : smartData.antecedentes.slice(0, 7);
      } else {
        filtered = normQ
          ? smartData.farmacos
              .filter((f) => normalizeSmartText(f.m + ' ' + f.d).includes(normQ))
              .slice(0, 7)
          : smartData.farmacos.slice(0, 7);
      }

      if (filtered.length === 0) {
        if (panel.style.display !== 'none') closePanel(false);
        return;
      }

      mode = trigChar;
      triggerIndex = idx;
      cursorAtTrigger = cursor;
      matches = filtered;
      if (activeIndex >= matches.length) activeIndex = 0;
      renderSuggestions();
    }

    textarea.addEventListener('input', () => {
      selectedDrug = null;
      activeIndex = 0;
      evaluateTrigger();
    });

    textarea.addEventListener('keydown', (ev) => {
      if (panel.style.display === 'none' || selectedDrug || matches.length === 0) return;

      if (ev.key === 'ArrowDown') {
        ev.preventDefault();
        ev.stopPropagation();
        activeIndex = (activeIndex + 1) % matches.length;
        renderSuggestions();
      } else if (ev.key === 'ArrowUp') {
        ev.preventDefault();
        ev.stopPropagation();
        activeIndex = (activeIndex - 1 + matches.length) % matches.length;
        renderSuggestions();
      } else if (ev.key === 'Enter') {
        ev.preventDefault();
        ev.stopPropagation();
        const chosen = matches[activeIndex];
        if (mode === '@') {
          selectDiagnosis(chosen);
        } else if (mode === '#') {
          renderFrequencyBox(chosen);
        }
      } else if (ev.key === 'Escape' || ev.key === 'Esc' || ev.keyCode === 27) {
        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation();
        if (triggerIndex >= 0) dismissedTriggerIndex = triggerIndex;
        closePanel(true);
      }
    }, true);

    win.addEventListener('keydown', (ev) => {
      if (panel.style.display === 'none') return;
      if (ev.key === 'Escape' || ev.key === 'Esc' || ev.keyCode === 27) {
        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation();
        if (triggerIndex >= 0) dismissedTriggerIndex = triggerIndex;
        closePanel(true);
      }
    }, true);

    doc.addEventListener('mousedown', (ev) => {
      if (panel.style.display === 'none') return;
      if (!panel.contains(ev.target) && ev.target !== textarea) {
        closePanel(false);
      }
    });

    win.addEventListener('resize', positionPanel);
    win.addEventListener('scroll', positionPanel, true);
  }

  // --- 5. Smart @ (Plantillas de Examen Físico / Mental) en Exploración de AVIS ---
  function initAvisSmartExploracion(textarea) {
    if (!textarea || textarea.__pmSmartExpBound) return;
    const smartData = window.__PORTAL_MEDICO_SMART_DATA__;
    if (!smartData || !Array.isArray(smartData.exploraciones) || smartData.exploraciones.length === 0) return;
    textarea.__pmSmartExpBound = true;

    const doc = textarea.ownerDocument || document;
    const win = doc.defaultView || window;

    let triggerIndex = -1;
    let cursorAtTrigger = -1;
    let matches = [];
    let activeIndex = 0;
    let dismissedTriggerIndex = -1;

    const panel = doc.createElement('div');
    panel.id = 'pm-avis-smart-exp-panel';
    panel.style.cssText = [
      'position:fixed',
      'z-index:2147483647',
      'display:none',
      'box-sizing:border-box',
      'font-family:Verdana,Arial,Helvetica,sans-serif',
      'font-size:11px',
      'background:#ffffff',
      'border:1px solid #0284c7',
      'border-radius:6px',
      'box-shadow:0 6px 20px rgba(15,23,42,0.22)',
      'overflow:hidden',
      'color:#0f172a',
    ].join(';');
    doc.body.appendChild(panel);

    function positionPanel() {
      if (panel.style.display === 'none') return;
      const rect = textarea.getBoundingClientRect();
      const vw = win.innerWidth || doc.documentElement.clientWidth || 800;
      const vh = win.innerHeight || doc.documentElement.clientHeight || 600;
      const targetWidth = Math.max(250, Math.min(Math.round(rect.width), vw - 12));
      let left = Math.round(rect.left);
      if (left + targetWidth > vw - 6) left = Math.max(6, vw - targetWidth - 6);
      if (left < 6) left = 6;

      panel.style.width = targetWidth + 'px';
      panel.style.left = left + 'px';

      const spaceAbove = rect.top - 6;
      if (spaceAbove >= 90) {
        panel.style.top = 'auto';
        panel.style.bottom = Math.round(vh - rect.top + 4) + 'px';
        panel.style.maxHeight = Math.min(240, Math.max(90, Math.floor(spaceAbove))) + 'px';
      } else {
        panel.style.bottom = 'auto';
        panel.style.top = Math.round(rect.bottom + 4) + 'px';
        panel.style.maxHeight = Math.min(240, Math.max(90, Math.floor(vh - rect.bottom - 10))) + 'px';
      }
    }

    function closePanel(refocus) {
      triggerIndex = -1;
      cursorAtTrigger = -1;
      matches = [];
      activeIndex = 0;
      panel.style.display = 'none';
      while (panel.firstChild) panel.removeChild(panel.firstChild);
      if (refocus) {
        try { textarea.focus(); } catch (_) {}
      }
    }

    function selectTemplate(tpl) {
      const val = textarea.value || '';
      const startIdx = triggerIndex >= 0 ? triggerIndex : (textarea.selectionStart || 0);
      const endIdx = cursorAtTrigger >= startIdx ? cursorAtTrigger : (textarea.selectionStart || startIdx);

      const prefix = val.slice(0, startIdx);
      const suffix = val.slice(endIdx);
      const needLeadingNewline = prefix.length > 0 && !prefix.endsWith('\n');
      const insertion = (needLeadingNewline ? '\n' : '') + tpl.text + '\n';
      const nextVal = prefix + insertion + suffix;
      const nextCursor = prefix.length + insertion.length;

      setNativeFieldValue(textarea, nextVal, true);

      try {
        textarea.focus();
        textarea.setSelectionRange(nextCursor, nextCursor);
        textarea.scrollTop = textarea.scrollHeight;
      } catch (_) {}

      closePanel(true);
    }

    function renderSuggestions() {
      while (panel.firstChild) panel.removeChild(panel.firstChild);

      const header = doc.createElement('div');
      header.style.cssText = 'padding:4px 8px;font-size:10px;font-weight:bold;display:flex;align-items:center;justify-content:space-between;background:#e0f2fe;color:#0369a1;border-bottom:1px solid #bae6fd;';

      const leftTitle = doc.createElement('span');
      leftTitle.textContent = '@ Exploración Smart (Examen Físico / Mental)';
      header.appendChild(leftTitle);

      const rightHint = doc.createElement('span');
      rightHint.style.cssText = 'font-weight:normal;opacity:0.85;font-size:9.5px;';
      rightHint.textContent = '↑↓ · Enter · Esc';
      header.appendChild(rightHint);
      panel.appendChild(header);

      const list = doc.createElement('div');
      list.style.cssText = 'max-height:195px;overflow-y:auto;';

      matches.forEach((item, idx) => {
        const row = doc.createElement('div');
        const isActive = idx === activeIndex;
        row.style.cssText =
          'padding:4px 8px;cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:8px;border-bottom:1px solid #f1f5f9;' +
          (isActive ? 'background:#0284c7;color:#ffffff;font-weight:bold;' : 'background:#ffffff;color:#1e293b;');

        const tagSpan = doc.createElement('span');
        tagSpan.style.cssText = 'font-family:Consolas,monospace;font-size:10.5px;white-space:nowrap;' + (isActive ? 'color:#e0f2fe;' : 'color:#0284c7;font-weight:bold;');
        tagSpan.textContent = '@' + item.key;
        row.appendChild(tagSpan);

        const labelSpan = doc.createElement('span');
        labelSpan.style.cssText = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;text-align:right;font-size:10.5px;opacity:' + (isActive ? '0.98' : '0.8') + ';';
        labelSpan.textContent = item.label;
        row.appendChild(labelSpan);

        row.addEventListener('mouseenter', () => {
          if (activeIndex !== idx) {
            activeIndex = idx;
            renderSuggestions();
          }
        });

        row.addEventListener('mousedown', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          selectTemplate(item);
        });

        list.appendChild(row);
      });

      panel.appendChild(list);
      panel.style.display = 'block';
      positionPanel();
    }

    function evaluateTrigger() {
      const val = textarea.value || '';
      const cursor = textarea.selectionStart || 0;
      const before = val.slice(0, cursor);
      const idx = before.lastIndexOf('@');

      if (idx === -1) {
        dismissedTriggerIndex = -1;
        if (panel.style.display !== 'none') closePanel(false);
        return;
      }

      if (idx === dismissedTriggerIndex) {
        if (panel.style.display !== 'none') closePanel(false);
        return;
      }
      dismissedTriggerIndex = -1;

      const query = before.slice(idx + 1);
      if (query.includes('\n') || query.includes(' ') || query.length > 30) {
        if (panel.style.display !== 'none') closePanel(false);
        return;
      }

      const normQ = normalizeSmartText(query.trim());
      const filtered = normQ
        ? smartData.exploraciones.filter((e) =>
            normalizeSmartText(e.key + ' ' + e.label).includes(normQ)
          ).slice(0, 8)
        : smartData.exploraciones.slice(0, 8);

      if (filtered.length === 0) {
        if (panel.style.display !== 'none') closePanel(false);
        return;
      }

      triggerIndex = idx;
      cursorAtTrigger = cursor;
      matches = filtered;
      if (activeIndex >= matches.length) activeIndex = 0;
      renderSuggestions();
    }

    textarea.addEventListener('input', () => {
      activeIndex = 0;
      evaluateTrigger();
    });

    textarea.addEventListener('keydown', (ev) => {
      if (panel.style.display === 'none' || matches.length === 0) return;

      if (ev.key === 'ArrowDown') {
        ev.preventDefault();
        ev.stopPropagation();
        activeIndex = (activeIndex + 1) % matches.length;
        renderSuggestions();
      } else if (ev.key === 'ArrowUp') {
        ev.preventDefault();
        ev.stopPropagation();
        activeIndex = (activeIndex - 1 + matches.length) % matches.length;
        renderSuggestions();
      } else if (ev.key === 'Enter') {
        ev.preventDefault();
        ev.stopPropagation();
        selectTemplate(matches[activeIndex]);
      } else if (ev.key === 'Escape' || ev.key === 'Esc' || ev.keyCode === 27) {
        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation();
        if (triggerIndex >= 0) dismissedTriggerIndex = triggerIndex;
        closePanel(true);
      }
    }, true);

    win.addEventListener('keydown', (ev) => {
      if (panel.style.display === 'none') return;
      if (ev.key === 'Escape' || ev.key === 'Esc' || ev.keyCode === 27) {
        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation();
        if (triggerIndex >= 0) dismissedTriggerIndex = triggerIndex;
        closePanel(true);
      }
    }, true);

    doc.addEventListener('mousedown', (ev) => {
      if (panel.style.display === 'none') return;
      if (!panel.contains(ev.target) && ev.target !== textarea) {
        closePanel(false);
      }
    });

    win.addEventListener('resize', positionPanel);
    win.addEventListener('scroll', positionPanel, true);
  }

  // --- 6. Smart @ (Indicaciones, Derivaciones e Imágenes con buscador) en Actuación de AVIS ---
  function initAvisSmartActuacion(textarea) {
    if (!textarea || textarea.__pmSmartActBound) return;
    const smartData = window.__PORTAL_MEDICO_SMART_DATA__;
    if (!smartData || !Array.isArray(smartData.actuaciones) || smartData.actuaciones.length === 0) return;
    textarea.__pmSmartActBound = true;

    const doc = textarea.ownerDocument || document;
    const win = doc.defaultView || window;

    let triggerIndex = -1;
    let cursorAtTrigger = -1;
    let matches = [];
    let activeIndex = 0;
    let subMode = false; // true when imaging search or %parte% input is open
    let dismissedTriggerIndex = -1;

    const panel = doc.createElement('div');
    panel.id = 'pm-avis-smart-act-panel';
    panel.style.cssText = [
      'position:fixed',
      'z-index:2147483647',
      'display:none',
      'box-sizing:border-box',
      'font-family:Verdana,Arial,Helvetica,sans-serif',
      'font-size:11px',
      'background:#ffffff',
      'border:1px solid #0284c7',
      'border-radius:6px',
      'box-shadow:0 6px 20px rgba(15,23,42,0.22)',
      'overflow:hidden',
      'color:#0f172a',
    ].join(';');
    doc.body.appendChild(panel);

    function positionPanel() {
      if (panel.style.display === 'none') return;
      const rect = textarea.getBoundingClientRect();
      const vw = win.innerWidth || doc.documentElement.clientWidth || 800;
      const vh = win.innerHeight || doc.documentElement.clientHeight || 600;
      const targetWidth = Math.max(270, Math.min(Math.round(rect.width), vw - 12));
      let left = Math.round(rect.left);
      if (left + targetWidth > vw - 6) left = Math.max(6, vw - targetWidth - 6);
      if (left < 6) left = 6;

      panel.style.width = targetWidth + 'px';
      panel.style.left = left + 'px';

      const spaceAbove = rect.top - 6;
      if (spaceAbove >= 95) {
        panel.style.top = 'auto';
        panel.style.bottom = Math.round(vh - rect.top + 4) + 'px';
        panel.style.maxHeight = Math.min(260, Math.max(95, Math.floor(spaceAbove))) + 'px';
      } else {
        panel.style.bottom = 'auto';
        panel.style.top = Math.round(rect.bottom + 4) + 'px';
        panel.style.maxHeight = Math.min(260, Math.max(95, Math.floor(vh - rect.bottom - 10))) + 'px';
      }
    }

    function closePanel(refocus) {
      triggerIndex = -1;
      cursorAtTrigger = -1;
      matches = [];
      activeIndex = 0;
      subMode = false;
      panel.style.display = 'none';
      while (panel.firstChild) panel.removeChild(panel.firstChild);
      if (refocus) {
        try { textarea.focus(); } catch (_) {}
      }
    }

    function insertActuacionLine(cleanText) {
      const val = textarea.value || '';
      const startIdx = triggerIndex >= 0 ? triggerIndex : (textarea.selectionStart || 0);
      const endIdx = cursorAtTrigger >= startIdx ? cursorAtTrigger : (textarea.selectionStart || startIdx);

      const prefix = val.slice(0, startIdx);
      const suffix = val.slice(endIdx);
      const needLeadingNewline = prefix.length > 0 && !prefix.endsWith('\n');
      const finalBody = String(cleanText || '').trim();
      const insertion = (needLeadingNewline ? '\n' : '') + '- ' + finalBody + '\n';
      const nextVal = prefix + insertion + suffix;
      const nextCursor = prefix.length + insertion.length;

      setNativeFieldValue(textarea, nextVal, true);

      try {
        textarea.focus();
        textarea.setSelectionRange(nextCursor, nextCursor);
        textarea.scrollTop = textarea.scrollHeight;
      } catch (_) {}

      closePanel(true);
    }

    function formatImagingSentence(studyName, prefixWord) {
      const trimmed = String(studyName || '').trim().replace(/\.$/, '');
      if (!trimmed) return '';
      const keepUpper = /^TAC\b|^RNM\b|^RM\b|^AngioTAC\b/i.test(trimmed);
      const body = keepUpper ? trimmed : trimmed.charAt(0).toLowerCase() + trimmed.slice(1);
      return (prefixWord || 'Solicito') + ' ' + body + '.';
    }

    function renderParteInput(modality, templateStr) {
      subMode = true;
      while (panel.firstChild) panel.removeChild(panel.firstChild);

      const header = doc.createElement('div');
      header.style.cssText = 'background:linear-gradient(90deg,#0284c7,#0369a1);color:#fff;padding:5px 8px;display:flex;align-items:center;justify-content:space-between;gap:6px;font-weight:bold;font-size:10.5px;';

      const titleSpan = doc.createElement('span');
      titleSpan.textContent = modality.modalTitle || modality.key.toUpperCase();
      header.appendChild(titleSpan);

      const hintSpan = doc.createElement('span');
      hintSpan.style.cssText = 'font-size:9.5px;opacity:0.85;font-weight:normal;';
      hintSpan.textContent = 'Enter: agregar · Esc: cancelar';
      header.appendChild(hintSpan);
      panel.appendChild(header);

      const body = doc.createElement('div');
      body.style.cssText = 'padding:7px 8px;background:#f0f9ff;display:flex;flex-direction:column;gap:6px;';

      const parts = templateStr.split('%parte%');
      const previewRow = doc.createElement('div');
      previewRow.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;gap:4px;font-size:11px;color:#0c4a6e;font-weight:bold;';

      if (parts[0]) {
        const beforeSpan = doc.createElement('span');
        beforeSpan.textContent = parts[0].trim();
        previewRow.appendChild(beforeSpan);
      }

      const partInput = doc.createElement('input');
      partInput.type = 'text';
      partInput.placeholder = 'ej: pared abdominal';
      partInput.style.cssText = 'flex:1;min-width:130px;padding:3px 6px;font-size:11px;font-weight:normal;border:1px solid #38bdf8;border-radius:4px;background:#fff;color:#0f172a;outline:none;';
      previewRow.appendChild(partInput);

      if (parts[1] && parts[1].trim()) {
        const afterSpan = doc.createElement('span');
        afterSpan.textContent = parts[1].trim();
        previewRow.appendChild(afterSpan);
      }
      body.appendChild(previewRow);

      const btnRow = doc.createElement('div');
      btnRow.style.cssText = 'display:flex;align-items:center;justify-content:flex-end;gap:5px;';

      const confirmParte = () => {
        const typed = partInput.value.trim();
        if (!typed) {
          partInput.focus();
          return;
        }
        const combined = templateStr.replace('%parte%', typed);
        insertActuacionLine(formatImagingSentence(combined, modality.prefix));
      };

      const cancelBtn = doc.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.textContent = 'Cancelar';
      cancelBtn.style.cssText = 'padding:3px 8px;font-size:10.5px;font-weight:bold;color:#475569;background:#fff;border:1px solid #cbd5e1;border-radius:4px;cursor:pointer;';
      cancelBtn.addEventListener('click', () => closePanel(true));

      const addBtn = doc.createElement('button');
      addBtn.type = 'button';
      addBtn.textContent = 'Agregar';
      addBtn.style.cssText = 'padding:3px 10px;font-size:10.5px;font-weight:bold;color:#fff;background:#0284c7;border:1px solid #0369a1;border-radius:4px;cursor:pointer;';
      addBtn.addEventListener('click', confirmParte);

      btnRow.appendChild(cancelBtn);
      btnRow.appendChild(addBtn);
      body.appendChild(btnRow);
      panel.appendChild(body);

      panel.style.display = 'block';
      positionPanel();

      partInput.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          ev.stopPropagation();
          confirmParte();
        } else if (ev.key === 'Escape') {
          ev.preventDefault();
          ev.stopPropagation();
          closePanel(true);
        }
      });

      setTimeout(() => {
        try { partInput.focus(); } catch (_) {}
      }, 10);
    }

    function renderImagingSearch(modality) {
      subMode = true;
      while (panel.firstChild) panel.removeChild(panel.firstChild);

      let subIdx = 0;
      let filteredItems = modality.items.slice();

      const header = doc.createElement('div');
      header.style.cssText = 'background:linear-gradient(90deg,#0284c7,#0369a1);color:#fff;padding:5px 8px;display:flex;align-items:center;justify-content:space-between;gap:6px;font-weight:bold;font-size:10.5px;';

      const titleSpan = doc.createElement('span');
      titleSpan.textContent = '@' + modality.key + ' · ' + (modality.modalTitle || modality.label);
      header.appendChild(titleSpan);

      const hintSpan = doc.createElement('span');
      hintSpan.style.cssText = 'font-size:9.5px;opacity:0.85;font-weight:normal;';
      hintSpan.textContent = '↑↓ · Enter · Esc';
      header.appendChild(hintSpan);
      panel.appendChild(header);

      const searchWrap = doc.createElement('div');
      searchWrap.style.cssText = 'padding:5px 8px;background:#f0f9ff;border-bottom:1px solid #bae6fd;';

      const searchInput = doc.createElement('input');
      searchInput.type = 'text';
      searchInput.placeholder = 'Buscar estudio o escribir otro...';
      searchInput.style.cssText = 'width:100%;box-sizing:border-box;padding:4px 7px;font-size:11px;border:1px solid #38bdf8;border-radius:4px;background:#fff;color:#0f172a;outline:none;';
      searchWrap.appendChild(searchInput);
      panel.appendChild(searchWrap);

      const listEl = doc.createElement('div');
      listEl.style.cssText = 'max-height:170px;overflow-y:auto;background:#fff;';
      panel.appendChild(listEl);

      function chooseStudy(studyStr) {
        if (studyStr.includes('%parte%')) {
          renderParteInput(modality, studyStr);
        } else {
          insertActuacionLine(formatImagingSentence(studyStr, modality.prefix));
        }
      }

      function renderStudyList() {
        while (listEl.firstChild) listEl.removeChild(listEl.firstChild);
        if (filteredItems.length === 0) {
          const customQ = searchInput.value.trim();
          const row = doc.createElement('div');
          row.style.cssText = 'padding:5px 8px;cursor:pointer;background:#0284c7;color:#fff;font-weight:bold;font-size:11px;';
          row.textContent = 'Usar: ' + (modality.modalTitle || '') + ' de ' + customQ;
          row.addEventListener('mousedown', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            insertActuacionLine(formatImagingSentence((modality.modalTitle || modality.key) + ' de ' + customQ, modality.prefix));
          });
          listEl.appendChild(row);
          return;
        }

        filteredItems.forEach((study, idx) => {
          const row = doc.createElement('div');
          const isAct = idx === subIdx;
          row.style.cssText =
            'padding:4px 8px;cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:6px;border-bottom:1px solid #f1f5f9;' +
            (isAct ? 'background:#0284c7;color:#fff;font-weight:bold;' : 'background:#fff;color:#1e293b;');

          const txt = doc.createElement('span');
          txt.style.cssText = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
          txt.textContent = study.replace('%parte%', '[...]');
          row.appendChild(txt);

          if (study.includes('%parte%')) {
            const badge = doc.createElement('span');
            badge.style.cssText = 'font-size:9.5px;padding:1px 4px;border-radius:3px;white-space:nowrap;' +
              (isAct ? 'background:rgba(255,255,255,0.22);color:#fff;' : 'background:#e0f2fe;color:#0369a1;');
            badge.textContent = 'texto libre';
            row.appendChild(badge);
          }

          row.addEventListener('mouseenter', () => {
            if (subIdx !== idx) {
              subIdx = idx;
              renderStudyList();
            }
          });
          row.addEventListener('mousedown', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            chooseStudy(study);
          });
          listEl.appendChild(row);
        });
      }

      searchInput.addEventListener('input', () => {
        const q = normalizeSmartText(searchInput.value.trim());
        filteredItems = q
          ? modality.items.filter((it) => normalizeSmartText(it).includes(q))
          : modality.items.slice();
        subIdx = 0;
        renderStudyList();
      });

      searchInput.addEventListener('keydown', (ev) => {
        if (ev.key === 'ArrowDown') {
          ev.preventDefault();
          ev.stopPropagation();
          if (filteredItems.length > 0) {
            subIdx = (subIdx + 1) % filteredItems.length;
            renderStudyList();
          }
        } else if (ev.key === 'ArrowUp') {
          ev.preventDefault();
          ev.stopPropagation();
          if (filteredItems.length > 0) {
            subIdx = (subIdx - 1 + filteredItems.length) % filteredItems.length;
            renderStudyList();
          }
        } else if (ev.key === 'Enter') {
          ev.preventDefault();
          ev.stopPropagation();
          if (filteredItems.length > 0) {
            chooseStudy(filteredItems[subIdx]);
          } else if (searchInput.value.trim()) {
            insertActuacionLine(formatImagingSentence((modality.modalTitle || modality.key) + ' de ' + searchInput.value.trim(), modality.prefix));
          }
        } else if (ev.key === 'Escape') {
          ev.preventDefault();
          ev.stopPropagation();
          closePanel(true);
        }
      });

      renderStudyList();
      panel.style.display = 'block';
      positionPanel();

      setTimeout(() => {
        try { searchInput.focus(); } catch (_) {}
      }, 10);
    }

    function handleSelectActuacionItem(item) {
      if (item && item.type === 'imaging') {
        renderImagingSearch(item);
      } else if (item && item.text) {
        insertActuacionLine(item.text);
      }
    }

    function renderSuggestions() {
      while (panel.firstChild) panel.removeChild(panel.firstChild);

      const header = doc.createElement('div');
      header.style.cssText = 'padding:4px 8px;font-size:10px;font-weight:bold;display:flex;align-items:center;justify-content:space-between;background:#e0f2fe;color:#0369a1;border-bottom:1px solid #bae6fd;';

      const leftTitle = doc.createElement('span');
      leftTitle.textContent = '@ Actuación Smart (Indicaciones / Imágenes)';
      header.appendChild(leftTitle);

      const rightHint = doc.createElement('span');
      rightHint.style.cssText = 'font-weight:normal;opacity:0.85;font-size:9.5px;';
      rightHint.textContent = '↑↓ · Enter · Esc';
      header.appendChild(rightHint);
      panel.appendChild(header);

      const list = doc.createElement('div');
      list.style.cssText = 'max-height:195px;overflow-y:auto;';

      matches.forEach((item, idx) => {
        const row = doc.createElement('div');
        const isActive = idx === activeIndex;
        row.style.cssText =
          'padding:4px 8px;cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:8px;border-bottom:1px solid #f1f5f9;' +
          (isActive ? 'background:#0284c7;color:#ffffff;font-weight:bold;' : 'background:#ffffff;color:#1e293b;');

        const tagSpan = doc.createElement('span');
        tagSpan.style.cssText = 'font-family:Consolas,monospace;font-size:10.5px;white-space:nowrap;' + (isActive ? 'color:#e0f2fe;' : 'color:#0284c7;font-weight:bold;');
        tagSpan.textContent = '@' + item.key;
        row.appendChild(tagSpan);

        const descSpan = doc.createElement('span');
        descSpan.style.cssText = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;text-align:right;font-size:10.5px;opacity:' + (isActive ? '0.98' : '0.82') + ';';
        descSpan.textContent = item.type === 'imaging' ? item.label : item.text;
        row.appendChild(descSpan);

        row.addEventListener('mouseenter', () => {
          if (activeIndex !== idx) {
            activeIndex = idx;
            renderSuggestions();
          }
        });

        row.addEventListener('mousedown', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          handleSelectActuacionItem(item);
        });

        list.appendChild(row);
      });

      panel.appendChild(list);
      panel.style.display = 'block';
      positionPanel();
    }

    function evaluateTrigger() {
      if (subMode) return;
      const val = textarea.value || '';
      const cursor = textarea.selectionStart || 0;
      const before = val.slice(0, cursor);
      const idx = before.lastIndexOf('@');

      if (idx === -1) {
        dismissedTriggerIndex = -1;
        if (panel.style.display !== 'none') closePanel(false);
        return;
      }

      if (idx === dismissedTriggerIndex) {
        if (panel.style.display !== 'none') closePanel(false);
        return;
      }
      dismissedTriggerIndex = -1;

      const query = before.slice(idx + 1);
      if (query.includes('\n') || query.includes(' ') || query.length > 30) {
        if (panel.style.display !== 'none') closePanel(false);
        return;
      }

      const normQ = normalizeSmartText(query.trim());
      const filtered = normQ
        ? smartData.actuaciones
            .filter((a) => normalizeSmartText(a.key + ' ' + (a.label || a.text || '')).includes(normQ))
            .slice(0, 8)
        : smartData.actuaciones.slice(0, 8);

      if (filtered.length === 0) {
        if (panel.style.display !== 'none') closePanel(false);
        return;
      }

      triggerIndex = idx;
      cursorAtTrigger = cursor;
      matches = filtered;
      if (activeIndex >= matches.length) activeIndex = 0;
      renderSuggestions();
    }

    textarea.addEventListener('input', () => {
      subMode = false;
      activeIndex = 0;
      evaluateTrigger();
    });

    textarea.addEventListener('keydown', (ev) => {
      if (panel.style.display === 'none' || subMode || matches.length === 0) return;

      if (ev.key === 'ArrowDown') {
        ev.preventDefault();
        ev.stopPropagation();
        activeIndex = (activeIndex + 1) % matches.length;
        renderSuggestions();
      } else if (ev.key === 'ArrowUp') {
        ev.preventDefault();
        ev.stopPropagation();
        activeIndex = (activeIndex - 1 + matches.length) % matches.length;
        renderSuggestions();
      } else if (ev.key === 'Enter') {
        ev.preventDefault();
        ev.stopPropagation();
        handleSelectActuacionItem(matches[activeIndex]);
      } else if (ev.key === 'Escape' || ev.key === 'Esc' || ev.keyCode === 27) {
        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation();
        if (triggerIndex >= 0) dismissedTriggerIndex = triggerIndex;
        closePanel(true);
      }
    }, true);

    win.addEventListener('keydown', (ev) => {
      if (panel.style.display === 'none') return;
      if (ev.key === 'Escape' || ev.key === 'Esc' || ev.keyCode === 27) {
        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation();
        if (triggerIndex >= 0) dismissedTriggerIndex = triggerIndex;
        closePanel(true);
      }
    }, true);

    doc.addEventListener('mousedown', (ev) => {
      if (panel.style.display === 'none') return;
      if (!panel.contains(ev.target) && ev.target !== textarea) {
        closePanel(false);
      }
    });

    win.addEventListener('resize', positionPanel);
    win.addEventListener('scroll', positionPanel, true);
  }

  // Listen for live sync updates & active patient queries from background.js (works even when Firefox is minimized!)
  browser.runtime.onMessage.addListener((msg) => {
    if (!msg) return;
    if (msg.type === 'GET_AVIS_ACTIVE_PATIENT') {
      const patient = extractActiveAvisPatient();
      if (patient) return Promise.resolve({ ok: true, patient });
      return;
    }
    if (msg.type !== 'AVIS_APPLY_FIELDS') return;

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
