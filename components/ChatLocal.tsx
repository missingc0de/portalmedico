import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { db } from '../services/firebase';
import { collection, addDoc, query, orderBy, limit, onSnapshot, serverTimestamp, doc, setDoc, deleteDoc, getDoc, where, getDocs } from 'firebase/firestore';
import { User, CESFAM, Profession, Sector } from '../types';
import { users as allUsersData } from '../data/userData';
import { SSVBrowserWindow } from './SSVBrowserWindow';
import { CYBBrowserWindow } from './CYBBrowserWindow';
import { NotesWindow } from './NotesWindow';
import { CalculatorWindow } from './CalculatorWindow';
import { DriveEcicepWindow } from './DriveEcicepWindow';
import { GmailWindow } from './GmailWindow';
import { soundService } from '../services/soundService';
import { LoginToast } from './LoginToast';
import { showUserConnectNotification, showChatMessageNotification, showChatNudgeNotification, requestNotificationPermission, isPhoneDevice } from '../services/notificationService';
import { App as CapApp } from '@capacitor/app';
import {
  Download,
  Trash2,
  Copy,
  Check,
  FileText,
  Image as ImageIcon,
  ExternalLink,
  Smartphone,
  X,
  Paperclip,
  Mic,
  Radio,
  Play,
  Square,
  Volume2
} from 'lucide-react';
import {
  PcTransferItem,
  getAllLocalTransfers,
  deleteLocalTransfer,
  clearAllLocalTransfers,
  markLocalTransferAsRead,
  listenAndConsumePcTransfers,
  saveFileToRecibidosFolder,
  DEFAULT_RECIBIDOS_FOLDER_NAME,
  setBrowserDownloadFolder,
  hasNativeFolderAccess
} from '../services/pcTransferService';

interface Message {
  id: string;
  text: string;
  senderName: string;
  senderUsername: string; // added to identify user distinct from Name
  receiverUsername?: string; // added for private messages
  senderProfession: string;
  senderBox?: string;
  senderSector?: string;
  isNudge?: boolean;
  isPtt?: boolean;
  audioData?: string;
  audioDuration?: number;
  timestamp: any;
  sharedId?: string;
  status?: 'sent' | 'received' | 'read';
}

interface PresenceUser {
  id: string; // username
  fullName: string;
  profession: string;
  box: string;
  sector: string;
  lastSeen: any;
  cesfam?: string;
  status?: string;
  profilePictureUrl?: string;
  typingTo?: string; // canal activo de escritura "general" o username
  presenceStatus?: string;
}

interface UserProfile {
  visibleName: string;
  status: string;
  profilePictureUrl?: string; // added to local profile state
}

interface ChatLocalProps {
  loggedInUser: User;
  computerBox: string;
  computerSector: string;
  isLowResources?: boolean;
  onViewSocialProfile?: (username: string) => void;
  onOpenMyProfile?: () => void;
  isDriveOpen: boolean;
  setIsDriveOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isCalcOpen: boolean;
  setIsCalcOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isNotesOpen: boolean;
  setIsNotesOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isDedicatedTab?: boolean;
}

const PROFESSION_ALIAS_LIST = [
  'médicos', 'enfermeras', 'nutricionistas', 'psicólogas',
  'kinesiologos', 'matronas', 'tens', 'quimicos',
  'asistentesocial', 'administrativos'
];

export const getCesfamInitials = (cesfam?: string) => {
  if (!cesfam) return null;
  const upper = cesfam.toUpperCase();
  if (upper.includes('SAN JUAN')) return 'SJ';
  if (upper.includes('TIERRAS BLANCAS')) return 'TB';
  if (upper.includes('LILA CORTÉS')) return 'LC';
  if (upper.includes('TONGOY')) return 'TG';
  if (upper.includes('SANTA CECILIA')) return 'SC';
  if (upper.includes('SERGIO AGUILAR')) return 'SA';
  if (upper.includes('EL SAUCE')) return 'ES';
  if (upper.includes('PUNTA MIRA')) return 'PM';
  if (upper.includes('PAN DE AZÚCAR')) return 'PA';
  const parts = upper.split(' ').filter(p => p.length > 2 && p !== 'CESFAM');
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  if (parts.length === 1 && parts[0].length >= 2) return parts[0].substring(0, 2).toUpperCase();
  return upper.substring(0, 2);
};

const PROFESSION_TAGS: Record<string, string[]> = {
  'medicina': ['@médicos', '@medicos', '@doctores'],
  'enfermeria': ['@enfermeras', '@enfermeros', '@enfermería'],
  'nutricion': ['@nutricionistas', '@nutricionista'],
  'psicologia': ['@psicólogas', '@psicologas', '@psicólogos', '@psicologos'],
  'kinesiologo': ['@kinesiologos', '@kinesiólogos'],
  'matroneria': ['@matronas', '@matrones'],
  'tens': ['@tens'],
  'quimico_farmaceutico': ['@quimicos', '@farmaceuticos'],
  'asistente_social': ['@asistentesocial', '@asistentes'],
  'administrativo': ['@administrativos']
};

const normalizeText = (text: string) => {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
};

const MSN_EMOTICONS: Array<{ code: string; emoji: string; label: string; pattern: RegExp }> = [
  { code: ':)', emoji: '🙂', label: 'Sonrisa', pattern: /:\)/g },
  { code: ':D', emoji: '😃', label: 'Carcajada', pattern: /:D/g },
  { code: ';)', emoji: '😉', label: 'Guiño', pattern: /;\)/g },
  { code: ':\'(', emoji: '😢', label: 'Llorando', pattern: /:'\(/g },
  { code: ':(', emoji: '🙁', label: 'Triste', pattern: /:\(/g },
  { code: ':P', emoji: '😛', label: 'Lengua', pattern: /:P\b/gi },
  { code: '(H)', emoji: '😎', label: 'Cool', pattern: /\(H\)/gi },
  { code: ':@', emoji: '😡', label: 'Enojado', pattern: /:@/g },
  { code: ':$', emoji: '😳', label: 'Sonrojado', pattern: /:\$/g },
  { code: ':S', emoji: '😖', label: 'Confundido', pattern: /:S\b/gi },
  { code: ':O', emoji: '😮', label: 'Sorprendido', pattern: /(^|\s):O\b/gi },
  { code: ':|', emoji: '😐', label: 'Serio', pattern: /:\|/g },
  { code: '|-)', emoji: '😴', label: 'Con sueño', pattern: /\|-\)/g },
  { code: '(6)', emoji: '😈', label: 'Diablito', pattern: /\(6\)/g },
  { code: '(A)', emoji: '😇', label: 'Angelito', pattern: /\(A\)/gi },
  { code: '(L)', emoji: '❤️', label: 'Corazón', pattern: /\(L\)/gi },
  { code: '(U)', emoji: '💔', label: 'Corazón roto', pattern: /\(U\)/gi },
  { code: '(K)', emoji: '💋', label: 'Beso', pattern: /\(K\)/gi },
  { code: '({)', emoji: '🤗', label: 'Abrazo', pattern: /\(\{\)|\(\}\)/g },
  { code: '(Y)', emoji: '👍', label: 'Pulgar arriba', pattern: /\(Y\)/gi },
  { code: '(N)', emoji: '👎', label: 'Pulgar abajo', pattern: /\(N\)/gi },
  { code: '(h5)', emoji: '🙌', label: 'Choca esos cinco', pattern: /\(h5\)/gi },
  { code: '(yn)', emoji: '🤞', label: 'Dedos cruzados', pattern: /\(yn\)/gi },
  { code: '(8)', emoji: '🎵', label: 'Música', pattern: /\(8\)/g },
  { code: 'k9', emoji: '🐶', label: 'Perrito (K9)', pattern: /\(k9\)|\(&\)|\bk9\b/gi },
  { code: '(@)', emoji: '🐱', label: 'Gatito', pattern: /\(@\)/g },
  { code: '(C)', emoji: '☕', label: 'Café', pattern: /\(C\)/gi },
  { code: '(B)', emoji: '🍺', label: 'Cerveza', pattern: /\(B\)/gi },
  { code: '(D)', emoji: '🍸', label: 'Cóctel', pattern: /\(D\)/gi },
  { code: '(pi)', emoji: '🍕', label: 'Pizza', pattern: /\(pi\)/gi },
  { code: '(^)', emoji: '🎂', label: 'Torta', pattern: /\(\^\)/g },
  { code: '(G)', emoji: '🎁', label: 'Regalo', pattern: /\(G\)/gi },
  { code: '(F)', emoji: '🌹', label: 'Rosa', pattern: /\(F\)/gi },
  { code: '(W)', emoji: '🥀', label: 'Rosa marchita', pattern: /\(W\)/gi },
  { code: '(I)', emoji: '💡', label: 'Idea', pattern: /\(I\)/gi },
  { code: '(*)', emoji: '⭐', label: 'Estrella', pattern: /\(\*\)/g },
  { code: '(#)', emoji: '☀️', label: 'Sol', pattern: /\(#\)/g },
  { code: '(S)', emoji: '🌙', label: 'Luna', pattern: /\(S\)/gi },
  { code: '(R)', emoji: '🌈', label: 'Arcoíris', pattern: /\(R\)/gi },
  { code: '(st)', emoji: '🌧️', label: 'Lluvia', pattern: /\(st\)/gi },
  { code: '(O)', emoji: '⏰', label: 'Reloj', pattern: /\(O\)/gi },
  { code: '(T)', emoji: '📞', label: 'Teléfono', pattern: /\(T\)/gi },
  { code: '(P)', emoji: '📷', label: 'Cámara', pattern: /\(P\)/gi },
  { code: '(co)', emoji: '💻', label: 'Computador', pattern: /\(co\)/gi },
  { code: '(au)', emoji: '🚗', label: 'Auto', pattern: /\(au\)/gi },
  { code: '(ap)', emoji: '✈️', label: 'Avión', pattern: /\(ap\)/gi },
  { code: '(so)', emoji: '⚽', label: 'Pelota', pattern: /\(so\)/gi },
  { code: '(mo)', emoji: '💰', label: 'Dinero', pattern: /\(mo\)/gi },
];

const replaceEmojis = (text: string) => {
  let t = text;
  for (const em of MSN_EMOTICONS) {
    if (em.code === ':O') {
      t = t.replace(em.pattern, `$1${em.emoji}`);
    } else {
      t = t.replace(em.pattern, em.emoji);
    }
  }
  return t;
};

const MsnDefaultAvatar = () => (
  <div className="w-full h-full bg-gradient-to-b from-white to-slate-200 relative p-[5%] shadow-inner flex flex-col items-center justify-end overflow-hidden border border-slate-300">
    <div className="w-[45%] aspect-square bg-gradient-to-b from-green-300 to-green-500 rounded-full mb-[5%] shadow-sm"></div>
    <div className="w-[90%] h-[40%] bg-gradient-to-t from-green-400 to-green-500 rounded-t-full shadow-sm"></div>
  </div>
);

export const LinkedInDefaultAvatar = () => (
  <div className="w-full h-full bg-[#e8e4df] flex items-center justify-center relative overflow-hidden">
    {/* Head */}
    <div className="w-[42%] h-[42%] rounded-full bg-[#788ea5] absolute top-[18%]"></div>
    {/* Shoulders */}
    <div className="w-[72%] h-[36%] rounded-t-full bg-[#788ea5] absolute bottom-0"></div>
  </div>
);

export const renderStatusBadge = (presenceStatus?: string, borderClass = "border-2 border-white") => {
  const baseClass = `absolute -bottom-0.5 -right-0.5 rounded-full ${borderClass} flex items-center justify-center shrink-0`;
  if (!presenceStatus || presenceStatus === 'online') {
    return <div className={`${baseClass} w-3.5 h-3.5 bg-emerald-600`} title="Disponible"></div>;
  }
  return <div className={`${baseClass} w-3.5 h-3.5 bg-slate-400`} title="Desconectado"></div>;
};

export const getSectorColorClass = (sector?: string) => {
  if (!sector) return 'bg-red-500 border-red-600';
  const s = normalizeText(sector);
  if (s.includes('naranj') || s.includes('orange')) {
    return 'bg-orange-500 border-orange-600';
  }
  if (s.includes('verd') || s.includes('green')) {
    return 'bg-emerald-500 border-emerald-600';
  }
  if (s.includes('amarill') || s.includes('yellow')) {
    return 'bg-amber-400 border-amber-500';
  }
  // Por defecto rojo
  return 'bg-red-500 border-red-600';
};

// Walkie-talkie / Zello-style tone feedback using Web Audio API
const playPttBeep = (type: 'start' | 'end' | 'incoming') => {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const now = ctx.currentTime;

    if (type === 'start') {
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.exponentialRampToValueAtTime(1180, now + 0.06);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.095);
    } else if (type === 'incoming') {
      osc.frequency.setValueAtTime(720, now);
      osc.frequency.setValueAtTime(1080, now + 0.055);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.125);
    } else {
      // Roger beep on release / end of transmission
      osc.frequency.setValueAtTime(980, now);
      osc.frequency.exponentialRampToValueAtTime(660, now + 0.075);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.1);
    }

    setTimeout(() => {
      try { ctx.close(); } catch { }
    }, 250);
  } catch {
    // AudioContext unavailable or blocked
  }
};

export const ChatLocal: React.FC<ChatLocalProps> = ({
  loggedInUser,
  computerBox,
  computerSector,
  isLowResources = false,
  onViewSocialProfile,
  onOpenMyProfile,
  isDriveOpen,
  setIsDriveOpen,
  isCalcOpen,
  setIsCalcOpen,
  isNotesOpen,
  setIsNotesOpen,
  isDedicatedTab = false
}) => {
  const [isOpen, setIsOpen] = useState(isDedicatedTab ? true : false);

  useEffect(() => {
    if (isDedicatedTab) {
      setIsOpen(true);
    }
  }, [isDedicatedTab]);
  const [isSSVBrowserOpen, setIsSSVBrowserOpen] = useState(false);
  const [isCYBBrowserOpen, setIsCYBBrowserOpen] = useState(false);
  const [isGmailOpen, setIsGmailOpen] = useState(false);
  const [isCopilotOpen, setIsCopilotOpen] = useState(false);
  const [activeChannel, setActiveChannel] = useState<string>('general');
  const [currentPane, setCurrentPane] = useState<'list' | 'chat'>('list');
  const [showContacts, setShowContacts] = useState(false);
  const [activeTabSub, setActiveTabSub] = useState<'mensajes' | 'contactos'>('mensajes');
  const [messagesGeneral, setMessagesGeneral] = useState<Message[]>([]);
  const [messagesPrivate, setMessagesPrivate] = useState<Message[]>([]);
  const [onlineUsers, setOnlineUsers] = useState<PresenceUser[]>([]);
  const [historicalUsers, setHistoricalUsers] = useState<PresenceUser[]>([]);
  const [channelUnread, setChannelUnread] = useState<Record<string, { count: number, lastTime: any }>>({});
  const [searchTerm, setSearchTerm] = useState('');
  const [newMessage, setNewMessage] = useState('');
  const [unreadCount, setUnreadCount] = useState(0);
  const [isShaking, setIsShaking] = useState(false);
  const [showEmojis, setShowEmojis] = useState(false);

  // Received Transfers from Phone (Enviar a PC)
  const [receivedTransfers, setReceivedTransfers] = useState<PcTransferItem[]>([]);
  const [copiedTextId, setCopiedTextId] = useState<string | null>(null);
  const [viewingImageModal, setViewingImageModal] = useState<{ url: string; name: string } | null>(null);

  const loadLocalTransfers = useCallback(async () => {
    if (!loggedInUser?.username) return;
    try {
      const items = await getAllLocalTransfers(loggedInUser.username);
      setReceivedTransfers(items);
    } catch (e) {
      console.warn('Error loading local transfers:', e);
    }
  }, [loggedInUser?.username]);

  useEffect(() => {
    loadLocalTransfers();
    const handleTransferEvt = () => {
      loadLocalTransfers();
      try {
        soundService.play('/download.mp3');
      } catch (e) {
        console.warn('Error playing download sound:', e);
      }
      if (!isOpenRef.current || activeChannelRef.current !== 'archivos_recibidos') {
        setUnreadCount(prev => prev + 1);
      }
    };
    window.addEventListener('pc-transfer-received', handleTransferEvt);
    return () => {
      window.removeEventListener('pc-transfer-received', handleTransferEvt);
    };
  }, [loadLocalTransfers]);

  // Mark transfers as read when entering 'archivos_recibidos'
  useEffect(() => {
    if (isOpen && activeChannel === 'archivos_recibidos') {
      receivedTransfers.forEach(t => {
        if (!t.read) markLocalTransferAsRead(t.id, loggedInUser.username);
      });
    }
  }, [isOpen, activeChannel, receivedTransfers, loggedInUser.username]);

  const unreadTransfersCount = useMemo(() => {
    return receivedTransfers.filter(t => !t.read).length;
  }, [receivedTransfers]);

  const lastReceivedTransfer = useMemo(() => {
    return receivedTransfers.length > 0 ? receivedTransfers[0] : null;
  }, [receivedTransfers]);

  const handleDeleteTransfer = async (id: string) => {
    await deleteLocalTransfer(id, loggedInUser.username);
    setReceivedTransfers(prev => prev.filter(x => x.id !== id));
  };

  const handleClearAllTransfers = async () => {
    if (!window.confirm('¿Deseas vaciar el historial de archivos recibidos de este computador?')) return;
    await clearAllLocalTransfers(loggedInUser.username);
    setReceivedTransfers([]);
  };

  const handleCopyText = (txt: string, id: string) => {
    navigator.clipboard.writeText(txt);
    setCopiedTextId(id);
    setTimeout(() => setCopiedTextId(null), 2000);
  };

  const triggerDownload = async (dataUrl: string, filename: string) => {
    await saveFileToRecibidosFolder(filename, dataUrl, false);
  };

  const handleDownloadTextAsFile = async (text: string, timestamp: number, senderName: string) => {
    const dateObj = new Date(timestamp || Date.now());
    const yyyy = dateObj.getFullYear();
    const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
    const dd = String(dateObj.getDate()).padStart(2, '0');
    const hh = String(dateObj.getHours()).padStart(2, '0');
    const min = String(dateObj.getMinutes()).padStart(2, '0');
    const ss = String(dateObj.getSeconds()).padStart(2, '0');
    const dateStr = `${dd}/${mm}/${yyyy}`;
    const timeStr = `${hh}:${min}:${ss}`;
    const timeStampTag = `${yyyy}${mm}${dd}_${hh}${min}${ss}`;
    const txtFilename = `Texto_${timeStampTag}.txt`;
    const txtContent = `=====================================================
PORTAL MÉDICO - TEXTO RECIBIDO DESDE DISPOSITIVO MÓVIL
=====================================================
Fecha de recepción: ${dateStr}
Hora de recepción:  ${timeStr} hrs
Remitente:          ${senderName}
=====================================================

MENSAJE / TEXTO:
-----------------------------------------------------
${text}

=====================================================
Guardado en:
Descargas / ${DEFAULT_RECIBIDOS_FOLDER_NAME}
=====================================================
`;
    await saveFileToRecibidosFolder(txtFilename, undefined, true, txtContent);
  };

  const formatFileSize = (bytes: number): string => {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  // Profile modales and state
  const [myProfile, setMyProfile] = useState<UserProfile>({ visibleName: '', status: '' });

  // User profile edit states
  const [isProfileExpanded, setIsProfileExpanded] = useState(false);
  const [isAvatarAnimating, setIsAvatarAnimating] = useState(false);

  const [profileFullName, setProfileFullName] = useState(loggedInUser.fullName);
  const [profileRut, setProfileRut] = useState(loggedInUser.rut || '');
  const [profileCesfam, setProfileCesfam] = useState<CESFAM>(loggedInUser.cesfam);
  const [profileProfession, setProfileProfession] = useState<Profession>(loggedInUser.profession);
  const [profileSector, setProfileSector] = useState<Sector>(loggedInUser.sector || 'No especificado');
  const [profileElectronicSignature, setProfileElectronicSignature] = useState(loggedInUser.electronicSignature || '');
  const [profileCurrentPassword, setProfileCurrentPassword] = useState('');
  const [profileNewPassword, setProfileNewPassword] = useState('');
  const [profileConfirmNewPassword, setProfileConfirmNewPassword] = useState('');
  const [profileErrors, setProfileErrors] = useState<Record<string, string>>({});
  const [profileShowPasswordFields, setProfileShowPasswordFields] = useState(false);
  const [profilePic, setProfilePic] = useState(loggedInUser.profilePictureUrl || '');
  const [profileVisibleName, setProfileVisibleName] = useState(loggedInUser.fullName);
  const [profileStatus, setProfileStatus] = useState('');
  const [profilePresenceStatus, setProfilePresenceStatus] = useState<'online'>('online');

  const [viewingProfileOf, setViewingProfileOf] = useState<PresenceUser | null>(null);
  const [viewedUserProfile, setViewedUserProfile] = useState<UserProfile | null>(null);

  // Autocomplete state
  const [mentionQuery, setMentionQuery] = useState<{ text: string, index: number } | null>(null);
  const [mentionSuggestions, setMentionSuggestions] = useState<string[]>([]);
  const [selectedSuggestionIndex, setSelectedSuggestionIndex] = useState(0);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const isFirstLoadGeneral = useRef(true);
  const isFirstLoadPrivate = useRef(true);

  const isOpenRef = useRef(isOpen);
  const activeChannelRef = useRef(activeChannel);

  const sessionStartTime = useRef(Date.now());

  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const processedNudges = useRef<Set<string>>(new Set());

  // --- PTT (Push-To-Talk / Walkie-Talkie) states & refs ---
  const [isRecordingPtt, setIsRecordingPtt] = useState(false);
  const [pttRecordSeconds, setPttRecordSeconds] = useState(0);
  const [isSendingPtt, setIsSendingPtt] = useState(false);
  const [pttError, setPttError] = useState<string | null>(null);
  const [playingPttId, setPlayingPttId] = useState<string | null>(null);
  const [activeIncomingPtt, setActiveIncomingPtt] = useState<{ id: string; senderName: string; senderUsername: string } | null>(null);

  const isPressingPttRef = useRef(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const pttStartTimeRef = useRef<number>(0);
  const pttTimerIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pttMaxTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pttTargetChannelRef = useRef<string>('');

  const processedPttIdsRef = useRef<Set<string>>(new Set());
  const pttPlaybackQueueRef = useRef<Message[]>([]);
  const isPlayingPttQueueRef = useRef<boolean>(false);
  const currentPttAudioRef = useRef<HTMLAudioElement | null>(null);

  const stopCurrentPttAudio = useCallback(() => {
    if (currentPttAudioRef.current) {
      try {
        currentPttAudioRef.current.onended = null;
        currentPttAudioRef.current.onerror = null;
        currentPttAudioRef.current.pause();
        currentPttAudioRef.current.src = '';
      } catch { }
      currentPttAudioRef.current = null;
    }
    isPlayingPttQueueRef.current = false;
    setPlayingPttId(null);
    setActiveIncomingPtt(null);
  }, []);

  const processPttQueue = useCallback(() => {
    if (isPlayingPttQueueRef.current) return;
    const nextMsg = pttPlaybackQueueRef.current.shift();
    if (!nextMsg || !nextMsg.audioData) {
      setActiveIncomingPtt(null);
      return;
    }

    isPlayingPttQueueRef.current = true;
    setPlayingPttId(nextMsg.id);
    setActiveIncomingPtt({
      id: nextMsg.id,
      senderName: nextMsg.senderName || nextMsg.senderUsername,
      senderUsername: nextMsg.senderUsername,
    });

    playPttBeep('incoming');

    setTimeout(() => {
      try {
        const audio = new Audio(nextMsg.audioData!);
        audio.volume = 1.0;
        currentPttAudioRef.current = audio;

        const finish = () => {
          if (currentPttAudioRef.current === audio) {
            currentPttAudioRef.current = null;
          }
          isPlayingPttQueueRef.current = false;
          setPlayingPttId(null);
          setActiveIncomingPtt(null);
          playPttBeep('end');
          setTimeout(() => processPttQueue(), 180);
        };

        audio.onended = finish;
        audio.onerror = finish;

        const playPromise = audio.play();
        if (playPromise !== undefined) {
          playPromise.catch((err) => {
            console.warn('PTT autoplay blocked or failed:', err);
            finish();
          });
        }
      } catch (err) {
        console.warn('Error creating PTT audio:', err);
        isPlayingPttQueueRef.current = false;
        setPlayingPttId(null);
        setActiveIncomingPtt(null);
        processPttQueue();
      }
    }, 140);
  }, []);

  const enqueueIncomingPtt = useCallback((msg: Message) => {
    if (!msg.isPtt || !msg.audioData || !msg.id) return;
    if (msg.senderUsername?.toLowerCase().trim() === loggedInUser.username?.toLowerCase().trim()) return;
    if (processedPttIdsRef.current.has(msg.id)) return;

    processedPttIdsRef.current.add(msg.id);
    pttPlaybackQueueRef.current.push(msg);
    processPttQueue();
  }, [loggedInUser.username, processPttQueue]);

  const handleTogglePlayPttMessage = useCallback((msg: Message) => {
    if (!msg.audioData) return;
    if (playingPttId === msg.id) {
      stopCurrentPttAudio();
      return;
    }
    stopCurrentPttAudio();
    try {
      const audio = new Audio(msg.audioData);
      audio.volume = 1.0;
      currentPttAudioRef.current = audio;
      setPlayingPttId(msg.id);
      audio.onended = () => {
        if (currentPttAudioRef.current === audio) currentPttAudioRef.current = null;
        setPlayingPttId(null);
      };
      audio.onerror = () => {
        if (currentPttAudioRef.current === audio) currentPttAudioRef.current = null;
        setPlayingPttId(null);
      };
      audio.play().catch((err) => {
        console.warn('Error playing PTT message:', err);
        setPlayingPttId(null);
      });
    } catch (err) {
      console.warn('Error creating Audio for PTT:', err);
      setPlayingPttId(null);
    }
  }, [playingPttId, stopCurrentPttAudio]);

  // Cleanup PTT recording & playback on unmount
  useEffect(() => {
    return () => {
      if (pttTimerIntervalRef.current) clearInterval(pttTimerIntervalRef.current);
      if (pttMaxTimeoutRef.current) clearTimeout(pttMaxTimeoutRef.current);
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach(t => t.stop());
      }
      stopCurrentPttAudio();
    };
  }, [stopCurrentPttAudio]);

  // Declarative PTT Auto-Play Handler (plays newly received PTT audio immediately)
  useEffect(() => {
    messagesPrivate.forEach(msg => {
      if (msg.isPtt && msg.audioData && msg.senderUsername !== loggedInUser.username && msg.id) {
        if (!processedPttIdsRef.current.has(msg.id)) {
          let msgTime = Date.now();
          if (msg.timestamp) {
            if (typeof msg.timestamp.toMillis === 'function') {
              msgTime = msg.timestamp.toMillis();
            } else if (msg.timestamp.seconds) {
              msgTime = msg.timestamp.seconds * 1000;
            }
          }

          if (msgTime > sessionStartTime.current - 5000) {
            enqueueIncomingPtt(msg);
          } else {
            // Mark historical PTT messages as already processed so they don't auto-play on login
            processedPttIdsRef.current.add(msg.id);
          }
        }
      }
    });
  }, [messagesPrivate, loggedInUser.username, enqueueIncomingPtt]);

  // Preload sounds immediately on mount
  useEffect(() => {
    soundService.preloadAll();
  }, []);

  // Play nudge sound file / notification
  const playNudgeAudio = useCallback(() => {
    soundService.play('/nudge.mp3');
  }, []);

  const triggerNudge = useCallback((senderUsername: string, isGeneral: boolean = false) => {
    setIsOpen(true);
    const targetChannel = isGeneral ? 'general' : `private_${senderUsername}`;
    setActiveChannel(targetChannel);
    setCurrentPane('chat');
    setIsShaking(true);
    setTimeout(() => setIsShaking(false), 650);
  }, []);

  // Declarative Nudge Auto-Open Handler
  useEffect(() => {
    [...messagesPrivate, ...messagesGeneral].forEach(msg => {
      if (msg.isNudge && msg.senderUsername !== loggedInUser.username && msg.id) {
        if (!processedNudges.current.has(msg.id)) {
          processedNudges.current.add(msg.id);
          const isGeneral = !msg.receiverUsername;

          // Only trigger if the nudge is new (timestamp is after session start)
          let msgTime = Date.now();
          if (msg.timestamp) {
            if (typeof msg.timestamp.toMillis === 'function') {
              msgTime = msg.timestamp.toMillis();
            } else if (msg.timestamp.seconds) {
              msgTime = msg.timestamp.seconds * 1000;
            }
          }

          if (msgTime > sessionStartTime.current - 5000) {
            triggerNudge(msg.senderUsername, isGeneral);
          }
        }
      }
    });
  }, [messagesPrivate, messagesGeneral, loggedInUser.username, triggerNudge]);

  interface LoginToastItem {
    id: string;
    username: string;
    fullName: string;
    avatarUrl?: string;
  }
  const [loginToasts, setLoginToasts] = useState<LoginToastItem[]>([]);
  const prevOnlineUsernamesRef = useRef<Set<string>>(new Set());

  // Request notification permission on mount
  useEffect(() => {
    requestNotificationPermission();
  }, []);

  // MSN LOGIN POPUP EFFECT
  const isInitialOnlineSyncDone = useRef(false);

  useEffect(() => {
    const currentOnlineNames = new Set(onlineUsers.map(u => u.id));

    if (!isInitialOnlineSyncDone.current) {
      if (onlineUsers.length > 0) {
        prevOnlineUsernamesRef.current = currentOnlineNames;
        isInitialOnlineSyncDone.current = true;
      }
      return;
    }

    currentOnlineNames.forEach(username => {
      if (!prevOnlineUsernamesRef.current.has(username)) {
        if (String(username).toLowerCase().trim() !== loggedInUser.username.toLowerCase().trim()) {
          const userObj = onlineUsers.find(u => u.id === username) || historicalUsers.find(u => u.id === username) || allUsersData.find(u => u.username.toLowerCase() === username.toLowerCase());
          if (userObj) {
            const avatarUrl = (userObj as any).profilePictureUrl || (userObj as any).avatarUrl;
            const notifType = showUserConnectNotification(userObj.fullName, avatarUrl);
            if (notifType === 'in-app') {
              const toastId = Date.now().toString() + Math.random();
              setLoginToasts(prev => [...prev, { id: toastId, username, fullName: userObj.fullName, avatarUrl: avatarUrl }]);
            }
          }
        }
      }
    });
    prevOnlineUsernamesRef.current = currentOnlineNames;
  }, [onlineUsers, loggedInUser.username]);

  useEffect(() => {
    isOpenRef.current = isOpen;
    // Always reset profile panel when chat closes
    if (!isOpen) {
      setIsProfileExpanded(false);
    }
  }, [isOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isOpen) {
          setIsOpen(false);
          setUnreadCount(0);
        }
        if (isSSVBrowserOpen) {
          setIsSSVBrowserOpen(false);
        }
        if (isCYBBrowserOpen) {
          setIsCYBBrowserOpen(false);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSSVBrowserOpen, isCYBBrowserOpen]);

  useEffect(() => {
    activeChannelRef.current = activeChannel;
    if (isOpen) {
      scrollToBottom();
      setChannelUnread(prev => ({ ...prev, [activeChannel]: { count: 0, lastTime: null } }));
    }
  }, [activeChannel, isOpen]);

  useEffect(() => {
    if (isOpen) {
      scrollToBottom('smooth');
    }
  }, [messagesGeneral, messagesPrivate, isOpen, activeChannel]);

  useEffect(() => {
    if (isOpen && activeChannel.startsWith('private_')) {
      const partnerUsername = activeChannel.replace('private_', '');
      const unreadMsgs = messagesPrivate.filter(m => m.senderUsername === partnerUsername && (m.status === 'sent' || m.status === 'received'));
      if (unreadMsgs.length > 0) {
        unreadMsgs.forEach(m => {
          if (m.sharedId) {
            setDoc(doc(db, 'inbox', loggedInUser.username, 'messages', m.sharedId), { status: 'read' }, { merge: true }).catch(() => { });
            setDoc(doc(db, 'inbox', partnerUsername, 'messages', m.sharedId), { status: 'read' }, { merge: true }).catch(() => { });
          }
        });
        setUnreadCount(prev => Math.max(0, prev - unreadMsgs.length));
      }
    }
  }, [isOpen, activeChannel, messagesPrivate]);

  // Real-time listener for My Profile
  useEffect(() => {
    const unsubscribe = onSnapshot(doc(db, 'user_profiles', loggedInUser.username), (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data();
        const visName = data.visibleName || loggedInUser.fullName;
        const stat = data.status || '';
        const picUrl = data.profilePictureUrl || loggedInUser.profilePictureUrl || '';
        const presStatus = 'online';
        setMyProfile({
          visibleName: visName,
          status: stat,
          profilePictureUrl: picUrl,
          presenceStatus: presStatus
        });
        setProfileVisibleName(visName);
        setProfileStatus(stat);
        setProfilePic(picUrl);
        setProfilePresenceStatus('online');
      } else {
        setMyProfile({
          visibleName: loggedInUser.fullName,
          status: '',
          profilePictureUrl: loggedInUser.profilePictureUrl || '',
          presenceStatus: 'online'
        });
        setProfileVisibleName(loggedInUser.fullName);
        setProfileStatus('');
        setProfilePic(loggedInUser.profilePictureUrl || '');
        setProfilePresenceStatus('online');
      }
    });
    return () => unsubscribe();
  }, [loggedInUser.username, loggedInUser.fullName, loggedInUser.profilePictureUrl]);

  useEffect(() => {
    setProfileFullName(loggedInUser.fullName);
    setProfileRut(loggedInUser.rut || '');
    setProfileCesfam(loggedInUser.cesfam);
    setProfileProfession(loggedInUser.profession);
    setProfileSector(loggedInUser.sector || 'No especificado');
    setProfileElectronicSignature(loggedInUser.electronicSignature || '');
  }, [loggedInUser]);

  // Presence system setup
  useEffect(() => {
    const userPresenceRef = doc(db, 'presence', loggedInUser.username);
    let pingInterval: NodeJS.Timeout;

    const setPresenceOnline = async (updateHistory = false) => {
      try {
        const payload: any = {
          fullName: myProfile.visibleName || loggedInUser.fullName,
          profession: loggedInUser.profession,
          box: computerBox,
          sector: computerSector,
          cesfam: loggedInUser.cesfam || '',
          status: myProfile.status || 'Disponible.',
          presenceStatus: 'online',
          lastSeen: serverTimestamp(),
          lastSeenMs: Date.now()
        };
        if (myProfile.profilePictureUrl) {
          payload.profilePictureUrl = myProfile.profilePictureUrl;
        }
        await setDoc(userPresenceRef, payload, { merge: true });
        if (updateHistory) {
          await setDoc(doc(db, 'chat_users', loggedInUser.username), payload, { merge: true });
        }
      } catch (e) {
        console.error("Error setting presence", e);
      }
    };

    const setPresenceOffline = async () => {
      try {
        await deleteDoc(userPresenceRef);
      } catch (e) {
        console.error("Error deleting presence", e);
      }
    };

    setPresenceOnline(true);

    pingInterval = setInterval(() => {
      setPresenceOnline(false);
    }, 15 * 60 * 1000); // 15 minutos (solo presence, sin reescribir chat_users)

    const handleBeforeUnload = () => setPresenceOffline();

    // Listen to historical users
    const unsubscribeHistory = onSnapshot(query(collection(db, 'chat_users')), (snapshot) => {
      const usersData: PresenceUser[] = [];
      snapshot.forEach((doc) => {
        usersData.push({ id: doc.id, ...doc.data() } as PresenceUser);
      });
      setHistoricalUsers(usersData);
    });
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      if (pingInterval) clearInterval(pingInterval);
      setPresenceOffline();
      unsubscribeHistory();
    };
  }, [loggedInUser.username, loggedInUser.fullName, loggedInUser.profession, loggedInUser.cesfam, computerBox, computerSector, myProfile.status, myProfile.visibleName, myProfile.profilePictureUrl]);

  // Listen to online users
  useEffect(() => {
    const presenceQuery = query(collection(db, 'presence'));
    const unsubscribePresence = onSnapshot(presenceQuery, (snapshot) => {
      const usersData: PresenceUser[] = [];
      const now = Date.now();
      snapshot.forEach((doc) => {
        const data = doc.data() as any;
        let lastSeenMs = now;
        if (typeof data.lastSeenMs === 'number') {
          lastSeenMs = data.lastSeenMs;
        } else if (data.lastSeen && typeof data.lastSeen.toMillis === 'function') {
          lastSeenMs = data.lastSeen.toMillis();
        } else if (data.lastSeen && typeof data.lastSeen.seconds === 'number') {
          lastSeenMs = data.lastSeen.seconds * 1000;
        }

        // Considerar online si han pasado menos de 120 minutos o si es el usuario actual
        if (now - lastSeenMs < 120 * 60 * 1000 || doc.id === loggedInUser.username) {
          usersData.push({ id: doc.id, ...data });
        }
      });
      setOnlineUsers(usersData);
    });
    return () => unsubscribePresence();
  }, [loggedInUser.username]);

  const checkIfMentioned = (text: string) => {
    if (!text) return false;
    const lowerText = normalizeText(text);

    // First name
    const firstName = normalizeText(loggedInUser.fullName).split(' ')[0];
    if (lowerText.includes(`@${firstName}`)) return true;

    // Full name strict
    const fullNameNoSpace = normalizeText(loggedInUser.fullName).replace(/\s+/g, '');
    if (lowerText.replace(/\s+/g, '').includes(`@${fullNameNoSpace}`)) return true;

    // Profession
    const myTags = PROFESSION_TAGS[loggedInUser.profession] || [];
    for (const tag of myTags) {
      if (lowerText.includes(normalizeText(tag))) return true;
    }
    return false;
  };

  // Cleanup old messages
  useEffect(() => {
    const cleanupOldMessages = async () => {
      try {
        const cutoffDate = new Date();
        cutoffDate.setDate(cutoffDate.getDate() - 3);

        const inboxQuery = query(collection(db, 'inbox', loggedInUser.username, 'messages'), where('timestamp', '<', cutoffDate), limit(100));
        const inboxSnap = await getDocs(inboxQuery);
        inboxSnap.forEach(d => deleteDoc(d.ref));

        const generalQuery = query(collection(db, 'messages'), where('timestamp', '<', cutoffDate), limit(100));
        const generalSnap = await getDocs(generalQuery);
        generalSnap.forEach(d => deleteDoc(d.ref));
      } catch (e) {
        console.warn("Cleanup old messages failed", e);
      }
    };

    const timer = setTimeout(() => {
      cleanupOldMessages();
    }, 10000);

    return () => clearTimeout(timer);
  }, [loggedInUser.username]);

  // Listen to General messages
  useEffect(() => {
    const q = query(collection(db, 'messages'), orderBy('timestamp', 'desc'), limit(80));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const msgsData: Message[] = [];
      let playedNotification = false;
      let notificationMsg: Message | null = null;

      snapshot.forEach((doc) => {
        const data = doc.data() as Message;
        msgsData.push({ id: doc.id, ...data } as Message);
      });
      setMessagesGeneral(msgsData.reverse());

      snapshot.docChanges().forEach(change => {
        if (change.type === 'added' && !isFirstLoadGeneral.current) {
          const newMsg = change.doc.data() as Message;
          if (newMsg.senderUsername?.toLowerCase().trim() !== loggedInUser.username?.toLowerCase().trim()) {
            if (!isOpenRef.current || activeChannelRef.current !== 'general') {
              setUnreadCount(prev => prev + 1);
              setChannelUnread(prev => ({
                ...prev,
                ['general']: { count: (prev['general']?.count || 0) + 1, lastTime: newMsg.timestamp }
              }));
            }
            if (newMsg.isNudge) {
              showChatNudgeNotification(newMsg.senderName || newMsg.senderUsername);
              triggerNudge(newMsg.senderUsername, true);
            } else {
              playedNotification = true;
              notificationMsg = newMsg;
            }
          }
        }
      });

      if (playedNotification && notificationMsg) {
        showChatMessageNotification((notificationMsg as Message).senderName, (notificationMsg as Message).text);
      }
      isFirstLoadGeneral.current = false;
    });
    return () => unsubscribe();
  }, [loggedInUser.username, loggedInUser.profession, triggerNudge]);



  // Listen to Private Inbox messages
  useEffect(() => {
    const q = query(collection(db, 'inbox', loggedInUser.username, 'messages'), orderBy('timestamp', 'desc'), limit(150));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const msgsData: Message[] = [];
      let playedNotification = false;
      let notificationMsg: Message | null = null;

      snapshot.forEach((doc) => {
        const data = doc.data() as Message;
        msgsData.push({ id: doc.id, ...data } as Message);
      });
      setMessagesPrivate(msgsData.reverse());

      snapshot.docChanges().forEach(change => {
        if (change.type === 'added' || change.type === 'modified') {
          const newMsg = change.doc.data() as Message;
          if (newMsg.receiverUsername === loggedInUser.username && newMsg.status === 'sent' && newMsg.sharedId) {
            setDoc(doc(db, 'inbox', loggedInUser.username, 'messages', newMsg.sharedId), { status: 'received' }, { merge: true }).catch(() => { });
            setDoc(doc(db, 'inbox', newMsg.senderUsername, 'messages', newMsg.sharedId), { status: 'received' }, { merge: true }).catch(() => { });
          }
        }

        if (change.type === 'added' && !isFirstLoadPrivate.current) {
          const newMsg = change.doc.data() as Message;
          if (newMsg.senderUsername?.toLowerCase().trim() !== loggedInUser.username?.toLowerCase().trim()) {
            const privateChannelId = `private_${newMsg.senderUsername}`;
            if (!isOpenRef.current || activeChannelRef.current !== privateChannelId) {
              setUnreadCount(prev => prev + 1);
            }
            if (newMsg.isNudge) {
              showChatNudgeNotification(newMsg.senderName || newMsg.senderUsername);
              triggerNudge(newMsg.senderUsername, false);
            } else if (newMsg.isPtt && newMsg.audioData) {
              enqueueIncomingPtt({ ...newMsg, id: change.doc.id });
            } else {
              playedNotification = true;
              notificationMsg = newMsg;
            }
          }
        }
      });

      if (playedNotification && notificationMsg) {
        showChatMessageNotification((notificationMsg as Message).senderName, (notificationMsg as Message).text);
      }
      isFirstLoadPrivate.current = false;
    });
    return () => unsubscribe();
  }, [loggedInUser.username, triggerNudge, enqueueIncomingPtt]);

  // High-frequency watchdog for rapid background/locked message and nudge detection
  useEffect(() => {
    let isCancelled = false;
    const handledMsgIds = new Set<string>();

    const pollIncoming = async () => {
      try {
        const inboxQ = query(
          collection(db, 'inbox', loggedInUser.username, 'messages'),
          orderBy('timestamp', 'desc'),
          limit(3)
        );
        const inboxSnap = await getDocs(inboxQ);
        if (isCancelled) return;

        inboxSnap.forEach(d => {
          const msg = { id: d.id, ...d.data() } as Message;
          if (msg.senderUsername?.toLowerCase().trim() !== loggedInUser.username?.toLowerCase().trim()) {
            if (!handledMsgIds.has(msg.id)) {
              handledMsgIds.add(msg.id);
              let msgTime = Date.now();
              if (msg.timestamp) {
                if (typeof msg.timestamp.toMillis === 'function') msgTime = msg.timestamp.toMillis();
                else if (msg.timestamp.seconds) msgTime = msg.timestamp.seconds * 1000;
              }
              // If message arrived within the last 20 seconds and was not yet notified
              if (Date.now() - msgTime < 20000) {
                if (msg.isNudge) {
                  showChatNudgeNotification(msg.senderName || msg.senderUsername);
                  triggerNudge(msg.senderUsername, false);
                } else if (msg.isPtt && msg.audioData) {
                  enqueueIncomingPtt(msg);
                } else {
                  showChatMessageNotification(msg.senderName, msg.text);
                }
              }
            }
          }
        });
      } catch (e) {
        // network silent
      }
    };

    // Only poll on mobile app resume from background; real-time onSnapshot handles active sessions without wasted 2s polling
    let appStateSub: any = null;
    try {
      CapApp.addListener('appStateChange', (state) => {
        if (state.isActive) {
          pollIncoming();
        }
      }).then(handle => {
        appStateSub = handle;
      }).catch(() => { });
    } catch (e) { }

    return () => {
      isCancelled = true;
      if (appStateSub && appStateSub.remove) appStateSub.remove();
    };
  }, [loggedInUser.username, triggerNudge, enqueueIncomingPtt]);


  const scrollToBottom = (behavior: ScrollBehavior = 'smooth') => {
    messagesEndRef.current?.scrollIntoView({ behavior });
  };

  const sendMessage = async (text: string, isNudge: boolean = false) => {
    try {
      const sharedId = Date.now().toString() + Math.random().toString(36).substring(2);
      const payload: any = {
        text: text,
        senderName: myProfile.visibleName || loggedInUser.fullName,
        senderUsername: loggedInUser.username,
        senderProfession: loggedInUser.profession,
        senderBox: computerBox,
        senderSector: computerSector,
        isNudge: isNudge,
        timestamp: serverTimestamp(),
        status: 'sent',
        sharedId: sharedId
      };

      if (activeChannel === 'general') {
        await addDoc(collection(db, 'messages'), payload);
      } else if (activeChannel.startsWith('private_')) {
        const partnerUsername = activeChannel.replace('private_', '');

        // Write to Partner's inbox
        payload.receiverUsername = partnerUsername;
        await setDoc(doc(db, 'inbox', partnerUsername, 'messages', sharedId), payload);
        // Write to My Inbox
        await setDoc(doc(db, 'inbox', loggedInUser.username, 'messages', sharedId), payload);
      }
    } catch (error: any) {
      console.error("Error sending message: ", error);
      alert(`ERROR DEL SERVIDOR: No se pudo enviar el mensaje.\n\nMensaje técnico de Firebase: "${error?.message || error}"`);
    }
  };

  const sendPttMessage = async (audioData: string, durationSec: number, partnerUsername: string) => {
    setIsSendingPtt(true);
    try {
      const sharedId = Date.now().toString() + Math.random().toString(36).substring(2);
      const payload: any = {
        text: `🎙️ Audio PTT (${durationSec}s)`,
        senderName: myProfile.visibleName || loggedInUser.fullName,
        senderUsername: loggedInUser.username,
        receiverUsername: partnerUsername,
        senderProfession: loggedInUser.profession,
        senderBox: computerBox,
        senderSector: computerSector,
        isNudge: false,
        isPtt: true,
        audioData,
        audioDuration: durationSec,
        timestamp: serverTimestamp(),
        status: 'sent',
        sharedId
      };

      // Write to Partner's inbox
      await setDoc(doc(db, 'inbox', partnerUsername, 'messages', sharedId), payload);
      // Write to My Inbox
      await setDoc(doc(db, 'inbox', loggedInUser.username, 'messages', sharedId), payload);
    } catch (error: any) {
      console.error("Error sending PTT message: ", error);
      setPttError('Error al enviar audio PTT');
      setTimeout(() => setPttError(null), 3000);
    } finally {
      setIsSendingPtt(false);
    }
  };

  const stopPttRecording = useCallback(() => {
    isPressingPttRef.current = false;
    if (pttTimerIntervalRef.current) {
      clearInterval(pttTimerIntervalRef.current);
      pttTimerIntervalRef.current = null;
    }
    if (pttMaxTimeoutRef.current) {
      clearTimeout(pttMaxTimeoutRef.current);
      pttMaxTimeoutRef.current = null;
    }

    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch (e) {
        console.warn('Error stopping MediaRecorder:', e);
      }
    } else if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(t => t.stop());
      mediaStreamRef.current = null;
    }
    setIsRecordingPtt(false);
    setPttRecordSeconds(0);
  }, []);

  const startPttRecording = useCallback(async () => {
    if (!activeChannel.startsWith('private_') || isSendingPtt) return;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') return;

    isPressingPttRef.current = true;
    pttTargetChannelRef.current = activeChannel;
    setPttError(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setPttError('Micrófono no disponible en este dispositivo');
      setTimeout(() => setPttError(null), 3000);
      isPressingPttRef.current = false;
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        }
      });

      // If the user already released the button while waiting for mic permission/init
      if (!isPressingPttRef.current) {
        stream.getTracks().forEach(t => t.stop());
        return;
      }

      mediaStreamRef.current = stream;
      audioChunksRef.current = [];

      const preferredTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
      ];
      const mimeType = preferredTypes.find(
        t => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t)
      ) || '';

      const recorderOptions: MediaRecorderOptions = mimeType
        ? { mimeType, audioBitsPerSecond: 24000 }
        : { audioBitsPerSecond: 24000 };

      const recorder = new MediaRecorder(stream, recorderOptions);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        if (mediaStreamRef.current) {
          mediaStreamRef.current.getTracks().forEach(t => t.stop());
          mediaStreamRef.current = null;
        }
        mediaRecorderRef.current = null;

        const elapsedMs = Date.now() - pttStartTimeRef.current;
        const durationSec = Math.max(1, Math.round(elapsedMs / 1000));
        const chunks = audioChunksRef.current;
        audioChunksRef.current = [];

        if (elapsedMs < 250 || chunks.length === 0) {
          setPttError('Mantén presionado PTT para hablar');
          setTimeout(() => setPttError(null), 2200);
          return;
        }

        playPttBeep('end');

        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onloadend = () => {
          const base64Audio = reader.result as string;
          if (!base64Audio) return;
          if (base64Audio.length > 900000) {
            setPttError('Audio demasiado largo (máx. 60s)');
            setTimeout(() => setPttError(null), 3000);
            return;
          }
          const targetChannel = pttTargetChannelRef.current;
          if (targetChannel.startsWith('private_')) {
            const partnerUsername = targetChannel.replace('private_', '');
            sendPttMessage(base64Audio, durationSec, partnerUsername);
          }
        };
        reader.readAsDataURL(blob);
      };

      playPttBeep('start');
      pttStartTimeRef.current = Date.now();
      setIsRecordingPtt(true);
      setPttRecordSeconds(0);
      recorder.start(100);

      pttTimerIntervalRef.current = setInterval(() => {
        const secs = Math.floor((Date.now() - pttStartTimeRef.current) / 1000);
        setPttRecordSeconds(secs);
      }, 250);

      // Safety cap at 60 seconds so Firestore doc stays well under 1MB
      pttMaxTimeoutRef.current = setTimeout(() => {
        stopPttRecording();
      }, 60000);
    } catch (err: any) {
      console.error('Error accessing microphone for PTT:', err);
      isPressingPttRef.current = false;
      setIsRecordingPtt(false);
      setPttError('Permiso de micrófono denegado o no detectado');
      setTimeout(() => setPttError(null), 3500);
    }
  }, [activeChannel, isSendingPtt, stopPttRecording]);

  const handlePttPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch { }
    startPttRecording();
  };

  const handlePttPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch { }
    stopPttRecording();
  };

  const validateProfile = () => {
    const newErrors: Record<string, string> = {};
    if (!profileFullName.trim()) {
      newErrors.fullName = 'El nombre completo es requerido.';
    }
    if (profileRut.trim() && !/^\d{1,2}(\.\d{3}){2}-[\dkK]$/.test(profileRut.trim())) {
      newErrors.rut = 'Formato de RUT inválido.';
    }

    if (profileNewPassword || profileCurrentPassword) {
      if (!profileCurrentPassword) {
        newErrors.currentPassword = 'La contraseña actual es requerida.';
      } else if (profileCurrentPassword !== loggedInUser.password) {
        newErrors.currentPassword = 'La contraseña actual es incorrecta.';
      }
      if (!profileNewPassword) {
        newErrors.newPassword = 'La nueva contraseña es requerida.';
      } else if (profileNewPassword.length < 4) {
        newErrors.newPassword = 'Debe tener al menos 4 caracteres.';
      }
      if (profileNewPassword !== profileConfirmNewPassword) {
        newErrors.confirmNewPassword = 'Las contraseñas no coinciden.';
      }
    }

    setProfileErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (validateProfile()) {
      const updatedData = {
        fullName: profileFullName.trim(),
        rut: profileRut.trim() || undefined,
        cesfam: profileCesfam,
        profession: profileProfession,
        electronicSignature: profileElectronicSignature.trim(),
        sector: profileSector,
        visibleName: profileVisibleName.trim() || profileFullName.trim(),
        status: profileStatus.trim(),
        profilePictureUrl: profilePic,
      };
      const passToUpdate = (profileNewPassword && profileCurrentPassword === loggedInUser.password) ? profileNewPassword : undefined;

      try {
        sessionStorage.setItem('loggedInUserFullName', updatedData.fullName);
        sessionStorage.setItem('loggedInUserRut', updatedData.rut || '');
        sessionStorage.setItem('loggedInUserCesfam', updatedData.cesfam);
        sessionStorage.setItem('loggedInUserProfession', updatedData.profession);
        sessionStorage.setItem('loggedInUserElectronicSignature', updatedData.electronicSignature || '');
        sessionStorage.setItem('loggedInUserSector', updatedData.sector || 'No especificado');
        if (passToUpdate) {
          sessionStorage.setItem('loggedInUserPassword', passToUpdate);
          loggedInUser.password = passToUpdate;
        }

        loggedInUser.fullName = updatedData.fullName;
        loggedInUser.rut = updatedData.rut;
        loggedInUser.cesfam = updatedData.cesfam;
        loggedInUser.profession = updatedData.profession;
        loggedInUser.electronicSignature = updatedData.electronicSignature;
        loggedInUser.sector = updatedData.sector;
        loggedInUser.profilePictureUrl = updatedData.profilePictureUrl;

        await setDoc(doc(db, 'user_profiles', loggedInUser.username), {
          visibleName: updatedData.visibleName,
          status: updatedData.status,
          profilePictureUrl: updatedData.profilePictureUrl,
          presenceStatus: 'online'
        }, { merge: true });

        await setDoc(doc(db, 'presence', loggedInUser.username), {
          fullName: updatedData.visibleName,
          profession: updatedData.profession,
          box: computerBox,
          sector: updatedData.sector,
          cesfam: updatedData.cesfam,
          status: updatedData.status,
          profilePictureUrl: updatedData.profilePictureUrl,
          presenceStatus: 'online',
          lastSeen: serverTimestamp()
        }, { merge: true });

        await setDoc(doc(db, 'chat_users', loggedInUser.username), {
          fullName: updatedData.visibleName,
          profession: updatedData.profession,
          box: computerBox,
          sector: updatedData.sector,
          cesfam: updatedData.cesfam,
          status: updatedData.status,
          profilePictureUrl: updatedData.profilePictureUrl,
          presenceStatus: 'online',
          lastSeen: serverTimestamp()
        }, { merge: true });

        alert("Perfil actualizado con éxito.");
        setIsProfileExpanded(false);
      } catch (err) {
        console.error("Error updating profile from chat", err);
        alert("Error al guardar cambios del perfil.");
      }
    }
  };

  const handleAvatarClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsAvatarAnimating(true);
    setTimeout(() => {
      setIsAvatarAnimating(false);
    }, 300);

    setIsOpen(true);
    setUnreadCount(0);
    setIsProfileExpanded(false);
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim()) return;
    const textToSend = newMessage;
    setNewMessage('');
    setDoc(doc(db, 'chat_presence', loggedInUser.username), { typingTo: '' }, { merge: true });
    setMentionQuery(null);
    await sendMessage(textToSend, false);
  };

  const handleSendNudge = async () => {
    playNudgeAudio();
    setIsShaking(true);
    setTimeout(() => setIsShaking(false), 650);
    await sendMessage('Zumbido', true);
  };

  const formatTime = (timestamp: any) => {
    if (!timestamp) return '';
    const date = timestamp?.toDate ? timestamp.toDate() : new Date();
    return date.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' });
  };

  const renderMessageText = (text: string) => {
    const textWithEmojis = replaceEmojis(text);
    return textWithEmojis.split(/(@[\w\u00C0-\u017F]+)/g).map((part, i) => {
      if (part.startsWith('@')) {
        return <span key={i} className="text-sky-700 font-bold bg-sky-100/80 px-1 rounded-sm shadow-sm">{part}</span>;
      }
      return part;
    });
  };

  const handleViewProfile = async (user: PresenceUser, e: React.MouseEvent) => {
    e.stopPropagation(); // prevent triggering activeChannel
    try {
      const snap = await getDoc(doc(db, 'user_profiles', user.id));
      if (snap.exists()) {
        setViewedUserProfile(snap.data() as UserProfile);
      } else {
        setViewedUserProfile(null); // No profile explicitly set
      }
      setViewingProfileOf(user);
    } catch (e) { console.error(e); }
  };

  // --- Autocomplete Handling ---
  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setNewMessage(val);

    const channelTarget = activeChannel.startsWith('private_') ? activeChannel.replace('private_', '') : activeChannel;
    setDoc(doc(db, 'chat_presence', loggedInUser.username), { typingTo: channelTarget }, { merge: true });

    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      setDoc(doc(db, 'chat_presence', loggedInUser.username), { typingTo: '' }, { merge: true });
    }, 2000);

    const cursorPos = e.target.selectionStart;
    const textBeforeCursor = val.slice(0, cursorPos);
    const match = textBeforeCursor.match(/@([\w\u00C0-\u017F]*)$/);

    if (match) {
      const queryText = match[1];
      setMentionQuery({ text: queryText, index: match.index! });

      const normalizedQuery = normalizeText(queryText);
      const suggestions: string[] = [];

      PROFESSION_ALIAS_LIST.forEach(prof => {
        if (normalizeText(prof).includes(normalizedQuery)) suggestions.push(prof);
      });

      onlineUsers.forEach(user => {
        if (user.id !== loggedInUser.username) {
          const firstName = user.fullName.split(' ')[0];
          if (normalizeText(firstName).includes(normalizedQuery)) {
            if (!suggestions.includes(firstName)) suggestions.push(firstName);
          }
        }
      });

      setMentionSuggestions(suggestions);
      setSelectedSuggestionIndex(0);
    } else {
      setMentionQuery(null);
    }
  };

  const acceptSuggestion = (suggestion: string) => {
    if (!mentionQuery) return;
    const val = newMessage;
    const beforeAt = val.slice(0, mentionQuery.index);
    const afterCursor = val.slice(mentionQuery.index + mentionQuery.text.length + 1);

    const newValue = `${beforeAt}@${suggestion} ${afterCursor}`;
    setNewMessage(newValue);
    setMentionQuery(null);
    textareaRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (mentionQuery && mentionSuggestions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedSuggestionIndex(prev => (prev + 1) % mentionSuggestions.length);
        return;
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedSuggestionIndex(prev => (prev - 1 + mentionSuggestions.length) % mentionSuggestions.length);
        return;
      } else if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        acceptSuggestion(mentionSuggestions[selectedSuggestionIndex]);
        return;
      } else if (e.key === 'Escape') {
        setMentionQuery(null);
        return;
      }
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (newMessage.trim()) handleSendMessage(e as any);
    }
  };

  const isVega = loggedInUser.username.toLowerCase() === 'vega';
  const canSendMessages = true;

  let activeMessages: Message[] = [];
  let chatTitle = "Messenger";

  if (activeChannel === 'general') {
    activeMessages = messagesGeneral;
    chatTitle = "Grupo General";
  } else if (activeChannel === 'archivos_recibidos') {
    chatTitle = "Archivos recibidos";
  } else {
    // Private chat
    const partnerUsername = activeChannel.replace('private_', '');
    const partner = onlineUsers.find(u => u.id === partnerUsername) || historicalUsers.find(u => u.id === partnerUsername);
    if (partner) chatTitle = partner.fullName;

    activeMessages = messagesPrivate.filter(m =>
      (m.senderUsername === loggedInUser.username && m.receiverUsername === partnerUsername) ||
      (m.senderUsername === partnerUsername)
    );
  }

  const lastMessageTime: Record<string, number> = {};
  messagesPrivate.forEach(m => {
    const otherUser = m.senderUsername === loggedInUser.username ? m.receiverUsername : m.senderUsername;
    if (otherUser && m.timestamp) {
      const time = m.timestamp.toMillis ? m.timestamp.toMillis() : 0;
      if (!lastMessageTime[otherUser] || time > lastMessageTime[otherUser]) {
        lastMessageTime[otherUser] = time;
      }
    }
  });

  const getLastPrivateMessage = (partnerUsername: string) => {
    const privateMsgs = messagesPrivate.filter(m =>
      (m.senderUsername === loggedInUser.username && m.receiverUsername === partnerUsername) ||
      (m.senderUsername === partnerUsername && m.receiverUsername === loggedInUser.username)
    );
    if (privateMsgs.length === 0) return null;
    return privateMsgs[privateMsgs.length - 1];
  };

  const formatLastMessageDateTime = (timestamp: any) => {
    if (!timestamp) return '';
    const d = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    const now = new Date();

    const timeStr = d.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' });

    if (d.getDate() === now.getDate() && d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()) {
      return timeStr;
    } else {
      const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
      return `${timeStr} - ${d.getDate()} ${months[d.getMonth()]}`;
    }
  };

  const getUnreadForUser = (userId: string) => {
    const unread = messagesPrivate.filter(m => m.senderUsername === userId && (m.status === 'sent' || m.status === 'received'));
    if (unread.length === 0) return null;
    const lastMsg = unread[unread.length - 1];
    return { count: unread.length, lastTime: lastMsg.timestamp };
  };

  // Consolidar todos los usuarios conocidos (datos locales + históricos registrados)
  const allKnownUsersMap = useMemo(() => {
    const map = new Map<string, PresenceUser>();

    // 1. Usuarios registrados en el sistema estático
    allUsersData.forEach(u => {
      map.set(u.username.toLowerCase(), {
        id: u.username,
        fullName: u.fullName,
        profession: u.profession,
        box: '',
        sector: u.sector || '',
        cesfam: u.cesfam || '',
        lastSeen: null,
        status: 'Disponible.',
        profilePictureUrl: u.profilePictureUrl || ''
      });
    });

    // 2. Usuarios históricos en Firebase
    historicalUsers.forEach(hu => {
      const key = hu.id.toLowerCase();
      const existing = map.get(key);
      map.set(key, {
        ...(existing || {}),
        ...hu,
        id: hu.id,
        fullName: hu.fullName || existing?.fullName || hu.id,
        cesfam: hu.cesfam || existing?.cesfam || '',
        box: hu.box || existing?.box || '',
        status: hu.status || existing?.status || 'Disponible.'
      });
    });

    // 3. Usuarios actualmente en línea
    onlineUsers.forEach(ou => {
      const key = ou.id.toLowerCase();
      const existing = map.get(key);
      map.set(key, {
        ...(existing || {}),
        ...ou,
        id: ou.id,
        fullName: ou.fullName || existing?.fullName || ou.id,
        cesfam: ou.cesfam || existing?.cesfam || '',
        box: ou.box || existing?.box || '',
        status: ou.status || existing?.status || 'Disponible.',
        presenceStatus: ou.presenceStatus || 'online'
      });
    });

    return map;
  }, [historicalUsers, onlineUsers]);

  // Lista de usuarios con los que se ha intercambiado mensajes privados
  const messagePartnersList = useMemo(() => {
    const term = normalizeText(searchTerm);
    const partnersMap = new Map<string, PresenceUser>();

    messagesPrivate.forEach(m => {
      const otherUsername = m.senderUsername === loggedInUser.username ? m.receiverUsername : m.senderUsername;
      if (otherUsername && otherUsername.toLowerCase() !== loggedInUser.username.toLowerCase()) {
        const key = otherUsername.toLowerCase();
        if (!partnersMap.has(key)) {
          const userObj = allKnownUsersMap.get(key) || {
            id: otherUsername,
            fullName: m.senderUsername === otherUsername ? m.senderName : otherUsername,
            profession: m.senderProfession || 'medicina',
            box: m.senderBox || '',
            sector: m.senderSector || '',
            cesfam: '',
            lastSeen: null,
            status: 'Disponible.'
          };
          // Si el mensaje contenía box o sector del emisor, aprovechamos
          if (m.senderUsername === otherUsername) {
            if (m.senderBox && !userObj.box) userObj.box = m.senderBox;
            if (m.senderSector && !userObj.sector) userObj.sector = m.senderSector;
          }
          partnersMap.set(key, userObj);
        }
      }
    });

    return Array.from(partnersMap.values())
      .filter(u => normalizeText(u.fullName).includes(term))
      .sort((a, b) => {
        const unreadA = getUnreadForUser(a.id) ? 1 : 0;
        const unreadB = getUnreadForUser(b.id) ? 1 : 0;
        if (unreadA !== unreadB) return unreadB - unreadA;

        const timeA = lastMessageTime[a.id] || 0;
        const timeB = lastMessageTime[b.id] || 0;
        if (timeB !== timeA) return timeB - timeA;
        return a.fullName.localeCompare(b.fullName);
      });
  }, [messagesPrivate, allKnownUsersMap, searchTerm, loggedInUser.username, lastMessageTime]);

  // Todos los contactos para la pestaña "Contactos"
  const allContactsList = useMemo(() => {
    const term = normalizeText(searchTerm);
    return Array.from(allKnownUsersMap.values())
      .filter(u => u.id.toLowerCase() !== loggedInUser.username.toLowerCase() && normalizeText(u.fullName).includes(term))
      .sort((a, b) => {
        const aOnline = onlineUsers.some(ou => ou.id.toLowerCase() === a.id.toLowerCase());
        const bOnline = onlineUsers.some(ou => ou.id.toLowerCase() === b.id.toLowerCase());
        if (aOnline !== bOnline) return aOnline ? -1 : 1;
        return a.fullName.localeCompare(b.fullName);
      });
  }, [allKnownUsersMap, searchTerm, loggedInUser.username, onlineUsers]);

  const getUserPresenceStatus = (userId: string): string => {
    const onlineMatch = onlineUsers.find(ou => ou.id.toLowerCase() === userId.toLowerCase());
    if (onlineMatch) {
      return 'online';
    }
    return 'offline';
  };

  const isSearching = searchTerm.trim().length > 0;

  const EmptyIllustration = () => (
    <svg viewBox="0 0 200 130" className="w-44 h-28 mx-auto mb-2 select-none" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="100" cy="65" r="45" fill="#f0fdf4" />
      <path d="M125 75h45v3H125z" fill="#cbd5e1" />
      <path d="M132 78v20h-3V78zM163 78v20h-3V78z" fill="#94a3b8" />
      <path d="M140 85h15v2h-15z" fill="#475569" />
      <path d="M147 87v10h2V87z" fill="#475569" />
      <path d="M152 70h3v15h-3z" fill="#334155" />
      <circle cx="145" cy="58" r="5" fill="#fbcfe8" />
      <path d="M138 68c0-5 3-7 7-7s7 2 7 7v10h-14V68z" fill="#db2777" />
      <rect x="132" y="62" width="16" height="10" rx="1" fill="#1e293b" />
      <path d="M138 72h4v3h-4z" fill="#475569" />
      <circle cx="85" cy="55" r="5" fill="#ffedd5" />
      <path d="M78 65c0-4 3-6 7-6s7 2 7 6v15h-14V65z" fill="#1e3a8a" />
      <path d="M80 51h10l2 2H80v-2z" fill="#d97706" />
      <path d="M81 80v15h3V80zM89 80v15h3V80z" fill="#b45309" />
      <rect x="55" y="70" width="20" height="15" rx="2" fill="none" stroke="#64748b" strokeWidth="1.5" />
      <circle cx="58" cy="88" r="3" fill="#334155" />
      <circle cx="72" cy="88" r="3" fill="#334155" />
      <path d="M75 72h5v10" stroke="#64748b" strokeWidth="1.5" strokeLinecap="round" />
      <rect x="58" y="73" width="10" height="6" rx="0.5" fill="#f8fafc" stroke="#94a3b8" strokeWidth="0.8" />
      <path d="M58 73l5 3 5-3" stroke="#94a3b8" strokeWidth="0.8" />
    </svg>
  );

  return (
    <>
      {/* Floating Buttons removed (now in header) */}

      {/* Auxiliary Windows (mounted only when open; NotesWindow & CalculatorWindow are mounted globally in App.tsx) */}
      {!isLowResources && (
        <>
          {isSSVBrowserOpen && <SSVBrowserWindow isOpen={isSSVBrowserOpen} onClose={() => setIsSSVBrowserOpen(false)} onOpen={() => setIsSSVBrowserOpen(true)} />}
          {isGmailOpen && <GmailWindow isOpen={isGmailOpen} onMinimize={() => setIsGmailOpen(false)} />}
        </>
      )}

      {/* Main Animated Messenger Box */}
      <div
        className={isDedicatedTab
          ? "w-full h-full flex flex-col bg-[#E3EFFE] dark:bg-[#16161E] overflow-hidden select-none border-0 rounded-none shadow-none"
          : `hidden md:flex fixed bottom-0 right-0 md:right-6 z-50 border border-slate-300 dark:border-[#2E303E] shadow-[0_-2px_10px_rgba(0,0,0,0.06)] transition-all duration-300 ease-in-out overflow-hidden ${isShaking ? 'animate-shake' : ''} ${isOpen ? 'w-full md:w-[360px] h-[520px] rounded-t-2xl bg-[#E3EFFE] dark:bg-[#1A1B26] border-[#7A96DF] dark:border-[#2E303E]' : 'w-full md:w-[360px] h-12 rounded-t-xl cursor-pointer bg-white hover:bg-slate-50 dark:bg-[#1A1B26] dark:hover:bg-[#1E1F2A]'}`}
        onClick={(!isOpen && !isDedicatedTab) ? () => { setIsOpen(true); setIsProfileExpanded(false); setUnreadCount(0); } : undefined}
      >
        {/* Profile Panel */}
        {isOpen && isProfileExpanded && (
          <div className={`w-full ${isDedicatedTab ? 'flex-1' : 'md:w-[360px]'} flex flex-col h-full bg-white select-none shrink-0 animate-fadeIn`}>
            {/* Header of Profile Panel */}
            <div className="bg-white p-3 h-12 flex justify-between items-center text-slate-800 shadow-sm border-b border-slate-100 shrink-0">
              <h3 className="font-bold text-sm text-shadow-sm truncate">Mi Perfil de Usuario</h3>
              <button
                onClick={() => setIsProfileExpanded(false)}
                className="text-slate-400 hover:text-slate-800 transition-colors p-1.5 rounded hover:bg-slate-100 cursor-pointer flex items-center justify-center shrink-0"
                title="Cerrar perfil"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
                  <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
            {/* Scrollable content of Profile Panel */}
            <form onSubmit={handleProfileSubmit} className="flex-grow overflow-y-auto custom-scrollbar p-4 space-y-4 bg-slate-50">
              {/* Row 1: Profile Pic + apodo/status */}
              <div className="flex gap-3 items-start pb-3 border-b border-slate-200/60">
                <div className="flex flex-col items-center shrink-0">
                  <div className="w-16 h-16 rounded-xl overflow-hidden border border-slate-300 bg-white flex items-center justify-center shadow-md mb-1.5">
                    {profilePic ? (
                      <img src={profilePic} className="w-full h-full object-cover" alt="Vista previa" />
                    ) : (
                      <div className="w-full h-full"><MsnDefaultAvatar /></div>
                    )}
                  </div>
                  <label className="cursor-pointer text-[9px] font-black text-sky-600 hover:text-sky-700 uppercase tracking-wider text-center">
                    <span>Cambiar foto</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          const reader = new FileReader();
                          reader.onload = (ev) => {
                            const img = new Image();
                            img.onload = () => {
                              const canvas = document.createElement('canvas');
                              canvas.width = 102;
                              canvas.height = 102;
                              const ctx = canvas.getContext('2d');
                              if (ctx) {
                                const size = Math.min(img.width, img.height);
                                const sx = (img.width - size) / 2;
                                const sy = (img.height - size) / 2;
                                ctx.drawImage(img, sx, sy, size, size, 0, 0, 102, 102);
                                const compressedBase64 = canvas.toDataURL('image/jpeg', 0.9);
                                setProfilePic(compressedBase64);
                              }
                            };
                            img.src = ev.target.result as string;
                          };
                          reader.readAsDataURL(file);
                        }
                      }}
                    />
                  </label>
                </div>
                <div className="flex-grow space-y-2">
                  <div>
                    <label className="block text-[9px] font-bold text-slate-500 uppercase mb-1 tracking-wider">Nombre visible (apodo)</label>
                    <input
                      type="text"
                      value={profileVisibleName}
                      onChange={(e) => setProfileVisibleName(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded text-xs text-black outline-none focus:bg-white focus:border-sky-500 focus:ring-1 focus:ring-sky-500 transition-all font-sans"
                    />
                  </div>
                  <div>
                    <label className="block text-[9px] font-bold text-slate-500 uppercase mb-1 tracking-wider">Mensaje de Estado</label>
                    <input
                      type="text"
                      value={profileStatus}
                      onChange={(e) => setProfileStatus(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded text-xs text-black outline-none focus:bg-white focus:border-sky-500 focus:ring-1 focus:ring-sky-500 transition-all font-sans"
                      placeholder="Disponible"
                    />
                  </div>
                </div>
              </div>

              {/* Fixed Online Status Info (Only Disponible while inside app, Desconectado on close/logout) */}
              <div>
                <label className="block text-[9px] font-bold text-slate-500 uppercase mb-1.5 tracking-wider">Estado de Conexión</label>
                <div className="bg-emerald-50/70 border border-emerald-200 rounded-lg p-2.5 flex items-center justify-between shadow-sm">
                  <div className="flex items-center space-x-3">
                    <div className="w-3.5 h-3.5 rounded-full bg-emerald-600 shrink-0"></div>
                    <div>
                      <div className="text-xs font-bold text-emerald-800">Disponible</div>
                      <div className="text-[9.5px] text-emerald-700/80 leading-tight mt-0.5">
                        Conectado automáticamente mientras usas la app. Al cerrar sesión o salir pasarás a Desconectado.
                      </div>
                    </div>
                  </div>
                </div>
              </div>



              {/* Submit buttons */}
              <div className="flex gap-2 pt-3 border-t border-slate-200/60 justify-end">
                <button
                  type="button"
                  onClick={() => setIsProfileExpanded(false)}
                  className="px-4 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded border border-slate-300 text-xs transition-all cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  onClick={handleProfileSubmit}
                  className="px-4 py-1.5 bg-gradient-to-b from-sky-500 to-sky-600 text-white font-bold rounded hover:from-sky-400 hover:to-sky-500 focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-sky-500 shadow-md text-xs transition-all cursor-pointer"
                >
                  Guardar
                </button>
              </div>
            </form>
          </div>
        )}

        {(!isOpen || !isProfileExpanded) && (
          <div className={`flex flex-col h-full w-full ${isDedicatedTab ? 'flex-1' : 'md:w-[360px]'} shrink-0`}>
            {/* Unified Header: Visible when closed, or when open and in list pane (hidden on mobile dedicated tab) */}
            {(!isOpen || currentPane === 'list') && !isDedicatedTab && (
              <div
                onClick={(!isOpen && !isDedicatedTab) ? () => { setIsOpen(true); setIsProfileExpanded(false); setUnreadCount(0); } : undefined}
                className={`px-3 h-12 flex justify-between items-center shrink-0 select-none ${(!isOpen && !isDedicatedTab) ? 'w-full h-full bg-gradient-to-b from-[#e1ecfc] to-[#cbdffb] dark:from-[#16161E] dark:to-[#1A1B26] dark:text-white' : 'border-b border-[#a6c1e3] dark:border-[#2E303E] bg-gradient-to-b from-[#e1ecfc] to-[#cbdffb] dark:from-[#16161E] dark:to-[#1A1B26] dark:text-white'}`}
              >
                <div
                  className="flex items-center gap-2.5 cursor-pointer"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (isDedicatedTab) return;
                    if (isOpen) {
                      setIsOpen(false);
                    } else {
                      setIsOpen(true);
                      setIsProfileExpanded(false);
                      setUnreadCount(0);
                    }
                  }}
                >
                  <div
                    className="relative w-8 h-8 rounded-full border border-slate-200 bg-slate-100 flex items-center justify-center shrink-0"
                  >
                    <div className="w-full h-full rounded-full overflow-hidden flex items-center justify-center">
                      {loggedInUser.profilePictureUrl ? (
                        <img src={loggedInUser.profilePictureUrl} className="w-full h-full object-cover" alt="Avatar" />
                      ) : (
                        <LinkedInDefaultAvatar />
                      )}
                    </div>
                    {renderStatusBadge(myProfile.presenceStatus, "border-2 border-white")}
                  </div>
                  <span className="font-bold text-slate-800 text-[14px] tracking-wide select-none">Mensajes</span>
                  {(unreadCount > 0 || unreadTransfersCount > 0) && !isOpen && (
                    <span className="bg-red-500 text-white text-[9px] font-black rounded-full px-1.5 py-0.5 shadow leading-none">
                      {Math.max(unreadCount, unreadTransfersCount)}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1 text-slate-500">
                  <button
                    className="hover:text-slate-900 p-1.5 rounded-full hover:bg-slate-100 transition-colors flex items-center justify-center cursor-pointer"
                    title="Mi Perfil"
                    onClick={(e) => { e.stopPropagation(); setIsProfileExpanded(prev => !prev); }}
                  >
                    <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4 text-[#5e5e5e] hover:text-slate-800">
                      <path d="M12 10.5c-.83 0-1.5.67-1.5 1.5s.67 1.5 1.5 1.5 1.5-.67 1.5-1.5-.67-1.5-1.5-1.5zm-6 0c-.83 0-1.5.67-1.5 1.5s.67 1.5 1.5 1.5 1.5-.67 1.5-1.5-.67-1.5-1.5-1.5zm12 0c-.83 0-1.5.67-1.5 1.5s.67 1.5 1.5 1.5 1.5-.67 1.5-1.5-.67-1.5-1.5-1.5z" />
                    </svg>
                  </button>
                  <button
                    className="hover:text-slate-900 p-1.5 rounded-full hover:bg-slate-100 transition-colors flex items-center justify-center cursor-pointer"
                    title="Nuevo mensaje"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!isOpen) {
                        setIsOpen(true);
                        setUnreadCount(0);
                      }
                      setIsProfileExpanded(false);
                      setActiveTabSub('contactos');
                      setSearchTerm('');
                    }}
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5 text-[#5e5e5e] hover:text-slate-800">
                      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                      <path d="M18.5 2.5a2.121 2.121 0 1 1 3 3L12 15l-4 1 1-4Z" />
                    </svg>
                  </button>
                  <button
                    className="hover:text-slate-900 p-1.5 rounded-full hover:bg-slate-100 transition-colors flex items-center justify-center cursor-pointer"
                    title={isOpen ? "Minimizar" : "Expandir"}
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsOpen(!isOpen);
                      setIsProfileExpanded(false);
                      if (!isOpen) setUnreadCount(0);
                    }}
                  >
                    {isOpen ? (
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5 text-[#5e5e5e] hover:text-slate-800">
                        <polyline points="6 9 12 15 18 9" />
                      </svg>
                    ) : (
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5 text-[#5e5e5e] hover:text-slate-800">
                        <polyline points="18 15 12 9 6 15" />
                      </svg>
                    )}
                  </button>
                </div>
              </div>
            )}

            {/* List Pane View */}
            {isOpen && currentPane === 'list' && (
              <div className="flex-grow flex flex-col min-h-0 bg-[#E3EFFE]">
                {/* Search messages bar */}
                <div className={`px-3 py-2.5 shrink-0 ${isDedicatedTab ? 'bg-[#E3EFFE]' : 'bg-white'}`}>
                  <div className="flex items-center bg-white rounded-lg px-2.5 py-1.5 gap-2 border border-[#abc6e9] shadow-xs">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 text-slate-500">
                      <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
                    </svg>
                    <input
                      type="text"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder={activeTabSub === 'mensajes' ? "Buscar conversaciones" : "Buscar contactos"}
                      className="w-full text-xs outline-none bg-transparent text-slate-800 placeholder-slate-500 font-medium"
                    />
                    <button className="text-slate-500 hover:text-slate-700 transition-colors p-0.5">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
                        <line x1="4" y1="21" x2="4" y2="14" /><line x1="4" y1="10" x2="4" y2="3" />
                        <line x1="12" y1="21" x2="12" y2="12" /><line x1="12" y1="8" x2="12" y2="3" />
                        <line x1="20" y1="21" x2="20" y2="16" /><line x1="20" y1="12" x2="20" y2="3" />
                        <line x1="1" y1="14" x2="7" y2="14" /><line x1="9" y1="8" x2="15" y2="8" /><line x1="17" y1="16" x2="23" y2="16" />
                      </svg>
                    </button>
                  </div>
                </div>

                {/* Sub Tabs: Mensajes vs Contactos */}
                <div className="flex border-b border-[#abc6e9] text-xs font-semibold text-[#183c7d] bg-[#f0f5fc] shrink-0 select-none">
                  <button
                    onClick={() => setActiveTabSub('mensajes')}
                    className={`flex-1 py-2.5 text-center transition-all cursor-pointer ${activeTabSub === 'mensajes' ? 'text-[#183c7d] border-b-2 border-[#183c7d] font-bold bg-[#cbdffb]/40' : 'hover:bg-slate-50/50'}`}
                  >
                    Mensajes
                  </button>
                  <button
                    onClick={() => setActiveTabSub('contactos')}
                    className={`flex-1 py-2.5 text-center transition-all cursor-pointer ${activeTabSub === 'contactos' ? 'text-[#183c7d] border-b-2 border-[#183c7d] font-bold bg-[#cbdffb]/40' : 'hover:bg-slate-50/50'}`}
                  >
                    Contactos
                  </button>
                </div>

                {/* Scrollable list body */}
                <div className="flex-1 overflow-y-auto min-h-0 bg-white border border-[#abc6e9] rounded-lg m-2">
                  <div className="divide-y divide-slate-100">
                    {/* PESTAÑA: MENSAJES (Grupo General + usuarios con quienes hay conversación) */}
                    {activeTabSub === 'mensajes' && (
                      <>
                        {/* Canal Especial: Archivos recibidos (encima de Grupo General) */}
                        {(!isSearching || normalizeText("Archivos recibidos").includes(normalizeText(searchTerm))) && (
                          <div
                            onClick={() => {
                              setActiveChannel('archivos_recibidos');
                              setCurrentPane('chat');
                            }}
                            className={`flex items-center space-x-3 p-3 transition-colors cursor-pointer bg-white hover:bg-slate-50 border-b border-slate-100 border-l-4 ${activeChannel === 'archivos_recibidos' ? 'border-l-indigo-600 bg-indigo-50/20' : 'border-l-transparent'}`}
                          >
                            <div className="relative shrink-0 flex items-center justify-center w-9 h-9 rounded-full bg-gradient-to-tr from-indigo-600 to-sky-500 shadow-sm border border-indigo-500 text-white">
                              <Download className="w-5 h-5" strokeWidth={2.3} />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex justify-between items-baseline">
                                <h4 className="text-xs font-bold text-slate-800 truncate flex items-center gap-1.5">
                                  <span>Archivos recibidos</span>
                                  <span className="text-[9px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-1 py-0.2 rounded">
                                    Teléfono
                                  </span>
                                </h4>
                                {lastReceivedTransfer && (
                                  <span className="text-[9px] text-slate-400 font-medium shrink-0 ml-1">
                                    {formatLastMessageDateTime(lastReceivedTransfer.timestamp)}
                                  </span>
                                )}
                              </div>
                              <div className="flex justify-between items-center mt-0.5">
                                <p className="text-[10px] text-slate-500 truncate pr-2">
                                  {lastReceivedTransfer ? (
                                    lastReceivedTransfer.files?.length > 0
                                      ? `📎 ${lastReceivedTransfer.files.length} archivo(s): ${lastReceivedTransfer.files.map(f => f.name).join(', ')}`
                                      : (lastReceivedTransfer.text || 'Transferencia recibida')
                                  ) : (
                                    'Archivos enviados desde tu teléfono'
                                  )}
                                </p>
                                {unreadTransfersCount > 0 && (
                                  <span className="bg-emerald-600 text-white text-[9px] font-black rounded-full px-1.5 py-0.5 leading-none shadow-sm shrink-0 border border-white animate-pulse">
                                    {unreadTransfersCount}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        )}

                        {/* Grupo General */}
                        {(!isSearching || normalizeText("Grupo General").includes(normalizeText(searchTerm))) && (
                          <div
                            onClick={() => {
                              setActiveChannel('general');
                              setCurrentPane('chat');
                            }}
                            className={`flex items-center space-x-3 p-3 transition-colors cursor-pointer bg-white hover:bg-slate-50 border-b border-slate-100 border-l-4 ${activeChannel === 'general' ? 'border-l-emerald-600 bg-emerald-50/10' : 'border-l-transparent'}`}
                          >
                            <div className="relative shrink-0 flex items-center justify-center w-9 h-9 rounded-full bg-gradient-to-tr from-[#0078d7] via-[#0288d1] to-[#26a69a] shadow-sm border border-sky-600 text-white">
                              {/* WLM Duo Buddy Icon */}
                              <svg className="w-5 h-5 text-white" viewBox="0 0 24 24" fill="currentColor">
                                {/* Left Buddy (Green MSN buddy) */}
                                <circle cx="8" cy="7.5" r="2.8" fill="#4ade80" />
                                <path d="M2.5 17.5c0-2.8 2.5-5 5.5-5s5.5 2.2 5.5 5v1h-11v-1z" fill="#4ade80" />
                                {/* Right Buddy (White/Blue MSN buddy) */}
                                <circle cx="15.8" cy="7" r="3" fill="#ffffff" />
                                <path d="M10 17c0-3 2.6-5.5 5.8-5.5s5.8 2.5 5.8 5.5v1.5H10V17z" fill="#ffffff" />
                              </svg>
                              <div className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 border-white bg-emerald-600"></div>
                            </div>
                            <div className="flex-1 min-w-0">
                              {(() => {
                                const lastGeneralMsg = messagesGeneral[messagesGeneral.length - 1];
                                const unreadCount = channelUnread['general']?.count || 0;
                                return (
                                  <>
                                    <div className="flex justify-between items-baseline">
                                      <h4 className="text-xs font-bold text-slate-800 truncate">Grupo General</h4>
                                      {lastGeneralMsg && (
                                        <span className="text-[9px] text-slate-400 font-medium shrink-0 ml-1">
                                          {formatLastMessageDateTime(lastGeneralMsg.timestamp)}
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex justify-between items-center mt-0.5">
                                      <p className="text-[10px] text-slate-500 truncate pr-2">
                                        {lastGeneralMsg ? (
                                          <>
                                            <span className="font-semibold">{lastGeneralMsg.senderUsername === loggedInUser.username ? 'Tú' : lastGeneralMsg.senderName}:</span> {lastGeneralMsg.isNudge ? '📢 Zumbido' : lastGeneralMsg.text}
                                          </>
                                        ) : (
                                          'Chat con todo el equipo médico'
                                        )}
                                      </p>
                                      {unreadCount > 0 && (
                                        <span className="bg-red-500 text-white text-[9px] font-black rounded-full px-1.5 py-0.5 leading-none shadow-sm shrink-0 border border-white">
                                          {unreadCount}
                                        </span>
                                      )}
                                    </div>
                                  </>
                                );
                              })()}
                            </div>
                          </div>
                        )}

                        {/* Lista de usuarios con conversaciones privadas */}
                        {messagePartnersList.map(user => {
                          const unread = getUnreadForUser(user.id);
                          const lastPrivateMsg = getLastPrivateMessage(user.id);
                          const presence = getUserPresenceStatus(user.id);

                          return (
                            <div
                              key={user.id}
                              onClick={() => {
                                setActiveChannel(`private_${user.id}`);
                                setCurrentPane('chat');
                              }}
                              className={`flex items-center space-x-3 p-3 transition-colors cursor-pointer bg-white hover:bg-slate-50 ${activeChannel === `private_${user.id}` ? 'border-l-4 border-emerald-600 bg-emerald-50/10' : ''}`}
                            >
                              <div className="relative shrink-0 w-9 h-9">
                                <div className="w-full h-full rounded-full border border-slate-200 bg-slate-100 flex items-center justify-center text-slate-600 font-bold text-xs overflow-hidden">
                                  {user.profilePictureUrl ? (
                                    <img src={user.profilePictureUrl} className="w-full h-full object-cover" />
                                  ) : (
                                    <LinkedInDefaultAvatar />
                                  )}
                                </div>
                                {renderStatusBadge(presence, "border-2 border-white")}
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex justify-between items-baseline gap-1">
                                  <div className="flex items-center gap-1.5 truncate min-w-0">
                                    <h4 className="text-xs font-bold text-slate-800 truncate">{user.fullName}</h4>
                                    <div className="flex items-center gap-1 shrink-0">
                                      {user.box && (
                                        <span className="text-[9px] font-semibold text-slate-600 bg-slate-100 px-1 py-0.2 rounded border border-slate-200/80">
                                          Box {user.box}
                                        </span>
                                      )}
                                      <span
                                        className={`w-2.5 h-2.5 rounded-xs border shrink-0 ${getSectorColorClass(user.sector)}`}
                                        title={user.sector ? `Sector ${user.sector}` : 'Sector no asignado (Rojo)'}
                                      />
                                    </div>
                                  </div>
                                  {lastPrivateMsg && (
                                    <span className="text-[9px] text-slate-400 font-medium shrink-0 ml-1">
                                      {formatLastMessageDateTime(lastPrivateMsg.timestamp)}
                                    </span>
                                  )}
                                </div>
                                <div className="flex justify-between items-center mt-0.5">
                                  <p className="text-[10px] text-slate-500 truncate pr-2">
                                    {lastPrivateMsg ? (
                                      <>
                                        <span className="font-semibold text-slate-600">
                                          {lastPrivateMsg.senderUsername === loggedInUser.username ? 'Tú' : lastPrivateMsg.senderName}:
                                        </span>{' '}
                                        <span className="text-slate-600">
                                          {lastPrivateMsg.isNudge ? '📢 Zumbido' : lastPrivateMsg.text}
                                        </span>
                                      </>
                                    ) : (
                                      <span className="text-slate-400 italic">Sin mensajes previos</span>
                                    )}
                                  </p>
                                  {unread && (
                                    <span className="bg-red-500 text-white text-[9px] font-black rounded-full px-1.5 py-0.5 leading-none shadow-sm shrink-0 border border-white">
                                      {unread.count}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}

                        {messagePartnersList.length === 0 && (
                          <div className="p-8 text-center text-xs text-slate-400">
                            No tienes conversaciones activas. Haz clic en "Contactos" para iniciar un chat.
                          </div>
                        )}
                      </>
                    )}

                    {/* PESTAÑA: CONTACTOS (Todos los usuarios con su estado debajo del nombre) */}
                    {activeTabSub === 'contactos' && (
                      <>
                        {allContactsList.map(user => {
                          const unread = getUnreadForUser(user.id);
                          const presence = getUserPresenceStatus(user.id);
                          const isOnline = presence !== 'offline';

                          return (
                            <div
                              key={user.id}
                              onClick={() => {
                                setActiveChannel(`private_${user.id}`);
                                setCurrentPane('chat');
                              }}
                              className={`flex items-center space-x-3 p-3 transition-colors cursor-pointer bg-white hover:bg-slate-50 ${!isOnline ? 'opacity-80 hover:opacity-100' : ''} ${activeChannel === `private_${user.id}` ? 'border-l-4 border-emerald-600 bg-emerald-50/10' : ''}`}
                            >
                              <div className="relative shrink-0 w-9 h-9">
                                <div className="w-full h-full rounded-full border border-slate-200 bg-slate-100 flex items-center justify-center text-slate-600 font-bold text-xs overflow-hidden">
                                  {user.profilePictureUrl ? (
                                    <img src={user.profilePictureUrl} className={`w-full h-full object-cover ${!isOnline ? 'grayscale opacity-85' : ''}`} />
                                  ) : (
                                    <LinkedInDefaultAvatar />
                                  )}
                                </div>
                                {renderStatusBadge(presence, "border-2 border-white")}
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex justify-between items-baseline gap-1">
                                  <div className="flex items-center gap-1.5 truncate min-w-0">
                                    <h4 className="text-xs font-bold text-slate-800 truncate">{user.fullName}</h4>
                                    {(user.box || user.cesfam) && (
                                      <span className="text-[9px] text-slate-400 truncate shrink-0">
                                        ({user.box ? `Box ${user.box}` : ''}{user.box && user.cesfam ? ' • ' : ''}{user.cesfam || ''})
                                      </span>
                                    )}
                                  </div>
                                </div>
                                <div className="flex justify-between items-center mt-0.5">
                                  <p className="text-[10px] text-slate-500 truncate pr-2">
                                    {user.status || (isOnline ? 'Disponible.' : 'Desconectado.')}
                                  </p>
                                  {unread && (
                                    <span className="bg-red-500 text-white text-[9px] font-black rounded-full px-1.5 py-0.5 leading-none shadow-sm shrink-0 border border-white">
                                      {unread.count}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                        {allContactsList.length === 0 && (
                          <div className="p-8 text-center text-xs text-slate-400">No se encontraron contactos.</div>
                        )}
                      </>
                    )}
                  </div>
                </div>
                {/* Mobile Floating Action Button (FAB) for new chat */}
                {isDedicatedTab && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTabSub('contactos');
                      setSearchTerm('');
                    }}
                    className="fixed bottom-18 right-4 w-12 h-12 rounded-full bg-gradient-to-tr from-sky-600 to-sky-500 hover:from-sky-500 hover:to-sky-600 text-white shadow-lg flex items-center justify-center transition-all active:scale-90 z-30 cursor-pointer border border-sky-300/40"
                    title="Nuevo chat"
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
                      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                      <line x1="12" y1="8" x2="12" y2="14" />
                      <line x1="9" y1="11" x2="15" y2="11" />
                    </svg>
                  </button>
                )}
              </div>
            )}

            {/* Chat pane view */}
            {isOpen && currentPane === 'chat' && (
              <div className="flex-grow flex flex-col min-h-0 bg-white">
                {/* Chat header */}
                <div className="bg-gradient-to-b from-[#e1ecfc] to-[#cbdffb] p-3 h-12 flex justify-between items-center text-[#183c7d] border-b border-[#a6c1e3] shrink-0 select-none">
                  <div className="flex items-center space-x-2.5 min-w-0">
                    <button
                      onClick={() => {
                        setCurrentPane('list');
                        setShowContacts(false);
                      }}
                      className="text-slate-500 hover:bg-slate-100 p-1.5 rounded-full transition-colors flex items-center justify-center cursor-pointer shrink-0 relative"
                      title="Volver a la lista"
                    >
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
                        <line x1="19" y1="12" x2="5" y2="12" /><polyline points="12 19 5 12 12 5" />
                      </svg>
                      {(unreadCount > 0 || unreadTransfersCount > 0) && (
                        <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 bg-red-500 rounded-full ring-2 ring-white animate-pulse" />
                      )}
                    </button>

                    {activeChannel === 'archivos_recibidos' ? (
                      <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-indigo-600 to-sky-500 flex items-center justify-center text-white shrink-0 shadow-2xs">
                        <Download className="w-4 h-4" strokeWidth={2.3} />
                      </div>
                    ) : activeChannel === 'general' ? (
                      <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-[#0078d7] via-[#0288d1] to-[#26a69a] flex items-center justify-center text-white shrink-0 shadow-2xs">
                        <svg className="w-4 h-4 text-white" viewBox="0 0 24 24" fill="currentColor">
                          <circle cx="8" cy="7.5" r="2.8" fill="#4ade80" />
                          <path d="M2.5 17.5c0-2.8 2.5-5 5.5-5s5.5 2.2 5.5 5v1h-11v-1z" fill="#4ade80" />
                          <circle cx="15.8" cy="7" r="3" fill="#ffffff" />
                          <path d="M10 17c0-3 2.6-5.5 5.8-5.5s5.8 2.5 5.8 5.5v1.5H10V17z" fill="#ffffff" />
                        </svg>
                      </div>
                    ) : null}

                    <div className="min-w-0">
                      <h3 className="font-bold text-sm text-shadow-sm truncate max-w-[170px]" title={chatTitle}>
                        {chatTitle}
                      </h3>
                      <span className="text-[9px] text-slate-500 block -mt-0.5 truncate max-w-[210px]">
                        {activeChannel === 'archivos_recibidos'
                          ? 'Descargas / Recibidos desde PORTAL MÉDICO'
                          : activeChannel.startsWith('private_')
                            ? (onlineUsers.some(u => u.id === activeChannel.replace('private_', '')) ? 'En línea' : 'Desconectado')
                            : 'Chat de grupo'}
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      setIsOpen(false);
                      setUnreadCount(0);
                    }}
                    className="text-slate-400 hover:text-slate-800 transition-colors p-1.5 rounded hover:bg-slate-100 shrink-0 cursor-pointer"
                    title="Minimizar"
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
                      <polyline points="6 9 12 15 18 9" />
                    </svg>
                  </button>
                </div>

                {/* Messages body */}
                <div className={isDedicatedTab
                  ? "flex-1 p-3 overflow-y-auto space-y-3 bg-[#f0f4fc] min-h-0"
                  : "flex-1 p-3 md:p-4 overflow-y-auto space-y-4 shadow-inner bg-white border border-sky-200 rounded-lg m-2 min-h-0"}>
                  {activeChannel === 'archivos_recibidos' ? (
                    receivedTransfers.length === 0 ? (
                      <div className="h-full flex flex-col items-center justify-center text-slate-400 p-6 text-center">
                        <div className="w-16 h-16 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center mb-3 text-indigo-500 shadow-xs">
                          <Download className="w-8 h-8" strokeWidth={2.2} />
                        </div>
                        <p className="text-sm font-bold text-slate-700">Sin archivos recibidos todavía</p>
                        <p className="text-xs text-slate-500 mt-1 max-w-xs leading-relaxed">
                          En la app del teléfono, usa el botón <span className="font-semibold text-indigo-600">"Enviar a PC"</span>. Los archivos y textos se guardarán automáticamente en tu carpeta <strong className="text-slate-700">Descargas / Recibidos desde PORTAL MÉDICO</strong> de este equipo.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <div className="p-3 bg-gradient-to-r from-indigo-50 via-sky-50 to-emerald-50 border border-indigo-200 rounded-xl text-xs text-slate-700 flex items-start gap-2.5 shadow-xs">
                          <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-xs font-bold">
                            <Download className="w-4 h-4" strokeWidth={2.3} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="font-bold text-indigo-950">Descarga automática en este PC</p>
                            <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                              Los archivos y textos recibidos se guardan automáticamente en tu carpeta <strong className="text-indigo-900 font-semibold">Descargas / Recibidos desde PORTAL MÉDICO</strong> del equipo y se eliminan de la nube al descargarse para mantenerla libre.
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {typeof window !== 'undefined' && 'showDirectoryPicker' in window && !hasNativeFolderAccess() && (
                              <button
                                type="button"
                                onClick={async () => {
                                  const ok = await setBrowserDownloadFolder();
                                  if (ok) alert('Carpeta vinculada con éxito. Los archivos se guardarán directamente en "Recibidos desde PORTAL MÉDICO".');
                                }}
                                className="px-2.5 py-1 text-[11px] font-semibold text-indigo-700 bg-white hover:bg-indigo-50 border border-indigo-200 rounded-lg transition-colors cursor-pointer"
                                title="Vincular la carpeta Descargas en el navegador"
                              >
                                📁 Vincular carpeta
                              </button>
                            )}
                            <button
                              onClick={handleClearAllTransfers}
                              className="px-2.5 py-1 text-[11px] font-semibold text-rose-600 hover:text-white hover:bg-rose-600 border border-rose-200 hover:border-rose-600 rounded-lg transition-colors cursor-pointer shrink-0"
                            >
                              Vaciar historial
                            </button>
                          </div>
                        </div>

                        {receivedTransfers.map((item) => {
                          const itemDate = new Date(item.timestamp || Date.now());
                          const fechaStr = itemDate.toLocaleDateString('es-CL', { day: '2-digit', month: '2-digit', year: 'numeric' });
                          const horaStr = itemDate.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' hrs';

                          return (
                            <div key={item.id} className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden transition-all hover:border-indigo-200">
                              {/* Header with clear Fecha and Hora */}
                              <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2.5">
                                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0"></span>
                                  <div>
                                    <div className="flex items-center gap-1.5">
                                      <span className="text-xs font-bold text-slate-800">
                                        Recibido desde {item.senderFullName || item.senderUsername}
                                      </span>
                                      <span className="text-[10px] text-slate-400 font-normal">(@{item.senderUsername})</span>
                                    </div>
                                    <div className="flex items-center gap-2 text-[11px] text-slate-500 font-medium mt-0.5">
                                      <span className="font-semibold text-slate-700">📅 Fecha: {fechaStr}</span>
                                      <span className="text-slate-300">•</span>
                                      <span className="font-semibold text-slate-700">⏰ Hora: {horaStr}</span>
                                    </div>
                                  </div>
                                </div>
                                <div className="flex items-center gap-2">
                                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                                    <Check className="w-3 h-3 text-emerald-600" />
                                    Guardado en Descargas / Recibidos desde PORTAL MÉDICO
                                  </span>
                                  <button
                                    onClick={() => handleDeleteTransfer(item.id)}
                                    className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors cursor-pointer"
                                    title="Eliminar de este historial"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>

                              <div className="p-3.5 space-y-3">
                                {/* Text Message (saved as .txt) */}
                                {item.text && (
                                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 relative group">
                                    <div className="flex items-center justify-between mb-1.5 pb-1 border-b border-slate-200/60">
                                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wide flex items-center gap-1">
                                        <FileText className="w-3.5 h-3.5 text-indigo-600" />
                                        Mensaje de texto (Guardado como .txt)
                                      </span>
                                      <span className="text-[10px] text-emerald-700 font-semibold flex items-center gap-1">
                                        <Check className="w-3 h-3" />
                                        Descargado automáticamente
                                      </span>
                                    </div>
                                    <p className="text-xs text-slate-800 whitespace-pre-wrap leading-relaxed select-text font-sans">
                                      {item.text}
                                    </p>
                                    <div className="mt-2.5 flex items-center justify-end gap-2 pt-1 border-t border-slate-200/40">
                                      <button
                                        onClick={() => handleCopyText(item.text, item.id)}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:text-indigo-600 bg-white border border-slate-200 rounded-md shadow-2xs hover:border-indigo-300 transition-colors cursor-pointer"
                                      >
                                        {copiedTextId === item.id ? (
                                          <>
                                            <Check className="w-3 h-3 text-emerald-600" />
                                            <span className="text-emerald-700 font-semibold">Copiado</span>
                                          </>
                                        ) : (
                                          <>
                                            <Copy className="w-3 h-3" />
                                            <span>Copiar texto</span>
                                          </>
                                        )}
                                      </button>
                                      <button
                                        onClick={() => handleDownloadTextAsFile(item.text, item.timestamp, item.senderFullName || item.senderUsername)}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:text-white hover:bg-indigo-600 bg-indigo-50 border border-indigo-200 hover:border-indigo-600 rounded-md shadow-2xs transition-colors cursor-pointer"
                                        title="Descargar de nuevo como archivo .txt a Recibidos desde PORTAL MÉDICO"
                                      >
                                        <Download className="w-3 h-3" />
                                        <span>Descargar .txt</span>
                                      </button>
                                    </div>
                                  </div>
                                )}

                                {/* Attached Files (photos, pdf, etc.) */}
                                {item.files && item.files.length > 0 && (
                                  <div className="space-y-2">
                                    <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">
                                      Archivos adjuntos ({item.files.length})
                                    </span>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                      {item.files.map((file) => {
                                        const isImg = file.type?.startsWith('image/') || file.name.match(/\.(jpg|jpeg|png|webp|gif)$/i);
                                        return (
                                          <div
                                            key={file.id}
                                            className="border border-slate-200 rounded-lg p-2 flex items-center gap-2.5 bg-slate-50/50 hover:bg-slate-50 transition-colors"
                                          >
                                            {isImg ? (
                                              <div
                                                onClick={() => setViewingImageModal({ name: file.name, url: file.data })}
                                                className="w-12 h-12 rounded-md bg-slate-200 overflow-hidden shrink-0 cursor-pointer border border-slate-300 hover:opacity-90 relative group"
                                                title="Clic para ampliar"
                                              >
                                                <img src={file.data} alt={file.name} className="w-full h-full object-cover" />
                                                <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                                                  <ExternalLink className="w-4 h-4 text-white" />
                                                </div>
                                              </div>
                                            ) : (
                                              <div className="w-12 h-12 rounded-md bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
                                                <FileText className="w-6 h-6" />
                                              </div>
                                            )}

                                            <div className="flex-1 min-w-0">
                                              <p className="text-xs font-semibold text-slate-800 truncate" title={file.name}>
                                                {file.name}
                                              </p>
                                              <p className="text-[10px] text-slate-400">
                                                {formatFileSize(file.size)}
                                              </p>
                                              <div className="mt-1 flex items-center gap-2">
                                                {isImg && (
                                                  <button
                                                    onClick={() => setViewingImageModal({ name: file.name, url: file.data })}
                                                    className="text-[10px] font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                                                  >
                                                    Ver
                                                  </button>
                                                )}
                                                <button
                                                  onClick={() => triggerDownload(file.data, file.name)}
                                                  className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 hover:text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2 py-0.5 rounded cursor-pointer transition-colors"
                                                  title="Descargar de nuevo a Recibidos desde PORTAL MÉDICO"
                                                >
                                                  <Download className="w-3 h-3" />
                                                  Descargar
                                                </button>
                                              </div>
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )
                  ) : activeMessages.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-slate-400 space-y-3">
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12 text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                      </svg>
                      <p className="text-xs font-semibold">No hay mensajes aún.</p>
                    </div>
                  ) : (
                    activeMessages.map((msg, index) => {
                      const prevMsg = index > 0 ? activeMessages[index - 1] : null;
                      const isConsecutive = prevMsg && prevMsg.senderUsername === msg.senderUsername && !msg.isNudge && !prevMsg?.isNudge && (msg.timestamp?.toMillis ? msg.timestamp.toMillis() : 0) - (prevMsg.timestamp?.toMillis ? prevMsg.timestamp.toMillis() : 0) < 5 * 60 * 1000;
                      const nextMsg = index < activeMessages.length - 1 ? activeMessages[index + 1] : null;
                      const isNextConsecutive = nextMsg && nextMsg.senderUsername === msg.senderUsername && !msg.isNudge && !nextMsg?.isNudge && (nextMsg.timestamp?.toMillis ? nextMsg.timestamp.toMillis() : 0) - (msg.timestamp?.toMillis ? msg.timestamp.toMillis() : 0) < 5 * 60 * 1000;

                      const isMe = msg.senderUsername === loggedInUser.username;
                      const amIMentioned = activeChannel === 'general' && !isMe && checkIfMentioned(msg.text);

                      if (msg.isNudge) {
                        return (
                          <div key={msg.id} className="flex justify-center my-2">
                            <div className="px-3 py-1 bg-red-50 text-red-600 text-xs font-bold rounded-full border border-red-200 shadow-sm flex items-center space-x-1">
                              <span className="text-base text-red-500 animate-pulse">📢</span>
                              <span>{isMe ? 'Has enviado un zumbido.' : `¡${msg.senderName} te ha enviado un zumbido!`}</span>
                            </div>
                          </div>
                        );
                      } else {
                        const senderUser = onlineUsers.find(u => u.id === msg.senderUsername) || historicalUsers.find(u => u.id === msg.senderUsername);
                        const senderPic = isMe ? (profilePic || loggedInUser.profilePictureUrl) : senderUser?.profilePictureUrl;

                        return (
                          <div key={msg.id} className={`flex items-end gap-2 ${isMe ? 'flex-row-reverse' : 'flex-row'} ${isConsecutive ? 'mt-1' : 'mt-3'}`}>
                            {/* Avatar Círculo a la izquierda (o derecha si es el usuario actual) */}
                            <div className="w-7 h-7 rounded-full overflow-hidden border border-slate-200 bg-slate-100 shrink-0 flex items-center justify-center shadow-xs">
                              {senderPic ? (
                                <img src={senderPic} className="w-full h-full object-cover" alt={msg.senderName} />
                              ) : (
                                <LinkedInDefaultAvatar />
                              )}
                            </div>

                            <div className={`flex flex-col max-w-[80%] ${isMe ? 'items-end' : 'items-start'}`}>
                              {!isConsecutive && (
                                <div className="flex items-baseline space-x-1 mb-1 px-1">
                                  <span className={`text-[11px] font-bold ${amIMentioned ? 'text-rose-600' : 'text-slate-700'}`}>
                                    {isMe ? 'Tú' : msg.senderName}
                                  </span>
                                  {!isMe && msg.senderSector && msg.senderBox && (
                                    <span className="text-[9px] text-slate-400 font-semibold truncate shrink-0 max-w-[120px]">
                                      · SECTOR {msg.senderSector.toUpperCase()} (BOX {msg.senderBox})
                                    </span>
                                  )}
                                </div>
                              )}

                              {/* Comic Speech Bubble with Tail Arrow */}
                              <div
                                className={`px-3 py-2 flex flex-col relative min-w-[90px] shadow-md text-sm border ${amIMentioned
                                    ? 'bg-rose-50 border-rose-300 ring-1 ring-rose-400 text-slate-800 rounded-2xl'
                                    : isMe
                                      ? 'bg-sky-100 text-slate-800 border-sky-300 shadow-sky-100/50 rounded-2xl rounded-br-xs'
                                      : 'bg-white text-slate-800 border-slate-200 rounded-2xl rounded-bl-xs'
                                  }`}
                                style={{ wordBreak: 'break-word', overflowWrap: 'anywhere' }}
                              >
                                {/* Comic Arrow Tail */}
                                {!isMe ? (
                                  <div className="absolute -left-2 bottom-1.5 w-0 h-0 border-y-[6px] border-y-transparent border-r-[8px] border-r-white drop-shadow-xs" />
                                ) : (
                                  <div className="absolute -right-2 bottom-1.5 w-0 h-0 border-y-[6px] border-y-transparent border-l-[8px] border-l-sky-100 drop-shadow-xs" />
                                )}

                                {msg.isPtt && msg.audioData ? (
                                  <div className="flex items-center gap-2.5 py-0.5 min-w-[175px]">
                                    <button
                                      type="button"
                                      onClick={() => handleTogglePlayPttMessage(msg)}
                                      className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-all cursor-pointer shadow-sm ${playingPttId === msg.id
                                          ? 'bg-red-600 text-white animate-pulse'
                                          : 'bg-red-600 hover:bg-red-700 text-white'
                                        }`}
                                      title={playingPttId === msg.id ? 'Detener audio PTT' : 'Reproducir audio PTT'}
                                    >
                                      {playingPttId === msg.id ? (
                                        <Square className="w-3.5 h-3.5 fill-current" />
                                      ) : (
                                        <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                                      )}
                                    </button>
                                    <div className="flex flex-col flex-1 min-w-0">
                                      <div className="flex items-center gap-1.5">
                                        <Radio className={`w-3.5 h-3.5 text-red-600 shrink-0 ${playingPttId === msg.id ? 'animate-pulse' : ''}`} />
                                        <span className="text-xs font-extrabold text-red-700 tracking-wide uppercase">
                                          PTT
                                        </span>
                                        <span className="text-[11px] font-semibold text-slate-500">
                                          {msg.audioDuration ? `${msg.audioDuration}s` : 'Audio'}
                                        </span>
                                      </div>
                                      <div className="flex items-center gap-0.5 mt-1 h-2.5">
                                        {[35, 70, 50, 95, 65, 85, 40, 75, 55, 90, 45, 60].map((h, idx) => (
                                          <span
                                            key={idx}
                                            className={`w-1 rounded-full transition-all ${playingPttId === msg.id
                                                ? 'bg-red-500 animate-pulse'
                                                : 'bg-red-300/90'
                                              }`}
                                            style={{ height: `${h}%` }}
                                          />
                                        ))}
                                      </div>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="mb-0.5 leading-relaxed">{renderMessageText(msg.text)}</div>
                                )}
                                <div className={`self-end flex items-center space-x-1 text-[9px] -mb-0.5 mt-0.5 ${isMe ? 'text-sky-700/70 font-medium' : 'text-slate-400/90'}`}>
                                  <span>{formatTime(msg.timestamp)}</span>
                                  {isMe && activeChannel.startsWith('private_') && (
                                    <span className="font-bold leading-none flex items-center h-full">
                                      {msg.status === 'read' ? (
                                        <span className="text-blue-500 text-[10px] tracking-tighter">✓✓</span>
                                      ) : msg.status === 'received' ? (
                                        <span className="text-slate-400 text-[10px] tracking-tighter">✓✓</span>
                                      ) : (
                                        <span className="text-slate-400 text-[10px]">✓</span>
                                      )}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      }
                    })
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* Typing indicator */}
                {activeChannel !== 'archivos_recibidos' && (
                  <div className="h-5 px-3 bg-[#e8f2fc] text-[10px] text-[#2c539e] italic flex items-center border-t border-[#c6d7ed] shrink-0 select-none">
                    {onlineUsers.some(u => u.id !== loggedInUser.username && u.typingTo === (activeChannel.startsWith('private_') ? loggedInUser.username : activeChannel))
                      ? onlineUsers.find(u => u.id !== loggedInUser.username && u.typingTo === (activeChannel.startsWith('private_') ? loggedInUser.username : activeChannel))?.fullName + " está escribiendo..."
                      : ""}
                  </div>
                )}

                {/* Toolbar */}
                {canSendMessages && activeChannel !== 'archivos_recibidos' && (
                  <div className="bg-gradient-to-b from-[#f3f7fd] to-[#d7e5f9] px-2 py-1 flex items-center border-y border-[#b4cbe7] shrink-0 shadow-xs z-10 select-none">
                    <div className="relative mr-2">
                      <button
                        onClick={() => setShowEmojis(!showEmojis)}
                        className="p-1.5 text-slate-600 hover:text-sky-600 hover:bg-white rounded transition-colors shadow-sm bg-slate-100 border border-slate-300 flex items-center justify-center flex-shrink-0 cursor-pointer"
                        title="Emojis"
                        type="button"
                      >
                        <span className="text-[12px] leading-none">😃</span>
                      </button>
                      {showEmojis && (
                        <div className="absolute bottom-full left-0 mb-2 p-2 bg-white border border-slate-200 shadow-xl rounded-lg w-64 z-20">
                          <div className="text-[10px] font-bold text-sky-700 mb-1.5 pb-1 border-b border-slate-100 flex items-center justify-between">
                            <span>Emoticonos MSN</span>
                            <span className="text-[9px] font-normal text-slate-400">Hover para código</span>
                          </div>
                          <div className="grid grid-cols-6 gap-1 max-h-52 overflow-y-auto custom-scrollbar pr-0.5">
                            {MSN_EMOTICONS.map((em) => (
                              <button
                                key={em.code}
                                onClick={() => {
                                  setNewMessage((prev) => {
                                    const sep = prev && !prev.endsWith(' ') && !prev.endsWith('\n') ? ' ' : '';
                                    return `${prev}${sep}${em.code} `;
                                  });
                                  setShowEmojis(false);
                                  textareaRef.current?.focus();
                                }}
                                className="hover:bg-sky-50 hover:scale-110 p-1 text-base rounded transition-all cursor-pointer flex items-center justify-center"
                                title={`${em.code} — ${em.label}`}
                                type="button"
                              >
                                {em.emoji}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                    <button
                      onClick={handleSendNudge}
                      className="p-1.5 text-slate-600 hover:text-sky-600 hover:bg-white rounded transition-colors shadow-sm bg-slate-100 border border-slate-300 flex items-center space-x-1 cursor-pointer"
                      title="Enviar un zumbido"
                      type="button"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 2a6 6 0 00-6 6v3.586l-.707.707A1 1 0 004 14h12a1 1 0 00.707-1.707L16 11.586V8a6 6 0 00-6-6zM10 18a3 3 0 01-3-3h6a3 3 0 01-3 3z" />
                      </svg>
                      <span className="text-[10px] font-bold">Zumbido</span>
                    </button>
                  </div>
                )}

                {/* Input form */}
                {activeChannel === 'archivos_recibidos' ? (
                  <div className="p-2.5 bg-gradient-to-r from-slate-50 via-indigo-50/40 to-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600 shrink-0">
                    <div className="flex items-center gap-2">
                      <Download className="w-4 h-4 text-indigo-600 shrink-0" strokeWidth={2.3} />
                      <span className="text-[11px] font-medium text-slate-700">
                        Guardado automático en: <strong className="text-slate-900 font-semibold">Descargas / Recibidos desde PORTAL MÉDICO</strong>
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={loadLocalTransfers}
                        className="px-2.5 py-1 text-[11px] font-bold text-indigo-700 hover:bg-indigo-50 rounded border border-indigo-200 transition-colors cursor-pointer"
                      >
                        Actualizar
                      </button>
                    </div>
                  </div>
                ) : canSendMessages ? (
                  <form onSubmit={handleSendMessage} className="relative p-2 md:p-3 bg-[#f0f5fc] border-t border-[#b6cef1] shrink-0 flex flex-col">
                    {mentionQuery && mentionSuggestions.length > 0 && activeChannel === 'general' && (
                      <div className="absolute left-2 bottom-[100%] mb-1 w-64 bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden z-20">
                        <div className="px-3 py-1.5 bg-sky-50 text-xs font-bold text-sky-800 border-b border-sky-100 flex justify-between select-none">
                          <span>Mencionar...</span>
                          <span className="text-sky-600/50 font-normal">Esc para cancelar</span>
                        </div>
                        <div className="max-h-40 overflow-y-auto">
                          {mentionSuggestions.map((sug, i) => (
                            <div
                              key={sug}
                              onClick={() => acceptSuggestion(sug)}
                              onMouseEnter={() => setSelectedSuggestionIndex(i)}
                              className={`px-3 py-2 text-sm cursor-pointer border-b border-slate-50 last:border-0 ${i === selectedSuggestionIndex ? 'bg-sky-500 text-white font-medium' : 'hover:bg-sky-50 text-slate-700'}`}
                            >
                              @{sug}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="flex flex-col space-y-2 relative">
                      <textarea
                        ref={textareaRef}
                        value={newMessage}
                        onChange={handleTextChange}
                        onKeyDown={handleKeyDown}
                        placeholder={activeChannel === 'general' ? "Escribe al grupo (Usa @ para autocompletar, :) para emojis)" : "Escribe tu mensaje privado..."}
                        rows={2}
                        style={{ resize: 'none' }}
                        className="w-full px-3 py-2 bg-white border border-[#abc6e9] focus:border-[#7A96DF] focus:ring-1 focus:ring-[#7A96DF] rounded text-sm outline-none transition-all"
                      />
                      <div className="flex justify-between items-center gap-2">
                        <div className="text-[9px] text-slate-400 font-medium select-none truncate min-w-0">
                          {isRecordingPtt ? (
                            <span className="text-red-600 font-bold flex items-center gap-1 animate-pulse">
                              <span className="w-2 h-2 rounded-full bg-red-600 inline-block shrink-0" />
                              <span className="truncate">Transmitiendo ({pttRecordSeconds}s)...</span>
                            </span>
                          ) : isSendingPtt ? (
                            <span className="text-sky-600 font-bold">Enviando PTT...</span>
                          ) : pttError ? (
                            <span className="text-red-600 font-semibold truncate">{pttError}</span>
                          ) : (
                            'Ej: :) :D (L) (8) k9 (H) (6) (A) (C)'
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {activeChannel.startsWith('private_') && (
                            <button
                              type="button"
                              onPointerDown={handlePttPointerDown}
                              onPointerUp={handlePttPointerUp}
                              onPointerCancel={handlePttPointerUp}
                              onContextMenu={(e) => e.preventDefault()}
                              disabled={isSendingPtt}
                              title="Mantén presionado para hablar (Walkie-Talkie PTT)"
                              className={`px-3.5 py-1.5 font-bold rounded border shadow-sm text-sm transition-all cursor-pointer select-none touch-none flex items-center gap-1.5 text-white ${isRecordingPtt
                                  ? 'bg-red-700 border-red-900 ring-2 ring-red-400 scale-95 animate-pulse'
                                  : 'bg-red-600 hover:bg-red-700 active:bg-red-800 border-red-700'
                                } disabled:opacity-50 disabled:cursor-not-allowed`}
                            >
                              <Mic className="w-3.5 h-3.5 shrink-0" />
                              <span>{isRecordingPtt ? `PTT ${pttRecordSeconds}s` : 'PTT'}</span>
                            </button>
                          )}
                          <button
                            type="submit"
                            disabled={!newMessage.trim()}
                            className="px-6 py-1.5 bg-gradient-to-b from-[#e3effe] to-[#b9d7fa] text-[#183c7d] font-bold rounded border border-[#7A96DF] hover:from-[#c8ddfa] hover:to-[#a0c5f5] focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed shadow-sm text-sm transition-all cursor-pointer"
                          >
                            Enviar
                          </button>
                        </div>
                      </div>
                    </div>
                  </form>
                ) : (
                  <div className="p-3 bg-slate-100 border-t border-slate-200 text-center text-xs text-slate-500 shrink-0 italic">
                    Escribir en este canal está deshabilitado para tu cuenta.
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Profile Viewing Modal */}
      {viewingProfileOf && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm" onClick={() => setViewingProfileOf(null)}>
          <div className="bg-white rounded-xl shadow-2xl max-w-sm w-full overflow-hidden border border-slate-200" onClick={e => e.stopPropagation()}>
            <div className="h-24 bg-gradient-to-r from-sky-400 to-blue-500 relative overflow-hidden">
              <div className="absolute inset-0 opacity-20 mix-blend-overlay" style={{ backgroundImage: 'url("data:image/svg+xml,%3Csvg width=\'20\' height=\'20\' viewBox=\'0 0 20 20\' xmlns=\'http://www.w3.org/2000/svg\'%3E%3Cpath d=\'M0 0h10v10H0V0zm10 10h10v10H10V10z\' fill=\'%23ffffff\' fill-rule=\'evenodd\'/%3E%3C/svg%3E")' }}></div>
            </div>
            <div className="px-6 pb-6 relative">
              <div className="absolute -top-12 left-1/2 transform -translate-x-1/2 w-24 h-24 rounded-full border-4 border-white bg-white flex items-center justify-center shadow-lg">
                {viewingProfileOf.profilePictureUrl ? (
                  <img src={viewingProfileOf.profilePictureUrl} className="w-full h-full rounded-full object-cover" />
                ) : (
                  <div className="w-full h-full rounded-full bg-gradient-to-br from-sky-200 to-sky-400 flex items-center justify-center text-white text-3xl font-extrabold">
                    {viewingProfileOf.fullName.substring(0, 2).toUpperCase()}
                  </div>
                )}
              </div>
              <div className="mt-14 text-center">
                <h2 className="text-xl font-bold text-slate-800">
                  {viewedUserProfile?.visibleName || viewingProfileOf.fullName}
                </h2>
                <p className="text-sm font-medium text-sky-600 mt-1 uppercase">{viewingProfileOf.profession}</p>
                <div className="mt-4 p-3 bg-slate-50 rounded-lg border border-slate-100 shadow-inner">
                  <p className="text-xs text-slate-500 font-bold uppercase tracking-wider mb-1">Estado</p>
                  <p className="text-sm text-slate-700 italic">"{viewedUserProfile?.status || 'Disponible'}"</p>
                </div>
                <div className="flex justify-center space-x-2 mt-4 text-xs font-semibold text-slate-600">
                  <span className="px-2 py-1 bg-slate-200 rounded">BOX {viewingProfileOf.box}</span>
                  <span className="px-2 py-1 bg-slate-200 rounded">SECTOR {viewingProfileOf.sector.toUpperCase()}</span>
                </div>
                {onViewSocialProfile && (
                  <button
                    onClick={() => {
                      onViewSocialProfile(viewingProfileOf.id);
                      setViewingProfileOf(null);
                      setIsOpen(false);
                    }}
                    className="w-full mt-4 py-2 px-4 bg-sky-600 hover:bg-sky-700 text-white font-bold rounded-lg shadow text-xs transition-colors cursor-pointer focus:outline-none"
                  >
                    Ver muro de publicaciones
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Image Preview Modal for received transfers */}
      {viewingImageModal && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
          onClick={() => setViewingImageModal(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden border border-slate-700/30"
            onClick={e => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800">
              <div className="flex items-center gap-2 truncate pr-2">
                <ImageIcon className="w-4 h-4 text-indigo-400 shrink-0" />
                <span className="text-sm font-semibold truncate">{viewingImageModal.name}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => triggerDownload(viewingImageModal.url, viewingImageModal.name)}
                  className="px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Descargar
                </button>
                <button
                  type="button"
                  onClick={() => setViewingImageModal(null)}
                  className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-4 bg-slate-950/50 flex-1 overflow-auto flex items-center justify-center min-h-[300px]">
              <img
                src={viewingImageModal.url}
                alt={viewingImageModal.name}
                className="max-h-[75vh] max-w-full object-contain rounded-lg shadow-lg"
              />
            </div>
          </div>
        </div>
      )}

      {/* Unificated Profile Dialog handled globally */}

      {/* LIVE INCOMING PTT (WALKIE-TALKIE) FLOATING INDICATOR */}
      {activeIncomingPtt && (
        <div
          className="fixed top-4 right-4 z-[99999] bg-red-600 text-white px-4 py-2.5 rounded-xl shadow-2xl border-2 border-red-400 flex items-center gap-3 animate-pulse"
          style={{ maxWidth: '320px' }}
        >
          <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center shrink-0">
            <Volume2 className="w-5 h-5 text-white" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[10px] font-black uppercase tracking-wider text-red-100 flex items-center gap-1">
              <Radio className="w-3 h-3 shrink-0" />
              <span>PTT En Vivo</span>
            </div>
            <div className="text-xs font-bold truncate">{activeIncomingPtt.senderName}</div>
          </div>
          <button
            type="button"
            onClick={stopCurrentPttAudio}
            className="p-1.5 rounded-lg bg-red-800/80 hover:bg-red-900 text-white transition-colors cursor-pointer shrink-0"
            title="Detener reproducción PTT"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
          </button>
        </div>
      )}

      {/* LOGIN TOASTS FALLBACK STACKED ON Y AXIS (solo en PC / escritorio / navegador) */}
      {!isPhoneDevice() && (
        <div className="fixed bottom-[64px] right-6 flex flex-col gap-3 items-end z-[99999]" style={{ pointerEvents: 'none' }}>
          {loginToasts.map(toast => (
            <div key={toast.id} style={{ pointerEvents: 'auto' }}>
              <LoginToast
                userName={toast.fullName}
                avatarUrl={toast.avatarUrl}
                onClose={() => setLoginToasts(prev => prev.filter(t => t.id !== toast.id))}
              />
            </div>
          ))}
        </div>
      )}
      <style>{`
        @keyframes slideInRight {
          from { transform: translateX(100%); opacity: 0; }
          to { transform: translateX(0); opacity: 1; }
        }
      `}</style>
    </>
  );
};
