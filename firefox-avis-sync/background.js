// Persistent Background Script for Firefox (MV2)
// Runs continuously even when Firefox or the AVIS tab is minimized/in background.

const BRIDGE_URL = 'http://127.0.0.1:8765/api/avis-sync';
const AGENDA_BRIDGE_URL = 'http://127.0.0.1:8765/api/avis-agenda';
const COMMAND_BRIDGE_URL = 'http://127.0.0.1:8765/api/avis-command';
const POLL_INTERVAL_MS = 400;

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

async function executeAvisCommand(command) {
  if (!command || !command.action) return { executed: false };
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
        if (tab.id && tab.url && !tab.url.startsWith('about:') && !tab.url.startsWith('moz-extension:')) {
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
