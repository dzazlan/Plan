import type { Project } from '../core/types';
import { polygonArea, wallLength } from '../core/geometry';
import { WALL_MATERIALS } from '../core/materials';
import type { PriceItem } from './prices';
import { MEP_KINDS, mepTakeoff, type MepTakeoff } from '../mep/mep';
import { ELEMENT_NAMES, memberLength, memberVolume, structuralMembers, type ElementKind } from '../structure/elements';
import { roofBase, roofModel, roofStats } from '../structure/roof';
import { isDoor } from '../core/factory';
import { PIECE_LENGTH, TIMBER, TIMBER_SIZES, ceilingTakeoff, type CeilingTakeoff } from '../ceiling/ceiling';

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
  structure: StructureTakeoff;
  ceiling: CeilingTakeoff;
}

export interface StructureTakeoff {
  rows: { kind: ElementKind | 'roof-slab'; name: string; concrete: number; steel: number; length: number; count: number }[];
  concrete: number;
  steel: number;
  excavation: number;
  formwork: number;
  doorFrames: number;
  windowFrames: number;
  roofPlan: number;
  roofSurface: number;
}

// Reinforcement ratios (kg of bar per m³ of concrete), typical for small RC frames.
const STEEL_RATIO: Record<ElementKind | 'roof-slab', number> = { pad: 60, strip: 40, fwall: 0, plinth: 110, column: 160, ring: 110, lintel: 90, 'roof-slab': 90 };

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
  }

  // Ceilings: pine grid with PVC, gypsum or plywood under it
  const ceiling = ceilingTakeoff(p);
  ceilingArea = ceiling.area;
  for (const s of TIMBER_SIZES) {
    const m = ceiling.timber[s];
    if (m > 0) add(TIMBER[s].priceId, (m * 1.1) / PIECE_LENGTH, 'ceiling joists, battens & wall battens (+10% offcuts)');
  }
  const timberM = TIMBER_SIZES.reduce((t, s) => t + ceiling.timber[s], 0);
  add('timber-treatment', timberM * 0.045, 'ceiling timber, 2 coats');
  add('ceiling-hanger', ceiling.hangers, 'joists hung from the roof');
  add('ceiling-fixings', ceiling.area, 'ceiling grid & boards');
  const gyp = ceiling.areaByFinish.gypsum;
  if (gyp > 0) {
    add('gypsum-board', (gyp / 2.88) * WASTE, 'gypsum ceilings');
    add('drywall-screw', (gyp * 16) / 1000, 'gypsum ceilings');
    add('joint-tape', (gyp * 1.5) / 75, 'gypsum ceiling joints');
    add('joint-compound', (gyp * 0.5) / 20, 'gypsum ceiling joints & screw heads');
    add('gypsum-cornice', ceiling.perimeterByFinish.gypsum * 1.05, 'gypsum ceilings');
    paintInt += gyp;
  }
  if (ceiling.areaByFinish.pvc > 0) {
    add('pvc-panel', ceiling.areaByFinish.pvc * 1.1, 'PVC ceilings (+10% cuts)');
    add('pvc-trim', ceiling.perimeterByFinish.pvc * 1.05, 'PVC ceilings');
  }
  if (ceiling.areaByFinish.plywood > 0) {
    add('plywood-ceiling', (ceiling.areaByFinish.plywood / 2.97) * WASTE, 'plywood ceilings');
    add('timber-beading', ceiling.perimeterByFinish.plywood * 1.05, 'plywood ceilings');
    paintInt += ceiling.areaByFinish.plywood;
  }

  // Roof covering over the highest occupied level when there is no explicit roof level
  if (!p.levels.some((l) => isRoofLevel(l.id)) && !p.roofs.length) {
    const top = [...p.levels].sort((a, b) => b.elevation - a.elevation).find((l) => p.rooms.some((r) => r.levelId === l.id));
    if (top) {
      const a = p.rooms.filter((r) => r.levelId === top.id && r.showCeiling).reduce((s, r) => s + Math.abs(polygonArea(r.points)), 0);
      roofArea += a * 1.15; // pitch + overhang allowance
      add('roof-sheet', a * 1.15 * WASTE, 'pitched roof covering');
      add('roof-truss', a * 1.15, 'roof structure');
    }
  }

  // Structure: foundations, pillars, beams, lintels, frames and roofs
  const st: StructureTakeoff = { rows: [], concrete: 0, steel: 0, excavation: 0, formwork: 0, doorFrames: 0, windowFrames: 0, roofPlan: 0, roofSurface: 0 };
  const rows = new Map<string, StructureTakeoff['rows'][number]>();
  const fDepth = p.structure.foundationDepth;
  for (const m of structuralMembers(p)) {
    const vol = memberVolume(m);
    const L = memberLength(m);
    const h = (m.top[0] - m.bottom[0] + m.top[1] - m.bottom[1]) / 2;
    const r = rows.get(m.kind) ?? { kind: m.kind, name: ELEMENT_NAMES[m.kind], concrete: 0, steel: 0, length: 0, count: 0 };
    r.count += 1;
    r.length += m.kind === 'column' ? h : L;
    if (m.kind === 'fwall') {
      add('block-6', L * h * BLOCKS_PER_M2 * WASTE, 'foundation blockwork');
      mortarM3 += L * h * MORTAR_M3_PER_M2_BLOCK * 1.3;
      blockM2 += L * h;
    } else {
      r.concrete += vol;
      r.steel += vol * STEEL_RATIO[m.kind];
      if (m.kind === 'column') st.formwork += 2 * (L + m.width) * h;
      else if (m.kind === 'pad') st.formwork += 4 * L * h;
      else if (m.kind === 'lintel') st.formwork += (2 * h + m.width) * L;
      else st.formwork += 2 * h * L;
    }
    if (m.kind === 'pad') st.excavation += (L + 0.3) * (m.width + 0.3) * fDepth;
    if (m.kind === 'strip') st.excavation += (m.width + 0.3) * L * fDepth;
    rows.set(m.kind, r);
  }
  for (const o of p.openings) {
    if (o.kind === 'opening') continue;
    if (isDoor(o.kind)) st.doorFrames += 1;
    else st.windowFrames += 1;
  }
  for (const rf of p.roofs) {
    if (rf.points.length < 3) continue;
    const rm = roofModel(roofBase(p, rf), rf);
    const rs = roofStats(rm);
    st.roofPlan += rs.planArea;
    st.roofSurface += rs.slopeArea;
    roofArea += rs.slopeArea;
    if (rf.type === 'flat') {
      const vol = rs.planArea * rf.thickness;
      const r = rows.get('roof-slab') ?? { kind: 'roof-slab' as const, name: 'Roof slab', concrete: 0, steel: 0, length: 0, count: 0 };
      r.concrete += vol;
      r.steel += vol * STEEL_RATIO['roof-slab'];
      r.count += 1;
      rows.set('roof-slab', r);
      st.formwork += rs.planArea;
      add('waterproofing', rs.planArea * WASTE, 'flat roof');
      if (rf.parapet > 0) {
        let per = 0;
        for (let i = 0; i < rm.eave.length; i++) per += Math.hypot(rm.eave[(i + 1) % rm.eave.length].x - rm.eave[i].x, rm.eave[(i + 1) % rm.eave.length].y - rm.eave[i].y);
        add('block-6', per * rf.parapet * BLOCKS_PER_M2 * WASTE, 'parapet walls');
        mortarM3 += per * rf.parapet * MORTAR_M3_PER_M2_BLOCK;
        plasterFaces += per * rf.parapet * 2;
        paintExt += per * rf.parapet * 2;
      }
    } else {
      add(rf.covering === 'tile' ? 'roof-tile' : 'roof-sheet', rs.slopeArea * WASTE, `${rf.type} roof covering`);
      add('roof-truss', rs.planArea, 'roof structure');
    }
  }
  st.rows = [...rows.values()];
  st.concrete = st.rows.reduce((s, r) => s + r.concrete, 0);
  st.steel = st.rows.reduce((s, r) => s + r.steel, 0);
  concreteM3 += st.concrete;
  add('rebar', st.steel, 'footings, pillars & beams');
  add('excavation', st.excavation, 'footing trenches & pits');
  add('formwork', st.formwork, 'pillars, beams & footings');
  add('door-frame', st.doorFrames, 'one per door');
  add('window-frame', st.windowFrames, 'one per window');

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

  // Network & data (equipment such as racks, routers and APs is priced with the items)
  const net = mep.network;
  add(MEP_KINDS.data.priceId, mep.length.data * W, 'Cat6 home runs');
  add(MEP_KINDS.fiber.priceId, mep.length.fiber * W, 'fibre drop');
  add('conduit-20', (mep.length.data + mep.length.fiber) * W, 'network conduit');
  add('rj45-keystone', net.lanPorts, 'one per LAN port');
  add('lan-faceplate', net.faceplates, 'LAN wall plates');
  add('patch-cord', net.patchPanels || net.switches ? net.switchPortsNeeded : 0, 'patch panel to switch');
  add('rj45-plug', net.poeDevices * 2, 'AP and camera cable ends');
  add('fiber-connector', mep.length.fiber > 0 ? 2 : 0, 'fibre box and ONT ends');

  return {
    work: { blockM2, plasterM2: plasterFaces, concreteM3, tileM2, paintM2: paintInt + paintExt, ceilingM2: ceilingArea, openings: p.openings.length },
    mep,
    structure: st,
    ceiling,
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
