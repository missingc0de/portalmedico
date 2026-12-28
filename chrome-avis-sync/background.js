import './compat.js';
import './cyb_pdf_parser.js';

// Keep MV3 service worker responsive via chrome.alarms
try {
  chrome.alarms.create('pm_poll_keepalive', { periodInMinutes: 0.5 });
  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm && alarm.name === 'pm_poll_keepalive') {
      void pollPortalMedico();
    }
  });
} catch (_) {}

// Persistent Background Script for Firefox (MV2)
// Runs continuously even when Firefox or the AVIS tab is minimized/in background.

const BRIDGE_URL = 'http://127.0.0.1:8765/api/avis-sync';
const AGENDA_BRIDGE_URL = 'http://127.0.0.1:8765/api/avis-agenda';
const COMMAND_BRIDGE_URL = 'http://127.0.0.1:8765/api/avis-command';
const LAB_STATUS_BRIDGE_URL = 'http://127.0.0.1:8765/api/portal-lab-status';
const LAB_IMPORT_BRIDGE_URL = 'http://127.0.0.1:8765/api/portal-lab-import';
const POLL_INTERVAL_MS = 400;

// Map<tabId, { active: boolean, source: string, updatedAt: number }>
const portalWebLabTabs = new Map();

let autoSync = true;
let syncEmpty = false;
let bridgeConnected = false;
let syncActiveFromPortal = false;
const portalWebTabs = new Set();
let webSeqCounter = 0;
let lastData = {
  active: false,
  anamnesis: '',
  exploracion: '',
  actuacion: '',
  parametros: {},
  source: '',
  updatedAt: 0,
  seq: 0,
};
let lastBroadcastSeq = -1;
let lastSyncTime = 0;
let lastAgenda = {
  patients: [],
  agendaDate: '',
  updatedAt: 0,
  pageUrl: '',
};
// Map<tabId, frameId> pointing directly to lista_consulta.cfm iframe
const avisAgendaTabs = new Map();
// Map<tabId, frameId> pointing directly to portada_hc.cfm iframe
const avisPortadaTabs = new Map();

const PORTADA_ACTIONS = new Set([
  'prev_day',
  'next_day',
  'today',
  'set_date',
  'open_agenda',
  'open_agrupal',
  'open_rclinica',
  'reload_agenda',
]);

const FOCUS_ACTIONS = new Set([
  'open_hc',
  'open_hc_admin',
  'open_pendientes',
  'open_sic',
  'open_agenda',
  'open_agrupal',
  'open_rclinica',
]);

let cachedPdfjsLib = null;

async function parseCybPdfBytes(bytesArray, sourceUrl) {
  if (!cachedPdfjsLib) {
    const mod = await import(browser.runtime.getURL('lib/pdf.min.mjs'));
    mod.GlobalWorkerOptions.workerSrc = browser.runtime.getURL('lib/pdf.worker.min.mjs');
    cachedPdfjsLib = mod;
  }
  const data = bytesArray instanceof Uint8Array ? bytesArray : new Uint8Array(bytesArray);
  const loadingTask = cachedPdfjsLib.getDocument({ data, useSystemFonts: true, disableWorker: true });
  const doc = await loadingTask.promise;
  const pages = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    const items = [];
    for (const it of tc.items) {
      if (it && it.str && it.str.trim()) {
        items.push({
          str: it.str,
          x: it.transform[4],
          y: it.transform[5],
        });
      }
    }
    pages.push({ items });
  }
  if (typeof globalThis.parseCybPagesToSummary !== 'function') {
    throw new Error('Parser de CYB no disponible.');
  }
  return globalThis.parseCybPagesToSummary(pages, sourceUrl || '');
}

async function checkPortalLabActive() {
  // 1. Check cached Firefox Portal Web tabs (verify live via PING)
  for (const [tabId, info] of Array.from(portalWebLabTabs.entries())) {
    try {
      const resp = await browser.tabs.sendMessage(tabId, { type: 'PORTAL_WEB_PING_LAB' });
      if (resp && resp.active) {
        portalWebLabTabs.set(tabId, { active: true, source: resp.source || info.source || 'Portal Médico Web', updatedAt: Date.now() });
        return { active: true, target: 'web', tabId, source: resp.source || info.source || 'Portal Médico Web' };
      }
      portalWebLabTabs.delete(tabId);
    } catch (_) {
      portalWebLabTabs.delete(tabId);
    }
  }

  // 2. Actively scan all open Firefox tabs (works even if extension was reloaded after Portal Médico tab opened!)
  try {
    const allTabs = await browser.tabs.query({});
    for (const tab of allTabs) {
      if (!tab.id || !tab.url || tab.url.startsWith('about:') || tab.url.startsWith('moz-extension:')) continue;
      if (tab.url.includes('portal.cybserviciosmedicos.cl')) continue;
      try {
        const resp = await browser.tabs.sendMessage(tab.id, { type: 'PORTAL_WEB_PING_LAB' });
        if (resp && resp.active) {
          portalWebLabTabs.set(tab.id, { active: true, source: resp.source || tab.title || 'Portal Médico Web', updatedAt: Date.now() });
          return { active: true, target: 'web', tabId: tab.id, source: resp.source || tab.title || 'Portal Médico Web' };
        }
      } catch (_) {}
    }
  } catch (_) {}

  // 3. Check PC WebView2 local bridge
  try {
    const resp = await fetch(LAB_STATUS_BRIDGE_URL, { cache: 'no-store' });
    if (resp.ok) {
      const data = await resp.json();
      if (data && data.active && (!data.updatedAt || Date.now() - data.updatedAt < 45000)) {
        return { active: true, target: 'pc', source: data.source || 'Portal Médico PC' };
      }
    }
  } catch (_) {}

  return { active: false, target: '', source: '' };
}

async function sendLabToPortal(payload) {
  let delivered = false;

  // Ensure we know the currently active tab(s)
  const check = await checkPortalLabActive();
  if (check.active && check.target === 'web' && check.tabId) {
    try {
      const resp = await browser.tabs.sendMessage(check.tabId, {
        type: 'PORTAL_WEB_IMPORT_LAB',
        payload,
      });
      if (resp && resp.ok) delivered = true;
    } catch (_) {
      portalWebLabTabs.delete(check.tabId);
    }
  }

  // Also deliver to PC WebView2 local bridge if active
  try {
    const stResp = await fetch(LAB_STATUS_BRIDGE_URL, { cache: 'no-store' });
    if (stResp.ok) {
      const st = await stResp.json();
      if (st && st.active) {
        const postResp = await fetch(LAB_IMPORT_BRIDGE_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (postResp.ok) delivered = true;
      }
    }
  } catch (_) {}

  return { ok: delivered };
}

const CYB_LOGIN_URL = 'https://portal.cybserviciosmedicos.cl/PortalLoginConvenio';

function formatRutCyb(raw) {
  const clean = String(raw || '').replace(/[^0-9kK]/g, '').toUpperCase();
  if (clean.length < 2) return clean;
  return clean.slice(0, -1) + '-' + clean.slice(-1);
}

async function handleOpenCybCommand(params) {
  const formattedRut = formatRutCyb(params && params.rut ? params.rut : '');
  if (!formattedRut) return { executed: false };

  await browser.storage.local.set({
    cybPendingSearch: {
      rut: formattedRut,
      expiresAt: Date.now() + 90000,
    },
  });

  try {
    const cybTabs = await browser.tabs.query({ url: 'https://portal.cybserviciosmedicos.cl/*' });
    if (cybTabs && cybTabs.length > 0) {
      const existing = cybTabs[0];
      try {
        await browser.tabs.update(existing.id, { active: true });
        if (existing.windowId !== undefined) {
          await browser.windows.update(existing.windowId, { focused: true });
        }
      } catch (_) {}

      try {
        const resp = await browser.tabs.sendMessage(existing.id, {
          type: 'CYB_SEARCH_RUT',
          rut: formattedRut,
        });
        if (resp && resp.executed) {
          return { executed: true, tabId: existing.id };
        }
      } catch (_) {}

      // Fallback: reload/navigate existing tab to login page
      await browser.tabs.update(existing.id, { url: CYB_LOGIN_URL, active: true });
      return { executed: true, tabId: existing.id };
    }
  } catch (_) {}

  const created = await browser.tabs.create({ url: CYB_LOGIN_URL, active: true });
  try {
    if (created && created.windowId !== undefined) {
      await browser.windows.update(created.windowId, { focused: true });
    }
  } catch (_) {}
  return { executed: true, tabId: created && created.id };
}

async function executeAvisCommand(command) {
  if (!command || !command.action) return { executed: false };
  if (command.action === 'open_cyb') {
    return handleOpenCybCommand(command.params || {});
  }
  const isPortadaCmd = PORTADA_ACTIONS.has(command.action);
  const shouldFocus = FOCUS_ACTIONS.has(command.action);
  const primaryMap = isPortadaCmd ? avisPortadaTabs : avisAgendaTabs;

  // Build candidate list: registered frame first, then fallback to other map, then all open tabs
  const candidates = [];
  for (const [tabId, frameId] of primaryMap.entries()) {
    candidates.push({ tabId, frameId });
  }
  const secondaryMap = isPortadaCmd ? avisAgendaTabs : avisPortadaTabs;
  for (const [tabId] of secondaryMap.entries()) {
    if (!candidates.some((c) => c.tabId === tabId)) {
      candidates.push({ tabId, frameId: undefined });
    }
  }
  if (candidates.length === 0) {
    try {
      const allTabs = await browser.tabs.query({});
      for (const tab of allTabs) {
        if (tab.id && tab.url && !tab.url.startsWith('about:') && !tab.url.startsWith('moz-extension:') && !tab.url.startsWith('chrome:') && !tab.url.startsWith('chrome-extension:')) {
          candidates.push({ tabId: tab.id, frameId: undefined });
        }
      }
    } catch (_) {}
  }

  for (const { tabId, frameId } of candidates) {
    try {
      const tab = await browser.tabs.get(tabId);
      if (!tab) {
        avisAgendaTabs.delete(tabId);
        avisPortadaTabs.delete(tabId);
        continue;
      }
      if (shouldFocus) {
        try {
          await browser.tabs.update(tabId, { active: true });
          if (tab.windowId !== undefined) {
            await browser.windows.update(tab.windowId, { focused: true });
          }
        } catch (_) {}
      }
      const sendOpts = typeof frameId === 'number' ? { frameId } : undefined;
      const resp = await browser.tabs.sendMessage(
        tabId,
        { type: 'AVIS_EXEC_COMMAND', command },
        sendOpts
      );
      if (resp && resp.executed) {
        return { executed: true, tabId, frameId };
      }
    } catch (_) {
      // Do not permanently delete on transient frame reload
    }
  }
  return { executed: false };
}

function isPortalConnected() {
  return bridgeConnected || portalWebTabs.size > 0;
}

// Map<tabId, { title: string, url: string, lastSeen: number }>
const avisTabs = new Map();

// Restore persisted settings & last agenda
browser.storage.local.get(['autoSync', 'syncEmpty', 'lastAgenda']).then((res) => {
  if (typeof res.autoSync === 'boolean') autoSync = res.autoSync;
  if (typeof res.syncEmpty === 'boolean') syncEmpty = res.syncEmpty;
  if (res.lastAgenda && Array.isArray(res.lastAgenda.patients)) {
    lastAgenda = res.lastAgenda;
  }
  updateBadge();
}).catch(() => {});

async function pushAgendaToPortal(agendaPayload) {
  // 1. Push to Portal Médico PC WebView bridge if running
  try {
    await fetch(AGENDA_BRIDGE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(agendaPayload),
    });
  } catch (_) {}

  // 2. Push to all open Portal Médico Web tabs in Firefox
  for (const tabId of Array.from(portalWebTabs)) {
    try {
      await browser.tabs.sendMessage(tabId, {
        type: 'PORTAL_WEB_AGENDA',
        payload: agendaPayload,
      });
    } catch (_) {
      portalWebTabs.delete(tabId);
    }
  }
}

function updateBadge() {
  try {
    if (!autoSync) {
      browser.browserAction.setBadgeText({ text: 'OFF' });
      browser.browserAction.setBadgeBackgroundColor({ color: '#64748b' });
      return;
    }
    if (!isPortalConnected()) {
      browser.browserAction.setBadgeText({ text: '!' });
      browser.browserAction.setBadgeBackgroundColor({ color: '#d97706' });
      return;
    }
    if (avisTabs.size > 0 && syncActiveFromPortal) {
      browser.browserAction.setBadgeText({ text: 'ON' });
      browser.browserAction.setBadgeBackgroundColor({ color: '#10b981' });
    } else if (avisTabs.size > 0) {
      browser.browserAction.setBadgeText({ text: 'RDY' });
      browser.browserAction.setBadgeBackgroundColor({ color: '#0284c7' });
    } else {
      browser.browserAction.setBadgeText({ text: '...' });
      browser.browserAction.setBadgeBackgroundColor({ color: '#0284c7' });
    }
  } catch (_) {}
}

async function pushToAvisTabs(data, force = false) {
  if (!data) return { syncedTabs: 0, updatedFields: 0 };

  const targetTabIds = Array.from(avisTabs.keys());
  let syncedTabs = 0;
  let updatedFields = 0;

  for (const tabId of targetTabIds) {
    try {
      // Verify tab still exists (works even if tab is minimized or in another window)
      const tab = await browser.tabs.get(tabId);
      if (!tab) {
        avisTabs.delete(tabId);
        continue;
      }
      avisTabs.set(tabId, {
        title: tab.title || 'Historia Clínica AVIS',
        url: tab.url || '',
        lastSeen: Date.now(),
      });

      const resp = await browser.tabs.sendMessage(tabId, {
        type: 'AVIS_APPLY_FIELDS',
        payload: data,
        syncEmpty,
        force,
      });

      if (resp && resp.found) {
        syncedTabs += 1;
        updatedFields += resp.updatedCount || 0;
        lastSyncTime = Date.now();
      }
    } catch (_) {
      // Tab might have been navigated away or closed
      avisTabs.delete(tabId);
    }
  }

  // If no registered tabs yet and user clicked Force Sync, scan all open tabs
  if (force && targetTabIds.length === 0) {
    try {
      const allTabs = await browser.tabs.query({});
      for (const tab of allTabs) {
        if (!tab.id || !tab.url || tab.url.startsWith('about:') || tab.url.startsWith('moz-extension:')) {
          continue;
        }
        try {
          const resp = await browser.tabs.sendMessage(tab.id, {
            type: 'AVIS_APPLY_FIELDS',
            payload: data,
            syncEmpty,
            force: true,
          });
          if (resp && resp.found) {
            avisTabs.set(tab.id, {
              title: tab.title || 'Historia Clínica AVIS',
              url: tab.url || '',
              lastSeen: Date.now(),
            });
            syncedTabs += 1;
            updatedFields += resp.updatedCount || 0;
            lastSyncTime = Date.now();
          }
        } catch (_) {}
      }
    } catch (_) {}
  }

  updateBadge();
  return { syncedTabs, updatedFields };
}

async function pollPortalMedico() {
  try {
    const resp = await fetch(BRIDGE_URL, { cache: 'no-store' });
    if (!resp.ok) throw new Error('HTTP ' + resp.status);
    const data = await resp.json();

    const wasDisconnected = !bridgeConnected;
    const prevActive = syncActiveFromPortal;
    bridgeConnected = true;

    // Only update syncActiveFromPortal from bridge if no web tab is actively driving it, or bridge is active
    if (Boolean(data.active) || portalWebTabs.size === 0) {
      syncActiveFromPortal = Boolean(data.active);
    }

    if (Boolean(data.active)) {
      lastData = data;
    }

    if (wasDisconnected || prevActive !== syncActiveFromPortal) {
      updateBadge();
    }
    if (wasDisconnected && lastAgenda && Array.isArray(lastAgenda.patients) && lastAgenda.patients.length > 0) {
      pushAgendaToPortal(lastAgenda);
    }

    if (autoSync && Boolean(data.active) && typeof data.seq === 'number' && data.seq > 0 && data.seq !== lastBroadcastSeq) {
      lastBroadcastSeq = data.seq;
      await pushToAvisTabs(data, false);
    }

    // Check for any remote AVIS actions queued from Portal Médico PC (Mis Pacientes)
    try {
      const cmdResp = await fetch(COMMAND_BRIDGE_URL, { cache: 'no-store' });
      if (cmdResp.ok) {
        const cmdData = await cmdResp.json();
        if (cmdData && Array.isArray(cmdData.commands) && cmdData.commands.length > 0) {
          for (const cmd of cmdData.commands) {
            await executeAvisCommand(cmd);
          }
        }
      }
    } catch (_) {}
  } catch (_) {
    if (bridgeConnected) {
      bridgeConnected = false;
      updateBadge();
    }
  }
}

setInterval(pollPortalMedico, POLL_INTERVAL_MS);
pollPortalMedico();

browser.tabs.onRemoved.addListener((tabId) => {
  let changed = false;
  if (avisTabs.delete(tabId)) changed = true;
  if (portalWebTabs.delete(tabId)) changed = true;
  avisAgendaTabs.delete(tabId);
  avisPortadaTabs.delete(tabId);
  if (changed) updateBadge();
});

browser.runtime.onMessage.addListener((msg, sender) => {
  if (!msg || !msg.type) return;

  if (msg.type === 'CYB_PARSE_PDF') {
    return parseCybPdfBytes(msg.bytes, msg.sourceUrl)
      .then((text) => ({ ok: true, text }))
      .catch((err) => ({ ok: false, error: err && err.message ? err.message : String(err) }));
  }

  if (msg.type === 'PORTAL_WEB_LAB_STATUS') {
    if (sender && sender.tab && sender.tab.id) {
      if (msg.active) {
        portalWebLabTabs.set(sender.tab.id, {
          active: true,
          source: msg.source || 'Portal Médico Web',
          updatedAt: Date.now(),
        });
      } else {
        portalWebLabTabs.delete(sender.tab.id);
      }
    }
    return Promise.resolve({ ok: true });
  }

  if (msg.type === 'CYB_CHECK_PORTAL_LAB') {
    return checkPortalLabActive();
  }

  if (msg.type === 'CYB_SEND_LAB_TO_PORTAL') {
    return sendLabToPortal({
      dateISO: String(msg.dateISO || ''),
      resultsText: String(msg.resultsText || ''),
    });
  }

  if (msg.type === 'PORTAL_WEB_READY') {
    const tabId = sender && sender.tab && sender.tab.id;
    if (tabId) {
      portalWebTabs.add(tabId);
      updateBadge();
      if (lastAgenda && Array.isArray(lastAgenda.patients) && lastAgenda.patients.length > 0) {
        browser.tabs.sendMessage(tabId, {
          type: 'PORTAL_WEB_AGENDA',
          payload: lastAgenda,
        }).catch(() => {});
      }
    }
    return Promise.resolve({ ok: true });
  }

  if (msg.type === 'PORTAL_WEB_GET_AGENDA') {
    return Promise.resolve({ ok: true, payload: lastAgenda });
  }

  if (msg.type === 'AVIS_PORTADA_READY') {
    const tabId = sender && sender.tab && sender.tab.id;
    const frameId = sender && typeof sender.frameId === 'number' ? sender.frameId : 0;
    if (tabId) avisPortadaTabs.set(tabId, frameId);
    return Promise.resolve({ ok: true });
  }

  if (msg.type === 'AVIS_AGENDA_UPDATE') {
    const tabId = sender && sender.tab && sender.tab.id;
    const frameId = sender && typeof sender.frameId === 'number' ? sender.frameId : 0;
    if (tabId) avisAgendaTabs.set(tabId, frameId);
    const p = msg.payload || {};
    if (Array.isArray(p.patients)) {
      lastAgenda = {
        patients: p.patients,
        agendaDate: p.agendaDate || '',
        updatedAt: p.updatedAt || Date.now(),
        pageUrl: p.pageUrl || '',
      };
      browser.storage.local.set({ lastAgenda }).catch(() => {});
      pushAgendaToPortal(lastAgenda);
    }
    return Promise.resolve({ ok: true });
  }

  if (msg.type === 'PORTAL_WEB_COMMAND') {
    return executeAvisCommand(msg.command || {});
  }

  if (msg.type === 'PORTAL_WEB_UPDATE') {
    const tabId = sender && sender.tab && sender.tab.id;
    if (tabId) portalWebTabs.add(tabId);
    const p = msg.payload || {};
    syncActiveFromPortal = Boolean(p.active);
    if (!syncActiveFromPortal) {
      updateBadge();
      return Promise.resolve({ ok: true });
    }
    webSeqCounter += 1;
    lastData = {
      active: true,
      anamnesis: String(p.anamnesis || ''),
      exploracion: String(p.exploracion || ''),
      actuacion: String(p.actuacion || ''),
      parametros: (p.parametros && typeof p.parametros === 'object') ? p.parametros : {},
      source: p.source || 'Portal Médico Web',
      updatedAt: Date.now(),
      seq: webSeqCounter,
    };
    updateBadge();
    if (autoSync || msg.force) {
      pushToAvisTabs(lastData, Boolean(msg.force));
    }
    return Promise.resolve({ ok: true });
  }

  if (msg.type === 'AVIS_FRAME_READY') {
    const tabId = sender && sender.tab && sender.tab.id;
    if (tabId) {
      avisTabs.set(tabId, {
        title: (sender.tab && sender.tab.title) || msg.title || 'Historia Clínica AVIS',
        url: (sender.tab && sender.tab.url) || '',
        lastSeen: Date.now(),
      });
      updateBadge();

      // Only push immediately if the doctor already clicked "INICIAR SINCRONIZACIÓN CON AVIS"
      if (autoSync && syncActiveFromPortal && isPortalConnected() && lastData && lastData.seq > 0) {
        const hasParams = lastData.parametros && Object.keys(lastData.parametros).length > 0;
        const hasAnyText = Boolean(lastData.anamnesis || lastData.exploracion || lastData.actuacion || hasParams);
        if (hasAnyText) {
          pushToAvisTabs(lastData, false);
        }
      }
    }
    return Promise.resolve({ ok: true });
  }

  if (msg.type === 'GET_STATUS') {
    let modeLabel = 'Abre Portal Médico';
    if (isPortalConnected()) {
      const origin = bridgeConnected && portalWebTabs.size > 0
        ? 'PC + Web'
        : bridgeConnected ? 'App PC' : 'Web';
      modeLabel = syncActiveFromPortal ? `Sincronizando (${origin})` : `Listo (${origin})`;
    }
    return Promise.resolve({
      autoSync,
      syncEmpty,
      syncActiveFromPortal,
      bridgeConnected: isPortalConnected(),
      connectionLabel: modeLabel,
      lastData,
      lastSyncTime,
      avisTabs: Array.from(avisTabs.entries()).map(([id, info]) => ({
        id,
        title: info.title,
        url: info.url,
      })),
    });
  }

  if (msg.type === 'SET_OPTIONS') {
    if (typeof msg.autoSync === 'boolean') autoSync = msg.autoSync;
    if (typeof msg.syncEmpty === 'boolean') syncEmpty = msg.syncEmpty;
    browser.storage.local.set({ autoSync, syncEmpty }).catch(() => {});
    updateBadge();
    if (autoSync && isPortalConnected() && lastData && lastData.seq > 0) {
      pushToAvisTabs(lastData, false);
    }
    return Promise.resolve({ ok: true, autoSync, syncEmpty });
  }

  if (msg.type === 'FORCE_SYNC') {
    const pulls = Array.from(portalWebTabs).map((tid) =>
      browser.tabs.sendMessage(tid, { type: 'PORTAL_WEB_PULL' }).catch(() => {})
    );
    return Promise.all(pulls)
      .then(() => pollPortalMedico())
      .then(() => pushToAvisTabs(lastData, true));
  }
});
