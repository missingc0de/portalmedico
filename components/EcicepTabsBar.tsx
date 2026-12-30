import React, { useState, useEffect, useRef } from 'react';
import { Plus, X, Pencil, Check } from 'lucide-react';
import { stopAvisSync } from '../services/avisSyncService';

export interface EcicepTabItem {
  id: string;
  name: string;
  number: number;
}

interface TabsMetaState {
  tabs: EcicepTabItem[];
  activeTabId: string;
  nextNumber: number;
}

export function useEcicepTabs(storagePrefix: string, defaultBaseLabel: string) {
  const metaKey = `${storagePrefix}_tabs_meta_v1`;

  const [meta, setMeta] = useState<TabsMetaState>(() => {
    try {
      const raw = window.localStorage.getItem(metaKey);
      if (raw) {
        const parsed = JSON.parse(raw) as TabsMetaState;
        if (Array.isArray(parsed.tabs) && parsed.tabs.length > 0 && parsed.activeTabId) {
          return parsed;
        }
      }
    } catch {
      // ignore
    }
    return {
      tabs: [{ id: '1', name: `${defaultBaseLabel} #1`, number: 1 }],
      activeTabId: '1',
      nextNumber: 2,
    };
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(metaKey, JSON.stringify(meta));
    } catch {
      // ignore
    }
  }, [metaKey, meta]);

  // Automatically rename active Ingreso/Control ECICEP tab when AVIS sync starts
  useEffect(() => {
    const handleRenameFromAvis = (ev: Event) => {
      const detail = (ev as CustomEvent<{ name?: string }>).detail;
      const trimmed = String(detail?.name || '').trim();
      if (!trimmed) return;
      setMeta((prev) => ({
        ...prev,
        tabs: prev.tabs.map((t) => (t.id === prev.activeTabId ? { ...t, name: trimmed } : t)),
      }));
    };
    window.addEventListener('portalmedico-avis-rename-ecicep-tab', handleRenameFromAvis);
    return () => window.removeEventListener('portalmedico-avis-rename-ecicep-tab', handleRenameFromAvis);
  }, []);

  // First tab ('1') preserves the legacy storage key so existing drafts remain intact
  const activeStorageKey =
    meta.activeTabId === '1'
      ? storagePrefix
      : `${storagePrefix}_tab_${meta.activeTabId}`;

  const selectTab = (id: string) => {
    if (id === meta.activeTabId) return;
    stopAvisSync();
    setMeta(prev => ({ ...prev, activeTabId: id }));
  };

  const addTab = () => {
    stopAvisSync();
    setMeta(prev => {
      const num = prev.nextNumber;
      const newId = `${Date.now()}_${num}`;
      const newTab: EcicepTabItem = {
        id: newId,
        name: `${defaultBaseLabel} #${num}`,
        number: num,
      };
      return {
        tabs: [...prev.tabs, newTab],
        activeTabId: newId,
        nextNumber: num + 1,
      };
    });
  };

  const renameTab = (id: string, newName: string) => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    setMeta(prev => ({
      ...prev,
      tabs: prev.tabs.map(t => (t.id === id ? { ...t, name: trimmed } : t)),
    }));
  };

  const resetActiveTabName = () => {
    setMeta(prev => ({
      ...prev,
      tabs: prev.tabs.map(t =>
        t.id === prev.activeTabId ? { ...t, name: `${defaultBaseLabel} #${t.number}` } : t
      ),
    }));
  };

  const closeTab = (id: string) => {
    if (meta.tabs.length <= 1) return;
    stopAvisSync();
    const keyToDelete = id === '1' ? storagePrefix : `${storagePrefix}_tab_${id}`;
    try {
      window.localStorage.removeItem(keyToDelete);
    } catch {
      // ignore
    }
    setMeta(prev => {
      const idx = prev.tabs.findIndex(t => t.id === id);
      const nextTabs = prev.tabs.filter(t => t.id !== id);
      let nextActive = prev.activeTabId;
      if (prev.activeTabId === id) {
        const fallbackIdx = Math.max(0, idx - 1);
        nextActive = nextTabs[fallbackIdx]?.id || nextTabs[0].id;
      }
      return {
        ...prev,
        tabs: nextTabs,
        activeTabId: nextActive,
      };
    });
  };

  return {
    tabs: meta.tabs,
    activeTabId: meta.activeTabId,
    activeStorageKey,
    selectTab,
    addTab,
    renameTab,
    resetActiveTabName,
    closeTab,
  };
}

interface EcicepTabsBarProps {
  tabs: EcicepTabItem[];
  activeTabId: string;
  onSelect: (id: string) => void;
  onAdd: () => void;
  onRename: (id: string, name: string) => void;
  onClose: (id: string) => void;
}

export const EcicepTabsBar: React.FC<EcicepTabsBarProps> = ({
  tabs,
  activeTabId,
  onSelect,
  onAdd,
  onRename,
  onClose,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState<string>('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (editingId && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editingId]);

  const startEditing = (tab: EcicepTabItem) => {
    setEditingId(tab.id);
    setDraftName(tab.name);
  };

  const commitEdit = () => {
    if (editingId) {
      if (draftName.trim()) {
        onRename(editingId, draftName);
      }
      setEditingId(null);
    }
  };

  return (
    <div className="bg-slate-100/90 border border-slate-200 rounded-xl p-1.5 flex items-center gap-1.5 flex-wrap shadow-xs">
      {tabs.map(tab => {
        const isActive = tab.id === activeTabId;
        const isEditing = editingId === tab.id;
        return (
          <div
            key={tab.id}
            onClick={() => { if (!isEditing) onSelect(tab.id); }}
            onDoubleClick={() => startEditing(tab)}
            className={`group flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer select-none border ${
              isActive
                ? 'bg-white text-sky-700 border-sky-300 shadow-sm'
                : 'bg-slate-200/70 text-slate-600 border-transparent hover:bg-white/80 hover:text-slate-800'
            }`}
            title="Doble clic o ícono de lápiz para renombrar"
          >
            {isEditing ? (
              <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                <input
                  ref={inputRef}
                  type="text"
                  value={draftName}
                  onChange={e => setDraftName(e.target.value)}
                  onBlur={commitEdit}
                  onKeyDown={e => {
                    if (e.key === 'Enter') commitEdit();
                    if (e.key === 'Escape') setEditingId(null);
                  }}
                  className="w-36 px-1.5 py-0.5 text-xs font-semibold text-slate-800 bg-sky-50 border border-sky-400 rounded outline-none"
                />
                <button
                  type="button"
                  onMouseDown={e => { e.preventDefault(); commitEdit(); }}
                  className="text-emerald-600 hover:text-emerald-700 p-0.5 cursor-pointer"
                  title="Guardar nombre"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <>
                <span className="max-w-[180px] truncate">{tab.name}</span>
                <button
                  type="button"
                  onClick={e => { e.stopPropagation(); startEditing(tab); }}
                  className={`p-0.5 rounded transition-opacity cursor-pointer ${
                    isActive ? 'text-slate-400 hover:text-sky-600 opacity-80 hover:opacity-100' : 'text-slate-400 hover:text-slate-700 opacity-0 group-hover:opacity-100'
                  }`}
                  title="Renombrar pestaña"
                >
                  <Pencil className="w-3 h-3" />
                </button>
                {tabs.length > 1 && (
                  <button
                    type="button"
                    onClick={e => { e.stopPropagation(); onClose(tab.id); }}
                    className="p-0.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                    title="Cerrar pestaña"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </>
            )}
          </div>
        );
      })}

      <button
        type="button"
        onClick={onAdd}
        className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold text-sky-700 bg-sky-50 hover:bg-sky-100 border border-sky-200 transition-colors cursor-pointer ml-auto"
        title="Abrir una nueva pestaña independiente"
      >
        <Plus className="w-3.5 h-3.5" />
        <span>Nueva pestaña</span>
      </button>
    </div>
  );
};
