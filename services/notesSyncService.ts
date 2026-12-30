// Local-only notes storage (cloud Firestore sync removed to conserve Firebase quota)

export interface SyncedNote {
  id: string;
  title: string;
  description?: string;
  priority: 'Alta' | 'Media' | 'Baja';
  tag?: string;
  completed: boolean;
  dateLabel?: string;
  updatedAt?: number;
}

const getNotesStorageKey = (username: string) => `portal_tasks_${username}`;
const getDeletedStorageKey = (username: string) => `portal_tasks_deleted_${username}`;

const getNoteTimestamp = (note: SyncedNote): number => {
  if (typeof note.updatedAt === 'number' && !Number.isNaN(note.updatedAt)) {
    return note.updatedAt;
  }
  const idNum = Number(note.id);
  return !Number.isNaN(idNum) && idNum > 1_000_000_000_000 ? idNum : 0;
};

export const loadLocalNotes = (username: string): SyncedNote[] => {
  try {
    const raw = localStorage.getItem(getNotesStorageKey(username));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const saveLocalNotes = (username: string, notes: SyncedNote[]): void => {
  try {
    localStorage.setItem(getNotesStorageKey(username), JSON.stringify(notes));
  } catch (err) {
    console.warn('Error saving local notes:', err);
  }
};

export const loadLocalDeletedIds = (username: string): Record<string, number> => {
  try {
    const raw = localStorage.getItem(getDeletedStorageKey(username));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

export const saveLocalDeletedIds = (username: string, deletedIds: Record<string, number>): void => {
  try {
    localStorage.setItem(getDeletedStorageKey(username), JSON.stringify(deletedIds));
  } catch (err) {
    console.warn('Error saving deleted note IDs:', err);
  }
};

const serializeNotesForCompare = (notes: SyncedNote[]): string =>
  JSON.stringify(
    notes.map((n) => ({
      id: n.id,
      title: n.title,
      description: n.description || '',
      priority: n.priority,
      completed: Boolean(n.completed),
      dateLabel: n.dateLabel || '',
      updatedAt: getNoteTimestamp(n),
    }))
  );

export const mergeNotesAndDeleted = (
  localNotes: SyncedNote[],
  remoteNotes: SyncedNote[],
  localDeleted: Record<string, number>,
  remoteDeleted: Record<string, number>
): {
  mergedNotes: SyncedNote[];
  mergedDeleted: Record<string, number>;
  localChanged: boolean;
  remoteChanged: boolean;
} => {
  const mergedDeleted: Record<string, number> = { ...localDeleted };
  for (const [id, ts] of Object.entries(remoteDeleted)) {
    if (typeof ts === 'number' && (!mergedDeleted[id] || ts > mergedDeleted[id])) {
      mergedDeleted[id] = ts;
    }
  }

  const noteMap = new Map<string, SyncedNote>();

  const consider = (note: SyncedNote, preferOnTie: boolean) => {
    if (!note || !note.id) return;
    const ts = getNoteTimestamp(note);
    const delTs = mergedDeleted[note.id];
    if (delTs && delTs >= ts) return;

    const existing = noteMap.get(note.id);
    if (!existing) {
      noteMap.set(note.id, { ...note, updatedAt: ts || Date.now() });
      return;
    }
    const existingTs = getNoteTimestamp(existing);
    if (ts > existingTs || (ts === existingTs && preferOnTie)) {
      noteMap.set(note.id, { ...note, updatedAt: ts || existingTs });
    }
  };

  localNotes.forEach((n) => consider(n, false));
  remoteNotes.forEach((n) => consider(n, true));

  const mergedNotes = Array.from(noteMap.values()).sort((a, b) => {
    const aId = Number(a.id);
    const bId = Number(b.id);
    if (!Number.isNaN(aId) && !Number.isNaN(bId) && aId !== bId) {
      return bId - aId;
    }
    return getNoteTimestamp(b) - getNoteTimestamp(a);
  });

  const mergedSerialized = serializeNotesForCompare(mergedNotes);
  const localChanged =
    mergedSerialized !== serializeNotesForCompare(localNotes) ||
    JSON.stringify(mergedDeleted) !== JSON.stringify(localDeleted);
  const remoteChanged =
    mergedSerialized !== serializeNotesForCompare(remoteNotes) ||
    JSON.stringify(mergedDeleted) !== JSON.stringify(remoteDeleted);

  return { mergedNotes, mergedDeleted, localChanged, remoteChanged };
};

export const pushNotesToFirebase = async (
  _username: string,
  _notes: SyncedNote[],
  _deletedIds?: Record<string, number>
): Promise<void> => {
  // Cloud notes sync disabled
};

export const saveNotesEverywhere = (
  username: string,
  notes: SyncedNote[],
  deletedNoteId?: string
): void => {
  if (!username) return;
  saveLocalNotes(username, notes);
  const deletedIds = loadLocalDeletedIds(username);
  if (deletedNoteId) {
    deletedIds[deletedNoteId] = Date.now();
    saveLocalDeletedIds(username, deletedIds);
  }
};

export const subscribeUserNotesSync = (
  _username: string,
  _onNotesUpdated: (notes: SyncedNote[]) => void
): (() => void) => {
  return () => {};
};
