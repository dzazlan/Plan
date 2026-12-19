import {makeRoof} from '../structure/spec';
import type { Item, OpeningKind, Project, Room, Vec2, Wall, WallMaterialId, FloorMaterialId, PlantSpecies, TerrainKind } from '../core/types';
import { emptyProject, makeItem, makeLevel, makeOpening, makeRoom, makeWall } from '../core/factory';
import { dist, uid } from '../core/geometry';
import { FOOT } from '../core/units';
import { catalogEntry } from '../core/catalog';
import { autoRoute } from '../mep/mep';

export class PlanBuilder {
  p: Project;
  level: string;
  constructor(name: string) {
    this.p = emptyProject(name);
    this.level = this.p.levels[0].id;
  }
  wall(x0: number, y0: number, x1: number, y1: number, o: Partial<Wall> = {}): Wall {
    const w = makeWall(this.level, { x: x0, y: y0 }, { x: x1, y: y1 }, o);
    if (o.material && !o.color) w.color = makeWall(this.level, w.a, w.b, { material: o.material }).color;
    this.p.walls.push(w);
    return w;
  }
  /** Polyline of joined walls. */
  chain(pts: [number, number][], o: Partial<Wall> = {}, closed = false): Wall[] {
    const out: Wall[] = [];
    const n = closed ? pts.length : pts.length - 1;
    for (let i = 0; i < n; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      out.push(this.wall(a[0], a[1], b[0], b[1], o));
    }
    return out;
  }
  open(w: Wall, distFromA: number, kind: OpeningKind, o: Partial<{ width: number; height: number; sill: number; flip: boolean }> = {}) {
    const L = dist(w.a, w.b);
    const op = makeOpening(w.id, kind, distFromA / L, o);
    this.p.openings.push(op);
    return op;
  }
  room(name: string, pts: [number, number][], floor: FloorMaterialId = 'tile-white', o: Partial<Room> = {}) {
    const floorColors: Record<string, string> = { 'tile-white': '#eceae4', 'tile-terrazzo': '#d9d3c7', 'wood-oak': '#c39a6b', 'wood-dark': '#6e4a2f', concrete: '#a9a8a3', marble: '#f2f0ec', carpet: '#5d6773', vinyl: '#cfc6b8', deck: '#8a6243' };
    const r = makeRoom(this.level, pts.map(([x, y]) => ({ x, y })), { name, floor, floorColor: floorColors[floor], ...o });
    this.p.rooms.push(r);
    return r;
  }
  item(id: string, x: number, y: number, rotDeg = 0, o: Partial<Item> = {}) {
    const nid = UPGRADE[id] ?? id;
    const c = catalogEntry(nid);
    const lvl = this.p.levels.find((l) => l.id === this.level);
    const extra: Partial<Item> = c.ceilingMount && lvl && o.elevation === undefined ? { elevation: lvl.height - c.height } : {};
    // Upgraded types keep explicit widths but use their own heights.
    const keep = nid !== id ? { ...o, height: undefined } : o;
    const it = makeItem(this.level, nid, x, y, { rotation: (rotDeg * Math.PI) / 180, ...extra, ...Object.fromEntries(Object.entries(keep).filter(([, v]) => v !== undefined)) });
    this.p.items.push(it);
    return it;
  }
  plant(species: PlantSpecies, x: number, y: number, scale = 1) {
    this.p.plants.push({ id: uid('plant'), species, x, y, scale, rotation: ((x * 37 + y * 91) % 6.28) });
  }
  terrain(kind: TerrainKind, radius: number, pts: Vec2[]) {
    this.p.terrain.push({ id: uid('ter'), kind, radius, points: pts });
  }
  label(text: string, x: number, y: number, size = 0.35) {
    this.p.labels.push({ id: uid('label'), levelId: this.level, x, y, text, size, color: '#0f172a' });
  }
}

const ft = (f: number, i = 0) => f * FOOT + i * 0.0254;

/** Classic catalog ids mapped to the parametric models used by the templates. */
const UPGRADE: Record<string, string> = {
  toilet: 'b-toilet-bidet',
  vanity: 'b-vanity-single',
  shower: 'b-shower-corner',
  bathtub: 'b-tub-alcove',
  'bed-double': 'bed-double-std',
  'bed-king': 'bed-king-upholstered',
  'bed-single': 'bed-single-std',
  wardrobe: 'wardrobe-sliding',
  'sofa-3': 'sofa-classic-3',
  'sofa-l': 'sofa-sectional-l',
  'coffee-table': 'coffee-marble',
  'tv-unit': 'tv-credenza',
  'kitchen-counter': 'k-base',
  fridge: 'k-fridge',
  stove: 'k-oven-stove',
  'upper-cabinet': 'k-wall',
  'kitchen-island': 'kitchen-island-bar',
  'bar-stool': 'stool-bar',
  'dining-table-4': 'table-dining-round',
  'dining-table-6': 'table-dining-rect',
  'dining-chair': 'chair-dining',
  'desk-home': 'desk-writing',
  'ceiling-light': 'light-downlight',
  'pendant-light': 'light-pendant',
  'spot-light': 'light-downlight',
  'floor-lamp': 'light-floor-lamp',
  joali: 'joali-1',
  'stair-straight': 'stair-run',
  armchair: 'chair-accent',
  bookshelf: 'bookshelf-tall',
  dresser: 'chest-drawers',
  'ergo-chair': 'chair-ergo-mesh',
};

// ---------------------------------------------------------------------------

export function studioTemplate(): Project {
  const b = new PlanBuilder('Studio apartment');
  const W = ft(24);
  const D = ft(18);
  const ext = { thickness: 0.2, material: 'plaster' as WallMaterialId };
  const [top, right, bottom, left] = b.chain(
    [
      [0, 0],
      [W, 0],
      [W, D],
      [0, D],
    ],
    ext,
    true,
  );
  // bathroom
  const bx = ft(7);
  const by = ft(8);
  const bw1 = b.wall(bx, 0, bx, by, { thickness: 0.1, material: 'tile' });
  b.wall(bx, by, 0, by, { thickness: 0.1, material: 'tile' });
  b.open(bw1, ft(5), 'door-single', { width: 0.8, flip: true });
  b.room('Bathroom', [[0, 0], [bx, 0], [bx, by], [0, by]], 'tile-white');
  b.room('Living / sleeping', [[bx, 0], [W, 0], [W, D], [0, D], [0, by], [bx, by]], 'wood-oak');
  b.open(bottom, ft(4), 'door-single');
  b.open(top, ft(15), 'window-wide');
  b.open(right, ft(9), 'door-sliding');
  b.open(left, ft(13), 'window', { width: 1 });
  b.open(top, ft(3.5), 'window', { width: 0.6, height: 0.6, sill: 1.5 });
  // fixtures
  b.item('toilet', 0.35, 1.2, 90);
  b.item('vanity', 1.1, 0.35);
  b.item('shower', bx - 0.55, by - 0.55);
  b.item('bed-double', W - 1.0, 1.25, 0);
  b.item('nightstand', W - 2.1, 0.35);
  b.item('wardrobe', bx + 1.05, 0.4);
  b.item('sofa-3', ft(13), D - 0.55, 180);
  b.item('coffee-table', ft(13), D - 1.6);
  b.item('rug', ft(13), D - 1.7, 0, { width: 2.2, depth: 1.5 });
  b.item('tv-unit', ft(13), ft(9.5), 0, { width: 1.6 });
  b.item('kitchen-counter', 0.35, D - 1.6, 90, { width: 2.4 });
  b.item('fridge', 0.45, by + 0.6, 90);
  b.item('dining-table-4', ft(5), D - ft(4), 0, { width: 0.9, depth: 0.9 });
  b.item('ceiling-light', ft(15), ft(9));
  b.item('ceiling-light', ft(4), D - ft(5));
  b.item('planter', W - 0.4, D - 0.4);
  b.terrain('paver', 0.8, [{ x: W + 1.5, y: ft(4) }, { x: W + 1.5, y: D - 0.6 }]);
  b.plant('hibiscus', W + 1.2, ft(2));
  b.plant('bougainvillea', W + 1.2, D + 0.8);
  b.plant('coastal-shrub', -1, D + 0.8);
  b.p.site.ground = 'grass';
  return b.p;
}

// ---------------------------------------------------------------------------

export function islandHomeTemplate(): Project {
  const b = new PlanBuilder('2BR island home');
  const W = 12.2;
  const D = 9.1;
  const ext = { thickness: 0.2, material: 'coral' as WallMaterialId };
  const int = { thickness: 0.15, material: 'plaster' as WallMaterialId };
  const [north, east, south, west] = b.chain(
    [
      [0, 0],
      [W, 0],
      [W, D],
      [0, D],
    ],
    ext,
    true,
  );
  // interior partitions
  const xBed = 7.6; // bedrooms on the east
  const yMid = 4.4;
  const bedWall = b.wall(xBed, 0, xBed, D, int);
  const bedSplit = b.wall(xBed, yMid, W, yMid, int);
  const xBath = 4.6;
  const bathW = b.wall(xBath, 0, xBath, 2.6, int);
  const bathS = b.wall(xBath, 2.6, xBed, 2.6, int);
  // openings
  b.open(south, 2.2, 'door-double');
  b.open(south, 5.2, 'window-wide', { width: 2 });
  b.open(north, 2.0, 'window', { width: 1.4 });
  b.open(north, 6.1, 'window', { width: 0.7, height: 0.6, sill: 1.5 });
  b.open(north, 9.9, 'window', { width: 1.4 });
  b.open(east, 2.2, 'window', { width: 1.2 });
  b.open(east, 6.8, 'window', { width: 1.2 });
  b.open(south, 10, 'window', { width: 1.4 });
  b.open(west, 4.5, 'door-sliding', { width: 2.2 });
  b.open(bedWall, 3.4, 'door-single', { flip: true });
  b.open(bedWall, 5.4, 'door-single');
  b.open(bathS, 1.0, 'door-single', { width: 0.8 });
  void bedSplit;
  void bathW;
  // rooms
  b.room('Living & dining', [[0, 0], [xBath, 0], [xBath, 2.6], [xBed, 2.6], [xBed, D], [0, D]], 'tile-terrazzo');
  b.room('Bathroom', [[xBath, 0], [xBed, 0], [xBed, 2.6], [xBath, 2.6]], 'tile-white');
  b.room('Bedroom 1', [[xBed, 0], [W, 0], [W, yMid], [xBed, yMid]], 'wood-oak');
  b.room('Bedroom 2', [[xBed, yMid], [W, yMid], [W, D], [xBed, D]], 'wood-oak');
  // verandah slab + posts
  b.room('Verandah', [[0, D], [W * 0.55, D], [W * 0.55, D + 2.4], [0, D + 2.4]], 'deck', { showCeiling: false });
  b.item('column-round', 0.2, D + 2.2, 0, { width: 0.25, depth: 0.25, height: 2.8 });
  b.item('column-round', W * 0.55 - 0.2, D + 2.2, 0, { width: 0.25, depth: 0.25, height: 2.8 });
  // furniture
  b.item('sofa-l', 2.0, 6.6, 0);
  b.item('coffee-table', 1.9, 7.6, 0);
  b.item('tv-unit', 1.7, 4.4, 180, { width: 1.8 });
  b.item('dining-table-6', 5.9, 6.4, 90);
  b.item('kitchen-counter', 1.1, 0.4, 0, { width: 1.8 });
  b.item('k-sink', 2.45, 0.4, 0);
  b.item('fridge', 3.4, 0.45);
  b.item('stove', 0.8, 0.42);
  b.item('upper-cabinet', 1.4, 0.2, 0, { width: 2.4 });
  b.item('kitchen-island', 2.0, 2.2, 0, { width: 1.8 });
  b.item('bar-stool', 1.5, 2.95);
  b.item('bar-stool', 2.5, 2.95);
  b.item('toilet', 7.2, 0.4, 0);
  b.item('vanity', 5.2, 0.32);
  b.item('shower', 6.1, 0.55, 0, { width: 0.9, depth: 0.9 });
  b.item('bed-king', 10.6, 2.2, 90);
  b.item('nightstand', 11.85, 0.9, 90);
  b.item('nightstand', 11.85, 3.5, 90);
  b.item('wardrobe', 8.8, 0.4, 0, { width: 1.8 });
  b.item('bed-double', 10.6, 6.75, 90);
  b.item('desk-home', 8.3, 8.6, 0);
  b.item('wardrobe', 8.4, 5.3, 90, { width: 1.4 });
  b.item('ceiling-light', 2.2, 6.4);
  b.item('pendant-light', 5.9, 6.4);
  b.item('ceiling-light', 9.9, 2.2);
  b.item('ceiling-light', 9.9, 6.7);
  b.item('ceiling-light', 6.1, 1.3);
  b.item('joali-3', 1.6, D + 1.3, 180);
  b.item('joali-aframe', 9.6, D + 4.2, 180);
  b.item('fan-ceiling', 1.8, D + 1.2);
  // services
  b.item('ac-split-indoor', 2.4, 0.25, 0);
  b.item('ac-split-indoor', 10.4, 0.25, 0);
  b.item('ac-split-indoor', 10.4, D - 0.25, 180);
  b.item('elec-db', 7.45, 8.4, 90);
  b.item('elec-outlet', 0.1, 6.6, 270);
  b.item('elec-outlet', 1.7, 4.3, 180);
  b.item('elec-outlet', 3.4, 0.1, 0);
  b.item('elec-outlet', 12.1, 1.1, 90);
  b.item('elec-outlet', 12.1, 5.6, 90);
  b.item('elec-outlet', 7.45, 3.0, 90, { customParams: { kind: 'switch', gangs: 1 }, elevation: 1.2 });
  b.item('elec-outlet', 7.75, 3.0, 270, { customParams: { kind: 'switch', gangs: 1 }, elevation: 1.2 });
  b.item('elec-outlet', 7.75, 5.0, 270, { customParams: { kind: 'switch', gangs: 1 }, elevation: 1.2 });
  b.item('plumb-inlet', 4.0, -0.6);
  b.item('plumb-heater', 7.3, 1.6, 90);
  b.item('plumb-drain', 6.1, 0.55);
  b.item('plumb-drain', 3.0, -1.2, 0, { customParams: { kind: 'chamber' }, width: 0.6, depth: 0.6, height: 0.06 });
  b.item('hammock', 4.4, D + 1.3, 0, { width: 2.8 });
  // site
  b.p.site.plot = [
    { x: -6, y: -4 },
    { x: W + 6, y: -4 },
    { x: W + 6, y: D + 9 },
    { x: -6, y: D + 9 },
  ];
  b.p.site.setback = 1.5;
  b.p.site.ground = 'sand';
  b.chain(
    [
      [-6, -4],
      [W + 6, -4],
      [W + 6, D + 9],
      [5.6, D + 9],
    ],
    { thickness: 0.15, height: 1.6, heightEnd: 1.6, material: 'boundary' },
  );
  b.chain(
    [
      [3.2, D + 9],
      [-6, D + 9],
      [-6, -4],
    ],
    { thickness: 0.15, height: 1.6, heightEnd: 1.6, material: 'boundary' },
  );
  b.terrain('paver', 0.7, [{ x: 4.4, y: D + 2.6 }, { x: 4.4, y: D + 9 }]);
  b.terrain('grass', 2.2, [{ x: -3.5, y: -1.5 }, { x: -3.5, y: D + 6 }]);
  b.terrain('grass', 2, [{ x: W + 3.5, y: -1.5 }, { x: W + 3.5, y: D + 6 }]);
  b.terrain('soil', 0.8, [{ x: 7.5, y: D + 7.6 }, { x: W + 4.5, y: D + 7.6 }]);
  b.plant('coconut', -3.8, D + 6.5, 1.0);
  b.plant('coconut', -4.2, 1.2, 0.9);
  b.plant('coconut', W + 4, D + 6.8, 1.05);
  b.plant('breadfruit', W + 3.8, 0.8, 0.8);
  b.plant('papaya', W + 2.2, D + 3.2);
  b.plant('banana', W + 4.6, D + 2.6);
  b.plant('banana', W + 4.4, D + 4.4, 0.9);
  b.plant('frangipani', -2.4, D + 4.2);
  b.plant('pandanus', -4.4, -2.4, 0.9);
  b.plant('sea-almond', 9.5, D + 7.5, 0.55);
  b.plant('hibiscus', 7.8, D + 7.6);
  b.plant('hibiscus', 11.5, D + 7.6);
  b.plant('bougainvillea', 3.0, D + 8.4);
  b.plant('bougainvillea', 5.8, D + 8.4);
  b.plant('coastal-shrub', -5, D + 8);
  b.plant('coastal-shrub', W + 5, -3);
  for (const g of ['electrical', 'plumbing'] as const) b.p.mep.push(...autoRoute(b.p, b.level, g).runs);
  return b.p;
}

// ---------------------------------------------------------------------------

export function officeTemplate(): Project {
  const b = new PlanBuilder('Modern office');
  const W = 18;
  const D = 11;
  const ext = { thickness: 0.2, material: 'concrete' as WallMaterialId };
  const [north, east, south, west] = b.chain(
    [
      [0, 0],
      [W, 0],
      [W, D],
      [0, D],
    ],
    ext,
    true,
  );
  for (let x = 2; x < W - 1; x += 3.2) b.open(north, x, 'window-fixed', { width: 2.4, sill: 0.4, height: 2.2 });
  b.open(east, 3, 'window-fixed', { width: 2.4, sill: 0.4, height: 2.2 });
  b.open(east, 7.5, 'window-fixed', { width: 2.4, sill: 0.4, height: 2.2 });
  b.open(south, 9, 'door-glass', { width: 1.8 });
  void west;
  // conference room with glass partitions
  const cx = 12.5;
  const cy = 5.2;
  const cw1 = b.wall(cx, 0, cx, cy, { thickness: 0.1, material: 'glass' });
  const cw2 = b.wall(cx, cy, W, cy, { thickness: 0.1, material: 'glass' });
  b.open(cw2, 1.2, 'door-glass');
  void cw1;
  // restrooms & pantry on the west
  const rx = 3.6;
  const r1 = b.wall(rx, 5.5, rx, D, { thickness: 0.12, material: 'drywall' });
  const r2 = b.wall(0, 5.5, rx, 5.5, { thickness: 0.12, material: 'drywall' });
  const r3 = b.wall(0, 8.2, rx, 8.2, { thickness: 0.1, material: 'tile' });
  b.open(r1, 1.3, 'door-single');
  b.open(r1, 4.1, 'door-single');
  b.open(r2, 1.8, 'opening', { width: 1.4 });
  void r3;
  b.room('Open office', [[0, 0], [cx, 0], [cx, cy], [W, cy], [W, D], [rx, D], [rx, 5.5], [0, 5.5]], 'carpet');
  b.room('Conference', [[cx, 0], [W, 0], [W, cy], [cx, cy]], 'wood-oak');
  b.room('Restrooms', [[0, 5.5], [rx, 5.5], [rx, 8.2], [0, 8.2]], 'tile-white');
  b.room('Pantry', [[0, 8.2], [rx, 8.2], [rx, D], [0, D]], 'vinyl');
  b.item('conference-table', 15.25, 2.6, 0);
  b.item('whiteboard', 15.25, 0.15, 0);
  b.item('tv-unit', 12.75, 2.6, 90, { width: 1.6, height: 1.3 });
  for (let i = 0; i < 3; i++) b.item('workstation-pod', 2.5 + i * 3.4, 2.4, 0);
  b.item('acoustic-partition', 6.6, 4.6, 0, { width: 9 });
  b.item('reception-desk', 9.2, 8.8, 180);
  b.item('office-sofa', 13.5, 9.9, 180);
  b.item('office-sofa', 16.8, 8.2, 270);
  b.item('coffee-table', 15.2, 8.4, 0);
  b.item('filing-cabinet', 11.9, 4.85, 180);
  b.item('filing-cabinet', 11.3, 4.85, 180);
  b.item('printer', 10.5, 4.9);
  b.item('storage-cabinet', 4.2, 5.8, 90);
  b.item('planter', 4.3, 10.5);
  b.item('planter', 17.5, 10.5);
  b.item('planter', 11.9, 0.4);
  b.item('meeting-table', 6.5, 8.4, 0);
  b.item('kitchen-counter', 1.8, D - 0.35, 180, { width: 3.2 });
  b.item('fridge', 0.45, 8.8, 90);
  b.item('dining-table-4', 1.9, 9.4, 0, { width: 0.9, depth: 0.9 });
  b.item('toilet', 0.4, 6.2, 90);
  b.item('toilet', 0.4, 7.4, 90);
  b.item('vanity', 2.6, 7.85, 180, { width: 1.2 });
  for (let x = 2; x < cx; x += 3.4) for (const y of [1.5, 4]) b.item('ceiling-light', x, y);
  b.item('pendant-light', 15.25, 2.6);
  b.item('spot-light', 9.2, 8.6);
  b.item('spot-light', 15, 8.6);
  b.terrain('paver', 1.2, [{ x: 9, y: D + 0.4 }, { x: 9, y: D + 6 }]);
  b.terrain('grass', 2.5, [{ x: 1, y: D + 3.5 }, { x: 6.5, y: D + 3.5 }]);
  b.terrain('grass', 2.5, [{ x: 11.5, y: D + 3.5 }, { x: 17, y: D + 3.5 }]);
  b.plant('frangipani', 3, D + 3.5);
  b.plant('frangipani', 15, D + 3.5);
  b.plant('coconut', 6.5, D + 4.5, 0.9);
  b.plant('coconut', 11.6, D + 4.6, 0.95);
  b.plant('coastal-shrub', 1, D + 2);
  b.plant('coastal-shrub', 17, D + 2);
  b.p.site.ground = 'paver';
  return b.p;
}

export function twoStoreyTemplate(): Project {
  const p = islandHomeTemplate();
  p.name = 'Two-storey island home';
  const first = makeLevel('1st floor', 3, 3);
  const roof = makeLevel('Roof', 6, 1.1);
  p.levels.push(first, roof);
  const W = 12.2;
  const D = 9.1;
  const ground = p.levels[0].id;
  const w = (lvl: string, a: [number, number], c: [number, number], o: Partial<Wall> = {}) => {
    const wl = makeWall(lvl, { x: a[0], y: a[1] }, { x: c[0], y: c[1] }, { thickness: 0.2, material: 'plaster', ...o });
    p.walls.push(wl);
    return wl;
  };
  const n = w(first.id, [0, 0], [W, 0]);
  const e = w(first.id, [W, 0], [W, D]);
  const s = w(first.id, [W, D], [0, D]);
  w(first.id, [0, D], [0, 0]);
  const mid = w(first.id, [6.1, 0], [6.1, D], { thickness: 0.15 });
  p.openings.push(makeOpening(n.id, 'window-wide', 0.25), makeOpening(n.id, 'window-wide', 0.75), makeOpening(e.id, 'window', 0.5), makeOpening(s.id, 'door-sliding', 0.3), makeOpening(s.id, 'window-wide', 0.75), makeOpening(mid.id, 'door-single', 0.75));
  p.rooms.push(makeRoom(first.id, [{ x: 0, y: 0 }, { x: 6.1, y: 0 }, { x: 6.1, y: D }, { x: 0, y: D }], { name: 'Family lounge', floor: 'wood-oak', floorColor: '#c39a6b' }));
  p.rooms.push(makeRoom(first.id, [{ x: 6.1, y: 0 }, { x: W, y: 0 }, { x: W, y: D }, { x: 6.1, y: D }], { name: 'Master suite', floor: 'wood-dark', floorColor: '#6e4a2f' }));
  p.items.push(makeItem(first.id, 'bed-king-upholstered', 9.2, 3, { rotation: 0 }), makeItem(first.id, 'sofa-classic-3', 3, 4.5), makeItem(first.id, 'light-downlight', 3, 4.5, { elevation: first.height - 0.03 }), makeItem(first.id, 'light-downlight', 9.2, 4.5, { elevation: first.height - 0.03 }));
  p.items.push(makeItem(ground, 'stair-run', 6.6, 6.6, { rotation: Math.PI / 2, width: 1, depth: 3.6, height: 3, customParams: { steps: 17 } }));
  // roof slab + parapet
  p.rooms.push(makeRoom(roof.id, [{ x: -0.1, y: -0.1 }, { x: W + 0.1, y: -0.1 }, { x: W + 0.1, y: D + 0.1 }, { x: -0.1, y: D + 0.1 }], { name: 'Roof terrace', floor: 'tile-terrazzo', floorColor: '#d9d3c7', showCeiling: false }));
  const par = { thickness: 0.15, height: 1.0, heightEnd: 1.0, material: 'plaster' as WallMaterialId };
  w(roof.id, [0, 0], [W, 0], par);
  w(roof.id, [W, 0], [W, D], par);
  w(roof.id, [W, D], [0, D], par);
  w(roof.id, [0, D], [0, 0], par);
  p.items.push(makeItem(roof.id, 'parasol', 4, 4.5), makeItem(roof.id, 'sun-lounger', 6, 4.5), makeItem(roof.id, 'sun-lounger', 7, 4.5));
  return p;
}

export const plotIdeas = [
  {
    width: 20,
    depth: 30,
    cols: 1,
    rows: 1,
    name: 'Compact starter',
    idea: 'Use a sliding bath door and a wall-mounted dining ledge to keep the entrance clear.',
  },
  {
    width: 20,
    depth: 40,
    cols: 1,
    rows: 2,
    name: 'Narrow family home',
    idea: 'Keep the bedrooms in line and use the side passage for daylight.',
  },
  {
    width: 25,
    depth: 40,
    cols: 1,
    rows: 2,
    name: 'Breezeway cottage',
    idea: 'Use the extra side strip for shaded windows and an outdoor drying line.',
  },
  {
    width: 30,
    depth: 40,
    cols: 2,
    rows: 1,
    name: 'Garden pair',
    idea: 'Keep both bedrooms at the rear and reserve the front garden for a joali.',
  },
  {
    width: 30,
    depth: 50,
    cols: 2,
    rows: 2,
    name: 'Work from home',
    idea: 'Three bedrooms plus a study. Compare router coverage in the rear office.',
  },
  {
    width: 35,
    depth: 50,
    cols: 2,
    rows: 2,
    name: 'Family veranda',
    idea: 'Shade the wider entry with a covered veranda and keep a path to the service wall.',
  },
  {
    width: 40,
    depth: 60,
    cols: 2,
    rows: 2,
    name: 'Orchard house',
    idea: 'Leave space for a fruit tree and a shaded outdoor dining area.',
  },
  {
    width: 50,
    depth: 80,
    cols: 2,
    rows: 2,
    name: 'Island retreat',
    idea: 'Set a cabana away from bedroom windows and keep room for a future guest pavilion.',
  },
];

export function plotHouse(index: number, widthFt = plotIdeas[index].width, depthFt = plotIdeas[index].depth) {
  const spec = plotIdeas[index];
  const { cols, rows } = spec;
  const b = new PlanBuilder(spec.name);
  const W = ft(widthFt),
    D = ft(depthFt);
  const hall = 1.65;
  const bw = Math.min([3.5, 3.55, 4, 3.55, 3.65, 3.95, 4.25, 4.55][index], (W - 1 - hall) / cols);
  const bh = Math.min([3.6, 3.7, 4, 4.2, 3.9, 4, 4.15, 4.2][index], (D - 1.1 - 3.55) / rows);
  const w = bw * cols + hall,
    rear = bh * rows,
    h = rear + Math.min(5.1, D - rear - 1.1);
  const left = (W - w) / 2,
    back = 0.5 + (D - h - 1.1) * 0.25;
  b.p.site.plot = [
    { x: -left, y: -back },
    { x: W - left, y: -back },
    { x: W - left, y: D - back },
    { x: -left, y: D - back },
  ];
  b.p.site.setback = 0.4;
  const ext = b.chain(
    [
      [0, 0],
      [w, 0],
      [w, h],
      [0, h],
    ],
    {},
    true,
  );
  const room = (name: string, x: number, y: number, dx: number, dy: number) =>
    b.room(
      name,
      [
        [x, y],
        [x + dx, y],
        [x + dx, y + dy],
        [x, y + dy],
      ],
      name === 'Bath' ? 'tile-white' : name === 'Kitchen & lounge' ? 'tile-terrazzo' : 'wood-oak',
    );
  for (let col = 0; col < cols; col++) {
    const x = col ? bw + hall : 0;
    const divider = b.wall(col ? x : bw, 0, col ? x : bw, rear);
    b.wall(x, rear, x + bw, rear);
    for (let row = 0; row < rows; row++) {
      const y = row * bh,
        study = index === 4 && row === 0 && col === 1;
      if (row) b.wall(x, y, x + bw, y);
      b.open(divider, y + bh - 0.73, 'door-single', { width: 0.82, flip: !col });
      b.open(col ? ext[1] : ext[3], col ? y + bh * 0.48 : h - y - bh * 0.48, 'window');
      if (!row) b.open(ext[0], x + bw * 0.5, 'window');
      room(
        study ? 'Study' : 'Bedroom ' + (1 + row * cols + col - (index === 4 && row === 1 ? 1 : 0)),
        x,
        y,
        bw,
        bh,
      );
      if (study) {
        b.item('desk-home', x + bw / 2, 0.48);
        b.item('dining-chair', x + bw / 2, 1.23);
        b.item('bookshelf', x + bw - 0.28, 2, -90);
      } else {
        b.item('bed-double', x + bw / 2, y + 1.2, 0, { width: 1.5, depth: 2.02 });
        b.item('nightstand', x + bw / 2 - 0.99, y + 0.42, 0, { width: 0.4 });
        b.item('wardrobe', x + (col ? bw - 0.93 : 0.93), y + bh - 0.36, 180, { width: 1.52, depth: 0.56 });
      }
      b.item('fan-ceiling', x + bw / 2, y + bh / 2);
    }
  }
  const center = bw + hall / 2;
  b.open(b.wall(bw, 2.15, bw + hall, 2.15), hall / 2, 'door-sliding', { width: 0.78 });
  b.open(ext[0], center, 'window', { width: 0.75, sill: 1.65, height: 0.45 });
  room('Bath', bw, 0, hall, 2.15);
  room('Passage', bw, 2.15, hall, rear - 2.15);
  b.item('toilet', bw + 0.44, 0.5);
  b.item('shower', bw + 1.18, 0.5, 0, { width: 0.76, depth: 0.8 });
  b.item('vanity', bw + 0.31, 1.51, 90, { width: 0.6, depth: 0.4 });
  room('Kitchen & lounge', 0, rear, w, h - rear);
  b.open(ext[2], w - center, 'door-single');
  b.open(ext[2], w - 1.48, 'window-wide', { width: 1.7 });
  b.open(ext[1], rear + 1.45, 'window');
  b.item('sofa-3', 0.6, rear + 1.65, 90, { width: 2.05, depth: 0.85 });
  b.item('coffee-table', 1.85, rear + 1.65, 90, { width: 1.04, depth: 0.55 });
  b.item('fridge', w - 0.49, rear + 0.58);
  b.item('k-sink', w - 0.4, rear + 1.66, -90, { width: 1.1 });
  b.item('stove', w - 0.4, rear + 2.74, -90);
  if (cols === 2) b.item('dining-table-4', w - 2.48, rear + 1.95);
  b.item('coast-console', center - 1.55, rear + 0.3);
  b.item('net-router', center - 1.55, rear + 0.3, 0, { elevation: 0.86 });
  if (D - back - h > 2.8) b.plant('areca', 0.85, h + 2, 0.78);
  if (index === 5) b.item('joali-2', 1.6, h + 0.78);
  if (index >= 6) b.plant('lime', w - 1.4, h + 2);
  if (index === 7) b.item('coast-cabana', w / 2, h + 3);
  b.p.roofs.push(
    makeRoof(
      b.level,
      ext.map((w) => w.a),
      index % 2 ? 'hip' : 'flat',
      { overhang: 0.25 },
    ),
  );
  return b.p;
}

export const TEMPLATES = [
  { id: 'studio', name: 'Studio', desc: "24' × 18' studio with bathroom, kitchenette and sleeping area", build: studioTemplate },
  { id: 'island', name: '2BR Island Home', desc: 'Coral-stone home with verandah, boundary wall and tropical garden', build: islandHomeTemplate },
  { id: 'office', name: 'Modern Office', desc: 'Open-plan office with pods, glass conference room, reception and pantry', build: officeTemplate },
  { id: 'two-storey', name: 'Two-storey Home', desc: 'Island home with a 1st floor, staircase and roof terrace', build: twoStoreyTemplate },
];
