import React, { useState, useEffect, useMemo, useRef } from 'react';
import { User, View, OnCallSchedule, SpecialEventData, SpecialEvent } from '../types';
import { db } from '../services/firebase';
import { collection, query, orderBy, onSnapshot, addDoc, deleteDoc, doc, serverTimestamp } from 'firebase/firestore';
import { LinkedInDefaultAvatar } from './ChatLocal';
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
  Search,
  Bell,
  Megaphone,
  ChevronRight,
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

interface AvisoItem {
  id: string;
  username?: string;
  userFullName: string;
  userProfession?: string;
  profilePictureUrl?: string;
  content: string;
  createdAt?: string;
}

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
    <div className="flex flex-row items-center justify-center text-center gap-3 w-full select-none overflow-hidden">
      <Clock className="w-8 h-8 sm:w-9 sm:h-9 text-[#38bdf8] shrink-0 stroke-[2.2]" />
      <div className="flex flex-col min-w-0 items-center justify-center text-center overflow-hidden">
        <span className="text-[11px] sm:text-xs font-extrabold text-[#38bdf8]/90 tracking-wider uppercase truncate w-full block text-center mb-0.5">
          {dayOfWeek} {dateStr}
        </span>
        <span className="text-2xl sm:text-3xl font-black text-[#38bdf8] font-mono tracking-wider tabular-nums leading-none whitespace-nowrap block text-center">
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
            fullName: data.fullName || d.id,
            profession: data.profession || '',
            box: data.box || '',
            sector: data.sector || '',
            presenceStatus: data.presenceStatus || 'online',
            profilePictureUrl: data.profilePictureUrl || '',
            lastSeenMs,
            lastOpenedForm: data.lastOpenedForm || '',
            lastOpenedFormView: data.lastOpenedFormView || '',
          });
        }
      });
      setOnlineMembers(list);
    }, () => {});
    return () => unsub();
  }, []);

  useEffect(() => {
    const q = query(collection(db, 'chat_users'));
    const unsub = onSnapshot(q, (snap) => {
      const list: OnlineMember[] = [];
      snap.forEach((d) => {
        const data = d.data() as any;
        let lastSeenMs = 0;
        if (typeof data.lastSeenMs === 'number') lastSeenMs = data.lastSeenMs;
        else if (data.lastSeen?.toMillis) lastSeenMs = data.lastSeen.toMillis();
        else if (data.lastSeen?.seconds) lastSeenMs = data.lastSeen.seconds * 1000;

        list.push({
          id: d.id,
          fullName: data.fullName || d.id,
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
    }, () => {});
    return () => unsub();
  }, []);

  // --- Avisos from Firestore (dashboard_avisos) ---
  const [avisos, setAvisos] = useState<AvisoItem[]>([]);
  const [activeAvisoIdx, setActiveAvisoIdx] = useState(0);
  const [isAvisoModalOpen, setIsAvisoModalOpen] = useState(false);
  const [newAvisoText, setNewAvisoText] = useState('');

  useEffect(() => {
    const q = query(collection(db, 'dashboard_avisos'), orderBy('timestamp', 'desc'));
    const unsub = onSnapshot(q, (snap) => {
      const items: AvisoItem[] = [];
      snap.forEach((d) => {
        const data = d.data() as any;
        items.push({
          id: d.id,
          username: data.username,
          userFullName: data.userFullName || data.authorName || 'Equipo CESFAM',
          userProfession: data.userProfession || '',
          profilePictureUrl: data.profilePictureUrl || data.authorAvatar || '',
          content: data.content || data.text || '',
          createdAt: data.createdAt || '',
        });
      });
      setAvisos(items);
    }, () => {});
    return () => unsub();
  }, []);

  useEffect(() => {
    if (avisos.length <= 1) return;
    const timer = setInterval(() => {
      setActiveAvisoIdx((prev) => (prev + 1) % avisos.length);
    }, 6000);
    return () => clearInterval(timer);
  }, [avisos.length]);

  const currentAviso = avisos.length > 0 ? avisos[activeAvisoIdx % avisos.length] : null;

  const handlePublishAviso = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAvisoText.trim()) return;
    try {
      const now = new Date();
      const dateStr = now.toLocaleDateString('es-CL', { day: '2-digit', month: '2-digit' });
      const timeStr = now.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' });
      await addDoc(collection(db, 'dashboard_avisos'), {
        username: loggedInUser.username,
        userFullName: displayName,
        userProfession: loggedInUser.profession,
        profilePictureUrl: profilePictureUrl || loggedInUser.profilePictureUrl || '',
        content: newAvisoText.trim(),
        createdAt: `${dateStr} ${timeStr}`,
        timestamp: serverTimestamp(),
      });
      setNewAvisoText('');
      setActiveAvisoIdx(0);
    } catch (err) {
      console.error('Error publishing aviso:', err);
    }
  };

  const handleDeleteAviso = async (av: AvisoItem) => {
    const isOwner = av.username ? av.username === loggedInUser.username : av.userFullName === loggedInUser.fullName;
    if (!isOwner) return;
    if (!window.confirm('¿Seguro que desea eliminar este aviso?')) return;
    try {
      await deleteDoc(doc(db, 'dashboard_avisos', av.id));
      setActiveAvisoIdx(0);
    } catch (err) {
      console.error('Error deleting aviso:', err);
    }
  };

  // --- Notes / Clinical Tasks (synced with portal_tasks_<user>) ---
  const [notes, setNotes] = useState<DashboardTask[]>(() => {
    try {
      const saved = localStorage.getItem(`portal_tasks_${loggedInUser.username}`);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [isAddingNote, setIsAddingNote] = useState(false);
  const [newNoteTitle, setNewNoteTitle] = useState('');
  const [newNoteDesc, setNewNoteDesc] = useState('');
  const [newNotePriority, setNewNotePriority] = useState<'Alta' | 'Media' | 'Baja'>('Media');

  useEffect(() => {
    try {
      localStorage.setItem(`portal_tasks_${loggedInUser.username}`, JSON.stringify(notes));
    } catch {}
  }, [notes, loggedInUser.username]);

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNoteTitle.trim()) return;
    const todayStr = new Date().toLocaleDateString('es-CL', { day: '2-digit', month: 'short' });
    const item: DashboardTask = {
      id: Date.now().toString(),
      title: newNoteTitle.trim(),
      description: newNoteDesc.trim(),
      priority: newNotePriority,
      tag: 'Hoy',
      completed: false,
      dateLabel: todayStr,
    };
    setNotes((prev) => [item, ...prev]);
    setNewNoteTitle('');
    setNewNoteDesc('');
    setIsAddingNote(false);
  };

  const toggleNote = (id: string) => {
    setNotes((prev) => prev.map((n) => (n.id === id ? { ...n, completed: !n.completed } : n)));
  };

  const deleteNote = (id: string) => {
    setNotes((prev) => prev.filter((n) => n.id !== id));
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
    <div className="w-full h-full flex flex-col gap-4 overflow-y-auto pr-1 pb-6 custom-scrollbar font-sans">
      {/* Top Greeting Bar */}
      <div className="bg-white dark:bg-[#1A1B26] rounded-2xl border border-slate-200/90 dark:border-[#2E303E] px-4 sm:px-5 py-3 shadow-xs flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-full overflow-hidden border-2 border-sky-200 dark:border-sky-800 shrink-0 shadow-xs bg-slate-100">
            {profilePictureUrl ? (
              <img src={profilePictureUrl} alt={displayName} className="w-full h-full object-cover" />
            ) : (
              <LinkedInDefaultAvatar />
            )}
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-800 dark:text-white truncate leading-tight">
              {displayName}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
              Bienvenido/a de vuelta a Portal Médico • {loggedInUser.cesfam} {computerBox ? `• Box ${computerBox}` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={() => onSelectView('misPacientes')}
            className="p-2 rounded-xl text-slate-500 hover:text-sky-600 hover:bg-slate-100 dark:hover:bg-[#1E1F2A] transition-colors cursor-pointer"
            title="Buscar en Mis Pacientes"
          >
            <Search className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setIsAvisoModalOpen(true)}
            className="p-2 rounded-xl text-slate-500 hover:text-sky-600 hover:bg-slate-100 dark:hover:bg-[#1E1F2A] transition-colors cursor-pointer relative"
            title="Avisos del Equipo"
          >
            <Bell className="w-4 h-4" />
            {avisos.length > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-sky-500" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setIsCalendarModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-[#1E1F2A] border border-slate-200 dark:border-[#2E303E] hover:bg-slate-50 dark:hover:bg-[#252736] transition-colors shadow-2xs cursor-pointer"
          >
            <Calendar className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
            <span>Calendario</span>
          </button>
        </div>
      </div>

      {/* Main 3-Column Grid: Col 1 (Avisos + Reloj + Sudoku) | Col 2 (Notas full height) | Col 3 (Estado del Equipo full height) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch w-full">
        {/* Column 1 (Left): Reloj + Avisos + Sudoku */}
        <div className="flex flex-col gap-3 min-w-0 lg:h-[482px]">
          {/* Block 1: Reloj Digital (paleta oscura cyan igual a Inicio, misma altura compacta) */}
          <div className="bg-[#182030] rounded-2xl border border-slate-700/60 px-4 py-3 shadow-sm flex items-center justify-center h-[92px] shrink-0 overflow-hidden">
            <LiveDashboardClock />
          </div>

          {/* Block 2: Avisos (compact) */}
          <div className="bg-white dark:bg-[#1A1B26] rounded-2xl border border-slate-200/90 dark:border-[#2E303E] px-3.5 py-2.5 shadow-xs flex flex-col justify-between h-[125px] shrink-0 overflow-hidden">
            <div className="flex items-center justify-between gap-2 mb-1.5 shrink-0">
              <div
                onClick={() => {
                  if (avisos.length > 1) {
                    setActiveAvisoIdx((prev) => (prev + 1) % avisos.length);
                  }
                }}
                className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer"
                title={avisos.length > 1 ? 'Clic para ver siguiente aviso' : (currentAviso?.userFullName || 'Equipo CESFAM')}
              >
                <div className="w-6 h-6 rounded-full border border-slate-200 dark:border-[#2E303E] overflow-hidden bg-sky-100 flex items-center justify-center shrink-0">
                  {currentAviso?.profilePictureUrl ? (
                    <img
                      src={currentAviso.profilePictureUrl}
                      alt={currentAviso.userFullName}
                      className="w-full h-full object-cover"
                    />
                  ) : currentAviso ? (
                    <span className="text-[10px] font-bold text-sky-700 uppercase">
                      {(currentAviso.userFullName || 'U').charAt(0)}
                    </span>
                  ) : (
                    <Megaphone className="w-3 h-3 text-sky-600" />
                  )}
                </div>
                <span className="text-xs font-bold text-slate-900 dark:text-white leading-tight truncate">
                  {currentAviso ? currentAviso.userFullName : 'Equipo CESFAM'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsAvisoModalOpen(true)}
                className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-sky-700 dark:text-sky-400 hover:text-sky-800 underline underline-offset-2 cursor-pointer shrink-0"
              >
                <span>{currentAviso ? 'Ver todos' : 'Publicar'}</span>
                <ChevronRight className="w-3 h-3" />
              </button>
            </div>

            <div className="flex-1 min-h-0 bg-amber-100/90 dark:bg-amber-900/35 border border-amber-200/90 dark:border-amber-700/50 rounded-xl px-2.5 py-1.5 overflow-y-auto custom-scrollbar flex items-center">
              <p
                className="text-[11px] text-amber-950 dark:text-amber-100 leading-snug line-clamp-3 break-words whitespace-pre-line w-full"
                dangerouslySetInnerHTML={{
                  __html: currentAviso
                    ? currentAviso.content.replace(/\*\*(.*?)\*\*/g, '<b>$1</b>').replace(/\*(.*?)\*/g, '<i>$1</i>')
                    : 'Sin mensajes activos en este momento.'
                }}
              />
            </div>
          </div>

          {/* Block 3: Sudoku (ocupa el resto de la columna izquierda hasta el mismo borde inferior que Notas y Estado del Equipo) */}
          <div className="w-full flex-1 min-h-0">
            <AutomaticTranscriber loggedInUser={loggedInUser} splitCards={true} />
          </div>
        </div>

        {/* Column 2 (Center): Notas (extendido a altura completa) */}
        <div className="bg-white dark:bg-[#1A1B26] rounded-2xl border border-slate-200/90 dark:border-[#2E303E] p-4 shadow-xs flex flex-col h-[482px] overflow-hidden min-w-0">
          <div className="flex items-center justify-between mb-2.5 shrink-0">
            <div className="flex items-center gap-2 text-slate-800 dark:text-white font-bold text-sm">
              <StickyNote className="w-4 h-4 text-sky-600" />
              <span>Notas</span>
            </div>
            <button
              type="button"
              onClick={() => setIsAddingNote((prev) => !prev)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-[#1E1F2A] hover:bg-slate-100 border border-slate-200 dark:border-[#2E303E] rounded-lg transition-colors cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>Nueva Nota</span>
            </button>
          </div>

          {isAddingNote && (
            <form onSubmit={handleAddNote} className="mb-2.5 p-2.5 rounded-xl bg-slate-50 dark:bg-[#1E1F2A] border border-slate-200 dark:border-[#2E303E] space-y-2 shrink-0">
              <input
                type="text"
                value={newNoteTitle}
                onChange={(e) => setNewNoteTitle(e.target.value)}
                placeholder="Título de la nota..."
                className="w-full px-2.5 py-1.5 text-xs font-semibold bg-white dark:bg-[#16161E] border border-slate-200 dark:border-[#2E303E] rounded-lg outline-none focus:border-sky-500 text-slate-800 dark:text-white"
                autoFocus
              />
              <textarea
                value={newNoteDesc}
                onChange={(e) => setNewNoteDesc(e.target.value)}
                placeholder="Contenido de la nota..."
                rows={3}
                className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#16161E] border border-slate-200 dark:border-[#2E303E] rounded-lg outline-none focus:border-sky-500 text-slate-700 dark:text-slate-200 resize-none custom-scrollbar"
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
                  className="px-3 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold cursor-pointer"
                >
                  Guardar
                </button>
              </div>
            </form>
          )}

          <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar divide-y-2 divide-slate-200 dark:divide-slate-700 pr-1">
            {notes.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-8">
                No tienes notas ni pendientes. Haz clic en "+ Nueva Nota".
              </p>
            ) : (
              notes.map((note) => (
                <div key={note.id} className="py-2.5 first:pt-0 last:pb-0 flex items-start gap-2 group">
                  <button
                    type="button"
                    onClick={() => toggleNote(note.id)}
                    className="mt-0.5 text-slate-400 hover:text-emerald-600 transition-colors cursor-pointer shrink-0"
                  >
                    {note.completed ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 fill-emerald-50" />
                    ) : (
                      <Circle className="w-4 h-4" />
                    )}
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className={`text-xs font-bold leading-snug ${note.completed ? 'line-through text-slate-400' : 'text-slate-800 dark:text-white'}`}>
                      {note.title}
                    </p>
                    {note.description && (
                      <p className={`text-[11px] leading-snug whitespace-pre-line break-words mt-0.5 ${note.completed ? 'line-through text-slate-400' : 'text-slate-600 dark:text-slate-300'}`}>
                        {note.description}
                      </p>
                    )}
                    <div className="flex items-center justify-between mt-1 gap-2">
                      <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                        note.priority === 'Alta'
                          ? 'bg-rose-50 text-rose-600'
                          : note.priority === 'Media'
                          ? 'bg-amber-50 text-amber-700'
                          : 'bg-sky-50 text-sky-700'
                      }`}>
                        {note.priority}
                      </span>
                      {note.dateLabel && (
                        <span className="text-[10px] text-slate-400 flex items-center gap-1">
                          <Calendar className="w-3 h-3" />
                          {note.dateLabel}
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteNote(note.id)}
                    className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-rose-500 transition-all cursor-pointer"
                    title="Eliminar nota"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Column 3 (Right): Estado del Equipo (sin scroll, muestra todos los que quepan: En línea + Desconectado) */}
        <div className="bg-white dark:bg-[#1A1B26] rounded-2xl border border-slate-200/90 dark:border-[#2E303E] p-4 shadow-xs flex flex-col h-[482px] overflow-hidden min-w-0">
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
    </div>
  );
};

export default DashboardView;
