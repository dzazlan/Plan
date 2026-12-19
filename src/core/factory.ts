import { uid } from './geometry';
import { catalogEntry } from './catalog';
import type { Item, Level, Opening, OpeningKind, Project, Room, Vec2, Wall } from './types';
import { WALL_MATERIALS } from './materials';
import { normalizeCeilingPartial } from '../ceiling/ceiling';
import { DEFAULT_STRUCTURE, normalizeColumns, normalizeRoofs, normalizeStructure } from '../structure/spec';

export const OPENING_DEFAULTS: Record<OpeningKind, { name: string; width: number; height: number; sill: number }> = {
  'door-single': { name: 'Single door', width: 0.9, height: 2.1, sill: 0 },
  'door-double': { name: 'Double door', width: 1.6, height: 2.1, sill: 0 },
  'door-sliding': { name: 'Sliding door', width: 1.8, height: 2.1, sill: 0 },
  'door-glass': { name: 'Glass door', width: 1.0, height: 2.2, sill: 0 },
  window: { name: 'Casement window', width: 1.2, height: 1.2, sill: 0.9 },
  'window-wide': { name: 'Wide window', width: 2.4, height: 1.4, sill: 0.8 },
  'window-fixed': { name: 'Fixed glass panel', width: 1.5, height: 2.0, sill: 0.3 },
  opening: { name: 'Open archway', width: 1.2, height: 2.2, sill: 0 },
};

export const isDoor = (k: OpeningKind) => k.startsWith('door') || k === 'opening';

export function makeLevel(name: string, elevation: number, height = 3): Level {
  return { id: uid('lvl'), name, elevation, height, visible: true };
}

export function makeWall(levelId: string, a: Vec2, b: Vec2, o: Partial<Wall> = {}): Wall {
  const material = o.material ?? 'plaster';
  const height = o.height ?? 3;
  return {
    id: uid('wall'),
    levelId,
    a: { ...a },
    b: { ...b },
    bulge: 0,
    thickness: 0.15,
    height,
    heightEnd: o.heightEnd ?? height,
    material,
    color: WALL_MATERIALS[material].color,
    ...o,
  };
}

export function makeOpening(wallId: string, kind: OpeningKind, t: number, o: Partial<Opening> = {}): Opening {
  const d = OPENING_DEFAULTS[kind];
  return { id: uid('open'), wallId, kind, t, width: d.width, height: d.height, sill: d.sill, flip: false, ...o };
}

export function makeRoom(levelId: string, points: Vec2[], o: Partial<Room> = {}): Room {
  return {
    id: uid('room'),
    levelId,
    name: 'Room',
    points: points.map((p) => ({ ...p })),
    floor: 'tile-white',
    floorColor: '#eceae4',
    ceilingColor: '#fbfbf9',
    showCeiling: true,
    ...o,
  };
}

export function makeItem(levelId: string, catalogId: string, x: number, y: number, o: Partial<Item> = {}): Item {
  const c = catalogEntry(catalogId);
  return {
    id: uid('item'),
    levelId,
    catalogId,
    x,
    y,
    rotation: 0,
    width: c.width,
    depth: c.depth,
    height: c.height,
    elevation: c.elevation ?? 0,
    color: c.color,
    ...o,
  };
}

/** Four walls + a room for a rectangle with the given corners (inner wall centre lines). */
export function rectWalls(levelId: string, x0: number, y0: number, x1: number, y1: number, o: Partial<Wall> = {}): Wall[] {
  const p = [
    { x: x0, y: y0 },
    { x: x1, y: y0 },
    { x: x1, y: y1 },
    { x: x0, y: y1 },
  ];
  return p.map((a, i) => makeWall(levelId, a, p[(i + 1) % 4], o));
}

export function emptyProject(name = 'Untitled plan'): Project {
  const ground = makeLevel('Ground floor', 0, 3);
  return {
    version: 1,
    name,
    levels: [ground],
    walls: [],
    openings: [],
    rooms: [],
    items: [],
    plants: [],
    terrain: [],
    dimensions: [],
    labels: [],
    mep: [],
    columns: [],
    roofs: [],
    structure: { ...DEFAULT_STRUCTURE, pillarExclusions: [] },
    site: { lat: 4.1755, lng: 73.5093, northAngle: 0, plot: [], setback: 1.5, ground: 'sand' },
  };
}

/** Fills in missing fields of a project loaded from older or hand-edited JSON. */
export function normalizeProject(raw: unknown): Project {
  const base = emptyProject();
  const p = (raw ?? {}) as Partial<Project>;
  const levels = Array.isArray(p.levels) && p.levels.length ? p.levels : base.levels;
  return {
    version: 1,
    name: typeof p.name === 'string' ? p.name : base.name,
    levels: levels.map((l) => ({ ...makeLevel('Level', 0), ...l, ceiling: normalizeCeilingPartial(l.ceiling) })),
    walls: (p.walls ?? []).map((w) => ({ ...makeWall(w.levelId, w.a, w.b), ...w, heightEnd: w.heightEnd ?? w.height ?? 3, bulge: w.bulge ?? 0 })),
    openings: (p.openings ?? []).map((o) => ({ ...makeOpening(o.wallId, o.kind ?? 'door-single', o.t ?? 0.5), ...o })),
    rooms: (p.rooms ?? []).map((r) => ({ ...makeRoom(r.levelId, r.points ?? []), ...r, ceiling: normalizeCeilingPartial(r.ceiling) })),
    items: (p.items ?? []).map((i) => ({ ...makeItem(i.levelId, i.catalogId, i.x, i.y), ...i })),
    plants: p.plants ?? [],
    terrain: p.terrain ?? [],
    dimensions: p.dimensions ?? [],
    labels: p.labels ?? [],
    mep: Array.isArray(p.mep) ? p.mep.filter((r) => r && Array.isArray(r.points) && r.points.length >= 2).map((r) => ({ ...r, kind: (['power', 'lighting', 'cold', 'hot', 'drain', 'vent', 'data', 'fiber'] as const).includes(r.kind) ? r.kind : 'power' })) : [],
    labour: Array.isArray(p.labour)
      ? p.labour
          .filter((r) => r && typeof r.id === 'string')
          .map((r) => ({
            id: r.id,
            trade: r.trade ?? 'custom',
            name: typeof r.name === 'string' ? r.name : 'Worker',
            workers: Number.isFinite(r.workers) ? Math.max(0, r.workers) : 1,
            rate: Number.isFinite(r.rate) ? Math.max(0, r.rate) : 0,
            per: r.per === 'hour' ? ('hour' as const) : ('day' as const),
            hoursPerDay: Number.isFinite(r.hoursPerDay) ? r.hoursPerDay : 8,
            days: typeof r.days === 'number' && Number.isFinite(r.days) ? r.days : null,
          }))
      : undefined,
    columns: normalizeColumns(p.columns),
    energy: p.energy,
    roofs: normalizeRoofs(p.roofs),
    structure: normalizeStructure(p.structure),
    site: { ...base.site, ...(p.site ?? {}) },
  };
}
