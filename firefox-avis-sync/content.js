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
