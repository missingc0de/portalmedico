import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Search,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import { View, User } from '../types';
import { PatientRecord } from '../services/patientStore';
import { requestAutoStartAvisSync } from '../services/avisSyncService';
import { setSharedGeneratorPatient } from '../services/sharedGeneratorPatient';

export const PatientAvatarIcon: React.FC<{ className?: string }> = ({ className = 'w-7 h-7' }) => (
  <div className={`relative inline-flex items-center justify-center shrink-0 ${className}`}>
    <div className="w-full h-full rounded-full bg-slate-100 border border-slate-300 flex items-center justify-center text-slate-500 overflow-hidden shadow-2xs">
      <svg className="w-4 h-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
        <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
      </svg>
    </div>
    <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-[#38bdf8] text-white font-bold text-[8px] rounded-full flex items-center justify-center border border-white font-sans leading-none shadow-2xs">
      i
    </span>
  </div>
);

export interface AvisAgendaPatient {
  rowIndex: number;
  nhc: string;
  nsolic: string;
  rut?: string;
  kaiser: string;
  kaiserTitle?: string;
  hora: string;
  estadoCodigo: string;
  estadoLabel: string;
  fichaAbierta: boolean;
  hasLlamar?: boolean;
  llamadasConteo?: number;
  tipoCita?: string;
  paciente: string;
  prestacion: string;
  prevision: string;
  llegada: string;
  espera: string;
  entrada: string;
  salida: string;
  atencion: string;
  atencionTitle?: string;
  nota: string;
}

interface AvisAgendaPayload {
  patients: AvisAgendaPatient[];
  agendaDate?: string;
  updatedAt: number;
  pageUrl?: string;
}

interface MisPacientesProps {
  onSelectMenuItem: (view: View, patientData?: PatientRecord) => void;
  loggedInUser: User;
}

type AvisEstadoFilter = 'T' | 'CI' | 'ES' | 'CP' | 'EC' | 'VI' | 'PR' | 'NP' | 'NA';

const AGENDA_CACHE_KEY = 'portalmedico_avis_agenda_cache';
const AGENDA_BRIDGE_URL = 'http://127.0.0.1:8765/api/avis-agenda';
const COMMAND_BRIDGE_URL = 'http://127.0.0.1:8765/api/avis-command';

function normalizeText(text: string): string {
  return (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function formatTimeAvis(t: string): string {
  if (!t) return '';
  return t.trim();
}

// --- Iconos fieles a AVIS 5 ---
const AvisCheckIcon: React.FC<{ enabled: boolean }> = ({ enabled }) => (
  <svg viewBox="0 0 24 24" className="w-[18px] h-[18px] inline-block" aria-hidden="true">
    <circle
      cx="12"
      cy="12"
      r="10"
      fill={enabled ? '#65a30d' : '#cbd5e1'}
      stroke={enabled ? '#4d7c0f' : '#94a3b8'}
      strokeWidth="1.5"
    />
    <path
      d="M7.5 12.2l3 3 6-6.2"
      fill="none"
      stroke="#ffffff"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const AvisKaiserBadge: React.FC<{ kaiser: string; title?: string }> = ({ kaiser, title }) => {
  const k = (kaiser || '').toUpperCase();
  if (!k) return null;
  const palette: Record<string, { bg: string; border: string; text: string }> = {
    G3: { bg: '#dc2626', border: '#991b1b', text: '#ffffff' },
    G2: { bg: '#f59e0b', border: '#b45309', text: '#ffffff' },
    G1: { bg: '#0284c7', border: '#075985', text: '#ffffff' },
    G0: { bg: '#16a34a', border: '#166534', text: '#ffffff' },
  };
  const style = palette[k] || { bg: '#64748b', border: '#475569', text: '#ffffff' };
  return (
    <span
      title={title || `Clasificación ${k}`}
      style={{
        backgroundColor: style.bg,
        borderColor: style.border,
        color: style.text,
      }}
      className="inline-flex items-center justify-center w-[22px] h-[18px] rounded-[3px] border text-[10px] font-bold leading-none select-none cursor-help shadow-2xs"
    >
      {k}
    </span>
  );
};

const AvisEstadoDot: React.FC<{ codigo: string; label: string }> = ({ codigo, label }) => {
  const c = (codigo || '').toUpperCase();
  const colorMap: Record<string, string> = {
    CI: '#22c55e', // verde - Citado
    ES: '#eab308', // amarillo - En espera
    CP: '#06b6d4', // cian - En pausa
    EC: '#f97316', // naranjo - En consulta
    VI: '#2563eb', // azul - Visitado
    PR: '#9333ea', // morado - Preparado
    NP: '#9ca3af', // gris - No se presenta
    NA: '#ef4444', // rojo - No atendido
  };
  const bg = colorMap[c] || '#94a3b8';
  return (
    <span
      title={label || c || 'Estado'}
      style={{ backgroundColor: bg }}
      className="inline-block w-[12px] h-[12px] rounded-full border border-black/25 shadow-inner align-middle"
    />
  );
};

const AvisAdminConsultIcon: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-[17px] h-[17px] inline-block" aria-hidden="true">
    <rect x="3" y="2" width="14" height="19" rx="2" fill="#e0f2fe" stroke="#0284c7" strokeWidth="1.6" />
    <line x1="6.5" y1="7" x2="13.5" y2="7" stroke="#0369a1" strokeWidth="1.5" strokeLinecap="round" />
    <line x1="6.5" y1="10.5" x2="13.5" y2="10.5" stroke="#0369a1" strokeWidth="1.5" strokeLinecap="round" />
    <line x1="6.5" y1="14" x2="11" y2="14" stroke="#0369a1" strokeWidth="1.5" strokeLinecap="round" />
    <circle cx="17" cy="17" r="4" fill="#ffffff" stroke="#0284c7" strokeWidth="1.6" />
    <line x1="19.8" y1="19.8" x2="22" y2="22" stroke="#0284c7" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

const AvisPendientesIcon: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-[17px] h-[17px] inline-block" aria-hidden="true">
    <rect x="4" y="3" width="16" height="18" rx="2" fill="#fef3c7" stroke="#d97706" strokeWidth="1.6" />
    <path d="M9 3h6v3H9z" fill="#f59e0b" stroke="#b45309" strokeWidth="1.2" />
    <circle cx="8" cy="10.5" r="1.1" fill="#b45309" />
    <line x1="11" y1="10.5" x2="16.5" y2="10.5" stroke="#b45309" strokeWidth="1.5" strokeLinecap="round" />
    <circle cx="8" cy="15" r="1.1" fill="#b45309" />
    <line x1="11" y1="15" x2="16.5" y2="15" stroke="#b45309" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

const AvisMaletinIcon: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-[17px] h-[17px] inline-block" aria-hidden="true">
    <path d="M9 6V4.5A1.5 1.5 0 0110.5 3h3A1.5 1.5 0 0115 4.5V6" fill="none" stroke="#475569" strokeWidth="1.7" />
    <rect x="3" y="6.5" width="18" height="13.5" rx="2" fill="#cbd5e1" stroke="#475569" strokeWidth="1.6" />
    <line x1="12" y1="10" x2="12" y2="16.5" stroke="#dc2626" strokeWidth="2.2" strokeLinecap="round" />
    <line x1="8.8" y1="13.25" x2="15.2" y2="13.25" stroke="#dc2626" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
);

interface MappedPortalFicha {
  view: View;
  label: string;
  storageKey: string;
  isEcicepMultiTab?: boolean;
}

function mapPrestacionToPortalFicha(prestacion: string): MappedPortalFicha | null {
  const p = normalizeText(prestacion).replace(/\s+/g, ' ').trim();

  // Consultas que NO abren ficha en Portal Médico (solo su ventana en AVIS)
  if (
    p.includes('morbilidad') ||
    p.includes('descompensado') ||
    /\bcfa\b/.test(p)
  ) {
    return null;
  }

  // PASMI
  if (p.includes('pasmi')) {
    return { view: 'fichaConsultaPasmi', label: 'Consulta PASMI', storageKey: 'local_FichaConsultaPasmi' };
  }

  // ECICEP
  if (p.includes('ecicep')) {
    if (p.includes('preingreso') || p.includes('pre-ingreso') || p.includes('pre ingreso')) {
      return { view: 'fichaPreingresoEcicep', label: 'Preingreso ECICEP', storageKey: 'local_FichaPreingresoEcicep' };
    }
    if (p.includes('seguimiento')) {
      return { view: 'fichaSeguimientoEcicep', label: 'Seguimiento ECICEP', storageKey: 'local_FichaSeguimientoEcicep' };
    }
    if (p.includes('ingreso') || /\bing\.?\b/.test(p)) {
      return { view: 'fichaIngresoEcicep', label: 'Ingreso ECICEP', storageKey: 'local_FichaIngresoEcicep', isEcicepMultiTab: true };
    }
    return { view: 'fichaControlEcicepNuevo', label: 'Control ECICEP', storageKey: 'local_FichaControlEcicepNuevo', isEcicepMultiTab: true };
  }

  // Sala IRA / ERA
  if (p.includes('sala ira') || /\bira\b/.test(p)) {
    return { view: 'fichaControlSalaIra', label: 'Control Sala IRA', storageKey: 'local_FichaControlSalaIra' };
  }
  if (p.includes('sala era') || /\bera\b/.test(p) || p.includes('epoc') || p.includes('asma')) {
    return { view: 'fichaControlSalaEra', label: 'Control Sala ERA', storageKey: 'local_FichaControlSalaEra' };
  }

  // Visita domiciliaria
  if (p.includes('visita domiciliaria') || p.includes('domiciliaria') || /\bvdi\b/.test(p)) {
    return { view: 'fichaVisitaDomiciliaria', label: 'Visita Domiciliaria', storageKey: 'local_FichaVisitaDomiciliaria' };
  }

  // PADDS / Dependencia severa
  if (p.includes('padds') || p.includes('dependencia severa')) {
    if (p.includes('ingreso')) {
      return { view: 'fichaIngresoPadds', label: 'Ingreso PADDS', storageKey: 'local_FichaIngresoPadds' };
    }
    return { view: 'fichaControlPadds', label: 'Control PADDS', storageKey: 'local_FichaControlPadds' };
  }

  // Consultoría
  if (p.includes('consultoria')) {
    return { view: 'fichaConsultoria', label: 'Ficha de Consultoría', storageKey: 'local_FichaConsultoria' };
  }

  // Demencia
  if (p.includes('demencia')) {
    if (p.includes('ingreso')) {
      return { view: 'ingresoDemencias', label: 'Ingreso Demencias', storageKey: 'local_FichaDemencia' };
    }
    return { view: 'fichaControlDemencias', label: 'Control Demencias', storageKey: 'local_FichaControlDemencias' };
  }

  // Salud Mental
  if (p.includes('salud mental') || /\bsm\b/.test(p) || p.includes('psicolog') || p.includes('psiquiat')) {
    if (p.includes('ingreso')) {
      return { view: 'fichaIngresoSm', label: 'Ingreso Salud Mental', storageKey: 'local_FichaIngresoSm_v2' };
    }
    return { view: 'fichaControlSm', label: 'Control Salud Mental', storageKey: 'local_FichaControlSm_v2' };
  }

  // Control Niño Sano
  if (p.includes('nino sano') || p.includes('control sano') || p.includes('control de salud infantil') || p.includes('control infantil')) {
    if (p.includes('recien nacido') || /\brn\b/.test(p)) {
      return { view: 'fichaControlNinoSanoRN', label: 'Control Niño Sano RN', storageKey: 'local_fichaControlNinoSanoRN' };
    }
    if (p.includes('1 mes') || p.includes('primer mes') || p.includes('1er mes')) {
      return { view: 'fichaControlNinoSano1Mes', label: 'Control Niño Sano 1° Mes', storageKey: 'local_FichaControlNinoSano1Mes' };
    }
    if (p.includes('2 mes')) {
      return { view: 'fichaControlNinoSano2Meses', label: 'Control Niño Sano 2 Meses', storageKey: 'local_fichaControlNinoSano2Meses' };
    }
    if (p.includes('3 mes')) {
      return { view: 'fichaControlNinoSano3Mes', label: 'Control Niño Sano 3 Meses', storageKey: 'local_FichaControlNinoSano3Mes' };
    }
    if (p.includes('4 mes')) {
      return { view: 'fichaControlNinoSano4Meses', label: 'Control Niño Sano 4 Meses', storageKey: 'local_fichaControlNinoSano4Meses' };
    }
    if (p.includes('6 mes')) {
      return { view: 'fichaControlNinoSano6Meses', label: 'Control Niño Sano 6 Meses', storageKey: 'local_fichaControlNinoSano6Meses' };
    }
    if (p.includes('8 mes')) {
      return { view: 'fichaControlNinoSano8Meses', label: 'Control Niño Sano 8 Meses', storageKey: 'local_fichaControlNinoSano8Meses' };
    }
    if (p.includes('12 mes') || p.includes('1 ano')) {
      return { view: 'fichaControlNinoSano12Meses', label: 'Control Niño Sano 12 Meses', storageKey: 'local_fichaControlNinoSano12Meses' };
    }
    if (p.includes('18 mes')) {
      return { view: 'fichaControlNinoSano18Meses', label: 'Control Niño Sano 18 Meses', storageKey: 'local_fichaControlNinoSano18Meses' };
    }
    if (p.includes('2 ano')) {
      return { view: 'fichaControlNinoSano2Anos', label: 'Control Niño Sano 2 Años', storageKey: 'local_fichaControlNinoSano2Anos' };
    }
    if (p.includes('3 ano')) {
      return { view: 'fichaControlNinoSano3Anos', label: 'Control Niño Sano 3 Años', storageKey: 'local_fichaControlNinoSano3Anos' };
    }
    if (p.includes('4 ano')) {
      return { view: 'fichaControlNinoSano4Anos', label: 'Control Niño Sano 4 Años', storageKey: 'local_fichaControlNinoSano4Anos' };
    }
    if (p.includes('5 ano')) {
      return { view: 'fichaControlNinoSano5Anos', label: 'Control Niño Sano 5 Años', storageKey: 'local_fichaControlNinoSano5Anos' };
    }
    if (p.includes('6 ano')) {
      return { view: 'fichaControlNinoSano6Anos', label: 'Control Niño Sano 6 Años', storageKey: 'local_FichaControlNinoSano6Anos_v6' };
    }
    if (p.includes('7 ano')) {
      return { view: 'fichaControlNinoSano7Anos', label: 'Control Niño Sano 7 Años', storageKey: 'local_fichaControlNinoSano7Anos' };
    }
    if (p.includes('8 ano')) {
      return { view: 'fichaControlNinoSano8Anos', label: 'Control Niño Sano 8 Años', storageKey: 'local_fichaControlNinoSano8Anos' };
    }
    if (p.includes('9 ano')) {
      return { view: 'fichaControlNinoSano9Anos', label: 'Control Niño Sano 9 Años', storageKey: 'local_fichaControlNinoSano9Anos' };
    }
    return { view: 'fichaControlNinoSano', label: 'Control Niño Sano', storageKey: 'local_FichaControlNinoSano' };
  }

  // Crónicos / PSCV / Especiales
  if (p.includes('empam') || p.includes('adulto mayor')) {
    return { view: 'fichaControlAdultoMayor', label: 'Control Adulto Mayor', storageKey: 'local_FichaControlAdultoMayor' };
  }
  if (p.includes('hipotiroid')) {
    return { view: 'fichaControlHipotiroidismo', label: 'Control Hipotiroidismo', storageKey: 'local_FichaControlHipotiroidismo' };
  }
  if (p.includes('artrosis')) {
    return { view: 'fichaControlArtrosis', label: 'Control Artrosis', storageKey: 'local_FichaControlArtrosis' };
  }
  if (p.includes('epilepsia')) {
    return { view: 'fichaControlEpilepsia', label: 'Control Epilepsia', storageKey: 'local_FichaControlEpilepsia' };
  }
  if (p.includes('fondo de ojo')) {
    return { view: 'fichaFondoOjo', label: 'Fondo de Ojo', storageKey: 'local_FichaFondoOjo' };
  }
  if (p.includes('grupal') && p.includes('diabet')) {
    return { view: 'fichaGrupalDiabetes', label: 'Grupal Diabetes', storageKey: 'local_FichaGrupalDiabetes' };
  }
  if (p.includes('pscv') || p.includes('cardiovascular') || p.includes('cronico') || /\bhta\b/.test(p) || p.includes('diabet')) {
    return { view: 'fichaControlPscv', label: 'Control Crónico / PSCV', storageKey: 'local_FichaControlPscv' };
  }

  // Sin ficha específica en Portal Médico (solo abre la ventana en AVIS)
  return null;
}

function clearPortalFichaDraft(mapped: MappedPortalFicha): void {
  try {
    if (mapped.isEcicepMultiTab) {
      const metaKey = `${mapped.storageKey}_tabs_meta_v1`;
      const raw = window.localStorage.getItem(metaKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        const activeId = parsed?.activeTabId || '1';
        const activeKey = activeId === '1' ? mapped.storageKey : `${mapped.storageKey}_tab_${activeId}`;
        window.localStorage.removeItem(activeKey);
        return;
      }
    }
    window.localStorage.removeItem(mapped.storageKey);
  } catch {
    // ignore storage errors
  }
}

const MisPacientes: React.FC<MisPacientesProps> = ({ onSelectMenuItem }) => {
  const [patients, setPatients] = useState<AvisAgendaPatient[]>(() => {
    try {
      const raw = localStorage.getItem(AGENDA_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AvisAgendaPayload;
        if (Array.isArray(parsed.patients)) return parsed.patients;
      }
    } catch {}
    return [];
  });
  const [agendaDate, setAgendaDate] = useState<string>(() => {
    try {
      const raw = localStorage.getItem(AGENDA_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AvisAgendaPayload;
        if (parsed.agendaDate) return parsed.agendaDate;
      }
    } catch {}
    return '';
  });
  const [updatedAt, setUpdatedAt] = useState<number>(() => {
    try {
      const raw = localStorage.getItem(AGENDA_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AvisAgendaPayload;
        if (typeof parsed.updatedAt === 'number') return parsed.updatedAt;
      }
    } catch {}
    return 0;
  });
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [estadoFilter, setEstadoFilter] = useState<AvisEstadoFilter>('T');
  const [actionToast, setActionToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setActionToast(msg);
    setTimeout(() => setActionToast(null), 2600);
  }, []);

  const applyAgendaPayload = useCallback((payload: AvisAgendaPayload | null | undefined) => {
    if (!payload || !Array.isArray(payload.patients)) return;
    if (payload.patients.length === 0 && !payload.updatedAt) return;
    setPatients(payload.patients);
    if (payload.agendaDate !== undefined) setAgendaDate(payload.agendaDate);
    setUpdatedAt(payload.updatedAt || Date.now());
    try {
      localStorage.setItem(
        AGENDA_CACHE_KEY,
        JSON.stringify({
          patients: payload.patients,
          agendaDate: payload.agendaDate || '',
          updatedAt: payload.updatedAt || Date.now(),
          pageUrl: payload.pageUrl || '',
        })
      );
    } catch {}
  }, []);

  const sendAvisCommand = useCallback(
    async (action: string, params: Record<string, any> = {}, toastMsg?: string) => {
      if (toastMsg) showToast(toastMsg);

      try {
        window.dispatchEvent(
          new CustomEvent('portalmedico-avis-command', {
            detail: { action, params },
          })
        );
      } catch {}

      try {
        await fetch(COMMAND_BRIDGE_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action, params }),
        });
      } catch {}
    },
    [showToast]
  );

  const fetchFromBridge = useCallback(
    async (showSpinner = false) => {
      if (showSpinner) setIsRefreshing(true);
      try {
        window.dispatchEvent(new CustomEvent('portalmedico-request-avis-agenda'));
      } catch {}

      try {
        const resp = await fetch(AGENDA_BRIDGE_URL, { cache: 'no-store' });
        if (resp.ok) {
          const data = (await resp.json()) as AvisAgendaPayload;
          if (data && Array.isArray(data.patients) && data.updatedAt > 0) {
            applyAgendaPayload(data);
          }
        }
      } catch {
      } finally {
        if (showSpinner) {
          setTimeout(() => setIsRefreshing(false), 350);
        }
      }
    },
    [applyAgendaPayload]
  );

  useEffect(() => {
    const onWebAgenda = (ev: Event) => {
      const detail = (ev as CustomEvent<AvisAgendaPayload>).detail;
      if (detail) applyAgendaPayload(detail);
    };

    window.addEventListener('portalmedico-avis-agenda', onWebAgenda);
    fetchFromBridge(false);
    const interval = setInterval(() => fetchFromBridge(false), 2000);

    return () => {
      window.removeEventListener('portalmedico-avis-agenda', onWebAgenda);
      clearInterval(interval);
    };
  }, [applyAgendaPayload, fetchFromBridge]);

  const counts = useMemo(() => {
    let np = 0;
    let na = 0;
    let ec = 0;
    let vi = 0;
    patients.forEach((p) => {
      const code = (p.estadoCodigo || '').toUpperCase();
      if (code === 'NP') np++;
      else if (code === 'NA') na++;
      else if (code === 'EC' || p.fichaAbierta) ec++;
      else if (code === 'VI') vi++;
    });
    return { total: patients.length, np, na, ec, vi };
  }, [patients]);

  const filteredPatients = useMemo(() => {
    const q = normalizeText(searchTerm.trim());
    return patients.filter((p) => {
      if (estadoFilter !== 'T') {
        const code = (p.estadoCodigo || '').toUpperCase();
        if (estadoFilter === 'EC') {
          if (code !== 'EC' && !p.fichaAbierta) return false;
        } else if (code !== estadoFilter) {
          return false;
        }
      }
      if (!q) return true;
      return (
        normalizeText(p.paciente).includes(q) ||
        normalizeText(p.rut || '').includes(q) ||
        normalizeText(p.prestacion).includes(q) ||
        normalizeText(p.nota).includes(q) ||
        normalizeText(p.kaiser).includes(q) ||
        normalizeText(p.hora).includes(q)
      );
    });
  }, [patients, searchTerm, estadoFilter]);

  const lastUpdateStr = useMemo(() => {
    if (!updatedAt) return '';
    return new Date(updatedAt).toLocaleTimeString('es-CL', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  }, [updatedAt]);

  const displayDateLabel = useMemo(() => {
    if (agendaDate) return agendaDate;
    return new Date().toLocaleDateString('es-CL', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  }, [agendaDate]);

  const handleOpenPatientFicha = useCallback(
    (p: AvisAgendaPatient) => {
      const rowParams = { rowIndex: p.rowIndex, nhc: p.nhc, nsolic: p.nsolic };
      const mapped = mapPrestacionToPortalFicha(p.prestacion);

      // Autocompletar el formulario de Receta / Certificado / Documentos con los datos del paciente
      setSharedGeneratorPatient({
        nombrePaciente: (p.paciente || '').trim(),
        rutPaciente: (p.rut || '').trim(),
        edad: '',
        direccion: '',
        diagnostico: '',
        fechaNacimiento: '',
      });

      // Si es Morbilidad, Poli de Descompensados, CFA o sin ficha asociada: solo abre en AVIS
      if (!mapped) {
        sendAvisCommand('open_hc', rowParams, `Abriendo Historia Clínica en AVIS (${p.paciente})...`);
        return;
      }

      // 1. Abrir la Historia Clínica en AVIS
      sendAvisCommand('open_hc', rowParams, `Abriendo ${mapped.label} (${p.paciente})...`);

      // 2. Limpiar borrador local para iniciar siempre desde cero (solo valores por defecto)
      clearPortalFichaDraft(mapped);

      // 3. Programar auto-inicio de sincronización con AVIS apenas se monte la ficha
      requestAutoStartAvisSync();

      // 4. Abrir la ficha correspondiente en Portal Médico (sin sobreescribir campos)
      onSelectMenuItem(mapped.view);
    },
    [onSelectMenuItem, sendAvisCommand]
  );

  return (
    <div
      className="relative z-10 w-full h-[calc(100vh-148px)] flex flex-col bg-slate-50 border border-sky-200/90 rounded-xl shadow-sm overflow-hidden text-slate-800"
      style={{ fontFamily: 'Verdana, Arial, Helvetica, sans-serif' }}
    >
      {/* Barra superior con paleta de Portal Médico */}
      <div className="bg-gradient-to-r from-[#0284c7] via-[#0369a1] to-[#1d4ed8] text-white px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 border-b border-sky-900/30 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <span className="font-bold text-[12px] tracking-tight whitespace-nowrap">
            Consulta
          </span>
          <span className="text-[11px] italic text-sky-100 truncate">
            CENTRO DE SALUD FAMILIAR SAN JUAN
          </span>
          <span className="bg-white/95 text-sky-900 font-bold text-[11px] px-2 py-0.5 rounded-[4px] border border-sky-300 font-mono">
            {displayDateLabel}
          </span>
          {actionToast && (
            <span className="bg-amber-100 text-amber-900 border border-amber-300 text-[10.5px] font-bold px-2 py-0.5 rounded">
              {actionToast}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex items-center">
            <Search className="w-3 h-3 absolute left-2 text-slate-500 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar paciente, RUT, prestación..."
              className="w-52 sm:w-64 pl-6 pr-6 py-0.5 bg-white text-slate-800 text-[11px] rounded-[4px] border border-sky-900/30 outline-none placeholder-slate-400 focus:ring-1 focus:ring-sky-300"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                title="Limpiar"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
          <span className="text-[10px] text-sky-100 whitespace-nowrap hidden md:inline">
            {updatedAt ? `Act. ${lastUpdateStr}` : 'Esperando AVIS...'}
          </span>
        </div>
      </div>

      {/* Grilla de pacientes estilo AVIS con colores de Portal Médico */}
      <div className="flex-1 min-h-0 bg-white overflow-x-auto overflow-y-auto custom-scrollbar">
        {patients.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center p-8 text-center text-[11px] text-slate-500 gap-2">
            <p className="font-bold text-slate-700 text-[12px]">
              {updatedAt
                ? `No hay pacientes agendados para el ${displayDateLabel}.`
                : 'Esperando Lista de Consulta desde AVIS'}
            </p>
            {!updatedAt && (
              <p className="max-w-md text-[11px] text-slate-500">
                Abre la pantalla de <strong>Consulta</strong> en AVIS (Firefox) con la extensión{' '}
                <strong>Portal Médico → AVIS Sync</strong> activa para visualizar aquí los pacientes en tiempo real.
              </p>
            )}
          </div>
        ) : (
          <table className="w-full border-collapse text-[11px] leading-[1.35]">
            <thead className="sticky top-0 z-10">
              <tr className="bg-gradient-to-b from-sky-600 to-sky-700 text-white text-[11px] font-bold">
                <th className="border border-sky-800/40 py-1.5 px-1 text-center w-[32px]" title="Abrir Historia Clínica y Ficha en Portal">&nbsp;</th>
                <th className="border border-sky-800/40 py-1.5 px-1 text-center w-[36px]" title="Clasificación Kaiser">K</th>
                <th className="border border-sky-800/40 py-1.5 px-1.5 text-center w-[62px]">Hora</th>
                <th className="border border-sky-800/40 py-1.5 px-1 text-center w-[26px]" title="Estado">&nbsp;</th>
                <th className="border border-sky-800/40 py-1.5 px-2 text-left min-w-[200px]">Paciente</th>
                <th className="border border-sky-800/40 py-1.5 px-2 text-center w-[98px] whitespace-nowrap">RUT</th>
                <th className="border border-sky-800/40 py-1.5 px-2 text-center min-w-[180px]">Prestación</th>
                <th className="border border-sky-800/40 py-1.5 px-1 text-center w-[28px]" title="Consulta Administrativa">&nbsp;</th>
                <th className="border border-sky-800/40 py-1.5 px-1 text-center w-[28px]" title="Pendientes">&nbsp;</th>
                <th className="border border-sky-800/40 py-1.5 px-1 text-center w-[28px]" title="Interconsulta / SIC">&nbsp;</th>
                <th className="border border-sky-800/40 py-1.5 px-1.5 text-center w-[66px]">Llegada</th>
                <th className="border border-sky-800/40 py-1.5 px-1.5 text-center w-[68px] whitespace-nowrap">Espera(Min)</th>
                <th className="border border-sky-800/40 py-1.5 px-2 text-center min-w-[130px]">Nota</th>
              </tr>
            </thead>
            <tbody>
              {filteredPatients.map((p, idx) => {
                const isOpen = p.fichaAbierta || (p.estadoCodigo || '').toUpperCase() === 'EC';
                const rowParams = { rowIndex: p.rowIndex, nhc: p.nhc, nsolic: p.nsolic };
                const mappedFicha = mapPrestacionToPortalFicha(p.prestacion);
                const rowBg = isOpen
                  ? 'bg-amber-50/80 hover:bg-amber-100/70'
                  : idx % 2 === 0
                    ? 'bg-white hover:bg-sky-50/80'
                    : 'bg-slate-50/80 hover:bg-sky-50/90';

                return (
                  <tr
                    key={`${p.rowIndex}-${p.nsolic || p.nhc || p.paciente}`}
                    className={`${rowBg} transition-colors`}
                  >
                    {/* Check Abrir Historia Clínica en AVIS + Ficha en Portal Médico */}
                    <td className="border border-slate-200 py-1 px-1 text-center align-middle">
                      <button
                        type="button"
                        disabled={!p.fichaAbierta}
                        onClick={() => handleOpenPatientFicha(p)}
                        className={`inline-flex items-center justify-center p-0.5 rounded ${
                          p.fichaAbierta ? 'cursor-pointer hover:scale-110 transition-transform' : 'cursor-default opacity-80'
                        }`}
                        title={
                          p.fichaAbierta
                            ? mappedFicha
                              ? `Abrir en AVIS + ${mappedFicha.label} (sincronizado)`
                              : `Abrir Historia Clínica en AVIS (${p.paciente})`
                            : 'Deshabilitado (ficha cerrada)'
                        }
                      >
                        <AvisCheckIcon enabled={p.fichaAbierta} />
                      </button>
                    </td>

                    {/* Kaiser */}
                    <td className="border border-slate-200 py-1 px-1 text-center align-middle">
                      <AvisKaiserBadge kaiser={p.kaiser} title={p.kaiserTitle} />
                    </td>

                    {/* Hora */}
                    <td className="border border-slate-200 py-1 px-1.5 text-center align-middle whitespace-nowrap text-slate-900">
                      {formatTimeAvis(p.hora)}
                    </td>

                    {/* Estado punto */}
                    <td className="border border-slate-200 py-1 px-1 text-center align-middle">
                      <AvisEstadoDot codigo={p.estadoCodigo} label={p.estadoLabel} />
                    </td>

                    {/* Paciente */}
                    <td className="border border-slate-200 py-1 px-2 text-left align-middle font-normal text-slate-900">
                      {p.paciente}
                    </td>

                    {/* RUT */}
                    <td className="border border-slate-200 py-1 px-1.5 text-center align-middle whitespace-nowrap font-mono text-[10.5px] text-slate-600">
                      {p.rut || '—'}
                    </td>

                    {/* Prestación */}
                    <td className="border border-slate-200 py-1 px-2 text-center align-middle text-slate-800">
                      {p.prestacion}
                    </td>

                    {/* Consulta Administrativa */}
                    <td className="border border-slate-200 py-1 px-1 text-center align-middle">
                      <button
                        type="button"
                        onClick={() =>
                          sendAvisCommand(
                            'open_hc_admin',
                            rowParams,
                            `Consulta Administrativa: ${p.paciente}`
                          )
                        }
                        className="inline-flex items-center justify-center p-0.5 rounded hover:bg-sky-100 cursor-pointer transition-colors"
                        title={`Consulta Administrativa. Paciente ${p.paciente}`}
                      >
                        <AvisAdminConsultIcon />
                      </button>
                    </td>

                    {/* Pendientes */}
                    <td className="border border-slate-200 py-1 px-1 text-center align-middle">
                      <button
                        type="button"
                        onClick={() =>
                          sendAvisCommand('open_pendientes', rowParams, `Pendientes: ${p.paciente}`)
                        }
                        className="inline-flex items-center justify-center p-0.5 rounded hover:bg-amber-100 cursor-pointer transition-colors"
                        title={`Desplegar ventana de pendientes. Paciente ${p.paciente}`}
                      >
                        <AvisPendientesIcon />
                      </button>
                    </td>

                    {/* Interconsulta / SIC */}
                    <td className="border border-slate-200 py-1 px-1 text-center align-middle">
                      <button
                        type="button"
                        onClick={() =>
                          sendAvisCommand('open_sic', rowParams, `Interconsulta / SIC: ${p.paciente}`)
                        }
                        className="inline-flex items-center justify-center p-0.5 rounded hover:bg-slate-200 cursor-pointer transition-colors"
                        title={`Ver Detalle de Interconsulta u Orden de atención. Paciente ${p.paciente}`}
                      >
                        <AvisMaletinIcon />
                      </button>
                    </td>

                    {/* Llegada */}
                    <td className="border border-slate-200 py-1 px-1.5 text-center align-middle whitespace-nowrap text-slate-800">
                      {formatTimeAvis(p.llegada)}
                    </td>

                    {/* Espera (Min) */}
                    <td className="border border-slate-200 py-1 px-1.5 text-center align-middle whitespace-nowrap text-slate-800">
                      {p.espera}
                    </td>

                    {/* Nota */}
                    <td className="border border-slate-200 py-1 px-2 text-center align-middle text-slate-800">
                      {p.nota}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Barra inferior de filtros por estado */}
      <div className="bg-slate-100/90 border-t border-slate-200 px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] shrink-0">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {([
            { code: 'T', label: 'Todos', dot: null },
            { code: 'CI', label: 'Citados', dot: '#22c55e' },
            { code: 'ES', label: 'En espera', dot: '#eab308' },
            { code: 'CP', label: 'En pausa', dot: '#06b6d4' },
            { code: 'EC', label: 'En consulta', dot: '#f97316' },
            { code: 'VI', label: 'Visitados', dot: '#2563eb' },
            { code: 'PR', label: 'Preparados', dot: '#9333ea' },
            { code: 'NP', label: `No Presentados: ${counts.np}`, dot: '#9ca3af' },
            { code: 'NA', label: `No Atendidos: ${counts.na}`, dot: '#ef4444' },
          ] as Array<{ code: AvisEstadoFilter; label: string; dot: string | null }>).map((item) => (
            <label key={item.code} className="inline-flex items-center gap-1 cursor-pointer select-none text-slate-700">
              {item.dot && (
                <span
                  style={{ backgroundColor: item.dot }}
                  className="inline-block w-[10px] h-[10px] rounded-full border border-black/25"
                />
              )}
              <input
                type="radio"
                name="avis_rbEstado"
                checked={estadoFilter === item.code}
                onChange={() => setEstadoFilter(item.code)}
                className="w-3 h-3 accent-sky-600 cursor-pointer"
              />
              <span className={estadoFilter === item.code ? 'font-bold text-sky-700' : ''}>
                {item.label}
              </span>
            </label>
          ))}
        </div>

        <div className="text-[11px] font-bold text-slate-700 whitespace-nowrap">
          Total de registros: <span className="ml-1 font-mono text-sky-800">{filteredPatients.length}</span>
        </div>
      </div>

      {/* Barra inferior de Fecha y Acciones AVIS */}
      <div className="bg-[#e8f1fb] border-t border-sky-200 px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] shrink-0">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-semibold text-sky-900">Fecha:</span>
          <button
            type="button"
            onClick={() => sendAvisCommand('prev_day', {}, 'Cargando fecha anterior en AVIS...')}
            className="px-2 py-1 bg-white hover:bg-sky-50 border border-sky-300 rounded-[4px] text-sky-900 font-bold inline-flex items-center gap-0.5 cursor-pointer transition-colors"
            title="Fecha anterior"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            Anterior
          </button>
          <button
            type="button"
            onClick={() => sendAvisCommand('today', {}, 'Volviendo a Hoy en AVIS...')}
            className="px-2.5 py-1 bg-white hover:bg-sky-50 border border-sky-300 rounded-[4px] text-slate-900 font-mono font-bold cursor-pointer transition-colors"
            title="Ir a fecha de hoy"
          >
            {displayDateLabel}
          </button>
          <button
            type="button"
            onClick={() => sendAvisCommand('next_day', {}, 'Cargando fecha posterior en AVIS...')}
            className="px-2 py-1 bg-white hover:bg-sky-50 border border-sky-300 rounded-[4px] text-sky-900 font-bold inline-flex items-center gap-0.5 cursor-pointer transition-colors"
            title="Fecha posterior"
          >
            Siguiente
            <ChevronRight className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              sendAvisCommand('reload_agenda', {}, 'Actualizando citas en AVIS...');
              fetchFromBridge(true);
            }}
            className="ml-1 px-3 py-1 bg-gradient-to-b from-sky-600 to-sky-700 hover:from-sky-500 hover:to-sky-600 text-white font-bold rounded-[4px] border border-sky-800/40 inline-flex items-center gap-1 shadow-2xs cursor-pointer transition-colors"
          >
            <RefreshCw className={`w-3 h-3 ${isRefreshing ? 'animate-spin' : ''}`} />
            Actualizar
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => sendAvisCommand('open_agrupal', {}, 'Abriendo A. Grupal en AVIS...')}
            className="px-2.5 py-1 bg-gradient-to-b from-sky-600 to-sky-700 hover:from-sky-500 hover:to-sky-600 text-white font-bold rounded-[4px] border border-sky-800/40 shadow-2xs cursor-pointer transition-colors"
          >
            A. Grupal
          </button>
          <button
            type="button"
            onClick={() => sendAvisCommand('open_agenda', {}, 'Abriendo Agenda en AVIS...')}
            className="px-2.5 py-1 bg-gradient-to-b from-sky-600 to-sky-700 hover:from-sky-500 hover:to-sky-600 text-white font-bold rounded-[4px] border border-sky-800/40 shadow-2xs cursor-pointer transition-colors"
          >
            Agenda
          </button>
          <button
            type="button"
            onClick={() => sendAvisCommand('open_rclinica', {}, 'Abriendo R. Clínica en AVIS...')}
            className="px-2.5 py-1 bg-gradient-to-b from-sky-600 to-sky-700 hover:from-sky-500 hover:to-sky-600 text-white font-bold rounded-[4px] border border-sky-800/40 shadow-2xs cursor-pointer transition-colors"
          >
            R. Clínica
          </button>
        </div>
      </div>
    </div>
  );
};

export default MisPacientes;
