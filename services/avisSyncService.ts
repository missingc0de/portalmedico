// Real-time AVIS Sync Bridge (Portal Médico -> Local HTTP Bridge + Web CustomEvent -> Firefox Extension)
// Injects an explicit "INICIAR SINCRONIZACIÓN CON AVIS" / "DETENER SINCRONIZACIÓN" button
// directly above the "MAYÚSCULAS" checkbox inside "Resumen Ficha Clínica" across all clinical forms.
// Sync ONLY runs while explicitly active, and stops automatically on leaving/switching ficha or closing app.

export interface AvisClinicalParams {
  peso?: string;
  talla?: string;
  pas?: string;
  pad?: string;
  fc?: string;
  cc?: string;
  temp?: string;
  satO2?: string;
}

export interface AvisSyncPayload {
  active: boolean;
  anamnesis: string;
  exploracion: string;
  actuacion: string;
  parametros?: AvisClinicalParams;
  source: string;
  force?: boolean;
}

const ENDPOINTS = [
  'http://127.0.0.1:8765/api/avis-sync',
  '/api/avis-sync',
];

const LAB_STATUS_ENDPOINTS = [
  'http://127.0.0.1:8765/api/portal-lab-status',
  '/api/portal-lab-status',
];

const LAB_IMPORT_ENDPOINTS = [
  'http://127.0.0.1:8765/api/portal-lab-import',
  '/api/portal-lab-import',
];

const BTN_WRAPPER_ID = 'pm-avis-sync-control-wrapper';

let isSyncActive = false;
let lastSentSerialized = '';
let getSourceFn: (() => string) | undefined;
let pendingAutoStartUntil = 0;

function normalizeLabel(text: string): string {
  return (text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[:*]/g, '')
    .trim()
    .toUpperCase();
}

function findSummaryTextareas(): {
  anamnesis: HTMLTextAreaElement | null;
  exploracion: HTMLTextAreaElement | null;
  actuacion: HTMLTextAreaElement | null;
} {
  const result: {
    anamnesis: HTMLTextAreaElement | null;
    exploracion: HTMLTextAreaElement | null;
    actuacion: HTMLTextAreaElement | null;
  } = {
    anamnesis: null,
    exploracion: null,
    actuacion: null,
  };

  const byId = {
    anamnesis: document.getElementById('anamnesisText') as HTMLTextAreaElement | null,
    exploracion: document.getElementById('exploracionText') as HTMLTextAreaElement | null,
    actuacion: document.getElementById('actuacionText') as HTMLTextAreaElement | null,
  };
  if (byId.anamnesis?.tagName === 'TEXTAREA') result.anamnesis = byId.anamnesis;
  if (byId.exploracion?.tagName === 'TEXTAREA') result.exploracion = byId.exploracion;
  if (byId.actuacion?.tagName === 'TEXTAREA') result.actuacion = byId.actuacion;

  if (result.anamnesis && result.exploracion && result.actuacion) {
    return result;
  }

  const labels = Array.from(document.querySelectorAll('label'));
  const targetMap: Record<string, keyof typeof result> = {
    ANAMNESIS: 'anamnesis',
    EXPLORACION: 'exploracion',
    ACTUACION: 'actuacion',
  };

  for (const label of labels) {
    const norm = normalizeLabel(label.textContent || '');
    const key = targetMap[norm];
    if (!key) continue;

    let container: HTMLElement | null = label.parentElement;
    let candidate: HTMLTextAreaElement | null = null;
    for (let depth = 0; depth < 3 && container; depth++) {
      const textareas = container.querySelectorAll('textarea');
      if (textareas.length === 1) {
        candidate = textareas[0] as HTMLTextAreaElement;
        break;
      }
      container = container.parentElement;
    }

    if (!candidate) continue;

    const isSummaryStyle = candidate.className.includes('font-mono') || !candidate.closest('form');
    if (!result[key] || isSummaryStyle) {
      result[key] = candidate;
    }
  }

  return result;
}

function getInputValByIdsOrNames(candidates: string[]): string {
  for (const key of candidates) {
    const byId = document.getElementById(key) as HTMLInputElement | null;
    if (byId && byId.tagName === 'INPUT' && byId.value.trim()) {
      return byId.value.trim();
    }
    const byName = document.querySelector(`input[name="${key}"]`) as HTMLInputElement | null;
    if (byName && byName.value.trim()) {
      return byName.value.trim();
    }
  }
  return '';
}

function cleanNum(raw: string, min: number, max: number): string {
  if (!raw) return '';
  const m = raw.replace(',', '.').match(/\d+(\.\d+)?/);
  if (!m) return '';
  const num = parseFloat(m[0]);
  if (Number.isNaN(num) || num < min || num > max) return '';
  return m[0];
}

function parseBloodPressure(raw: string): { pas: string; pad: string } {
  if (!raw || !raw.includes('/')) return { pas: '', pad: '' };
  const parts = raw.split('/');
  if (parts.length < 2) return { pas: '', pad: '' };
  const pas = cleanNum(parts[0], 40, 300);
  const pad = cleanNum(parts[1], 20, 200);
  if (!pas || !pad) return { pas: '', pad: '' };
  return { pas, pad };
}

function extractClinicalParams(): AvisClinicalParams {
  const peso = cleanNum(getInputValByIdsOrNames(['peso', 'efPeso', 'pesoActual']), 0.5, 499);
  const talla = cleanNum(getInputValByIdsOrNames(['talla', 'efTalla']), 30, 250);
  const paRaw = getInputValByIdsOrNames(['pa', 'efPa', 'presionArterial']);
  const { pas, pad } = parseBloodPressure(paRaw);
  const fc = cleanNum(getInputValByIdsOrNames(['fc', 'efFc', 'cardiovascularFc']), 30, 250);
  const cc = cleanNum(getInputValByIdsOrNames(['cc', 'efCc', 'circunferenciaCintura', 'cintura']), 20, 250);
  const temp = cleanNum(getInputValByIdsOrNames(['temp', 'temperatura', 'efTemp', 'tAxilar']), 33, 43);
  const satO2 = cleanNum(getInputValByIdsOrNames(['satO2', 'sato2', 'saturacion', 'spo2', 'efSatO2']), 50, 100);

  const params: AvisClinicalParams = {};
  if (peso) params.peso = peso;
  if (talla) params.talla = talla;
  if (pas) params.pas = pas;
  if (pad) params.pad = pad;
  if (fc) params.fc = fc;
  if (cc) params.cc = cc;
  if (temp) params.temp = temp;
  if (satO2) params.satO2 = satO2;
  return params;
}

async function postAvisSync(payload: AvisSyncPayload, useKeepalive = false): Promise<void> {
  // 1. Update DOM dataset + emit CustomEvent for Firefox Extension Web Reader (works in browser Web version)
  try {
    document.documentElement.dataset.avisSyncActive = payload.active ? 'true' : 'false';
    window.dispatchEvent(new CustomEvent('portalmedico-avis-sync', { detail: payload }));
  } catch {
    // ignore
  }

  // 2. Post to local Python bridge (works in WebView2 PC desktop app)
  const body = JSON.stringify(payload);
  for (const url of ENDPOINTS) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        keepalive: useKeepalive,
      });
      if (res.ok) return;
    } catch {
      // Try next endpoint
    }
  }
}

function updateInjectedButtonUI(): void {
  const wrapper = document.getElementById(BTN_WRAPPER_ID);
  if (!wrapper) return;
  const btn = wrapper.querySelector('button');
  if (!btn) return;

  if (isSyncActive) {
    btn.className =
      'w-full py-1.5 px-2.5 rounded-lg text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer bg-rose-600 hover:bg-rose-700 text-white border border-rose-500';
    btn.innerHTML =
      '<span style="width:8px;height:8px;border-radius:9999px;background:#4ade80;display:inline-block;box-shadow:0 0 6px #4ade80;"></span>' +
      '<span>DETENER SINCRONIZACIÓN AVIS</span>';
    btn.title = 'Sincronizando en tiempo real con AVIS. Haz clic para detener.';
  } else {
    btn.className =
      'w-full py-1.5 px-2.5 rounded-lg text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer bg-gradient-to-r from-sky-600 to-emerald-600 hover:from-sky-500 hover:to-emerald-500 text-white border border-sky-500/40';
    btn.innerHTML =
      '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>' +
      '<span>INICIAR SINCRONIZACIÓN CON AVIS</span>';
    btn.title = 'Comienza a enviar Anamnesis, Exploración y Actuación en tiempo real a AVIS (Firefox).';
  }
}

function pushCurrentFields(force = false): void {
  if (!isSyncActive) return;
  const { anamnesis, exploracion, actuacion } = findSummaryTextareas();
  if (!anamnesis && !exploracion && !actuacion) {
    // Summary panel unmounted (user left the ficha) -> stop automatically
    stopAvisSync();
    return;
  }

  const parametros = extractClinicalParams();
  const payload: AvisSyncPayload = {
    active: true,
    anamnesis: anamnesis?.value ?? '',
    exploracion: exploracion?.value ?? '',
    actuacion: actuacion?.value ?? '',
    parametros,
    source: getSourceFn ? getSourceFn() : document.title || 'Portal Médico',
    force,
  };

  const serialized = `${payload.anamnesis}\u0000${payload.exploracion}\u0000${payload.actuacion}\u0000${JSON.stringify(parametros)}`;
  if (!force && serialized === lastSentSerialized) return;
  lastSentSerialized = serialized;

  void postAvisSync(payload, false);
}

export function startAvisSyncNow(): void {
  pendingAutoStartUntil = 0;
  isSyncActive = true;
  lastSentSerialized = '';
  updateInjectedButtonUI();
  pushCurrentFields(true);
  void importDemographicsFromAvisOnSyncStart();
}

/**
 * Schedules AVIS sync to start automatically as soon as the next clinical form
 * mounts its "Resumen Ficha Clínica" panel (used when opening a patient from Mis Pacientes).
 */
export function requestAutoStartAvisSync(): void {
  pendingAutoStartUntil = Date.now() + 12000;
}

export function stopAvisSync(useKeepalive = false): void {
  const wasActive = isSyncActive;
  isSyncActive = false;
  lastSentSerialized = '';
  updateInjectedButtonUI();
  if (wasActive || document.documentElement.dataset.avisSyncActive === 'true') {
    void postAvisSync(
      {
        active: false,
        anamnesis: '',
        exploracion: '',
        actuacion: '',
        source: '',
      },
      useKeepalive
    );
  }
}

export function isAvisSyncRunning(): boolean {
  return isSyncActive;
}

// Find the MAYÚSCULAS checkbox container inside "Resumen Ficha Clínica" and inject our Start/Stop button right above it
function ensureSyncButtonMounted(): void {
  const { anamnesis, exploracion, actuacion } = findSummaryTextareas();
  if (!anamnesis && !exploracion && !actuacion) return;

  if (!document.getElementById(BTN_WRAPPER_ID)) {
    // Locate the MAYÚSCULAS label inside the summary column
    const labels = Array.from(document.querySelectorAll('label'));
    let mayusContainer: HTMLElement | null = null;
    for (const lbl of labels) {
      const txt = normalizeLabel(lbl.textContent || '');
      if (txt === 'MAYUSCULAS' && lbl.querySelector('input[type="checkbox"]')) {
        mayusContainer = lbl.parentElement;
        break;
      }
    }

    if (!mayusContainer || !mayusContainer.parentElement) return;

    const wrapper = document.createElement('div');
    wrapper.id = BTN_WRAPPER_ID;
    wrapper.className = 'mb-2 flex-shrink-0 w-full';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.addEventListener('click', () => {
      if (isSyncActive) {
        stopAvisSync();
      } else {
        startAvisSyncNow();
      }
    });

    wrapper.appendChild(btn);
    mayusContainer.parentElement.insertBefore(wrapper, mayusContainer);
  }

  if (pendingAutoStartUntil > 0) {
    if (Date.now() <= pendingAutoStartUntil) {
      pendingAutoStartUntil = 0;
      if (!isSyncActive) {
        startAvisSyncNow();
        return;
      }
    } else {
      pendingAutoStartUntil = 0;
    }
  }

  updateInjectedButtonUI();
}

function findActiveLabFields(): {
  dateInput: HTMLInputElement | null;
  textInput: HTMLTextAreaElement | null;
} {
  const dateCandidates = [
    'laboratorioFecha',
    'ultimoLaboratorioFecha',
    'fechaExamenLaboratorio',
    'examenesFecha',
    'fechaLaboratorio',
  ];
  const textCandidates = [
    'laboratorioResultados',
    'ultimoLaboratorioResultados',
    'resultadosLaboratorio',
    'examenes',
  ];

  let dateInput: HTMLInputElement | null = null;
  for (const key of dateCandidates) {
    const byId = document.getElementById(key) as HTMLInputElement | null;
    if (byId && byId.tagName === 'INPUT') { dateInput = byId; break; }
    const byName = document.querySelector(`input[name="${key}"]`) as HTMLInputElement | null;
    if (byName) { dateInput = byName; break; }
  }

  let textInput: HTMLTextAreaElement | null = null;
  for (const key of textCandidates) {
    const byId = document.getElementById(key) as HTMLTextAreaElement | null;
    if (byId && byId.tagName === 'TEXTAREA') { textInput = byId; break; }
    const byName = document.querySelector(`textarea[name="${key}"]`) as HTMLTextAreaElement | null;
    if (byName) { textInput = byName; break; }
  }

  if (!textInput) {
    textInput = document.querySelector('textarea[placeholder*="laboratorio" i]') as HTMLTextAreaElement | null;
  }

  // Fallback por etiqueta "Laboratorio" (común a todas las fichas)
  if (!textInput || !dateInput) {
    const headers = Array.from(document.querySelectorAll('label, h3, h4'));
    for (const h of headers) {
      const norm = normalizeLabel(h.textContent || '');
      if (norm === 'LABORATORIO' || norm === 'FECHA EXAMEN LABORATORIO') {
        let box: HTMLElement | null = h.parentElement;
        for (let d = 0; d < 3 && box; d++) {
          if (!dateInput) {
            const inp = box.querySelector('input[type="date"]') as HTMLInputElement | null;
            if (inp) dateInput = inp;
          }
          if (!textInput) {
            const ta = box.querySelector('textarea') as HTMLTextAreaElement | null;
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

function setReactControlValue(el: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  const proto = el.tagName === 'TEXTAREA'
    ? window.HTMLTextAreaElement.prototype
    : window.HTMLInputElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
  if (descriptor && typeof descriptor.set === 'function') {
    descriptor.set.call(el, value);
  } else {
    el.value = value;
  }
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

function applyIncomingLabImport(payload: { dateISO?: string; resultsText?: string }): boolean {
  const { dateInput, textInput } = findActiveLabFields();
  if (!textInput) return false;
  if (dateInput && payload.dateISO) {
    setReactControlValue(dateInput, payload.dateISO);
  }
  if (typeof payload.resultsText === 'string') {
    setReactControlValue(textInput, payload.resultsText);
    try {
      textInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const prevShadow = textInput.style.boxShadow;
      textInput.style.boxShadow = '0 0 0 3px rgba(16, 185, 129, 0.55)';
      window.setTimeout(() => { textInput.style.boxShadow = prevShadow; }, 1600);
    } catch {}
  }
  return true;
}

async function postPortalLabStatus(active: boolean, source: string, useKeepalive = false): Promise<void> {
  try {
    document.documentElement.dataset.portalLabActive = active ? 'true' : 'false';
    window.dispatchEvent(new CustomEvent('portalmedico-lab-status', { detail: { active, source } }));
  } catch {}

  const body = JSON.stringify({ active, source });
  for (const url of LAB_STATUS_ENDPOINTS) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        keepalive: useKeepalive,
      });
      if (res.ok) return;
    } catch {}
  }
}

async function pollPortalLabImports(): Promise<void> {
  for (const url of LAB_IMPORT_ENDPOINTS) {
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) continue;
      const data = await res.json();
      if (data && Array.isArray(data.imports) && data.imports.length > 0) {
        const latest = data.imports[data.imports.length - 1];
        applyIncomingLabImport(latest);
      }
      return;
    } catch {}
  }
}

export function startAvisSyncObserver(getSourceName?: () => string): () => void {
  getSourceFn = getSourceName;
  document.documentElement.dataset.avisSyncActive = 'false';

  let debounceTimer: number | null = null;
  let stopped = false;
  let lastLabActive: boolean | null = null;
  let lastLabStatusPing = 0;
  let lastLabImportPoll = 0;

  const tick = () => {
    if (stopped) return;
    ensureSyncButtonMounted();
    if (isSyncActive) {
      pushCurrentFields(false);
    }

    const now = Date.now();
    const { textInput } = findActiveLabFields();
    const hasLab = Boolean(textInput);
    const source = getSourceFn ? getSourceFn() : document.title || 'Portal Médico';
    if (hasLab !== lastLabActive || (hasLab && now - lastLabStatusPing > 10000)) {
      lastLabActive = hasLab;
      lastLabStatusPing = now;
      void postPortalLabStatus(hasLab, source, false);
    }
    if (hasLab && now - lastLabImportPoll > 1100) {
      lastLabImportPoll = now;
      void pollPortalLabImports();
    }
  };

  const intervalId = window.setInterval(tick, 350);

  const handleWebLabImport = (ev: Event) => {
    const detail = (ev as CustomEvent<{ dateISO?: string; resultsText?: string }>).detail;
    if (detail) applyIncomingLabImport(detail);
  };

  const handleInput = () => {
    if (!isSyncActive || stopped) return;
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(() => {
      if (!stopped && isSyncActive) pushCurrentFields(false);
    }, 150);
  };

  const handleUnload = () => {
    stopAvisSync(true);
    void postPortalLabStatus(false, '', true);
  };

  window.addEventListener('portalmedico-import-lab', handleWebLabImport);
  document.addEventListener('input', handleInput, true);
  window.addEventListener('beforeunload', handleUnload);
  window.addEventListener('pagehide', handleUnload);

  return () => {
    stopped = true;
    window.clearInterval(intervalId);
    window.removeEventListener('portalmedico-import-lab', handleWebLabImport);
    document.removeEventListener('input', handleInput, true);
    window.removeEventListener('beforeunload', handleUnload);
    window.removeEventListener('pagehide', handleUnload);
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    stopAvisSync(true);
    void postPortalLabStatus(false, '', true);
  };
}

export interface AvisActivePatient {
  nombre: string;
  rut: string;
  edad: string;
  edadNum?: number | null;
  sexo?: string;
  prevision?: string;
  updatedAt?: number;
}

function isInsideFloatingWindow(el: Element): boolean {
  let cur: Element | null = el;
  while (cur) {
    const cls = cur.className;
    if (typeof cls === 'string' && cls.includes('fixed') && (cls.includes('z-[60]') || cls.includes('z-50'))) {
      return true;
    }
    cur = cur.parentElement;
  }
  return false;
}

function applyAvisDemographicsToActiveForm(patient: AvisActivePatient): void {
  // 1. Edad (solo años, solo el número)
  const edadNumStr =
    typeof patient.edadNum === 'number'
      ? String(patient.edadNum)
      : (String(patient.edad || '').match(/\d+/) || [''])[0];

  if (edadNumStr) {
    const edadCandidates = Array.from(
      document.querySelectorAll<HTMLInputElement>('input[name="edad"], input#edad')
    ).filter((el) => el.type !== 'hidden' && !el.disabled && !el.readOnly && !isInsideFloatingWindow(el));

    const edadInput = edadCandidates[0];
    if (edadInput && edadInput.value !== edadNumStr) {
      const desc = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value');
      if (desc && desc.set) desc.set.call(edadInput, edadNumStr);
      else edadInput.value = edadNumStr;
      edadInput.dispatchEvent(new Event('input', { bubbles: true }));
      edadInput.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  // 2. Sexo (radios o select en la ficha activa)
  const rawSexo = String(patient.sexo || '').trim().toLowerCase();
  const isFem = /^(f|mujer|femenin)/.test(rawSexo);
  const isMasc = /^(m|hombre|masculin|var[oó]n)/.test(rawSexo);

  if (isFem || isMasc) {
    const matchesTargetSexo = (val: string): boolean => {
      const v = (val || '').trim().toLowerCase();
      if (isFem) return /^(f|mujer|femenin)/.test(v);
      if (isMasc) return /^(m|hombre|masculin|var[oó]n)/.test(v);
      return false;
    };

    const radios = Array.from(
      document.querySelectorAll<HTMLInputElement>('input[type="radio"][name="sexo"]')
    ).filter((el) => !el.disabled && !isInsideFloatingWindow(el));

    let appliedSexo = false;
    for (const radio of radios) {
      const lblText = radio.closest('label')?.textContent || '';
      if (matchesTargetSexo(radio.value) || matchesTargetSexo(lblText)) {
        if (!radio.checked) {
          radio.click();
        }
        appliedSexo = true;
        break;
      }
    }

    if (!appliedSexo) {
      const selects = Array.from(
        document.querySelectorAll<HTMLSelectElement>('select[name="sexo"], select#sexo')
      ).filter((el) => !el.disabled && !isInsideFloatingWindow(el));

      const sel = selects[0];
      if (sel) {
        const opt = Array.from(sel.options).find(
          (o) => matchesTargetSexo(o.value) || matchesTargetSexo(o.textContent || '')
        );
        if (opt && sel.value !== opt.value) {
          const desc = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value');
          if (desc && desc.set) desc.set.call(sel, opt.value);
          else sel.value = opt.value;
          sel.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }
    }
  }

  // 3. Si es Ingreso o Control ECICEP, nombrar la pestaña activa con el nombre completo del paciente
  const fullName = String(patient.nombre || '').trim();
  if (fullName) {
    try {
      window.dispatchEvent(
        new CustomEvent('portalmedico-avis-rename-ecicep-tab', { detail: { name: fullName } })
      );
    } catch {
      // ignore
    }
  }
}

async function importDemographicsFromAvisOnSyncStart(): Promise<void> {
  try {
    const patient = await fetchActiveAvisPatient();
    if (!patient || !isSyncActive) return;
    applyAvisDemographicsToActiveForm(patient);
    // Re-push summary shortly after React updates Edad/Sexo in Resumen Ficha Clínica
    window.setTimeout(() => {
      if (isSyncActive) pushCurrentFields(true);
    }, 180);
  } catch {
    // ignore
  }
}

const ACTIVE_PATIENT_ENDPOINTS = [
  'http://127.0.0.1:8765/api/avis-active-patient',
  '/api/avis-active-patient',
];

const COMMAND_ENDPOINTS = [
  'http://127.0.0.1:8765/api/avis-command',
  '/api/avis-command',
];

async function readBridgeActivePatient(): Promise<(AvisActivePatient & { seq?: number }) | null> {
  for (const url of ACTIVE_PATIENT_ENDPOINTS) {
    try {
      const resp = await fetch(url, { cache: 'no-store' });
      if (resp.ok) {
        const data = await resp.json();
        if (data && (data.nombre || data.rut)) {
          return data;
        }
        return { nombre: '', rut: '', edad: '', seq: data?.seq || 0, updatedAt: data?.updatedAt || 0 };
      }
    } catch {
      // Try next endpoint
    }
  }
  return null;
}

/**
 * Fetches Nombre, RUT and Edad from the currently active Historia Clínica tab in AVIS
 * via the Firefox/Chrome extension (works both in Portal Médico Web and PC WebView2).
 */
export async function fetchActiveAvisPatient(): Promise<AvisActivePatient | null> {
  // 1. Try direct Web Extension postMessage bridge first (immune to Firefox Xray Vision; works in Firefox & Chrome Web)
  const webResult = await new Promise<{ answered: boolean; patient: AvisActivePatient | null }>((resolve) => {
    const requestId = `pm_pat_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    let settled = false;
    const finish = (answered: boolean, patient: AvisActivePatient | null) => {
      if (settled) return;
      settled = true;
      window.removeEventListener('message', onMsg);
      window.clearTimeout(timer);
      resolve({ answered, patient });
    };
    const onMsg = (ev: MessageEvent) => {
      if (ev.source !== window || !ev.data || ev.data.type !== 'PM_AVIS_ACTIVE_PATIENT_RES') return;
      if (ev.data.requestId && ev.data.requestId !== requestId) return;
      const patient = ev.data.ok && ev.data.patient ? (ev.data.patient as AvisActivePatient) : null;
      finish(true, patient);
    };
    const timer = window.setTimeout(() => finish(false, null), 1200);
    window.addEventListener('message', onMsg);
    try {
      window.postMessage({ type: 'PM_AVIS_ACTIVE_PATIENT_REQ', requestId }, '*');
    } catch {
      finish(false, null);
    }
  });

  if (webResult.answered) {
    return (webResult.patient && (webResult.patient.nombre || webResult.patient.rut))
      ? webResult.patient
      : null;
  }

  // 2. Local PC WebView2 bridge: ask extension to query the currently active AVIS tab now
  const initial = await readBridgeActivePatient();
  const initialSeq = initial?.seq || 0;

  for (const url of COMMAND_ENDPOINTS) {
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'fetch_active_patient', params: {} }),
      });
      if (resp.ok) break;
    } catch {
      // Try next endpoint
    }
  }

  // Poll briefly for fresh patient data pushed by the extension (polls commands every 400ms)
  const deadline = Date.now() + 1300;
  while (Date.now() < deadline) {
    await new Promise((r) => window.setTimeout(r, 200));
    const current = await readBridgeActivePatient();
    if (current && (current.seq || 0) > initialSeq && (current.nombre || current.rut)) {
      return current;
    }
  }

  // Fallback to cached active patient on bridge if recent
  if (initial && (initial.nombre || initial.rut)) {
    return initial;
  }

  return webResult.patient;
}
