
import React, { useState, useCallback, useEffect, useRef, lazy, Suspense } from 'react';
import { getChileDate, getChileYMD, getChileDDMMYYYY, getChileDateTime } from './services/dateService';
import ErrorBoundary from './components/ErrorBoundary';
import { doc, onSnapshot, setDoc, deleteDoc, getDocs, collection, query, orderBy, serverTimestamp } from 'firebase/firestore';
import { db } from './services/firebase';
import MainMenu from './components/MainMenu';
import Sidebar from './components/Sidebar';
import MainMenuDashboard from './components/MainMenuDashboard';
import LoginForm from './components/LoginForm';
import { LeftIndex } from './components/LeftIndex';
import { GoogleDriveWhiteIcon, openGoogleDriveMacroFloating } from './components/GoogleDriveMacroWindow';
import { patientStore, PatientRecord } from './services/patientStore';
import { onCallScheduleData, specialEventsData } from './data/onCallScheduleData';
import { users as initialUsers } from './data/userData';
import { subscribeToCloudUsers } from './services/userService';
import { View, User, CertificateType, Profession, CESFAM, Sector, SpecialEvent } from './types';
import { TabNavBar, ComunidadFeed, PerfilFeed, ComunidadView } from './components/SocialFeed';
import { ChatLocal, LinkedInDefaultAvatar } from './components/ChatLocal';
import ContextMenu from './components/ContextMenu';
import { LoginToast } from './components/LoginToast';
import { Home, Users, MessageSquare, Hospital, Menu, ChevronLeft, ClipboardList, BookOpen, Settings, Copy, CloudUpload, Trash2, X, Drumstick, Camera, Video } from 'lucide-react';
import { App as CapApp } from '@capacitor/app';
import { initNotificationChannels, requestNotificationPermission, showChatMessageNotification, showUserConnectNotification, isPhoneDevice } from './services/notificationService';
import { soundService } from './services/soundService';
import { listenAndConsumePcTransfers } from './services/pcTransferService';
import { startAvisSyncObserver, stopAvisSync } from './services/avisSyncService';
import { getSharedGeneratorPatient } from './services/sharedGeneratorPatient';

// Lazy-loaded clinical forms, tools & auxiliary windows (loaded on demand to keep initial startup fast & light)
const ConstanciaAtencionForm = lazy(() => import('./components/ConstanciaAtencionForm'));
const OrdenExamenRadiologicoForm = lazy(() => import('./components/OrdenExamenRadiologicoForm'));
const CertificadoEscolarForm = lazy(() => import('./components/CertificadoEscolarForm'));
const DerivacionesPscvForm = lazy(() => import('./components/DerivacionesPscvForm'));
const OrdenLaboratorioForm = lazy(() => import('./components/OrdenLaboratorioForm'));
const RecetaMedicaForm = lazy(() => import('./components/RecetaMedicaForm'));
const CertificadoMedicoForm = lazy(() => import('./components/CertificadoMedicoForm'));
const CertificadoMedicoWindow = lazy(() => import('./components/CertificadoMedicoWindow').then(m => ({ default: m.CertificadoMedicoWindow })));
const RecetaMedicaWindow = lazy(() => import('./components/RecetaMedicaWindow').then(m => ({ default: m.RecetaMedicaWindow })));
const OrdenLaboratorioWindow = lazy(() => import('./components/OrdenLaboratorioWindow').then(m => ({ default: m.OrdenLaboratorioWindow })));
const OrdenImagenologiaWindow = lazy(() => import('./components/OrdenImagenologiaWindow').then(m => ({ default: m.OrdenImagenologiaWindow })));
const FichaFirmarGesWindow = lazy(() => import('./components/FichaFirmarGesWindow').then(m => ({ default: m.FichaFirmarGesWindow })));
const PautasAlimentariasWindow = lazy(() => import('./components/PautasAlimentariasWindow').then(m => ({ default: m.PautasAlimentariasWindow })));
const GoogleDriveMacroWindow = lazy(() => import('./components/GoogleDriveMacroWindow').then(m => ({ default: m.GoogleDriveMacroWindow })));
const OnCallCalendar = lazy(() => import('./components/OnCallCalendar'));
const UnderConstruction = lazy(() => import('./components/UnderConstruction'));
const FichaControlHipotiroidismo = lazy(() => import('./components/FichaControlHipotiroidismo'));
const FichaPreingresoEcicep = lazy(() => import('./components/FichaPreingresoEcicep'));
const FichaIngresoEcicep = lazy(() => import('./components/FichaIngresoEcicep').then(m => ({ default: m.FichaIngresoEcicep })));
const FichaIngresoPadds = lazy(() => import('./components/FichaIngresoPadds').then(m => ({ default: m.FichaIngresoPadds })));
const FichaControlPadds = lazy(() => import('./components/FichaControlPadds'));
const FichaControlEcicepNuevo = lazy(() => import('./components/FichaControlEcicepNuevo'));
const FichaSeguimientoEcicep = lazy(() => import('./components/FichaSeguimientoEcicep'));
const FichaControlSalaEra = lazy(() => import('./components/FichaControlSalaEra'));
const FichaControlSalaIra = lazy(() => import('./components/FichaControlSalaIra'));
const FichaControlNinoSano = lazy(() => import('./components/FichaControlNinoSano'));
const FichaControlCardiovascular = lazy(() => import('./components/FichaControlCardiovascular'));
const FichaControlAdultoMayor = lazy(() => import('./components/FichaControlAdultoMayor'));
const FichaControlNinoSano1Mes = lazy(() => import('./components/FichaControlNinoSano1Mes'));
const FichaControlNinoSano3Mes = lazy(() => import('./components/FichaControlNinoSano3Mes'));
const FichaControlNinoSano6Anos = lazy(() => import('./components/FichaControlNinoSano6Anos'));
const FichaControlNinoSanoRN = lazy(() => import('./components/fichaControlNinoSanoRN'));
const FichaControlNinoSano2Meses = lazy(() => import('./components/fichaControlNinoSano2Meses'));
const FichaControlNinoSano4Meses = lazy(() => import('./components/fichaControlNinoSano4Meses'));
const ConsultaNutricional5Meses = lazy(() => import('./components/consultaNutricional5Meses'));
const FichaControlNinoSano6Meses = lazy(() => import('./components/fichaControlNinoSano6Meses'));
const FichaControlNinoSano8Meses = lazy(() => import('./components/fichaControlNinoSano8Meses'));
const FichaControlNinoSano12Meses = lazy(() => import('./components/fichaControlNinoSano12Meses'));
const FichaControlNinoSano18Meses = lazy(() => import('./components/fichaControlNinoSano18Meses'));
const FichaControlNinoSano2Anos = lazy(() => import('./components/fichaControlNinoSano2Anos'));
const FichaControlNinoSano3Anos = lazy(() => import('./components/fichaControlNinoSano3Anos'));
const ConsultaNutricional3Anos6Meses = lazy(() => import('./components/consultaNutricional3Anos6Meses'));
const FichaControlNinoSano4Anos = lazy(() => import('./components/fichaControlNinoSano4Anos'));
const FichaControlNinoSano5Anos = lazy(() => import('./components/fichaControlNinoSano5Anos'));
const FichaControlNinoSano7Anos = lazy(() => import('./components/fichaControlNinoSano7Anos'));
const FichaControlNinoSano8Anos = lazy(() => import('./components/fichaControlNinoSano8Anos'));
const FichaControlNinoSano9Anos = lazy(() => import('./components/fichaControlNinoSano9Anos'));
const FichaMorbilidad = lazy(() => import('./components/FichaMorbilidad'));
const FichaControlPscv = lazy(() => import('./components/FichaControlPscv'));
const FichaIngresoSm = lazy(() => import('./components/FichaIngresoSm'));
const FichaControlSm = lazy(() => import('./components/FichaControlSm'));
const FichaConsultaPasmi = lazy(() => import('./components/FichaConsultaPasmi'));
const FichaConsultoria = lazy(() => import('./components/FichaConsultoria'));
const FichaControlEpilepsia = lazy(() => import('./components/FichaControlEpilepsia'));
const FichaControlArtrosis = lazy(() => import('./components/FichaControlArtrosis').then(m => ({ default: m.FichaControlArtrosis })));
const FichaFondoOjo = lazy(() => import('./components/FichaFondoOjo'));
const FichaGrupalDiabetes = lazy(() => import('./components/FichaGrupalDiabetes'));
const IngresoDemenciasForm = lazy(() => import('./components/IngresoDemenciasForm'));
const FichaControlDemencias = lazy(() => import('./components/FichaControlDemencias'));
const FichaVisitaDomiciliaria = lazy(() => import('./components/FichaVisitaDomiciliaria'));
const UserProfileModal = lazy(() => import('./components/UserProfileModal'));
const PhoneDirectoryModal = lazy(() => import('./components/PhoneDirectoryModal'));
const UrgenciasModal = lazy(() => import('./components/UrgenciasModal'));
const GrupalDiabetesManager = lazy(() => import('./components/GrupalDiabetesManager'));
const CalculoLechesForm = lazy(() => import('./components/CalculoLechesForm').then(m => ({ default: m.CalculoLechesForm })));
const CurvasCrecimiento = lazy(() => import('./components/CurvasCrecimiento'));
const DosisPediatria = lazy(() => import('./components/DosisPediatria'));
const ArsenalFarmacologicoScreen = lazy(() => import('./components/ArsenalFarmacologicoScreen'));
const BuscadorExamenesLab = lazy(() => import('./components/BuscadorExamenesLab'));
const TablaComposicionAlimentos = lazy(() => import('./components/TablaComposicionAlimentos'));
const FichaFirmarGes = lazy(() => import('./components/FichaFirmarGes'));
const MisPacientes = lazy(() => import('./components/MisPacientes'));
const SapuMenu = lazy(() => import('./components/SapuMenu').then(m => ({ default: m.SapuMenu })));
const Bitacora = lazy(() => import('./components/Bitacora'));
const AutomaticTranscriber = lazy(() => import('./components/AutomaticTranscriber'));
const RemWindow = lazy(() => import('./components/RemWindow').then(m => ({ default: m.RemWindow })));
const EmailGenerator = lazy(() => import('./components/EmailGenerator'));
const DriveEcicepWindow = lazy(() => import('./components/DriveEcicepWindow').then(m => ({ default: m.DriveEcicepWindow })));
const NotesWindow = lazy(() => import('./components/NotesWindow').then(m => ({ default: m.NotesWindow })));
const CalculatorWindow = lazy(() => import('./components/CalculatorWindow').then(m => ({ default: m.CalculatorWindow })));
const FichasCatalog = lazy(() => import('./components/FichasCatalog'));
const AppSettingsView = lazy(() => import('./components/AppSettingsView'));
const DashboardView = lazy(() => import('./components/DashboardView'));
const OtoscopioWindow = lazy(() => import('./components/OtoscopioWindow').then(m => ({ default: m.OtoscopioWindow })));

const MaskedDateInput: React.FC<{ value: string; onChange: (val: string) => void; className?: string }> = ({ value, onChange, className }) => {
  const [localValue, setLocalValue] = useState(value || '');
  const isTyping = useRef(false);
  const prevExternalValue = useRef(value || '');

  useEffect(() => {
    // Only sync from parent when: value is empty (reset), OR when value changed externally
    // and user is NOT actively typing
    if (!isTyping.current) {
      if (value !== prevExternalValue.current || value === '') {
        prevExternalValue.current = value || '';
        setLocalValue(value || '');
      }
    }
  }, [value]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    isTyping.current = true;
    let val = e.target.value.replace(/\D/g, '');
    if (val.length > 8) val = val.slice(0, 8);

    let formatted = val;
    if (val.length > 2) {
      formatted = `${val.slice(0, 2)}-${val.slice(2)}`;
    }
    if (val.length > 4) {
      formatted = `${val.slice(0, 2)}-${val.slice(2, 4)}-${val.slice(4)}`;
    }

    prevExternalValue.current = formatted;
    setLocalValue(formatted);
    onChange(formatted);
  };

  const handleBlur = () => {
    isTyping.current = false;
  };

  return (
    <input
      type="text"
      placeholder="DD-MM-AAAA"
      value={localValue}
      onChange={handleChange}
      onBlur={handleBlur}
      className={className}
      maxLength={10}
    />
  );
};



const professionLabelsMap: Record<Profession, string> = {
  medicina: 'Médico',
  enfermeria: 'Enfermero/a',
  tens: 'TENS',
  matroneria: 'Matrón/a',
  odontologia: 'Odontólogo/a',
  asistente_social: 'Trabajador social',
  quimico_farmaceutico: 'Químico farmacéutico',
  nutricion: 'Nutricionista',
  psicologia: 'Psicólogo/a',
  kinesiologo: 'Kinesiólogo/a',
};

const FEMALE_NAMES = [
  'romina', 'daniela', 'carolina', 'caro', 'gabriela', 'cecilia', 'emperatriz',
  'génesis', 'genesis', 'camila', 'sofia', 'sofía', 'mariany', 'abby'
];

const getProfessionPrefix = (profession: Profession, fullName?: string): string => {
  if (profession === 'medicina') {
    if (fullName) {
      const lower = fullName.toLowerCase();
      if (FEMALE_NAMES.some(name => lower.includes(name))) {
        return 'Dra.';
      }
    }
    return 'Dr.';
  }
  switch (profession) {
    case 'nutricion': return 'Nta.';
    case 'psicologia': return 'Ps.';
    case 'enfermeria': return 'Enf.';
    case 'tens': return 'TENS.';
    case 'asistente_social': return 'TS.';
    case 'quimico_farmaceutico': return 'QF.';
    case 'odontologia': return 'OD.';
    case 'kinesiologo': return 'Kn.';
    case 'matroneria': return 'Mat.';
    default: return '';
  }
};

const getSectorText = (sector?: Sector): string => {
  if (!sector || sector === 'No especificado') return 'Sector no especificado';
  if (sector === 'Naranjo') return 'Sector naranja';
  if (sector === 'Punta Mira') return 'Sector Punta Mira';
  return `Sector ${sector.toLowerCase()}`;
};

const DigitalClock: React.FC = () => {
  const [time, setTime] = useState('');
  const [dateDisplay, setDateDisplay] = useState('');

  useEffect(() => {
    const updateDateTime = () => {
      const now = new Date();

      const chileTime = now.toLocaleTimeString('es-CL', {
        timeZone: 'America/Santiago',
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      setTime(chileTime);

      const dayOfWeek = now.toLocaleDateString('es-CL', {
        timeZone: 'America/Santiago',
        weekday: 'long',
      });

      const dateString = now.toLocaleDateString('es-CL', {
        timeZone: 'America/Santiago',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      }).replace(/-/g, '/');

      setDateDisplay(`${dayOfWeek.toUpperCase()} ${dateString}`);
    };

    updateDateTime(); // Initial call
    const timerId = setInterval(updateDateTime, 1000);

    return () => {
      clearInterval(timerId);
    };
  }, []);

  return (
    <div className="flex-shrink-0 w-full bg-[#1a2130] rounded-xl p-4 flex items-center justify-center gap-3 shadow-sm border-none overflow-hidden">
      <svg
        xmlns="http://www.w3.org/2000/svg"
        fill="none"
        viewBox="0 0 24 24"
        strokeWidth={2}
        stroke="#58c7fa"
        className="w-8 h-8 sm:w-9 sm:h-9 flex-shrink-0"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
        />
      </svg>
      <div className="flex flex-col items-start min-w-0 flex-1">
        <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-0.5 truncate max-w-full">
          {dateDisplay || 'CARGANDO FECHA...'}
        </span>
        <div className="text-xl sm:text-2xl lg:text-3xl font-mono font-black text-[#58c7fa] tracking-wider leading-none whitespace-nowrap overflow-hidden">
          {time || '00:00:00'}
        </div>
      </div>
    </div>
  );
};

const DRIVE_LINKS: Record<string, string> = {
  'Verde': 'https://docs.google.com/spreadsheets/d/1T9a8Z85iIvjZU1mq2wbGPTgrJo48e-CdkP95p5d0lSE/edit?gid=0#gid=0',
  'Naranjo': 'https://docs.google.com/spreadsheets/d/17cNcOTdn8qupYchtc10ouMG45ve_BpaZZmTGEdos-4Q/edit?gid=152571995#gid=152571995',
  'Amarillo': 'https://docs.google.com/spreadsheets/d/1paEDMTrLz2Ig_jpayPoc1z1GsnJTfSAR/edit?gid=1909397780#gid=1909397780',
};

const tweets = [
  {
    id: 'static-1',
    date: '28 feb. 2026',
    text: '🚀 Plantillas no médicas en camino. Próximamente para Enfermería (ENF), Nutrición (NTA), Psicología (PS) y Kinesiología (KINE). ¡Atentos a las actualizaciones!',
    timestamp: new Date(2026, 1, 28, 12, 0, 0),
    isStatic: true
  },
  {
    id: 'static-2',
    date: '28 feb. 2026',
    text: '📂 Drive ECICEP activo: Acceso directo según sector asignado. Accede de forma rápida y segura a la planilla de tu sector.',
    timestamp: new Date(2026, 1, 28, 11, 0, 0),
    isStatic: true
  },
  {
    id: 'static-3',
    date: '28 feb. 2026',
    text: '📍 Nueva Sectorización: Los usuarios ya están divididos por sus sectores oficiales. Asegúrate de verificar tu sector en tu perfil.',
    timestamp: new Date(2026, 1, 28, 10, 0, 0),
    isStatic: true
  },
  {
    id: 'static-4',
    date: '25 oct. 2025',
    text: '📋 Importar controles previos: Copia y pega para autocompletado rápido de fichas. Ahorra tiempo en tus atenciones diarias.',
    timestamp: new Date(2025, 9, 25, 12, 0, 0),
    isStatic: true
  },
  {
    id: 'static-5',
    date: '13 sep. 2025',
    text: '⚙️ Control ECICEP actualizado: Omite o agrega datos de ingreso con un solo clic. Más flexibilidad para tus registros clínicos.',
    timestamp: new Date(2025, 8, 13, 12, 0, 0),
    isStatic: true
  },
  {
    id: 'static-6',
    date: '12 sep. 2025',
    text: '📄 Ficha de Consultoría de Salud Mental (SM): Exporta a formato PDF y Word editable. Optimiza la comunicación con especialidades.',
    timestamp: new Date(2025, 8, 12, 12, 0, 0),
    isStatic: true
  }
];

const formatFeedDate = (date: any): string => {
  if (!date) return 'Ahora mismo';
  const d = date.toDate ? date.toDate() : new Date(date);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return 'Ahora mismo';
  if (diffMins < 60) return `Hace ${diffMins} min`;
  const diffHours = Math.floor(diffMs / 3600000);
  if (diffHours < 24) return `Hace ${diffHours} h`;
  const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  return `${d.getDate()} ${months[d.getMonth()]}`;
};

const isClinicalRecord = (v: View | null | undefined): boolean => {
  if (!v) return false;
  return (
    v.startsWith('ficha') ||
    v === 'ingresoDemencias' ||
    v.startsWith('consultaNutricional') ||
    v === 'derivacionesPscv' ||
    v === 'ordenLaboratorio' ||
    v === 'ordenExamenRadiologico' ||
    v === 'recetaMedica' ||
    v === 'certificadoMedico' ||
    v === 'constanciaAtencion' ||
    v === 'certificadoEscolar' ||
    v === 'sapu'
  );
};

const getFichaTitle = (view: View): string => {
  switch (view) {
    case 'fichaControlPadds': return 'Control PADDS';
    case 'fichaIngresoPadds': return 'Ficha Ingreso PADDS';
    case 'fichaIngresoEcicep': return 'Ficha Ingreso ECICEP';
    case 'fichaIngresoSm': return 'Ingreso Salud Mental';
    case 'fichaConsultaPasmi': return 'Ficha Consulta PASMI';
    case 'fichaPreingresoEcicep': return 'Ficha Preingreso ECICEP';
    case 'fichaSeguimientoEcicep': return 'Ficha Seguimiento ECICEP';
    case 'fichaControlEcicepNuevo': return 'Control ECICEP';
    case 'fichaControlPscv': return 'Ficha Control Crónico';
    case 'fichaControlSm': return 'Control de Salud Mental';
    case 'fichaVisitaDomiciliaria': return 'Equipo de Cabecera';
    case 'fichaControlSalaIra': return 'Control Sala IRA';
    case 'fichaControlSalaEra': return 'Control Sala ERA';
    case 'fichaControlNinoSano': return 'Control Niño Sano';
    case 'fichaControlCardiovascular': return 'Control Cardiovascular';
    case 'fichaControlAdultoMayor': return 'Control Adulto Mayor';
    case 'fichaControlHipotiroidismo': return 'Control Hipotiroidismo';
    case 'fichaControlEpilepsia': return 'Control Epilepsia';
    case 'fichaControlArtrosis': return 'Control Artrosis';
    case 'fichaControlDemencias': return 'Control Demencias';
    case 'fichaFondoOjo': return 'Fondo de Ojo';
    case 'fichaGrupalDiabetes': return 'Grupal Diabetes';
    default:
      if (view.startsWith('fichaControlNinoSano')) return 'Control Niño Sano';
      if (view.startsWith('consultaNutricional')) return 'Consulta Nutricional';
      return 'Ficha Clínica';
  }
};

const getPrestacionCategory = (view: View): 'ecicep' | 'pscv' | 'salud_mental' | 'respiratorio' | 'vdi' | 'nino_sano' | 'preingreso' | 'none' => {
  if (view.includes('Ecicep') || view.includes('ecicep')) return 'ecicep';
  if (view.includes('Pscv') || view.includes('Cardiovascular') || view.includes('Padds') || view.includes('padds')) return 'pscv';
  if (view.includes('Sm') || view.includes('Pasmi') || view.includes('Demencia')) return 'salud_mental';
  if (view.includes('Era') || view.includes('Ira')) return 'respiratorio';
  if (view.includes('VisitaDomiciliaria')) return 'vdi';
  if (view.includes('NinoSano') || view.includes('Nutricional')) return 'nino_sano';
  return 'none';
};

interface SavePatientCloudModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (
    nombre: string,
    rut: string,
    options?: {
      id?: string;
      anamnesis?: string;
      exploracion?: string;
      actuacion?: string;
      isOverwrite?: boolean;
    }
  ) => Promise<void>;
  initialNombre?: string;
  initialRut?: string;
  initialAnamnesis?: string;
  initialExploracion?: string;
  initialActuacion?: string;
  initialId?: string;
  fichaTitle: string;
}

const SavePatientCloudModal: React.FC<SavePatientCloudModalProps> = ({
  isOpen,
  onClose,
  onSave,
  initialNombre = '',
  initialRut = '',
  initialAnamnesis = '',
  initialExploracion = '',
  initialActuacion = '',
  initialId = '',
  fichaTitle,
}) => {
  const [nombre, setNombre] = useState(initialNombre);
  const [rut, setRut] = useState(initialRut);
  const [anamnesis, setAnamnesis] = useState(initialAnamnesis);
  const [exploracion, setExploracion] = useState(initialExploracion);
  const [actuacion, setActuacion] = useState(initialActuacion);
  const [isSaving, setIsSaving] = useState(false);
  const [showBlocks, setShowBlocks] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setNombre(initialNombre);
      setRut(initialRut);
      setAnamnesis(initialAnamnesis);
      setExploracion(initialExploracion);
      setActuacion(initialActuacion);
      setIsSaving(false);
    }
  }, [isOpen, initialNombre, initialRut, initialAnamnesis, initialExploracion, initialActuacion]);

  if (!isOpen) return null;

  const handleSave = async (isOverwrite: boolean) => {
    if (!nombre.trim()) {
      alert('Por favor ingrese el nombre del paciente.');
      return;
    }
    if (!rut.trim()) {
      alert('Por favor ingrese el RUT del paciente.');
      return;
    }
    setIsSaving(true);
    try {
      await onSave(nombre.trim().toUpperCase(), rut.trim(), {
        id: initialId || undefined,
        anamnesis,
        exploracion,
        actuacion,
        isOverwrite,
      });
      onClose();
    } catch (err: any) {
      console.error('Error al guardar registro en la nube:', err);
      alert(`Error al guardar en la nube: ${err?.message || err}`);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[10000] flex items-center justify-center p-3 bg-black/60 backdrop-blur-xs animate-fadeIn">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden">
        <header className="px-5 py-3.5 bg-gradient-to-r from-sky-600 to-sky-700 text-white flex justify-between items-center shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <CloudUpload className="w-5 h-5 text-sky-100 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-bold tracking-tight truncate">Guardar Registro Clínico en Firebase</h3>
              <p className="text-[11px] text-sky-100/90 font-medium truncate">{fichaTitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 hover:bg-white/20 rounded-lg text-white transition-colors cursor-pointer shrink-0 ml-2"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        <div className="p-4 sm:p-5 flex-1 overflow-y-auto space-y-3.5 text-xs custom-scrollbar">
          <p className="text-slate-600 leading-relaxed text-[11px]">
            Se generará un registro con su propio <strong>ID único</strong> y sus tres bloques clínicos en <strong>"Mis Pacientes"</strong>, sincronizado en tiempo real con Firebase para consultarlo desde PC y móvil.
          </p>

          <div>
            <label className="block text-[10px] font-bold text-slate-700 uppercase tracking-wider mb-1">
              Nombre y Apellidos del Paciente *
            </label>
            <input
              type="text"
              required
              autoFocus
              value={nombre}
              onChange={e => setNombre(e.target.value.toUpperCase())}
              placeholder="EJ: MARÍA TERESA SOTO LÓPEZ"
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-sky-500 focus:bg-white font-bold text-slate-800 uppercase transition-all"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-700 uppercase tracking-wider mb-1">
              RUT del Paciente *
            </label>
            <input
              type="text"
              required
              value={rut}
              onChange={e => setRut(e.target.value)}
              placeholder="EJ: 12.345.678-9"
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-sky-500 focus:bg-white font-bold text-slate-800 transition-all"
            />
          </div>

          {/* Toggle para ver/editar los 3 bloques */}
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setShowBlocks(!showBlocks)}
              className="text-[11px] font-bold text-sky-700 hover:text-sky-800 flex items-center gap-1 cursor-pointer select-none"
            >
              <span>{showBlocks ? '▼ Ocultar bloques clínicos (Anamnesis, Exploración, Actuación)' : '▶ Ver / Editar bloques clínicos antes de guardar'}</span>
            </button>
          </div>

          {showBlocks && (
            <div className="space-y-3 pt-1 border-t border-slate-200">
              {/* Bloque 1 */}
              <div>
                <label className="block text-[10px] font-bold text-sky-800 uppercase tracking-wider mb-1">
                  1. ANAMNESIS
                </label>
                <textarea
                  value={anamnesis}
                  onChange={e => setAnamnesis(e.target.value)}
                  rows={3}
                  className="w-full p-2.5 text-[11px] font-mono bg-white border border-slate-300 rounded-lg outline-none focus:ring-1 focus:ring-sky-500"
                />
              </div>

              {/* Bloque 2 */}
              <div>
                <label className="block text-[10px] font-bold text-emerald-800 uppercase tracking-wider mb-1">
                  2. EXPLORACIÓN
                </label>
                <textarea
                  value={exploracion}
                  onChange={e => setExploracion(e.target.value)}
                  rows={3}
                  className="w-full p-2.5 text-[11px] font-mono bg-white border border-slate-300 rounded-lg outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>

              {/* Bloque 3 */}
              <div>
                <label className="block text-[10px] font-bold text-indigo-800 uppercase tracking-wider mb-1">
                  3. ACTUACIÓN
                </label>
                <textarea
                  value={actuacion}
                  onChange={e => setActuacion(e.target.value)}
                  rows={3}
                  className="w-full p-2.5 text-[11px] font-mono bg-white border border-slate-300 rounded-lg outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
            </div>
          )}
        </div>

        <footer className="p-3.5 sm:p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="px-3.5 py-2 text-xs font-bold text-slate-600 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors cursor-pointer"
          >
            Cancelar
          </button>

          <div className="flex items-center gap-2">
            {initialId && (
              <button
                type="button"
                onClick={() => handleSave(true)}
                disabled={isSaving}
                className="px-3.5 py-2 text-xs font-bold text-white bg-slate-700 hover:bg-slate-800 rounded-lg shadow-2xs transition-all cursor-pointer flex items-center gap-1.5"
                title="Sobreescribe el registro existente manteniendo su ID"
              >
                <span>Sobreescribir</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => handleSave(false)}
              disabled={isSaving}
              className="px-4 py-2 text-xs font-bold text-white bg-sky-600 hover:bg-sky-700 active:scale-95 rounded-lg shadow-2xs transition-all cursor-pointer flex items-center gap-1.5"
            >
              <CloudUpload className="w-4 h-4" />
              <span>{isSaving ? 'Guardando...' : initialId ? 'Guardar como Nuevo' : 'Guardar Registro'}</span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
};
const App: React.FC = () => {
  const [activeFichaView, setActiveFichaView] = useState<View | null>(null);
  const [isSaveCloudModalOpen, setIsSaveCloudModalOpen] = useState(false);
  const [initialPatientData, setInitialPatientData] = useState<{
    nombre: string;
    rut: string;
    anamnesis?: string;
    exploracion?: string;
    actuacion?: string;
    existingId?: string;
  }>({ nombre: '', rut: '' });
  const [currentView, setCurrentView] = useState<View>('login');
  const [animationState, setAnimationState] = useState<'idle' | 'fading-out' | 'invisible' | 'fading-in'>('idle');
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [loggedInUser, setLoggedInUser] = useState<User | null>(null);
  const [users, setUsers] = useState<User[]>(initialUsers);
  const [dynamicEvents] = useState<SpecialEvent[]>([]);
  const [computerBox, setComputerBox] = useState<string>(localStorage.getItem('computerBox') || '');
  const [computerSector, setComputerSector] = useState<string>(localStorage.getItem('computerSector') || '');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState<boolean>(false);
  const [mobileChatUnreadCount, setMobileChatUnreadCount] = useState<number>(0);

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth < 768) {
        setIsSidebarCollapsed(true);
      } else {
        setIsSidebarCollapsed(false);
      }
    };
    window.addEventListener('resize', handleResize);
    handleResize();
    return () => window.removeEventListener('resize', handleResize);
  }, []);
  const [lowResources, setLowResources] = useState<boolean>(false);
  const [profilePictureUrl, setProfilePictureUrl] = useState<string>('');
  const [profileName, setProfileName] = useState<string>('');
  const [profileStatus, setProfileStatus] = useState<string>('');
  const [calendarDate, setCalendarDate] = useState<Date>(new Date(2026, 9, 1));
  const [activeTab, setActiveTab] = useState<'inicio' | 'perfil'>('inicio');
  const [selectedProfileUsername, setSelectedProfileUsername] = useState<string>('');
  const [openExternalLinks, setOpenExternalLinks] = useState<Record<string, boolean>>({});
  const [userPosts, setUserPosts] = useState<any[]>([]);

  const [activePatient, setActivePatient] = useState<PatientRecord | null>(null);
  const [pscvTipo, setPscvTipo] = useState('');
  const [pscvFecha, setPscvFecha] = useState(() => getChileYMD());
  const pscvActionsRef = useRef<{ exportPdf: () => void; newForm: () => void } | null>(null);
  const [preingresoFecha, setPreingresoFecha] = useState(() => getChileYMD());
  const preingresoActionsRef = useRef<{ exportPdf: () => void; newForm: () => void; imprimirResumen?: () => void; editarDrive?: () => void } | null>(null);
  const todayDDMMYYYY = (() => getChileDDMMYYYY(undefined, '-'))();
  const [ingresoFecha, setIngresoFecha] = useState(() => todayDDMMYYYY);
  const ingresoActionsRef = useRef<{ exportPdf: () => void; newForm: () => void; imprimirResumen?: () => void; editarDrive?: () => void } | null>(null);
  const pasmiActionsRef = useRef<{ exportPdf: () => void; newForm: () => void; } | null>(null);
  const [pasmiFecha, setPasmiFecha] = useState(todayDDMMYYYY);
  const [controlEcicepFecha, setControlEcicepFecha] = useState(todayDDMMYYYY);
  const controlEcicepActionsRef = useRef<{ exportPdf: () => void; newForm: () => void; imprimirResumen?: () => void; editarDrive?: () => void } | null>(null);
  const [seguimientoEcicepFecha, setSeguimientoEcicepFecha] = useState(todayDDMMYYYY);
  const [seguimientoEcicepUltimoFecha, setSeguimientoEcicepUltimoFecha] = useState('');
  const seguimientoEcicepActionsRef = useRef<{ exportPdf: () => void; newForm: () => void; imprimirResumen?: () => void; editarDrive?: () => void } | null>(null);
  const salaEraActionsRef = useRef<{ exportPdf: () => void; newForm: () => void; remClick?: () => void } | null>(null);
  const controlSmActionsRef = useRef<{ exportPdf: () => void; newForm: () => void } | null>(null);
  const [isDriveOpen, setIsDriveOpen] = useState(false);
  const [isCalcOpen, setIsCalcOpen] = useState(false);
  const [isNotesOpen, setIsNotesOpen] = useState(false);
  const [isOtoscopioOpen, setIsOtoscopioOpen] = useState(false);
  const [zoomLevel, setZoomLevel] = useState<number>(() => {
    const saved = localStorage.getItem('appZoomLevel');
    return saved ? parseInt(saved, 10) : 100;
  });

  useEffect(() => {
    (document.body.style as any).zoom = `${zoomLevel}%`;
    document.body.style.setProperty('--app-zoom-factor', (zoomLevel / 100).toString());
    localStorage.setItem('appZoomLevel', zoomLevel.toString());
  }, [zoomLevel]);

  // Tema Claro / Oscuro (Modo Claro por defecto)
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    return localStorage.getItem('theme') === 'dark';
  });

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
      document.body.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      document.body.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    }
  }, [isDarkMode]);

  const toggleTheme = () => {
    setIsDarkMode(prev => !prev);
  };

  const [activeMenu, setActiveMenu] = useState<'archivo' | 'vista' | 'ayuda' | null>(null);
  const [isAboutModalOpen, setIsAboutModalOpen] = useState(false);
  const [isVersionsModalOpen, setIsVersionsModalOpen] = useState(false);
  const [versionsLoading, setVersionsLoading] = useState(false);
  const [userVersionsList, setUserVersionsList] = useState<Array<{
    username: string;
    fullName: string;
    profession: string;
    cesfam: string;
    appVersion: string;
    platform: string;
    lastConnectionMs: number;
    isOnline: boolean;
  }>>([]);
  const [isUpdateModalOpen, setIsUpdateModalOpen] = useState(false);
  const [isUpdateModalMinimized, setIsUpdateModalMinimized] = useState(false);
  const [isDownloadingUpdate, setIsDownloadingUpdate] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<{
    hasUpdate: boolean;
    latestVersion?: string;
    currentVersion?: string;
    releaseNotes?: string;
    downloadUrl?: string;
    checking?: boolean;
    error?: string;
  } | null>(null);

  const APP_VERSION = '1.6.2';
  const [isPhone, setIsPhone] = useState<boolean>(() => isPhoneDevice());
  const [isDesktopFrameless, setIsDesktopFrameless] = useState<boolean>(
    () => typeof window !== 'undefined' && Boolean((window as any).pywebview)
  );
  const [isWindowMaximized, setIsWindowMaximized] = useState<boolean>(false);

  useEffect(() => {
    const onPywebviewReady = () => setIsDesktopFrameless(true);
    if ((window as any).pywebview) {
      setIsDesktopFrameless(true);
    }
    window.addEventListener('pywebviewready', onPywebviewReady);
    return () => window.removeEventListener('pywebviewready', onPywebviewReady);
  }, []);

  // Atajo F11 para activar/desactivar pantalla completa
  useEffect(() => {
    const handleF11 = (e: KeyboardEvent) => {
      if (e.key === 'F11') {
        e.preventDefault();
        if ((window as any).pywebview?.api?.toggle_fullscreen_window) {
          (window as any).pywebview.api.toggle_fullscreen_window();
        } else if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => { });
        } else {
          document.documentElement.requestFullscreen().catch(() => { });
        }
      }
    };
    window.addEventListener('keydown', handleF11);
    return () => window.removeEventListener('keydown', handleF11);
  }, []);

  const handleStartWindowDrag = useCallback((e: React.MouseEvent) => {
    if (!isDesktopFrameless || e.button !== 0 || e.detail > 1) return;
    e.preventDefault();
    try {
      (window as any).pywebview?.api?.start_window_drag?.();
    } catch { }
  }, [isDesktopFrameless]);

  const handleStartWindowResize = useCallback((edge: string) => (e: React.MouseEvent) => {
    if (!isDesktopFrameless || isWindowMaximized || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    try {
      (window as any).pywebview?.api?.start_window_resize?.(edge);
    } catch { }
  }, [isDesktopFrameless, isWindowMaximized]);

  const handleMinimizeWindow = useCallback(() => {
    try {
      (window as any).pywebview?.api?.minimize_window?.();
    } catch { }
  }, []);

  const handleToggleMaximizeWindow = useCallback(async () => {
    try {
      const res = await (window as any).pywebview?.api?.toggle_maximize_window?.();
      if (res && typeof res.maximized === 'boolean') {
        setIsWindowMaximized(res.maximized);
      } else {
        setIsWindowMaximized(prev => !prev);
      }
    } catch { }
  }, []);

  const [isCloseConfirmOpen, setIsCloseConfirmOpen] = useState(false);

  const handleCloseWindow = useCallback(() => {
    setIsCloseConfirmOpen(true);
  }, []);

  const handleConfirmCloseWindow = useCallback(async () => {
    setIsCloseConfirmOpen(false);
    try {
      const currentUsername = loggedInUser?.username;
      if (currentUsername) {
        await Promise.race([
          deleteDoc(doc(db, 'presence', currentUsername)).catch(() => { }),
          new Promise(resolve => setTimeout(resolve, 400)),
        ]);
      }
    } catch { }
    try {
      if ((window as any).pywebview?.api?.close_window) {
        (window as any).pywebview.api.close_window();
      } else if ((window as any).pywebview?.api?.quit_app) {
        (window as any).pywebview.api.quit_app();
      } else {
        window.close();
      }
    } catch { }
  }, [loggedInUser?.username]);

  useEffect(() => {
    const handleResize = () => setIsPhone(isPhoneDevice());
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    document.title = 'PORTAL MÉDICO';
  }, []);

  const menuDropdownRef = useRef<HTMLDivElement>(null);

  const isNewerVersion = (latest: string, current: string): boolean => {
    if (!latest || !current) return false;
    const parse = (v: string) => v.replace(/^v/, '').split('.').map(n => parseInt(n, 10) || 0);
    const l = parse(latest);
    const c = parse(current);
    for (let i = 0; i < Math.max(l.length, c.length); i++) {
      const lNum = l[i] || 0;
      const cNum = c[i] || 0;
      if (lNum > cNum) return true;
      if (lNum < cNum) return false;
    }
    return false;
  };

  useEffect(() => {
    const handleClickOutsideMenu = (event: MouseEvent) => {
      if (menuDropdownRef.current && !menuDropdownRef.current.contains(event.target as Node)) {
        setActiveMenu(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutsideMenu);
    return () => document.removeEventListener('mousedown', handleClickOutsideMenu);
  }, []);

  const checkAppUpdates = useCallback(async (manual: boolean = false) => {
    if (isPhoneDevice()) return;
    setUpdateInfo(prev => ({ ...prev, checking: true, hasUpdate: false, error: undefined }));
    try {
      let result: any = null;
      if ((window as any).pywebview?.api?.check_updates) {
        result = await (window as any).pywebview.api.check_updates();
      } else {
        const resp = await fetch('https://api.github.com/repos/missingc0de/portalmedico/releases/latest');
        if (resp.ok) {
          const data = await resp.json();
          const latestTag = (data.tag_name || '').replace(/^v/, '');
          const exeAsset = (data.assets || []).find((a: any) => a.name.endsWith('.exe'));
          result = {
            hasUpdate: isNewerVersion(latestTag, APP_VERSION),
            latestVersion: latestTag,
            currentVersion: APP_VERSION,
            releaseNotes: data.body || '',
            downloadUrl: exeAsset?.browser_download_url || ''
          };
        }
      }

      if (result) {
        const hasUpdate = isNewerVersion(result.latestVersion || '', result.currentVersion || APP_VERSION);
        const finalResult = { ...result, hasUpdate, checking: false };
        setUpdateInfo(finalResult);
        if (hasUpdate || manual) {
          setIsUpdateModalOpen(true);
          setIsUpdateModalMinimized(false);
        }
      }
    } catch (err: any) {
      console.error("Error checking updates:", err);
      setUpdateInfo({ hasUpdate: false, checking: false, currentVersion: APP_VERSION, error: err?.message || 'Error al conectar' });
      if (manual) {
        setIsUpdateModalOpen(true);
        setIsUpdateModalMinimized(false);
      }
    }
  }, []);

  useEffect(() => {
    if (isPhoneDevice()) return;
    const timer = setTimeout(() => {
      checkAppUpdates(false);
    }, 3000);
    return () => clearTimeout(timer);
  }, [checkAppUpdates]);

  // Real-time AVIS sync bridge (streams Anamnesis, Exploración, Actuación to local bridge for Firefox extension)
  const avisSyncViewRef = useRef<View>(currentView);
  useEffect(() => {
    if (avisSyncViewRef.current !== currentView) {
      stopAvisSync();
    }
    avisSyncViewRef.current = currentView;
  }, [currentView]);

  useEffect(() => {
    if (isPhoneDevice()) return;
    return startAvisSyncObserver(() => String(avisSyncViewRef.current || 'Portal Médico'));
  }, []);

  const handleInstallUpdate = async () => {
    if (!updateInfo?.downloadUrl) return;
    setIsDownloadingUpdate(true);
    try {
      if ((window as any).pywebview?.api?.install_update) {
        await (window as any).pywebview.api.install_update(updateInfo.downloadUrl);
      } else {
        window.open(updateInfo.downloadUrl, '_blank');
      }
    } catch (e) {
      alert("Error al actualizar: " + String(e));
    } finally {
      setIsDownloadingUpdate(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      const q = query(collection(db, 'social_posts'), orderBy('createdAt', 'desc'));
      const unsub = onSnapshot(q, (snap) => {
        const list: any[] = [];
        snap.forEach(d => {
          const data = d.data();
          list.push({
            id: d.id,
            authorName: data.authorName,
            authorUsername: data.authorUsername,
            authorProfession: data.authorProfession,
            authorAvatar: data.authorAvatar,
            text: data.content,
            imageUrl: data.imageUrl,
            timestamp: data.createdAt?.toDate ? data.createdAt.toDate() : new Date(data.createdAt),
            isStatic: false
          });
        });
        setUserPosts(list);
      }, (err) => {
        console.error("Error loading social posts for news feed:", err);
      });
      return unsub;
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (currentView === 'chat') {
      setMobileChatUnreadCount(0);
    }
  }, [currentView]);

  useEffect(() => {
    // SOLO recibir y consumir transferencias en PC/escritorio; NUNCA en teléfono/Android
    // (evita que el propio teléfono consuma y borre en Firestore el archivo que acaba de enviar al PC)
    if (!loggedInUser?.username || isPhoneDevice()) return;
    const unsub = listenAndConsumePcTransfers(loggedInUser.username, (transfer) => {
      const senderName = transfer.senderFullName || transfer.senderUsername || 'Remitente';
      const bodyText = transfer.text
        ? transfer.text.slice(0, 80)
        : `${transfer.files.length} archivo(s) recibido(s) para descargar`;

      // 1. Reproducir sonido de descarga
      try {
        soundService.play('/download.mp3');
      } catch (e) {
        console.warn('Error playing download notification sound:', e);
      }

      // 2. Notificación en app / sistema / móvil con sonido download.mp3
      showChatMessageNotification(senderName, bodyText, undefined, '/download.mp3');

      // 3. Indicador de nuevo mensaje en barra inferior móvil
      setMobileChatUnreadCount(prev => prev + 1);
    });
    return unsub;
  }, [loggedInUser?.username]);

  const mergedFeed = React.useMemo(() => {
    const combined = [...tweets, ...userPosts];
    return combined.sort((a, b) => {
      const getTs = (item: any) => {
        if (!item || !item.timestamp) return 0;
        if (item.timestamp instanceof Date) return item.timestamp.getTime();
        if (typeof item.timestamp?.toDate === 'function') {
          try { return item.timestamp.toDate().getTime(); } catch (e) { return 0; }
        }
        const d = new Date(item.timestamp);
        return isNaN(d.getTime()) ? 0 : d.getTime();
      };
      return getTs(b) - getTs(a);
    });
  }, [userPosts]);

  const [linksHeight, setLinksHeight] = useState<number | null>(null);
  const linksRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isAuthenticated && currentView === 'menu' && linksRef.current) {
      const updateHeight = () => {
        if (linksRef.current) {
          setLinksHeight(linksRef.current.offsetHeight);
        }
      };

      const resizeObserver = new ResizeObserver(() => {
        updateHeight();
      });

      resizeObserver.observe(linksRef.current);
      updateHeight();

      return () => resizeObserver.disconnect();
    }
  }, [isAuthenticated, currentView, openExternalLinks]);

  const toggleExternalLink = (key: string) => {
    setOpenExternalLinks(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const handleCopyToClipboard = (text: string, label: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text).then(
      () => alert(`${label} copiado al portapapeles.`),
      () => alert('Error al copiar al portapapeles.')
    );
  };

  const handleViewUserProfile = useCallback((username: string) => {
    setSelectedProfileUsername(username);
    setActiveTab('perfil');
  }, []);

  useEffect(() => {
    if (loggedInUser) {
      setSelectedProfileUsername(loggedInUser.username);
    } else {
      setSelectedProfileUsername('');
    }
  }, [loggedInUser]);


  useEffect(() => {
    if (isAuthenticated && loggedInUser) {
      setProfilePictureUrl(loggedInUser.profilePictureUrl || '');
      setProfileName(loggedInUser.fullName || '');
      setProfileStatus('');
      const unsubscribe = onSnapshot(doc(db, 'user_profiles', loggedInUser.username), (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.data();
          if (data.profilePictureUrl) {
            setProfilePictureUrl(data.profilePictureUrl);
          }
          if (data.visibleName) {
            setProfileName(data.visibleName);
          }
          if (data.status !== undefined) {
            setProfileStatus(data.status);
          }
          setLoggedInUser(prev => {
            if (!prev) return null;
            return {
              ...prev,
              fullName: data.fullName || prev.fullName,
              rut: data.rut !== undefined ? data.rut : prev.rut,
              cesfam: data.cesfam || prev.cesfam,
              profession: data.profession || prev.profession,
              sector: data.sector || prev.sector,
              electronicSignature: data.electronicSignature !== undefined ? data.electronicSignature : prev.electronicSignature,
              profilePictureUrl: data.profilePictureUrl || prev.profilePictureUrl,
              ...(data.password ? { password: data.password } : {})
            };
          });
        }
      });
      return () => unsubscribe();
    } else {
      setProfilePictureUrl('');
      setProfileName('');
      setProfileStatus('');
    }
  }, [isAuthenticated, loggedInUser?.username]);

  const [isProfileDropdownOpen, setIsProfileDropdownOpen] = useState<boolean>(false);
  const [isUserProfileModalOpen, setIsUserProfileModalOpen] = useState<boolean>(false);
  const [isAppSettingsOpen, setIsAppSettingsOpen] = useState<boolean>(false);
  const [isPhoneDirectoryModalOpen, setIsPhoneDirectoryModalOpen] = useState<boolean>(false);
  const [isUrgenciasModalOpen, setIsUrgenciasModalOpen] = useState<boolean>(false);
  const [isFullCalendarModalOpen, setIsFullCalendarModalOpen] = useState<boolean>(false);
  const [isCertificadoWindowOpen, setIsCertificadoWindowOpen] = useState<boolean>(false);
  const [isRecetaWindowOpen, setIsRecetaWindowOpen] = useState<boolean>(false);
  const [isLabWindowOpen, setIsLabWindowOpen] = useState<boolean>(false);
  const [isImagenologiaWindowOpen, setIsImagenologiaWindowOpen] = useState<boolean>(false);
  const [isGesWindowOpen, setIsGesWindowOpen] = useState<boolean>(false);
  const [isPautasAlimentariasWindowOpen, setIsPautasAlimentariasWindowOpen] = useState<boolean>(false);
  const [isGoogleDriveMacroOpen, setIsGoogleDriveMacroOpen] = useState<boolean>(false);
  const [showUpdateNotification, setShowUpdateNotification] = useState(false);
  const [installPromptEvent, setInstallPromptEvent] = useState<any | null>(null);
  const [loginToastUsers, setLoginToastUsers] = useState<Array<{ id: string; name: string; avatar?: string }>>([]);
  const [isRemOpen, setIsRemOpen] = useState<boolean>(false);
  const [isCybModalOpen, setIsCybModalOpen] = useState<boolean>(false);
  const [cybRutInput, setCybRutInput] = useState<string>('');
  const [cybError, setCybError] = useState<string | null>(null);
  const cybDropdownRef = useRef<HTMLDivElement>(null);
  const profileDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isCybModalOpen) return;
    const handleOutside = (ev: MouseEvent) => {
      if (cybDropdownRef.current && !cybDropdownRef.current.contains(ev.target as Node)) {
        setIsCybModalOpen(false);
      }
    };
    const handleEsc = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setIsCybModalOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [isCybModalOpen]);

  const formatRutForCyb = (raw: string): string => {
    const clean = (raw || '').replace(/[^0-9kK]/g, '').toUpperCase();
    if (clean.length < 2) return clean;
    return `${clean.slice(0, -1)}-${clean.slice(-1)}`;
  };

  const handleOpenCybModal = () => {
    if (isCybModalOpen) {
      setIsCybModalOpen(false);
      return;
    }
    const shared = getSharedGeneratorPatient();
    const prefilled = shared?.rutPaciente ? formatRutForCyb(shared.rutPaciente) : '';
    setCybRutInput(prefilled);
    setCybError(null);
    setIsCybModalOpen(true);
  };

  const handleSubmitCybSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const formatted = formatRutForCyb(cybRutInput);
    if (!formatted || formatted.length < 3 || !formatted.includes('-')) {
      setCybError('Ingresa un RUT válido (ej: 12345678-9).');
      return;
    }
    setCybError(null);

    try {
      window.dispatchEvent(
        new CustomEvent('portalmedico-avis-command', {
          detail: { action: 'open_cyb', params: { rut: formatted } },
        })
      );
    } catch { }

    const cmdPayload = JSON.stringify({ action: 'open_cyb', params: { rut: formatted } });
    for (const url of ['http://127.0.0.1:8765/api/avis-command', '/api/avis-command']) {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: cmdPayload,
        });
        if (res.ok) break;
      } catch { }
    }

    setIsCybModalOpen(false);
  };

  const toggleWindow = (windowName: string) => {
    if (windowName === 'drive') {
      setIsDriveOpen(!isDriveOpen);
      setIsCertificadoWindowOpen(false);
      setIsRecetaWindowOpen(false);
      setIsLabWindowOpen(false);
      setIsImagenologiaWindowOpen(false);
      setIsGesWindowOpen(false);
      setIsPautasAlimentariasWindowOpen(false);
      setIsGoogleDriveMacroOpen(false);
      setIsCalcOpen(false);
      setIsNotesOpen(false);
    } else if (windowName === 'certificado') {
      setIsCertificadoWindowOpen(!isCertificadoWindowOpen);
      setIsDriveOpen(false);
      setIsRecetaWindowOpen(false);
      setIsLabWindowOpen(false);
      setIsImagenologiaWindowOpen(false);
      setIsGesWindowOpen(false);
      setIsPautasAlimentariasWindowOpen(false);
      setIsGoogleDriveMacroOpen(false);
      setIsCalcOpen(false);
      setIsNotesOpen(false);
    } else if (windowName === 'receta') {
      setIsRecetaWindowOpen(!isRecetaWindowOpen);
      setIsDriveOpen(false);
      setIsCertificadoWindowOpen(false);
      setIsLabWindowOpen(false);
      setIsImagenologiaWindowOpen(false);
      setIsGesWindowOpen(false);
      setIsPautasAlimentariasWindowOpen(false);
      setIsGoogleDriveMacroOpen(false);
      setIsCalcOpen(false);
      setIsNotesOpen(false);
    } else if (windowName === 'lab') {
      setIsLabWindowOpen(!isLabWindowOpen);
      setIsDriveOpen(false);
      setIsCertificadoWindowOpen(false);
      setIsRecetaWindowOpen(false);
      setIsImagenologiaWindowOpen(false);
      setIsGesWindowOpen(false);
      setIsPautasAlimentariasWindowOpen(false);
      setIsGoogleDriveMacroOpen(false);
      setIsCalcOpen(false);
      setIsNotesOpen(false);
    } else if (windowName === 'imagenologia') {
      setIsImagenologiaWindowOpen(!isImagenologiaWindowOpen);
      setIsDriveOpen(false);
      setIsCertificadoWindowOpen(false);
      setIsRecetaWindowOpen(false);
      setIsLabWindowOpen(false);
      setIsGesWindowOpen(false);
      setIsPautasAlimentariasWindowOpen(false);
      setIsGoogleDriveMacroOpen(false);
      setIsCalcOpen(false);
      setIsNotesOpen(false);
    } else if (windowName === 'ges') {
      setIsGesWindowOpen(!isGesWindowOpen);
      setIsDriveOpen(false);
      setIsCertificadoWindowOpen(false);
      setIsRecetaWindowOpen(false);
      setIsLabWindowOpen(false);
      setIsImagenologiaWindowOpen(false);
      setIsPautasAlimentariasWindowOpen(false);
      setIsGoogleDriveMacroOpen(false);
      setIsCalcOpen(false);
      setIsNotesOpen(false);
    } else if (windowName === 'calc') {
      setIsCalcOpen(!isCalcOpen);
      setIsDriveOpen(false);
      setIsCertificadoWindowOpen(false);
      setIsRecetaWindowOpen(false);
      setIsLabWindowOpen(false);
      setIsImagenologiaWindowOpen(false);
      setIsGesWindowOpen(false);
      setIsPautasAlimentariasWindowOpen(false);
      setIsGoogleDriveMacroOpen(false);
      setIsNotesOpen(false);
    } else if (windowName === 'googleDriveMacro') {
      setIsGoogleDriveMacroOpen(!isGoogleDriveMacroOpen);
      setIsDriveOpen(false);
      setIsCertificadoWindowOpen(false);
      setIsRecetaWindowOpen(false);
      setIsLabWindowOpen(false);
      setIsImagenologiaWindowOpen(false);
      setIsGesWindowOpen(false);
      setIsPautasAlimentariasWindowOpen(false);
      setIsCalcOpen(false);
      setIsNotesOpen(false);
    } else if (windowName === 'pautasAlimentarias') {
      setIsPautasAlimentariasWindowOpen(!isPautasAlimentariasWindowOpen);
      setIsDriveOpen(false);
      setIsCertificadoWindowOpen(false);
      setIsRecetaWindowOpen(false);
      setIsLabWindowOpen(false);
      setIsImagenologiaWindowOpen(false);
      setIsGesWindowOpen(false);
      setIsGoogleDriveMacroOpen(false);
      setIsCalcOpen(false);
      setIsNotesOpen(false);
    } else if (windowName === 'notes') {
      setIsNotesOpen(!isNotesOpen);
      setIsDriveOpen(false);
      setIsCertificadoWindowOpen(false);
      setIsRecetaWindowOpen(false);
      setIsLabWindowOpen(false);
      setIsGesWindowOpen(false);
      setIsPautasAlimentariasWindowOpen(false);
      setIsGoogleDriveMacroOpen(false);
      setIsCalcOpen(false);
    }
  };

  useEffect(() => {
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setInstallPromptEvent(e);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    // Initialize native Android notification channels (sounds & vibrations)
    initNotificationChannels().catch(err => console.warn('Init notifications failed:', err));
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, []);

  // Real-time synchronization of users from Firebase
  useEffect(() => {
    const unsubscribe = subscribeToCloudUsers((cloudUsers) => {
      setUsers((currentUsers) => {
        // Merge cloud users overriding/appending to initial static users
        const combinedMap = new Map<string, User>();

        // Load initial static users first
        initialUsers.forEach(u => combinedMap.set(u.username.toLowerCase(), u));

        // Overlay with dynamically registered cloud users
        cloudUsers.forEach(u => combinedMap.set(u.username.toLowerCase(), u));

        return Array.from(combinedMap.values());
      });
    });

    return () => unsubscribe();
  }, []);

  const handleInstallClick = async () => {
    if (!installPromptEvent) {
      return;
    }
    installPromptEvent.prompt();
    const { outcome } = await installPromptEvent.userChoice;
    console.log(`User response to the install prompt: ${outcome}`);
    setInstallPromptEvent(null);
  };


  useEffect(() => {
    if ('serviceWorker' in navigator) {
      const handleControllerChange = () => {
        // This event fires when the service worker controlling this page changes.
        // It's a good time to notify the user that the app has been updated.
        setShowUpdateNotification(true);
        setTimeout(() => {
          setShowUpdateNotification(false);
        }, 5000); // Hide after 5 seconds
      };
      navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange);
      return () => {
        navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange);
      };
    }
  }, []);

  // La prevención de cierre accidental ha sido delegada a main.cjs (nativo de Electron).

  const isAuthenticatedRef = React.useRef(isAuthenticated);
  useEffect(() => {
    isAuthenticatedRef.current = isAuthenticated;
  }, [isAuthenticated]);

  useEffect(() => {
    const storedAuth = sessionStorage.getItem('isAuthenticated');
    const storedUsername = sessionStorage.getItem('loggedInUserUsername');
    const storedProfession = sessionStorage.getItem('loggedInUserProfession') as Profession;
    const storedCesfam = sessionStorage.getItem('loggedInUserCesfam') as CESFAM;
    const storedElectronicSignature = sessionStorage.getItem('loggedInUserElectronicSignature');
    const storedSector = sessionStorage.getItem('loggedInUserSector') as Sector;

    if (storedAuth === 'true' && storedUsername) {
      const userFromSource = users.find(u => u.username.toLowerCase() === storedUsername.toLowerCase());
      if (userFromSource) {
        const storedFullName = sessionStorage.getItem('loggedInUserFullName') || userFromSource.fullName;
        const storedRut = sessionStorage.getItem('loggedInUserRut');
        const storedPassword = sessionStorage.getItem('loggedInUserPassword') || userFromSource.password;

        const hydratedUser: User = {
          ...userFromSource,
          fullName: storedFullName,
          rut: storedRut === null || storedRut === '' ? undefined : storedRut,
          password: storedPassword,
          profession: storedProfession || userFromSource.profession,
          cesfam: storedCesfam || userFromSource.cesfam,
          electronicSignature: storedElectronicSignature || userFromSource.electronicSignature,
          sector: storedSector || userFromSource.sector || 'No especificado',
        };
        setIsAuthenticated(true);
        isAuthenticatedRef.current = true; // Keep ref in sync
        setLoggedInUser(hydratedUser);
        setCurrentView('menu');
      } else {
        sessionStorage.clear();
      }
    }
  }, [users]);

  // Native Android Back Button & Navigation History
  const [viewHistory, setViewHistory] = useState<View[]>(['menu']);
  const isMobileDrawerOpenRef = useRef(isMobileDrawerOpen);
  isMobileDrawerOpenRef.current = isMobileDrawerOpen;
  const isNotesOpenRef = useRef(isNotesOpen);
  isNotesOpenRef.current = isNotesOpen;
  const currentViewRef = useRef(currentView);
  currentViewRef.current = currentView;
  const isUserProfileModalOpenRef = useRef(isUserProfileModalOpen);
  isUserProfileModalOpenRef.current = isUserProfileModalOpen;
  const isAppSettingsOpenRef = useRef(isAppSettingsOpen);
  isAppSettingsOpenRef.current = isAppSettingsOpen;
  const isPhoneDirectoryModalOpenRef = useRef(isPhoneDirectoryModalOpen);
  isPhoneDirectoryModalOpenRef.current = isPhoneDirectoryModalOpen;
  const isUrgenciasModalOpenRef = useRef(isUrgenciasModalOpen);
  isUrgenciasModalOpenRef.current = isUrgenciasModalOpen;
  const fichasCatalogBackRef = useRef<(() => boolean) | null>(null);

  useEffect(() => {
    setIsNotesOpen(false);
  }, [currentView]);

  // Registrar la versión actual de Portal Médico y presencia activa al iniciar sesión / abrir la app
  useEffect(() => {
    if (!isAuthenticated || !loggedInUser?.username) return;
    const platform = (window as any).pywebview ? 'Escritorio PC' : isPhoneDevice() ? 'Android' : 'Web';
    const now = Date.now();
    const versionPayload = {
      appVersion: APP_VERSION,
      platform,
      lastConnectionAt: now,
      lastSeenMs: now,
      lastSeen: serverTimestamp(),
      presenceStatus: 'online',
      fullName: loggedInUser.fullName,
      profession: loggedInUser.profession || '',
      cesfam: loggedInUser.cesfam || '',
    };
    setDoc(doc(db, 'chat_users', loggedInUser.username), versionPayload, { merge: true }).catch(() => { });
    setDoc(doc(db, 'presence', loggedInUser.username), versionPayload, { merge: true }).catch(() => { });
  }, [isAuthenticated, loggedInUser?.username]);

  const loadUserVersions = useCallback(async () => {
    setVersionsLoading(true);
    try {
      const [chatUsersSnap, presenceSnap] = await Promise.all([
        getDocs(collection(db, 'chat_users')),
        getDocs(collection(db, 'presence')),
      ]);

      const now = Date.now();
      const onlineMap = new Map<string, any>();
      presenceSnap.forEach((d) => {
        const data = d.data() as any;
        let lastSeenMs = 0;
        if (typeof data.lastSeenMs === 'number') lastSeenMs = data.lastSeenMs;
        else if (data.lastSeen?.toMillis) lastSeenMs = data.lastSeen.toMillis();
        else if (data.lastSeen?.seconds) lastSeenMs = data.lastSeen.seconds * 1000;
        else if (typeof data.lastConnectionAt === 'number') lastSeenMs = data.lastConnectionAt;
        if (lastSeenMs === 0 || now - lastSeenMs < 120 * 60 * 1000) {
          onlineMap.set(d.id.toLowerCase(), { ...data, _lastSeenMs: lastSeenMs });
        }
      });

      const chatUsersMap = new Map<string, any>();
      chatUsersSnap.forEach((d) => {
        chatUsersMap.set(d.id.toLowerCase(), { id: d.id, ...(d.data() as any) });
      });

      const mergedMap = new Map<string, {
        username: string;
        fullName: string;
        profession: string;
        cesfam: string;
        appVersion: string;
        platform: string;
        lastConnectionMs: number;
        isOnline: boolean;
      }>();

      // Seed with known users
      users.forEach((u) => {
        const key = u.username.toLowerCase();
        mergedMap.set(key, {
          username: u.username,
          fullName: u.fullName,
          profession: u.profession || '',
          cesfam: u.cesfam || '',
          appVersion: '',
          platform: '',
          lastConnectionMs: 0,
          isOnline: false,
        });
      });

      const getTimestampMs = (data: any): number => {
        if (!data) return 0;
        if (typeof data.lastConnectionAt === 'number') return data.lastConnectionAt;
        if (typeof data.lastSeenMs === 'number') return data.lastSeenMs;
        if (data.lastSeen?.toMillis) return data.lastSeen.toMillis();
        if (data.lastSeen?.seconds) return data.lastSeen.seconds * 1000;
        return 0;
      };

      chatUsersMap.forEach((data, key) => {
        const existing = mergedMap.get(key);
        const ts = getTimestampMs(data);
        mergedMap.set(key, {
          username: existing?.username || data.id || key,
          fullName: existing?.fullName || data.fullName || data.id || key,
          profession: existing?.profession || data.profession || '',
          cesfam: existing?.cesfam || data.cesfam || '',
          appVersion: data.appVersion || existing?.appVersion || '',
          platform: data.platform || existing?.platform || '',
          lastConnectionMs: Math.max(ts, existing?.lastConnectionMs || 0),
          isOnline: onlineMap.has(key),
        });
      });

      onlineMap.forEach((data, key) => {
        const existing = mergedMap.get(key);
        const ts = getTimestampMs(data);
        mergedMap.set(key, {
          username: existing?.username || key,
          fullName: existing?.fullName || data.fullName || key,
          profession: existing?.profession || data.profession || '',
          cesfam: existing?.cesfam || data.cesfam || '',
          appVersion: data.appVersion || existing?.appVersion || '',
          platform: data.platform || existing?.platform || '',
          lastConnectionMs: Math.max(ts, existing?.lastConnectionMs || 0),
          isOnline: true,
        });
      });

      const list = Array.from(mergedMap.values()).sort((a, b) => {
        if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
        const aHasVer = Boolean(a.appVersion);
        const bHasVer = Boolean(b.appVersion);
        if (aHasVer !== bHasVer) return aHasVer ? -1 : 1;
        if (a.lastConnectionMs !== b.lastConnectionMs) return b.lastConnectionMs - a.lastConnectionMs;
        return a.fullName.localeCompare(b.fullName);
      });

      setUserVersionsList(list);
    } catch (err) {
      console.error('Error al cargar versiones de usuarios:', err);
    } finally {
      setVersionsLoading(false);
    }
  }, [users]);

  const handleOpenVersionsModal = useCallback(() => {
    setActiveMenu(null);
    setIsVersionsModalOpen(true);
    loadUserVersions();
  }, [loadUserVersions]);

  // Registrar la ficha clínica más reciente abierta por el usuario en presence y chat_users
  useEffect(() => {
    if (!isAuthenticated || !loggedInUser?.username) return;
    if (!isClinicalRecord(currentView)) return;
    const formTitle = getFichaTitle(currentView).replace(/^ficha\s+/i, '').trim();
    const payload = {
      lastOpenedForm: formTitle,
      lastOpenedFormView: currentView,
      lastOpenedFormAt: Date.now(),
    };
    setDoc(doc(db, 'presence', loggedInUser.username), payload, { merge: true }).catch(() => { });
    setDoc(doc(db, 'chat_users', loggedInUser.username), payload, { merge: true }).catch(() => { });
  }, [isAuthenticated, loggedInUser?.username, currentView]);

  const navigateTo = useCallback((view: View, patientData?: PatientRecord) => {
    setIsNotesOpen(false);
    setIsCalcOpen(false);
    setIsDriveOpen(false);
    setIsCertificadoWindowOpen(false);
    setIsRecetaWindowOpen(false);
    setIsLabWindowOpen(false);
    setIsImagenologiaWindowOpen(false);
    setIsGesWindowOpen(false);
    setIsPautasAlimentariasWindowOpen(false);
    setIsGoogleDriveMacroOpen(false);
    setIsMobileDrawerOpen(false);

    if (patientData) {
      setActivePatient(patientData);
    }
    if (isClinicalRecord(view)) {
      setActiveFichaView(view);
    }
    setViewHistory(prev => (prev[prev.length - 1] === view ? prev : [...prev, view]));
    try {
      window.history.pushState({ view }, '');
    } catch (e) { }
    setAnimationState('fading-out');
    setTimeout(() => {
      // Set to invisible BEFORE mounting the new view to prevent flash
      setAnimationState('invisible');

      // Use ref to avoid stale closure - isAuthenticated may not have updated yet during login
      if (isAuthenticatedRef.current) {
        setCurrentView(view);
      } else {
        setCurrentView('login');
      }
      setIsProfileDropdownOpen(false);

      // Delay the fade-in slightly to let the browser mount the new view at opacity-0
      setTimeout(() => {
        setAnimationState('fading-in');

        // Remove animation class after fade-in completes (250ms)
        setTimeout(() => {
          setAnimationState('idle');
        }, 250);
      }, 50); // 50ms is enough to render the DOM invisibly
    }, 250);
  }, []);

  const handleBackNavigation = useCallback(() => {
    // 0. If notes window is open -> close it
    if (isNotesOpenRef.current) {
      setIsNotesOpen(false);
      return true;
    }
    // 1. If mobile drawer is open -> close it
    if (isMobileDrawerOpenRef.current) {
      setIsMobileDrawerOpen(false);
      return true;
    }
    // 2. If app settings modal is open -> close it
    if (isAppSettingsOpenRef.current) {
      setIsAppSettingsOpen(false);
      return true;
    }
    // 3. If user profile modal is open -> close it
    if (isUserProfileModalOpenRef.current) {
      setIsUserProfileModalOpen(false);
      return true;
    }
    // 4. If other modals are open -> close them
    if (isPhoneDirectoryModalOpenRef.current) {
      setIsPhoneDirectoryModalOpen(false);
      return true;
    }
    if (isUrgenciasModalOpenRef.current) {
      setIsUrgenciasModalOpen(false);
      return true;
    }
    // 5. If currently inside a clinical record, return to 'fichas' catalog
    if (isClinicalRecord(currentViewRef.current)) {
      setActiveFichaView(null);
      navigateTo('fichas');
      return true;
    }
    // 6. If currently inside fichas catalog, check if Level 2 (or search) is handled by FichasCatalog
    if (currentViewRef.current === 'fichas') {
      if (fichasCatalogBackRef.current && fichasCatalogBackRef.current()) {
        return true;
      }
      // If at Level 1 of fichas catalog, navigate back to 'menu'
      navigateTo('menu');
      return true;
    }
    // 7. If current view is not 'menu' and not 'login', navigate back to 'menu'
    if (currentViewRef.current !== 'menu' && currentViewRef.current !== 'login') {
      navigateTo('menu');
      return true;
    }
    return false;
  }, [navigateTo]);

  useEffect(() => {
    // Initialize notification channels and request permissions
    requestNotificationPermission();

    let sub: any = null;
    try {
      CapApp.addListener('backButton', () => {
        const handled = handleBackNavigation();
        if (!handled) {
          CapApp.minimizeApp().catch(() => { });
        }
      }).then(handle => {
        sub = handle;
      }).catch(err => {
        console.log('CapApp backButton listener setup:', err);
      });
    } catch (e) {
      console.log('CapApp not available in browser:', e);
    }

    const onPopState = () => {
      handleBackNavigation();
    };
    window.addEventListener('popstate', onPopState);

    return () => {
      if (sub && sub.remove) sub.remove();
      window.removeEventListener('popstate', onPopState);
    };
  }, [handleBackNavigation]);

  const loginUser = (user: User, rememberMe: boolean = false, box: string = '', sector: string = '') => {
    isAuthenticatedRef.current = true; // Update ref synchronously before React state updates
    setIsAuthenticated(true);
    setLoggedInUser(user);
    if (box) {
      setComputerBox(box);
      localStorage.setItem('computerBox', box);
    }
    if (sector) {
      setComputerSector(sector);
      localStorage.setItem('computerSector', sector);
    }
    setLowResources(localStorage.getItem('lowResources') === 'true');
    setCurrentView('menu');

    // Set session storage
    sessionStorage.setItem('isAuthenticated', 'true');
    sessionStorage.setItem('loggedInUserUsername', user.username);
    sessionStorage.setItem('loggedInUserFullName', user.fullName);
    sessionStorage.setItem('loggedInUserRut', user.rut || '');
    sessionStorage.setItem('loggedInUserPassword', user.password || '');
    sessionStorage.setItem('loggedInUserProfession', user.profession);
    sessionStorage.setItem('loggedInUserCesfam', user.cesfam);
    sessionStorage.setItem('loggedInUserElectronicSignature', user.electronicSignature || '');
    sessionStorage.setItem('loggedInUserSector', user.sector || 'No especificado');

    // Handle "Remember Me" for traditional login
    if (rememberMe) {
      localStorage.setItem('rememberMe', 'true');
      localStorage.setItem('rememberedUsername', user.username);
      const activePwd = user.password || sessionStorage.getItem('loggedInUserPassword') || localStorage.getItem('rememberedPassword') || '';
      if (activePwd) {
        localStorage.setItem('rememberedPassword', activePwd);
      }
    } else {
      if (user.username !== 'house') {
        localStorage.removeItem('rememberMe');
        localStorage.removeItem('rememberedUsername');
        localStorage.removeItem('rememberedPassword');
      }
    }
  }

  const handleLoginSuccess = (username: string, rememberMe: boolean, box: string, sector: string) => {
    const user = users.find(u => u.username.toLowerCase() === username.toLowerCase());
    if (user) {
      loginUser(user, rememberMe, box, sector);

      // MSN login toast (solo en versión de PC / escritorio / navegador)
      if (!isPhoneDevice()) {
        setTimeout(() => {
          const notifResult = showUserConnectNotification(user.fullName, user.profilePictureUrl);
          if (notifResult === 'in-app') {
            const toastId = Date.now().toString() + Math.random();
            setLoginToastUsers(prev => [...prev, { id: toastId, name: user.fullName, avatar: user.profilePictureUrl }]);
          }
        }, 1000);
      }
    }
  };

  const handleLogout = () => {
    if (window.confirm("¿Seguro que desea cerrar sesión? Se borrarán los datos de la sesión actual.")) {
      if (loggedInUser?.username) {
        deleteDoc(doc(db, 'presence', loggedInUser.username)).catch(() => { });
      }
      setIsAuthenticated(false);
      setLoggedInUser(null);
      setCurrentView('login');
      setIsProfileDropdownOpen(false);

      sessionStorage.removeItem('isAuthenticated');
      sessionStorage.removeItem('loggedInUserUsername');
      sessionStorage.removeItem('loggedInUserFullName');
      sessionStorage.removeItem('loggedInUserRut');
      sessionStorage.removeItem('loggedInUserPassword');
      sessionStorage.removeItem('loggedInUserProfession');
      sessionStorage.removeItem('loggedInUserCesfam');
      sessionStorage.removeItem('loggedInUserElectronicSignature');
      sessionStorage.removeItem('loggedInUserSector');
    }
  };

  const handleUpdateUser = (updatedUserData: any, newPassword?: string) => {
    if (loggedInUser) {
      const newUserState: User = {
        ...loggedInUser,
        fullName: updatedUserData.fullName,
        rut: updatedUserData.rut || undefined,
        cesfam: updatedUserData.cesfam,
        profession: updatedUserData.profession,
        electronicSignature: updatedUserData.electronicSignature,
        sector: updatedUserData.sector,
        profilePictureUrl: updatedUserData.profilePictureUrl
      };
      if (newPassword) {
        newUserState.password = newPassword;
      }
      setLoggedInUser(newUserState);
      setProfilePictureUrl(updatedUserData.profilePictureUrl || '');
      setProfileName(updatedUserData.visibleName || updatedUserData.fullName);
      setProfileStatus(updatedUserData.status || '');

      setUsers(prevUsers => prevUsers.map(u => u.username === loggedInUser.username ? newUserState : u));
      sessionStorage.setItem('loggedInUserFullName', newUserState.fullName);
      sessionStorage.setItem('loggedInUserRut', newUserState.rut || '');
      sessionStorage.setItem('loggedInUserCesfam', newUserState.cesfam);
      sessionStorage.setItem('loggedInUserProfession', newUserState.profession);
      sessionStorage.setItem('loggedInUserElectronicSignature', newUserState.electronicSignature || '');
      sessionStorage.setItem('loggedInUserSector', newUserState.sector || 'No especificado');
      if (newPassword) {
        sessionStorage.setItem('loggedInUserPassword', newPassword);
      }

      // Update Firestore user_profiles with complete user data
      const firestoreData: Record<string, any> = {
        fullName: updatedUserData.fullName,
        rut: updatedUserData.rut || '',
        cesfam: updatedUserData.cesfam,
        profession: updatedUserData.profession,
        sector: updatedUserData.sector || 'No especificado',
        electronicSignature: updatedUserData.electronicSignature || '',
        visibleName: updatedUserData.visibleName || updatedUserData.fullName,
        status: updatedUserData.status || '',
        profilePictureUrl: updatedUserData.profilePictureUrl || '',
        updatedAt: serverTimestamp()
      };
      if (newPassword) {
        firestoreData.password = newPassword;
      }

      setDoc(doc(db, 'user_profiles', loggedInUser.username), firestoreData, { merge: true })
        .catch(err => console.error("Error updating user_profiles in firestore:", err));

      // Update Firestore presence and chat_users
      setDoc(doc(db, 'presence', loggedInUser.username), {
        fullName: updatedUserData.visibleName || updatedUserData.fullName,
        status: updatedUserData.status || 'Disponible.',
        profilePictureUrl: updatedUserData.profilePictureUrl || '',
        lastSeen: serverTimestamp()
      }, { merge: true }).catch(err => console.error("Error updating presence:", err));

      setDoc(doc(db, 'chat_users', loggedInUser.username), {
        fullName: updatedUserData.visibleName || updatedUserData.fullName,
        status: updatedUserData.status || 'Disponible.',
        profilePictureUrl: updatedUserData.profilePictureUrl || '',
        lastSeen: serverTimestamp()
      }, { merge: true }).catch(err => console.error("Error updating chat_users:", err));

      alert("Datos actualizados con éxito.");
      setIsUserProfileModalOpen(false);
    }
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (profileDropdownRef.current && !profileDropdownRef.current.contains(event.target as Node)) {
        setIsProfileDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const handleUnderConstructionClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    alert('Esta sección se encuentra actualmente en construcción.');
  };

  const renderLeftColumn = (
    showFeedAndLinks: boolean = true,
    isPscvMode: boolean = false,
    pscvTipo?: string,
    pscvFecha?: string,
    onPscvTipoChange?: (val: string) => void,
    onPscvFechaChange?: (val: string) => void,
    isPreingresoMode: boolean = false,
    preingresoFechaVal?: string,
    onPreingresoFechaChange?: (val: string) => void,
    preingresoActionsRefProp?: React.MutableRefObject<{ exportPdf: () => void; newForm: () => void; imprimirResumen?: () => void; editarDrive?: () => void } | null>,
    isIngresoMode: boolean = false,
    isControlEcicepMode: boolean = false,
    controlEcicepFechaVal?: string,
    onControlEcicepFechaChange?: (val: string) => void,
    controlEcicepActionsRefProp?: React.MutableRefObject<any>,
    isSeguimientoEcicepMode: boolean = false,
    seguimientoEcicepFechaVal?: string,
    onSeguimientoEcicepFechaChange?: (val: string) => void,
    seguimientoEcicepUltimoFechaVal?: string,
    onSeguimientoEcicepUltimoFechaChange?: (val: string) => void,
    seguimientoEcicepActionsRefProp?: React.MutableRefObject<any>,
    isSalaMode: boolean = false,
    isSmMode: boolean = false,
    isPasmiMode: boolean = false,
    pasmiFechaVal?: string,
    onPasmiFechaChange?: (val: string) => void,
    pasmiActionsRefProp?: React.MutableRefObject<any>,
    salaEraActionsRefProp?: React.MutableRefObject<any>,
    controlSmActionsRefProp?: React.MutableRefObject<any>
  ) => {
    if (!loggedInUser) return null;

    let pscvAvatarNode = null;
    if (isPscvMode) {
      if (pscvTipo === 'Control cardiovascular') {
        pscvAvatarNode = (
          <div className="w-20 h-20 rounded-xl border-4 border-white shadow-md bg-rose-50 flex items-center justify-center shrink-0">
            <svg className="w-12 h-12 text-rose-500 animate-pulse" fill="currentColor" viewBox="0 0 24 24">
              <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
            </svg>
          </div>
        );
      } else if (pscvTipo === 'Control artrosis') {
        pscvAvatarNode = (
          <div className="w-20 h-20 rounded-xl border-4 border-white shadow-md bg-slate-50 flex items-center justify-center shrink-0">
            <svg className="w-12 h-12 text-slate-500" fill="currentColor" viewBox="0 0 24 24" style={{ transform: 'rotate(90deg)' }}>
              <circle cx="4" cy="8" r="3.5" />
              <circle cx="4" cy="16" r="3.5" />
              <circle cx="20" cy="8" r="3.5" />
              <circle cx="20" cy="16" r="3.5" />
              <rect x="4" y="9.5" width="16" height="5" />
            </svg>
          </div>
        );
      } else if (pscvTipo === 'Control epilepsia') {
        pscvAvatarNode = (
          <div className="w-20 h-20 rounded-xl border-4 border-white shadow-md bg-sky-50 flex items-center justify-center shrink-0">
            {/* Rayo / Lightning bolt */}
            <svg className="w-12 h-12 text-sky-500" fill="currentColor" viewBox="0 0 24 24">
              <path d="M13 2L4.5 13.5H11L10 22L20.5 10H14L13 2Z" />
            </svg>
          </div>
        );
      } else if (pscvTipo === 'Control hipotiroidismo') {
        pscvAvatarNode = (
          <div className="w-20 h-20 rounded-xl border-4 border-white shadow-md bg-teal-50 flex items-center justify-center shrink-0">
            <span className="text-2xl font-black text-teal-600 tracking-tighter">TSH</span>
          </div>
        );
      } else {
        pscvAvatarNode = (
          <div className="w-20 h-20 rounded-xl border-4 border-white shadow-md bg-slate-50 flex items-center justify-center shrink-0">
            <svg className="w-12 h-12 text-slate-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <rect x="3" y="4" width="18" height="16" rx="2" />
              <path d="M9 12h6m-3-3v6" />
            </svg>
          </div>
        );
      }
    }

    // Preingreso ECICEP avatar
    let preingresoAvatarNode = null;
    if (isPreingresoMode) {
      preingresoAvatarNode = (
        <div className="w-20 h-20 rounded-xl border-4 border-white shadow-md bg-gradient-to-br from-blue-50 to-blue-100 flex items-center justify-center shrink-0">
          <svg className="w-12 h-12 text-blue-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
          </svg>
        </div>
      );
    } else if (isIngresoMode) {
      preingresoAvatarNode = (
        <div className="w-20 h-20 rounded-xl border-4 border-white shadow-md bg-gradient-to-br from-blue-50 to-blue-100 flex items-center justify-center shrink-0">
          <svg className="w-12 h-12 text-blue-500" fill="currentColor" viewBox="0 0 20 20">
            <path d="M9 6a3 3 0 11-6 0 3 3 0 016 0zM17 6a3 3 0 11-6 0 3 3 0 016 0zM12.93 17c.046-.327.07-.66.07-1a6.97 6.97 0 00-1.5-4.33A5 5 0 0119 16v1h-6.07zM6 11a5 5 0 015 5v1H1v-1a5 5 0 015-5z" />
          </svg>
        </div>
      );
    } else if (isControlEcicepMode) {
      preingresoAvatarNode = (
        <div className="w-20 h-20 rounded-xl border-4 border-white shadow-md bg-gradient-to-br from-indigo-50 to-indigo-100 flex items-center justify-center shrink-0">
          <svg className="w-12 h-12 text-indigo-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
          </svg>
        </div>
      );
    } else if (isSeguimientoEcicepMode) {
      preingresoAvatarNode = (
        <div className="w-20 h-20 rounded-xl border-4 border-white shadow-md bg-gradient-to-br from-violet-50 to-violet-100 flex items-center justify-center shrink-0">
          <svg className="w-12 h-12 text-violet-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
          </svg>
        </div>
      );
    }

    let smAvatarNode = null;
    if (isSmMode || isPasmiMode) {
      smAvatarNode = (
        <div className="w-20 h-20 rounded-xl border-4 border-white shadow-md bg-gradient-to-br from-pink-50 to-pink-100 flex items-center justify-center shrink-0">
          <svg className="w-12 h-12 text-pink-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 5a3 3 0 1 0-5.997.125 4 4 0 0 0-2.526 5.77 4 4 0 0 0 .556 6.588A4 4 0 1 0 12 18Z" />
            <path d="M12 5a3 3 0 1 1 5.997.125 4 4 0 0 1 2.526 5.77 4 4 0 0 1-.556 6.588A4 4 0 1 1 12 18Z" />
            <path d="M12 5v14" />
            <path d="M12 12h6" />
            <path d="M12 12H6" />
          </svg>
        </div>
      );
    }

    let pasmiAvatarNode = null;
    if (isPasmiMode) {
      pasmiAvatarNode = (
        <div className="w-20 h-20 rounded-xl border-4 border-white shadow-md bg-gradient-to-br from-indigo-50 to-indigo-100 flex items-center justify-center shrink-0">
          <svg className="w-12 h-12 text-indigo-500" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 2a5 5 0 100 10 5 5 0 000-10zm-2 4h.01M14 6h.01M9 8.5a3.5 3.5 0 006 0" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            <path d="M12 13c-4.42 0-8 2.58-8 6v2h16v-2c0-3.42-3.58-6-8-6z" />
          </svg>
        </div>
      );
    }

    return (
      <div className={`lg:col-span-3 flex flex-col gap-4 ${(isPscvMode || isPreingresoMode || isIngresoMode || isControlEcicepMode || isSeguimientoEcicepMode || isSalaMode || isSmMode || isPasmiMode) ? 'lg:sticky lg:top-24 lg:h-[calc(100vh-130px)] lg:overflow-y-auto' : ''}`}>

        {/* Reloj Digital */}
        <DigitalClock />

        {/* Tarjeta de Perfil Estilo LinkedIn (En Columna Izquierda) */}
        {!isIngresoMode && !isControlEcicepMode && !isPreingresoMode && !isSalaMode && !isSmMode && (
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden flex flex-col w-full">
            <div className="h-24 w-full bg-gradient-to-r from-sky-600 to-sky-700 relative overflow-hidden">
            </div>
            {/* Fila del Perfil */}
            <div className="px-4 pb-4 relative flex flex-col items-center w-full">

              {/* Avatar cuadrado superpuesto */}
              <div className="relative -mt-12 mb-3 z-10 shrink-0 flex justify-center">
                {isPscvMode ? pscvAvatarNode : (isPreingresoMode || isIngresoMode || isControlEcicepMode || isSeguimientoEcicepMode) ? preingresoAvatarNode : isSalaMode ? (
                  <div className="w-24 h-24 rounded-xl border-4 border-white shadow-md bg-gradient-to-br from-teal-50 to-teal-100 flex items-center justify-center shrink-0">
                    <svg className="w-12 h-12 text-teal-500" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M12 2C11.5 2 11 2.5 11 3V7.5C9 7.5 7 9.5 6 13C5.5 14.5 5 17 6.5 19C7.5 20.5 9.5 21 10.5 20C11.5 19 11 16 11 15V13C11 12.5 11.5 12 12 12C12.5 12 13 12.5 13 13V15C13 16 12.5 19 13.5 20C14.5 21 16.5 20.5 17.5 19C19 17 18.5 14.5 18 13C17 9.5 15 7.5 13 7.5V3C13 2.5 12.5 2 12 2ZM8.5 11.5C9.5 11.5 10 12.5 10 13.5C10 14.5 9 16 8 16C7.5 16 7 15.5 7 15C7 13.5 7.5 11.5 8.5 11.5ZM15.5 11.5C16.5 11.5 17 13.5 17 15C17 15.5 16.5 16 16 16C15 16 14 14.5 14 13.5C14 12.5 14.5 11.5 15.5 11.5Z" />
                    </svg>
                  </div>
                ) : isPasmiMode ? pasmiAvatarNode : isSmMode ? smAvatarNode : (
                  profilePictureUrl ? (
                    <img src={profilePictureUrl} className="w-24 h-24 rounded-xl border-4 border-white object-cover bg-white shadow-md" alt="Avatar" />
                  ) : (
                    <div className="w-24 h-24 rounded-xl border-4 border-white shadow-md overflow-hidden bg-white">
                      <LinkedInDefaultAvatar />
                    </div>
                  )
                )}
              </div>

              {/* Contenido (Nombre y Estado) */}
              <div className="flex flex-col w-full items-center text-center">
                {isPscvMode ? (
                  <h2 className="text-base font-bold text-slate-900 leading-tight">
                    CONTROL CRÓNICO
                  </h2>
                ) : isPreingresoMode ? (
                  <h2 className="text-base font-bold text-slate-900 leading-tight">
                    PREINGRESO ECICEP
                  </h2>
                ) : isIngresoMode ? (
                  <h2 className="text-base font-bold text-slate-900 leading-tight">
                    FICHA INGRESO ECICEP
                  </h2>
                ) : isControlEcicepMode ? (
                  <h2 className="text-base font-bold text-slate-900 leading-tight">
                    FICHA CONTROL ECICEP
                  </h2>
                ) : isSeguimientoEcicepMode ? (
                  <h2 className="text-base font-bold text-slate-900 leading-tight">
                    SEGUIMIENTO ECICEP
                  </h2>
                ) : isSalaMode ? (
                  <h2 className="text-base font-bold text-slate-900 leading-tight">
                    {currentView === 'fichaControlSalaEra' || currentView === 'fichaControlSalaIra' ? 'FICHA SALA IRA/ERA' : 'SALA RESPIRATORIA'}
                  </h2>
                ) : isSmMode ? (
                  <h2 className="text-base font-bold text-slate-900 leading-tight">
                    {currentView === 'fichaControlSm' ? 'CONTROL SALUD MENTAL' : 'INGRESO SALUD MENTAL'}
                  </h2>
                ) : isPasmiMode ? (
                  <h2 className="text-base font-bold text-slate-900 leading-tight">
                    CONSULTA PASMI
                  </h2>
                ) : (currentView === 'fichaControlNinoSano1Mes' || currentView === 'fichaControlNinoSano3Mes' || currentView === 'fichaControlNinoSano6Anos') ? (
                  <h2 className="text-base font-bold text-slate-900 leading-tight">
                    {currentView === 'fichaControlNinoSano1Mes' ? 'NIÑO SANO 1 MES' : currentView === 'fichaControlNinoSano3Mes' ? 'NIÑO SANO 3 MES' : 'NIÑO SANO 6 AÑOS'}
                  </h2>
                ) : currentView === 'fichaVisitaDomiciliaria' ? (
                  <h2 className="text-base font-bold text-slate-900 leading-tight">
                    EQUIPO DE CABECERA
                  </h2>
                ) : currentView === 'fichaFirmarGes' ? (
                  <h2 className="text-base font-bold text-slate-900 leading-tight">
                    CONSTANCIA GES
                  </h2>
                ) : (
                  <>
                    <h2 className="text-base font-bold text-slate-900 flex items-center gap-1.5 flex-wrap leading-tight">
                      <span className="text-slate-400 font-semibold">{getProfessionPrefix(loggedInUser.profession, profileName || loggedInUser.fullName)}</span> {profileName || loggedInUser.fullName}
                      <svg className="w-5 h-5 text-blue-500 fill-current shrink-0" viewBox="0 0 20 20" aria-label="Verificado">
                        <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                      </svg>
                    </h2>
                    <p className="text-sm font-medium text-slate-500 mt-0.5">
                      {professionLabelsMap[loggedInUser.profession] || loggedInUser.profession}
                      {(loggedInUser.sector && loggedInUser.sector !== 'No especificado') ? (
                        <> &mdash; Sector {loggedInUser.sector}</>
                      ) : computerSector ? (
                        <> &mdash; Sector {computerSector}</>
                      ) : null}
                    </p>

                    {/* Estado de Messenger */}
                    <div className="mt-2 text-xs font-semibold text-sky-600 bg-sky-50/50 border border-sky-100/70 rounded-lg px-2.5 py-1.5 inline-block shadow-sm leading-relaxed max-w-full">
                      Estado: <span className="font-bold text-slate-700">"{profileStatus || 'Disponible'}"</span>
                    </div>

                    {/* Botones */}
                    <div className="flex gap-2 mt-3.5 w-full">
                      <button
                        onClick={() => setIsUserProfileModalOpen(true)}
                        className="flex-1 py-1.5 bg-sky-600 hover:bg-sky-700 text-white font-bold rounded-full text-xs shadow transition-colors cursor-pointer text-center"
                      >
                        Editar perfil
                      </button>
                      <button
                        onClick={handleLogout}
                        className="flex-1 py-1.5 bg-red-500 hover:bg-red-600 text-white font-bold rounded-full text-xs shadow transition-colors cursor-pointer text-center flex items-center justify-center gap-1"
                      >
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5"><path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" /></svg>
                        Cerrar sesión
                      </button>
                    </div>
                  </>
                )}
              </div>

            </div>
          </div>
        )}

        {(isIngresoMode || isControlEcicepMode || isPreingresoMode || isSalaMode || isSmMode) && (
          <LeftIndex />
        )}

        {isPscvMode && (
          <>
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 flex flex-col gap-4">
              <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider border-b border-slate-150 pb-2">
                Datos de la Prestación
              </h3>
              {/* Tipo de control crónico */}
              <div className="flex flex-col">
                <label className="text-xs font-semibold text-slate-600 mb-1">Tipo de Control</label>
                <select
                  value={pscvTipo || ''}
                  onChange={(e) => onPscvTipoChange?.(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-sky-500 font-medium text-slate-800"
                >
                  <option value="">Seleccione...</option>
                  <option value="Control cardiovascular">Control cardiovascular</option>
                  <option value="Control hipotiroidismo">Control hipotiroidismo</option>
                  <option value="Control epilepsia">Control epilepsia</option>
                  <option value="Control artrosis">Control artrosis</option>
                </select>
              </div>
              {/* Fecha de Control */}
              <div className="flex flex-col">
                <label className="text-xs font-semibold text-slate-600 mb-1">Fecha de Control</label>
                <input
                  type="date"
                  value={pscvFecha || ''}
                  onChange={(e) => onPscvFechaChange?.(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-sky-500 font-medium text-slate-800"
                />
              </div>
            </div>

            {/* Acciones de la Ficha Separadas */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 flex flex-col gap-2">
              <button
                onClick={() => pscvActionsRef.current?.newForm()}
                className="w-full py-2.5 bg-white border border-red-200 text-red-600 hover:bg-red-50 hover:border-red-300 font-bold rounded-lg shadow-sm transition-all active:scale-95 text-xs cursor-pointer flex items-center justify-start px-4 gap-2 uppercase"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
                LIMPIAR FORMULARIO
              </button>
            </div>
          </>
        )}

        {(isPreingresoMode || isIngresoMode || isControlEcicepMode || isSeguimientoEcicepMode || isPasmiMode || isSalaMode) && (
          (() => {
            let dateVal = '';
            let onDateChange: ((val: string) => void) | undefined = undefined;
            let dateLabel = 'Fecha de Ingreso';
            let actionsRef: React.MutableRefObject<any> | null | undefined = null;

            if (isPreingresoMode || isIngresoMode) {
              dateVal = preingresoFechaVal || '';
              onDateChange = onPreingresoFechaChange;
              dateLabel = 'Fecha de Ingreso';
              actionsRef = preingresoActionsRefProp;
            } else if (isControlEcicepMode) {
              dateVal = controlEcicepFechaVal || '';
              onDateChange = onControlEcicepFechaChange;
              dateLabel = 'Fecha de Control';
              actionsRef = controlEcicepActionsRefProp;
            } else if (isSeguimientoEcicepMode) {
              dateVal = seguimientoEcicepFechaVal || '';
              onDateChange = onSeguimientoEcicepFechaChange;
              dateLabel = 'Fecha de Seguimiento';
              actionsRef = seguimientoEcicepActionsRefProp;
            } else if (isPasmiMode) {
              dateVal = pasmiFechaVal || '';
              onDateChange = onPasmiFechaChange;
              dateLabel = 'Fecha de Consulta';
              actionsRef = pasmiActionsRefProp;
            } else if (isSalaMode) {
              actionsRef = salaEraActionsRefProp;
            } else if (isSmMode) {
              actionsRef = controlSmActionsRefProp;
            }

            return (
              <>
                {!isIngresoMode && !isControlEcicepMode && !isPreingresoMode && !isSalaMode && (
                  <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 flex flex-col gap-4">
                    <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider border-b border-slate-150 pb-2">
                      Datos de la Prestación
                    </h3>
                    <div className="flex flex-col">
                      <label className="text-xs font-semibold text-slate-600 mb-1">{dateLabel}</label>
                      <MaskedDateInput
                        value={dateVal}
                        onChange={(val: string) => onDateChange?.(val)}
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-teal-500 font-medium text-slate-800"
                      />
                    </div>
                    {isSeguimientoEcicepMode && (
                      <div className="flex flex-col mt-2">
                        <label className="text-xs font-semibold text-slate-600 mb-1">Último Control ECICEP</label>
                        <MaskedDateInput
                          value={seguimientoEcicepUltimoFechaVal || ''}
                          onChange={(val: string) => onSeguimientoEcicepUltimoFechaChange?.(val)}
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-sky-500 font-medium text-slate-800"
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* Acciones ECICEP / SALA ERA */}
                <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 flex flex-col gap-2">
                  <button
                    onClick={() => actionsRef?.current?.newForm()}
                    className="w-full py-2.5 bg-white border border-red-200 text-red-600 hover:bg-red-50 hover:border-red-300 font-bold rounded-lg shadow-sm transition-all active:scale-95 text-xs cursor-pointer flex items-center justify-start px-4 gap-2 uppercase"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                    LIMPIAR FORMULARIO
                  </button>
                  {isSalaMode && (
                    <button
                      onClick={() => actionsRef?.current?.remClick?.()}
                      className="w-full py-2.5 bg-white border border-indigo-200 text-indigo-600 hover:bg-indigo-50 hover:border-indigo-300 font-bold rounded-lg shadow-sm flex items-center justify-start px-4 gap-2 transition-all active:scale-95 text-xs cursor-pointer uppercase"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                      </svg>
                      REM EN HOJA DIARIA
                    </button>
                  )}
                  {(isSalaMode || isSmMode) && (
                    <button
                      onClick={() => actionsRef?.current?.exportPdf?.()}
                      className="w-full py-2.5 bg-white border border-rose-200 text-rose-600 hover:bg-rose-50 hover:border-rose-300 font-bold rounded-lg shadow-sm flex items-center justify-start px-4 gap-2 transition-all active:scale-95 text-xs cursor-pointer uppercase"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                      </svg>
                      EXPORTAR A PDF
                    </button>
                  )}
                  {(isIngresoMode || isControlEcicepMode || isSeguimientoEcicepMode) && (
                    <>
                      <button
                        onClick={() => actionsRef?.current?.imprimirResumen?.()}
                        className="w-full py-2.5 bg-white border border-sky-200 text-sky-600 hover:bg-sky-50 hover:border-sky-300 font-bold rounded-lg shadow-sm flex items-center justify-start px-4 gap-2 transition-all active:scale-95 text-xs cursor-pointer uppercase"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
                        </svg>
                        IMPRIMIR RESUMEN
                      </button>
                      <button
                        onClick={() => actionsRef?.current?.editarDrive?.()}
                        className="w-full py-2.5 bg-white border border-green-200 text-green-600 hover:bg-green-50 hover:border-green-300 font-bold rounded-lg shadow-sm flex items-center justify-start px-4 gap-2 transition-all active:scale-95 text-xs cursor-pointer uppercase"
                      >
                        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                          <polygon points="12,3 2,21 22,21" />
                        </svg>
                        EDITAR DRIVE ECICEP
                      </button>
                    </>
                  )}
                </div>
              </>
            );
          })()
        )}

        {showFeedAndLinks && (
          <>
            {/* Tablero de Novedades (Twitter style) */}
            <div
              style={{ height: linksHeight ? `${linksHeight}px` : '470px' }}
              className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 flex flex-col w-full transition-all duration-300 ease-in-out"
            >
              <div className="border-b border-slate-150 pb-2 mb-3 shrink-0 flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">Tablero de Novedades</h3>
                <span className="text-sky-500 font-semibold text-xs flex items-center gap-1 font-sans">
                  Feed
                </span>
              </div>

              <div className="flex-1 overflow-y-auto custom-scrollbar space-y-4 pr-1">
                {mergedFeed.map(item => {
                  const isStatic = item.isStatic;
                  const authorName = isStatic ? 'PORTAL MÉDICO' : item.authorName;
                  const authorUsername = isStatic ? 'portalmedico' : item.authorUsername;
                  const authorProfession = isStatic ? '' : item.authorProfession;
                  const professionPrefix = authorProfession ? getProfessionPrefix(authorProfession) : '';
                  const dateStr = formatFeedDate(item.timestamp);

                  // Avatar rendering
                  let avatarNode;
                  if (isStatic) {
                    avatarNode = (
                      <div className="w-10 h-10 rounded-full bg-sky-50 border border-sky-100 flex items-center justify-center shrink-0 shadow-sm">
                        <svg className="w-5 h-5 text-sky-500" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="currentColor">
                          <rect x="30" y="10" width="40" height="80" rx="5" />
                          <rect x="10" y="30" width="80" height="40" rx="5" />
                        </svg>
                      </div>
                    );
                  } else {
                    avatarNode = item.authorAvatar ? (
                      <img
                        src={item.authorAvatar}
                        className="w-10 h-10 rounded-full object-cover shrink-0 shadow-sm border border-slate-200"
                        alt="Avatar"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full shadow-sm overflow-hidden shrink-0 border border-slate-200 bg-white">
                        <LinkedInDefaultAvatar />
                      </div>
                    );
                  }

                  return (
                    <div key={item.id} className="flex gap-3 border-b border-slate-100 pb-3 last:border-0 last:pb-0">
                      {/* Avatar */}
                      {avatarNode}
                      {/* Content */}
                      <div className="flex-1 min-w-0">
                        {/* Header info */}
                        <div className="flex items-center text-xs flex-wrap">
                          <span className="font-bold text-slate-800 hover:underline cursor-pointer truncate">
                            {professionPrefix ? `${professionPrefix} ` : ''}{authorName}
                          </span>
                          <span className="text-slate-500 ml-1 truncate">@{authorUsername}</span>
                          <span className="text-slate-400 mx-1.5">·</span>
                          <span className="text-slate-500 whitespace-nowrap">{dateStr}</span>
                        </div>
                        {/* Text */}
                        <p className="text-xs text-slate-700 mt-1 leading-normal whitespace-pre-wrap">
                          {item.text}
                        </p>
                        {/* Attached image if present */}
                        {!isStatic && item.imageUrl && (
                          <div className="mt-2 rounded-xl overflow-hidden border border-slate-150 max-h-60 bg-slate-50 flex items-center justify-center">
                            <img src={item.imageUrl} alt="Contenido de la publicación" className="max-w-full max-h-60 object-contain" />
                          </div>
                        )}
                        {/* Twitter Action Icons */}
                        <div className="flex items-center justify-between text-slate-400 max-w-[200px] mt-2.5">
                          {/* Reply */}
                          <button className="hover:text-sky-500 transition-colors p-1 -m-1 rounded-full hover:bg-sky-50 cursor-pointer" title="Responder">
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M12 20.25c4.97 0 9-3.694 9-8.25s-4.03-8.25-9-8.25S3 7.444 3 12c0 2.104.859 4.023 2.273 5.48.432.447.74 1.04.586 1.641a4.483 4.483 0 0 1-.923 1.785A5.969 5.969 0 0 0 6 21c1.282 0 2.47-.402 3.445-1.093.58-.415 1.284-.617 1.955-.617Z" />
                            </svg>
                          </button>
                          {/* Retweet */}
                          <button className="hover:text-green-500 transition-colors p-1 -m-1 rounded-full hover:bg-green-50 cursor-pointer" title="Retweetear">
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 12c0-1.232-.046-2.453-.138-3.662a4.006 4.006 0 0 0-3.7-3.7 48.656 48.656 0 0 0-7.324 0 4.006 4.006 0 0 0-3.7 3.7C4.547 9.547 4.5 10.768 4.5 12s.047 2.453.138 3.662a4.006 4.006 0 0 0 3.7 3.7 48.656 48.656 0 0 0 7.324 0 4.006 4.006 0 0 0 3.7-3.7c.092-1.209.138-2.43.138-3.662ZM19.5 12l3-3m-3 3-3-3M4.5 12l-3 3m3-3 3 3" />
                            </svg>
                          </button>
                          {/* Like */}
                          <button className="hover:text-pink-500 transition-colors p-1 -m-1 rounded-full hover:bg-pink-50 cursor-pointer" title="Me gusta">
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12Z" />
                            </svg>
                          </button>
                          {/* Share */}
                          <button className="hover:text-sky-500 transition-colors p-1 -m-1 rounded-full hover:bg-sky-50 cursor-pointer" title="Compartir">
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M7.217 10.907a2.25 2.25 0 1 0 0 2.186m0-2.186.002-.003.001-.002a2.25 2.25 0 0 1 3.869-2.01l3.5 2.02a2.25 2.25 0 1 1-.41 3.593l-3.5-2.02a2.25 2.25 0 0 1-3.869-2.01l-.002-.003Z" />
                            </svg>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Enlaces Externos */}
            <div ref={linksRef} className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 flex flex-col w-full relative overflow-hidden">
              <div className="border-b border-slate-150 pb-2 mb-3">
                <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">ENLACES EXTERNOS</h3>
              </div>
              <div className="flex flex-col gap-3">

                {/* LABORATORIO CYB */}
                <div className="w-full flex flex-col">
                  <button
                    onClick={() => toggleExternalLink('cyb')}
                    className="w-full py-2 px-4 bg-sky-500 hover:bg-sky-600 bg-gradient-to-r from-transparent to-black/10 text-white font-semibold rounded-lg shadow-sm hover:shadow transition-all duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-sky-500 flex flex-col items-center justify-center text-center border border-sky-600/50 cursor-pointer"
                    aria-expanded={!!openExternalLinks['cyb']}
                  >
                    <div className="flex items-center justify-center gap-2 w-full">
                      <span className="block text-sm uppercase tracking-wide whitespace-nowrap overflow-hidden text-ellipsis">LABORATORIO CYB</span>
                      <span className="text-sm font-light">{openExternalLinks['cyb'] ? '−' : '+'}</span>
                    </div>
                    <span className="block text-[10px] font-normal text-sky-100 mt-0.5 w-full whitespace-nowrap overflow-hidden text-ellipsis">Exámenes desde mayo de 2025 en adelante.</span>
                  </button>
                  {openExternalLinks['cyb'] && (
                    <div className="mt-1.5 p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2 text-xs animate-fadeIn">
                      <div className="flex justify-between items-center bg-white p-2 rounded border border-slate-150">
                        <span className="text-slate-600 font-semibold">Usuario: <code className="ml-1 text-slate-900 bg-slate-100 px-1.5 py-0.5 rounded font-mono">csanjuan</code></span>
                        <button onClick={() => handleCopyToClipboard('csanjuan', 'Usuario')} className="p-1 hover:bg-slate-100 rounded text-slate-500 transition-colors" title="Copiar Usuario">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                        </button>
                      </div>
                      <div className="flex justify-between items-center bg-white p-2 rounded border border-slate-150">
                        <span className="text-slate-600 font-semibold">Contraseña: <code className="ml-1 text-slate-900 bg-slate-100 px-1.5 py-0.5 rounded font-mono">csanjuan</code></span>
                        <button onClick={() => handleCopyToClipboard('csanjuan', 'Contraseña')} className="p-1 hover:bg-slate-100 rounded text-slate-500 transition-colors" title="Copiar Contraseña">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                        </button>
                      </div>
                      <div className="flex gap-2">
                        <a href="http://mvlabcyb.sistemadecontrol.cl:8080/LoginConveniosX.aspx" target="_blank" rel="noopener noreferrer" className="flex-1 py-2 bg-sky-600 hover:bg-sky-700 text-white font-bold text-center rounded-lg shadow-sm transition-colors flex items-center justify-center gap-1.5 text-xs">
                          <span>Abrir Enlace</span>
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" /></svg>
                        </a>
                        <button onClick={() => handleCopyToClipboard('http://mvlabcyb.sistemadecontrol.cl:8080/LoginConveniosX.aspx', 'Enlace')} className="px-3 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold rounded-lg transition-colors flex items-center justify-center" title="Copiar Enlace">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* IMAGENSALUD */}
                <div className="w-full flex flex-col">
                  <button
                    onClick={() => toggleExternalLink('imagensalud')}
                    className="w-full py-2 px-4 bg-teal-500 hover:bg-teal-600 bg-gradient-to-r from-transparent to-black/10 text-white font-semibold rounded-lg shadow-sm hover:shadow transition-all duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-teal-500 flex flex-col items-center justify-center text-center border border-teal-600/50 cursor-pointer"
                    aria-expanded={!!openExternalLinks['imagensalud']}
                  >
                    <div className="flex items-center justify-center gap-2 w-full">
                      <span className="block text-sm uppercase tracking-wide whitespace-nowrap overflow-hidden text-ellipsis">IMAGENSALUD</span>
                      <span className="text-sm font-light">{openExternalLinks['imagensalud'] ? '−' : '+'}</span>
                    </div>
                    <span className="block text-[10px] font-normal text-teal-100 mt-0.5 w-full whitespace-nowrap overflow-hidden text-ellipsis">Exámenes desde mayo 2025 hacia atrás.</span>
                  </button>
                  {openExternalLinks['imagensalud'] && (
                    <div className="mt-1.5 p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2 text-xs animate-fadeIn">
                      <div className="flex justify-between items-center bg-white p-2 rounded border border-slate-150">
                        <span className="text-slate-600 font-semibold">Usuario: <code className="ml-1 text-slate-900 bg-slate-100 px-1.5 py-0.5 rounded font-mono">CMC SAN JUAN</code></span>
                        <button onClick={() => handleCopyToClipboard('CMC SAN JUAN', 'Usuario')} className="p-1 hover:bg-slate-100 rounded text-slate-500 transition-colors" title="Copiar Usuario">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                        </button>
                      </div>
                      <div className="flex justify-between items-center bg-white p-2 rounded border border-slate-150">
                        <span className="text-slate-600 font-semibold">Contraseña: <code className="ml-1 text-slate-900 bg-slate-100 px-1.5 py-0.5 rounded font-mono">JUAN2023</code></span>
                        <button onClick={() => handleCopyToClipboard('JUAN2023', 'Contraseña')} className="p-1 hover:bg-slate-100 rounded text-slate-500 transition-colors" title="Copiar Contraseña">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                        </button>
                      </div>
                      <div className="flex gap-2">
                        <a href="https://resultados.laboratorioimagensalud.cl/Convenios.aspx" target="_blank" rel="noopener noreferrer" className="flex-1 py-2 bg-teal-600 hover:bg-teal-700 text-white font-bold text-center rounded-lg shadow-sm transition-colors flex items-center justify-center gap-1.5 text-xs">
                          <span>Abrir Enlace</span>
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" /></svg>
                        </a>
                        <button onClick={() => handleCopyToClipboard('https://resultados.laboratorioimagensalud.cl/Convenios.aspx', 'Enlace')} className="px-3 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold rounded-lg transition-colors flex items-center justify-center" title="Copiar Enlace">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* IMÁGENES HSP COQUIMBO */}
                <div className="w-full flex flex-col">
                  <button
                    onClick={() => toggleExternalLink('hcoquimbo')}
                    className="w-full py-2 px-4 bg-purple-500 hover:bg-purple-600 bg-gradient-to-r from-transparent to-black/10 text-white font-semibold rounded-lg shadow-sm hover:shadow transition-all duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-purple-500 flex flex-col items-center justify-center text-center border border-purple-600/50 cursor-pointer"
                    aria-expanded={!!openExternalLinks['hcoquimbo']}
                  >
                    <div className="flex items-center justify-center gap-2 w-full">
                      <span className="block text-sm uppercase tracking-wide whitespace-nowrap overflow-hidden text-ellipsis">IMÁGENES HSP COQUIMBO</span>
                      <span className="text-sm font-light">{openExternalLinks['hcoquimbo'] ? '−' : '+'}</span>
                    </div>
                    <span className="block text-[10px] font-normal text-purple-100 mt-0.5 w-full whitespace-nowrap overflow-hidden text-ellipsis">Estudios por imágenes en Hospital San Pablo.</span>
                  </button>
                  {openExternalLinks['hcoquimbo'] && (
                    <div className="mt-1.5 p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2 text-xs animate-fadeIn">
                      <div className="flex justify-between items-center bg-white p-2 rounded border border-slate-150">
                        <span className="text-slate-600 font-semibold">Usuario: <code className="ml-1 text-slate-900 bg-slate-100 px-1.5 py-0.5 rounded font-mono">clinicoser</code></span>
                        <button onClick={() => handleCopyToClipboard('clinicoser', 'Usuario')} className="p-1 hover:bg-slate-100 rounded text-slate-500 transition-colors" title="Copiar Usuario">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                        </button>
                      </div>
                      <div className="flex justify-between items-center bg-white p-2 rounded border border-slate-150">
                        <span className="text-slate-600 font-semibold">Contraseña: <code className="ml-1 text-slate-900 bg-slate-100 px-1.5 py-0.5 rounded font-mono">Hospital123</code></span>
                        <button onClick={() => handleCopyToClipboard('Hospital123', 'Contraseña')} className="p-1 hover:bg-slate-100 rounded text-slate-500 transition-colors" title="Copiar Contraseña">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                        </button>
                      </div>
                      <div className="flex gap-2">
                        <a href="https://sscssl.synapsetimed.cl/Synapse" target="_blank" rel="noopener noreferrer" className="flex-1 py-2 bg-purple-600 hover:bg-purple-700 text-white font-bold text-center rounded-lg shadow-sm transition-colors flex items-center justify-center gap-1.5 text-xs">
                          <span>Abrir Enlace</span>
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" /></svg>
                        </a>
                        <button onClick={() => handleCopyToClipboard('https://sscssl.synapsetimed.cl/Synapse', 'Enlace')} className="px-3 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold rounded-lg transition-colors flex items-center justify-center" title="Copiar Enlace">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* SAR TIERRAS BLANCAS */}
                <div className="w-full flex flex-col">
                  <button
                    onClick={() => toggleExternalLink('sartb')}
                    className="w-full py-2 px-4 bg-amber-500 hover:bg-amber-600 bg-gradient-to-r from-transparent to-black/10 text-white font-semibold rounded-lg shadow-sm hover:shadow transition-all duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-amber-500 flex flex-col items-center justify-center text-center border border-amber-600/50 cursor-pointer"
                    aria-expanded={!!openExternalLinks['sartb']}
                  >
                    <div className="flex items-center justify-center gap-2 w-full">
                      <span className="block text-sm uppercase tracking-wide whitespace-nowrap overflow-hidden text-ellipsis">SAR TIERRAS BLANCAS</span>
                      <span className="text-sm font-light">{openExternalLinks['sartb'] ? '−' : '+'}</span>
                    </div>
                    <span className="block text-[10px] font-normal text-amber-100 mt-0.5 w-full whitespace-nowrap overflow-hidden text-ellipsis">Radiografías tomadas en SAR.</span>
                  </button>
                  {openExternalLinks['sartb'] && (
                    <div className="mt-1.5 p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2 text-xs animate-fadeIn">
                      <div className="flex justify-between items-center bg-white p-2 rounded border border-slate-150">
                        <span className="text-slate-600 font-semibold">Usuario: <code className="ml-1 text-slate-900 bg-slate-100 px-1.5 py-0.5 rounded font-mono">sar.tierrasbl</code></span>
                        <button onClick={() => handleCopyToClipboard('sar.tierrasbl', 'Usuario')} className="p-1 hover:bg-slate-100 rounded text-slate-500 transition-colors" title="Copiar Usuario">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                        </button>
                      </div>
                      <div className="flex justify-between items-center bg-white p-2 rounded border border-slate-150">
                        <span className="text-slate-600 font-semibold">Contraseña: <code className="ml-1 text-slate-900 bg-slate-100 px-1.5 py-0.5 rounded font-mono">Informes2!</code></span>
                        <button onClick={() => handleCopyToClipboard('Informes2!', 'Contraseña')} className="p-1 hover:bg-slate-100 rounded text-slate-500 transition-colors" title="Copiar Contraseña">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                        </button>
                      </div>
                      <div className="flex gap-2">
                        <a href="https://ris.chile.telemedicina.com/" target="_blank" rel="noopener noreferrer" className="flex-1 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold text-center rounded-lg shadow-sm transition-colors flex items-center justify-center gap-1.5 text-xs">
                          <span>Abrir Enlace</span>
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" /></svg>
                        </a>
                        <button onClick={() => handleCopyToClipboard('https://ris.chile.telemedicina.com/', 'Enlace')} className="px-3 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold rounded-lg transition-colors flex items-center justify-center" title="Copiar Enlace">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* DRIVE ECICEP */}
                <div className="w-full flex">
                  <button
                    onClick={() => {
                      const sector = loggedInUser?.sector || computerSector;
                      const driveUrl = DRIVE_LINKS[sector] || 'https://drive.google.com/';
                      window.open(driveUrl, '_blank');
                    }}
                    className="w-full py-2 px-4 bg-green-500 hover:bg-green-600 bg-gradient-to-r from-transparent to-black/10 text-white font-semibold rounded-lg shadow-sm hover:shadow transition-all duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-green-500 flex flex-col items-center justify-center text-center border border-green-600/50 cursor-pointer"
                  >
                    <span className="block text-sm uppercase tracking-wide whitespace-nowrap overflow-hidden text-ellipsis">DRIVE ECICEP</span>
                    <span className="block text-[10px] font-normal text-green-100 mt-0.5 w-full whitespace-nowrap overflow-hidden text-ellipsis">Accede a la planilla de tu sector.</span>
                  </button>
                </div>

              </div>
            </div>
          </>
        )}
      </div>
    );
  };

  const renderTableroNovedades = () => {
    return (
      <div
        className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 flex flex-col w-full h-[470px] transition-all duration-300 ease-in-out"
      >
        <div className="border-b border-slate-150 pb-2 mb-3 shrink-0 flex items-center justify-between">
          <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">Tablero de Novedades</h3>
          <span className="text-sky-500 font-semibold text-xs flex items-center gap-1 font-sans">
            Feed
          </span>
        </div>

        <div className="flex-1 overflow-y-auto custom-scrollbar space-y-4 pr-1">
          {mergedFeed.map(item => {
            const isStatic = item.isStatic;
            const authorName = isStatic ? 'PORTAL MÉDICO' : item.authorName;
            const authorUsername = isStatic ? 'portalmedico' : item.authorUsername;
            const authorProfession = isStatic ? '' : item.authorProfession;
            const professionPrefix = authorProfession ? getProfessionPrefix(authorProfession) : '';
            const dateStr = formatFeedDate(item.timestamp);

            // Avatar rendering
            let avatarNode;
            if (isStatic) {
              avatarNode = (
                <div className="w-10 h-10 rounded-full bg-sky-50 border border-sky-100 flex items-center justify-center shrink-0 shadow-sm">
                  <svg className="w-5 h-5 text-sky-500" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="currentColor">
                    <rect x="30" y="10" width="40" height="80" rx="5" />
                    <rect x="10" y="30" width="80" height="40" rx="5" />
                  </svg>
                </div>
              );
            } else {
              avatarNode = item.authorAvatar ? (
                <img
                  src={item.authorAvatar}
                  className="w-10 h-10 rounded-full object-cover shrink-0 shadow-sm border border-slate-200"
                  alt="Avatar"
                />
              ) : (
                <div className="w-10 h-10 rounded-full shadow-sm overflow-hidden shrink-0 border border-slate-200 bg-white">
                  <LinkedInDefaultAvatar />
                </div>
              );
            }

            return (
              <div key={item.id} className="flex gap-3 border-b border-slate-100 pb-3 last:border-0 last:pb-0">
                {/* Avatar */}
                {avatarNode}
                {/* Content */}
                <div className="flex-1 min-w-0">
                  {/* Header info */}
                  <div className="flex items-center text-xs flex-wrap">
                    <span className="font-bold text-slate-800 hover:underline cursor-pointer truncate">
                      {professionPrefix ? `${professionPrefix} ` : ''}{authorName}
                    </span>
                    <span className="text-slate-500 ml-1 truncate">@{authorUsername}</span>
                    <span className="text-slate-400 mx-1.5">·</span>
                    <span className="text-slate-500 whitespace-nowrap">{dateStr}</span>
                  </div>
                  {/* Text */}
                  <p className="text-xs text-slate-700 mt-1 leading-normal whitespace-pre-wrap">
                    {item.text}
                  </p>
                  {/* Attached image if present */}
                  {!isStatic && item.imageUrl && (
                    <div className="mt-2 rounded-xl overflow-hidden border border-slate-150 max-h-60 bg-slate-50 flex items-center justify-center">
                      <img src={item.imageUrl} alt="Contenido de la publicación" className="max-w-full max-h-60 object-contain" />
                    </div>
                  )}
                  {/* Twitter Action Icons */}
                  <div className="flex items-center justify-between text-slate-400 max-w-[200px] mt-2.5">
                    {/* Reply */}
                    <button className="hover:text-sky-500 transition-colors p-1 -m-1 rounded-full hover:bg-sky-50 cursor-pointer" title="Responder">
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 20.25c4.97 0 9-3.694 9-8.25s-4.03-8.25-9-8.25S3 7.444 3 12c0 2.104.859 4.023 2.273 5.48.432.447.74 1.04.586 1.641a4.483 4.483 0 0 1-.923 1.785A5.969 5.969 0 0 0 6 21c1.282 0 2.47-.402 3.445-1.093.58-.415 1.284-.617 1.955-.617Z" />
                      </svg>
                    </button>
                    {/* Retweet */}
                    <button className="hover:text-green-500 transition-colors p-1 -m-1 rounded-full hover:bg-green-50 cursor-pointer" title="Retweetear">
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 12c0-1.232-.046-2.453-.138-3.662a4.006 4.006 0 0 0-3.7-3.7 48.656 48.656 0 0 0-7.324 0 4.006 4.006 0 0 0-3.7 3.7C4.547 9.547 4.5 10.768 4.5 12s.047 2.453.138 3.662a4.006 4.006 0 0 0 3.7 3.7 48.656 48.656 0 0 0 7.324 0 4.006 4.006 0 0 0 3.7-3.7c.092-1.209.138-2.43.138-3.662ZM19.5 12l3-3m-3 3-3-3M4.5 12l-3 3m3-3 3 3" />
                      </svg>
                    </button>
                    {/* Like */}
                    <button className="hover:text-pink-500 transition-colors p-1 -m-1 rounded-full hover:bg-pink-50 cursor-pointer" title="Me gusta">
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12Z" />
                      </svg>
                    </button>
                    {/* Share */}
                    <button className="hover:text-sky-500 transition-colors p-1 -m-1 rounded-full hover:bg-sky-50 cursor-pointer" title="Compartir">
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M7.217 10.907a2.25 2.25 0 1 0 0 2.186m0-2.186.002-.003.001-.002a2.25 2.25 0 0 1 3.869-2.01l3.5 2.02a2.25 2.25 0 1 1-.41 3.593l-3.5-2.02a2.25 2.25 0 0 1-3.869-2.01l-.002-.003Z" />
                      </svg>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  useEffect(() => {
    if (isClinicalRecord(currentView) && window.innerWidth < 768) {
      const timer = setTimeout(() => {
        const container = document.querySelector('.mobile-ficha-container');
        if (container) {
          const buttons = container.querySelectorAll('button');
          buttons.forEach(btn => {
            const txt = (btn.textContent || '').trim().toLowerCase();
            if (!btn.closest('.fixed') && !btn.closest('[role="dialog"]') && !btn.closest('[class*="z-"]') && (txt === 'volver' || txt === 'volver al menú' || txt === 'volver al menu')) {
              btn.style.display = 'none';
            }
          });
        }
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [currentView]);

  const getCombinedFichaText = useCallback((): string => {
    const container = document.querySelector('.mobile-ficha-container');
    if (!container) return '';

    let summaryCol = container.querySelector('.lg\\:col-span-4, .lg\\:w-2\\/5, .xl\\:w-5\\/12') as HTMLElement | null;
    if (!summaryCol) {
      const h3s = Array.from(container.querySelectorAll('h3'));
      const resumenH3 = h3s.find(h => (h.textContent || '').includes('Resumen'));
      if (resumenH3) {
        summaryCol = resumenH3.closest('div.bg-white, div.rounded-xl') as HTMLElement;
      }
    }

    if (summaryCol) {
      const textareas = Array.from(summaryCol.querySelectorAll('textarea')) as HTMLTextAreaElement[];
      if (textareas.length >= 3) {
        const anamnesis = textareas[0]?.value?.trim() || "";
        const exploracion = textareas[1]?.value?.trim() || "";
        const actuacion = textareas[2]?.value?.trim() || "";

        const parts: string[] = [];
        if (anamnesis) parts.push(`ANAMNESIS:\n${anamnesis}`);
        if (exploracion) parts.push(`EXPLORACIÓN:\n${exploracion}`);
        if (actuacion) parts.push(`ACTUACIÓN:\n${actuacion}`);
        if (parts.length > 0) return parts.join('\n\n');
      } else if (textareas.length === 1 && textareas[0]?.value?.trim()) {
        return textareas[0].value.trim();
      }
    }

    const preEl = container.querySelector('pre');
    if (preEl && preEl.textContent?.trim()) {
      return preEl.textContent.trim();
    }

    const inputs = Array.from(container.querySelectorAll('input:not([type="hidden"]), select, textarea')) as (HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement)[];
    const lines: string[] = [];
    inputs.forEach(input => {
      if (input.closest('.fixed') || input.closest('[role="dialog"]')) return;
      if (input.type === 'checkbox') {
        const cb = input as HTMLInputElement;
        if (cb.checked) {
          const lbl = container.querySelector(`label[for="${cb.id}"]`)?.textContent?.trim() || cb.name || cb.id;
          lines.push(`- ${lbl}: Sí`);
        }
      } else if (input.value && input.value.trim() && !input.getAttribute('aria-hidden')) {
        const lbl = container.querySelector(`label[for="${input.id}"]`)?.textContent?.trim() || input.name || input.id;
        if (lbl && !lbl.includes('MAYÚSCULAS')) {
          lines.push(`- ${lbl}: ${input.value.trim()}`);
        }
      }
    });
    return lines.join('\n');
  }, []);

  const extractFichaThreeBlocks = useCallback((): { anamnesis: string; exploracion: string; actuacion: string } => {
    const container = document.querySelector('.mobile-ficha-container') || document.querySelector('main') || document.body;
    if (!container) return { anamnesis: '', exploracion: '', actuacion: '' };

    // Explicit IDs or aria-labels
    const anamnesisEl = container.querySelector('textarea[aria-label*="Anamnesis" i], #anamnesisText, textarea[name="anamnesis"]') as HTMLTextAreaElement | null;
    const exploracionEl = container.querySelector('textarea[aria-label*="Exploraci" i], #exploracionText, textarea[name="exploracion"]') as HTMLTextAreaElement | null;
    const actuacionEl = container.querySelector('textarea[aria-label*="Actuaci" i], #actuacionText, textarea[name="actuacion"]') as HTMLTextAreaElement | null;

    if (anamnesisEl && exploracionEl && actuacionEl) {
      return {
        anamnesis: anamnesisEl.value.trim(),
        exploracion: exploracionEl.value.trim(),
        actuacion: actuacionEl.value.trim(),
      };
    }

    // Try summary column
    let summaryCol = container.querySelector('.lg\\:col-span-4, .lg\\:w-2\\/5, .xl\\:w-5\\/12') as HTMLElement | null;
    if (!summaryCol) {
      const headings = Array.from(container.querySelectorAll('h3, h4'));
      const resumenH3 = headings.find(h => (h.textContent || '').includes('Resumen'));
      if (resumenH3) {
        summaryCol = resumenH3.closest('div.bg-white, div.rounded-xl, div.p-2\\.5') as HTMLElement;
      }
    }

    if (summaryCol) {
      const textareas = Array.from(summaryCol.querySelectorAll('textarea')) as HTMLTextAreaElement[];
      if (textareas.length >= 3) {
        return {
          anamnesis: textareas[0]?.value?.trim() || "",
          exploracion: textareas[1]?.value?.trim() || "",
          actuacion: textareas[2]?.value?.trim() || "",
        };
      }
    }

    const allTextareas = Array.from(container.querySelectorAll('textarea')) as HTMLTextAreaElement[];
    if (allTextareas.length >= 3) {
      const lastThree = allTextareas.slice(-3);
      return {
        anamnesis: lastThree[0]?.value?.trim() || "",
        exploracion: lastThree[1]?.value?.trim() || "",
        actuacion: lastThree[2]?.value?.trim() || "",
      };
    }

    const combined = getCombinedFichaText();
    if (combined.includes('ANAMNESIS:') || combined.includes('EXPLORACIÓN:') || combined.includes('ACTUACIÓN:')) {
      const p1 = combined.indexOf('ANAMNESIS:');
      const p2 = combined.indexOf('EXPLORACIÓN:');
      const p3 = combined.indexOf('ACTUACIÓN:');
      return {
        anamnesis: p1 !== -1 ? (p2 !== -1 ? combined.slice(p1 + 10, p2).trim() : combined.slice(p1 + 10).trim()) : '',
        exploracion: p2 !== -1 ? (p3 !== -1 ? combined.slice(p2 + 12, p3).trim() : combined.slice(p2 + 12).trim()) : '',
        actuacion: p3 !== -1 ? combined.slice(p3 + 10).trim() : '',
      };
    }

    return { anamnesis: combined, exploracion: '', actuacion: '' };
  }, [getCombinedFichaText]);

  const handleMobileCopyText = useCallback(() => {
    const text = getCombinedFichaText();
    if (text) {
      navigator.clipboard.writeText(text);
      alert('¡Registro de ficha clínica copiado al portapapeles!');
    } else {
      alert('No hay información registrada aún en la ficha para copiar.');
    }
  }, [getCombinedFichaText]);

  const handleSaveToCloud = useCallback(async (
    nombre: string,
    rut: string,
    options?: {
      id?: string;
      anamnesis?: string;
      exploracion?: string;
      actuacion?: string;
      isOverwrite?: boolean;
    }
  ) => {
    const cleanRut = rut.trim();
    const uppercaseNombre = nombre.trim().toUpperCase();
    const fichaTitle = getFichaTitle(currentView);

    let anamnesis = options?.anamnesis;
    let exploracion = options?.exploracion;
    let actuacion = options?.actuacion;

    if (anamnesis === undefined || exploracion === undefined || actuacion === undefined) {
      const extracted = extractFichaThreeBlocks();
      if (anamnesis === undefined) anamnesis = extracted.anamnesis;
      if (exploracion === undefined) exploracion = extracted.exploracion;
      if (actuacion === undefined) actuacion = extracted.actuacion;
    }

    const fullText = [
      anamnesis ? `ANAMNESIS:\n${anamnesis}` : '',
      exploracion ? `EXPLORACIÓN:\n${exploracion}` : '',
      actuacion ? `ACTUACIÓN:\n${actuacion}` : ''
    ].filter(Boolean).join('\n\n') || getCombinedFichaText();

    let snapshot: any = null;
    try {
      const raw = localStorage.getItem(`local_${currentView}`) ||
        localStorage.getItem(`local_${currentView.charAt(0).toUpperCase() + currentView.slice(1)}`);
      if (raw) snapshot = JSON.parse(raw);
    } catch (e) { }

    if (!snapshot) {
      snapshot = { fullText, anamnesis, exploracion, actuacion, date: getChileYMD(), view: currentView };
    } else {
      snapshot.anamnesis = anamnesis;
      snapshot.exploracion = exploracion;
      snapshot.actuacion = actuacion;
    }

    const category = getPrestacionCategory(currentView);
    const fechaCreacion = getChileDateTime();
    const targetId = (options?.isOverwrite && options?.id)
      ? options.id
      : (options?.id && !options?.isOverwrite ? undefined : options?.id);

    const savedPatient = patientStore.savePatient({
      id: targetId,
      rut: cleanRut,
      nombre: uppercaseNombre,
      fechaCreacion: fechaCreacion,
      fechaUltimaAtencion: fechaCreacion,
      tipoFicha: fichaTitle,
      ultimaPrestacion: fichaTitle,
      anamnesis,
      exploracion,
      actuacion,
      anamnesisGeneral: fullText,
      formDataSnapshot: snapshot,
      prestacionCategory: category,
    });

    await patientStore.uploadToCloud(savedPatient);

    alert(`¡Registro guardado exitosamente en Firebase!\n\nID: ${savedPatient.id}\nPaciente: ${uppercaseNombre}\nRUT: ${cleanRut}\nFecha: ${savedPatient.fechaCreacion}\n\nVisible en "Mis Pacientes" para versión de Escritorio y Móvil.`);
  }, [currentView, extractFichaThreeBlocks, getCombinedFichaText]);

  const handleOpenSaveCloudModal = useCallback(() => {
    let preNombre = '';
    let preRut = '';
    const container = document.querySelector('.mobile-ficha-container') || document.querySelector('main');
    if (container) {
      const rutInput = container.querySelector('input[name*="rut" i], input[id*="rut" i], input[placeholder*="rut" i]') as HTMLInputElement;
      const nombreInput = container.querySelector('input[name*="nombre" i], input[id*="nombre" i], input[placeholder*="nombre" i], input[name*="paciente" i]') as HTMLInputElement;
      if (rutInput && rutInput.value) preRut = rutInput.value.trim();
      if (nombreInput && nombreInput.value) preNombre = nombreInput.value.trim();
    }
    const { anamnesis, exploracion, actuacion } = extractFichaThreeBlocks();
    setInitialPatientData({
      nombre: preNombre,
      rut: preRut,
      anamnesis,
      exploracion,
      actuacion,
    });
    setIsSaveCloudModalOpen(true);
  }, [extractFichaThreeBlocks]);

  const handleMobileClearForm = useCallback(() => {
    if (!window.confirm('¿Estás seguro de que deseas borrar todo el contenido de la ficha? Esta acción no se puede deshacer.')) {
      return;
    }

    const container = document.querySelector('.mobile-ficha-container');
    if (container) {
      const internalBtn = container.querySelector('#btn-borrar-todo-right, button[title*="Restablecer" i]') as HTMLButtonElement;
      if (internalBtn) {
        internalBtn.click();
      }
    }

    const keys = [
      `local_${currentView}`,
      `local_${currentView.charAt(0).toUpperCase() + currentView.slice(1)}`,
      `local_${currentView.toLowerCase()}`,
    ];
    keys.forEach(k => {
      try {
        localStorage.removeItem(k);
      } catch (e) { }
    });

    if (container) {
      const form = container.querySelector('form') as HTMLFormElement;
      if (form) {
        form.reset();
      }
      const inputs = Array.from(container.querySelectorAll('input:not([type="checkbox"]):not([type="radio"]), textarea')) as (HTMLInputElement | HTMLTextAreaElement)[];
      inputs.forEach(inp => {
        inp.value = '';
        inp.dispatchEvent(new Event('input', { bubbles: true }));
        inp.dispatchEvent(new Event('change', { bubbles: true }));
      });
      const cbs = Array.from(container.querySelectorAll('input[type="checkbox"], input[type="radio"]')) as HTMLInputElement[];
      cbs.forEach(cb => {
        cb.checked = false;
        cb.dispatchEvent(new Event('change', { bubbles: true }));
      });
    }

    const viewToReset = currentView;
    navigateTo('fichas');
    setTimeout(() => {
      navigateTo(viewToReset);
    }, 40);
  }, [currentView, navigateTo]);
  const renderView = () => {
    if (!isAuthenticated || !loggedInUser) {
      return <LoginForm onLoginSuccess={handleLoginSuccess} users={users} />;
    }

    switch (currentView) {
      case 'menu':
      case 'dashboard':
        if (isPhone) {
          return (
            <div className="flex flex-col w-full h-full overflow-y-auto">
              <MainMenuDashboard
                loggedInUser={loggedInUser}
                onSelectMenuItem={navigateTo}
                onCallScheduleData={onCallScheduleData}
                specialEventsData={specialEventsData}
                dynamicEvents={dynamicEvents}
                onOpenRem={() => setIsRemOpen(true)}
                onOpenProfileModal={() => setIsUserProfileModalOpen(true)}
                onLogout={handleLogout}
              />
            </div>
          );
        }
        return (
          <div className="flex flex-col w-full h-full overflow-visible">
            <DashboardView
              loggedInUser={loggedInUser}
              computerBox={computerBox}
              computerSector={computerSector}
              profilePictureUrl={profilePictureUrl}
              profileName={profileName}
              onCallScheduleData={onCallScheduleData}
              specialEventsData={specialEventsData}
              dynamicEvents={dynamicEvents}
              onSelectView={navigateTo}
            />
          </div>
        );

      case 'constanciaAtencion':
        return <ConstanciaAtencionForm onBackToMenu={() => navigateTo('menu')} loggedInUser={loggedInUser} />;
      case 'ordenExamenRadiologico':
        return <OrdenExamenRadiologicoForm onBackToMenu={() => navigateTo('menu')} loggedInUser={loggedInUser} />;
      case 'certificadoEscolar':
        return <CertificadoEscolarForm onBackToMenu={() => navigateTo('menu')} loggedInUser={loggedInUser} />;
      case 'derivacionesPscv':
        return <DerivacionesPscvForm onBackToMenu={() => navigateTo('menu')} loggedInUser={loggedInUser} />;
      case 'ordenLaboratorio':
        return <OrdenLaboratorioForm onBackToMenu={() => navigateTo('menu')} loggedInUser={loggedInUser} />;
      case 'recetaMedica':
        return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 w-full items-start">
            {renderLeftColumn(false)}
            <div className="lg:col-span-9">
              <RecetaMedicaForm onBackToMenu={() => navigateTo('menu')} loggedInUser={loggedInUser} />
            </div>
          </div>
        );
      case 'certificadoMedico':
        return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 w-full items-start">
            {renderLeftColumn(false)}
            <div className="lg:col-span-9">
              <CertificadoMedicoForm onBackToMenu={() => navigateTo('menu')} loggedInUser={loggedInUser} />
            </div>
          </div>
        );

      // Clinical Records
      case 'fichaControlHipotiroidismo':
        return <FichaControlHipotiroidismo onBackToMenu={() => navigateTo('menu')} loggedInUser={loggedInUser} />;
      case 'fichaPreingresoEcicep':
        return (
          <div className="w-full">
            <FichaPreingresoEcicep
              onBackToMenu={() => navigateTo('menu')}
              loggedInUser={loggedInUser}
              actionsRef={preingresoActionsRef}
              fechaIngresoProp={preingresoFecha}
              onFechaIngresoChange={setPreingresoFecha}
            />
          </div>
        );
      case 'fichaIngresoPadds':
        return (
          <div className="w-full">
            <FichaIngresoPadds
              onBackToMenu={() => navigateTo('menu')}
              loggedInUser={loggedInUser}
              actionsRef={ingresoActionsRef}
              fechaIngresoProp={ingresoFecha}
              onFechaIngresoChange={setIngresoFecha}
              patientData={activePatient}
            />
          </div>
        );
      case 'fichaControlPadds':
        return (
          <div className="w-full">
            <FichaControlPadds
              onBackToMenu={() => navigateTo('menu')}
              loggedInUser={loggedInUser}
              actionsRef={controlEcicepActionsRef}
              fechaControlProp={controlEcicepFecha}
              onFechaControlChange={setControlEcicepFecha}
              patientData={activePatient}
            />
          </div>
        );
      case 'fichaIngresoEcicep':
        return (
          <div className="w-full">
            <FichaIngresoEcicep
              onBackToMenu={() => navigateTo('menu')}
              loggedInUser={loggedInUser}
              actionsRef={ingresoActionsRef}
              fechaIngresoProp={ingresoFecha}
              onFechaIngresoChange={setIngresoFecha}
              patientData={activePatient}
            />
          </div>
        );
      case 'fichaControlEcicepNuevo':
        return (
          <div className="w-full">
            <FichaControlEcicepNuevo
              onBackToMenu={() => navigateTo('menu')}
              loggedInUser={loggedInUser}
              actionsRef={controlEcicepActionsRef}
              fechaControlProp={controlEcicepFecha}
              onFechaControlChange={setControlEcicepFecha}
            />
          </div>
        );
      case 'fichaSeguimientoEcicep':
        return (
          <div className="w-full">
            <FichaSeguimientoEcicep
              onBackToMenu={() => navigateTo('menu')}
              loggedInUser={loggedInUser}
              actionsRef={seguimientoEcicepActionsRef}
              fechaSeguimientoProp={seguimientoEcicepFecha}
              onFechaSeguimientoChange={setSeguimientoEcicepFecha}
              fechaUltimoControlProp={seguimientoEcicepUltimoFecha}
              onFechaUltimoControlChange={setSeguimientoEcicepUltimoFecha}
            />
          </div>
        );
      case 'fichaControlSalaEra':
        return (
          <div className="w-full">
            <FichaControlSalaEra onBackToMenu={() => navigateTo('menu')} loggedInUser={loggedInUser} actionsRef={salaEraActionsRef} />
          </div>
        );
      case 'fichaControlSalaIra':
        return (
          <div className="w-full">
            <FichaControlSalaIra onBackToMenu={() => navigateTo('menu')} loggedInUser={loggedInUser} />
          </div>
        );
      case 'fichaControlNinoSano':
        return <FichaControlNinoSano onBackToMenu={() => navigateTo('menu')} loggedInUser={loggedInUser} />;
      case 'fichaControlCardiovascular':
        return <FichaControlCardiovascular onBackToMenu={() => navigateTo('menu')} loggedInUser={loggedInUser} />;
      case 'fichaControlAdultoMayor':
        return <FichaControlAdultoMayor onBackToMenu={() => navigateTo('menu')} loggedInUser={loggedInUser} />;
      case 'fichaControlNinoSanoRN':
        return <div className="w-full"><FichaControlNinoSanoRN onBackToMenu={() => navigateTo('menu')} loggedInUser={loggedInUser} /></div>;
      case 'fichaControlNinoSano1Mes':
        return <div className="w-full"><FichaControlNinoSano1Mes onBackToMenu={() => navigateTo('menu')} loggedInUser={loggedInUser} /></div>;
      case 'fichaControlNinoSano2Meses':
        return <div className="w-full"><FichaControlNinoSano2Meses onBackToMenu={() => navigateTo('menu')} loggedInUser={loggedInUser} /></div>;
      case 'fichaControlNinoSano3Mes':
        return <div className="w-full"><FichaControlNinoSano3Mes onBackToMenu={() => navigateTo('menu')} loggedInUser={loggedInUser} /></div>;
      case 'fichaControlNinoSano4Meses':
        return <div className="w-full"><FichaControlNinoSano4Meses onBackToMenu={() => navigateTo('menu')} loggedInUser={loggedInUser} /></div>;
      case 'consultaNutricional5Meses':
        return <div className="w-full"><ConsultaNutricional5Meses onBackToMenu={() => navigateTo('menu')} loggedInUser={loggedInUser} /></div>;
      case 'fichaControlNinoSano6Meses':
        return <div className="w-full"><FichaControlNinoSano6Meses onBackToMenu={() => navigateTo('menu')} loggedInUser={loggedInUser} /></div>;
      case 'fichaControlNinoSano8Meses':
        return <div className="w-full"><FichaControlNinoSano8Meses onBackToMenu={() => navigateTo('menu')} loggedInUser={loggedInUser} /></div>;
      case 'fichaControlNinoSano12Meses':
        return <div className="w-full"><FichaControlNinoSano12Meses onBackToMenu={() => navigateTo('menu')} loggedInUser={loggedInUser} /></div>;
      case 'fichaControlNinoSano18Meses':
        return <div className="w-full"><FichaControlNinoSano18Meses onBackToMenu={() => navigateTo('menu')} loggedInUser={loggedInUser} /></div>;
      case 'fichaControlNinoSano2Anos':
        return <div className="w-full"><FichaControlNinoSano2Anos onBackToMenu={() => navigateTo('menu')} loggedInUser={loggedInUser} /></div>;
      case 'fichaControlNinoSano3Anos':
        return <div className="w-full"><FichaControlNinoSano3Anos onBackToMenu={() => navigateTo('menu')} loggedInUser={loggedInUser} /></div>;
      case 'consultaNutricional3Anos6Meses':
        return <div className="w-full"><ConsultaNutricional3Anos6Meses onBackToMenu={() => navigateTo('menu')} loggedInUser={loggedInUser} /></div>;
      case 'fichaControlNinoSano4Anos':
        return <div className="w-full"><FichaControlNinoSano4Anos onBackToMenu={() => navigateTo('menu')} loggedInUser={loggedInUser} /></div>;
      case 'fichaControlNinoSano5Anos':
        return <div className="w-full"><FichaControlNinoSano5Anos onBackToMenu={() => navigateTo('menu')} loggedInUser={loggedInUser} /></div>;
      case 'fichaControlNinoSano6Anos':
        return <div className="w-full"><FichaControlNinoSano6Anos onBackToMenu={() => navigateTo('menu')} loggedInUser={loggedInUser} /></div>;
      case 'fichaControlNinoSano7Anos':
        return <div className="w-full"><FichaControlNinoSano7Anos onBackToMenu={() => navigateTo('menu')} loggedInUser={loggedInUser} /></div>;
      case 'fichaControlNinoSano8Anos':
        return <div className="w-full"><FichaControlNinoSano8Anos onBackToMenu={() => navigateTo('menu')} loggedInUser={loggedInUser} /></div>;
      case 'fichaControlNinoSano9Anos':
        return <div className="w-full"><FichaControlNinoSano9Anos onBackToMenu={() => navigateTo('menu')} loggedInUser={loggedInUser} /></div>;
      case 'fichaMorbilidad':
        return <FichaMorbilidad onBackToMenu={() => navigateTo('menu')} loggedInUser={loggedInUser} />;
      case 'fichaControlPscv':
        return (
          <div className="w-full">
            <FichaControlPscv
              onBackToMenu={() => navigateTo('menu')}
              loggedInUser={loggedInUser}
              tipoControl={pscvTipo}
              fechaControl={pscvFecha}
              onTipoControlChange={setPscvTipo}
              onFechaControlChange={setPscvFecha}
              actionsRef={pscvActionsRef}
            />
          </div>
        );
      case 'fichaIngresoSm':
        return (
          <div className="w-full">
            <FichaIngresoSm onBackToMenu={() => navigateTo('menu')} loggedInUser={loggedInUser} />
          </div>
        );
      case 'fichaControlSm':
        return (
          <div className="w-full">
            <FichaControlSm onBackToMenu={() => navigateTo('menu')} loggedInUser={loggedInUser} actionsRef={controlSmActionsRef} />
          </div>
        );
      case 'fichaConsultaPasmi':
        return (
          <div className="w-full">
            <FichaConsultaPasmi
              onBackToMenu={() => navigateTo('menu')}
              loggedInUser={loggedInUser}
              actionsRef={pasmiActionsRef}
            />
          </div>
        );
      case 'fichaConsultoria':
        return <FichaConsultoria onBackToMenu={() => navigateTo('menu')} loggedInUser={loggedInUser} />;
      case 'fichaControlEpilepsia':
        return <FichaControlEpilepsia onBackToMenu={() => navigateTo('menu')} loggedInUser={loggedInUser} />;
      case 'fichaControlArtrosis':
        return <FichaControlArtrosis onBackToMenu={() => navigateTo('menu')} loggedInUser={loggedInUser} />;
      case 'fichaFondoOjo':
        return <FichaFondoOjo onBackToMenu={() => navigateTo('menu')} loggedInUser={loggedInUser} />;
      case 'fichaGrupalDiabetes':
        return <FichaGrupalDiabetes onBackToMenu={() => navigateTo('menu')} loggedInUser={loggedInUser} />;
      case 'ingresoDemencias':
        return <IngresoDemenciasForm onBackToMenu={() => navigateTo('menu')} loggedInUser={loggedInUser} />;
      case 'fichaControlDemencias':
        return <FichaControlDemencias onBackToMenu={() => navigateTo('menu')} loggedInUser={loggedInUser} />;
      case 'fichaVisitaDomiciliaria':
        return (
          <div className="w-full h-auto lg:h-full flex flex-col lg:min-h-0 lg:overflow-hidden">
            <FichaVisitaDomiciliaria onBackToMenu={() => navigateTo('menu')} loggedInUser={loggedInUser} />
          </div>
        );

      // Main Menu Sections
      case 'grupalDiabetesManager':
        return <GrupalDiabetesManager onBackToMenu={() => navigateTo('menu')} loggedInUser={loggedInUser} />;
      case 'fichaFirmarGes':
        return (
          <div className="w-full">
            <FichaFirmarGes loggedInUser={loggedInUser} onClose={() => navigateTo('menu')} />
          </div>
        );
      case 'arsenalFarmacologico':
        return <ArsenalFarmacologicoScreen onBackToMenu={() => navigateTo('menu')} />;
      case 'buscadorExamenesLab':
        return <BuscadorExamenesLab onBackToMenu={() => navigateTo('menu')} />;
      case 'bitacora':
        return (
          <Bitacora
            onBackToMenu={() => navigateTo('menu')}
            loggedInUser={loggedInUser}
            onNavigate={(view) => navigateTo(view)}
            onOpenNotes={() => setIsNotesOpen(true)}
          />
        );
      case 'ajustes':
        return (
          <AppSettingsView
            onBack={() => navigateTo('menu')}
            loggedInUser={loggedInUser}
            computerBox={computerBox}
            setComputerBox={setComputerBox}
            computerSector={computerSector}
            setComputerSector={setComputerSector}
            onOpenUserProfile={() => setIsUserProfileModalOpen(true)}
            onLogout={handleLogout}
            appVersion={APP_VERSION}
          />
        );
      case 'misPacientes':
        return <MisPacientes onSelectMenuItem={(view, patientData) => navigateTo(view, patientData)} loggedInUser={loggedInUser} />;
      case 'comunidad':
        return <ComunidadView loggedInUser={loggedInUser} onBackToMenu={() => navigateTo('menu')} />;
      case 'sapu':
        return <SapuMenu onBackToMenu={() => navigateTo('menu')} loggedInUser={loggedInUser} />;
      case 'fichas':
        return (
          <FichasCatalog
            onSelectFicha={(view) => navigateTo(view)}
            onBack={() => navigateTo('menu')}
            onRegisterBackHandler={(fn) => { fichasCatalogBackRef.current = fn; }}
          />
        );
      case 'chat':
        return (
          <div className="w-full h-full flex flex-col flex-1 min-h-[500px] bg-[#E3EFFE] dark:bg-[#16161E]">
            <ChatLocal
              isDedicatedTab={true}
              loggedInUser={loggedInUser!}
              computerBox={computerBox}
              computerSector={computerSector}
              isLowResources={lowResources}
              onViewSocialProfile={handleViewUserProfile}
              onOpenMyProfile={() => setIsUserProfileModalOpen(true)}
              isDriveOpen={isDriveOpen}
              setIsDriveOpen={setIsDriveOpen}
              isCalcOpen={isCalcOpen}
              setIsCalcOpen={setIsCalcOpen}
              isNotesOpen={isNotesOpen}
              setIsNotesOpen={setIsNotesOpen}
            />
          </div>
        );

      // Calculators
      case 'calculoLeches':
        return <CalculoLechesForm onBackToMenu={() => navigateTo('menu')} />;
      case 'curvasCrecimiento':
        return <CurvasCrecimiento onBackToMenu={() => navigateTo('menu')} />;
      case 'dosisPediatria':
        return <DosisPediatria onBackToMenu={() => navigateTo('menu')} />;
      case 'tablaComposicionAlimentos':
        return <TablaComposicionAlimentos onBackToMenu={() => navigateTo('menu')} />;
      case 'hojaDiariaRem':
        return <UnderConstruction certificateType="hojaDiariaRem" onBackToMenu={() => navigateTo('menu')} />;
      default:
        return <UnderConstruction certificateType={currentView} onBackToMenu={() => navigateTo('menu')} />;
    }
  };

  let globalAnimationClass = '';
  if (animationState === 'fading-out') {
    globalAnimationClass = 'fade-out-active';
  } else if (animationState === 'fading-in') {
    globalAnimationClass = 'fade-in-active';
  } else if (animationState === 'invisible') {
    globalAnimationClass = 'opacity-0';
  }

  const isFullScreenTab = currentView === 'chat';

  const renderMainContent = () => {
    const isLockedView = currentView === 'menu' || currentView === 'dashboard' || currentView.startsWith('ficha') || currentView === 'sapu' || currentView === 'comunidad' || isFullScreenTab;
    const isChat = currentView === 'chat';
    return (
      <main
        key={currentView}
        className={isFullScreenTab
          ? `w-full h-full flex-1 min-h-0 flex flex-col p-0 overflow-hidden ${globalAnimationClass}`
          : isLockedView
            ? `container mx-auto p-1 sm:p-4 flex-grow flex flex-col h-auto lg:h-[calc(100vh-48px)] overflow-visible lg:overflow-hidden ${globalAnimationClass}`
            : `container mx-auto p-2 sm:p-3 md:p-4 flex-grow ${globalAnimationClass}`}
      >
        <ErrorBoundary fallbackTitle="Error al cargar la vista actual">
          <Suspense fallback={
            <div className="flex items-center justify-center p-12 text-slate-500 text-sm font-medium gap-2">
              <div className="w-4 h-4 border-2 border-sky-600 border-t-transparent rounded-full animate-spin" />
              <span>Cargando módulo...</span>
            </div>
          }>
            {isClinicalRecord(currentView) ? (
              <div className="w-full mobile-ficha-container">
                {renderView()}
              </div>
            ) : (
              renderView()
            )}
          </Suspense>
        </ErrorBoundary>
      </main>
    );
  };

  return (
    <ErrorBoundary fallbackTitle="Se produjo un error en la aplicación">
      <div className="h-[100dvh] max-h-[100dvh] w-full overflow-hidden bg-slate-100 dark:bg-[#16161E] font-sans flex flex-col">
        <header className="bg-gradient-to-r from-sky-600 to-sky-700 shadow-md text-white sticky top-0 z-50 select-none">
          {isDesktopFrameless && !isWindowMaximized && (
            <>
              <div onMouseDown={handleStartWindowResize('top')} className="fixed top-0 left-2 right-2 h-[5px] cursor-ns-resize z-[9998]" />
              <div onMouseDown={handleStartWindowResize('top-left')} className="fixed top-0 left-0 w-2.5 h-2.5 cursor-nwse-resize z-[9999]" />
              <div onMouseDown={handleStartWindowResize('top-right')} className="fixed top-0 right-0 w-2.5 h-2.5 cursor-nesw-resize z-[9999]" />
            </>
          )}
          <div className={`w-full pl-3 sm:pl-5 ${isDesktopFrameless ? 'pr-0' : 'pr-3 sm:pr-6'} h-12 flex justify-between items-center gap-x-2 sm:gap-x-3`}>
            <div className="flex items-center flex-shrink-0 min-w-0">
              {/* Hamburger button on mobile (LEFT side) */}
              {isAuthenticated && loggedInUser && (
                <button
                  onClick={() => setIsMobileDrawerOpen(prev => !prev)}
                  className="md:hidden mr-1.5 p-1 rounded-lg text-white hover:bg-white/20 transition-colors cursor-pointer shrink-0"
                  title="Abrir menú"
                >
                  <Menu className="w-6 h-6" />
                </button>
              )}
              <div
                className="flex items-center min-w-0 cursor-default"
                onMouseDown={isDesktopFrameless ? handleStartWindowDrag : undefined}
                onDoubleClick={isDesktopFrameless ? handleToggleMaximizeWindow : undefined}
              >
                <svg className="w-6 h-6 mr-2 text-white shrink-0" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="currentColor">
                  <rect x="30" y="10" width="40" height="80" rx="5" />
                  <rect x="10" y="30" width="80" height="40" rx="5" />
                </svg>
                <h1
                  className={`text-sm sm:text-base font-bold tracking-tight truncate ${globalAnimationClass}`}
                  style={{ fontFamily: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' }}
                >
                  {(() => {
                    const fullTitle = currentView === 'chat'
                      ? 'PORTAL MÉDICO: CHAT'
                      : currentView === 'fichaControlPadds'
                        ? 'PORTAL MÉDICO: CONTROL PADDS'
                        : currentView === 'fichaIngresoPadds'
                          ? 'PORTAL MÉDICO: FICHA INGRESO PADDS'
                          : currentView === 'fichaIngresoEcicep'
                            ? 'PORTAL MÉDICO: FICHA INGRESO ECICEP'
                            : currentView === 'fichaIngresoSm'
                              ? 'PORTAL MÉDICO: INGRESO SALUD MENTAL'
                              : currentView === 'fichaConsultaPasmi'
                                ? 'PORTAL MÉDICO: FICHA CONSULTA PASMI'
                                : currentView === 'fichaPreingresoEcicep'
                                  ? 'PORTAL MÉDICO: FICHA PREINGRESO ECICEP'
                                  : currentView === 'fichaSeguimientoEcicep'
                                    ? 'PORTAL MÉDICO: FICHA SEGUIMIENTO ECICEP'
                                    : currentView === 'fichaControlEcicepNuevo'
                                      ? 'PORTAL MÉDICO: CONTROL ECICEP'
                                      : currentView === 'fichaControlPscv'
                                        ? 'PORTAL MÉDICO: FICHA CONTROL CRÓNICO'
                                        : currentView === 'fichaControlSm'
                                          ? 'PORTAL MÉDICO: CONTROL DE SALUD MENTAL'
                                          : currentView === 'fichaVisitaDomiciliaria'
                                            ? 'PORTAL MÉDICO: EQUIPO DE CABECERA'
                                            : currentView === 'fichaControlSalaIra' || currentView === 'fichaControlSalaEra'
                                              ? 'PORTAL MÉDICO: CONTROL SALA IRA/ERA'
                                              : currentView === 'fichaControlNinoSano1Mes'
                                                ? 'PORTAL MÉDICO: CONTROL NIÑO SANO 1° MES'
                                                : currentView === 'fichaControlNinoSano3Mes'
                                                  ? 'PORTAL MÉDICO: CONTROL NIÑO SANO 3° MES'
                                                  : currentView === 'fichaControlNinoSano6Anos'
                                                    ? 'PORTAL MÉDICO: CONTROL DE SALUD INFANTIL – 6 AÑOS'
                                                    : currentView === 'arsenalFarmacologico'
                                                      ? 'PORTAL MÉDICO: ARSENAL FARMACOLÓGICO APS'
                                                      : currentView === 'ordenLaboratorio'
                                                        ? 'PORTAL MÉDICO: SOLICITUD DE EXÁMENES'
                                                        : currentView === 'certificadoMedico'
                                                          ? 'PORTAL MÉDICO: GENERAR CERTIFICADO MÉDICO'
                                                          : currentView === 'recetaMedica'
                                                            ? 'PORTAL MÉDICO: GENERAR RECETA MÉDICA'
                                                            : currentView === 'fichaFirmarGes'
                                                              ? 'PORTAL MÉDICO: FIRMAR GES'
                                                              : currentView === 'sapu'
                                                                ? 'PORTAL MÉDICO: PORTAL CLÍNICO SAPU'
                                                                : currentView === 'fichas'
                                                                  ? 'PORTAL MÉDICO: FICHAS CLÍNICAS'
                                                                  : currentView === 'chat'
                                                                    ? 'PORTAL MÉDICO: CHAT'
                                                                    : currentView === 'ajustes'
                                                                      ? 'PORTAL MÉDICO: AJUSTES'
                                                                      : currentView === 'bitacora'
                                                                        ? 'PORTAL MÉDICO: BITÁCORA'
                                                                        : 'PORTAL MÉDICO';

                    if (fullTitle.startsWith('PORTAL MÉDICO: ')) {
                      const shortTitle = fullTitle.replace('PORTAL MÉDICO: ', '');
                      return (
                        <>
                          <span className="hidden md:inline">PORTAL MÉDICO: </span>
                          <span>{shortTitle}</span>
                        </>
                      );
                    }
                    return fullTitle;
                  })()}
                </h1>
              </div>

              {/* Menú Ayuda en la barra azul */}
              <div className="hidden md:flex items-center gap-1 ml-4 relative" ref={menuDropdownRef}>
                {/* Ayuda */}
                <div className="relative">
                  <button
                    onClick={() => setActiveMenu(activeMenu === 'ayuda' ? null : 'ayuda')}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${activeMenu === 'ayuda' ? 'bg-white/20 text-white' : 'text-sky-100 hover:bg-white/10 hover:text-white'}`}
                  >
                    Ayuda
                  </button>
                  {activeMenu === 'ayuda' && (
                    <div className="absolute left-0 mt-1 w-64 bg-white rounded-lg shadow-xl border border-slate-200 py-1 text-slate-700 z-50 text-xs animate-fadeIn">
                      <button
                        onClick={() => { setActiveMenu(null); checkAppUpdates(true); }}
                        className="w-full text-left px-4 py-2 hover:bg-slate-100 flex items-center justify-between font-medium text-sky-700 cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <svg className="w-4 h-4 text-sky-600" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>
                          Buscar actualizaciones...
                        </span>
                      </button>
                      <hr className="my-1 border-slate-150" />
                      <a
                        href="mailto:portalmedico.aps@gmail.com"
                        onClick={() => setActiveMenu(null)}
                        className="w-full text-left px-4 py-2 hover:bg-slate-100 flex items-center gap-2 font-medium text-slate-700 cursor-pointer"
                      >
                        <svg className="w-4 h-4 text-slate-500" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg>
                        Contactar a Soporte
                      </a>
                      <button
                        onClick={handleOpenVersionsModal}
                        className="w-full text-left px-4 py-2 hover:bg-slate-100 flex items-center gap-2 font-medium text-slate-700 cursor-pointer"
                      >
                        <svg className="w-4 h-4 text-slate-500" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></svg>
                        Verificar versiones
                      </button>
                      <button
                        onClick={() => { setActiveMenu(null); setIsAboutModalOpen(true); }}
                        className="w-full text-left px-4 py-2 hover:bg-slate-100 flex items-center gap-2 font-medium text-slate-700 cursor-pointer"
                      >
                        <svg className="w-4 h-4 text-slate-500" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                        Acerca de PORTAL MÉDICO
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
            {/* Flexible draggable titlebar spacer (native Win32 drag for Snap Layouts & Aero Snap) */}
            <div
              className="flex-1 h-full min-w-[20px] cursor-default"
              onMouseDown={isDesktopFrameless ? handleStartWindowDrag : undefined}
              onDoubleClick={isDesktopFrameless ? handleToggleMaximizeWindow : undefined}
            />
            {/* Desktop Zoom & Action Shortcuts */}
            <div className="hidden md:flex items-center gap-2">
              {/* Controles de Zoom */}
              <div className="flex items-center bg-sky-900/40 hover:bg-sky-900/60 border border-sky-400/30 rounded-lg p-0.5 shadow-inner transition-colors mr-1">
                <button
                  onClick={() => setZoomLevel(prev => Math.max(prev - 10, 70))}
                  disabled={zoomLevel <= 70}
                  title="Alejar (Disminuir Zoom)"
                  className="w-7 h-7 flex items-center justify-center rounded-md hover:bg-white/20 active:scale-95 disabled:opacity-30 disabled:hover:bg-transparent transition-all cursor-pointer"
                >
                  <svg className="w-3.5 h-3.5 text-white" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607zM13 10H7" />
                  </svg>
                </button>
                <button
                  onClick={() => setZoomLevel(100)}
                  title="Restablecer Zoom (100%)"
                  className="px-1.5 h-7 flex items-center justify-center rounded-md hover:bg-white/20 text-xs font-mono font-bold tracking-tighter transition-all cursor-pointer text-sky-100 hover:text-white"
                >
                  {zoomLevel}%
                </button>
                <button
                  onClick={() => setZoomLevel(prev => Math.min(prev + 10, 150))}
                  disabled={zoomLevel >= 150}
                  title="Acercar (Aumentar Zoom)"
                  className="w-7 h-7 flex items-center justify-center rounded-md hover:bg-white/20 active:scale-95 disabled:opacity-30 disabled:hover:bg-transparent transition-all cursor-pointer"
                >
                  <svg className="w-3.5 h-3.5 text-white" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607zM10 7v6m3-3H7" />
                  </svg>
                </button>
              </div>

              {/* Alternar Modo Claro / Modo Oscuro */}
              <button
                onClick={toggleTheme}
                title={isDarkMode ? "Cambiar a Modo Claro" : "Cambiar a Modo Oscuro"}
                className="w-8 h-8 rounded-lg flex items-center justify-center transition-all cursor-pointer active:scale-95 text-white bg-sky-900/40 hover:bg-sky-900/60 border border-sky-400/30 shadow-inner mr-1"
              >
                {isDarkMode ? (
                  /* Sol para alternar a modo claro */
                  <svg className="w-4 h-4 text-amber-300 hover:text-amber-200 transition-colors" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <circle cx="12" cy="12" r="4" fill="currentColor" fillOpacity="0.25" stroke="currentColor" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41m14.14-14.14l-1.41 1.41" />
                  </svg>
                ) : (
                  /* Luna para alternar a modo oscuro */
                  <svg className="w-4 h-4 text-sky-100 hover:text-white transition-colors" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
                  </svg>
                )}
              </button>

              {isAuthenticated && loggedInUser && (
                <>
                  {/* Certificado Médico / Documentos (Certificado, Laboratorio, Imágenes, Receta) */}
                  <button
                    onClick={() => toggleWindow('certificado')}
                    title="Certificado Médico / Documentos"
                    className="relative w-10 h-10 rounded-full text-white hover:text-white/85 hover:bg-white/10 transition-colors duration-150 cursor-pointer flex items-center justify-center shrink-0"
                  >
                    <svg className="w-[22px] h-[22px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                      <polyline points="14 2 14 8 20 8" />
                      <line x1="16" y1="13" x2="8" y2="13" />
                      <line x1="16" y1="17" x2="8" y2="17" />
                    </svg>
                  </button>

                  {/* Firmar GES */}
                  <button
                    onClick={() => toggleWindow('ges')}
                    title="Firmar GES"
                    className="relative w-10 h-10 rounded-full text-white hover:text-white/85 hover:bg-white/10 transition-colors duration-150 cursor-pointer flex items-center justify-center shrink-0"
                  >
                    <span className="text-[17px] font-black tracking-tighter leading-none select-none flex items-center justify-center h-[22px] font-sans">
                      GES
                    </span>
                  </button>

                  {/* Calculadora */}
                  <button
                    onClick={() => toggleWindow('calc')}
                    title="Calculadora"
                    className="relative w-10 h-10 rounded-full text-white hover:text-white/85 hover:bg-white/10 transition-colors duration-150 cursor-pointer flex items-center justify-center shrink-0"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className="w-[22px] h-[22px]" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="4" y="2" width="16" height="20" rx="2" />
                      <line x1="7" y1="6" x2="17" y2="6" stroke="currentColor" strokeWidth="2.5" />
                      <line x1="7" y1="10" x2="17" y2="10" stroke="currentColor" strokeWidth="2.5" />
                      <path d="M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01" strokeWidth="3" />
                    </svg>
                  </button>

                  {/* Google Drive */}
                  <button
                    onClick={() => {
                      openGoogleDriveMacroFloating();
                    }}
                    title="Google Drive Macro"
                    className="relative w-10 h-10 rounded-full text-white hover:text-white/85 hover:bg-white/10 transition-colors duration-150 cursor-pointer flex items-center justify-center shrink-0"
                  >
                    <GoogleDriveWhiteIcon className="w-[22px] h-[22px]" />
                  </button>

                  {/* Exámenes CYB (menú plegable desprendido de la barra azul) */}
                  <div className="relative shrink-0" ref={cybDropdownRef}>
                    <button
                      type="button"
                      onClick={handleOpenCybModal}
                      title="Revisar exámenes en CYB Servicios Médicos"
                      className={`relative w-10 h-10 rounded-full text-white hover:text-white/85 transition-colors duration-150 cursor-pointer flex items-center justify-center shrink-0 ${isCybModalOpen ? 'bg-white/20' : 'hover:bg-white/10'
                        }`}
                    >
                      <span className="text-[17px] font-black tracking-tighter leading-none select-none flex items-center justify-center h-[22px] font-sans">
                        CYB
                      </span>
                    </button>
                    {isCybModalOpen && (
                      <form
                        onSubmit={handleSubmitCybSearch}
                        className="absolute right-0 top-full mt-1.5 w-60 bg-white dark:bg-[#1A1B26] border border-sky-200 dark:border-[#2E303E] rounded-xl shadow-xl p-2.5 z-[9999]"
                      >
                        <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                          RUT paciente (12345678-9)
                        </label>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            autoFocus
                            value={cybRutInput}
                            onChange={(e) => {
                              const cleaned = e.target.value.replace(/[^0-9kK-]/g, '').toUpperCase();
                              setCybRutInput(cleaned);
                              if (cybError) setCybError(null);
                            }}
                            onBlur={() => {
                              if (cybRutInput.trim()) setCybRutInput(formatRutForCyb(cybRutInput));
                            }}
                            placeholder="12345678-9"
                            className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono bg-slate-50 dark:bg-[#161722] border border-slate-300 dark:border-[#2E303E] focus:border-sky-500 rounded-lg outline-none text-slate-900 dark:text-white"
                          />
                          <button
                            type="submit"
                            className="px-2.5 py-1.5 rounded-lg text-xs font-bold text-white bg-sky-600 hover:bg-sky-700 transition-colors cursor-pointer shrink-0"
                          >
                            Ir
                          </button>
                        </div>
                        {cybError && (
                          <p className="mt-1 text-[10.5px] font-semibold text-rose-600 dark:text-rose-400">{cybError}</p>
                        )}
                      </form>
                    )}
                  </div>

                  {/* Pautas Alimentarias */}
                  <button
                    onClick={() => toggleWindow('pautasAlimentarias')}
                    title="Pautas alimentarias"
                    className="relative w-10 h-10 rounded-full text-white hover:text-white/85 hover:bg-white/10 transition-colors duration-150 cursor-pointer flex items-center justify-center shrink-0"
                  >
                    <Drumstick className="w-[22px] h-[22px]" strokeWidth={2.2} />
                  </button>
                </>
              )}
            </div>

            {/* Alternar Modo Claro / Modo Oscuro en Dispositivos Móviles */}
            <div className="flex md:hidden items-center">
              <button
                onClick={toggleTheme}
                title={isDarkMode ? "Cambiar a Modo Claro" : "Cambiar a Modo Oscuro"}
                className="w-8 h-8 rounded-lg flex items-center justify-center transition-all cursor-pointer active:scale-95 text-white bg-sky-900/40 hover:bg-sky-900/60 border border-sky-400/30 shadow-inner"
              >
                {isDarkMode ? (
                  <svg className="w-4 h-4 text-amber-300 hover:text-amber-200 transition-colors" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <circle cx="12" cy="12" r="4" fill="currentColor" fillOpacity="0.25" stroke="currentColor" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41m14.14-14.14l-1.41 1.41" />
                  </svg>
                ) : (
                  <svg className="w-4 h-4 text-sky-100 hover:text-white transition-colors" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
                  </svg>
                )}
              </button>
            </div>

            {/* Integrated Windows Titlebar Controls (Minimize, Maximize/Restore, Close) */}
            {isDesktopFrameless && (
              <div className="flex items-center h-12 ml-1 border-l border-white/15 shrink-0">
                <button
                  type="button"
                  onClick={handleMinimizeWindow}
                  title="Minimizar"
                  className="w-11 h-12 flex items-center justify-center text-white/90 hover:text-white hover:bg-white/15 active:bg-white/25 transition-colors cursor-pointer"
                >
                  <svg className="w-3.5 h-3.5" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.4">
                    <line x1="2" y1="6" x2="10" y2="6" />
                  </svg>
                </button>
                <button
                  type="button"
                  onClick={handleToggleMaximizeWindow}
                  title={isWindowMaximized ? "Restaurar" : "Maximizar"}
                  className="w-11 h-12 flex items-center justify-center text-white/90 hover:text-white hover:bg-white/15 active:bg-white/25 transition-colors cursor-pointer"
                >
                  {isWindowMaximized ? (
                    <svg className="w-3.5 h-3.5" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.2">
                      <rect x="2" y="4" width="6.5" height="6.5" rx="0.5" />
                      <path d="M4 4V2.5a.5.5 0 0 1 .5-.5H10a.5.5 0 0 1 .5.5V8a.5.5 0 0 1-.5.5H8.5" />
                    </svg>
                  ) : (
                    <svg className="w-3.5 h-3.5" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.2">
                      <rect x="2" y="2" width="8" height="8" rx="0.5" />
                    </svg>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleCloseWindow}
                  title="Cerrar"
                  className="w-11 h-12 flex items-center justify-center text-white/90 hover:text-white hover:bg-red-600 active:bg-red-700 transition-colors cursor-pointer"
                >
                  <svg className="w-3.5 h-3.5" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
                    <line x1="2.5" y1="2.5" x2="9.5" y2="9.5" />
                    <line x1="9.5" y1="2.5" x2="2.5" y2="9.5" />
                  </svg>
                </button>
              </div>
            )}
          </div>
        </header>

        {/* Update Notification Toast */}
        {!isPhone && showUpdateNotification && (
          <div
            className="fixed top-20 right-4 z-[100] bg-green-100 border-l-4 border-green-500 text-green-700 p-4 rounded-lg shadow-lg animate-fadeIn"
            role="alert"
          >
            <p className="font-bold">Sitio Actualizado</p>
            <p className="text-sm">El contenido nuevo está disponible y listo para usar sin conexión.</p>
          </div>
        )}


        {isAuthenticated && loggedInUser ? (
          <div className="flex flex-1 min-h-0 relative overflow-hidden">
            <Sidebar
              loggedInUser={loggedInUser}
              onSelectMenuItem={navigateTo}
              onOpenRem={loggedInUser.profession === 'medicina' || loggedInUser.profession === 'enfermeria' ? (() => setIsRemOpen(true)) : undefined}
              profilePictureUrl={profilePictureUrl}
              profileName={profileName}
              onEditProfile={() => setIsUserProfileModalOpen(true)}
              onLogout={handleLogout}
              computerSector={computerSector}
              isCollapsed={isSidebarCollapsed}
              onToggleCollapse={() => setIsSidebarCollapsed(prev => !prev)}
              currentView={currentView}
              isMobileDrawerOpen={isMobileDrawerOpen}
              onCloseMobileDrawer={() => setIsMobileDrawerOpen(false)}
              onOpenCalendar={() => setIsFullCalendarModalOpen(true)}
            />
            <div
              className={`flex-1 min-w-0 overflow-x-hidden ${isFullScreenTab ? 'overflow-hidden p-0 pb-14 md:pb-0' : 'overflow-y-auto lg:overflow-hidden p-2 md:p-3 pb-20 md:pb-3'} h-full flex flex-col`}
              style={{ WebkitOverflowScrolling: 'touch' }}
            >
              {renderMainContent()}
            </div>
          </div>
        ) : (
          renderMainContent()
        )}

        <Suspense fallback={null}>
          {isUserProfileModalOpen && loggedInUser && (
            <UserProfileModal
              isOpen={isUserProfileModalOpen}
              onClose={() => setIsUserProfileModalOpen(false)}
              user={loggedInUser}
              profilePictureUrl={profilePictureUrl}
              profileName={profileName}
              profileStatus={profileStatus}
              onUpdateUser={handleUpdateUser}
            />
          )}
          {isPhoneDirectoryModalOpen && (
            <PhoneDirectoryModal
              isOpen={isPhoneDirectoryModalOpen}
              onClose={() => setIsPhoneDirectoryModalOpen(false)}
            />
          )}
          {isUrgenciasModalOpen && (
            <UrgenciasModal
              isOpen={isUrgenciasModalOpen}
              onClose={() => setIsUrgenciasModalOpen(false)}
            />
          )}
          {isFullCalendarModalOpen && loggedInUser && (
            <div
              className="fixed inset-0 bg-black/55 flex items-center justify-center p-3 sm:p-6 z-[9999] animate-fadeIn"
              onClick={() => setIsFullCalendarModalOpen(false)}
            >
              <div
                className="bg-white dark:bg-[#1A1B26] rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200 dark:border-[#2E303E] p-4"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-200 dark:border-[#2E303E]">
                  <h3 className="font-bold text-sm text-slate-800 dark:text-white uppercase tracking-tight">
                    Calendario Completo de Urgencia No Programada
                  </h3>
                  <button
                    type="button"
                    onClick={() => setIsFullCalendarModalOpen(false)}
                    className="p-1.5 rounded-full text-slate-500 hover:bg-slate-100 dark:hover:bg-[#252736] transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <OnCallCalendar
                  onCallData={onCallScheduleData}
                  specialEventsData={specialEventsData}
                  dynamicEvents={dynamicEvents}
                  loggedInUser={loggedInUser}
                  compact={true}
                />
              </div>
            </div>
          )}
        </Suspense>
        {isAppSettingsOpen && (
          <AppSettingsModal
            isOpen={isAppSettingsOpen}
            onClose={() => setIsAppSettingsOpen(false)}
            loggedInUser={loggedInUser}
            computerBox={computerBox}
            setComputerBox={setComputerBox}
            computerSector={computerSector}
            setComputerSector={setComputerSector}
            onOpenUserProfile={() => setIsUserProfileModalOpen(true)}
            onLogout={handleLogout}
            appVersion={APP_VERSION}
          />
        )}

        {isAuthenticated && loggedInUser && (
          <>
            <Suspense fallback={null}>
              {isRemOpen && <RemWindow isOpen={isRemOpen} onClose={() => setIsRemOpen(false)} />}
              {isDriveOpen && <DriveEcicepWindow isOpen={isDriveOpen} onMinimize={() => setIsDriveOpen(false)} sector={loggedInUser.sector || computerSector} />}
              {isNotesOpen && <NotesWindow isOpen={isNotesOpen} onClose={() => setIsNotesOpen(false)} username={loggedInUser.username} />}
              {isCalcOpen && <CalculatorWindow isOpen={isCalcOpen} onClose={() => setIsCalcOpen(false)} />}
            </Suspense>
            {currentView !== 'chat' && (
              <ChatLocal
                loggedInUser={loggedInUser}
                computerBox={computerBox}
                computerSector={computerSector}
                isLowResources={lowResources}
                onViewSocialProfile={handleViewUserProfile}
                onOpenMyProfile={() => setIsUserProfileModalOpen(true)}
                isDriveOpen={isDriveOpen}
                setIsDriveOpen={setIsDriveOpen}
                isCalcOpen={isCalcOpen}
                setIsCalcOpen={setIsCalcOpen}
                isNotesOpen={isNotesOpen}
                setIsNotesOpen={setIsNotesOpen}
              />
            )}
            {/* Botón flotante para acceder al Otoscopio (a la izquierda del chat en escritorio) */}
            <button
              type="button"
              onClick={() => setIsOtoscopioOpen(true)}
              className="hidden md:flex fixed bottom-0 right-[390px] z-50 h-12 rounded-t-xl cursor-pointer bg-gradient-to-b from-[#d9e8fc] to-[#bdd8fb] hover:from-[#d0e2fb] hover:to-[#b0d0fa] dark:from-[#1A2333] dark:to-[#161D2A] dark:hover:from-[#1E293B] dark:hover:to-[#192233] border border-[#a6c1e3] dark:border-[#2E303E] shadow-[0_-2px_10px_rgba(0,0,0,0.06)] px-3.5 items-center gap-2.5 transition-all select-none group"
              title="Abrir Cámara del Otoscopio"
            >
              <div className="relative w-8 h-8 rounded-full border border-sky-300 dark:border-sky-700 bg-sky-100 dark:bg-sky-900/60 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform text-sky-600 dark:text-sky-300">
                <Video className="w-4 h-4 fill-current" />
              </div>
              <span className="font-bold text-slate-800 dark:text-slate-100 text-[14px] tracking-wide select-none">Otoscopio</span>
            </button>
            {/* Mobile Ficha Action Bar (Copiar texto, Guardar en la nube, Borrar todo) */}
            {isClinicalRecord(currentView) && (
              <div className="md:hidden fixed bottom-14 left-0 right-0 h-[52px] bg-white/95 backdrop-blur-md border-t border-slate-200/90 shadow-[0_-2px_10px_rgba(0,0,0,0.06)] z-[80] flex items-center justify-between px-3 gap-2 select-none pointer-events-auto">
                {/* 1. Copiar texto (Izquierda) */}
                <button
                  type="button"
                  onClick={handleMobileCopyText}
                  className="flex-1 h-9 bg-slate-100 hover:bg-slate-200 active:bg-slate-300 text-slate-700 font-bold border border-slate-300 rounded-lg text-xs flex items-center justify-center gap-1.5 shadow-2xs active:scale-95 transition-all cursor-pointer"
                  title="Copiar Anamnesis, Exploración y Actuación"
                >
                  <Copy className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                  <span className="truncate">Copiar texto</span>
                </button>

                {/* 2. Guardar en la nube (Centro) */}
                <button
                  type="button"
                  onClick={handleOpenSaveCloudModal}
                  className="flex-1 h-9 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-bold rounded-lg text-xs flex items-center justify-center gap-1.5 shadow-2xs active:scale-95 transition-all cursor-pointer"
                  title="Guardar paciente en Firebase para Mis Pacientes"
                >
                  <CloudUpload className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Guardar</span>
                </button>

                {/* 3. Borrar todo (Derecha) */}
                <button
                  type="button"
                  onClick={handleMobileClearForm}
                  className="flex-1 h-9 bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white font-bold rounded-lg text-xs flex items-center justify-center gap-1.5 shadow-2xs active:scale-95 transition-all cursor-pointer"
                  title="Borrar todo el contenido de la ficha"
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Borrar todo</span>
                </button>
              </div>
            )}

            {/* Barra de navegación inferior constante para móvil en orientación vertical */}
            <nav className="md:hidden fixed bottom-0 left-0 right-0 h-14 bg-white/95 backdrop-blur-md border-t border-slate-200/90 shadow-[0_-2px_12px_rgba(0,0,0,0.08)] z-[85] flex items-center justify-around px-1 select-none pointer-events-auto">
              {/* 1. Inicio */}
              <button
                onClick={() => {
                  setIsNotesOpen(false);
                  setIsMobileDrawerOpen(false);
                  navigateTo('menu');
                }}
                className={`flex flex-col items-center justify-center flex-1 py-1 transition-colors cursor-pointer ${currentView === 'menu' ? 'text-sky-600 font-bold' : 'text-slate-500 hover:text-slate-800'}`}
              >
                <Home className="w-5 h-5 mb-0.5" />
                <span className="text-[10px] leading-tight font-medium">Inicio</span>
              </button>

              {/* 2. Fichas Clínicas (Muestra directo el listado por categoría o la ficha activa) */}
              <button
                onClick={() => {
                  setIsNotesOpen(false);
                  setIsMobileDrawerOpen(false);
                  if (activeFichaView) {
                    navigateTo(activeFichaView);
                  } else {
                    navigateTo('fichas');
                  }
                }}
                className={`flex flex-col items-center justify-center flex-1 py-1 transition-colors cursor-pointer ${(currentView === 'fichas' || isClinicalRecord(currentView)) ? 'text-sky-600 font-bold' : 'text-slate-500 hover:text-slate-800'}`}
              >
                <ClipboardList className="w-5 h-5 mb-0.5" />
                <span className="text-[10px] leading-tight font-medium">Fichas</span>
              </button>

              {/* 3. Chat (Pestaña individual dedicada) */}
              <button
                onClick={() => {
                  setIsNotesOpen(false);
                  setIsMobileDrawerOpen(false);
                  setMobileChatUnreadCount(0);
                  navigateTo('chat');
                }}
                className={`flex flex-col items-center justify-center flex-1 py-1 transition-colors cursor-pointer relative ${currentView === 'chat' ? 'text-sky-600 font-bold' : 'text-slate-500 hover:text-slate-800'}`}
              >
                <div className="relative">
                  <MessageSquare className="w-5 h-5 mb-0.5" />
                  {mobileChatUnreadCount > 0 ? (
                    <span className="absolute -top-1.5 -right-2 px-1 min-w-[16px] h-4 text-[9px] font-black text-white bg-red-500 rounded-full flex items-center justify-center ring-2 ring-white animate-bounce">
                      {mobileChatUnreadCount}
                    </span>
                  ) : (
                    <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white"></span>
                  )}
                </div>
                <span className="text-[10px] leading-tight font-medium">Chat</span>
              </button>

              {/* 4. Bitácora (Ícono de cuaderno - nueva función) */}
              <button
                onClick={() => {
                  setIsNotesOpen(false);
                  setIsMobileDrawerOpen(false);
                  navigateTo('bitacora');
                }}
                className={`flex flex-col items-center justify-center flex-1 py-1 transition-colors cursor-pointer ${currentView === 'bitacora' ? 'text-sky-600 font-bold' : 'text-slate-500 hover:text-slate-800'}`}
              >
                <BookOpen className="w-5 h-5 mb-0.5" />
                <span className="text-[10px] leading-tight font-medium">Bitácora</span>
              </button>

              {/* 5. Ajustes de la App (Pantalla completa como el chat) */}
              <button
                onClick={() => {
                  setIsNotesOpen(false);
                  setIsMobileDrawerOpen(false);
                  navigateTo('ajustes');
                }}
                className={`flex flex-col items-center justify-center flex-1 py-1 transition-colors cursor-pointer ${currentView === 'ajustes' ? 'text-sky-600 font-bold' : 'text-slate-500 hover:text-slate-800'}`}
              >
                <Settings className="w-5 h-5 mb-0.5" />
                <span className="text-[10px] leading-tight font-medium">Ajustes</span>
              </button>
            </nav>
          </>
        )}
        {!isPhone && <ContextMenu />}

        {/* Floating Auxiliary Windows (lazy-mounted only when open) */}
      <Suspense fallback={null}>
        {isCertificadoWindowOpen && <CertificadoMedicoWindow isOpen={isCertificadoWindowOpen} onClose={() => setIsCertificadoWindowOpen(false)} loggedInUser={loggedInUser} />}
        {isRecetaWindowOpen && <RecetaMedicaWindow isOpen={isRecetaWindowOpen} onClose={() => setIsRecetaWindowOpen(false)} loggedInUser={loggedInUser} />}
        {isLabWindowOpen && <OrdenLaboratorioWindow isOpen={isLabWindowOpen} onClose={() => setIsLabWindowOpen(false)} loggedInUser={loggedInUser} />}
        {isImagenologiaWindowOpen && <OrdenImagenologiaWindow isOpen={isImagenologiaWindowOpen} onClose={() => setIsImagenologiaWindowOpen(false)} loggedInUser={loggedInUser} />}
        {isGesWindowOpen && <FichaFirmarGesWindow isOpen={isGesWindowOpen} onClose={() => setIsGesWindowOpen(false)} loggedInUser={loggedInUser} />}
        {isPautasAlimentariasWindowOpen && <PautasAlimentariasWindow isOpen={isPautasAlimentariasWindowOpen} onClose={() => setIsPautasAlimentariasWindowOpen(false)} loggedInUser={loggedInUser} />}
        {isGoogleDriveMacroOpen && <GoogleDriveMacroWindow isOpen={isGoogleDriveMacroOpen} onClose={() => setIsGoogleDriveMacroOpen(false)} />}
        {isOtoscopioOpen && <OtoscopioWindow isOpen={isOtoscopioOpen} onClose={() => setIsOtoscopioOpen(false)} />}
      </Suspense>

      {/* MSN Login Toast Stacked on Y Axis & Minimized Update Floating Tab */}
      <div className="fixed bottom-[64px] right-6 z-[99999] flex flex-col gap-3 items-end" style={{ pointerEvents: 'none' }}>
        {!isPhone && isUpdateModalOpen && isUpdateModalMinimized && (
          <div style={{ pointerEvents: 'auto' }} className="animate-fadeIn shadow-2xl rounded-xl overflow-hidden bg-slate-900/95 backdrop-blur-md border border-slate-700 p-3.5 text-slate-100 min-w-[320px] max-w-xs flex flex-col gap-2.5 font-sans">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-sky-400 animate-pulse"></span>
                <span className="text-xs font-bold tracking-wide text-slate-200">Buscar Actualizaciones</span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setIsUpdateModalMinimized(false)}
                  className="p-1 hover:bg-slate-800 rounded text-slate-400 hover:text-white transition-colors cursor-pointer"
                  title="Expandir ventana"
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4" /></svg>
                </button>
                <button
                  onClick={() => setIsUpdateModalOpen(false)}
                  className="p-1 hover:bg-slate-800 rounded text-slate-400 hover:text-white transition-colors cursor-pointer text-xs font-bold leading-none"
                  title="Cerrar"
                >
                  &times;
                </button>
              </div>
            </div>

            <div className="flex items-center gap-3 cursor-pointer" onClick={() => setIsUpdateModalMinimized(false)}>
              {updateInfo?.checking ? (
                <div className="flex items-center gap-3 py-1">
                  <div className="w-4 h-4 border-2 border-sky-400 border-t-transparent rounded-full animate-spin shrink-0"></div>
                  <span className="text-xs text-slate-300">Comprobando actualizaciones...</span>
                </div>
              ) : isDownloadingUpdate ? (
                <div className="flex-1 space-y-1.5 py-0.5">
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-sky-300 font-semibold">Descargando actualización...</span>
                    <span className="text-[10px] text-slate-400 font-mono">v{updateInfo?.latestVersion}</span>
                  </div>
                  <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden border border-slate-700">
                    <div className="bg-gradient-to-r from-sky-400 to-emerald-400 h-full w-3/4 animate-pulse"></div>
                  </div>
                </div>
              ) : updateInfo?.hasUpdate ? (
                <div className="flex items-center gap-2.5 text-xs text-emerald-300 py-1">
                  <div className="w-7 h-7 rounded-lg bg-emerald-500/20 flex items-center justify-center shrink-0 border border-emerald-500/30">
                    <svg className="w-4 h-4 text-emerald-400" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
                  </div>
                  <div>
                    <p className="font-bold text-emerald-300">Versión v{updateInfo.latestVersion} disponible</p>
                    <p className="text-[11px] text-slate-400">Haz clic para ver detalles o instalar</p>
                  </div>
                </div>
              ) : updateInfo?.error ? (
                <div className="flex items-center gap-2.5 text-xs text-rose-300 py-1">
                  <div className="w-7 h-7 rounded-lg bg-rose-500/20 flex items-center justify-center shrink-0 border border-rose-500/30">
                    <svg className="w-4 h-4 text-rose-400" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
                  </div>
                  <div>
                    <p className="font-bold text-rose-300">Error al buscar actualización</p>
                    <p className="text-[11px] text-slate-400 truncate max-w-[200px]">{updateInfo.error}</p>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2.5 text-xs text-slate-200 py-1">
                  <div className="w-7 h-7 rounded-lg bg-sky-500/20 flex items-center justify-center shrink-0 border border-sky-500/30">
                    <svg className="w-4 h-4 text-sky-400" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
                  </div>
                  <div>
                    <p className="font-bold text-slate-100">Sistema al día (v{APP_VERSION})</p>
                    <p className="text-[11px] text-slate-400">Sin actualizaciones pendientes</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {!isPhone && loginToastUsers.map(toast => (
          <div key={toast.id} style={{ pointerEvents: 'auto' }}>
            <LoginToast
              userName={toast.name}
              avatarUrl={toast.avatar}
              onClose={() => setLoginToastUsers(prev => prev.filter(t => t.id !== toast.id))}
            />
          </div>
        ))}
      </div>

      {/* Modal de Actualización de la App */}
      {/* Modal / Ventana de Sistema de Actualizaciones */}
      {
        !isPhone && isUpdateModalOpen && !isUpdateModalMinimized && (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fadeIn">
      {/* Main System Window Frame */}
      <div className="bg-slate-900 text-slate-100 rounded-xl shadow-2xl border border-slate-700 w-full max-w-lg overflow-hidden flex flex-col font-sans">
        {/* System Window Header Bar */}
        <div className="bg-slate-800 px-4 py-2.5 flex items-center justify-between border-b border-slate-700 select-none">
          <div className="flex items-center gap-2.5">
            <div className="w-3 h-3 rounded-full bg-rose-500 hover:bg-rose-600 transition-colors cursor-pointer" onClick={() => setIsUpdateModalOpen(false)} title="Cerrar" />
            <div className="w-3 h-3 rounded-full bg-amber-500 hover:bg-amber-600 transition-colors cursor-pointer" onClick={() => setIsUpdateModalMinimized(true)} title="Minimizar" />
            <div className="w-3 h-3 rounded-full bg-emerald-500 hover:bg-emerald-600 transition-colors cursor-pointer" title="Maximizar" />
            <span className="ml-2 text-xs font-semibold tracking-wide text-slate-300">Actualizador de Sistema - Portal Médico</span>
          </div>
          <button
            onClick={() => setIsUpdateModalOpen(false)}
            className="text-slate-400 hover:text-white text-base font-bold leading-none px-1 py-0.5 rounded hover:bg-slate-700/60 transition-colors cursor-pointer"
            title="Cerrar ventana"
          >
            &times;
          </button>
        </div>

        {/* Window Content */}
        <div className="p-6 space-y-4 bg-slate-900 text-slate-200">
          {/* Info Version Badge */}
          <div className="flex items-center justify-between bg-slate-800/80 p-3.5 rounded-xl border border-slate-700">
            <div>
              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Versión Instalada</p>
              <p className="text-base font-mono font-bold text-sky-400">v{updateInfo?.currentVersion || APP_VERSION}</p>
            </div>
            {updateInfo?.latestVersion && (
              <div className="text-right">
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Última Versión</p>
                <p className={`text-base font-mono font-bold ${updateInfo.hasUpdate ? 'text-emerald-400' : 'text-slate-300'}`}>v{updateInfo.latestVersion}</p>
              </div>
            )}
          </div>

          {/* Status Section */}
          {updateInfo?.checking ? (
            <div className="flex flex-col items-center justify-center py-6 gap-3 bg-slate-800/40 rounded-xl border border-slate-700/50">
              <div className="w-8 h-8 border-3 border-sky-400 border-t-transparent rounded-full animate-spin"></div>
              <p className="text-xs font-medium text-sky-200">Comprobando automáticamente si existen actualizaciones en GitHub...</p>
            </div>
          ) : updateInfo?.hasUpdate ? (
            <div className="space-y-3">
              <div className="p-3.5 bg-emerald-950/60 border border-emerald-500/40 rounded-xl text-emerald-200 text-xs">
                <p className="font-bold text-sm text-emerald-300 mb-1 flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                  ¡Nueva versión disponible en GitHub!
                </p>
                <p className="text-slate-300">Se ha detectado la versión <span className="font-mono font-bold text-emerald-300">v{updateInfo.latestVersion}</span> lista para descargar.</p>
              </div>
              {updateInfo.releaseNotes && (
                <div className="space-y-1">
                  <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Notas de la versión</p>
                  <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800 text-xs text-slate-300 max-h-36 overflow-y-auto font-mono whitespace-pre-wrap leading-relaxed">
                    {updateInfo.releaseNotes}
                  </div>
                </div>
              )}
            </div>
          ) : updateInfo?.error ? (
            <div className="p-4 bg-rose-950/60 border border-rose-500/40 text-rose-200 rounded-xl text-xs space-y-1">
              <p className="font-bold text-rose-300">No se pudo verificar la actualización</p>
              <p className="text-slate-300">{updateInfo.error}</p>
            </div>
          ) : (
            <div className="py-4 text-center space-y-2 bg-slate-800/40 rounded-xl border border-slate-700/50 p-4">
              <div className="w-10 h-10 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto border border-emerald-500/30">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
              </div>
              <p className="font-bold text-slate-100 text-sm">Tu aplicación está actualizada</p>
              <p className="text-xs text-slate-400">Tienes instalada la versión oficial más reciente (v{updateInfo?.currentVersion || APP_VERSION}).</p>
            </div>
          )}
        </div>

        {/* Action Bar */}
        <div className="p-4 bg-slate-800/90 border-t border-slate-700 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => checkAppUpdates(true)}
            disabled={updateInfo?.checking}
            className="px-3.5 py-2 bg-slate-700 hover:bg-slate-600 text-slate-200 font-semibold rounded-lg text-xs transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
            title="Buscar actualizaciones manualmente"
          >
            <svg className={`w-3.5 h-3.5 ${updateInfo?.checking ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>
            <span>Buscar de nuevo</span>
          </button>

          <div className="flex items-center gap-2 ml-auto">
            <a
              href="https://github.com/missingc0de/portalmedico/releases"
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-sky-400 font-semibold rounded-lg text-xs border border-sky-500/30 transition-colors cursor-pointer flex items-center gap-1.5"
              title="Abrir lanzamientos oficiales en GitHub"
            >
              <svg className="w-3.5 h-3.5 shrink-0" fill="currentColor" viewBox="0 0 24 24"><path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" /></svg>
              <span>Descargar en GitHub</span>
            </a>

            {updateInfo?.hasUpdate && updateInfo.downloadUrl ? (
              <button
                onClick={handleInstallUpdate}
                disabled={isDownloadingUpdate}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg text-xs shadow-md transition-all cursor-pointer flex items-center gap-2 disabled:opacity-50"
              >
                {isDownloadingUpdate ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    <span>Descargando...</span>
                  </>
                ) : (
                  <span>Descargar e Instalar</span>
                )}
              </button>
            ) : (
              <button
                onClick={() => setIsUpdateModalOpen(false)}
                className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white font-semibold rounded-lg text-xs transition-colors cursor-pointer"
              >
                Cerrar
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

{/* Modal Verificar versiones de usuarios */ }
{
  isVersionsModalOpen && (
    <div
      className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/60 backdrop-blur-[2px] p-4 animate-fadeIn font-sans"
      onClick={() => setIsVersionsModalOpen(false)}
    >
      <div
        className="bg-white dark:bg-[#1A1B26] rounded-2xl shadow-2xl border border-slate-200 dark:border-[#2E303E] w-full max-w-2xl max-h-[82vh] overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-sky-600 to-sky-700 px-5 py-4 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <svg className="w-5 h-5 text-white shrink-0" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
            </svg>
            <div>
              <h2 className="text-sm font-bold leading-tight">Verificar versiones de Portal Médico</h2>
              <p className="text-[11px] text-sky-100 mt-0.5">
                Versión actual en este equipo: <span className="font-mono font-bold">v{APP_VERSION}</span>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={loadUserVersions}
              disabled={versionsLoading}
              className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
              title="Actualizar lista"
            >
              <svg className={`w-3.5 h-3.5 ${versionsLoading ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
              Actualizar
            </button>
            <button
              onClick={() => setIsVersionsModalOpen(false)}
              className="text-white/80 hover:text-white text-xl font-bold px-1.5 leading-none cursor-pointer"
              title="Cerrar"
            >
              &times;
            </button>
          </div>
        </div>

        {/* Summary bar */}
        <div className="px-5 py-2.5 bg-slate-50 dark:bg-[#13141E] border-b border-slate-200 dark:border-[#2E303E] flex flex-wrap items-center justify-between gap-2 text-[11px] shrink-0">
          <div className="flex items-center gap-3 text-slate-600 dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
              Disponible: {userVersionsList.filter(u => u.isOnline).length}
            </span>
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <span className="w-2 h-2 rounded-full bg-slate-400"></span>
              Desconectado: {userVersionsList.filter(u => !u.isOnline).length}
            </span>
          </div>
          <span className="text-slate-500 dark:text-slate-400">
            Total usuarios: <strong className="text-slate-700 dark:text-slate-200">{userVersionsList.length}</strong>
          </span>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-[#252736]">
          {versionsLoading ? (
            <div className="py-12 flex flex-col items-center justify-center text-slate-400 text-xs gap-2">
              <div className="w-6 h-6 border-2 border-sky-500 border-t-transparent rounded-full animate-spin" />
              <span>Consultando versiones recientes...</span>
            </div>
          ) : userVersionsList.length === 0 ? (
            <div className="py-12 text-center text-slate-400 text-xs">
              No se encontraron registros de usuarios.
            </div>
          ) : (
            userVersionsList.map((u) => {
              const isCurrentVersion = u.appVersion === APP_VERSION;
              const lastConnStr = u.lastConnectionMs
                ? new Date(u.lastConnectionMs).toLocaleString('es-CL', {
                  day: '2-digit',
                  month: '2-digit',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })
                : 'Sin conexión registrada';

              return (
                <div
                  key={u.username}
                  className="px-5 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50/80 dark:hover:bg-[#222436] transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-2.5 h-2.5 rounded-full shrink-0 ${u.isOnline ? 'bg-emerald-500' : 'bg-slate-400'}`}
                        title={u.isOnline ? 'Disponible' : 'Desconectado'}
                      />
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                        {u.fullName}
                      </p>
                      <span
                        className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full shrink-0 ${u.isOnline
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                          : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                          }`}
                      >
                        {u.isOnline ? 'Disponible' : 'Desconectado'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5 pl-4">
                      {[u.profession, u.cesfam, u.platform].filter(Boolean).join(' • ') || u.username}
                      {' · '}
                      <span className="text-slate-400 dark:text-slate-500">{lastConnStr}</span>
                    </p>
                  </div>

                  <div className="shrink-0 text-right">
                    {u.appVersion ? (
                      <span
                        className={`inline-flex items-center px-2.5 py-1 rounded-lg font-mono text-xs font-bold border ${isCurrentVersion
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800'
                          : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-800'
                          }`}
                      >
                        v{u.appVersion}
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-medium bg-slate-100 text-slate-400 border border-slate-200 dark:bg-slate-800 dark:text-slate-500 dark:border-slate-700">
                        Sin registro
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-slate-50 dark:bg-[#13141E] border-t border-slate-200 dark:border-[#2E303E] flex justify-end shrink-0">
          <button
            onClick={() => setIsVersionsModalOpen(false)}
            className="px-5 py-1.5 bg-sky-600 hover:bg-sky-700 text-white font-bold rounded-lg text-xs shadow-sm transition-colors cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  )
}

{/* Modal Acerca de PORTAL MÉDICO */ }
{
  isAboutModalOpen && (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fadeIn">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-sm overflow-hidden flex flex-col text-center">
        <div className="bg-gradient-to-r from-sky-600 to-sky-700 p-6 text-white flex flex-col items-center justify-center relative">
          <button onClick={() => setIsAboutModalOpen(false)} className="absolute top-3 right-3 text-white/80 hover:text-white text-xl font-bold p-1 cursor-pointer">&times;</button>
          <div className="w-16 h-16 rounded-2xl bg-white/10 flex items-center justify-center mb-3 shadow-inner">
            <svg className="w-10 h-10 text-white" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="currentColor">
              <rect x="30" y="10" width="40" height="80" rx="5" />
              <rect x="10" y="30" width="80" height="40" rx="5" />
            </svg>
          </div>
          <h2 className="text-xl font-black tracking-tight">PORTAL MÉDICO</h2>
          <p className="text-xs text-sky-100 mt-1 font-mono font-semibold">Versión v{APP_VERSION}</p>
        </div>

        <div className="p-6 space-y-3 text-xs text-slate-600">
          <p className="font-semibold text-slate-800">Plataforma clínica para atención primaria en salud (APS).</p>
          <p className="text-slate-500">Gestión integrada de fichas clínicas, ECICEP, recetas, certificados y bitácora.</p>
          <div className="pt-2 border-t border-slate-150 text-[11px] text-slate-400">
            <p>Soporte: <a href="mailto:portalmedico.aps@gmail.com" className="text-sky-600 hover:underline">portalmedico.aps@gmail.com</a></p>
            <p className="mt-0.5">© 2026 Víctor Vega Ávalos. Todos los derechos reservados.</p>
          </div>
        </div>

        <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-center">
          <button
            onClick={() => setIsAboutModalOpen(false)}
            className="px-6 py-2 bg-sky-600 hover:bg-sky-700 text-white font-bold rounded-lg text-xs shadow-md transition-colors cursor-pointer"
          >
            Aceptar
          </button>
        </div>
      </div>
    </div>
  )
}

{/* Modal de confirmación para cerrar la aplicación */ }
{
  isCloseConfirmOpen && (
    <div
      className="fixed inset-0 bg-black/55 backdrop-blur-[1px] flex items-center justify-center p-4 z-[9999] animate-fadeIn font-sans"
      onClick={() => setIsCloseConfirmOpen(false)}
    >
      <div
        className="bg-white dark:bg-[#1A1B26] rounded-2xl max-w-sm w-full shadow-2xl border border-slate-200 dark:border-[#2E303E] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-gradient-to-r from-sky-600 to-sky-700 px-5 py-3.5 text-white flex items-center gap-2.5">
          <svg className="w-5 h-5 text-white shrink-0" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="currentColor">
            <rect x="30" y="10" width="40" height="80" rx="5" />
            <rect x="10" y="30" width="80" height="40" rx="5" />
          </svg>
          <h3 className="text-sm font-bold tracking-tight">Cerrar PORTAL MÉDICO</h3>
        </div>
        <div className="p-5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          ¿Estás seguro/a de que deseas cerrar la aplicación?
        </div>
        <div className="px-5 py-3.5 bg-slate-50 dark:bg-[#16161E] border-t border-slate-200 dark:border-[#2E303E] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={() => setIsCloseConfirmOpen(false)}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 bg-white dark:bg-[#1E1F2A] border border-slate-200 dark:border-[#2E303E] hover:bg-slate-100 dark:hover:bg-[#252736] transition-colors cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleConfirmCloseWindow}
            className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-red-600 hover:bg-red-700 shadow-sm transition-colors cursor-pointer"
          >
            Cerrar aplicación
          </button>
        </div>
      </div>
    </div>
  )
}

{/* Modal para guardar paciente en la nube desde móvil y escritorio */ }
<SavePatientCloudModal
  isOpen={isSaveCloudModalOpen}
  onClose={() => setIsSaveCloudModalOpen(false)}
  onSave={handleSaveToCloud}
  initialNombre={initialPatientData.nombre}
  initialRut={initialPatientData.rut}
  initialAnamnesis={initialPatientData.anamnesis}
  initialExploracion={initialPatientData.exploracion}
  initialActuacion={initialPatientData.actuacion}
  initialId={initialPatientData.existingId}
  fichaTitle={getFichaTitle(currentView)}
/>
      </div >
    </ErrorBoundary >
  );
};

export default App;
