// Content Script for CYB Servicios Médicos (https://portal.cybserviciosmedicos.cl/*)
// Automates convenio login (csanjuan) and direct patient exam search by RUT (format: 12345678-9).

(function () {
  if (window.__PORTAL_MEDICO_CYB_LOADED__) return;
  window.__PORTAL_MEDICO_CYB_LOADED__ = true;

  const CYB_USER = 'csanjuan';
  const CYB_PASS = 'csanjuan';

  function formatRutCyb(raw) {
    const clean = String(raw || '').replace(/[^0-9kK]/g, '').toUpperCase();
    if (clean.length < 2) return clean;
    return clean.slice(0, -1) + '-' + clean.slice(-1);
  }

  function setInputVal(el, val) {
    if (!el) return;
    el.focus();
    el.value = val;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function runLoginIfPresent() {
    const userInput = document.getElementById('TextBoxUsuario');
    const passInput = document.getElementById('TextBoxClave');
    const submitBtn = document.getElementById('ButtonEnviar');
    if (!userInput || !passInput || !submitBtn) return false;

    setInputVal(userInput, CYB_USER);
    setInputVal(passInput, CYB_PASS);
    setTimeout(() => {
      submitBtn.click();
    }, 120);
    return true;
  }

  function runRutSearchIfPresent(rawRut) {
    const rutInput = document.getElementById('TextBoxRut');
    const searchBtn = document.getElementById('ImageButtonRut') || document.getElementById('ButtonBuscar');
    if (!rutInput || !searchBtn) return false;

    const formatted = formatRutCyb(rawRut);
    if (!formatted) return false;

    setInputVal(rutInput, formatted);
    setTimeout(() => {
      searchBtn.click();
    }, 150);
    return true;
  }

  async function processPendingSearch() {
    try {
      const res = await browser.storage.local.get('cybPendingSearch');
      const pending = res && res.cybPendingSearch;
      if (!pending || !pending.rut || !pending.expiresAt || Date.now() > pending.expiresAt) {
        return;
      }

      // Case 1: On Login page -> log in first (keep cybPendingSearch for the post-login redirect!)
      if (document.getElementById('TextBoxUsuario') && document.getElementById('TextBoxClave')) {
        // Guard against infinite login retry if credentials error appears
        const errLabel = document.getElementById('Label_MensajeClave');
        if (errLabel && errLabel.textContent && errLabel.textContent.trim().length > 0) {
          await browser.storage.local.remove('cybPendingSearch');
          return;
        }
        runLoginIfPresent();
        return;
      }

      // Case 2: On Exam List page -> clear pending FIRST (so postback reload won't loop), then search RUT!
      if (document.getElementById('TextBoxRut')) {
        const targetRut = pending.rut;
        await browser.storage.local.remove('cybPendingSearch');
        runRutSearchIfPresent(targetRut);
      }
    } catch (_) {}
  }

  // --- PDF Visor Reporte: botón flotante "Transcribir Exámenes" + panel copiable ---
  function resolveCybPdfUrl() {
    const iframe = document.getElementById('myPDF') || document.querySelector('iframe[src*=".pdf" i], embed[src*=".pdf" i]');
    if (iframe) {
      const src = iframe.getAttribute('src') || iframe.src;
      if (src) {
        try {
          return new URL(src, window.location.href).href;
        } catch (_) {
          return src;
        }
      }
    }
    try {
      const params = new URLSearchParams(window.location.search);
      const rep = params.get('Reporte');
      if (rep) {
        return new URL('ColaImpresion/' + rep.replace(/^\/+/, ''), window.location.origin + '/').href;
      }
    } catch (_) {}
    return '';
  }

  function extractDateAndResultsForPortal(fullText) {
    const rawLines = String(fullText || '').replace(/\r\n/g, '\n').split('\n');
    let dateISO = '';
    const bodyLines = [];
    for (let i = 0; i < rawLines.length; i++) {
      const line = rawLines[i].trim();
      if (i === 0 && /^ÚLTIMO\s+LABORATORIO/i.test(line)) {
        const m = line.match(/(\d{2})\/(\d{2})\/(\d{4})/);
        if (m) {
          dateISO = m[3] + '-' + m[2] + '-' + m[1];
        }
        continue;
      }
      bodyLines.push(rawLines[i]);
    }
    return {
      dateISO,
      resultsText: bodyLines.join('\n').trim(),
    };
  }

  function showTranscriptionModal(initialText) {
    const existing = document.getElementById('pm-cyb-transcribe-modal');
    if (existing) {
      if (existing.__pmCleanup) existing.__pmCleanup();
      existing.remove();
    }

    const overlay = document.createElement('div');
    overlay.id = 'pm-cyb-transcribe-modal';
    overlay.style.cssText = 'position:fixed;top:62px;right:18px;width:400px;max-width:calc(100vw - 32px);background:#ffffff;border:2px solid #0284c7;border-radius:12px;box-shadow:0 16px 40px rgba(15,23,42,0.32);z-index:2147483647;font-family:Verdana,Arial,sans-serif;overflow:hidden;display:flex;flex-direction:column;';

    const header = document.createElement('div');
    header.style.cssText = 'background:linear-gradient(90deg,#0284c7,#0369a1);color:#fff;padding:9px 12px;display:flex;align-items:center;justify-content:space-between;gap:8px;';

    const title = document.createElement('span');
    title.textContent = 'Transcripción de Exámenes CYB';
    title.style.cssText = 'font-size:12px;font-weight:bold;letter-spacing:0.2px;';
    header.appendChild(title);

    let statusPollId = null;
    const cleanupAndRemove = () => {
      if (statusPollId) clearInterval(statusPollId);
      overlay.remove();
    };
    overlay.__pmCleanup = () => {
      if (statusPollId) clearInterval(statusPollId);
    };

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = '×';
    closeBtn.title = 'Cerrar';
    closeBtn.style.cssText = 'background:rgba(255,255,255,0.2);color:#fff;border:none;border-radius:6px;width:24px;height:24px;font-size:16px;font-weight:bold;cursor:pointer;line-height:1;';
    closeBtn.addEventListener('click', cleanupAndRemove);
    header.appendChild(closeBtn);
    overlay.appendChild(header);

    const body = document.createElement('div');
    body.style.cssText = 'padding:10px 12px;display:flex;flex-direction:column;gap:8px;background:#f8fafc;';

    const textarea = document.createElement('textarea');
    textarea.value = initialText;
    textarea.rows = 16;
    textarea.style.cssText = 'width:100%;box-sizing:border-box;padding:8px 10px;font-family:Consolas,"Courier New",monospace;font-size:11.5px;line-height:1.45;color:#0f172a;background:#ffffff;border:1px solid #cbd5e1;border-radius:8px;resize:vertical;outline:none;';
    body.appendChild(textarea);

    const actions = document.createElement('div');
    actions.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;';

    const hint = document.createElement('span');
    hint.textContent = '(*) fuera de rango';
    hint.style.cssText = 'font-size:10px;color:#64748b;';
    actions.appendChild(hint);

    const rightBtns = document.createElement('div');
    rightBtns.style.cssText = 'display:flex;align-items:center;gap:6px;';

    // Botón "Copiar a PORTAL MÉDICO" a la izquierda de "Copiar texto"
    const portalBtn = document.createElement('button');
    portalBtn.type = 'button';
    portalBtn.textContent = 'Copiar a PORTAL MÉDICO';
    portalBtn.disabled = true;

    function updatePortalBtnState(isActive, sourceName) {
      portalBtn.disabled = !isActive;
      if (isActive) {
        portalBtn.style.cssText = 'padding:6px 11px;background:#059669;color:#ffffff;border:none;border-radius:8px;font-size:11px;font-weight:bold;cursor:pointer;box-shadow:0 2px 6px rgba(5,150,105,0.3);';
        portalBtn.title = 'Copiar fecha y resultados al campo Laboratorio de la ficha activa' + (sourceName ? ' (' + sourceName + ')' : '');
      } else {
        portalBtn.style.cssText = 'padding:6px 11px;background:#cbd5e1;color:#64748b;border:none;border-radius:8px;font-size:11px;font-weight:bold;cursor:not-allowed;opacity:0.8;';
        portalBtn.title = 'Bloqueado: abre una ficha clínica con campo Laboratorio en Portal Médico';
      }
    }
    updatePortalBtnState(false, '');

    const refreshPortalStatus = () => {
      browser.runtime.sendMessage({ type: 'CYB_CHECK_PORTAL_LAB' }).then((st) => {
        updatePortalBtnState(Boolean(st && st.active), st && st.source ? st.source : '');
      }).catch(() => {
        updatePortalBtnState(false, '');
      });
    };
    refreshPortalStatus();
    statusPollId = setInterval(refreshPortalStatus, 2000);

    portalBtn.addEventListener('click', async () => {
      if (portalBtn.disabled) return;
      const { dateISO, resultsText } = extractDateAndResultsForPortal(textarea.value);
      const prevTxt = portalBtn.textContent;
      portalBtn.textContent = 'Enviando...';
      try {
        const res = await browser.runtime.sendMessage({
          type: 'CYB_SEND_LAB_TO_PORTAL',
          dateISO,
          resultsText,
        });
        if (res && res.ok) {
          portalBtn.textContent = '¡Enviado!';
          portalBtn.style.background = '#047857';
          setTimeout(() => {
            portalBtn.textContent = prevTxt;
            refreshPortalStatus();
          }, 1800);
        } else {
          portalBtn.textContent = 'Sin ficha activa';
          setTimeout(() => {
            portalBtn.textContent = prevTxt;
            refreshPortalStatus();
          }, 1800);
        }
      } catch (_) {
        portalBtn.textContent = prevTxt;
        refreshPortalStatus();
      }
    });
    rightBtns.appendChild(portalBtn);

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.textContent = 'Copiar texto';
    copyBtn.style.cssText = 'padding:6px 12px;background:#0284c7;color:#ffffff;border:none;border-radius:8px;font-size:11px;font-weight:bold;cursor:pointer;box-shadow:0 2px 6px rgba(2,132,199,0.3);';
    copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(textarea.value);
      } catch (_) {
        textarea.select();
        document.execCommand('copy');
      }
      const prevTxt = copyBtn.textContent;
      copyBtn.textContent = '¡Copiado!';
      copyBtn.style.background = '#059669';
      setTimeout(() => {
        copyBtn.textContent = prevTxt;
        copyBtn.style.background = '#0284c7';
      }, 1800);
    });
    rightBtns.appendChild(copyBtn);

    actions.appendChild(rightBtns);
    body.appendChild(actions);
    overlay.appendChild(body);
    document.body.appendChild(overlay);
    textarea.focus();
  }

  function injectPdfTranscribeButton() {
    const isVisor =
      window.location.pathname.toLowerCase().includes('startlabvisorreporte') ||
      Boolean(document.getElementById('myPDF'));
    if (!isVisor) return;
    if (document.getElementById('pm-cyb-transcribe-btn')) return;

    const btn = document.createElement('button');
    btn.id = 'pm-cyb-transcribe-btn';
    btn.type = 'button';
    btn.textContent = 'Transcribir Exámenes';
    btn.title = 'Transcribir los resultados de este PDF a texto copiable (Portal Médico)';
    btn.style.cssText = 'position:fixed;top:14px;right:18px;z-index:2147483647;padding:8px 14px;background:linear-gradient(135deg,#0284c7,#0369a1);color:#ffffff;border:1px solid rgba(255,255,255,0.35);border-radius:10px;font-family:Verdana,Arial,sans-serif;font-size:12px;font-weight:bold;cursor:pointer;box-shadow:0 4px 14px rgba(2,132,199,0.4);transition:transform 0.12s ease;';

    btn.addEventListener('mouseenter', () => { btn.style.transform = 'scale(1.03)'; });
    btn.addEventListener('mouseleave', () => { btn.style.transform = 'scale(1)'; });

    btn.addEventListener('click', async () => {
      const pdfUrl = resolveCybPdfUrl();
      if (!pdfUrl) {
        showTranscriptionModal('No se encontró el archivo PDF incrustado en esta página.');
        return;
      }
      const origLabel = btn.textContent;
      btn.disabled = true;
      btn.textContent = 'Transcribiendo...';
      try {
        const resp = await fetch(pdfUrl, { credentials: 'include' });
        if (!resp.ok) throw new Error('HTTP ' + resp.status);
        const buf = await resp.arrayBuffer();
        const bytes = Array.from(new Uint8Array(buf));
        const parsed = await browser.runtime.sendMessage({
          type: 'CYB_PARSE_PDF',
          bytes,
          sourceUrl: window.location.href,
        });
        if (!parsed || !parsed.ok) {
          throw new Error((parsed && parsed.error) || 'No se pudo procesar el PDF.');
        }
        showTranscriptionModal(parsed.text);
      } catch (err) {
        showTranscriptionModal('Error al transcribir el PDF:\n' + (err && err.message ? err.message : String(err)));
      } finally {
        btn.disabled = false;
        btn.textContent = origLabel;
      }
    });

    document.body.appendChild(btn);
  }

  // Run automatically on page load
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      void processPendingSearch();
      injectPdfTranscribeButton();
    });
  } else {
    void processPendingSearch();
    injectPdfTranscribeButton();
  }

  // Also handle instant commands when CYB tab is already open
  browser.runtime.onMessage.addListener((msg) => {
    if (!msg) return;
    if (msg.type === 'CYB_SEARCH_RUT' && msg.rut) {
      if (document.getElementById('TextBoxRut')) {
        browser.storage.local.remove('cybPendingSearch').catch(() => {});
        const ok = runRutSearchIfPresent(msg.rut);
        return Promise.resolve({ executed: ok });
      }
      if (document.getElementById('TextBoxUsuario')) {
        const ok = runLoginIfPresent();
        return Promise.resolve({ executed: ok });
      }
    }
  });
})();
