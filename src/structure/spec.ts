import type { Column, Roof, RoofType, StructureSpec, Vec2 } from '../core/types';
import { uid } from '../core/geometry';

/**
 * Defaults follow common Maldivian practice for 1–2 storey RC-frame houses on coral sand:
 * 9"×9" pillars, 4'×4' pad footings about 3' 6" deep, 2' strip footings under walls,
 * a 9"×12" plinth beam and a 9" ring beam on top of the walls.
 */
export const DEFAULT_STRUCTURE: StructureSpec = {
  foundationDepth: 1.05,
  footingSize: 1.22,
  footingThickness: 0.3,
  stripWidth: 0.6,
  stripThickness: 0.2,
  foundationWall: true,
  plinthWidth: 0.23,
  plinthDepth: 0.3,
  plinthTop: 0,
  columnWidth: 0.23,
  columnDepth: 0.23,
  columnSpacing: 3.05,
  ringBeamDepth: 0.23,
  lintelDepth: 0.15,
  lintelBearing: 0.15,
  frameWidth: 0.075,
  slabThickness: 0.125,
  soilBearing: 100,
  concreteGrade: 25,
  liveLoad: 2,
  autoPillars: true,
  autoSize: true,
  autoStripWidth: 0,
  pillarExclusions: [],
};

export function normalizeStructure(raw: unknown): StructureSpec {
  const out: StructureSpec = { ...DEFAULT_STRUCTURE, pillarExclusions: [] };
  if (raw && typeof raw === 'object') {
    for (const k of Object.keys(DEFAULT_STRUCTURE) as (keyof StructureSpec)[]) {
      const v = (raw as Record<string, unknown>)[k];
      if (k === 'pillarExclusions') continue;
      if (typeof v === typeof DEFAULT_STRUCTURE[k] && (typeof v !== 'number' || Number.isFinite(v))) (out as unknown as Record<string, unknown>)[k] = v;
    }
    const ex = (raw as Record<string, unknown>).pillarExclusions;
    if (Array.isArray(ex)) out.pillarExclusions = ex.filter((e) => e && typeof e.levelId === 'string' && Number.isFinite(e.x) && Number.isFinite(e.y)).map((e) => ({ levelId: e.levelId, x: e.x, y: e.y }));
  }
  return out;
}

export function makeColumn(levelId: string, x: number, y: number, o: Partial<Column> = {}): Column {
  return { id: uid('col'), levelId, x, y, width: DEFAULT_STRUCTURE.columnWidth, depth: DEFAULT_STRUCTURE.columnDepth, rotation: 0, ...o };
}

export const ROOF_TYPES: Record<RoofType, { name: string; pitch: number }> = {
  hip: { name: 'Hip roof', pitch: 25 },
  gable: { name: 'Gable roof', pitch: 25 },
  shed: { name: 'Mono-pitch (lean-to)', pitch: 10 },
  flat: { name: 'Flat RC slab', pitch: 0 },
};

export const ROOF_COVERINGS = {
  sheet: { name: 'Roofing sheet', color: '#9a3b2e' },
  tile: { name: 'Clay roof tiles', color: '#b5562f' },
  concrete: { name: 'Concrete slab', color: '#b8b5ae' },
} as const;

export function makeRoof(levelId: string, points: Vec2[], type: RoofType = 'hip', o: Partial<Roof> = {}): Roof {
  const covering = type === 'flat' ? 'concrete' : 'sheet';
  return {
    id: uid('roof'),
    levelId,
    type,
    points: points.map((p) => ({ ...p })),
    pitch: ROOF_TYPES[type].pitch,
    overhang: type === 'flat' ? 0.3 : 0.6,
    ridge: 'auto',
    slope: 'down',
    thickness: type === 'flat' ? 0.125 : 0.1,
    raise: 0,
    parapet: type === 'flat' ? 0.9 : 0,
    covering,
    color: ROOF_COVERINGS[covering].color,
    ...o,
  };
}

export function normalizeColumns(raw: unknown): Column[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((c) => c && typeof c.id === 'string' && Number.isFinite(c.x) && Number.isFinite(c.y))
    .map((c) => ({ ...makeColumn(c.levelId, c.x, c.y), ...c, width: c.width > 0 ? c.width : DEFAULT_STRUCTURE.columnWidth, depth: c.depth > 0 ? c.depth : DEFAULT_STRUCTURE.columnDepth, rotation: Number.isFinite(c.rotation) ? c.rotation : 0 }));
}

export function normalizeRoofs(raw: unknown): Roof[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((r) => r && typeof r.id === 'string' && Array.isArray(r.points) && r.points.length >= 3)
    .map((r) => {
      const type: RoofType = ['flat', 'shed', 'gable', 'hip'].includes(r.type) ? r.type : 'hip';
      return { ...makeRoof(r.levelId, r.points, type), ...r, type };
    });
}
