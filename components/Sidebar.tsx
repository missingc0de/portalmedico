import React, { useState, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Home,
  ClipboardList,
  Activity,
  FileText,
  Calculator,
  Wrench,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  MoreVertical,
  LogOut,
  Copy,
  Check,
  Globe,
  X,
  ChevronLeft,
  ChevronRight,
  HeartPulse,
  Stethoscope,
  Brain,
  Wind,
  Baby,
  Home as HomeIcon,
  User,
  Printer,
  Award,
  Syringe,
  Eye,
  Monitor,
  Scale,
  Pill,
  Shield,
  ShoppingBag,
  HardDrive,
  FileCheck,
  CheckSquare,
  Users,
  Hospital,
  Star,
  Phone,
  Smile,
  MessageSquare,
  Menu,
  LayoutDashboard,
  Plus,
  Trash2,
  Megaphone
} from 'lucide-react';
import { View, Profession, User as UserType } from '../types';
import { onCallScheduleData } from '../data/onCallScheduleData';

// Custom SVG component for Lungs - highly defined and readable at small 16x16 / 24x24 sizes
const LungsIcon = (props: any) => (
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
    {/* Trachea & main bronchial split */}
    <path d="M12 3v7" />
    <path d="M12 8l-3 3" />
    <path d="M12 8l3 3" />
    {/* Left Lung outline */}
    <path d="M9 11c-2.5 0-5 1.5-5 4.5 0 3.5 2 5.5 4.5 5.5 1.5 0 2.5-.5 3.5-1.5V11z" />
    {/* Right Lung outline */}
    <path d="M15 11c2.5 0 5 1.5 5 4.5 0 3.5-2 5.5-4.5 5.5-1.5 0-2.5-.5-3.5-1.5V11z" />
  </svg>
);

// Custom SVG icon component for Symmetrical Baby with Glasses (Large, prominent child head)
const BabyWithGlasses = (props: any) => (
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
    {/* Head Outline: Large centered circle filling the icon */}
    <circle cx="12" cy="12.5" r="9" />
    <path d="M12 3.5 C10 1 14 1 12 3.5" />
    {/* Symmetrical Ears */}
    <path d="M3 12.5 C2 12.5 2 10.5 3 10.5" />
    <path d="M21 12.5 C22 12.5 22 10.5 21 10.5" />
    {/* Symmetrical Smile */}
    <path d="M9.5 17 C11 18.5 13 18.5 14.5 17" />
    {/* Symmetrical Glasses */}
    <circle cx="8" cy="12" r="2.8" />
    <circle cx="16" cy="12" r="2.8" />
    <line x1="10.8" y1="12" x2="13.2" y2="12" />
    <line x1="3" y1="11.5" x2="5.2" y2="12" />
    <line x1="21" y1="11.5" x2="18.8" y2="12" />
  </svg>
);

interface SidebarProps {
  loggedInUser: UserType;
  onSelectMenuItem: (view: View) => void;
  onOpenRem?: () => void;
  profilePictureUrl?: string;
  profileName?: string;
  onEditProfile: () => void;
  onLogout: () => void;
  computerSector?: string;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  currentView?: View;
  isMobileDrawerOpen?: boolean;
  onCloseMobileDrawer?: () => void;
  onOpenCalendar?: () => void;
}

interface MenuItem {
  id: string;
  label: string;
  view?: View;
  icon: React.ComponentType<any>;
  isExternalLink?: boolean;
  externalLinkId?: string;
}

interface SubGroup {
  id: string;
  label: string;
  items: MenuItem[];
}

interface MenuCategory {
  id: string;
  label: string;
  icon: React.ComponentType<any>;
  directView?: View;
  onAction?: () => void;
  subGroups?: SubGroup[];
  items?: MenuItem[];
}

const CESFAM_PHONES: Array<{ lugar: string; fono: string }> = [
  { lugar: 'SOME Amarillo', fono: '231' },
  { lugar: 'SOME Naranjo', fono: '232' },
  { lugar: 'SOME Verde', fono: '219' },
  { lugar: 'Jefa SOME', fono: '206' },
  { lugar: 'SOME Central', fono: '251 / 204' },
  { lugar: 'Farmacia', fono: '249' },
  { lugar: 'OIRS', fono: '250' },
  { lugar: 'Sector Rojo', fono: '262' },
  { lugar: 'GES - Interconsulta', fono: '252' },
  { lugar: 'CCR', fono: '254' },
  { lugar: 'Sala ERA', fono: '255' },
  { lugar: 'Sala IRA', fono: '256' },
  { lugar: 'Vacunatorio', fono: '257' },
  { lugar: 'Procedimiento', fono: '260' },
  { lugar: 'Toma de muestra', fono: '259' },
];

const EXTERNAL_LINKS_DATA = {
  cyb: {
    title: 'LABORATORIO CYB',
    description: 'Exámenes desde mayo de 2025 en adelante.',
    url: 'http://mvlabcyb.sistemadecontrol.cl:8080/LoginConveniosX.aspx',
    user: 'csanjuan',
    pass: 'csanjuan',
  },
  imagensalud: {
    title: 'IMAGENSALUD',
    description: 'Exámenes desde mayo 2025 hacia atrás.',
    url: 'https://resultados.laboratorioimagensalud.cl/Convenios.aspx',
    user: 'CMC SAN JUAN',
    pass: 'JUAN2023',
  },
  hcoquimbo: {
    title: 'IMÁGENES HSP COQUIMBO',
    description: 'Estudios por imágenes en Hospital San Pablo.',
    url: 'https://sscssl.synapsetimed.cl/Synapse',
    user: 'clinicoser',
    pass: 'Hospital123',
  },
  sartb: {
    title: 'SAR TIERRAS BLANCAS',
    description: 'Radiografías tomadas en SAR.',
    url: 'https://ris.chile.telemedicina.com/',
    user: 'sar.tierrasbl',
    pass: 'Informes2!',
  },
};

const DRIVE_LINKS: Record<string, string> = {
  'Verde': 'https://docs.google.com/spreadsheets/d/1T9a8Z85iIvjZU1mq2wbGPTgrJo48e-CdkP95p5d0lSE/edit?gid=0#gid=0',
  'Naranjo': 'https://docs.google.com/spreadsheets/d/17cNcOTdn8qupYchtc10ouMG45ve_BpaZZmTGEdos-4Q/edit?gid=152571995#gid=152571995',
  'Amarillo': 'https://docs.google.com/spreadsheets/d/1paEDMTrLz2Ig_jpayPoc1z1GsnJTfSAR/edit?gid=1909397780#gid=1909397780',
};

const FEMALE_NAMES = [
  'romina', 'daniela', 'carolina', 'caro', 'gabriela', 'cecilia', 'emperatriz',
  'génesis', 'genesis', 'camila', 'sofia', 'sofía', 'mariany', 'abby'
];

const getPrefix = (profession?: Profession, fullName?: string): string => {
  if (profession === 'medicina') {
    if (fullName) {
      const lower = fullName.toLowerCase();
      if (FEMALE_NAMES.some(name => lower.includes(name))) {
        return 'Dra. ';
      }
    }
    return 'Dr. ';
  }
  switch (profession) {
    case 'nutricion': return 'Nta. ';
    case 'psicologia': return 'Ps. ';
    case 'enfermeria': return 'Enf. ';
    case 'tens': return 'TENS. ';
    case 'asistente_social': return 'TS. ';
    case 'quimico_farmaceutico': return 'QF. ';
    case 'odontologia': return 'OD. ';
    case 'kinesiologo': return 'Kn. ';
    case 'matroneria': return 'Mat. ';
    default: return '';
  }
};

const ACCENT_MAP: Record<string, string> = {
  lopez: 'López',
  ruben: 'Rubén',
  benjamin: 'Benjamín',
  cortes: 'Cortés',
  yepez: 'Yépez',
  victor: 'Víctor',
  valdes: 'Valdés',
  patino: 'Patiño',
  jose: 'José',
  maria: 'María',
  sofia: 'Sofía',
  genesis: 'Génesis',
  martinez: 'Martínez',
  gonzalez: 'González',
  rodriguez: 'Rodríguez',
  hernandez: 'Hernández',
  perez: 'Pérez',
  sanchez: 'Sánchez',
  ramirez: 'Ramírez',
  diaz: 'Díaz',
  munoz: 'Muñoz',
  nunez: 'Núñez',
  vasquez: 'Vásquez',
  fernandez: 'Fernández',
  gomez: 'Gómez',
  jimenez: 'Jiménez',
  alvarez: 'Álvarez',
  gutierrez: 'Gutiérrez',
  chavez: 'Chávez',
};

const formatDoctorName = (rawName: string): string => {
  return rawName
    .trim()
    .split(/\s+/)
    .map((word) => {
      const lower = word.toLowerCase();
      const plain = lower.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      if (ACCENT_MAP[plain]) return ACCENT_MAP[plain];
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
};

const Sidebar: React.FC<SidebarProps> = ({
  loggedInUser,
  onSelectMenuItem,
  onOpenRem,
  profilePictureUrl,
  profileName,
  onEditProfile,
  onLogout,
  computerSector,
  isCollapsed,
  onToggleCollapse,
  currentView,
  isMobileDrawerOpen,
  onCloseMobileDrawer,
  onOpenCalendar,
}) => {
  const [openCategories, setOpenCategories] = useState<Record<string, boolean>>({
    ecicep: true,
    cronico: false,
    salud_mental: false,
    respiratorio: false,
    nino_sano: false,
    vdi: false,
    enfermeria: false,
    abreviadas: false,
    calcs: false,
    specials: false,
    externals: false,
  });

  const [isProfileDropdownOpen, setIsProfileDropdownOpen] = useState(false);
  const [activeModalLink, setActiveModalLink] = useState<keyof typeof EXTERNAL_LINKS_DATA | null>(null);
  const [isPhonesModalOpen, setIsPhonesModalOpen] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown on outside click
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsProfileDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const toggleCategory = (categoryId: string) => {
    if (isCollapsed) {
      onToggleCollapse();
      setOpenCategories(prev => ({ ...prev, [categoryId]: true }));
    } else {
      setOpenCategories(prev => ({ ...prev, [categoryId]: !prev[categoryId] }));
    }
  };

  const copyToClipboard = (text: string, fieldId: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(fieldId);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const handleExternalLinkClick = (linkId: string) => {
    if (linkId === 'drive') {
      const sector = loggedInUser?.sector || computerSector || '';
      const driveUrl = DRIVE_LINKS[sector] || 'https://drive.google.com/';
      window.open(driveUrl, '_blank');
    } else {
      setActiveModalLink(linkId as keyof typeof EXTERNAL_LINKS_DATA);
    }
  };

  // Today's Urgencia No Programada (De Llamado)
  const todayOnCallNames = useMemo(() => {
    const today = new Date();
    const yr = today.getFullYear();
    const mo = today.getMonth();
    const dy = today.getDate();
    return onCallScheduleData?.[yr]?.[mo]?.[dy] || [];
  }, []);

  // Top-level clinical categories (without "Fichas clínicas", "Hospital digital", "Documentos", or "Enlaces externos")
  const menuCategories = useMemo<MenuCategory[]>(() => {
    const categories: MenuCategory[] = [
      {
        id: 'ecicep',
        label: 'ECICEP',
        icon: ClipboardList,
        items: [
          { id: 'preingreso', label: 'Preingreso ECICEP', view: 'fichaPreingresoEcicep', icon: FileCheck },
          { id: 'ingreso', label: 'Ingreso ECICEP', view: 'fichaIngresoEcicep', icon: ClipboardList },
          { id: 'control_ecicep', label: 'Control ECICEP', view: 'fichaControlEcicepNuevo', icon: CheckSquare },
          { id: 'seguimiento', label: 'Seguimiento ECICEP', view: 'fichaSeguimientoEcicep', icon: Phone },
        ],
      },
      {
        id: 'cronico',
        label: 'Control Crónico',
        icon: HeartPulse,
        directView: 'fichaControlPscv',
      },
      {
        id: 'salud_mental',
        label: 'Salud Mental',
        icon: Brain,
        items: [
          { id: 'sm_control', label: 'Control Salud Mental', view: 'fichaControlSm', icon: Brain },
          { id: 'pasmi', label: 'Consulta PASMI', view: 'fichaConsultaPasmi', icon: BabyWithGlasses },
          { id: 'consultoria', label: 'Ficha de Consultoría', view: 'fichaConsultoria', icon: FileText },
        ],
      },
      {
        id: 'respiratorio',
        label: 'Sala IRA/ERA',
        icon: Wind,
        directView: 'fichaControlSalaEra',
      },
      {
        id: 'nino_sano',
        label: 'Niño Sano',
        icon: Baby,
        items: [
          { id: 'nino_sano_rn', label: 'Control Díada / Recién Nacido', view: 'fichaControlNinoSanoRN', icon: Baby },
          { id: 'nino_sano_1m', label: 'Control Niño Sano 1° Mes', view: 'fichaControlNinoSano1Mes', icon: Baby },
          { id: 'nino_sano_2m', label: 'Control Niño Sano 2 Meses', view: 'fichaControlNinoSano2Meses', icon: Baby },
          { id: 'nino_sano_3m', label: 'Control Niño Sano 3° Mes', view: 'fichaControlNinoSano3Mes', icon: Baby },
          { id: 'nino_sano_4m', label: 'Control Niño Sano 4 Meses', view: 'fichaControlNinoSano4Meses', icon: Baby },
          { id: 'nutri_5m', label: 'Consulta Nutricional 5 Meses', view: 'consultaNutricional5Meses', icon: Baby },
          { id: 'nino_sano_6m', label: 'Control Niño Sano 6 Meses', view: 'fichaControlNinoSano6Meses', icon: Baby },
          { id: 'nino_sano_8m', label: 'Control Niño Sano 8 Meses', view: 'fichaControlNinoSano8Meses', icon: Baby },
          { id: 'nino_sano_12m', label: 'Control Niño Sano 12 Meses', view: 'fichaControlNinoSano12Meses', icon: Baby },
          { id: 'nino_sano_18m', label: 'Control Niño Sano 18 Meses', view: 'fichaControlNinoSano18Meses', icon: Baby },
          { id: 'nino_sano_2a', label: 'Control Niño Sano 2 Años', view: 'fichaControlNinoSano2Anos', icon: Baby },
          { id: 'nino_sano_3a', label: 'Control Niño Sano 3 Años', view: 'fichaControlNinoSano3Anos', icon: Baby },
          { id: 'nutri_3a6m', label: 'Consulta Nutricional 3 Años 6 M.', view: 'consultaNutricional3Anos6Meses', icon: Baby },
          { id: 'nino_sano_4a', label: 'Control Niño Sano 4 Años', view: 'fichaControlNinoSano4Anos', icon: Baby },
          { id: 'nino_sano_5a', label: 'Control Niño Sano 5 Años', view: 'fichaControlNinoSano5Anos', icon: Baby },
          { id: 'nino_sano_6a', label: 'Control Niño Sano 6 Años', view: 'fichaControlNinoSano6Anos', icon: Baby },
          { id: 'nino_sano_7a', label: 'Control Niño Sano 7 Años', view: 'fichaControlNinoSano7Anos', icon: Baby },
          { id: 'nino_sano_8a', label: 'Control Niño Sano 8 Años', view: 'fichaControlNinoSano8Anos', icon: Baby },
          { id: 'nino_sano_9a', label: 'Control Niño Sano 9 Años', view: 'fichaControlNinoSano9Anos', icon: Baby },
        ],
      },
      {
        id: 'vdi',
        label: 'Visita Domiciliaria',
        icon: HomeIcon,
        items: [
          { id: 'vdi_item', label: 'Equipo de cabecera', view: 'fichaVisitaDomiciliaria', icon: HomeIcon },
          { id: 'padds_item', label: 'Ingreso PADDS', view: 'fichaIngresoPadds', icon: HomeIcon },
          { id: 'padds_control_item', label: 'Control PADDS', view: 'fichaControlPadds', icon: HomeIcon },
        ],
      },
      {
        id: 'enfermeria',
        label: 'Enfermería',
        icon: Stethoscope,
        items: [
          { id: 'cv_enf', label: 'Control Cardiovascular (Enf)', view: 'fichaControlCardiovascular', icon: HeartPulse },
          { id: 'am_enf', label: 'Control Adulto Mayor (Enf)', view: 'fichaControlAdultoMayor', icon: Stethoscope },
        ],
      },
      {
        id: 'abreviadas',
        label: 'Abreviadas',
        icon: Eye,
        directView: 'fichaFondoOjo',
      },
      {
        id: 'calcs',
        label: 'Calculadoras',
        icon: Calculator,
        items: [
          { id: 'milk_calc', label: 'Cálculo de Leches', view: 'calculoLeches', icon: Calculator },
          { id: 'curves', label: 'Curvas de Crecimiento', view: 'curvasCrecimiento', icon: Scale },
          { id: 'food_table', label: 'Tabla Composición Alimentos', view: 'tablaComposicionAlimentos', icon: FileText },
          { id: 'ped_dose', label: 'Dosis en Pediatría', view: 'dosisPediatria', icon: Pill },
          { id: 'erc_adj', label: 'Ajuste de Dosis en ERC', view: 'ajusteDosisErc', icon: Pill },
        ],
      },
      {
        id: 'specials',
        label: 'Herramientas',
        icon: Wrench,
        items: [
          { id: 'diabetes_group', label: 'Grupal de Diabetes', view: 'grupalDiabetesManager', icon: Shield },
          { id: 'pharmacy', label: 'Farmacia', view: 'arsenalFarmacologico', icon: ShoppingBag },
        ],
      },
      {
        id: 'externals',
        label: 'Enlaces externos',
        icon: ExternalLink,
        items: [
          { id: 'ext_cyb', label: 'Laboratorio CYB', isExternalLink: true, externalLinkId: 'cyb', icon: Globe },
          { id: 'ext_imagensalud', label: 'Imagensalud', isExternalLink: true, externalLinkId: 'imagensalud', icon: Globe },
          { id: 'ext_hcoquimbo', label: 'Imágenes HSP Coquimbo', isExternalLink: true, externalLinkId: 'hcoquimbo', icon: ExternalLink },
          { id: 'ext_sartb', label: 'SAR Tierras Blancas', isExternalLink: true, externalLinkId: 'sartb', icon: ExternalLink },
          { id: 'ext_drive', label: 'Drive ECICEP', isExternalLink: true, externalLinkId: 'drive', icon: HardDrive },
        ],
      },
      {
        id: 'fonos_cesfam',
        label: 'Fonos CESFAM',
        icon: Phone,
        onAction: () => setIsPhonesModalOpen(true),
      },
    ];

    if (onOpenRem) {
      const specialsCategory = categories.find(c => c.id === 'specials');
      if (specialsCategory && specialsCategory.items) {
        specialsCategory.items.push({
          id: 'rem_calc',
          label: 'Calcular REM',
          view: 'hojaDiariaRem',
          icon: Calculator,
        });
      }
    }

    return categories;
  }, [onOpenRem]);

  const activeModalData = activeModalLink ? EXTERNAL_LINKS_DATA[activeModalLink] : null;

  return (
    <>
      <aside
        className={`hidden md:flex h-[calc(100vh/var(--app-zoom-factor,1)-48px)] max-h-[calc(100vh/var(--app-zoom-factor,1)-48px)] sticky top-[calc(48px/var(--app-zoom-factor,1))] bg-[#f8fafc] dark:bg-[#16161E] border-r border-slate-200/90 dark:border-[#20222F] text-slate-800 dark:text-[#cbd5e1] shrink-0 flex-col select-none transition-all duration-300 ease-in-out z-40 font-sans ${isCollapsed ? 'w-16' : 'w-[260px]'
          }`}
      >

        {/* Main Content List matching uniform spacing */}
        <div className="flex-1 min-h-0 overflow-y-auto px-3 py-3 space-y-1 custom-scrollbar">

          {/* Top Direct Items: Home, Mis Pacientes & SAPU */}
          <div className="space-y-1">
            <button
              onClick={() => onSelectMenuItem('menu')}
              className={`w-full flex items-center justify-between px-2.5 py-2 text-left font-bold text-xs tracking-tight transition-all duration-150 cursor-pointer group rounded-xl ${currentView === 'menu' || currentView === 'dashboard'
                ? 'bg-gradient-to-r from-sky-600 to-sky-700 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900'
                }`}
              title="Inicio"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Home className={`w-4 h-4 shrink-0 ${currentView === 'menu' || currentView === 'dashboard' ? 'text-white' : 'text-slate-500 group-hover:text-sky-600'}`} />
                {!isCollapsed && <span className="truncate">Inicio</span>}
              </div>
            </button>

            <button
              onClick={() => onSelectMenuItem('misPacientes')}
              className={`w-full flex items-center justify-between px-2.5 py-2 text-left font-bold text-xs tracking-tight transition-all duration-150 cursor-pointer group rounded-xl ${currentView === 'misPacientes'
                ? 'bg-gradient-to-r from-sky-600 to-sky-700 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900'
                }`}
              title="Mis Pacientes"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Users className={`w-4 h-4 shrink-0 ${currentView === 'misPacientes' ? 'text-white' : 'text-slate-500 group-hover:text-sky-600'}`} />
                {!isCollapsed && <span className="truncate">Mis Pacientes</span>}
              </div>
            </button>

            <button
              onClick={() => onSelectMenuItem('sapu')}
              className={`w-full flex items-center justify-between px-2.5 py-2 text-left font-bold text-xs tracking-tight transition-all duration-150 cursor-pointer group rounded-xl ${currentView === 'sapu'
                ? 'bg-gradient-to-r from-sky-600 to-sky-700 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900'
                }`}
              title="SAPU"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Hospital className={`w-4 h-4 shrink-0 ${currentView === 'sapu' ? 'text-white' : 'text-slate-500 group-hover:text-sky-600'}`} />
                {!isCollapsed && <span className="truncate">SAPU</span>}
              </div>
            </button>
          </div>

          {/* Section Accordions & Direct Categories (separated by 1 line from SAPU) */}
          <div className="space-y-1 mt-4 pt-3 border-t border-slate-200/80 dark:border-[#20222F]">
            {menuCategories.map(cat => {
              const isOpen = openCategories[cat.id];
              const CatIcon = cat.icon;

              if (isCollapsed) {
                return (
                  <button
                    key={cat.id}
                    onClick={() => cat.onAction ? cat.onAction() : cat.directView ? onSelectMenuItem(cat.directView) : toggleCategory(cat.id)}
                    className={`w-10 h-10 mx-auto flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
                      cat.directView && currentView === cat.directView
                        ? 'bg-gradient-to-r from-sky-600 to-sky-700 text-white shadow-sm'
                        : 'hover:bg-slate-200/60 text-slate-700'
                    }`}
                    title={cat.label}
                  >
                    <CatIcon className={`w-4 h-4 ${cat.directView && currentView === cat.directView ? 'text-white' : 'text-sky-600'}`} />
                  </button>
                );
              }

              if (cat.directView || cat.onAction) {
                const isSelectedDirect = Boolean(cat.directView && currentView === cat.directView);
                return (
                  <button
                    key={cat.id}
                    onClick={() => cat.onAction ? cat.onAction() : onSelectMenuItem(cat.directView!)}
                    className={`w-full flex items-center justify-between px-2.5 py-2 text-left font-bold text-xs tracking-tight transition-all duration-150 cursor-pointer group rounded-xl ${
                      isSelectedDirect
                        ? 'bg-gradient-to-r from-sky-600 to-sky-700 text-white shadow-sm'
                        : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900'
                    }`}
                    title={cat.label}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <CatIcon className={`w-4 h-4 shrink-0 ${isSelectedDirect ? 'text-white' : 'text-slate-500 group-hover:text-sky-600'}`} />
                      <span className="truncate">{cat.label}</span>
                    </div>
                  </button>
                );
              }

              const isNinoSanoCat = cat.id === 'nino_sano';
              const showAllNinoSano = openCategories['nino_sano_all'];
              const medicalNinoSanoTypes = ['fichaControlNinoSano1Mes', 'fichaControlNinoSano3Mes', 'fichaControlNinoSano6Anos'];
              const directItemsToDisplay = isNinoSanoCat && !showAllNinoSano && cat.items
                ? cat.items.filter(item => medicalNinoSanoTypes.includes(item.view || ''))
                : cat.items;

              return (
                <div
                  key={cat.id}
                  className={`space-y-1 ${cat.id === 'calcs' ? 'mt-4 pt-3 border-t border-slate-200/80 dark:border-[#20222F]' : ''}`}
                >

                  {/* Category Header with exact same height/padding as direct items + chevron */}
                  <button
                    onClick={() => toggleCategory(cat.id)}
                    className="w-full flex items-center justify-between px-2.5 py-2 text-left text-slate-600 font-bold text-xs tracking-tight hover:bg-slate-200/60 hover:text-slate-900 rounded-xl transition-all duration-150 cursor-pointer group"
                    title={cat.label}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <CatIcon className="w-4 h-4 text-slate-500 group-hover:text-sky-600 shrink-0" />
                      <span className="truncate">{cat.label}</span>
                    </div>
                    {isOpen ? (
                      <ChevronUp className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-600 shrink-0" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-600 shrink-0" />
                    )}
                  </button>

                  {/* Sub Items or Sub Groups */}
                  {isOpen && (
                    <div className="space-y-1 pt-0.5 pl-2">

                      {/* Render Direct Items */}
                      {directItemsToDisplay && directItemsToDisplay.map(item => {
                        const isSelectedItem = currentView === item.view;
                        const ItemIcon = item.icon;
                        const isStar = isNinoSanoCat && medicalNinoSanoTypes.includes(item.view || '');

                        return (
                          <button
                            key={item.id}
                            onClick={() => {
                              if (item.isExternalLink && item.externalLinkId) {
                                handleExternalLinkClick(item.externalLinkId);
                              } else if (item.view === 'hojaDiariaRem' && onOpenRem) {
                                onOpenRem();
                              } else if (item.view) {
                                onSelectMenuItem(item.view);
                              }
                            }}
                            className={`w-full flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-medium transition-all duration-150 cursor-pointer ${isSelectedItem
                              ? 'bg-gradient-to-r from-sky-600 to-sky-700 text-white font-bold shadow-sm'
                              : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900'
                              }`}
                          >
                            <ItemIcon className={`w-3.5 h-3.5 shrink-0 ${isSelectedItem ? 'text-white' : 'text-slate-500'}`} />
                            {isStar && <Star className="w-3 h-3 text-sky-500 fill-sky-500 shrink-0" />}
                            <span className="truncate">{item.label}</span>
                          </button>
                        );
                      })}
                      {isNinoSanoCat && (
                        <button
                          onClick={() => setOpenCategories(prev => ({ ...prev, nino_sano_all: !prev['nino_sano_all'] }))}
                          className="w-full text-center py-1 text-[10.5px] font-bold text-sky-600 hover:text-sky-800 transition-colors cursor-pointer"
                        >
                          {showAllNinoSano ? 'Ver menos (solo médico)' : 'Ver más controles...'}
                        </button>
                      )}

                    </div>
                  )}
                </div>
              );
            })}
          </div>

        </div>

        {/* Compact URGENCIA NO PROGRAMADA Card above User Profile (with top border separating from scroll area) */}
        {!isCollapsed && (
          <div className="px-3 py-2 border-t border-slate-200 dark:border-[#20222F] bg-[#f8fafc] dark:bg-[#16161E] shrink-0">
            <div className="bg-white dark:bg-[#1E1F2A] rounded-xl border border-slate-200/90 dark:border-[#2E303E] px-2.5 py-2 shadow-2xs">
              <div className="flex items-center justify-between gap-1.5 mb-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                  <span className="text-[10px] font-extrabold text-slate-900 dark:text-white tracking-tight uppercase truncate">
                    URGENCIA NO PROGRAMADA
                  </span>
                </div>
              </div>

              {todayOnCallNames.length > 0 ? (
                <div className="space-y-0.5">
                  {todayOnCallNames.map((name, i) => (
                    <div key={i} className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 leading-tight truncate">
                      <Stethoscope className="w-3 h-3 text-sky-600 shrink-0" />
                      <span className="truncate">{formatDoctorName(name)}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[10.5px] text-slate-400 italic leading-tight">
                  Sin llamado registrado hoy
                </p>
              )}

              <div className="mt-1.5 flex justify-end">
                <button
                  type="button"
                  onClick={() => onOpenCalendar?.()}
                  className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-sky-700 dark:text-sky-400 hover:text-sky-800 underline underline-offset-2 cursor-pointer transition-colors"
                >
                  <span>Ver todo</span>
                  <ChevronRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Bottom Corner User Profile Footer */}
        <div className="w-full px-3.5 py-3 border-t border-slate-200 bg-[#f8fafc] shrink-0 relative z-20" ref={dropdownRef}>
          {!isCollapsed ? (
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-[2.5px] rounded-full animate-color-fluctuate shrink-0 shadow-sm">
                  <div className="p-[2px] rounded-full bg-[#f8fafc]">
                    {profilePictureUrl ? (
                      <img
                        src={profilePictureUrl}
                        className="w-8 h-8 rounded-full object-cover block"
                        alt="Avatar"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-sky-600 text-white font-bold text-xs flex items-center justify-center uppercase">
                        {(profileName || loggedInUser?.fullName || 'U').charAt(0)}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex flex-col min-w-0 leading-tight">
                  <span className="text-xs font-bold text-slate-900 truncate">
                    {getPrefix(loggedInUser?.profession, profileName || loggedInUser?.fullName)}{profileName || loggedInUser?.fullName || 'Usuario'}
                  </span>
                  <span className="text-[11px] font-medium text-slate-500 truncate mt-0.5">
                    {loggedInUser?.cesfam === 'CESFAM San Juan' ? 'CESFAM San Juan' : (loggedInUser?.cesfam || '')}
                  </span>
                </div>
              </div>

              <button
                onClick={() => setIsProfileDropdownOpen(!isProfileDropdownOpen)}
                className="p-1 hover:bg-slate-200/60 rounded-md text-slate-400 hover:text-slate-700 transition-colors cursor-pointer shrink-0"
                title="Opciones de cuenta"
              >
                <MoreVertical className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-center">
              <button
                onClick={() => setIsProfileDropdownOpen(!isProfileDropdownOpen)}
                className="p-[2.5px] rounded-full animate-color-fluctuate hover:ring-2 hover:ring-sky-500 transition-all cursor-pointer shadow-sm"
                title="Opciones de cuenta"
              >
                <div className="p-[2px] rounded-full bg-[#f8fafc]">
                  {profilePictureUrl ? (
                    <img
                      src={profilePictureUrl}
                      className="w-8 h-8 rounded-full object-cover block"
                      alt="Avatar"
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-sky-600 text-white font-bold text-xs flex items-center justify-center uppercase">
                      {(profileName || loggedInUser?.fullName || 'U').charAt(0)}
                    </div>
                  )}
                </div>
              </button>
            </div>
          )}

          {/* Float Dropdown Menu */}
          {isProfileDropdownOpen && (
            <div className={`absolute bottom-full mb-2 w-48 bg-white rounded-xl shadow-xl border border-slate-200 py-1.5 z-50 animate-fadeIn font-semibold text-xs text-slate-700 ${isCollapsed ? 'left-2' : 'left-2'
              }`}>
              <button
                onClick={() => {
                  onEditProfile();
                  setIsProfileDropdownOpen(false);
                }}
                className="w-full text-left px-3 py-2 hover:bg-slate-100 hover:text-slate-900 transition-colors flex items-center gap-2 cursor-pointer"
              >
                <User className="w-3.5 h-3.5 text-slate-500" />
                <span>Editar Perfil</span>
              </button>
              <div className="border-t border-slate-150 my-1"></div>
              <button
                onClick={() => {
                  onLogout();
                  setIsProfileDropdownOpen(false);
                }}
                className="w-full text-left px-3 py-2 hover:bg-red-50 text-red-600 hover:text-red-700 transition-colors flex items-center gap-2 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Cerrar Sesión</span>
              </button>
            </div>
          )}
        </div>

        {/* External Link credentials Modal (Portal a document.body para quedar siempre encima de todo, incluido Sudoku) */}
        {activeModalData && typeof document !== 'undefined' && createPortal(
          <div
            className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-[99999] animate-fadeIn font-sans"
            onClick={() => setActiveModalLink(null)}
          >
            <div
              className="bg-white text-slate-800 rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden animate-scaleUp"
              onClick={(e) => e.stopPropagation()}
            >

              {/* Header */}
              <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex justify-between items-center">
                <div className="flex items-center gap-2 text-slate-800">
                  <Globe className="w-5 h-5 text-sky-600" />
                  <h3 className="font-bold text-sm tracking-wide">{activeModalData.title}</h3>
                </div>
                <button
                  onClick={() => setActiveModalLink(null)}
                  className="p-1 hover:bg-slate-200 rounded-full text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
                >
                  <X className="w-4.5 h-4.5" />
                </button>
              </div>

              {/* Content */}
              <div className="p-5 space-y-4">
                <p className="text-xs text-slate-600 leading-normal font-medium">
                  {activeModalData.description}
                </p>

                <div className="space-y-3.5">
                  {/* Usuario */}
                  <div className="flex items-center justify-between bg-slate-50 p-2.5 rounded-xl border border-slate-200 text-xs">
                    <span className="text-slate-600 font-semibold">USUARIO: <code className="ml-1 text-slate-800 bg-slate-200 px-1.5 py-0.5 rounded font-mono font-bold lowercase">{activeModalData.user}</code></span>
                    <button
                      onClick={() => copyToClipboard(activeModalData.user, 'user')}
                      className="p-1 hover:bg-slate-200 text-slate-500 hover:text-sky-600 rounded transition-colors cursor-pointer"
                      title="Copiar usuario"
                    >
                      {copiedField === 'user' ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>

                  {/* Contraseña */}
                  <div className="flex items-center justify-between bg-slate-50 p-2.5 rounded-xl border border-slate-200 text-xs">
                    <span className="text-slate-600 font-semibold">CONTRASEÑA: <code className="ml-1 text-slate-800 bg-slate-200 px-1.5 py-0.5 rounded font-mono font-bold lowercase">{activeModalData.pass}</code></span>
                    <button
                      onClick={() => copyToClipboard(activeModalData.pass, 'pass')}
                      className="p-1 hover:bg-slate-200 text-slate-500 hover:text-sky-600 rounded transition-colors cursor-pointer"
                      title="Copiar contraseña"
                    >
                      {copiedField === 'pass' ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex gap-3 pt-2">
                  <button
                    onClick={() => setActiveModalLink(null)}
                    className="flex-1 py-2 px-4 border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold rounded-xl text-xs transition-colors cursor-pointer text-center"
                  >
                    Cerrar
                  </button>
                  <a
                    href={activeModalData.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 py-2 px-4 bg-sky-600 hover:bg-sky-700 text-white font-bold rounded-xl text-xs transition-colors cursor-pointer text-center flex items-center justify-center gap-1.5 shadow"
                  >
                    <span>Abrir enlace</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>

            </div>
          </div>,
          document.body
        )}

        {/* Fonos CESFAM San Juan Modal (Portal a document.body sobre todo, uno debajo del otro) */}
        {isPhonesModalOpen && typeof document !== 'undefined' && createPortal(
          <div
            className="fixed inset-0 bg-black/55 flex items-center justify-center p-4 z-[99999] animate-fadeIn font-sans"
            onClick={() => setIsPhonesModalOpen(false)}
          >
            <div
              className="bg-white dark:bg-[#1A1B26] text-slate-800 dark:text-white rounded-2xl max-w-sm w-full shadow-2xl border border-slate-200 dark:border-[#2E303E] overflow-hidden animate-scaleUp flex flex-col max-h-[85vh]"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="px-5 py-3.5 bg-slate-50 dark:bg-[#16161E] border-b border-slate-200 dark:border-[#2E303E] flex justify-between items-center shrink-0">
                <div className="flex items-center gap-2 text-slate-800 dark:text-white">
                  <Phone className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                  <h3 className="font-bold text-sm tracking-wide">Fonos CESFAM San Juan</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsPhonesModalOpen(false)}
                  className="p-1 hover:bg-slate-200 dark:hover:bg-[#252736] rounded-full text-slate-500 hover:text-slate-800 dark:hover:text-white transition-colors cursor-pointer"
                  title="Cerrar"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Lista de teléfonos uno debajo del otro */}
              <div className="overflow-y-auto custom-scrollbar divide-y divide-slate-200/80 dark:divide-[#2E303E]">
                {CESFAM_PHONES.map((item, idx) => {
                  const fieldKey = `fono_${idx}`;
                  return (
                    <div
                      key={item.lugar}
                      className={`px-4 py-2.5 flex items-center justify-between gap-3 ${
                        idx % 2 === 0
                          ? 'bg-white dark:bg-[#1A1B26]'
                          : 'bg-slate-50/90 dark:bg-[#202231]'
                      }`}
                    >
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 truncate">
                        {item.lugar}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-900/35 border border-sky-200/80 dark:border-sky-700/60 text-sky-700 dark:text-sky-300 font-mono font-bold text-xs tabular-nums">
                          {item.fono}
                        </span>
                        <button
                          type="button"
                          onClick={() => copyToClipboard(item.fono, fieldKey)}
                          className="p-1 text-slate-400 hover:text-sky-600 rounded transition-colors cursor-pointer"
                          title={`Copiar ${item.fono}`}
                        >
                          {copiedField === fieldKey ? (
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Footer */}
              <div className="px-4 py-2.5 bg-slate-50 dark:bg-[#16161E] border-t border-slate-200 dark:border-[#2E303E] shrink-0">
                <button
                  type="button"
                  onClick={() => setIsPhonesModalOpen(false)}
                  className="w-full py-1.5 px-4 bg-sky-600 hover:bg-sky-700 text-white font-bold rounded-xl text-xs transition-colors cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

        {/* Custom Scrollbar Styles */}
        <style>{`
        .custom-scrollbar::-webkit-scrollbar { width: 5px; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background-color: #cbd5e1; border-radius: 4px; }
        .custom-scrollbar::-webkit-scrollbar-track { background-color: transparent; }
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes scaleUp {
          from { opacity: 0; transform: scale(0.95); }
          to { opacity: 1; transform: scale(1); }
        }
        .animate-fadeIn {
          animation: fadeIn 0.2s ease-out forwards;
        }
        .animate-scaleUp {
          animation: scaleUp 0.2s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
      `}</style>

      </aside>
      {/* Mobile Drawer (sliding from left) for smartphones / vertical orientation */}
      {isMobileDrawerOpen && (
        <div className="fixed inset-0 z-[999] md:hidden flex justify-start">
          {/* Backdrop Overlay */}
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-xs transition-opacity duration-300"
            onClick={onCloseMobileDrawer}
          />

          {/* Drawer Panel */}
          <div
            className="relative w-[85%] max-w-[340px] h-full bg-[#f8fafc] text-slate-800 shadow-2xl flex flex-col z-10 animate-slideInLeft border-r border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header with User Info and Close Button */}
            <div className="p-4 bg-white border-b border-slate-200 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="relative shrink-0">
                  {profilePictureUrl ? (
                    <img src={profilePictureUrl} className="w-10 h-10 rounded-full object-cover ring-2 ring-sky-500/30" alt="Avatar" />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-sky-600 text-white font-bold text-sm flex items-center justify-center uppercase">
                      {(profileName || loggedInUser?.fullName || 'U').charAt(0)}
                    </div>
                  )}
                  <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white"></span>
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="text-sm font-bold text-slate-900 truncate">
                    {getPrefix(loggedInUser?.profession, profileName || loggedInUser?.fullName)}{profileName || loggedInUser?.fullName || 'Usuario'}
                  </span>
                  <span className="text-xs text-sky-700 font-semibold truncate">
                    {loggedInUser?.cesfam || 'CESFAM San Juan'} {computerSector || loggedInUser?.sector ? `• ${computerSector || loggedInUser?.sector}` : ''}
                  </span>
                </div>
              </div>
              <button
                onClick={onCloseMobileDrawer}
                className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
                title="Cerrar menú"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Navigation Options */}
            <div className="flex-1 overflow-y-auto px-3 py-3 space-y-4 custom-scrollbar">
              {/* Direct Quick Nav */}
              <div className="space-y-1 text-left">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-2 pb-0.5 text-left">
                  Navegación Rápida
                </div>
                <button
                  onClick={() => {
                    onSelectMenuItem('menu');
                    onCloseMobileDrawer?.();
                  }}
                  className={`w-full flex items-center justify-start text-left gap-3 px-3 py-2.5 rounded-xl font-bold text-xs tracking-tight transition-all cursor-pointer ${currentView === 'menu'
                    ? 'bg-gradient-to-r from-sky-600 to-sky-700 text-white shadow-sm'
                    : 'text-slate-700 hover:bg-slate-200/60'
                    }`}
                >
                  <Home className="w-4 h-4 shrink-0" />
                  <span className="text-left">Inicio</span>
                </button>

                <button
                  onClick={() => {
                    onSelectMenuItem('chat');
                    onCloseMobileDrawer?.();
                  }}
                  className={`w-full flex items-center justify-between text-left px-3 py-2.5 rounded-xl font-bold text-xs tracking-tight transition-all cursor-pointer ${currentView === 'chat'
                    ? 'bg-gradient-to-r from-sky-600 to-sky-700 text-white shadow-sm'
                    : 'text-slate-700 hover:bg-slate-200/60'
                    }`}
                >
                  <div className="flex items-center justify-start text-left gap-3 min-w-0">
                    <MessageSquare className="w-4 h-4 shrink-0 text-sky-600" />
                    <span className="text-left truncate">Chat y Mensajería</span>
                  </div>
                  <span className="text-[10px] bg-sky-100 text-sky-800 font-bold px-2 py-0.5 rounded-full shrink-0">
                    Pestaña
                  </span>
                </button>

                <button
                  onClick={() => {
                    onSelectMenuItem('dashboard');
                    onCloseMobileDrawer?.();
                  }}
                  className={`w-full flex items-center justify-start text-left gap-3 px-3 py-2.5 rounded-xl font-bold text-xs tracking-tight transition-all cursor-pointer ${currentView === 'dashboard'
                    ? 'bg-gradient-to-r from-sky-600 to-sky-700 text-white shadow-sm'
                    : 'text-slate-700 hover:bg-slate-200/60'
                    }`}
                >
                  <LayoutDashboard className="w-4 h-4 shrink-0" />
                  <span className="text-left">Dashboard</span>
                </button>

                <button
                  onClick={() => {
                    onSelectMenuItem('misPacientes');
                    onCloseMobileDrawer?.();
                  }}
                  className={`w-full flex items-center justify-start text-left gap-3 px-3 py-2.5 rounded-xl font-bold text-xs tracking-tight transition-all cursor-pointer ${currentView === 'misPacientes'
                    ? 'bg-gradient-to-r from-sky-600 to-sky-700 text-white shadow-sm'
                    : 'text-slate-700 hover:bg-slate-200/60'
                    }`}
                >
                  <Users className="w-4 h-4 shrink-0" />
                  <span className="text-left">Mis Pacientes</span>
                </button>

                <button
                  onClick={() => {
                    onSelectMenuItem('sapu');
                    onCloseMobileDrawer?.();
                  }}
                  className={`w-full flex items-center justify-start text-left gap-3 px-3 py-2.5 rounded-xl font-bold text-xs tracking-tight transition-all cursor-pointer ${currentView === 'sapu'
                    ? 'bg-gradient-to-r from-sky-600 to-sky-700 text-white shadow-sm'
                    : 'text-slate-700 hover:bg-slate-200/60'
                    }`}
                >
                  <Hospital className="w-4 h-4 shrink-0" />
                  <span className="text-left">Portal Clínico SAPU</span>
                </button>
              </div>

              {/* Categorías y Fichas */}
              <div className="space-y-3 pt-1">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-2">
                  Secciones y Fichas
                </div>
                {menuCategories.map(cat => {
                  const isOpen = openCategories[cat.id];
                  const CatIcon = cat.icon;

                  if (cat.directView || cat.onAction) {
                    const isSelectedDirect = Boolean(cat.directView && currentView === cat.directView);
                    return (
                      <button
                        key={`drawer-cat-${cat.id}`}
                        onClick={() => {
                          if (cat.onAction) {
                            cat.onAction();
                          } else if (cat.directView) {
                            onSelectMenuItem(cat.directView);
                          }
                          onCloseMobileDrawer?.();
                        }}
                        className={`w-full flex items-center gap-2.5 px-3 py-2 text-left font-bold text-xs tracking-tight rounded-xl transition-colors cursor-pointer ${
                          isSelectedDirect
                            ? 'bg-sky-600 text-white shadow-xs'
                            : 'text-slate-700 hover:bg-slate-200/60'
                        }`}
                      >
                        <CatIcon className={`w-4 h-4 shrink-0 ${isSelectedDirect ? 'text-white' : 'text-sky-600'}`} />
                        <span className="truncate">{cat.label}</span>
                      </button>
                    );
                  }

                  const isNinoSanoCat = cat.id === 'nino_sano';
                  const showAllNinoSano = openCategories['nino_sano_all'];
                  const medicalNinoSanoTypes = ['fichaControlNinoSano1Mes', 'fichaControlNinoSano3Mes', 'fichaControlNinoSano6Anos'];
                  const drawerItems = isNinoSanoCat && !showAllNinoSano && cat.items
                    ? cat.items.filter(item => medicalNinoSanoTypes.includes(item.view || ''))
                    : cat.items;

                  return (
                    <div key={`drawer-cat-${cat.id}`} className="space-y-1">
                      <button
                        onClick={() => toggleCategory(cat.id)}
                        className="w-full flex items-center justify-between px-3 py-2 text-left text-slate-700 font-bold text-xs tracking-tight hover:bg-slate-200/60 rounded-xl transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <CatIcon className="w-4 h-4 text-sky-600 shrink-0" />
                          <span className="truncate">{cat.label}</span>
                        </div>
                        {isOpen ? (
                          <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                      </button>

                      {isOpen && (
                        <div className="space-y-1 pl-3 pr-1">
                          {drawerItems && drawerItems.map(item => {
                            const isSelectedItem = currentView === item.view;
                            const ItemIcon = item.icon;
                            return (
                              <button
                                key={`drawer-item-${item.id}`}
                                onClick={() => {
                                  if (item.view) {
                                    onSelectMenuItem(item.view);
                                    onCloseMobileDrawer?.();
                                  } else if (item.isExternalLink && item.externalLinkId) {
                                    if (item.externalLinkId === 'drive') {
                                      const sector = loggedInUser?.sector || computerSector || 'Verde';
                                      const driveUrl = DRIVE_LINKS[sector] || DRIVE_LINKS['Verde'];
                                      window.open(driveUrl, '_blank');
                                    } else {
                                      setActiveModalLink(item.externalLinkId as keyof typeof EXTERNAL_LINKS_DATA);
                                    }
                                    onCloseMobileDrawer?.();
                                  }
                                }}
                                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer ${isSelectedItem
                                  ? 'bg-sky-600 text-white font-bold shadow-xs'
                                  : 'text-slate-600 hover:bg-slate-200/60'
                                  }`}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <ItemIcon className={`w-3.5 h-3.5 shrink-0 ${isSelectedItem ? 'text-white' : 'text-slate-500'}`} />
                                  <span className="truncate">{item.label}</span>
                                </div>
                                {item.isExternalLink && <ExternalLink className="w-3 h-3 text-slate-400 shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Footer with Edit Profile and Logout */}
            <div className="p-3 bg-white border-t border-slate-200 space-y-2 shrink-0 text-left">
              <button
                onClick={() => {
                  onEditProfile();
                  onCloseMobileDrawer?.();
                }}
                className="w-full flex items-center justify-start text-left gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
              >
                <User className="w-4 h-4 text-slate-500 shrink-0" />
                <span className="text-left">Editar Perfil</span>
              </button>
              <button
                onClick={() => {
                  onLogout();
                  onCloseMobileDrawer?.();
                }}
                className="w-full flex items-center justify-start text-left gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold text-red-600 bg-red-50 hover:bg-red-100 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4 text-red-500 shrink-0" />
                <span className="text-left">Cerrar Sesión</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default Sidebar;
