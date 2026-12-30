import React, { useState, useMemo, useEffect, useRef } from 'react';
import { User, OnCallSchedule, SpecialEvent, View } from '../types';
import OnCallCalendar from './OnCallCalendar';
import AutomaticTranscriber from './AutomaticTranscriber';
import { 
  CheckSquare, 
  Plus, 
  CheckCircle2, 
  Circle, 
  UserCheck, 
  Sparkles,
  X,
  Trash2,
  LogOut,
  User as UserIcon,
  Check,
  Clock,
  Megaphone,
  Pencil,
  ChevronLeft,
  ChevronRight,
  Bold,
  Italic,
  PhoneCall,
  Stethoscope,
  HeartPulse,
  Laptop,
  Paperclip
} from 'lucide-react';
import EnviarPcModal from './EnviarPcModal';
import { db } from '../services/firebase';
import {
  loadLocalNotes,
  saveNotesEverywhere,
  subscribeUserNotesSync,
} from '../services/notesSyncService';
import { collection, query, orderBy, limit, onSnapshot, addDoc, updateDoc, deleteDoc, doc, serverTimestamp } from 'firebase/firestore';

interface Aviso {
  id: string;
  username?: string;
  userFullName: string;
  userProfession: string;
  profilePictureUrl?: string;
  content: string;
  createdAt: string;
}

interface Task {
  id: string;
  title: string;
  priority: 'Alta' | 'Media' | 'Baja';
  dueDate: string;
  completed: boolean;
}

interface MainMenuDashboardProps {
  loggedInUser: User;
  onSelectMenuItem: (view: View) => void;
  onCallScheduleData: OnCallSchedule;
  specialEventsData: Record<number, Record<number, Record<number, SpecialEvent[]>>>;
  dynamicEvents: SpecialEvent[];
  onOpenRem?: () => void;
  onOpenProfileModal?: () => void;
  onLogout?: () => void;
}

const DashboardClock: React.FC = React.memo(() => {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const dayOfWeekString = now.toLocaleDateString('es-CL', { weekday: 'long' }).toUpperCase();
  const day = String(now.getDate()).padStart(2, '0');
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const year = now.getFullYear();
  const dateFormattedString = `${day}/${month}/${year}`;

  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const seconds = String(now.getSeconds()).padStart(2, '0');
  const timeFormattedString = `${hours}:${minutes}:${seconds}`;

  return (
    <div className="flex flex-col min-w-0 items-center justify-center text-center overflow-hidden">
      <span className="text-[12px] sm:text-[13px] lg:text-[14px] font-extrabold text-[#38bdf8]/90 tracking-wider uppercase truncate w-full block text-center mb-0.5">
        {dayOfWeekString} {dateFormattedString}
      </span>
      <span className="text-2xl sm:text-3xl lg:text-4xl font-black text-[#38bdf8] font-mono tracking-wider leading-none whitespace-nowrap overflow-hidden block text-center">
        {timeFormattedString}
      </span>
    </div>
  );
});

const MainMenuDashboard: React.FC<MainMenuDashboardProps> = ({
  loggedInUser,
  onSelectMenuItem,
  onCallScheduleData,
  specialEventsData,
  dynamicEvents,
  onOpenRem,
  onOpenProfileModal,
  onLogout,
}) => {
  const today = useMemo(() => new Date(), []);
  const isFriday = useMemo(() => today.getDay() === 5, [today]);

  const [isEnviarPcModalOpen, setIsEnviarPcModalOpen] = useState(false);

  // Real-time synchronization of Avisos from Firebase
  const [avisos, setAvisos] = useState<Aviso[]>([]);

  useEffect(() => {
    const q = query(collection(db, 'dashboard_avisos'), orderBy('timestamp', 'desc'), limit(25));
    const unsub = onSnapshot(q, (snapshot) => {
      const list: Aviso[] = [];
      snapshot.forEach(docSnap => {
        const data = docSnap.data();
        list.push({
          id: docSnap.id,
          username: data.username,
          userFullName: data.userFullName,
          userProfession: data.userProfession,
          profilePictureUrl: data.profilePictureUrl,
          content: data.content,
          createdAt: data.createdAt || ''
        });
      });
      setAvisos(list);
    }, (error) => {
      console.error("Error fetching dashboard_avisos from Firestore:", error);
    });
    return () => unsub();
  }, []);

  const [activeAvisoIndex, setActiveAvisoIndex] = useState(0);
  const [isAddAvisoOpen, setIsAddAvisoOpen] = useState(false);
  const [newAvisoContent, setNewAvisoContent] = useState('');
  const [editingAviso, setEditingAviso] = useState<Aviso | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const renderFormattedText = (content: string) => {
    if (!content) return null;
    let formatted = content
      .replace(/\*\*(.*?)\*\*/g, '<b>$1</b>')
      .replace(/\*(.*?)\*/g, '<i>$1</i>');

    return (
      <span 
        className="w-full text-xs font-sans leading-snug text-amber-950 dark:text-white break-words inline-block"
        dangerouslySetInnerHTML={{ __html: formatted }}
      />
    );
  };

  const applyFormatting = (type: 'bold' | 'italic') => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selectedText = newAvisoContent.substring(start, end);

    if (!selectedText) {
      const tagOpen = type === 'bold' ? '<b>' : '<i>';
      const tagClose = type === 'bold' ? '</b>' : '</i>';
      const placeholder = type === 'bold' ? 'texto en negrita' : 'texto en cursiva';
      const newContent = newAvisoContent.substring(0, start) + `${tagOpen}${placeholder}${tagClose}` + newAvisoContent.substring(end);
      setNewAvisoContent(newContent);
      setTimeout(() => {
        textarea.focus();
        textarea.setSelectionRange(start + tagOpen.length, start + tagOpen.length + placeholder.length);
      }, 0);
      return;
    }

    const tagOpen = type === 'bold' ? '<b>' : '<i>';
    const tagClose = type === 'bold' ? '</b>' : '</i>';
    const formatted = `${tagOpen}${selectedText}${tagClose}`;

    const newContent = newAvisoContent.substring(0, start) + formatted + newAvisoContent.substring(end);
    setNewAvisoContent(newContent);

    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(start + tagOpen.length, end + tagOpen.length);
    }, 0);
  };

  const handleEditActiveAviso = () => {
    const currentAviso = avisos[activeAvisoIndex % avisos.length];
    if (currentAviso) {
      const isOwner = currentAviso.username 
        ? currentAviso.username === loggedInUser.username 
        : currentAviso.userFullName === loggedInUser.fullName;
      if (!isOwner) {
        alert("Solo puedes editar tus propios avisos.");
        return;
      }
      setEditingAviso(currentAviso);
      setNewAvisoContent(currentAviso.content);
      setIsAddAvisoOpen(true);
    }
  };

  const handleDeleteActiveAviso = () => {
    const currentAviso = avisos[activeAvisoIndex % avisos.length];
    if (!currentAviso) return;
    const isOwner = currentAviso.username 
      ? currentAviso.username === loggedInUser.username 
      : currentAviso.userFullName === loggedInUser.fullName;
    if (!isOwner) {
      alert("Solo puedes borrar tus propios avisos.");
      return;
    }
    if (window.confirm("¿Seguro que desea eliminar este aviso?")) {
      deleteDoc(doc(db, 'dashboard_avisos', currentAviso.id))
        .then(() => {
          setActiveAvisoIndex(0);
        })
        .catch(err => {
          console.error("Error deleting aviso:", err);
        });
    }
  };

  useEffect(() => {
    if (avisos.length <= 1) return;
    const timer = setInterval(() => {
      setActiveAvisoIndex(prev => (prev + 1) % avisos.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [avisos.length]);

  const handleCreateAviso = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAvisoContent.trim()) return;
    
    if (editingAviso) {
      updateDoc(doc(db, 'dashboard_avisos', editingAviso.id), {
        content: newAvisoContent.trim()
      })
      .then(() => {
        setEditingAviso(null);
      })
      .catch(err => {
        console.error("Error updating aviso:", err);
      });
    } else {
      const d = new Date();
      const formattedDate = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      
      addDoc(collection(db, 'dashboard_avisos'), {
        username: loggedInUser.username,
        userFullName: loggedInUser.fullName,
        userProfession: loggedInUser.profession,
        profilePictureUrl: loggedInUser.profilePictureUrl || '',
        content: newAvisoContent.trim(),
        createdAt: formattedDate,
        timestamp: serverTimestamp()
      })
      .then(() => {
        setActiveAvisoIndex(0);
      })
      .catch(err => {
        console.error("Error creating aviso:", err);
      });
    }
    
    setNewAvisoContent('');
    setIsAddAvisoOpen(false);
  };

  // Tasks state - synced locally + Firebase user_notes
  const [tasks, setTasks] = useState<Task[]>(() => loadLocalNotes(loggedInUser.username) as Task[]);

  useEffect(() => {
    setTasks(loadLocalNotes(loggedInUser.username) as Task[]);
    const unsub = subscribeUserNotesSync(loggedInUser.username, (merged) => {
      setTasks(merged as Task[]);
    });
    return () => unsub();
  }, [loggedInUser.username]);

  // Task modal state
  const [isAddTaskOpen, setIsAddTaskOpen] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskPriority, setNewTaskPriority] = useState<'Alta' | 'Media' | 'Baja'>('Media');
  const [newTaskDueDate, setNewTaskDueDate] = useState('Hoy');

  const toggleTaskCompletion = (taskId: string) => {
    const now = Date.now();
    setTasks(prev => {
      const next = prev.map(t => t.id === taskId ? { ...t, completed: !t.completed, updatedAt: now } : t);
      saveNotesEverywhere(loggedInUser.username, next as any);
      return next;
    });
  };

  const deleteTask = (taskId: string) => {
    setTasks(prev => {
      const next = prev.filter(t => t.id !== taskId);
      saveNotesEverywhere(loggedInUser.username, next as any, taskId);
      return next;
    });
  };

  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    const now = Date.now();
    const d = new Date(now);
    const dateLabel = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
    const newTask: Task & { dateLabel?: string; updatedAt?: number } = {
      id: now.toString(),
      title: newTaskTitle.trim(),
      priority: newTaskPriority,
      dueDate: newTaskDueDate,
      completed: false,
      dateLabel,
      updatedAt: now,
    };
    setTasks(prev => {
      const next = [newTask, ...prev];
      saveNotesEverywhere(loggedInUser.username, next as any);
      return next;
    });
    setNewTaskTitle('');
    setIsAddTaskOpen(false);
  };

  // Today's turnos computation for Resumen del Día
  const todayTurnos = useMemo(() => {
    const yr = today.getFullYear();
    const mo = today.getMonth();
    const dy = today.getDate();
    const currentYearData = onCallScheduleData[yr] || {};
    const currentMonthData = currentYearData[mo] || {};
    return currentMonthData[dy] || [];
  }, [today, onCallScheduleData]);

  const todayOnCall = todayTurnos;

  const todayEvents = useMemo(() => {
    const yr = today.getFullYear();
    const mo = today.getMonth();
    const dy = today.getDate();
    const legacyEventsMap = (specialEventsData[yr] && specialEventsData[yr][mo]) || {};
    const legacyEvents = legacyEventsMap[dy] || [];
    const dynamicDayEvents = dynamicEvents.filter(e => e.year === yr && e.month === mo && e.day === dy);
    return [...legacyEvents, ...dynamicDayEvents];
  }, [today, specialEventsData, dynamicEvents]);

  // Tasks grouped into EN CURSO and COMPLETADAS
  const inProgressTasks = useMemo(() => tasks.filter(t => !t.completed), [tasks]);
  const completedTasks = useMemo(() => tasks.filter(t => t.completed), [tasks]);

  return (
    <div className="w-full h-full font-sans text-slate-800">
      
      {/* Mobile-Only Dashboard: Bienvenido, Llamado de Urgencia y Avisos con espacio uniforme */}
      <div className="flex md:hidden flex-col gap-2 overflow-hidden">
        
        {/* 1. Mensaje de Bienvenida */}
        <div className="bg-gradient-to-r from-sky-600 via-sky-700 to-indigo-700 rounded-2xl p-3 text-white shadow-xs flex items-center justify-between shrink-0">
          <div className="min-w-0 pr-2">
            <span className="text-[10px] font-bold tracking-wider text-sky-200 uppercase block">
              PORTAL MÉDICO APS
            </span>
            <h2 className="text-sm font-black truncate leading-tight mt-0.5">
              ¡Bienvenido(a), {loggedInUser.fullName}!
            </h2>
            <p className="text-[11px] text-sky-100 font-medium truncate mt-0.5">
              {loggedInUser.cesfam || 'CESFAM San Juan'} {loggedInUser.sector ? `• Sector ${loggedInUser.sector}` : ''}
            </p>
          </div>
          <div className="relative shrink-0">
            {loggedInUser.profilePictureUrl ? (
              <img src={loggedInUser.profilePictureUrl} className="w-10 h-10 rounded-full object-cover ring-2 ring-white/50" alt="Avatar" />
            ) : (
              <div className="w-10 h-10 rounded-full bg-white/20 backdrop-blur-xs text-white font-bold text-sm flex items-center justify-center uppercase ring-2 ring-white/40">
                {(loggedInUser.fullName || 'U').charAt(0)}
              </div>
            )}
            <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-white"></span>
          </div>
        </div>

        {/* Botón Enviar a PC (Móvil) */}
        <button
          type="button"
          onClick={() => setIsEnviarPcModalOpen(true)}
          className="w-full bg-gradient-to-r from-sky-600 via-indigo-600 to-indigo-700 hover:from-sky-700 hover:to-indigo-800 text-white p-3 rounded-2xl shadow-xs flex items-center justify-between transition-all active:scale-[0.98] cursor-pointer shrink-0 border border-sky-400/30"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/20 backdrop-blur-xs flex items-center justify-center shrink-0 border border-white/30 text-white shadow-2xs">
              <Laptop className="w-5 h-5" />
            </div>
            <div className="text-left min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-black uppercase tracking-wider">Enviar a PC</span>
                <span className="text-[9px] font-bold bg-white/25 px-1.5 py-0.2 rounded-full">Adjuntar</span>
              </div>
              <p className="text-[11px] text-sky-100 truncate mt-0.5">
                Fotos, archivos o texto directo a tu computador
              </p>
            </div>
          </div>
          <div className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center shrink-0 ml-2 shadow-2xs">
            <Paperclip className="w-4 h-4 text-white" />
          </div>
        </button>

        {/* 2. Quién está de Llamado de Urgencia */}
        <div className="bg-white rounded-2xl p-3 border border-slate-200/90 shadow-2xs flex flex-col justify-between shrink-0">
          <div className="flex items-center justify-between pb-1.5 border-b border-slate-100 mb-1.5">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <PhoneCall className="w-3.5 h-3.5" />
              </div>
              <h3 className="text-xs font-bold text-slate-800 tracking-tight uppercase">
                Llamado de Urgencia Hoy
              </h3>
            </div>
            <span className="text-[9px] bg-rose-100 text-rose-700 font-bold px-2 py-0.5 rounded-full">
              {todayOnCall.length > 0 ? `${todayOnCall.length} de turno` : 'Sin turno'}
            </span>
          </div>

          <div className="space-y-1">
            {todayOnCall.length > 0 ? (
              todayOnCall.map((docName, idx) => (
                <div key={idx} className="flex items-center justify-between bg-slate-50 p-2 rounded-xl border border-slate-200/70">
                  <div className="flex items-center gap-2 min-w-0">
                    <Stethoscope className="w-4 h-4 text-sky-600 shrink-0" />
                    <span className="text-xs font-bold text-slate-800 truncate uppercase">
                      {docName}
                    </span>
                  </div>
                  <span className="text-[9px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-md shrink-0">
                    De Llamado
                  </span>
                </div>
              ))
            ) : (
              <div className="p-2 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
                <p className="text-xs text-slate-500 font-medium">Sin personal de llamado registrado para hoy</p>
              </div>
            )}
          </div>
        </div>

        {/* 3. Avisos Card (Avisos del Equipo compacto y flechas debajo) */}
        <div className="bg-white dark:bg-[#1A1B26] rounded-2xl shadow-2xs border border-slate-200/80 dark:border-[#2E303E] p-3 flex flex-col shrink-0">
          <div className="flex items-center justify-between pb-1.5 border-b border-slate-100 dark:border-[#2E303E] shrink-0">
            <div className="flex items-center gap-1.5">
              <Megaphone className="w-4 h-4 text-sky-600 shrink-0" />
              <h3 className="text-xs font-bold text-slate-800 dark:text-white tracking-tight uppercase">Avisos del Equipo</h3>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button 
                onClick={() => {
                  setEditingAviso(null);
                  setNewAvisoContent('');
                  setIsAddAvisoOpen(true);
                }}
                className="w-5.5 h-5.5 bg-sky-600 hover:bg-sky-700 text-white rounded-md flex items-center justify-center transition-all cursor-pointer shadow-xs active:scale-95 shrink-0"
                title="Crear aviso"
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              </button>
              {avisos.length > 0 && (() => {
                const currentAviso = avisos[activeAvisoIndex % avisos.length];
                const isOwner = currentAviso && (currentAviso.username 
                  ? currentAviso.username === loggedInUser.username 
                  : currentAviso.userFullName === loggedInUser.fullName);
                return isOwner ? (
                  <>
                    <button 
                      onClick={handleEditActiveAviso}
                      className="w-5.5 h-5.5 bg-amber-500 hover:bg-amber-600 text-white rounded-md flex items-center justify-center transition-all cursor-pointer shadow-xs active:scale-95 shrink-0"
                      title="Editar aviso actual"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                    <button 
                      onClick={handleDeleteActiveAviso}
                      className="w-5.5 h-5.5 bg-red-600 hover:bg-red-700 text-white rounded-md flex items-center justify-center transition-all cursor-pointer shadow-xs active:scale-95 shrink-0"
                      title="Borrar aviso actual"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </>
                ) : null;
              })()}
            </div>
          </div>

          {/* Avisos Body */}
          <div className="flex flex-col min-h-0 mt-2">
            {avisos.length > 0 ? (
              (() => {
                const currentAviso = avisos[activeAvisoIndex % avisos.length];
                if (!currentAviso) return null;
                const authorName = currentAviso.userFullName || 'Usuario';
                const authorAvatar = currentAviso.profilePictureUrl 
                  || (currentAviso.username && localStorage.getItem(`profile_picture_${currentAviso.username}`))
                  || (currentAviso.username && localStorage.getItem(`user_avatar_${currentAviso.username}`))
                  || (currentAviso.username === loggedInUser.username ? loggedInUser.profilePictureUrl : undefined);

                return (
                  <div key={`mob-${currentAviso.id}`} className="flex flex-col gap-1.5 animate-fadeIn w-full">
                    <div className="flex items-center gap-1.5 w-full shrink-0">
                      <div className="w-5 h-5 rounded-full bg-sky-100 text-sky-700 flex items-center justify-center font-bold text-[9px] border border-sky-200 shrink-0 overflow-hidden">
                        {authorAvatar ? (
                          <img src={authorAvatar} alt={authorName} className="w-full h-full object-cover" />
                        ) : (
                          authorName.charAt(0)
                        )}
                      </div>
                      <div className="flex-1 min-w-0 flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {authorName}
                        </span>
                        <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-300 shrink-0">
                          {currentAviso.createdAt || ''}
                        </span>
                      </div>
                    </div>

                    {/* Bloque amarillo: altura máxima para 3 renglones de texto */}
                    <div className="text-xs leading-snug text-amber-950 dark:text-white w-full break-words bg-yellow-50 dark:bg-[#1E1F2A] py-1.5 px-2.5 rounded-xl border border-yellow-200/80 dark:border-[#2E303E] max-h-[4.5rem] overflow-hidden flex items-center">
                      <div className="line-clamp-3 w-full">
                        {renderFormattedText(currentAviso.content)}
                      </div>
                    </div>

                    {/* Flechas de navegación DEBAJO en la versión móvil */}
                    {avisos.length > 1 && (
                      <div className="flex items-center justify-between pt-1 px-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveAvisoIndex(prev => (prev - 1 + avisos.length) % avisos.length);
                          }}
                          className="w-7 h-6 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-[#16161E] dark:hover:bg-[#1E1F2A] text-slate-700 dark:text-white border border-slate-200 dark:border-[#2E303E] flex items-center justify-center cursor-pointer active:scale-95 transition-colors"
                          title="Aviso anterior"
                        >
                          <ChevronLeft className="w-3.5 h-3.5 stroke-[2.5]" />
                        </button>
                        <span className="text-[10px] font-bold text-slate-500 dark:text-slate-300">
                          {(activeAvisoIndex % avisos.length) + 1} de {avisos.length}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveAvisoIndex(prev => (prev + 1) % avisos.length);
                          }}
                          className="w-7 h-6 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-[#16161E] dark:hover:bg-[#1E1F2A] text-slate-700 dark:text-white border border-slate-200 dark:border-[#2E303E] flex items-center justify-center cursor-pointer active:scale-95 transition-colors"
                          title="Siguiente aviso"
                        >
                          <ChevronRight className="w-3.5 h-3.5 stroke-[2.5]" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })()
            ) : (
              <div className="text-center py-2 shrink-0 font-sans">
                <p className="text-xs text-slate-400 font-medium italic">No hay avisos publicados en el mural</p>
              </div>
            )}
          </div>
        </div>

      </div>

      {/* Desktop Dashboard (Original layout intact) */}
      <div className="hidden md:flex w-full h-full flex-col gap-5 overflow-y-auto pr-1 pb-6 custom-scrollbar">
        {/* Main Grid Layout: Balanced 50/50 columns (lg:grid-cols-2) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 w-full items-start">
        
        {/* COLUMN 1 (50% width): Calendario de Urgencia */}
        <div className="flex flex-col gap-5 w-full">
          <OnCallCalendar
            onCallData={onCallScheduleData}
            specialEventsData={specialEventsData}
            dynamicEvents={dynamicEvents}
            loggedInUser={loggedInUser}
            compact={true}
          />
        </div>

        {/* COLUMN 2 (50% width): Resumen del Día + Perfil en la parte superior (50/50), Mis Tareas debajo */}
        <div className="flex flex-col gap-5 w-full">
          
          {/* Top Row: RESUMEN DEL DÍA (50%) + PERFIL DE USUARIO Card (50%) matching attached photo */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full items-stretch">
            
            {/* Left 50%: AVISOS Card */}
            <div className="bg-white dark:bg-[#1A1B26] rounded-2xl shadow-2xs border border-slate-200/80 dark:border-[#2E303E] p-3 flex flex-col justify-between gap-1.5 h-[160px] max-h-[160px] min-h-[160px] overflow-hidden">
              <div className="flex-grow flex flex-col min-h-0 overflow-hidden">
                <div className="flex items-center justify-between pb-1 border-b border-slate-100 dark:border-[#2E303E] mb-1.5 shrink-0">
                  <div className="flex items-center gap-1.5">
                    <Megaphone className="w-4 h-4 text-sky-600 shrink-0" />
                    <h2 className="text-xs font-bold text-slate-800 dark:text-white tracking-tight uppercase">AVISOS</h2>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button 
                      onClick={() => {
                        setEditingAviso(null);
                        setNewAvisoContent('');
                        setIsAddAvisoOpen(true);
                      }}
                      className="w-5.5 h-5.5 bg-sky-600 hover:bg-sky-700 text-white rounded-md flex items-center justify-center transition-all cursor-pointer shadow-xs active:scale-95 shrink-0"
                      title="Crear aviso"
                    >
                      <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                    </button>
                    {avisos.length > 0 && (() => {
                      const currentAviso = avisos[activeAvisoIndex % avisos.length];
                      const isOwner = currentAviso && (currentAviso.username 
                        ? currentAviso.username === loggedInUser.username 
                        : currentAviso.userFullName === loggedInUser.fullName);
                      return isOwner ? (
                        <>
                          <button 
                            onClick={handleEditActiveAviso}
                            className="w-5.5 h-5.5 bg-amber-500 hover:bg-amber-600 text-white rounded-md flex items-center justify-center transition-all cursor-pointer shadow-xs active:scale-95 shrink-0"
                            title="Editar aviso actual"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button 
                            onClick={handleDeleteActiveAviso}
                            className="w-5.5 h-5.5 bg-red-600 hover:bg-red-700 text-white rounded-md flex items-center justify-center transition-all cursor-pointer shadow-xs active:scale-95 shrink-0"
                            title="Borrar aviso actual"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </>
                      ) : null;
                    })()}
                  </div>
                </div>

                {/* Avisos Carousel */}
                <div className="flex-grow flex flex-col justify-center min-h-0 overflow-hidden">
                  {avisos.length > 0 ? (
                    (() => {
                      const currentAviso = avisos[activeAvisoIndex % avisos.length];
                      if (!currentAviso) return null;
                      const authorName = currentAviso.userFullName || 'Usuario';
                      const authorAvatar = currentAviso.profilePictureUrl 
                        || (currentAviso.username && localStorage.getItem(`profile_picture_${currentAviso.username}`))
                        || (currentAviso.username && localStorage.getItem(`user_avatar_${currentAviso.username}`))
                        || (currentAviso.username === loggedInUser.username ? loggedInUser.profilePictureUrl : undefined);

                      return (
                        <div key={currentAviso.id} className="flex flex-col gap-1 animate-fadeIn w-full flex-1 min-h-0 overflow-hidden">
                          <div className="flex items-center gap-1.5 w-full shrink-0">
                            <div className="p-[1.5px] rounded-full animate-color-fluctuate shrink-0 shadow-sm">
                              <div className="p-[1px] rounded-full bg-white">
                                {authorAvatar ? (
                                  <img 
                                    src={authorAvatar} 
                                    alt={authorName} 
                                    className="w-6.5 h-6.5 rounded-full object-cover block shrink-0" 
                                    onError={(e) => {
                                      // Fallback on error
                                      (e.target as HTMLElement).style.display = 'none';
                                    }}
                                  />
                                ) : (
                                  <div className="w-6.5 h-6.5 rounded-full bg-sky-100 text-sky-700 flex items-center justify-center font-bold text-[10px] border border-sky-200 shrink-0 font-sans">
                                    {authorName.charAt(0)}
                                  </div>
                                )}
                              </div>
                            </div>
                            <div className="flex-1 min-w-0 flex flex-col justify-center leading-none">
                              <span className="text-[12.5px] font-bold text-slate-900 dark:text-white block truncate font-sans">
                                {authorName}
                              </span>
                              <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-300 block mt-0.5 font-sans">
                                {currentAviso.createdAt || ''}
                              </span>
                            </div>
                          </div>
                          {/* Yellow Content Box with Hover-Activated Overlay Arrows */}
                          <div className="relative group w-full flex-1 min-h-0">
                            {/* Previous Button (Left) */}
                            {avisos.length > 1 && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setActiveAvisoIndex(prev => (prev - 1 + avisos.length) % avisos.length);
                                }}
                                className="absolute left-1 top-1/2 -translate-y-1/2 z-10 w-6 h-6 rounded-full bg-amber-200/90 hover:bg-amber-300 dark:bg-[#16161E] dark:hover:bg-[#1A1B26] text-amber-950 dark:text-[#89B1D6] border border-amber-300/80 dark:border-[#2E303E] shadow-md flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-200 cursor-pointer active:scale-90"
                                title="Aviso anterior"
                              >
                                <ChevronLeft className="w-4 h-4 stroke-[2.5]" />
                              </button>
                            )}

                            {/* Next Button (Right) */}
                            {avisos.length > 1 && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setActiveAvisoIndex(prev => (prev + 1) % avisos.length);
                                }}
                                className="absolute right-1 top-1/2 -translate-y-1/2 z-10 w-6 h-6 rounded-full bg-amber-200/90 hover:bg-amber-300 dark:bg-[#16161E] dark:hover:bg-[#1A1B26] text-amber-950 dark:text-[#89B1D6] border border-amber-300/80 dark:border-[#2E303E] shadow-md flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-200 cursor-pointer active:scale-90"
                                title="Siguiente aviso"
                              >
                                <ChevronRight className="w-4 h-4 stroke-[2.5]" />
                              </button>
                            )}

                            <div className="text-xs font-sans leading-snug text-amber-950 dark:text-white w-full h-full break-words bg-yellow-50 dark:bg-[#1E1F2A] py-1.5 px-2 rounded-lg border border-yellow-200/80 dark:border-[#2E303E] overflow-y-auto custom-scrollbar flex items-center">
                              <div className="w-full">{renderFormattedText(currentAviso.content)}</div>
                            </div>
                          </div>
                        </div>
                      );
                    })()
                  ) : (
                    <div className="text-center py-4 shrink-0 font-sans">
                      <p className="text-[10.5px] text-slate-400 font-medium italic">No hay avisos publicados</p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Right 50%: RELOJ DIGITAL ESTILO CAPTURA */}
            <div className="bg-[#182030] rounded-2xl shadow-sm border border-slate-700/60 p-4 sm:p-5 flex items-center justify-center text-center h-full min-h-[160px] max-h-[160px] select-none overflow-hidden">
              <div className="flex flex-row items-center justify-center text-center gap-3 sm:gap-4 mx-auto">
                {/* Icono de Reloj Azul en Círculo Único */}
                <Clock className="w-10 h-10 sm:w-11 sm:h-11 text-[#38bdf8] shrink-0 stroke-[2.2]" />

                {/* Texto: Fecha Arriba + Hora HH:MM:SS en Azul (aislado para evitar re-renders del dashboard) */}
                <DashboardClock />
              </div>
            </div>

          </div>

          {/* Transcriptor Automático de Exámenes (reemplaza Mis Tareas) */}
          <AutomaticTranscriber loggedInUser={loggedInUser} />

        </div>

      </div>
      </div>

      {/* Task Creation Modal */}
      {isAddTaskOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-[9999] animate-fadeIn font-sans">
          <div className="bg-white rounded-xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden animate-scaleUp">
            
            {/* Modal Header */}
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex justify-between items-center">
              <div className="flex items-center gap-2 text-slate-800 font-semibold text-xs">
                <Plus className="w-4 h-4 text-sky-600" />
                <span>Crear Nueva Tarea</span>
              </div>
              <button 
                onClick={() => setIsAddTaskOpen(false)}
                className="p-1 hover:bg-slate-200 rounded-full text-slate-500 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleCreateTask} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1">
                  Nombre de la Tarea
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Preparar informe mensual ECICEP"
                  value={newTaskTitle}
                  onChange={e => setNewTaskTitle(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-sky-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1">
                    Prioridad
                  </label>
                  <select
                    value={newTaskPriority}
                    onChange={e => setNewTaskPriority(e.target.value as any)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-sky-500 focus:outline-none bg-white"
                  >
                    <option value="Alta">Alta</option>
                    <option value="Media">Media</option>
                    <option value="Baja">Baja</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1">
                    Fecha Objetivo
                  </label>
                  <input
                    type="text"
                    value={newTaskDueDate}
                    onChange={e => setNewTaskDueDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-sky-500 focus:outline-none"
                    placeholder="Ej: Hoy, En 3 días"
                  />
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddTaskOpen(false)}
                  className="flex-1 py-2 px-4 border border-slate-300 hover:bg-slate-100 text-slate-700 font-semibold rounded-lg text-xs transition-colors cursor-pointer text-center"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 px-4 bg-sky-600 hover:bg-sky-700 text-white font-semibold rounded-lg text-xs transition-colors cursor-pointer text-center shadow"
                >
                  Guardar Tarea
                </button>
              </div>
            </form>

          </div>
        </div>
      )}

      {/* Aviso Creation Modal */}
      {isAddAvisoOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-[9999] animate-fadeIn font-sans">
          <div className="bg-white dark:bg-[#1A1B26] rounded-xl max-w-md w-full shadow-2xl border border-slate-200 dark:border-[#2E303E] overflow-hidden animate-scaleUp">
            
            {/* Modal Header */}
            <div className="px-5 py-3.5 bg-slate-50 dark:bg-[#16161E] border-b border-slate-200 dark:border-[#2E303E] flex justify-between items-center">
              <div className="flex items-center gap-2 text-slate-800 dark:text-white font-semibold text-xs">
                <Plus className="w-4 h-4 text-sky-600" />
                <span>{editingAviso ? 'Editar Aviso' : 'Publicar Nuevo Aviso'}</span>
              </div>
              <button 
                onClick={() => setIsAddAvisoOpen(false)}
                className="p-1 hover:bg-slate-200 dark:hover:bg-[#1E1F2A] rounded-full text-slate-500 dark:text-slate-400 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleCreateAviso} className="p-5 space-y-3">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                    Contenido del Aviso
                  </label>
                  {/* Rich Text Toolbar */}
                  <div className="flex items-center space-x-1">
                    <button
                      type="button"
                      onClick={() => applyFormatting('bold')}
                      className="px-2 py-1 bg-slate-100 hover:bg-sky-100 dark:bg-[#16161E] dark:hover:bg-[#1E1F2A] hover:text-sky-700 dark:hover:text-sky-300 text-slate-700 dark:text-white rounded transition-colors text-xs font-bold border border-slate-200 dark:border-[#2E303E] cursor-pointer flex items-center gap-1 active:scale-95"
                      title="Negrita"
                    >
                      <Bold className="w-3.5 h-3.5" />
                      <span className="text-[10px] font-bold">Negrita</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => applyFormatting('italic')}
                      className="px-2 py-1 bg-slate-100 hover:bg-sky-100 dark:bg-[#16161E] dark:hover:bg-[#1E1F2A] hover:text-sky-700 dark:hover:text-sky-300 text-slate-700 dark:text-white rounded transition-colors text-xs italic border border-slate-200 dark:border-[#2E303E] cursor-pointer flex items-center gap-1 active:scale-95"
                      title="Cursiva"
                    >
                      <Italic className="w-3.5 h-3.5" />
                      <span className="text-[10px] italic">Cursiva</span>
                    </button>
                  </div>
                </div>

                <textarea
                  ref={textareaRef}
                  required
                  rows={3}
                  placeholder="Escriba el aviso que desea compartir. Seleccione texto y presione Negrita o Cursiva..."
                  value={newAvisoContent}
                  onChange={e => setNewAvisoContent(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 dark:border-[#2E303E] rounded-lg text-xs focus:ring-2 focus:ring-sky-500 focus:outline-none resize-none text-slate-800 dark:text-white dark:bg-[#16161E] leading-normal font-sans"
                />

                {/* Live Formatted Preview */}
                {newAvisoContent.trim() && (
                  <div className="mt-2 p-2 bg-yellow-50/80 dark:bg-[#1E1F2A] border border-yellow-200 dark:border-[#2E303E] rounded-lg">
                    <span className="block text-[9.5px] font-extrabold uppercase text-amber-900 dark:text-[#89B1D6] tracking-wider mb-1">
                      Vista previa de formato:
                    </span>
                    <div className="text-xs leading-snug text-amber-950 dark:text-white">
                      {renderFormattedText(newAvisoContent)}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddAvisoOpen(false)}
                  className="flex-1 py-2 px-4 border border-slate-300 dark:border-[#2E303E] hover:bg-slate-100 dark:hover:bg-[#1E1F2A] text-slate-700 dark:text-white font-semibold rounded-lg text-xs transition-colors cursor-pointer text-center"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 px-4 bg-sky-600 hover:bg-sky-700 text-white font-semibold rounded-lg text-xs transition-colors cursor-pointer text-center shadow"
                >
                  Publicar
                </button>
              </div>
            </form>

          </div>
        </div>
      )}

      {/* Modal Enviar a PC */}
      <EnviarPcModal
        isOpen={isEnviarPcModalOpen}
        onClose={() => setIsEnviarPcModalOpen(false)}
        loggedInUser={loggedInUser}
      />

    </div>
  );
};

export default MainMenuDashboard;
