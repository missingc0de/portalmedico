const bridgeStatusEl = document.getElementById('bridgeStatus');
const avisStatusEl = document.getElementById('avisStatus');
const patientBoxEl = document.getElementById('patientBox');
const chkAutoSync = document.getElementById('chkAutoSync');
const chkSyncEmpty = document.getElementById('chkSyncEmpty');
const cntAnamnesis = document.getElementById('cntAnamnesis');
const cntExploracion = document.getElementById('cntExploracion');
const cntActuacion = document.getElementById('cntActuacion');
const btnForceSync = document.getElementById('btnForceSync');
const feedbackEl = document.getElementById('feedback');

function setPill(el, ok, text) {
  el.className = 'pill ' + (ok ? 'ok' : 'warn');
  el.textContent = '';
  const dot = document.createElement('span');
  dot.className = 'dot';
  el.appendChild(dot);
  el.appendChild(document.createTextNode(text));
}

async function refreshStatus() {
  try {
    const st = await browser.runtime.sendMessage({ type: 'GET_STATUS' });
    if (!st) return;

    chkAutoSync.checked = Boolean(st.autoSync);
    chkSyncEmpty.checked = Boolean(st.syncEmpty);

    setPill(bridgeStatusEl, st.bridgeConnected, st.connectionLabel || (st.bridgeConnected ? 'Conectado' : 'Abre Portal Médico'));

    const tabs = st.avisTabs || [];
    if (tabs.length > 0) {
      setPill(avisStatusEl, true, `${tabs.length} ficha${tabs.length > 1 ? 's' : ''}`);
      patientBoxEl.style.display = 'block';
      patientBoxEl.textContent = tabs.map(t => t.title).join('\n');
    } else {
      setPill(avisStatusEl, false, 'Abre ficha AVIS');
      patientBoxEl.style.display = 'none';
    }

    const d = st.lastData || {};
    cntAnamnesis.textContent = `${(d.anamnesis || '').length} car.`;
    cntExploracion.textContent = `${(d.exploracion || '').length} car.`;
    cntActuacion.textContent = `${(d.actuacion || '').length} car.`;

    btnForceSync.disabled = !st.bridgeConnected;
  } catch (_) {}
}

chkAutoSync.addEventListener('change', () => {
  browser.runtime.sendMessage({
    type: 'SET_OPTIONS',
    autoSync: chkAutoSync.checked,
  }).then(refreshStatus);
});

chkSyncEmpty.addEventListener('change', () => {
  browser.runtime.sendMessage({
    type: 'SET_OPTIONS',
    syncEmpty: chkSyncEmpty.checked,
  }).then(refreshStatus);
});

btnForceSync.addEventListener('click', async () => {
  feedbackEl.textContent = 'Sincronizando...';
  try {
    const res = await browser.runtime.sendMessage({ type: 'FORCE_SYNC' });
    if (res && res.syncedTabs > 0) {
      feedbackEl.textContent = `Sincronizado en ${res.syncedTabs} pestaña(s) de AVIS.`;
    } else {
      feedbackEl.textContent = 'No se encontró una ficha AVIS abierta (MEAP activa).';
    }
    refreshStatus();
  } catch (e) {
    feedbackEl.textContent = 'Error al sincronizar.';
  }
});

refreshStatus();
setInterval(refreshStatus, 1000);
