import type { Column, Level, Project, Vec2, Wall } from '../core/types';
import { boundsOf, closestPointOnSegment, dist, pointInPolygon, wallLength, wallPointAt } from '../core/geometry';
import { WALL_MATERIALS } from '../core/materials';
import { columnsOnWall, isStructuralWall } from './graph';
import { roofBase, roofModel } from './roof';
import { ceilingWarnings } from '../ceiling/ceiling';

/**
 * Preliminary structural check (rule-of-thumb, BS 8110-style): a load takedown from the top
 * floor down, using tributary areas found by assigning every patch of slab to its nearest pillar.
 * It sizes pillars and pad footings, and flags long spans, wide panels and missing supports.
 * It is a planning aid only; a qualified structural engineer must design and sign off the frame.
 */

const CONCRETE = 24; // kN/m³
const FINISHES = 1.2; // kPa screed + tiles
const ROOF_LIGHT_DEAD = 0.5; // kPa sheet + purlins + truss
const ROOF_LIGHT_LIVE = 0.75;
const ROOF_SLAB_LIVE = 1.5;
const FY = 460; // MPa, high-yield bar
const STEEL_RATIO = 0.01;
const SAMPLE = 0.3;
const MAX_BEAM_SPAN = 4.0;
const MAX_PANEL = 3.6;

export const COLUMN_SIZES: [number, number][] = [
  [0.23, 0.23],
  [0.23, 0.3],
  [0.3, 0.3],
  [0.3, 0.38],
  [0.38, 0.38],
  [0.45, 0.45],
  [0.53, 0.53],
];

export interface ColumnResult {
  id: string;
  levelId: string;
  /** Floor area carried directly (m²). */
  tributary: number;
  /** Working load (dead + live), kN. */
  service: number;
  /** Factored load 1.4D + 1.6L, kN. */
  ultimate: number;
  capacity: number;
  utilisation: number;
  suggested: [number, number];
  /** Suggested pad footing side (ground floor only). */
  footing?: number;
  footingThickness?: number;
}

export interface StructWarning {
  severity: 'error' | 'warn' | 'info';
  levelId: string;
  at?: Vec2;
  text: string;
}

export interface Analysis {
  storeys: number;
  columns: Map<string, ColumnResult>;
  warnings: StructWarning[];
  /** Suggested uniform pillar size per level. */
  columnSize: Record<string, [number, number]>;
  ringBeamDepth: number;
  slabThickness: number;
  stripWidth: number;
  footingSize: number;
  footingThickness: number;
  maxLoad: number;
  maxSpan: number;
}

/** Short span of a slab panel: twice the largest inscribed distance (handles L-shaped rooms). */
function slabSpan(poly: Vec2[]): number {
  const n = poly.length;
  let best = 0;
  const b = boundsOf(poly);
  const step = Math.max(0.1, Math.min(b.maxX - b.minX, b.maxY - b.minY) / 30);
  for (let x = b.minX + step / 2; x < b.maxX; x += step)
    for (let y = b.minY + step / 2; y < b.maxY; y += step) {
      const q = { x, y };
      if (!pointInPolygon(q, poly)) continue;
      let d = Infinity;
      for (let i = 0; i < n; i++) d = Math.min(d, closestPointOnSegment(q, poly[i], poly[(i + 1) % n]).d);
      best = Math.max(best, d);
    }
  return best * 2;
}

const roundUp = (v: number, step: number) => Math.round(Math.ceil(v / step - 1e-9) * step * 1000) / 1000;

/** Axial capacity of a short braced column, kN. */
export function columnCapacity(w: number, d: number, fcu: number): number {
  const ac = w * d * 1e6; // mm²
  return (0.35 * fcu * ac * (1 - STEEL_RATIO) + 0.67 * FY * ac * STEEL_RATIO) / 1000;
}

function minSizeForStoreys(k: number): [number, number] {
  if (k >= 5) return [0.38, 0.38];
  if (k === 4) return [0.3, 0.3];
  if (k === 3) return [0.23, 0.3];
  return [0.23, 0.23];
}

const isRoofLevel = (l: Level) => /roof/i.test(l.name);

/** Self weight of a wall per metre run, kN/m. */
function wallLineLoad(w: Wall): number {
  const h = (w.height + w.heightEnd) / 2;
  const kind = WALL_MATERIALS[w.material]?.estimate;
  const perM2 = kind === 'concrete' ? CONCRETE * w.thickness : kind === 'brick' ? 19 * w.thickness + 0.5 : kind === 'coral' ? 20 * w.thickness + 0.5 : 15 * w.thickness + 0.4;
  return perM2 * h;
}

function samplesIn(poly: Vec2[]): Vec2[] {
  const b = boundsOf(poly);
  const out: Vec2[] = [];
  for (let x = b.minX + SAMPLE / 2; x < b.maxX; x += SAMPLE) for (let y = b.minY + SAMPLE / 2; y < b.maxY; y += SAMPLE) if (pointInPolygon({ x, y }, poly)) out.push({ x, y });
  return out;
}

function nearest(cols: Column[], p: Vec2): Column | null {
  let best: Column | null = null;
  let bd = Infinity;
  for (const c of cols) {
    const d = (c.x - p.x) ** 2 + (c.y - p.y) ** 2;
    if (d < bd) {
      bd = d;
      best = c;
    }
  }
  return best;
}

export function analyzeStructure(p: Project): Analysis {
  const spec = p.structure;
  const levels = [...p.levels].sort((a, b) => b.elevation - a.elevation); // top first
  const ground = levels[levels.length - 1];
  const storeys = p.levels.filter((l) => !isRoofLevel(l)).length;
  const warnings: StructWarning[] = [];
  const results = new Map<string, ColumnResult>();
  const dead = new Map<string, number>();
  const live = new Map<string, number>();
  const trib = new Map<string, number>();
  const addLoad = (c: Column, d: number, l: number, area = 0) => {
    dead.set(c.id, (dead.get(c.id) ?? 0) + d);
    live.set(c.id, (live.get(c.id) ?? 0) + l);
    if (area) trib.set(c.id, (trib.get(c.id) ?? 0) + area);
  };
  const colsOn = (id: string) => p.columns.filter((c) => c.levelId === id);
  let wallBearingLoad = 0; // slab loads with no pillars to go to (load-bearing walls on the ground floor)
  const slabT = spec.slabThickness;

  levels.forEach((L, li) => {
    const cols = colsOn(L.id);
    const above = levels[li - 1];
    // --- slab / roof over this level
    const patches: { poly: Vec2[]; d: number; l: number }[] = [];
    if (above) {
      const roofSlab = isRoofLevel(above);
      for (const r of p.rooms.filter((x) => x.levelId === above.id && x.points.length >= 3))
        patches.push({ poly: r.points, d: slabT * CONCRETE + FINISHES, l: roofSlab ? ROOF_SLAB_LIVE : spec.liveLoad });
    }
    for (const rf of p.roofs.filter((x) => x.levelId === L.id)) {
      const m = roofModel(roofBase(p, rf), rf);
      if (rf.type === 'flat') patches.push({ poly: m.eave, d: rf.thickness * CONCRETE + FINISHES, l: ROOF_SLAB_LIVE });
      else patches.push({ poly: m.eave, d: ROOF_LIGHT_DEAD / Math.cos(Math.atan(m.tan)), l: ROOF_LIGHT_LIVE });
    }
    if (!above && !p.roofs.some((x) => x.levelId === L.id))
      for (const r of p.rooms.filter((x) => x.levelId === L.id && x.points.length >= 3)) patches.push({ poly: r.points, d: ROOF_LIGHT_DEAD, l: ROOF_LIGHT_LIVE });

    const a = SAMPLE * SAMPLE;
    for (const pt of patches) {
      for (const s of samplesIn(pt.poly)) {
        const c = nearest(cols, s);
        if (c) addLoad(c, pt.d * a, pt.l * a, a);
        else if (L.id === ground.id) wallBearingLoad += (pt.d + pt.l) * a;
        else wallBearingLoad += (pt.d + pt.l) * a; // carried down by walls
      }
    }
    // --- walls standing on the slab over this level
    if (above && cols.length) {
      for (const w of p.walls.filter((x) => x.levelId === above.id && isStructuralWall(x))) {
        const len = wallLength(w);
        const n = Math.max(1, Math.round(len / SAMPLE));
        const q = (wallLineLoad(w) * len) / n;
        for (let i = 0; i < n; i++) {
          const c = nearest(cols, wallPointAt(w, (i + 0.5) / n));
          if (c) addLoad(c, q, 0);
        }
      }
    }
    // --- pillars above bear on these
    if (above) {
      for (const up of colsOn(above.id)) {
        const c = nearest(cols, up);
        const r = results.get(up.id);
        if (!c || !r) {
          warnings.push({ severity: 'error', levelId: above.id, at: { x: up.x, y: up.y }, text: `A pillar on ${above.name} has no pillar under it on ${L.name}.` });
          continue;
        }
        if (dist(c, up) > 0.3) warnings.push({ severity: 'warn', levelId: above.id, at: { x: up.x, y: up.y }, text: `Pillar on ${above.name} is ${Math.round(dist(c, up) * 100)} cm off the pillar below. It needs a transfer beam, or line them up.` });
        addLoad(c, r.service - (live.get(up.id) ?? 0), live.get(up.id) ?? 0);
      }
    }
    // --- self weight and results
    const storeysAbove = levels.slice(0, li + 1).filter((x) => !isRoofLevel(x)).length;
    for (const c of cols) {
      addLoad(c, CONCRETE * c.width * c.depth * L.height, 0);
      const D = dead.get(c.id) ?? 0;
      const Lv = live.get(c.id) ?? 0;
      const service = D + Lv;
      const ultimate = 1.4 * D + 1.6 * Lv;
      const capacity = columnCapacity(c.width, c.depth, spec.concreteGrade);
      const minS = minSizeForStoreys(storeysAbove);
      const suggested = COLUMN_SIZES.find(([w, d]) => w >= minS[0] - 1e-6 && d >= minS[1] - 1e-6 && columnCapacity(w, d, spec.concreteGrade) >= ultimate) ?? COLUMN_SIZES[COLUMN_SIZES.length - 1];
      const r: ColumnResult = { id: c.id, levelId: L.id, tributary: trib.get(c.id) ?? 0, service, ultimate, capacity, utilisation: ultimate / capacity, suggested };
      if (L.id === ground.id) {
        const side = Math.max(0.9, roundUp(Math.sqrt((service * 1.1) / spec.soilBearing), 0.075));
        r.footing = side;
        r.footingThickness = Math.max(0.3, roundUp(((side - Math.min(c.width, c.depth)) / 2) * 0.45, 0.05));
        const have = c.footing ?? spec.footingSize;
        const pressure = (service * 1.1) / (have * have);
        if (pressure > spec.soilBearing * 1.02)
          warnings.push({ severity: 'error', levelId: L.id, at: { x: c.x, y: c.y }, text: `Footing too small: ${cm(have)} cm square puts ${Math.round(pressure)} kPa on soil rated ${spec.soilBearing} kPa. Make it at least ${cm(side)} cm square.` });
      }
      results.set(c.id, r);
      if (r.utilisation > 1) warnings.push({ severity: 'error', levelId: L.id, at: { x: c.x, y: c.y }, text: `Pillar overloaded: ${Math.round(ultimate)} kN on a ${cm(c.width)}×${cm(c.depth)} cm section (holds about ${Math.round(capacity)} kN). Use ${cm(suggested[0])}×${cm(suggested[1])} cm.` });
      if (L.height / Math.min(c.width, c.depth) > 15) warnings.push({ severity: 'warn', levelId: L.id, at: { x: c.x, y: c.y }, text: `Pillar is slender (storey height ${L.height.toFixed(1)} m vs ${cm(Math.min(c.width, c.depth))} cm). Make it at least ${cm(roundUp(L.height / 15, 0.025))} cm thick.` });
    }

    // --- spans along walls
    if (cols.length) {
      for (const w of p.walls.filter((x) => x.levelId === L.id && isStructuralWall(x, false))) {
        const len = wallLength(w);
        const st = columnsOnWall(w, cols);
        const stations = [0, ...st, len].sort((x, y) => x - y);
        for (let i = 1; i < stations.length; i++) {
          const gap = stations[i] - stations[i - 1];
          const mid = wallPointAt(w, (stations[i] + stations[i - 1]) / 2 / len);
          if (gap > MAX_BEAM_SPAN) warnings.push({ severity: 'warn', levelId: L.id, at: mid, text: `${gap.toFixed(1)} m between pillars on this wall. Add a pillar, or make the beam at least ${cm(Math.max(0.23, roundUp(gap / 12, 0.075)))} cm deep.` });
          else if (gap > MAX_PANEL && w.height > 2.4) warnings.push({ severity: 'info', levelId: L.id, at: mid, text: `${gap.toFixed(1)} m wall panel between pillars. Panels over ${MAX_PANEL} m need a stiffener pillar.` });
        }
      }
    }
    // --- wall slenderness and wide openings
    for (const w of p.walls.filter((x) => x.levelId === L.id && isStructuralWall(x))) {
      const h = Math.max(w.height, w.heightEnd);
      if (h / w.thickness > 27) warnings.push({ severity: 'warn', levelId: L.id, at: wallPointAt(w, 0.5), text: `Wall too slender: ${h.toFixed(1)} m high and only ${cm(w.thickness)} cm thick. Use a thicker wall, or add a tie beam halfway up.` });
    }
    for (const o of p.openings) {
      const w = p.walls.find((x) => x.id === o.wallId && x.levelId === L.id);
      if (w && o.width > 2.4) warnings.push({ severity: 'info', levelId: L.id, at: wallPointAt(w, o.t), text: `${o.width.toFixed(1)} m wide opening. It needs a designed beam about ${cm(roundUp(o.width / 10, 0.025))} cm deep, not a standard lintel.` });
    }
    // --- suspended slab spans (floors above the ground)
    if (L.id !== ground.id) {
      for (const r of p.rooms.filter((x) => x.levelId === L.id && x.points.length >= 3)) {
        const b = boundsOf(r.points);
        const short = slabSpan(r.points);
        if (short > 4.5) warnings.push({ severity: 'warn', levelId: L.id, at: { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 }, text: `${r.name} slab spans ${short.toFixed(1)} m. Add a beam across it, or use a ${cm(roundUp(short / 28, 0.025))} cm slab.` });
      }
    }
    if (!cols.length && p.walls.some((w) => w.levelId === L.id) && !isRoofLevel(L))
      warnings.push({ severity: storeys > 1 ? 'warn' : 'info', levelId: L.id, text: `No pillars on ${L.name}, so the walls carry everything (load-bearing). Turn on "Automatic pillars" or press "Re-place" for an RC frame${storeys > 1 ? ', which is the usual choice for more than one storey' : ''}.` });
  });

  // --- ground floor: footings
  const gcols = colsOn(ground.id);
  let footingSize = 0;
  let footingThickness = 0.3;
  for (const c of gcols) {
    const r = results.get(c.id);
    if (!r?.footing) continue;
    footingSize = Math.max(footingSize, r.footing);
    footingThickness = Math.max(footingThickness, r.footingThickness ?? 0.3);
  }
  for (let i = 0; i < gcols.length; i++)
    for (let j = i + 1; j < gcols.length; j++) {
      const a = gcols[i];
      const b = gcols[j];
      const sa = a.footing ?? results.get(a.id)?.footing ?? spec.footingSize;
      const sb = b.footing ?? results.get(b.id)?.footing ?? spec.footingSize;
      if (Math.abs(a.x - b.x) < (sa + sb) / 2 - 0.05 && Math.abs(a.y - b.y) < (sa + sb) / 2 - 0.05)
        warnings.push({ severity: 'info', levelId: ground.id, at: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, text: 'Two footings overlap here. Join them into one combined footing.' });
    }
  // strip footing width from wall line loads (+ slab loads when the walls are load-bearing)
  const gWalls = p.walls.filter((w) => w.levelId === ground.id && isStructuralWall(w));
  const gLen = gWalls.reduce((s, w) => s + wallLength(w), 0);
  let maxLine = 0;
  for (const w of gWalls) maxLine = Math.max(maxLine, wallLineLoad(w) + spec.plinthWidth * spec.plinthDepth * CONCRETE);
  if (gLen > 0) maxLine += wallBearingLoad / gLen;
  const stripWidth = Math.max(0.45, roundUp((maxLine * 1.1) / spec.soilBearing, 0.075));
  const stripInUse = spec.autoSize ? Math.max(spec.stripWidth, spec.autoStripWidth || 0) : spec.stripWidth;
  if (gWalls.length && stripInUse < stripWidth - 0.01)
    warnings.push({ severity: 'warn', levelId: ground.id, text: `Strip footings are ${cm(stripInUse)} cm wide but the walls need about ${cm(stripWidth)} cm on this soil.` });

  const columnSize: Record<string, [number, number]> = {};
  let maxLoad = 0;
  for (const r of results.values()) {
    maxLoad = Math.max(maxLoad, r.service);
    const cur = columnSize[r.levelId];
    if (!cur || r.suggested[0] * r.suggested[1] > cur[0] * cur[1]) columnSize[r.levelId] = r.suggested;
  }
  let maxSpan = 0;
  for (const L of levels) {
    const cols = colsOn(L.id);
    if (!cols.length) continue;
    for (const w of p.walls.filter((x) => x.levelId === L.id && isStructuralWall(x, false))) {
      const len = wallLength(w);
      const st = [0, ...columnsOnWall(w, cols), len].sort((x, y) => x - y);
      for (let i = 1; i < st.length; i++) maxSpan = Math.min(MAX_BEAM_SPAN * 1.5, Math.max(maxSpan, st[i] - st[i - 1]));
    }
  }
  let slab = 0.125;
  for (const L of levels)
    if (L.id !== ground.id)
      for (const r of p.rooms.filter((x) => x.levelId === L.id && x.points.length >= 3)) {
        slab = Math.max(slab, roundUp(slabSpan(r.points) / 28, 0.025));
      }

  warnings.push(...ceilingWarnings(p));

  return {
    storeys,
    columns: results,
    warnings,
    columnSize,
    ringBeamDepth: Math.max(0.23, roundUp(maxSpan / 15, 0.075)),
    slabThickness: Math.min(0.2, slab),
    stripWidth,
    footingSize: footingSize || p.structure.footingSize,
    footingThickness,
    maxLoad,
    maxSpan,
  };
}

const cm = (m: number) => Math.round(m * 100);

/** Writes the suggested sizes into the project (pillars per level, footings, beams, slab, strips). */
export function applySuggestions(p: Project, a: Analysis) {
  for (const c of p.columns) {
    const s = a.columnSize[c.levelId];
    if (s) {
      // keep the long side along the wall the pillar was drawn on
      const swap = c.width < c.depth;
      c.width = swap ? s[0] : s[1];
      c.depth = swap ? s[1] : s[0];
    }
    const r = a.columns.get(c.id);
    if (r?.footing) c.footing = r.footing;
  }
  p.structure.ringBeamDepth = a.ringBeamDepth;
  p.structure.slabThickness = a.slabThickness;
  p.structure.stripWidth = a.stripWidth;
  p.structure.footingSize = a.footingSize;
  p.structure.footingThickness = a.footingThickness;
  const ground = [...p.levels].sort((x, y) => x.elevation - y.elevation)[0];
  const gs = a.columnSize[ground?.id ?? ''];
  if (gs) {
    p.structure.columnWidth = gs[0];
    p.structure.columnDepth = gs[1];
  }
  p.structure.plinthWidth = Math.max(p.structure.plinthWidth, gs?.[0] ?? 0.23);
}

/**
 * Automatic sizing: footings under every pillar (unless set by hand), the strip footing width,
 * and the section of automatic pillars, all from the load takedown. The project's sizes are minimums.
 * Returns true if anything changed.
 */
export function applyAutoSizing(p: Project, a: Analysis): boolean {
  const spec = p.structure;
  let changed = false;
  const set = <T extends object, K extends keyof T>(o: T, k: K, v: T[K]) => {
    if (o[k] !== v) {
      o[k] = v;
      changed = true;
    }
  };
  for (const c of p.columns) {
    const r = a.columns.get(c.id);
    if (!r) continue;
    if (!c.sizeCustom) {
      const need = r.suggested;
      const lo = Math.max(Math.min(spec.columnWidth, spec.columnDepth), need[0]);
      const hi = Math.max(Math.max(spec.columnWidth, spec.columnDepth), need[1]);
      const wide = spec.columnWidth >= spec.columnDepth;
      set(c, 'width', wide ? hi : lo);
      set(c, 'depth', wide ? lo : hi);
    }
    if (r.footing && !c.footingCustom) {
      set(c, 'footing', Math.max(spec.footingSize, r.footing));
      set(c, 'footingThickness', Math.max(spec.footingThickness, r.footingThickness ?? 0.3));
    }
  }
  set(spec, 'autoStripWidth', a.stripWidth);
  return changed;
}
