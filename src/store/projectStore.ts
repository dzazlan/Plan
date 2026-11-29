import { create } from 'zustand';
import type { Project } from '../core/types';
import { emptyProject, normalizeProject as baseNormalize } from '../core/factory';
import { pillarSignature, syncAutoColumns } from '../structure/sync';

/** Normalizes a loaded project and fills in automatic pillars (older plans had none). */
function normalizeProject(raw: unknown): Project {
  const p = baseNormalize(raw);
  syncAutoColumns(p);
  return p;
}

const AUTOSAVE_KEY = 'fps.project.v1';
const HISTORY_LIMIT = 150;

interface ProjectState {
  project: Project;
  past: Project[];
  future: Project[];
  /** Increments whenever a whole project is loaded (templates, files) so views can re-frame. */
  loadId: number;
  /** Applies a mutation to a deep copy of the project. `record: false` skips the history (used while dragging). */
  mutate: (fn: (draft: Project) => void, opts?: { record?: boolean }) => void;
  /** Pushes the current state onto the undo stack (call once at the start of a drag). */
  checkpoint: () => void;
  undo: () => void;
  redo: () => void;
  load: (p: Project) => void;
}

function loadInitial(): Project {
  try {
    const raw = localStorage.getItem(AUTOSAVE_KEY);
    if (raw) return normalizeProject(JSON.parse(raw));
  } catch {
    /* corrupted or unavailable storage: start fresh */
  }
  return emptyProject();
}

export const useProject = create<ProjectState>((set, get) => ({
  project: loadInitial(),
  past: [],
  future: [],
  loadId: 0,
  mutate: (fn, opts) => {
    const record = opts?.record ?? true;
    const cur = get().project;
    const draft = structuredClone(cur);
    fn(draft);
    if (draft.structure.autoPillars && pillarSignature(draft) !== pillarSignature(cur))
      syncAutoColumns(draft, [cur.structure.columnWidth, cur.structure.columnDepth]);
    if (record) {
      set({ project: draft, past: [...get().past.slice(-HISTORY_LIMIT + 1), cur], future: [] });
    } else set({ project: draft });
  },
  checkpoint: () => {
    const cur = get().project;
    set({ past: [...get().past.slice(-HISTORY_LIMIT + 1), cur], future: [] });
  },
  undo: () => {
    const { past, project, future } = get();
    if (!past.length) return;
    set({ project: past[past.length - 1], past: past.slice(0, -1), future: [project, ...future] });
  },
  redo: () => {
    const { past, project, future } = get();
    if (!future.length) return;
    set({ project: future[0], past: [...past, project], future: future.slice(1) });
  },
  load: (p) => set({ project: normalizeProject(p), past: [], future: [], loadId: get().loadId + 1 }),
}));

let saveTimer: number | undefined;
useProject.subscribe((s, prev) => {
  if (s.project === prev.project) return;
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    try {
      localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(s.project));
      lastSaved = Date.now();
      savedListeners.forEach((l) => l(lastSaved));
    } catch {
      /* quota exceeded: keep working in memory */
    }
  }, 600);
});

let lastSaved = 0;
const savedListeners = new Set<(t: number) => void>();
export function onAutosave(cb: (t: number) => void) {
  savedListeners.add(cb);
  return () => savedListeners.delete(cb);
}

export const getProject = () => useProject.getState().project;
export const mutate = (fn: (draft: Project) => void, opts?: { record?: boolean }) => useProject.getState().mutate(fn, opts);
