import type { Project } from '../core/types';
import { polygonArea, wallLength } from '../core/geometry';
import { WALL_MATERIALS } from '../core/materials';
import type { PriceItem } from './prices';
import { MEP_KINDS, mepTakeoff, type MepTakeoff } from '../mep/mep';

export interface QuantityLine {
  priceId: string;
  qty: number;
  note: string;
}

export interface Takeoff {
  floorArea: number;
  roomAreas: { name: string; level: string; area: number }[];
  wallLength: number;
  wallFaceArea: number;
  wallVolume: number;
  openingsArea: number;
  ceilingArea: number;
  roofArea: number;
  lines: QuantityLine[];
  /** Work quantities used to estimate labour days. */
  work: { blockM2: number; plasterM2: number; concreteM3: number; tileM2: number; paintM2: number; ceilingM2: number; openings: number };
  mep: MepTakeoff;
}

// Rates (per m² of single wall face unless noted). Conservative site rules of thumb.
const BLOCKS_PER_M2 = 12.5; // 400×200 blocks with 10 mm joints
const BRICKS_PER_M2_PER_100MM = 50;
const MORTAR_M3_PER_M2_BLOCK = 0.012;
const PLASTER_M3_PER_M2 = 0.015; // 12–15 mm render
const CEMENT_BAGS_PER_M3_MORTAR = 6.4; // 1:4 mix ≈ 320 kg/m³
const SAND_M3_PER_M3_MORTAR = 1.1;
const CONCRETE_CEMENT_BAGS_PER_M3 = 6.4; // 1:2:4
const CONCRETE_SAND = 0.44;
const CONCRETE_AGG = 0.88;
const STEEL_KG_PER_M3_SLAB = 80;
const STEEL_KG_PER_M3_GROUND = 35;
const PAINT_L_PER_M2 = 2 / 10; // 2 coats @ 10 m²/L
const PRIMER_L_PER_M2 = 1 / 12;
const WASTE = 1.07;

export function computeTakeoff(p: Project): Takeoff {
  const levelName = new Map(p.levels.map((l) => [l.id, l.name]));
  const lowest = Math.min(...p.levels.map((l) => l.elevation));
  const isRoofLevel = (id: string) => /roof/i.test(levelName.get(id) ?? '');
  const lineMap = new Map<string, QuantityLine>();
  const add = (priceId: string, qty: number, note: string) => {
    if (qty <= 0) return;
    const l = lineMap.get(priceId);
    if (l) {
      l.qty += qty;
      if (!l.note.includes(note)) l.note += `; ${note}`;
    } else lineMap.set(priceId, { priceId, qty, note });
  };

  let wallLen = 0;
  let faceArea = 0;
  let wallVol = 0;
  let openArea = 0;
  let mortarM3 = 0;
  let plasterFaces = 0;
  let paintInt = 0;
  let paintExt = 0;
  let concreteM3 = 0;
  let blockM2 = 0;
  let tileM2 = 0;

  for (const w of p.walls) {
    const L = wallLength(w);
    const avgH = (w.height + w.heightEnd) / 2;
    const ops = p.openings.filter((o) => o.wallId === w.id);
    const oa = ops.reduce((s, o) => s + o.width * o.height, 0);
    const net = Math.max(0, L * avgH - oa);
    wallLen += L;
    faceArea += net * 2;
    wallVol += net * w.thickness;
    openArea += oa;
    const kind = WALL_MATERIALS[w.material].estimate;
    if (kind === 'block' || kind === 'brick' || kind === 'coral' || kind === 'wood') blockM2 += net;
    if (w.material === 'tile') tileM2 += net;
    const exterior = w.material === 'boundary' || w.thickness >= 0.18;
    switch (kind) {
      case 'block': {
        add(w.thickness >= 0.13 ? 'block-6' : 'block-4', net * BLOCKS_PER_M2 * WASTE, 'blockwork');
        mortarM3 += net * MORTAR_M3_PER_M2_BLOCK;
        plasterFaces += net * 2;
        if (w.material === 'tile') {
          add('wall-tile', net * WASTE, 'tiled walls (one face)');
          add('tile-adhesive', net / 4, 'wall tiles');
          paintInt += net;
        } else if (exterior) {
          paintExt += net;
          paintInt += net;
        } else paintInt += net * 2;
        break;
      }
      case 'brick':
        add('brick', net * BRICKS_PER_M2_PER_100MM * (w.thickness / 0.1) * WASTE, 'brickwork');
        mortarM3 += net * MORTAR_M3_PER_M2_BLOCK * 1.6 * (w.thickness / 0.1);
        plasterFaces += net;
        paintInt += net;
        break;
      case 'coral':
        add('block-6', net * BLOCKS_PER_M2 * WASTE, 'core blockwork behind coral');
        add('coral-stone', net * WASTE, 'coral stone face');
        mortarM3 += net * MORTAR_M3_PER_M2_BLOCK * 2;
        plasterFaces += net;
        paintInt += net;
        break;
      case 'concrete':
        concreteM3 += net * w.thickness;
        add('rebar', net * w.thickness * 90, 'RC walls');
        plasterFaces += net * 2;
        if (exterior) {
          paintExt += net;
          paintInt += net;
        } else paintInt += net * 2;
        break;
      case 'drywall':
        add('gypsum-board', ((net * 2) / 2.88) * WASTE, 'drywall partitions');
        add('metal-stud', net, 'drywall framing');
        paintInt += net * 2;
        break;
      case 'glass':
        add('glass-10', net, 'glass partitions');
        break;
      case 'wood':
        add('wood-panel', net * 2 * WASTE, 'wood paneling');
        add('block-4', net * BLOCKS_PER_M2 * WASTE, 'backing wall');
        mortarM3 += net * MORTAR_M3_PER_M2_BLOCK;
        break;
    }
  }

  // floors, slabs, ceilings, roof
  let floorArea = 0;
  let ceilingArea = 0;
  let roofArea = 0;
  const roomAreas: Takeoff['roomAreas'] = [];
  for (const r of p.rooms) {
    if (r.points.length < 3) continue;
    const a = Math.abs(polygonArea(r.points));
    const lvl = p.levels.find((l) => l.id === r.levelId);
    const upper = (lvl?.elevation ?? 0) > lowest + 0.01;
    roomAreas.push({ name: r.name, level: levelName.get(r.levelId) ?? '', area: a });
    if (isRoofLevel(r.levelId)) {
      roofArea += a;
      concreteM3 += a * 0.15;
      add('rebar', a * 0.15 * STEEL_KG_PER_M3_SLAB, 'roof slab');
      add('floor-tile', a * WASTE, 'roof terrace tiling');
      tileM2 += a;
      add('tile-adhesive', a / 4, 'roof tiles');
      continue;
    }
    floorArea += a;
    if (upper) {
      concreteM3 += a * 0.15;
      add('rebar', a * 0.15 * STEEL_KG_PER_M3_SLAB, 'suspended slabs');
    } else {
      concreteM3 += a * 0.1;
      add('rebar', a * 0.1 * STEEL_KG_PER_M3_GROUND, 'ground slab mesh');
    }
    if (r.floor.startsWith('tile') || r.floor === 'marble' || r.floor === 'vinyl') {
      add('floor-tile', a * WASTE, 'floor tiling');
      tileM2 += a;
      add('tile-adhesive', a / 4, 'floor tiles');
    } else if (r.floor.startsWith('wood') || r.floor === 'deck') add('timber-floor', a * WASTE, 'timber floors');
    if (r.showCeiling) {
      ceilingArea += a;
      add('gypsum-board', (a / 2.88) * WASTE, 'gypsum ceilings');
      paintInt += a;
    }
  }

  // Roof covering over the highest occupied level when there is no explicit roof level
  if (!p.levels.some((l) => isRoofLevel(l.id))) {
    const top = [...p.levels].sort((a, b) => b.elevation - a.elevation).find((l) => p.rooms.some((r) => r.levelId === l.id));
    if (top) {
      const a = p.rooms.filter((r) => r.levelId === top.id && r.showCeiling).reduce((s, r) => s + Math.abs(polygonArea(r.points)), 0);
      roofArea += a * 1.15; // pitch + overhang allowance
      add('roof-sheet', a * 1.15 * WASTE, 'pitched roof covering');
      add('roof-truss', a * 1.15, 'roof structure');
    }
  }

  const mortarTotal = mortarM3 + plasterFaces * PLASTER_M3_PER_M2;
  add('cement', mortarTotal * CEMENT_BAGS_PER_M3_MORTAR + concreteM3 * CONCRETE_CEMENT_BAGS_PER_M3, 'mortar, plaster & concrete');
  add('river-sand', mortarTotal * SAND_M3_PER_M3_MORTAR + concreteM3 * CONCRETE_SAND, 'mortar, plaster & concrete');
  add('aggregate', concreteM3 * CONCRETE_AGG, 'concrete');
  const rebar = lineMap.get('rebar');
  if (rebar) add('binding-wire', rebar.qty * 0.01, 'rebar tying');
  add('paint-int', paintInt * PAINT_L_PER_M2, 'interior walls & ceilings');
  add('paint-ext', paintExt * PAINT_L_PER_M2, 'exterior faces');
  add('primer', (paintInt + paintExt) * PRIMER_L_PER_M2, 'all painted surfaces');

  // Electrical and plumbing
  const mep = mepTakeoff(p);
  const W = 1.1; // cable/pipe wastage and terminations
  for (const k of ['power', 'lighting'] as const) add(MEP_KINDS[k].priceId, mep.length[k] * W, `${MEP_KINDS[k].short.toLowerCase()} runs`);
  add('conduit-20', (mep.length.power + mep.length.lighting) * W, 'cable conduit');
  add('socket-13a', mep.points.socket, 'socket outlets');
  add('switch-plate', mep.points.switch, 'switches');
  add('light-point', mep.points.light, 'light points');
  add('ac-isolator', mep.points.ac, 'AC points');
  add('data-point', mep.points.data, 'data / TV points');
  add('db-board', mep.boards, 'distribution boards');
  if (mep.boards || mep.length.power || mep.length.lighting) add('mcb', mep.circuits.power + mep.circuits.lighting, 'one per circuit');
  for (const k of ['cold', 'hot', 'drain', 'vent'] as const) add(MEP_KINDS[k].priceId, mep.length[k] * W, `${MEP_KINDS[k].short.toLowerCase()} lines`);
  const bends = p.mep.filter((r) => MEP_KINDS[r.kind].group === 'plumbing').reduce((s, r) => s + Math.max(0, r.points.length - 2) + 1, 0);
  const fixtureCount = mep.fixtures.reduce((s, f) => s + f.count, 0);
  add('pipe-fittings', bends + fixtureCount * 3, 'bends, tees and fixture tails');
  add('angle-valve', fixtureCount, 'one per fixture');
  add('floor-drain', p.items.filter((i) => i.catalogId === 'plumb-drain').length, 'floor drains');
  add('main-valve', p.items.filter((i) => i.catalogId === 'plumb-inlet').length, 'water main');

  return {
    work: { blockM2, plasterM2: plasterFaces, concreteM3, tileM2, paintM2: paintInt + paintExt, ceilingM2: ceilingArea, openings: p.openings.length },
    mep,
    floorArea,
    roomAreas,
    wallLength: wallLen,
    wallFaceArea: faceArea,
    wallVolume: wallVol,
    openingsArea: openArea,
    ceilingArea,
    roofArea,
    lines: [...lineMap.values()],
  };
}

export function costLines(t: Takeoff, prices: PriceItem[]) {
  const byId = new Map(prices.map((p) => [p.id, p]));
  return t.lines
    .map((l) => {
      const p = byId.get(l.priceId);
      if (!p) return null;
      const qty = ['pc', 'bag', 'sheet'].includes(p.unit) ? Math.ceil(l.qty) : Math.round(l.qty * 100) / 100;
      return { ...l, qty, item: p, total: qty * p.price };
    })
    .filter((x): x is NonNullable<typeof x> => !!x)
    .sort((a, b) => a.item.category.localeCompare(b.item.category) || b.total - a.total);
}
