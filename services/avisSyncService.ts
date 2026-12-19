// Real-time AVIS Sync Bridge (Portal Médico -> Local HTTP Bridge -> Firefox Extension)
// Automatically detects the active clinical record's Anamnesis, Exploración, and Actuación
// summary textareas across all fichas and streams changes to http://127.0.0.1:8765/api/avis-sync.

export interface AvisSyncPayload {
  anamnesis: string;
  exploracion: string;
  actuacion: string;
  source: string;
}

const ENDPOINTS = [
  'http://127.0.0.1:8765/api/avis-sync',
  '/api/avis-sync',
];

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

  // 1. Direct ID lookup (used by some fichas)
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

  // 2. Universal label-based lookup for the right-hand summary panel across all 30+ fichas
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

    // Look for the paired textarea inside the label's container (1 or 2 levels up)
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

    // Prefer summary textareas (outside <form> or styled with font-mono)
    const isSummaryStyle = candidate.className.includes('font-mono') || !candidate.closest('form');
    if (!result[key] || isSummaryStyle) {
      result[key] = candidate;
    }
  }

  return result;
}

async function postAvisSync(payload: AvisSyncPayload): Promise<void> {
  const body = JSON.stringify(payload);
  for (const url of ENDPOINTS) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
      });
      if (res.ok) return;
    } catch {
      // Try fallback endpoint
    }
  }
}

export function startAvisSyncObserver(getSourceName?: () => string): () => void {
  let lastSerialized = '';
  let debounceTimer: number | null = null;
  let stopped = false;

  const checkAndSync = () => {
    if (stopped) return;
    const { anamnesis, exploracion, actuacion } = findSummaryTextareas();

    // Only sync when a clinical ficha with at least one summary textarea is currently open
    if (!anamnesis && !exploracion && !actuacion) return;

    const payload: AvisSyncPayload = {
      anamnesis: anamnesis?.value ?? '',
      exploracion: exploracion?.value ?? '',
      actuacion: actuacion?.value ?? '',
      source: getSourceName ? getSourceName() : document.title || 'Portal Médico',
    };

    const serialized = `${payload.anamnesis}\u0000${payload.exploracion}\u0000${payload.actuacion}`;
    if (serialized === lastSerialized) return;
    lastSerialized = serialized;

    if (debounceTimer !== null) {
      window.clearTimeout(debounceTimer);
    }
    debounceTimer = window.setTimeout(() => {
      if (!stopped) {
        void postAvisSync(payload);
      }
    }, 180);
  };

  // Poll lightly so React-driven programmatic updates to summary textareas are caught immediately
  const intervalId = window.setInterval(checkAndSync, 350);

  // Also react immediately to direct typing in the summary textareas
  const handleInput = () => checkAndSync();
  document.addEventListener('input', handleInput, true);

  return () => {
    stopped = true;
    window.clearInterval(intervalId);
    document.removeEventListener('input', handleInput, true);
    if (debounceTimer !== null) {
      window.clearTimeout(debounceTimer);
    }
  };
}
