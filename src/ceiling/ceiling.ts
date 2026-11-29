import type { CeilingFinish, CeilingSpec, Level, Project, Room, TimberSize, Vec2 } from '../core/types';
import { boundsOf, polygonArea, polygonCentroid, polygonPerimeter } from '../core/geometry';
import { FOOT, INCH, formatFeetInches } from '../core/units';
import type { StructWarning } from '../structure/analysis';

/**
 * Ceilings the way they are usually built in the Maldives: a grid of pine timber (2″ × 2″ is the
 * common choice) fixed at ceiling height, with main joists bearing on the walls or hung from the roof
 * structure, cross battens between them, and either PVC panels or gypsum board / drywall screwed on
 * underneath with the joints taped and plastered.
 *
 * Settings resolve in three layers: built-in defaults, then the floor's settings (Level.ceiling),
 * then the room's own overrides (Room.ceiling). The ceiling colour lives on the room (Room.ceilingColor).
 */

export const DEFAULT_CEILING: CeilingSpec = {
  height: 0,
  finish: 'gypsum',
  joist: '2x2',
  batten: '2x2',
  joistSpacing: 2 * FOOT,
  battenSpacing: 2 * FOOT,
  direction: 'auto',
  hangers: true,
  hangerSpacing: 4 * FOOT,
};

/** Sawn pine sections as sold (nominal inches) with their dressed sizes in metres. */
export const TIMBER: Record<TimberSize, { name: string; b: number; d: number; priceId: string }> = {
  '2x2': { name: '2″ × 2″ pine', b: 0.045, d: 0.045, priceId: 'pine-2x2' },
  '2x3': { name: '2″ × 3″ pine', b: 0.045, d: 0.07, priceId: 'pine-2x3' },
  '2x4': { name: '2″ × 4″ pine', b: 0.045, d: 0.09, priceId: 'pine-2x4' },
};
export const TIMBER_SIZES = Object.keys(TIMBER) as TimberSize[];

export const FINISHES: Record<CeilingFinish, { name: string; short: string; kPa: number; deflection: number; maxSupport: number; color: string; thickness: number }> = {
  gypsum: { name: 'Gypsum board / drywall (screwed, joints plastered)', short: 'Gypsum board', kPa: 0.11, deflection: 360, maxSupport: 0.62, color: '#f7f6f2', thickness: 0.0125 },
  pvc: { name: 'PVC ceiling panels', short: 'PVC panels', kPa: 0.05, deflection: 240, maxSupport: 0.62, color: '#f3f3ef', thickness: 0.008 },
  plywood: { name: 'Plywood / timber boards', short: 'Plywood', kPa: 0.06, deflection: 240, maxSupport: 0.62, color: '#d9b98c', thickness: 0.006 },
};

// Pine, conservative values for untreated/treated imported softwood.
const E = 7000e6; // Pa
const F_BEND = 7e6; // Pa allowable bending stress
const SERVICES = 0.1; // kPa lights, fans, wiring, insulation, occasional access
const TIMBER_SELF = 0.03; // kPa grid self weight

const isSize = (v: unknown): v is TimberSize => typeof v === 'string' && v in TIMBER;
const isFinish = (v: unknown): v is CeilingFinish => typeof v === 'string' && v in FINISHES;

/** Keeps only valid ceiling fields (for loading older or hand-edited files). */
export function normalizeCeilingPartial(raw: unknown): Partial<CeilingSpec> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const out: Partial<CeilingSpec> = {};
  const num = (k: 'height' | 'joistSpacing' | 'battenSpacing' | 'hangerSpacing', min: number) => {
    const v = r[k];
    if (typeof v === 'number' && Number.isFinite(v) && v >= min) out[k] = v;
  };
  num('height', 0);
  num('joistSpacing', 0.2);
  num('battenSpacing', 0.2);
  num('hangerSpacing', 0.3);
  if (isFinish(r.finish)) out.finish = r.finish;
  if (isSize(r.joist)) out.joist = r.joist;
  if (isSize(r.batten)) out.batten = r.batten;
  if (r.direction === 'auto' || r.direction === 'x' || r.direction === 'y') out.direction = r.direction;
  if (typeof r.hangers === 'boolean') out.hangers = r.hangers;
  return Object.keys(out).length ? out : undefined;
}

export function levelCeiling(level: Level | undefined): CeilingSpec {
  return { ...DEFAULT_CEILING, ...(level?.ceiling ?? {}) };
}

export function roomCeiling(p: Project, room: Room): CeilingSpec {
  const level = p.levels.find((l) => l.id === room.levelId);
  return { ...levelCeiling(level), ...(room.ceiling ?? {}) };
}

/** Ceiling height above the floor (0 in the settings means the top of the walls). */
export function ceilingHeight(spec: CeilingSpec, level: Level | undefined): number {
  const top = level?.height ?? 3;
  return spec.height > 0 ? spec.height : top;
}

/** Load-limited clear span of a pine member carrying a strip of ceiling `tributary` wide. */
export function allowableSpan(size: TimberSize, finish: CeilingFinish, tributary: number): number {
  const t = TIMBER[size];
  const w = (FINISHES[finish].kPa + SERVICES + TIMBER_SELF) * 1000 * Math.max(0.1, tributary); // N/m
  const I = (t.b * t.d ** 3) / 12;
  const Z = (t.b * t.d ** 2) / 6;
  const byDeflection = Math.cbrt((384 * E * I) / (5 * w * FINISHES[finish].deflection));
  const byBending = Math.sqrt((8 * F_BEND * Z) / w);
  return Math.min(byDeflection, byBending);
}

export interface Seg {
  a: Vec2;
  b: Vec2;
}

export interface CeilingGrid {
  room: Room;
  spec: CeilingSpec;
  /** Ceiling height above the floor of its level. */
  height: number;
  /** Direction the main joists run in. */
  dir: 'x' | 'y';
  joists: Seg[];
  battens: Seg[];
  perimeter: Seg[];
  hangers: Vec2[];
  /** Longest unsupported length of a main joist (between walls and hangers). */
  joistSpan: number;
  /** Longest joist (wall to wall). */
  longestJoist: number;
  area: number;
  perimeterLength: number;
  timber: Record<TimberSize, number>;
}

/** Intersections of the polygon with the line {axis = c}, paired into inside segments. */
function scan(points: Vec2[], dir: 'x' | 'y', c: number): [number, number][] {
  const hits: number[] = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const p = points[i];
    const q = points[(i + 1) % n];
    // dir = run direction; the scan line is perpendicular to it at coordinate c
    const pc = dir === 'y' ? p.x : p.y;
    const qc = dir === 'y' ? q.x : q.y;
    if (pc <= c === qc <= c) continue;
    const t = (c - pc) / (qc - pc);
    const pr = dir === 'y' ? p.y : p.x;
    const qr = dir === 'y' ? q.y : q.x;
    hits.push(pr + (qr - pr) * t);
  }
  hits.sort((a, b) => a - b);
  const out: [number, number][] = [];
  for (let i = 0; i + 1 < hits.length; i += 2) if (hits[i + 1] - hits[i] > 0.05) out.push([hits[i], hits[i + 1]]);
  return out;
}

function lines(points: Vec2[], dir: 'x' | 'y', spacing: number): Seg[] {
  const b = boundsOf(points);
  const lo = dir === 'y' ? b.minX : b.minY;
  const hi = dir === 'y' ? b.maxX : b.maxY;
  const out: Seg[] = [];
  const step = Math.max(0.2, spacing);
  for (let c = lo + step; c < hi - 0.05; c += step)
    for (const [s, e] of scan(points, dir, c)) out.push(dir === 'y' ? { a: { x: c, y: s }, b: { x: c, y: e } } : { a: { x: s, y: c }, b: { x: e, y: c } });
  return out;
}

const segLen = (s: Seg) => Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y);

export function ceilingGrid(p: Project, room: Room): CeilingGrid {
  const spec = roomCeiling(p, room);
  const level = p.levels.find((l) => l.id === room.levelId);
  const pts = room.points;
  const b = boundsOf(pts);
  const w = b.maxX - b.minX;
  const d = b.maxY - b.minY;
  // Joists span the short way across the room unless set.
  const dir: 'x' | 'y' = spec.direction === 'auto' ? (w >= d ? 'y' : 'x') : spec.direction;
  const joists = lines(pts, dir, spec.joistSpacing);
  const battens = lines(pts, dir === 'x' ? 'y' : 'x', spec.battenSpacing);
  const perimeter: Seg[] = pts.map((a, i) => ({ a, b: pts[(i + 1) % pts.length] }));
  const hangers: Vec2[] = [];
  let joistSpan = 0;
  let longestJoist = 0;
  for (const j of joists) {
    const L = segLen(j);
    longestJoist = Math.max(longestJoist, L);
    if (!spec.hangers) {
      joistSpan = Math.max(joistSpan, L);
      continue;
    }
    const n = Math.max(0, Math.ceil(L / spec.hangerSpacing) - 1);
    const piece = L / (n + 1);
    joistSpan = Math.max(joistSpan, piece);
    for (let k = 1; k <= n; k++) {
      const t = k / (n + 1);
      hangers.push({ x: j.a.x + (j.b.x - j.a.x) * t, y: j.a.y + (j.b.y - j.a.y) * t });
    }
  }
  const timber: Record<TimberSize, number> = { '2x2': 0, '2x3': 0, '2x4': 0 };
  const perimeterLength = polygonPerimeter(pts);
  timber[spec.joist] += joists.reduce((s, j) => s + segLen(j), 0);
  timber[spec.batten] += battens.reduce((s, j) => s + segLen(j), 0) + perimeterLength;
  return { room, spec, height: ceilingHeight(spec, level), dir, joists, battens, perimeter, hangers, joistSpan, longestJoist, area: Math.abs(polygonArea(pts)), perimeterLength, timber };
}

/** Visible joints on the underside: PVC panel edges (about 10″ wide, running across the joists) or plywood sheet edges. Plastered gypsum shows none. */
export function panelJoints(g: CeilingGrid): Seg[] {
  const pts = g.room.points;
  const across: 'x' | 'y' = g.dir === 'x' ? 'y' : 'x';
  if (g.spec.finish === 'pvc') return lines(pts, across, 10 * INCH);
  if (g.spec.finish === 'plywood') return [...lines(pts, across, 4 * FOOT), ...lines(pts, g.dir, 8 * FOOT)];
  return [];
}

const isRoofLevel = (l: Level | undefined) => !!l && /roof/i.test(l.name);

/** Rooms that get a ceiling (not on a roof terrace level, and with the ceiling switched on). */
export function ceilingRooms(p: Project, levelId?: string): Room[] {
  return p.rooms.filter((r) => r.showCeiling && r.points.length >= 3 && (!levelId || r.levelId === levelId) && !isRoofLevel(p.levels.find((l) => l.id === r.levelId)));
}

export function ceilingGrids(p: Project, levelId?: string): CeilingGrid[] {
  return ceilingRooms(p, levelId).map((r) => ceilingGrid(p, r));
}

const both = (m: number) => `${m.toFixed(1)} m (${formatFeetInches(m)})`;
const inches = (m: number) => {
  const i = Math.round(m / INCH);
  return i % 12 === 0 ? `${i / 12}′` : `${i}″`;
};
/** True when a ceiling colour is still a stock finish colour (so changing the finish may update it). */
export function isStockCeilingColor(c: string): boolean {
  const v = c.toLowerCase();
  return v === '#fbfbf9' || Object.values(FINISHES).some((f) => f.color === v);
}

const WET = /bath|toilet|wash|wc|shower|laundry|kitchen|pantry/i;

/** Plain-language concerns with each room's ceiling grid. */
export function ceilingWarnings(p: Project): StructWarning[] {
  const out: StructWarning[] = [];
  for (const g of ceilingGrids(p)) {
    const { room, spec } = g;
    const level = p.levels.find((l) => l.id === room.levelId);
    const at = polygonCentroid(room.points);
    const base = { levelId: room.levelId, at };
    const name = room.name || 'Room';
    // main joists
    if (g.joists.length) {
      const allow = allowableSpan(spec.joist, spec.finish, spec.joistSpacing);
      if (g.joistSpan > allow * 1.02) {
        const bigger = TIMBER_SIZES.find((s) => allowableSpan(s, spec.finish, spec.joistSpacing) >= g.joistSpan);
        const hangEvery = Math.max(0.6, Math.floor((allow / FOOT) * 2) / 2) * FOOT;
        const fix = spec.hangers
          ? `Hang them every ${formatFeetInches(hangEvery)} or closer${bigger && bigger !== spec.joist ? `, or use ${TIMBER[bigger].name}` : ''}.`
          : `Hang them from the roof structure every ${formatFeetInches(hangEvery)}${bigger && bigger !== spec.joist ? `, or use ${TIMBER[bigger].name} joists` : ''}.`;
        out.push({
          ...base,
          severity: g.joistSpan > allow * 1.3 ? 'error' : 'warn',
          text: `${name} ceiling: ${TIMBER[spec.joist].name} joists at ${inches(spec.joistSpacing)} centres span ${both(g.joistSpan)}${spec.hangers ? ' between hangers' : ' wall to wall'}, but can only span about ${both(allow)} without sagging. ${fix}`,
        });
      }
    }
    // cross battens span between joists
    const bAllow = allowableSpan(spec.batten, spec.finish, spec.battenSpacing);
    if (spec.joistSpacing > bAllow * 1.02)
      out.push({ ...base, severity: 'warn', text: `${name} ceiling: ${TIMBER[spec.batten].name} cross battens span ${both(spec.joistSpacing)} between joists, but only carry the ceiling safely up to about ${both(bAllow)}. Put the joists closer together or use a bigger batten.` });
    // board / panel support
    const support = Math.max(spec.joistSpacing, spec.battenSpacing);
    const f = FINISHES[spec.finish];
    if (support > f.maxSupport)
      out.push({
        ...base,
        severity: 'warn',
        text: `${name} ceiling: battens are ${inches(support)} apart. ${spec.finish === 'pvc' ? 'PVC panels sag' : spec.finish === 'gypsum' ? 'Gypsum board sags and the plastered joints crack' : 'Thin boards sag'} when supports are more than 2′ apart. Use 2′ centres or closer (16″ is stiffer).`,
      });
    if (spec.finish === 'gypsum') {
      const fits = (s: number) => [16 * INCH, 2 * FOOT, 0.4, 0.6].some((x) => Math.abs(s - x) < 0.015);
      if (!fits(spec.joistSpacing) || !fits(spec.battenSpacing))
        out.push({ ...base, severity: 'info', text: `${name} ceiling: gypsum sheets are 4′ × 8′ (1.2 × 2.4 m), so space the battens at 16″ or 2′ so every sheet edge lands on timber.` });
      if (WET.test(name)) out.push({ ...base, severity: 'info', text: `${name} is a wet area. Use moisture-resistant (green) gypsum board or PVC panels here.` });
    }
    // height
    const top = level?.height ?? 3;
    if (g.height > top + 0.01) out.push({ ...base, severity: 'error', text: `${name} ceiling is set at ${formatFeetInches(g.height)}, above the top of the walls (${formatFeetInches(top)}). Lower it, or raise the floor height.` });
    else if (g.height < 2.4) out.push({ ...base, severity: 'info', text: `${name} ceiling is only ${formatFeetInches(g.height)} above the floor. Under 8′ (2.4 m) feels low, and ceiling fans need about 7′ (2.1 m) clear under the blades.` });
    if (!spec.hangers && g.height < top - 0.05 && g.joists.length)
      out.push({ ...base, severity: 'info', text: `${name} ceiling sits below the wall tops, so the joists need a timber ledger bolted or plugged to the walls at each end (or hangers from above).` });
  }
  return out;
}

export interface CeilingTakeoff {
  rooms: number;
  area: number;
  areaByFinish: Record<CeilingFinish, number>;
  perimeterByFinish: Record<CeilingFinish, number>;
  /** Running metres of pine by section (joists, battens and perimeter battens). */
  timber: Record<TimberSize, number>;
  hangers: number;
}

export function ceilingTakeoff(p: Project): CeilingTakeoff {
  const t: CeilingTakeoff = {
    rooms: 0,
    area: 0,
    areaByFinish: { gypsum: 0, pvc: 0, plywood: 0 },
    perimeterByFinish: { gypsum: 0, pvc: 0, plywood: 0 },
    timber: { '2x2': 0, '2x3': 0, '2x4': 0 },
    hangers: 0,
  };
  for (const g of ceilingGrids(p)) {
    t.rooms += 1;
    t.area += g.area;
    t.areaByFinish[g.spec.finish] += g.area;
    t.perimeterByFinish[g.spec.finish] += g.perimeterLength;
    for (const s of TIMBER_SIZES) t.timber[s] += g.timber[s];
    t.hangers += g.hangers.length;
  }
  return t;
}

/** One-line summary, e.g. "Gypsum board · 2″ × 2″ @ 2′ × 2′ · hung every 4′". */
export function ceilingSummary(spec: CeilingSpec): string {
  const grid = spec.joist === spec.batten ? `${spec.joist.replace('x', '″×')}″` : `${spec.joist.replace('x', '″×')}″ / ${spec.batten.replace('x', '″×')}″`;
  return `${FINISHES[spec.finish].short} · ${grid} @ ${inches(spec.joistSpacing)} × ${inches(spec.battenSpacing)}${spec.hangers ? ` · hung every ${inches(spec.hangerSpacing)}` : ''}`;
}

export const PIECE_LENGTH = 12 * FOOT;
