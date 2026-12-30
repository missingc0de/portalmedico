import React, { useState, useEffect, useMemo, useRef } from 'react';
import { User, View, OnCallSchedule, SpecialEventData, SpecialEvent } from '../types';
import { db } from '../services/firebase';
import {
  loadLocalNotes,
  saveNotesEverywhere,
  subscribeUserNotesSync,
} from '../services/notesSyncService';
import { collection, query, orderBy, limit, onSnapshot, getDocs, addDoc, setDoc, deleteDoc, updateDoc, doc, serverTimestamp } from 'firebase/firestore';
import { LinkedInDefaultAvatar, resolveChatUserFullName } from './ChatLocal';
import OnCallCalendar from './OnCallCalendar';
import AutomaticTranscriber from './AutomaticTranscriber';
import {
  Monitor,
  StickyNote,
  Calendar,
  Plus,
  CheckCircle2,
  Circle,
  Trash2,
  Clock,
  Megaphone,
  MessageCircle,
  SmilePlus,
  Send,
  Pencil,
  Check,
  ImagePlus,
  X
} from 'lucide-react';

interface DashboardViewProps {
  loggedInUser: User;
  computerBox: string;
  computerSector: string;
  profilePictureUrl?: string;
  profileName?: string;
  onCallScheduleData: OnCallSchedule;
  specialEventsData: SpecialEventData;
  dynamicEvents: SpecialEvent[];
  onSelectView: (view: View) => void;
}

interface DashboardTask {
  id: string;
  title: string;
  description?: string;
  priority: 'Alta' | 'Media' | 'Baja';
  tag?: string;
  completed: boolean;
  dateLabel?: string;
  updatedAt?: number;
}

interface OnlineMember {
  id: string;
  fullName: string;
  profession?: string;
  box?: string;
  sector?: string;
  presenceStatus?: string;
  profilePictureUrl?: string;
  lastSeenMs: number;
  lastOpenedForm?: string;
  lastOpenedFormView?: string;
}

const getFormColorClass = (formTitle?: string, formView?: string): string => {
  const combined = `${formView || ''} ${formTitle || ''}`.toLowerCase();
  if (!combined.trim()) return 'text-slate-400 italic';
  // Azul: Sala ERA / IRA
  if (combined.includes('era') || combined.includes('ira')) {
    return 'text-blue-600 dark:text-blue-400 font-semibold';
  }
  // Verde: ECICEP
  if (combined.includes('ecicep')) {
    return 'text-emerald-600 dark:text-emerald-400 font-semibold';
  }
  // Rojo: Cardiovascular / PSCV / Crónico / PADDS
  if (
    combined.includes('cardiovascular') ||
    combined.includes('pscv') ||
    combined.includes('crónico') ||
    combined.includes('cronico') ||
    combined.includes('padds')
  ) {
    return 'text-red-600 dark:text-red-400 font-semibold';
  }
  // Morado: Salud Mental y PASMI
  if (
    combined.includes('pasmi') ||
    combined.includes('salud mental') ||
    combined.includes('sm') ||
    combined.includes('demencia')
  ) {
    return 'text-purple-600 dark:text-purple-400 font-semibold';
  }
  // Rosado: Niño Sano
  if (combined.includes('ninosano') || combined.includes('niño sano') || combined.includes('nino sano')) {
    return 'text-pink-500 dark:text-pink-400 font-semibold';
  }
  return 'text-slate-600 dark:text-slate-300 font-semibold';
};

const formatShortFormName = (formTitle?: string): string => {
  if (!formTitle) return 'Sin ficha reciente';
  const cleaned = formTitle.replace(/^ficha\s+/i, '').trim();
  return cleaned || 'Sin ficha reciente';
};

const formatSectorBox = (sector?: string, box?: string, isOnline = true): string => {
  const cleanSector = sector && sector.trim() && sector.toLowerCase() !== 'no especificado' ? sector.trim() : '';
  const cleanBox = box && box.trim() ? box.trim() : '';
  if (cleanSector && cleanBox) return `${cleanSector} • Box ${cleanBox}`;
  if (cleanSector) return cleanSector;
  if (cleanBox) return `Box ${cleanBox}`;
  return isOnline ? 'Activo' : 'Offline';
};

interface AvisoComment {
  id: string;
  username: string;
  userFullName: string;
  profilePictureUrl?: string;
  content: string;
  createdAt: string;
}

interface AvisoItem {
  id: string;
  username?: string;
  userFullName: string;
  userProfession?: string;
  profilePictureUrl?: string;
  content: string;
  images?: string[];
  createdAt?: string;
  reactions?: Record<string, string[]>;
  comments?: AvisoComment[];
}

const compressImageToDataUrl = (file: File, maxDim = 800, quality = 0.68): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Formato de imagen inválido'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });

const REACTION_EMOJIS = ['👍', '❤️', '👏', '🎉', '👀'];

const formatDateDDMMYYYY = (date: Date): string => {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}/${month}/${year}`;
};

const getNoteDateDDMMYYYY = (note: DashboardTask): string => {
  if (note.dateLabel && /^\d{2}\/\d{2}\/\d{4}$/.test(note.dateLabel.trim())) {
    return note.dateLabel.trim();
  }
  const numericId = Number(note.id);
  if (!Number.isNaN(numericId) && numericId > 1_000_000_000_000) {
    return formatDateDDMMYYYY(new Date(numericId));
  }
  return note.dateLabel || '';
};

const normalizeSearchStr = (str: string): string =>
  str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

const escapeRegex = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const renderMentionsOnly = (text: string, knownNames: string[]): React.ReactNode => {
  if (!text) return null;
  const sortedNames = [...knownNames]
    .filter((n) => n && n.trim().length > 0)
    .sort((a, b) => b.length - a.length);

  const nameAlternation = sortedNames.map(escapeRegex).join('|');
  const pattern = nameAlternation
    ? new RegExp(`(@(?:${nameAlternation})(?![\\p{L}\\p{N}_])|@[\\p{L}\\p{N}._-]+)`, 'gu')
    : /(@[\p{L}\p{N}._-]+)/gu;

  const parts = text.split(pattern);
  return parts.map((part, idx) => {
    if (part.startsWith('@') && part.length > 1) {
      return (
        <span
          key={idx}
          className="text-sky-600 dark:text-sky-400 font-semibold bg-sky-50 dark:bg-sky-900/30 px-1 py-0.2 rounded"
        >
          {part}
        </span>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
};

const renderTextWithMentions = (text: string, knownNames: string[]): React.ReactNode => {
  if (!text) return null;

  const normalized = text.replace(/<br\s*\/?>/gi, '\n');

  const parseRich = (input: string, keyPrefix: string): React.ReactNode[] => {
    const tokenRegex =
      /(<(b|strong|i|em|u)\b[^>]*>([\s\S]*?)<\/\2>|\*\*\*([^*\n]+?)\*\*\*|\*\*([^*\n]+?)\*\*|\*([^*\n]+?)\*)/gi;

    const nodes: React.ReactNode[] = [];
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    let partIdx = 0;

    while ((match = tokenRegex.exec(input)) !== null) {
      if (match.index > lastIndex) {
        nodes.push(
          <React.Fragment key={`${keyPrefix}-t-${partIdx++}`}>
            {renderMentionsOnly(input.slice(lastIndex, match.index), knownNames)}
          </React.Fragment>
        );
      }

      if (match[2]) {
        const tag = match[2].toLowerCase();
        const inner = parseRich(match[3] || '', `${keyPrefix}-${partIdx}`);
        if (tag === 'b' || tag === 'strong') {
          nodes.push(
            <strong key={`${keyPrefix}-b-${partIdx++}`} className="font-bold">
              {inner}
            </strong>
          );
        } else if (tag === 'i' || tag === 'em') {
          nodes.push(
            <em key={`${keyPrefix}-i-${partIdx++}`} className="italic">
              {inner}
            </em>
          );
        } else if (tag === 'u') {
          nodes.push(
            <u key={`${keyPrefix}-u-${partIdx++}`} className="underline">
              {inner}
            </u>
          );
        }
      } else if (match[4]) {
        nodes.push(
          <strong key={`${keyPrefix}-bi-${partIdx++}`} className="font-bold italic">
            {renderMentionsOnly(match[4], knownNames)}
          </strong>
        );
      } else if (match[5]) {
        nodes.push(
          <strong key={`${keyPrefix}-mb-${partIdx++}`} className="font-bold">
            {renderMentionsOnly(match[5], knownNames)}
          </strong>
        );
      } else if (match[6]) {
        nodes.push(
          <em key={`${keyPrefix}-mi-${partIdx++}`} className="italic">
            {renderMentionsOnly(match[6], knownNames)}
          </em>
        );
      }

      lastIndex = tokenRegex.lastIndex;
    }

    if (lastIndex < input.length) {
      nodes.push(
        <React.Fragment key={`${keyPrefix}-e-${partIdx++}`}>
          {renderMentionsOnly(input.slice(lastIndex), knownNames)}
        </React.Fragment>
      );
    }

    return nodes;
  };

  return parseRich(normalized, 'rt');
};

// Isolated 1-second clock (Inicio dark cyan palette, compact 92px height)
const LiveDashboardClock: React.FC = React.memo(() => {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const dayOfWeek = now.toLocaleDateString('es-CL', { weekday: 'long' }).toUpperCase();
  const day = String(now.getDate()).padStart(2, '0');
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const year = now.getFullYear();
  const dateStr = `${day}/${month}/${year}`;

  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const seconds = String(now.getSeconds()).padStart(2, '0');
  const timeStr = `${hours}:${minutes}:${seconds}`;

  return (
    <div className="flex flex-row items-center gap-3 select-none overflow-hidden shrink-0">
      <Clock className="w-7 h-7 sm:w-8 sm:h-8 text-slate-300 shrink-0 stroke-[2.2]" />
      <div className="flex flex-col min-w-0 items-start justify-center overflow-hidden">
        <span className="text-[11px] sm:text-xs font-bold text-slate-300 tracking-wider uppercase truncate leading-tight mb-0.5">
          {dayOfWeek} {dateStr}
        </span>
        <span className="text-2xl sm:text-3xl font-extrabold text-white font-mono tracking-wider tabular-nums leading-none whitespace-nowrap">
          {timeStr}
        </span>
      </div>
    </div>
  );
});

const DashboardView: React.FC<DashboardViewProps> = ({
  loggedInUser,
  computerBox,
  profilePictureUrl,
  profileName,
  onCallScheduleData,
  specialEventsData,
  dynamicEvents,
  onSelectView,
}) => {
  const displayName = profileName || loggedInUser.fullName;
  const [isCalendarModalOpen, setIsCalendarModalOpen] = useState(false);

  // --- Online team members from Firestore presence + all known users from chat_users ---
  const [onlineMembers, setOnlineMembers] = useState<OnlineMember[]>([]);
  const [allChatUsers, setAllChatUsers] = useState<OnlineMember[]>([]);
  const teamListRef = useRef<HTMLDivElement | null>(null);
  const [teamListHeight, setTeamListHeight] = useState<number>(400);

  useEffect(() => {
    const el = teamListRef.current;
    if (!el) return;
    const update = () => {
      if (el.clientHeight > 0) setTeamListHeight(el.clientHeight);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const q = query(collection(db, 'presence'));
    const unsub = onSnapshot(q, (snap) => {
      const now = Date.now();
      const list: OnlineMember[] = [];
      snap.forEach((d) => {
        const data = d.data() as any;
        let lastSeenMs = now;
        if (typeof data.lastSeenMs === 'number') lastSeenMs = data.lastSeenMs;
        else if (data.lastSeen?.toMillis) lastSeenMs = data.lastSeen.toMillis();
        else if (data.lastSeen?.seconds) lastSeenMs = data.lastSeen.seconds * 1000;

        if (now - lastSeenMs < 120 * 60 * 1000) {
          list.push({
            id: d.id,
            fullName: resolveChatUserFullName(d.id, data.fullName),
            profession: data.profession || '',
            box: data.box || '',
            sector: data.sector || '',
            presenceStatus: 'online',
            profilePictureUrl: data.profilePictureUrl || '',
            lastSeenMs,
            lastOpenedForm: data.lastOpenedForm || '',
            lastOpenedFormView: data.lastOpenedFormView || '',
          });
        }
      });
      setOnlineMembers(list);
    }, () => { });
    return () => unsub();
  }, []);

  useEffect(() => {
    let cancelled = false;
    getDocs(query(collection(db, 'chat_users'))).then((snap) => {
      if (cancelled) return;
      const list: OnlineMember[] = [];
      snap.forEach((d) => {
        const data = d.data() as any;
        let lastSeenMs = 0;
        if (typeof data.lastSeenMs === 'number') lastSeenMs = data.lastSeenMs;
        else if (data.lastSeen?.toMillis) lastSeenMs = data.lastSeen.toMillis();
        else if (data.lastSeen?.seconds) lastSeenMs = data.lastSeen.seconds * 1000;

        list.push({
          id: d.id,
          fullName: resolveChatUserFullName(d.id, data.fullName),
          profession: data.profession || '',
          box: data.box || '',
          sector: data.sector || '',
          presenceStatus: 'offline',
          profilePictureUrl: data.profilePictureUrl || '',
          lastSeenMs,
          lastOpenedForm: data.lastOpenedForm || '',
          lastOpenedFormView: data.lastOpenedFormView || '',
        });
      });
      setAllChatUsers(list);
    }).catch(() => { });
    return () => { cancelled = true; };
  }, []);

  // --- Avisos from Firestore (dashboard_avisos) ---
  const [avisos, setAvisos] = useState<AvisoItem[]>([]);
  const [isAvisoModalOpen, setIsAvisoModalOpen] = useState(false);
  const [newAvisoText, setNewAvisoText] = useState('');
  const [newAvisoImages, setNewAvisoImages] = useState<string[]>([]);
  const [isPublishingAviso, setIsPublishingAviso] = useState(false);
  const [avisoPublishError, setAvisoPublishError] = useState<string | null>(null);
  const [isComposerExpanded, setIsComposerExpanded] = useState(false);
  const [lightboxImageUrl, setLightboxImageUrl] = useState<string | null>(null);
  const avisoPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const [openReactionPickerId, setOpenReactionPickerId] = useState<string | null>(null);
  const [expandedComments, setExpandedComments] = useState<Record<string, boolean>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [submittingCommentId, setSubmittingCommentId] = useState<string | null>(null);
  const [mentionState, setMentionState] = useState<{
    avisoId: string;
    query: string;
    startIdx: number;
    endIdx: number;
    activeIndex: number;
  } | null>(null);
  const commentInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  useEffect(() => {
    const q = query(collection(db, 'dashboard_avisos'), orderBy('timestamp', 'desc'), limit(25));
    const unsub = onSnapshot(q, (snap) => {
      const items: AvisoItem[] = [];
      snap.forEach((d) => {
        const data = d.data() as any;
        const rawImages: string[] = Array.isArray(data.images)
          ? data.images.filter((x: any) => typeof x === 'string' && x.length > 0)
          : typeof data.imageUrl === 'string' && data.imageUrl.length > 0
            ? [data.imageUrl]
            : [];
        items.push({
          id: d.id,
          username: data.username,
          userFullName: data.userFullName || data.authorName || 'Equipo CESFAM',
          userProfession: data.userProfession || '',
          profilePictureUrl: data.profilePictureUrl || data.authorAvatar || '',
          content: data.content || data.text || '',
          images: rawImages,
          createdAt: data.createdAt || '',
          reactions: data.reactions && typeof data.reactions === 'object' ? data.reactions : {},
          comments: Array.isArray(data.comments) ? data.comments : [],
        });
      });
      setAvisos(items);
    }, () => { });
    return () => unsub();
  }, []);

  // Lista combinada de usuarios etiquetables con @
  const mentionableUsers = useMemo(() => {
    const map = new Map<string, OnlineMember>();
    allChatUsers.forEach((u) => {
      if (u.fullName) map.set(u.id, u);
    });
    onlineMembers.forEach((u) => {
      if (u.fullName) map.set(u.id, { ...(map.get(u.id) || {}), ...u });
    });
    if (!map.has(loggedInUser.username)) {
      map.set(loggedInUser.username, {
        id: loggedInUser.username,
        fullName: displayName,
        profession: loggedInUser.profession || '',
        profilePictureUrl: profilePictureUrl || loggedInUser.profilePictureUrl || '',
        lastSeenMs: Date.now(),
      });
    }
    return Array.from(map.values()).sort((a, b) => a.fullName.localeCompare(b.fullName, 'es'));
  }, [allChatUsers, onlineMembers, loggedInUser, displayName, profilePictureUrl]);

  const knownUserNames = useMemo(
    () => mentionableUsers.map((u) => u.fullName),
    [mentionableUsers]
  );

  const usernameToNameMap = useMemo(() => {
    const m = new Map<string, string>();
    mentionableUsers.forEach((u) => m.set(u.id, u.fullName));
    return m;
  }, [mentionableUsers]);

  const filteredMentionUsers = useMemo(() => {
    if (!mentionState) return [];
    const qNorm = normalizeSearchStr(mentionState.query.trim());
    if (!qNorm) return mentionableUsers.slice(0, 6);
    return mentionableUsers
      .filter(
        (u) =>
          normalizeSearchStr(u.fullName).includes(qNorm) ||
          normalizeSearchStr(u.id).includes(qNorm)
      )
      .slice(0, 6);
  }, [mentionState, mentionableUsers]);

  const handleAddAvisoPhotos = async (files: FileList | File[]) => {
    const fileArr = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (fileArr.length === 0) return;
    const remainingSlots = Math.max(0, 4 - newAvisoImages.length);
    if (remainingSlots === 0) return;
    try {
      const compressed = await Promise.all(
        fileArr.slice(0, remainingSlots).map((f) => compressImageToDataUrl(f))
      );
      setNewAvisoImages((prev) => [...prev, ...compressed].slice(0, 4));
      setIsComposerExpanded(true);
    } catch (err) {
      console.error('Error processing aviso image:', err);
    }
  };

  const handleAvisoPhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      await handleAddAvisoPhotos(e.target.files);
      e.target.value = '';
    }
  };

  const handleAvisoPaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const imageFiles: File[] = [];
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith('image/')) {
        const f = items[i].getAsFile();
        if (f) imageFiles.push(f);
      }
    }
    if (imageFiles.length > 0) {
      e.preventDefault();
      await handleAddAvisoPhotos(imageFiles);
    }
  };

  const removeNewAvisoImage = (idx: number) => {
    setNewAvisoImages((prev) => prev.filter((_, i) => i !== idx));
  };

  const publishAvisoViaRest = async (docId: string, data: {
    username: string;
    userFullName: string;
    userProfession: string;
    profilePictureUrl: string;
    content: string;
    images: string[];
    createdAt: string;
  }) => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 10000);
    try {
      const url = `https://firestore.googleapis.com/v1/projects/chat-portalmedico/databases/(default)/documents/dashboard_avisos/${encodeURIComponent(docId)}`;
      const body = {
        fields: {
          username: { stringValue: data.username },
          userFullName: { stringValue: data.userFullName },
          userProfession: { stringValue: data.userProfession },
          profilePictureUrl: { stringValue: data.profilePictureUrl },
          content: { stringValue: data.content },
          images: {
            arrayValue: {
              values: data.images.map((img) => ({ stringValue: img })),
            },
          },
          createdAt: { stringValue: data.createdAt },
          timestamp: { timestampValue: new Date().toISOString() },
          reactions: { mapValue: { fields: {} } },
          comments: { arrayValue: { values: [] } },
        },
      };
      const resp = await fetch(url, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      if (!resp.ok) {
        const errText = await resp.text().catch(() => '');
        throw new Error(`HTTP ${resp.status}: ${errText.slice(0, 180)}`);
      }
    } finally {
      window.clearTimeout(timer);
    }
  };

  const handlePublishAviso = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!newAvisoText.trim() && newAvisoImages.length === 0) || isPublishingAviso) return;
    setIsPublishingAviso(true);
    setAvisoPublishError(null);
    try {
      const now = new Date();
      const dateStr = now.toLocaleDateString('es-CL', { day: '2-digit', month: '2-digit' });
      const timeStr = now.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' });

      const rawAvatar = profilePictureUrl || loggedInUser.profilePictureUrl || '';
      // Evitar inflar el documento por encima del límite de 1 MB de Firestore con avatares base64 enormes
      const safeAvatar =
        rawAvatar.startsWith('http://') || rawAvatar.startsWith('https://') || rawAvatar.length < 40000
          ? rawAvatar
          : '';

      const basePayload = {
        username: loggedInUser.username || '',
        userFullName: displayName || loggedInUser.fullName || 'Usuario',
        userProfession: loggedInUser.profession || '',
        profilePictureUrl: safeAvatar,
        content: newAvisoText.trim(),
        images: newAvisoImages,
        createdAt: `${dateStr} ${timeStr}`,
      };

      const approxSize = JSON.stringify(basePayload).length;
      if (approxSize > 900000) {
        setAvisoPublishError('Las fotos adjuntas son demasiado pesadas. Intenta subir menos fotos.');
        return;
      }

      const newDocRef = doc(collection(db, 'dashboard_avisos'));
      const sdkWritePromise = setDoc(newDocRef, {
        ...basePayload,
        timestamp: serverTimestamp(),
        reactions: {},
        comments: [],
      });

      const timeoutPromise = new Promise<'TIMEOUT'>((resolve) =>
        window.setTimeout(() => resolve('TIMEOUT'), 6000)
      );

      const raceResult = await Promise.race([
        sdkWritePromise.then(() => 'OK' as const),
        timeoutPromise,
      ]);

      if (raceResult === 'TIMEOUT') {
        // Fallback directo vía HTTPS REST si el canal WebChannel de Firestore se quedó colgado
        await publishAvisoViaRest(newDocRef.id, basePayload);
        setAvisos((prev) => {
          if (prev.some((item) => item.id === newDocRef.id)) return prev;
          return [
            {
              id: newDocRef.id,
              ...basePayload,
              reactions: {},
              comments: [],
            },
            ...prev,
          ];
        });
      }

      setNewAvisoText('');
      setNewAvisoImages([]);
      setIsComposerExpanded(false);
    } catch (err: any) {
      console.error('Error publishing aviso:', err);
      const rawMsg = String(err?.message || '');
      if (rawMsg.includes('429') || rawMsg.includes('RESOURCE_EXHAUSTED') || rawMsg.includes('Quota exceeded')) {
        setAvisoPublishError('Cuota diaria de Firebase agotada (HTTP 429). Se restablece automáticamente a las 05:00 AM o al activar el plan Blaze.');
      } else {
        setAvisoPublishError(
          rawMsg
            ? `No se pudo publicar el aviso (${rawMsg}).`
            : 'No se pudo publicar el aviso. Verifica tu conexión e inténtalo nuevamente.'
        );
      }
    } finally {
      setIsPublishingAviso(false);
    }
  };

  const handleDeleteAviso = async (av: AvisoItem) => {
    const isOwner = av.username ? av.username === loggedInUser.username : av.userFullName === loggedInUser.fullName;
    if (!isOwner) return;
    if (!window.confirm('¿Seguro que desea eliminar este aviso?')) return;
    try {
      await deleteDoc(doc(db, 'dashboard_avisos', av.id));
    } catch (err) {
      console.error('Error deleting aviso:', err);
    }
  };

  const handleToggleReaction = async (av: AvisoItem, emoji: string) => {
    const username = loggedInUser.username;
    const currentReactions: Record<string, string[]> = { ...(av.reactions || {}) };
    const usersForEmoji = Array.isArray(currentReactions[emoji]) ? [...currentReactions[emoji]] : [];
    const idx = usersForEmoji.indexOf(username);
    if (idx >= 0) {
      usersForEmoji.splice(idx, 1);
    } else {
      usersForEmoji.push(username);
    }
    if (usersForEmoji.length === 0) {
      delete currentReactions[emoji];
    } else {
      currentReactions[emoji] = usersForEmoji;
    }
    setOpenReactionPickerId(null);
    try {
      await updateDoc(doc(db, 'dashboard_avisos', av.id), {
        reactions: currentReactions,
      });
    } catch (err) {
      console.error('Error updating reaction:', err);
    }
  };

  const handleCommentInputChange = (avisoId: string, value: string, cursorPos: number | null) => {
    setCommentDrafts((prev) => ({ ...prev, [avisoId]: value }));
    const pos = cursorPos ?? value.length;
    const textBeforeCursor = value.slice(0, pos);
    const match = textBeforeCursor.match(/(?:^|\s)@([^\n@]*)$/);
    if (match) {
      const atOffset = textBeforeCursor.lastIndexOf('@');
      setMentionState({
        avisoId,
        query: match[1] || '',
        startIdx: atOffset,
        endIdx: pos,
        activeIndex: 0,
      });
    } else if (mentionState?.avisoId === avisoId) {
      setMentionState(null);
    }
  };

  const handleSelectMention = (avisoId: string, user: OnlineMember) => {
    if (!mentionState || mentionState.avisoId !== avisoId) return;
    const currentText = commentDrafts[avisoId] || '';
    const before = currentText.slice(0, mentionState.startIdx);
    const after = currentText.slice(mentionState.endIdx);
    const inserted = `@${user.fullName} `;
    const nextText = `${before}${inserted}${after}`;
    const nextCursorPos = before.length + inserted.length;

    setCommentDrafts((prev) => ({ ...prev, [avisoId]: nextText }));
    setMentionState(null);

    requestAnimationFrame(() => {
      const inputEl = commentInputRefs.current[avisoId];
      if (inputEl) {
        inputEl.focus();
        inputEl.setSelectionRange(nextCursorPos, nextCursorPos);
      }
    });
  };

  const handleAddComment = async (av: AvisoItem, e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const text = (commentDrafts[av.id] || '').trim();
    if (!text || submittingCommentId === av.id) return;

    setSubmittingCommentId(av.id);
    setMentionState(null);
    try {
      const now = new Date();
      const dateStr = now.toLocaleDateString('es-CL', { day: '2-digit', month: '2-digit' });
      const timeStr = now.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' });
      const newComment: AvisoComment = {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        username: loggedInUser.username,
        userFullName: displayName,
        profilePictureUrl: profilePictureUrl || loggedInUser.profilePictureUrl || '',
        content: text,
        createdAt: `${dateStr} ${timeStr}`,
      };
      const nextComments = [...(av.comments || []), newComment];
      await updateDoc(doc(db, 'dashboard_avisos', av.id), {
        comments: nextComments,
      });
      setCommentDrafts((prev) => ({ ...prev, [av.id]: '' }));
      setExpandedComments((prev) => ({ ...prev, [av.id]: true }));
    } catch (err) {
      console.error('Error adding comment:', err);
    } finally {
      setSubmittingCommentId(null);
    }
  };

  const handleDeleteComment = async (av: AvisoItem, commentId: string) => {
    const nextComments = (av.comments || []).filter((c) => c.id !== commentId);
    try {
      await updateDoc(doc(db, 'dashboard_avisos', av.id), {
        comments: nextComments,
      });
    } catch (err) {
      console.error('Error deleting comment:', err);
    }
  };

  const handleCommentKeyDown = (av: AvisoItem, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (mentionState && mentionState.avisoId === av.id && filteredMentionUsers.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setMentionState((prev) =>
          prev ? { ...prev, activeIndex: (prev.activeIndex + 1) % filteredMentionUsers.length } : null
        );
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setMentionState((prev) =>
          prev
            ? {
              ...prev,
              activeIndex:
                (prev.activeIndex - 1 + filteredMentionUsers.length) % filteredMentionUsers.length,
            }
            : null
        );
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        const chosen = filteredMentionUsers[mentionState.activeIndex] || filteredMentionUsers[0];
        if (chosen) handleSelectMention(av.id, chosen);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setMentionState(null);
        return;
      }
    }
  };

  // --- Notes / Clinical Tasks (sincronizadas localmente en localStorage + nube en Firebase user_notes) ---
  const [notes, setNotes] = useState<DashboardTask[]>(() => loadLocalNotes(loggedInUser.username));
  const [isAddingNote, setIsAddingNote] = useState(false);
  const [newNoteTitle, setNewNoteTitle] = useState('');
  const [newNoteDesc, setNewNoteDesc] = useState('');
  const [newNotePriority, setNewNotePriority] = useState<'Alta' | 'Media' | 'Baja'>('Media');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editNoteTitle, setEditNoteTitle] = useState('');
  const [editNoteDesc, setEditNoteDesc] = useState('');
  const [editNotePriority, setEditNotePriority] = useState<'Alta' | 'Media' | 'Baja'>('Media');

  useEffect(() => {
    setNotes(loadLocalNotes(loggedInUser.username));
    const unsub = subscribeUserNotesSync(loggedInUser.username, (merged) => {
      setNotes(merged);
    });
    return () => unsub();
  }, [loggedInUser.username]);

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNoteTitle.trim()) return;
    const now = Date.now();
    const todayStr = formatDateDDMMYYYY(new Date(now));
    const item: DashboardTask = {
      id: now.toString(),
      title: newNoteTitle.trim(),
      description: newNoteDesc.trim(),
      priority: newNotePriority,
      tag: 'Hoy',
      completed: false,
      dateLabel: todayStr,
      updatedAt: now,
    };
    setNotes((prev) => {
      const next = [item, ...prev];
      saveNotesEverywhere(loggedInUser.username, next);
      return next;
    });
    setNewNoteTitle('');
    setNewNoteDesc('');
    setIsAddingNote(false);
  };

  const toggleNote = (id: string) => {
    const now = Date.now();
    setNotes((prev) => {
      const next = prev.map((n) => (n.id === id ? { ...n, completed: !n.completed, updatedAt: now } : n));
      saveNotesEverywhere(loggedInUser.username, next);
      return next;
    });
  };

  const deleteNote = (id: string) => {
    if (editingNoteId === id) setEditingNoteId(null);
    setNotes((prev) => {
      const next = prev.filter((n) => n.id !== id);
      saveNotesEverywhere(loggedInUser.username, next, id);
      return next;
    });
  };

  const startEditNote = (note: DashboardTask) => {
    setEditingNoteId(note.id);
    setEditNoteTitle(note.title);
    setEditNoteDesc(note.description || '');
    setEditNotePriority(note.priority);
  };

  const cancelEditNote = () => {
    setEditingNoteId(null);
  };

  const saveEditNote = (e: React.FormEvent, id: string) => {
    e.preventDefault();
    if (!editNoteTitle.trim()) return;
    const now = Date.now();
    setNotes((prev) => {
      const next = prev.map((n) =>
        n.id === id
          ? {
            ...n,
            title: editNoteTitle.trim(),
            description: editNoteDesc.trim(),
            priority: editNotePriority,
            updatedAt: now,
          }
          : n
      );
      saveNotesEverywhere(loggedInUser.username, next);
      return next;
    });
    setEditingNoteId(null);
  };

  const onlineList = useMemo(() => {
    const chatMap = new Map<string, OnlineMember>(allChatUsers.map((u) => [u.id, u]));
    return onlineMembers
      .map((m) => {
        const fallback = chatMap.get(m.id);
        return {
          ...m,
          lastOpenedForm: m.lastOpenedForm || fallback?.lastOpenedForm || '',
          lastOpenedFormView: m.lastOpenedFormView || fallback?.lastOpenedFormView || '',
          sector: m.sector || fallback?.sector || '',
          box: m.box || fallback?.box || '',
        };
      })
      .sort((a, b) => b.lastSeenMs - a.lastSeenMs);
  }, [onlineMembers, allChatUsers]);

  const offlineList = useMemo(() => {
    const onlineIds = new Set(onlineMembers.map((m) => m.id));
    return allChatUsers
      .filter((u) => !onlineIds.has(u.id))
      .sort((a, b) => b.lastSeenMs - a.lastSeenMs);
  }, [onlineMembers, allChatUsers]);

  const { visibleOnline, visibleOffline } = useMemo(() => {
    const ROW_H = 42; // 36px row + 6px gap
    const ONLINE_HEADER_H = 24;
    const OFFLINE_HEADER_H = 42;

    const maxOnlineSlots = Math.max(0, Math.floor((teamListHeight - ONLINE_HEADER_H) / ROW_H));
    const slicedOnline = onlineList.slice(0, maxOnlineSlots);
    const usedByOnline = ONLINE_HEADER_H + (slicedOnline.length > 0 ? slicedOnline.length * ROW_H : 22);
    const remainingForOffline = teamListHeight - usedByOnline - OFFLINE_HEADER_H;
    const maxOfflineSlots = Math.max(0, Math.floor(remainingForOffline / ROW_H));
    const slicedOffline = offlineList.slice(0, maxOfflineSlots);

    return { visibleOnline: slicedOnline, visibleOffline: slicedOffline };
  }, [onlineList, offlineList, teamListHeight]);

  return (
    <div className="w-full h-full flex flex-col gap-4 overflow-visible pr-1 pb-1 font-sans">
      {/* Top Greeting Bar (estilo PayPen #313344, tipografía blanca limpia, sin subtítulo, reloj + médico joven a la derecha) */}
      <div className="relative overflow-visible bg-[#313344] rounded-2xl border border-slate-500/50 shadow-[0_6px_18px_rgba(15,23,42,0.18)] px-4 sm:px-5 py-3 flex items-center justify-between gap-4 shrink-0">
        {/* Left: Bienvenido */}
        <div className="min-w-0">
          <h2 className="text-lg sm:text-xl font-bold text-white truncate leading-tight tracking-tight">
            ¡Bienvenido, {displayName}!
          </h2>
        </div>

        {/* Right: Reloj + Médico joven a la derecha del reloj */}
        <div className="flex items-center gap-4 shrink-0">
          <LiveDashboardClock />
          <div className="relative w-[68px] sm:w-[74px] self-stretch shrink-0 pointer-events-none select-none">
            <img
              src="/young-doctor.png"
              alt="Médico"
              className="absolute -bottom-3 right-0 h-[84px] sm:h-[88px] w-auto max-w-none object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.22)]"
            />
          </div>
        </div>
      </div>

      {/* Main Content Row: Col 1 (Avisos social feed full height ~50%) | Col 2 (Notas 235px + Sudoku 235px = 25%) | Col 3 (Estado del Equipo 482px = 25%) */}
      <div className="flex flex-col lg:flex-row gap-4 items-start w-full">
        {/* Column 1 (Left): Avisos estilo red social ocupando todo el ancho sobrante (~50%) y altura constante (482px) con scroll */}
        <div className="w-full lg:flex-1 min-w-0">
          <div className="bg-white dark:bg-[#1A1B26] rounded-2xl border border-slate-400/90 dark:border-slate-500/80 shadow-[0_6px_18px_rgba(15,23,42,0.13)] dark:shadow-[0_6px_18px_rgba(0,0,0,0.42)] flex flex-col h-[482px] min-h-[482px] max-h-[482px] shrink-0 overflow-hidden">
            {/* Header estilo pestaña limpia */}
            <div className="px-4 border-b border-slate-200/80 dark:border-[#2E303E] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-4">
                <span className="py-2.5 text-xs font-bold text-emerald-600 dark:text-emerald-400 border-b-2 border-emerald-500 -mb-[1px]">
                  Avisos ({avisos.length})
                </span>
              </div>
            </div>

            {/* Bloque estilo Facebook para publicar nuevos avisos (con fotos) */}
            <form
              onSubmit={handlePublishAviso}
              className="px-3.5 py-2.5 bg-slate-50/80 dark:bg-[#1E202E] border-b border-slate-200/90 dark:border-[#2E303E] shrink-0"
            >
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-full overflow-hidden border border-slate-200 dark:border-[#2E303E] bg-[#1e2b58] text-white flex items-center justify-center shrink-0 text-[11px] font-bold mt-0.5">
                  {profilePictureUrl ? (
                    <img src={profilePictureUrl} alt={displayName} className="w-full h-full object-cover" />
                  ) : (
                    (displayName || 'U').substring(0, 2).toUpperCase()
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <textarea
                    value={newAvisoText}
                    onFocus={() => setIsComposerExpanded(true)}
                    onChange={(e) => {
                      setNewAvisoText(e.target.value);
                      if (!isComposerExpanded) setIsComposerExpanded(true);
                    }}
                    onPaste={handleAvisoPaste}
                    rows={isComposerExpanded || newAvisoText.trim() || newAvisoImages.length > 0 ? 2 : 1}
                    placeholder={`¿Qué aviso quieres compartir, ${displayName.split(' ')[0]}?`}
                    className="w-full px-3 py-1.5 text-xs bg-white dark:bg-[#161722] hover:bg-slate-50/70 focus:bg-white dark:focus:bg-[#161722] border border-slate-200/90 dark:border-[#2E303E] focus:border-emerald-500 rounded-2xl outline-none text-slate-800 dark:text-white placeholder:text-slate-400 resize-none transition-all custom-scrollbar leading-snug"
                  />

                  {/* Previsualización de fotos adjuntas */}
                  {newAvisoImages.length > 0 && (
                    <div className="mt-2 flex items-center gap-2 flex-wrap">
                      {newAvisoImages.map((imgSrc, idx) => (
                        <div
                          key={idx}
                          className="relative w-14 h-14 rounded-lg overflow-hidden border border-slate-300 dark:border-[#34374B] bg-slate-100 shrink-0 group/thumb"
                        >
                          <img src={imgSrc} alt={`Foto ${idx + 1}`} className="w-full h-full object-cover" />
                          <button
                            type="button"
                            onClick={() => removeNewAvisoImage(idx)}
                            className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-slate-900/80 hover:bg-rose-600 text-white flex items-center justify-center transition-colors cursor-pointer"
                            title="Quitar foto"
                          >
                            <X className="w-2.5 h-2.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Barra inferior tipo Facebook: Foto + Publicar */}
              <div className="mt-2 pt-2 border-t border-slate-200/70 dark:border-[#2E303E]/80 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <input
                    ref={avisoPhotoInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleAvisoPhotoSelect}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => avisoPhotoInputRef.current?.click()}
                    disabled={newAvisoImages.length >= 4}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-[#2A2D3E] disabled:opacity-40 transition-colors cursor-pointer"
                    title="Agregar foto (máx. 4)"
                  >
                    <ImagePlus className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Foto{newAvisoImages.length > 0 ? ` (${newAvisoImages.length}/4)` : ''}</span>
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={(!newAvisoText.trim() && newAvisoImages.length === 0) || isPublishingAviso}
                  className="inline-flex items-center gap-1 px-3.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-[11px] font-bold transition-colors cursor-pointer shadow-2xs"
                >
                  <Send className="w-3 h-3" />
                  <span>{isPublishingAviso ? 'Publicando...' : 'Publicar'}</span>
                </button>
              </div>
              {avisoPublishError && (
                <p className="mt-1.5 text-[10.5px] font-semibold text-rose-600 dark:text-rose-400">
                  {avisoPublishError}
                </p>
              )}
            </form>

            {/* Feed social ordenado con lo más reciente arriba */}
            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar px-4 py-3 space-y-4">
              {avisos.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center text-slate-400 py-6">
                  <Megaphone className="w-6 h-6 mb-1.5 text-slate-300" />
                  <p className="text-xs font-medium">No hay avisos publicados aún.</p>
                </div>
              ) : (
                avisos.map((av) => {
                  const isOwner = av.username ? av.username === loggedInUser.username : av.userFullName === loggedInUser.fullName;
                  const reactionsObj = av.reactions || {};
                  const activeReactions = Object.entries(reactionsObj).filter(
                    ([, users]) => Array.isArray(users) && users.length > 0
                  );
                  const commentsList = Array.isArray(av.comments) ? av.comments : [];
                  const isCommentsOpen = !!expandedComments[av.id];
                  const isPickerOpen = openReactionPickerId === av.id;
                  const draft = commentDrafts[av.id] || '';
                  const showMentionDropdown =
                    mentionState?.avisoId === av.id && filteredMentionUsers.length > 0;

                  return (
                    <div
                      key={av.id}
                      className="flex items-start gap-3 group pb-3.5 border-b border-slate-100 dark:border-[#2E303E]/70 last:border-b-0 last:pb-0"
                    >
                      <div className="w-8 h-8 rounded-full overflow-hidden border border-slate-200 dark:border-[#2E303E] bg-[#1e2b58] text-white flex items-center justify-center shrink-0 text-[11px] font-bold shadow-2xs">
                        {av.profilePictureUrl ? (
                          <img src={av.profilePictureUrl} alt={av.userFullName} className="w-full h-full object-cover" />
                        ) : (
                          (av.userFullName || 'E').substring(0, 2).toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                            <span className="text-xs font-bold text-slate-900 dark:text-white leading-tight truncate">
                              {av.userFullName}
                            </span>
                            {av.createdAt && (
                              <span className="text-[11px] text-slate-400 leading-tight shrink-0">
                                • {av.createdAt}
                              </span>
                            )}
                            {av.userProfession && (
                              <span className="text-[10.5px] text-slate-400 leading-tight inline-flex items-center gap-1 shrink-0 capitalize">
                                • <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" /> {av.userProfession.replace('_', ' ')}
                              </span>
                            )}
                          </div>
                          {isOwner && (
                            <button
                              type="button"
                              onClick={() => handleDeleteAviso(av)}
                              className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-rose-500 transition-all cursor-pointer shrink-0"
                              title="Eliminar aviso"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        {av.content && (
                          <p className="text-xs text-slate-700 dark:text-slate-200 mt-0.5 leading-snug break-words whitespace-pre-line">
                            {renderTextWithMentions(av.content, knownUserNames)}
                          </p>
                        )}

                        {av.images && av.images.length > 0 && (
                          <div
                            className={`mt-2 grid gap-1.5 ${
                              av.images.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
                            }`}
                          >
                            {av.images.map((imgSrc, imgIdx) => (
                              <button
                                key={imgIdx}
                                type="button"
                                onClick={() => setLightboxImageUrl(imgSrc)}
                                className="block w-full overflow-hidden rounded-xl border border-slate-200/90 dark:border-[#2E303E] bg-slate-100 dark:bg-[#161722] cursor-zoom-in group/img"
                              >
                                <img
                                  src={imgSrc}
                                  alt={`Imagen adjunta ${imgIdx + 1}`}
                                  className={`w-full object-cover transition-transform duration-200 group-hover/img:scale-[1.02] ${
                                    av.images!.length === 1 ? 'max-h-52' : 'h-32'
                                  }`}
                                />
                              </button>
                            ))}
                          </div>
                        )}

                        {/* Barra de reacciones y comentarios */}
                        <div className="mt-2 flex items-center flex-wrap gap-1.5 relative">
                          {activeReactions.map(([emoji, users]) => {
                            const reactedByMe = users.includes(loggedInUser.username);
                            const tooltipNames = users
                              .map((u) => usernameToNameMap.get(u) || u)
                              .join(', ');
                            return (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => handleToggleReaction(av, emoji)}
                                title={tooltipNames}
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${reactedByMe
                                  ? 'bg-emerald-50 dark:bg-emerald-900/35 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-slate-50 dark:bg-[#232536] border-slate-200 dark:border-[#2E303E] text-slate-600 dark:text-slate-300 hover:bg-slate-100'
                                  }`}
                              >
                                <span className="leading-none">{emoji}</span>
                                <span className="tabular-nums leading-none">{users.length}</span>
                              </button>
                            );
                          })}

                          {/* Botón selector de reacción */}
                          <div className="relative">
                            <button
                              type="button"
                              onClick={() =>
                                setOpenReactionPickerId((prev) => (prev === av.id ? null : av.id))
                              }
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#252736] transition-colors cursor-pointer"
                              title="Reaccionar"
                            >
                              <SmilePlus className="w-3.5 h-3.5" />
                            </button>
                            {isPickerOpen && (
                              <div className="absolute left-0 bottom-full mb-1 z-30 flex items-center gap-0.5 px-1.5 py-1 rounded-full bg-white dark:bg-[#232536] border border-slate-200 dark:border-[#34374B] shadow-lg">
                                {REACTION_EMOJIS.map((emoji) => {
                                  const reacted =
                                    Array.isArray(reactionsObj[emoji]) &&
                                    reactionsObj[emoji].includes(loggedInUser.username);
                                  return (
                                    <button
                                      key={emoji}
                                      type="button"
                                      onClick={() => handleToggleReaction(av, emoji)}
                                      className={`w-6 h-6 flex items-center justify-center rounded-full text-sm transition-transform hover:scale-125 cursor-pointer ${reacted ? 'bg-emerald-100 dark:bg-emerald-900/50' : 'hover:bg-slate-100 dark:hover:bg-[#2E303E]'
                                        }`}
                                      title={`Reaccionar con ${emoji}`}
                                    >
                                      {emoji}
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>

                          {/* Botón comentarios */}
                          <button
                            type="button"
                            onClick={() => {
                              const nextOpen = !isCommentsOpen;
                              setExpandedComments((prev) => ({ ...prev, [av.id]: nextOpen }));
                              if (nextOpen) {
                                requestAnimationFrame(() => {
                                  commentInputRefs.current[av.id]?.focus();
                                });
                              }
                            }}
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${isCommentsOpen || commentsList.length > 0
                              ? 'text-sky-600 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-900/25'
                              : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-[#252736]'
                              }`}
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>
                              {commentsList.length > 0
                                ? `${commentsList.length} ${commentsList.length === 1 ? 'comentario' : 'comentarios'}`
                                : 'Comentar'}
                            </span>
                          </button>
                        </div>

                        {/* Hilo de comentarios + input con @menciones */}
                        {isCommentsOpen && (
                          <div className="mt-2.5 pl-2.5 border-l-2 border-slate-200 dark:border-[#2E303E] space-y-2">
                            {commentsList.length > 0 && (
                              <div className="space-y-2">
                                {commentsList.map((cm) => {
                                  const canDeleteComment = cm.username === loggedInUser.username;
                                  return (
                                    <div key={cm.id} className="flex items-start gap-2 group/cm">
                                      <div className="w-6 h-6 rounded-full overflow-hidden border border-slate-200 dark:border-[#2E303E] bg-slate-200 dark:bg-[#232536] text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0 text-[9.5px] font-bold">
                                        {cm.profilePictureUrl ? (
                                          <img
                                            src={cm.profilePictureUrl}
                                            alt={cm.userFullName}
                                            className="w-full h-full object-cover"
                                          />
                                        ) : (
                                          (cm.userFullName || 'U').substring(0, 2).toUpperCase()
                                        )}
                                      </div>
                                      <div className="min-w-0 flex-1 bg-slate-50 dark:bg-[#202231] rounded-xl px-2.5 py-1.5 border border-slate-200/70 dark:border-[#2E303E]">
                                        <div className="flex items-center justify-between gap-1.5">
                                          <div className="flex items-center gap-1.5 min-w-0">
                                            <span className="text-[11px] font-bold text-slate-800 dark:text-white truncate">
                                              {cm.userFullName}
                                            </span>
                                            <span className="text-[10px] text-slate-400 shrink-0">
                                              • {cm.createdAt}
                                            </span>
                                          </div>
                                          {canDeleteComment && (
                                            <button
                                              type="button"
                                              onClick={() => handleDeleteComment(av, cm.id)}
                                              className="opacity-0 group-hover/cm:opacity-100 p-0.5 text-slate-400 hover:text-rose-500 transition-all cursor-pointer shrink-0"
                                              title="Eliminar comentario"
                                            >
                                              <Trash2 className="w-3 h-3" />
                                            </button>
                                          )}
                                        </div>
                                        <p className="text-[11.5px] text-slate-700 dark:text-slate-200 mt-0.5 leading-snug break-words whitespace-pre-line">
                                          {renderTextWithMentions(cm.content, knownUserNames)}
                                        </p>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}

                            {/* Caja de nuevo comentario con soporte @ */}
                            <form
                              onSubmit={(e) => handleAddComment(av, e)}
                              className="relative flex items-center gap-1.5"
                            >
                              {showMentionDropdown && (
                                <div className="absolute left-0 right-8 bottom-full mb-1 z-40 bg-white dark:bg-[#232536] border border-slate-200 dark:border-[#34374B] rounded-xl shadow-lg overflow-hidden max-h-44 overflow-y-auto custom-scrollbar">
                                  {filteredMentionUsers.map((u, uIdx) => (
                                    <button
                                      key={u.id}
                                      type="button"
                                      onMouseDown={(e) => {
                                        e.preventDefault();
                                        handleSelectMention(av.id, u);
                                      }}
                                      className={`w-full px-2.5 py-1.5 flex items-center gap-2 text-left text-xs transition-colors cursor-pointer ${uIdx === mentionState.activeIndex
                                        ? 'bg-sky-50 dark:bg-sky-900/40 text-sky-700 dark:text-sky-300'
                                        : 'hover:bg-slate-50 dark:hover:bg-[#2B2D40] text-slate-700 dark:text-slate-200'
                                        }`}
                                    >
                                      <div className="w-5 h-5 rounded-full overflow-hidden border border-slate-200 dark:border-[#34374B] bg-slate-100 shrink-0 flex items-center justify-center text-[9px] font-bold">
                                        {u.profilePictureUrl ? (
                                          <img
                                            src={u.profilePictureUrl}
                                            alt={u.fullName}
                                            className="w-full h-full object-cover"
                                          />
                                        ) : (
                                          (u.fullName || 'U').substring(0, 2).toUpperCase()
                                        )}
                                      </div>
                                      <span className="font-semibold truncate">{u.fullName}</span>
                                      {u.profession && (
                                        <span className="text-[10px] text-slate-400 truncate capitalize ml-auto">
                                          {u.profession.replace('_', ' ')}
                                        </span>
                                      )}
                                    </button>
                                  ))}
                                </div>
                              )}
                              <input
                                ref={(el) => {
                                  commentInputRefs.current[av.id] = el;
                                }}
                                type="text"
                                value={draft}
                                onChange={(e) =>
                                  handleCommentInputChange(av.id, e.target.value, e.target.selectionStart)
                                }
                                onKeyDown={(e) => handleCommentKeyDown(av, e)}
                                onBlur={() => {
                                  setTimeout(() => {
                                    setMentionState((prev) => (prev?.avisoId === av.id ? null : prev));
                                  }, 120);
                                }}
                                placeholder="Escribe un comentario... usa @ para etiquetar"
                                className="flex-1 min-w-0 px-2.5 py-1.5 text-[11.5px] bg-slate-50 dark:bg-[#1E1F2A] border border-slate-200 dark:border-[#2E303E] rounded-xl outline-none focus:border-sky-500 text-slate-800 dark:text-white"
                              />
                              <button
                                type="submit"
                                disabled={!draft.trim() || submittingCommentId === av.id}
                                className="p-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-40 text-white transition-colors cursor-pointer shrink-0"
                                title="Enviar comentario"
                              >
                                <Send className="w-3.5 h-3.5" />
                              </button>
                            </form>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Column 2 (Center): Sudoku arriba (235px) + Notas debajo (235px, ancho completo sin bordes laterales) */}
        <div className="w-full lg:w-[25%] shrink-0 flex flex-col gap-3 min-w-0">
          {/* Top Half: Sudoku (235px) */}
          <div className="w-full h-[235px]">
            <AutomaticTranscriber loggedInUser={loggedInUser} splitCards={true} />
          </div>

          {/* Bottom Half: Notas (235px, notas a ancho completo de su bloque) */}
          <div className="bg-white dark:bg-[#1A1B26] rounded-2xl border border-slate-400/90 dark:border-slate-500/80 shadow-[0_6px_18px_rgba(15,23,42,0.13)] dark:shadow-[0_6px_18px_rgba(0,0,0,0.42)] flex flex-col h-[235px] min-h-[235px] max-h-[235px] overflow-hidden min-w-0">
            <div className="px-3.5 py-2.5 border-b border-slate-100 dark:border-[#2E303E] flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2 text-slate-800 dark:text-white font-bold text-sm">
                <StickyNote className="w-4 h-4 text-sky-600" />
                <span>Notas</span>
              </div>
              <button
                type="button"
                onClick={() => setIsAddingNote((prev) => !prev)}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-[#1E1F2A] hover:bg-slate-100 border border-slate-200 dark:border-[#2E303E] rounded-lg transition-colors cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Nueva Nota</span>
              </button>
            </div>

            {isAddingNote && (
              <form onSubmit={handleAddNote} className="mx-2.5 my-2 p-2 rounded-xl bg-slate-50 dark:bg-[#1E1F2A] border border-slate-200 dark:border-[#2E303E] space-y-1.5 shrink-0">
                <input
                  type="text"
                  value={newNoteTitle}
                  onChange={(e) => setNewNoteTitle(e.target.value)}
                  placeholder="Título de la nota..."
                  className="w-full px-2.5 py-1 text-xs font-semibold bg-white dark:bg-[#16161E] border border-slate-200 dark:border-[#2E303E] rounded-lg outline-none focus:border-sky-500 text-slate-800 dark:text-white"
                  autoFocus
                />
                <textarea
                  value={newNoteDesc}
                  onChange={(e) => setNewNoteDesc(e.target.value)}
                  placeholder="Contenido de la nota..."
                  rows={2}
                  className="w-full px-2.5 py-1 text-xs bg-white dark:bg-[#16161E] border border-slate-200 dark:border-[#2E303E] rounded-lg outline-none focus:border-sky-500 text-slate-700 dark:text-slate-200 resize-none custom-scrollbar"
                />
                <div className="flex items-center justify-between gap-2">
                  <select
                    value={newNotePriority}
                    onChange={(e) => setNewNotePriority(e.target.value as any)}
                    className="text-[11px] px-2 py-1 rounded-lg border border-slate-200 dark:border-[#2E303E] bg-white dark:bg-[#16161E] text-slate-700 dark:text-slate-200 outline-none"
                  >
                    <option value="Alta">Prioridad Alta</option>
                    <option value="Media">Prioridad Media</option>
                    <option value="Baja">Prioridad Baja</option>
                  </select>
                  <button
                    type="submit"
                    className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold cursor-pointer"
                  >
                    Guardar
                  </button>
                </div>
              </form>
            )}

            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar divide-y-2 divide-slate-200 dark:divide-slate-700 overflow-x-hidden">
              {notes.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-8 px-3">
                  No tienes notas ni pendientes. Haz clic en "+ Nueva Nota".
                </p>
              ) : (
                notes.map((note, idx) => {
                  const noteDateStr = getNoteDateDDMMYYYY(note);
                  const isEditing = editingNoteId === note.id;
                  return (
                    <div
                      key={note.id}
                      className={`relative w-full px-3 py-2 flex items-start gap-2 group transition-colors ${idx % 2 === 0
                        ? 'bg-slate-200/75 dark:bg-[#26293C]'
                        : 'bg-slate-50/70 dark:bg-[#1E1F2E]'
                        }`}
                    >
                      {isEditing ? (
                        <form
                          onSubmit={(e) => saveEditNote(e, note.id)}
                          className="w-full space-y-1.5"
                        >
                          <input
                            type="text"
                            value={editNoteTitle}
                            onChange={(e) => setEditNoteTitle(e.target.value)}
                            placeholder="Título de la nota..."
                            className="w-full px-2 py-1 text-xs font-semibold bg-white dark:bg-[#16161E] border border-slate-300 dark:border-[#34374B] rounded-lg outline-none focus:border-sky-500 text-slate-800 dark:text-white"
                            autoFocus
                          />
                          <textarea
                            value={editNoteDesc}
                            onChange={(e) => setEditNoteDesc(e.target.value)}
                            placeholder="Contenido de la nota..."
                            rows={2}
                            className="w-full px-2 py-1 text-xs bg-white dark:bg-[#16161E] border border-slate-300 dark:border-[#34374B] rounded-lg outline-none focus:border-sky-500 text-slate-700 dark:text-slate-200 resize-none custom-scrollbar"
                          />
                          <div className="flex items-center justify-between gap-1.5">
                            <select
                              value={editNotePriority}
                              onChange={(e) => setEditNotePriority(e.target.value as 'Alta' | 'Media' | 'Baja')}
                              className="text-[11px] px-1.5 py-0.5 rounded-lg border border-slate-300 dark:border-[#34374B] bg-white dark:bg-[#16161E] text-slate-700 dark:text-slate-200 outline-none"
                            >
                              <option value="Alta">Alta</option>
                              <option value="Media">Media</option>
                              <option value="Baja">Baja</option>
                            </select>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={cancelEditNote}
                                className="px-2 py-0.5 rounded-lg text-[11px] font-semibold text-slate-600 dark:text-slate-300 bg-white dark:bg-[#16161E] border border-slate-300 dark:border-[#34374B] hover:bg-slate-100 cursor-pointer"
                              >
                                Cancelar
                              </button>
                              <button
                                type="submit"
                                className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-lg text-[11px] font-bold bg-sky-600 hover:bg-sky-700 text-white cursor-pointer"
                              >
                                <Check className="w-3 h-3" />
                                <span>Guardar</span>
                              </button>
                            </div>
                          </div>
                        </form>
                      ) : (
                        <>
                          {/* Fecha + Prioridad fijas en la esquina superior derecha de cada nota */}
                          <div className="absolute top-1.5 right-2.5 flex items-center gap-1.5 pointer-events-none">
                            {noteDateStr && (
                              <span className="text-[9.5px] font-medium text-slate-400 tabular-nums leading-none">
                                {noteDateStr}
                              </span>
                            )}
                            <span className={`px-1.5 py-0.5 rounded-md text-[9.5px] font-bold leading-none ${note.priority === 'Alta'
                              ? 'bg-rose-50 text-rose-600 border border-rose-200/80'
                              : note.priority === 'Media'
                                ? 'bg-amber-50 text-amber-700 border border-amber-200/80'
                                : 'bg-sky-50 text-sky-700 border border-sky-200/80'
                              }`}>
                              {note.priority}
                            </span>
                          </div>

                          {/* Acciones de editar / eliminar al pasar el cursor (esquina inferior derecha) */}
                          <div className="absolute bottom-1.5 right-2 opacity-0 group-hover:opacity-100 flex items-center gap-0.5 bg-white/90 dark:bg-[#1A1B26]/90 border border-slate-200/80 dark:border-[#34374B] rounded-md px-1 py-0.5 shadow-2xs transition-opacity z-10">
                            <button
                              type="button"
                              onClick={() => startEditNote(note)}
                              className="p-0.5 text-slate-400 hover:text-sky-600 transition-colors cursor-pointer"
                              title="Editar nota"
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteNote(note.id)}
                              className="p-0.5 text-slate-400 hover:text-rose-500 transition-colors cursor-pointer"
                              title="Eliminar nota"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => toggleNote(note.id)}
                            className="mt-0.5 text-slate-400 hover:text-emerald-600 transition-colors cursor-pointer shrink-0"
                          >
                            {note.completed ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 fill-emerald-50" />
                            ) : (
                              <Circle className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <div className="min-w-0 flex-1">
                            <p className={`text-xs font-bold leading-snug break-words pr-28 ${note.completed ? 'line-through text-slate-400' : 'text-slate-800 dark:text-white'}`}>
                              {note.title}
                            </p>
                            {note.description && (
                              <p className={`text-[11px] leading-snug whitespace-pre-line break-words mt-0.5 ${note.completed ? 'line-through text-slate-400' : 'text-slate-600 dark:text-slate-300'}`}>
                                {note.description}
                              </p>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Column 3 (Right): Estado del Equipo (1/4 menos de ancho -> 25%, misma altura 482px, sin scroll) */}
        <div className="w-full lg:w-[25%] shrink-0 bg-white dark:bg-[#1A1B26] rounded-2xl border border-slate-400/90 dark:border-slate-500/80 shadow-[0_6px_18px_rgba(15,23,42,0.13)] dark:shadow-[0_6px_18px_rgba(0,0,0,0.42)] p-4 flex flex-col h-[482px] min-h-[482px] max-h-[482px] overflow-hidden min-w-0">
          <div className="flex items-center justify-between mb-2.5 shrink-0">
            <div className="flex items-center gap-2 text-slate-800 dark:text-white font-bold text-sm">
              <Monitor className="w-4 h-4 text-sky-600" />
              <span>Estado del Equipo</span>
            </div>
            <button
              type="button"
              onClick={() => onSelectView('chat')}
              className="px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-[#1E1F2A] hover:bg-slate-100 border border-slate-200 dark:border-[#2E303E] rounded-lg transition-colors cursor-pointer"
            >
              Ver Todo
            </button>
          </div>

          <div ref={teamListRef} className="flex-1 min-h-0 overflow-hidden flex flex-col gap-2">
            {/* Sección: En línea */}
            <div className="shrink-0">
              <p className="text-[10.5px] font-semibold text-slate-400 mb-1.5">En línea ({onlineList.length})</p>
              {visibleOnline.length === 0 ? (
                <p className="text-xs text-slate-400 italic">No hay usuarios en línea.</p>
              ) : (
                <div className="space-y-1.5">
                  {visibleOnline.map((member) => (
                    <div key={member.id} className="h-[36px] flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="relative w-7 h-7 shrink-0">
                          <div className="w-full h-full rounded-full overflow-hidden border border-slate-200 dark:border-[#2E303E] bg-slate-100">
                            {member.profilePictureUrl ? (
                              <img src={member.profilePictureUrl} alt={member.fullName} className="w-full h-full object-cover" />
                            ) : (
                              <LinkedInDefaultAvatar />
                            )}
                          </div>
                          <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-white dark:border-[#1A1B26]" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-800 dark:text-white truncate leading-tight">{member.fullName}</p>
                          <p className={`text-[10px] truncate leading-tight ${getFormColorClass(member.lastOpenedForm, member.lastOpenedFormView)}`}>
                            {formatShortFormName(member.lastOpenedForm)}
                          </p>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0 max-w-[125px] truncate">
                        {formatSectorBox(member.sector, member.box, true)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Sección: Desconectado (ordenados del más reciente al más antiguo, solo los que quepan sin scroll) */}
            {visibleOffline.length > 0 && (
              <div className="pt-2 border-t border-slate-100 dark:border-[#2E303E] shrink-0">
                <p className="text-[10.5px] font-semibold text-slate-400 mb-1.5">Desconectado</p>
                <div className="space-y-1.5">
                  {visibleOffline.map((member) => (
                    <div key={member.id} className="h-[36px] flex items-center justify-between gap-2 opacity-85">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="relative w-7 h-7 shrink-0">
                          <div className="w-full h-full rounded-full overflow-hidden border border-slate-200 dark:border-[#2E303E] bg-slate-100 grayscale-[35%]">
                            {member.profilePictureUrl ? (
                              <img src={member.profilePictureUrl} alt={member.fullName} className="w-full h-full object-cover" />
                            ) : (
                              <LinkedInDefaultAvatar />
                            )}
                          </div>
                          <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-slate-300 border-2 border-white dark:border-[#1A1B26]" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-700 dark:text-slate-200 truncate leading-tight">{member.fullName}</p>
                          <p className={`text-[10px] truncate leading-tight ${getFormColorClass(member.lastOpenedForm, member.lastOpenedFormView)}`}>
                            {formatShortFormName(member.lastOpenedForm)}
                          </p>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-500 border border-slate-200 dark:bg-[#1E1F2A] dark:text-slate-400 dark:border-[#2E303E] shrink-0 max-w-[125px] truncate">
                        {formatSectorBox(member.sector, member.box, false)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Modal: Calendario Completo */}
      {isCalendarModalOpen && (
        <div
          className="fixed inset-0 bg-black/55 flex items-center justify-center p-3 sm:p-6 z-[9999] animate-fadeIn"
          onClick={() => setIsCalendarModalOpen(false)}
        >
          <div
            className="bg-white dark:bg-[#1A1B26] rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200 dark:border-[#2E303E] p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-200 dark:border-[#2E303E]">
              <div className="flex items-center gap-2 text-slate-800 dark:text-white font-bold text-sm">
                <Calendar className="w-4 h-4 text-sky-600" />
                <span>Calendario Completo de Urgencia No Programada</span>
              </div>
              <button
                type="button"
                onClick={() => setIsCalendarModalOpen(false)}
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

      {/* Modal: Ver todos / Publicar Avisos */}
      {isAvisoModalOpen && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-[9999] animate-fadeIn"
          onClick={() => setIsAvisoModalOpen(false)}
        >
          <div
            className="bg-white dark:bg-[#1A1B26] text-slate-800 dark:text-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 dark:border-[#2E303E] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-slate-50 dark:bg-[#16161E] border-b border-slate-200 dark:border-[#2E303E] flex justify-between items-center">
              <div className="flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-sky-600" />
                <h3 className="font-bold text-sm">Avisos del Equipo ({avisos.length})</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAvisoModalOpen(false)}
                className="p-1 hover:bg-slate-200 dark:hover:bg-[#252736] rounded-full text-slate-500 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-2.5 max-h-[55vh] overflow-y-auto custom-scrollbar">
              {avisos.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-4">No hay avisos publicados.</p>
              ) : (
                avisos.map((av) => {
                  const isOwner = av.username ? av.username === loggedInUser.username : av.userFullName === loggedInUser.fullName;
                  return (
                    <div key={av.id} className="p-3 rounded-xl bg-amber-50/90 dark:bg-[#1E1F2A] border border-amber-200/80 dark:border-[#2E303E] flex items-start gap-2.5">
                      <div className="w-7 h-7 rounded-full overflow-hidden border border-slate-200 bg-sky-100 text-sky-700 flex items-center justify-center shrink-0 text-xs font-bold">
                        {av.profilePictureUrl ? (
                          <img src={av.profilePictureUrl} alt={av.userFullName} className="w-full h-full object-cover" />
                        ) : (
                          (av.userFullName || 'A').charAt(0).toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-800 dark:text-white truncate">{av.userFullName}</span>
                          {av.createdAt && <span className="text-[10px] text-slate-400 shrink-0">{av.createdAt}</span>}
                        </div>
                        <p
                          className="text-xs text-amber-950 dark:text-amber-100 mt-0.5 leading-snug break-words"
                          dangerouslySetInnerHTML={{
                            __html: av.content.replace(/\*\*(.*?)\*\*/g, '<b>$1</b>').replace(/\*(.*?)\*/g, '<i>$1</i>')
                          }}
                        />
                      </div>
                      {isOwner && (
                        <button
                          type="button"
                          onClick={() => handleDeleteAviso(av)}
                          className="p-1 text-slate-400 hover:text-rose-600 transition-colors cursor-pointer shrink-0"
                          title="Eliminar aviso"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <form onSubmit={handlePublishAviso} className="p-3.5 bg-slate-50 dark:bg-[#16161E] border-t border-slate-200 dark:border-[#2E303E] flex gap-2">
              <input
                type="text"
                value={newAvisoText}
                onChange={(e) => setNewAvisoText(e.target.value)}
                placeholder="Escribir nuevo aviso para el equipo..."
                className="flex-1 px-3 py-2 text-xs bg-white dark:bg-[#1E1F2A] border border-slate-300 dark:border-[#2E303E] rounded-xl outline-none focus:border-sky-500 text-slate-800 dark:text-white"
              />
              <button
                type="submit"
                disabled={!newAvisoText.trim()}
                className="px-3.5 py-2 bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white font-bold rounded-xl text-xs transition-colors flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Publicar</span>
              </button>
            </form>
          </div>
        </div>
      )}
      {/* Modal: Lightbox de foto en Avisos */}
      {lightboxImageUrl && (
        <div
          className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-[9999] animate-fadeIn cursor-zoom-out"
          onClick={() => setLightboxImageUrl(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxImageUrl(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/15 hover:bg-white/25 text-white transition-colors cursor-pointer"
            title="Cerrar"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxImageUrl}
            alt="Vista ampliada"
            className="max-w-[92vw] max-h-[88vh] object-contain rounded-xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
};

export default DashboardView;
