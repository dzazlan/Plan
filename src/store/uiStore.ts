import { create } from 'zustand';
import type { Phase } from '../structure/elements';
import type { Currency, MepKind, OpeningKind, PlantSpecies, Selection, TerrainKind, UnitSystem, Vec2 } from '../core/types';

export type Tool =
  | 'marquee'
  | 'select'
  | 'pan'
  | 'wall'
  | 'arc'
  | 'rect'
  | 'room'
  | 'opening'
  | 'item'
  | 'dimension'
  | 'label'
  | 'measure'
  | 'plant'
  | 'terrain'
  | 'erase-terrain'
  | 'mep'
  | 'column';

export type ViewMode = '2d' | '3d' | 'split' | 'map';
export type SidebarTab = 'guide' | 'solar' | 'build' | 'structure' | 'furnish' | 'services' | 'garden' | 'map' | 'scan' | 'estimate';
export type CameraMode = 'orbit' | 'walk';

export interface TraceOverlay {
  dataUrl: string;
  widthPx: number;
  heightPx: number;
  /** metres per image pixel */
  scale: number;
  x: number;
  y: number;
  opacity: number;
  visible: boolean;
}

interface UIState {
  tool: Tool;
  placeOpening: OpeningKind;
  placeCatalogId: string;
  placeModelId?: string;
  placePlant: PlantSpecies;
  mepKind: MepKind;
  terrainKind: TerrainKind;
  brushRadius: number;
  selection: Selection | null;
  /** Extra items picked with Shift-click, for grouping. */
  wifiBand: '2.4'|'5';
  wifiMode: 'single'|'all'|'off';
  multi: string[];
  activeLevelId: string;
  view: ViewMode;
  sidebarTab: SidebarTab;
  sidebarOpen: boolean;
  cameraMode: CameraMode;
  eyeHeight: number;
  showHelp: boolean;
  showSettings: boolean;
  showTemplates: boolean;
  showExport: boolean;
  dragging: boolean;
  cursor: Vec2 | null;
  overlay: TraceOverlay | null;
  measure3d: boolean;
  recording: boolean;
  toast: string | null;
  /** Construction phase shown in 2D and 3D. */
  phase: Phase;
  /** See-through ground in 3D (always on in the foundation and pillar phases). */
  xrayGround: boolean;
  showRoofs: boolean;
  set: (p: Partial<UIState>) => void;
  setTool: (t: Tool) => void;
  select: (s: Selection | null) => void;
  notify: (msg: string) => void;
}

let toastTimer: number | undefined;

export const useUI = create<UIState>((set, get) => ({
  tool: 'select',
  placeOpening: 'door-single',
  placeCatalogId: 'sofa-classic-3',
  placePlant: 'coconut',
  mepKind: 'power',
  terrainKind: 'grass',
  brushRadius: 1,
  selection: null,
  wifiBand:'5', wifiMode:'single',
  multi: [],
  activeLevelId: '',
  view: '2d',
  sidebarTab: 'build',
  sidebarOpen: true,
  cameraMode: 'orbit',
  eyeHeight: 1.6,
  showHelp: false,
  showSettings: false,
  showTemplates: false,
  showExport: false,
  dragging: false,
  cursor: null,
  overlay: null,
  measure3d: false,
  recording: false,
  toast: null,
  phase: 'all',
  xrayGround: false,
  showRoofs: true,
  set: (p) => set('selection' in p || 'activeLevelId' in p ? {multi:[], ...p} : p),
  setTool: (tool) => set({ tool, selection: tool === 'select' ? get().selection : null, multi: [] }),
  select: (selection) => set({ selection, multi: [] }),
  notify: (toast) => {
    window.clearTimeout(toastTimer);
    set({ toast });
    toastTimer = window.setTimeout(() => set({ toast: null }), 2600);
  },
}));

// ---------------------------------------------------------------------------
// Persisted user settings

export interface Settings {
  units: UnitSystem;
  currency: Currency;
  usdRate: number;
  theme: 'light' | 'dark';
  gridSize: number;
  snapGrid: boolean;
  snapAngle: boolean;
  showDimensions: boolean;
  showGhost: boolean;
  showClearance: boolean;
  showElectrical: boolean;
  showPlumbing: boolean;
  showNetwork: boolean;
  mapProvider: 'esri' | 'google';
  googleKey: string;
  month: number;
  day: number;
  hour: number;
  shadows: boolean;
  defaultWallThickness: number;
  defaultWallHeight: number;
  contingency: number;
}

const SETTINGS_KEY = 'fps.settings.v1';

const DEFAULT_SETTINGS: Settings = {
  units: 'hybrid',
  currency: 'MVR',
  usdRate: 15.42,
  theme: window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
  gridSize: 0.1524,
  snapGrid: true,
  snapAngle: true,
  showDimensions: true,
  showGhost: true,
  showClearance: false,
  showElectrical: true,
  showPlumbing: true,
  showNetwork: true,
  mapProvider: 'esri',
  googleKey: '',
  month: 3,
  day: 21,
  hour: 14,
  shadows: true,
  defaultWallThickness: 0.15,
  defaultWallHeight: 3,
  contingency: 10,
};

function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    /* ignore */
  }
  return DEFAULT_SETTINGS;
}

interface SettingsState extends Settings {
  update: (p: Partial<Settings>) => void;
}

export const useSettings = create<SettingsState>((set, get) => ({
  ...loadSettings(),
  update: (p) => {
    set(p);
    const { update: _u, ...rest } = get();
    void _u;
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(rest));
    } catch {
      /* ignore */
    }
  },
}));
