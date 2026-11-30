import type { Item, MepKind, MepRun, Project, Vec2 } from '../core/types';
import { dist, uid } from '../core/geometry';
import { generatorFor, paramReader } from '../furniture/registry';

export type MepGroup = 'electrical' | 'plumbing' | 'network';

export interface MepKindDef {
  label: string;
  short: string;
  group: MepGroup;
  color: string;
  dash?: number[];
  /** Height of the run above the level floor in 3D. */
  y: (levelHeight: number) => number;
  /** Price-list row for the run material. */
  priceId: string;
  size: string;
}

export const MEP_KINDS: Record<MepKind, MepKindDef> = {
  power: { label: 'Power circuit cable', short: 'Power', group: 'electrical', color: '#dc2626', y: (h) => h - 0.12, priceId: 'cable-2.5', size: '2.5 mm² twin + earth in conduit' },
  lighting: { label: 'Lighting circuit cable', short: 'Lighting', group: 'electrical', color: '#f59e0b', dash: [6, 3], y: (h) => h - 0.08, priceId: 'cable-1.5', size: '1.5 mm² twin + earth in conduit' },
  cold: { label: 'Cold water pipe', short: 'Cold water', group: 'plumbing', color: '#2563eb', y: () => 0.25, priceId: 'pipe-ppr-20', size: 'PPR 20 mm' },
  hot: { label: 'Hot water pipe', short: 'Hot water', group: 'plumbing', color: '#e11d48', dash: [8, 3, 2, 3], y: () => 0.32, priceId: 'pipe-ppr-20-hot', size: 'PPR 20 mm PN20' },
  drain: { label: 'Drain / waste pipe', short: 'Drain', group: 'plumbing', color: '#78350f', y: () => 0.03, priceId: 'pipe-upvc-110', size: 'uPVC 50–110 mm' },
  vent: { label: 'Vent pipe', short: 'Vent', group: 'plumbing', color: '#16a34a', dash: [3, 3], y: (h) => h - 0.25, priceId: 'pipe-upvc-50', size: 'uPVC 50 mm' },
  data: { label: 'Network cable (Cat6)', short: 'Cat6 data', group: 'network', color: '#7c3aed', dash: [4, 2], y: (h) => h - 0.16, priceId: 'cable-cat6', size: 'Cat6 UTP in 20 mm conduit, one cable per port' },
  fiber: { label: 'Fibre optic drop cable', short: 'Fibre', group: 'network', color: '#0d9488', dash: [10, 3, 2, 3], y: (h) => h - 0.2, priceId: 'cable-fiber-drop', size: 'FTTH drop cable (1–2 core) in conduit' },
};

export const MEP_ORDER: MepKind[] = ['power', 'lighting', 'cold', 'hot', 'drain', 'vent', 'data', 'fiber'];

export const MEP_GROUP_LABEL: Record<MepGroup, string> = { electrical: 'electrical', plumbing: 'plumbing', network: 'network' };

export type ElecPoint = 'socket' | 'switch' | 'light' | 'ac' | 'data' | 'db';
export interface PlumbNeeds {
  cold: boolean;
  hot: boolean;
  drain: boolean;
  label: string;
}
export type PlumbSource = 'inlet' | 'heater' | 'drain';

/** What an item needs from the electrical system, if anything. Gangs counts sockets on a plate. */
export function elecPoint(it: Item): { kind: ElecPoint; count: number } | null {
  const id = it.catalogId;
  if (id === 'elec-db') return { kind: 'db', count: 1 };
  if (id === 'elec-outlet') {
    const g = generatorFor(id)!;
    const p = paramReader(g, it.customParams);
    const k = p.s('kind');
    const n = p.n('gangs');
    if (k === 'switch') return { kind: 'switch', count: 1 };
    if (k === 'data') return { kind: 'data', count: n };
    if (k === 'ac') return { kind: 'ac', count: 1 };
    return { kind: 'socket', count: k === 'combo' ? Math.max(1, n - 1) : n };
  }
  if (id.startsWith('light-') || id === 'fan-ceiling' || id === 'b-mirror-led' || ['ceiling-light', 'pendant-light', 'spot-light', 'floor-lamp', 'garden-light'].includes(id)) {
    // Floor lamps plug into a socket rather than a lighting circuit.
    return id === 'light-floor-lamp' || id === 'floor-lamp' ? null : { kind: 'light', count: 1 };
  }
  if (id === 'ac-split-indoor') return { kind: 'ac', count: 1 };
  if (['net-rack', 'net-router', 'net-switch'].includes(id)) return { kind: 'socket', count: id === 'net-rack' ? 2 : 1 };
  if (id === 'net-fiber-box') {
    const p = paramReader(generatorFor(id)!, it.customParams);
    return p.s('kind') === 'atb' ? null : { kind: 'socket', count: 1 };
  }
  if (['k-oven-stove', 'k-dishwasher', 'k-hood', 'b-towel-warmer', 'plumb-heater', 'washing-machine', 'stove'].includes(id)) return { kind: 'socket', count: 1 };
  return null;
}

/** Network role of an item: hubs (rack, patch panel, switch, router) feed endpoints; the fibre box feeds the hub. */
export type NetRole = 'rack' | 'patch' | 'switch' | 'router' | 'fiber' | 'lan' | 'ap' | 'cctv';

export function netPoint(it: Item): { role: NetRole; ports: number } | null {
  const id = it.catalogId;
  const g = generatorFor(id);
  const rd = () => paramReader(g!, it.customParams);
  switch (id) {
    case 'net-rack':
      return { role: 'rack', ports: rd().b('patch') ? 24 : 0 };
    case 'net-patch-panel':
      return { role: 'patch', ports: Number(rd().s('ports')) || 24 };
    case 'net-switch':
      return { role: 'switch', ports: Number(rd().s('ports')) || 8 };
    case 'net-router':
      return { role: 'router', ports: 4 };
    case 'net-fiber-box':
      return { role: 'fiber', ports: rd().n('ports') };
    case 'net-socket':
      return { role: 'lan', ports: rd().n('ports') };
    case 'net-ap':
      return { role: 'ap', ports: 1 };
    case 'net-cctv':
      return { role: 'cctv', ports: 1 };
    case 'elec-outlet': {
      const p = rd();
      return p.s('kind') === 'data' ? { role: 'lan', ports: p.n('gangs') } : null;
    }
  }
  return null;
}

const HUB_ORDER: NetRole[] = ['rack', 'patch', 'switch', 'router'];
/** Points at the far end of a Cat6 home run. */
const ENDPOINT_ROLES: NetRole[] = ['lan', 'ap', 'cctv'];

const PLUMB: Record<string, PlumbNeeds> = {
  'b-toilet-bidet': { cold: true, hot: false, drain: true, label: 'WC + bidet spray' },
  'b-toilet-wallhung': { cold: true, hot: false, drain: true, label: 'Wall-hung WC' },
  'b-vanity-single': { cold: true, hot: true, drain: true, label: 'Basin' },
  'b-vanity-double': { cold: true, hot: true, drain: true, label: 'Double basin' },
  'b-shower-walkin': { cold: true, hot: true, drain: true, label: 'Shower' },
  'b-shower-corner': { cold: true, hot: true, drain: true, label: 'Shower' },
  'b-tub-freestanding': { cold: true, hot: true, drain: true, label: 'Bathtub' },
  'b-tub-alcove': { cold: true, hot: true, drain: true, label: 'Bathtub' },
  'k-sink': { cold: true, hot: true, drain: true, label: 'Kitchen sink' },
  'k-dishwasher': { cold: true, hot: false, drain: true, label: 'Dishwasher' },
  'k-fridge': { cold: false, hot: false, drain: false, label: 'Fridge' },
  'kitchen-island-bar': { cold: false, hot: false, drain: false, label: '' },
  'plumb-heater': { cold: true, hot: false, drain: false, label: 'Water heater feed' },
  // classic catalog
  toilet: { cold: true, hot: false, drain: true, label: 'WC' },
  vanity: { cold: true, hot: true, drain: true, label: 'Basin' },
  shower: { cold: true, hot: true, drain: true, label: 'Shower' },
  bathtub: { cold: true, hot: true, drain: true, label: 'Bathtub' },
  'sink-cabinet': { cold: true, hot: true, drain: true, label: 'Kitchen sink' },
  'washing-machine': { cold: true, hot: false, drain: true, label: 'Washing machine' },
};

export function plumbNeeds(it: Item): PlumbNeeds | null {
  if (it.catalogId === 'k-fridge') {
    const p = paramReader(generatorFor('k-fridge')!, it.customParams);
    return p.s('style') === 'french' || p.s('style') === 'sbs' ? { cold: true, hot: false, drain: false, label: 'Fridge water/ice' } : null;
  }
  const n = PLUMB[it.catalogId];
  return n && (n.cold || n.hot || n.drain) ? n : null;
}

export function plumbSource(it: Item): PlumbSource | null {
  if (it.catalogId === 'plumb-inlet') return 'inlet';
  if (it.catalogId === 'plumb-heater') return 'heater';
  if (it.catalogId === 'plumb-drain') return 'drain';
  return null;
}

export const runLength = (r: Pick<MepRun, 'points'>) => r.points.reduce((s, p, i) => (i ? s + dist(r.points[i - 1], p) : s), 0);

// ---------------------------------------------------------------------------
// Takeoff

export interface MepTakeoff {
  /** Plan + vertical drop length per kind, metres. */
  length: Record<MepKind, number>;
  points: Record<ElecPoint, number>;
  fixtures: { label: string; count: number }[];
  circuits: { power: number; lighting: number };
  boards: number;
  network: NetTakeoff;
}

export interface NetTakeoff {
  /** RJ45 ports at wall sockets (each needs its own Cat6 home run). */
  lanPorts: number;
  faceplates: number;
  aps: number;
  cameras: number;
  racks: number;
  patchPanels: number;
  switches: number;
  routers: number;
  fiberBoxes: number;
  /** Ports that need a switch port: wall ports + APs + cameras. */
  switchPortsNeeded: number;
  /** Ports available on placed switches. */
  switchPorts: number;
  poeDevices: number;
}

const DROP = 0.6; // fixture tail / wall drop allowance for pipes

export function mepTakeoff(p: Project): MepTakeoff {
  const length = Object.fromEntries(MEP_ORDER.map((k) => [k, 0])) as Record<MepKind, number>;
  for (const r of p.mep) length[r.kind] += runLength(r);
  const points: Record<ElecPoint, number> = { socket: 0, switch: 0, light: 0, ac: 0, data: 0, db: 0 };
  const fx = new Map<string, number>();
  const levelH = new Map(p.levels.map((l) => [l.id, l.height]));
  for (const it of p.items) {
    const e = elecPoint(it);
    if (e) {
      points[e.kind] += e.count;
      // Vertical drop from the ceiling void to the point, for the circuit that feeds it.
      if (e.kind !== 'db' && e.kind !== 'data') {
        const h = levelH.get(it.levelId) ?? 3;
        const drop = Math.max(0.2, h - it.elevation - it.height / 2);
        if (p.mep.some((r) => r.levelId === it.levelId && MEP_KINDS[r.kind].group === 'electrical')) length[e.kind === 'light' || e.kind === 'switch' ? 'lighting' : 'power'] += drop;
      }
    }
    const n = plumbNeeds(it);
    if (n) {
      if (n.label) fx.set(n.label, (fx.get(n.label) ?? 0) + 1);
      const drawn = (k: MepKind) => p.mep.some((r) => r.levelId === it.levelId && r.kind === k);
      if (n.cold && drawn('cold')) length.cold += DROP;
      if (n.hot && drawn('hot')) length.hot += DROP;
      if (n.drain && drawn('drain')) length.drain += DROP * 0.5;
    }
  }
  // Network: multiply each data run by the ports at its socket end, add drops at both ends.
  const net: NetTakeoff = { lanPorts: 0, faceplates: 0, aps: 0, cameras: 0, racks: 0, patchPanels: 0, switches: 0, routers: 0, fiberBoxes: 0, switchPortsNeeded: 0, switchPorts: 0, poeDevices: 0 };
  const netItems = p.items.map((it) => ({ it, n: netPoint(it) })).filter((x): x is { it: Item; n: NonNullable<ReturnType<typeof netPoint>> } => !!x.n);
  for (const { it, n } of netItems) {
    if (n.role === 'lan') {
      net.lanPorts += n.ports;
      net.faceplates++;
    } else if (n.role === 'ap') net.aps++;
    else if (n.role === 'cctv') net.cameras++;
    else if (n.role === 'rack') {
      net.racks++;
      const r = paramReader(generatorFor('net-rack')!, it.customParams);
      if (r.b('patch')) net.patchPanels++;
      if (r.b('switch')) {
        net.switches++;
        net.switchPorts += 24;
      }
      if (r.b('router')) net.routers++;
    } else if (n.role === 'patch') net.patchPanels++;
    else if (n.role === 'switch') {
      net.switches++;
      net.switchPorts += n.ports;
    } else if (n.role === 'router') net.routers++;
    else if (n.role === 'fiber') net.fiberBoxes++;
  }
  net.poeDevices = net.aps + net.cameras;
  net.switchPortsNeeded = net.lanPorts + net.poeDevices;
  length.data = 0;
  length.fiber = 0;
  for (const r of p.mep) {
    if (r.kind !== 'data' && r.kind !== 'fiber') continue;
    const h = levelH.get(r.levelId) ?? 3;
    const ends = [r.points[0], r.points[r.points.length - 1]];
    let mult = 1;
    let drop = 0;
    for (const e of ends) {
      const at = netItems.find(({ it }) => it.levelId === r.levelId && dist(it, e) < Math.max(0.2, Math.min(it.width, it.depth) / 2 + 0.1));
      if (at && r.kind === 'data' && at.n.role === 'lan') mult = Math.max(mult, at.n.ports);
      drop += at ? Math.max(0.2, h - at.it.elevation - at.it.height / 2) : 0.5;
    }
    length[r.kind] += (runLength(r) + drop) * mult;
  }
  return {
    network: net,
    length,
    points,
    fixtures: [...fx.entries()].map(([label, count]) => ({ label, count })),
    // Rule of thumb: one radial power circuit per ~8 sockets, one lighting circuit per ~10 points, each AC on its own.
    circuits: { power: Math.ceil(points.socket / 8) + points.ac, lighting: Math.ceil((points.light + points.switch) / 10) },
    boards: points.db,
  };
}

// ---------------------------------------------------------------------------
// Auto-routing: orthogonal home runs from each service source to every point on a level.

function lRoute(a: Vec2, b: Vec2): Vec2[] {
  if (Math.abs(a.x - b.x) < 0.02 || Math.abs(a.y - b.y) < 0.02) return [{ ...a }, { ...b }];
  return [{ ...a }, { x: b.x, y: a.y }, { ...b }];
}

function nearest(items: Item[], p: Vec2): Item | undefined {
  let best: Item | undefined;
  let bd = Infinity;
  for (const it of items) {
    const d = dist(it, p);
    if (d < bd) {
      bd = d;
      best = it;
    }
  }
  return best;
}

/** Builds runs for one level. Returns the runs and any missing sources by name. */
export function autoRoute(p: Project, levelId: string, group: MepGroup): { runs: MepRun[]; missing: string[] } {
  const items = p.items.filter((i) => i.levelId === levelId);
  const runs: MepRun[] = [];
  const missing: string[] = [];
  const add = (kind: MepKind, a: Vec2, b: Vec2) => {
    if (dist(a, b) > 0.05) runs.push({ id: uid('mep'), levelId, kind, points: lRoute(a, b) });
  };
  if (group === 'network') {
    const net = items.map((it) => ({ it, n: netPoint(it) })).filter((x) => x.n) as { it: Item; n: NonNullable<ReturnType<typeof netPoint>> }[];
    let hub: Item | undefined;
    for (const role of HUB_ORDER) {
      hub = net.find((x) => x.n.role === role)?.it;
      if (hub) break;
    }
    if (!hub) return { runs, missing: ['a network rack, switch or router'] };
    const near = (it: Item) => dist(it, hub!) < 0.8; // sits in or beside the hub, patched locally
    for (const { it, n } of net) {
      if (it === hub || near(it)) continue;
      if (n.role === 'fiber') add('fiber', it, hub);
      else if (ENDPOINT_ROLES.includes(n.role) || n.role === 'switch' || n.role === 'router' || n.role === 'patch') add('data', hub, it);
    }
    return { runs, missing };
  }
  if (group === 'electrical') {
    const db = items.find((i) => i.catalogId === 'elec-db');
    if (!db) return { runs, missing: ['a distribution board (DB)'] };
    for (const it of items) {
      const e = elecPoint(it);
      if (!e || e.kind === 'db' || e.kind === 'data') continue;
      add(e.kind === 'light' || e.kind === 'switch' ? 'lighting' : 'power', db, it);
    }
  } else {
    const inlets = items.filter((i) => i.catalogId === 'plumb-inlet');
    const heaters = items.filter((i) => i.catalogId === 'plumb-heater');
    const drains = items.filter((i) => i.catalogId === 'plumb-drain');
    for (const it of items) {
      const n = plumbNeeds(it);
      if (!n) continue;
      if (n.cold) {
        const s = nearest(inlets, it);
        if (s) add('cold', s, it);
        else if (!missing.includes('a water main / tank feed')) missing.push('a water main / tank feed');
      }
      if (n.hot) {
        const s = nearest(heaters, it);
        if (s) add('hot', s, it);
        else if (!missing.includes('a water heater')) missing.push('a water heater');
      }
      if (n.drain) {
        const s = nearest(drains, it);
        if (s) add('drain', it, s);
        else if (!missing.includes('a floor drain or gully')) missing.push('a floor drain or gully');
      }
    }
    // One vent per drain point that serves a WC.
    for (const d of drains) {
      if (items.some((i) => /toilet/.test(i.catalogId) && nearest(drains, i) === d)) runs.push({ id: uid('mep'), levelId, kind: 'vent', points: [{ x: d.x, y: d.y }, { x: d.x + 0.3, y: d.y }] });
    }
  }
  return { runs, missing };
}
