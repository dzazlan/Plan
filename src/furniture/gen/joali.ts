import * as THREE from 'three';
import type { Item } from '../../core/types';
import type { Sym } from '../../editor2d/symbols';
import { Kit, slingGeometry, mark, type V3 } from '../kit';
import type { FinishId, GenCtx, Generator, ParamDef, ParamReader, PlanCtx } from '../types';
import { PT, R, L, opt } from '../common';

// Maldivian joali: a tubular steel (or timber) frame with tall rear posts, low
// front posts, sloped side/divider bars per seat, base runners on the floor and
// rope netting slung from the top rear rail down to the lower front rail.

const SEAT_W = 0.62;

const PAINTS: Record<string, string> = {
  brown: '#6b4a32',
  white: '#f2f1ec',
  black: '#26272a',
  blue: '#2f5f9e',
  green: '#3c7a4a',
};

const ROPES: Record<string, FinishId> = { nylon: 'rope-nylon', coir: 'rope-coir', stripe: 'rope-striped' };
const ROPE_COLORS: Record<string, string> = { nylon: '#f4f2ec', coir: '#a8794a', stripe: '#d6453d' };

const parts = () => [
  PT.custom('frame', 'Frame', 'painted-steel', PAINTS.brown, ['painted-steel', 'matte-black', 'brushed-steel', 'wood-teak', 'wood-oak', 'wood-walnut']),
  PT.custom('rope', 'Rope netting', 'rope-nylon', ROPE_COLORS.nylon, ['rope-nylon', 'rope-coir', 'rope-striped']),
];

const seatParam = (def: number, max = 7): ParamDef => ({ key: 'seats', label: 'Seats', kind: 'int', min: 1, max, def });

const frameParams = (): ParamDef[] => [
  { key: 'build', label: 'Frame', kind: 'select', def: 'steel', options: opt(['steel', 'Tubular steel'], ['wood', 'Natural wood']) },
  { key: 'paint', label: 'Frame colour', kind: 'select', def: 'brown', options: opt(['brown', 'Brown'], ['white', 'White'], ['black', 'Black'], ['blue', 'Blue'], ['green', 'Green']) },
  { key: 'rope', label: 'Rope', kind: 'select', def: 'nylon', options: opt(['nylon', 'White nylon'], ['coir', 'Natural coir'], ['stripe', 'Multi-colour stripe']) },
];

/** Keep the frame and rope part finishes in step with the quick selectors. */
function frameOnParam(item: Item, key: string, p: ParamReader, extraW: number) {
  const pm = { ...(item.partMaterials ?? {}) };
  if (key === 'seats') item.width = p.n('seats') * SEAT_W + extraW;
  if (key === 'build' || key === 'paint') {
    pm.frame = p.s('build') === 'wood' ? { finish: 'wood-teak', color: '#9a6a3c' } : { finish: 'painted-steel', color: PAINTS[p.s('paint')] ?? PAINTS.brown };
  }
  if (key === 'rope') pm.rope = { finish: ROPES[p.s('rope')] ?? 'rope-nylon', color: ROPE_COLORS[p.s('rope')] ?? ROPE_COLORS.nylon };
  item.partMaterials = pm;
}

interface FrameOpts {
  w: number;
  d: number;
  /** Rear post height. */
  H: number;
  /** Front rail height. */
  F: number;
  seats: number;
  /** Floor runners (standing) or a bottom stretcher (hanging). */
  runners: boolean;
}

/** Builds the joali seat frame and netting into k, centred on x/z with its base at y = 0. */
function joaliSeat(c: GenCtx, k: Kit, o: FrameOpts) {
  const wood = c.s('build') === 'wood';
  const fm = c.mat('frame');
  const rod = (a: V3, b: V3) => (wood ? k.bar(a, b, 0.042, fm) : k.tube(a, b, 0.016, fm, 10));
  const zr = -o.d / 2 + 0.07;
  const zf = o.d / 2 - 0.07;
  const lean = 0.07; // rear posts lean back
  const x0 = -o.w / 2 + 0.04;
  const x1 = o.w / 2 - 0.04;
  const bay = (x1 - x0) / o.seats;
  const rearAt = (y: number) => zr - (lean * y) / o.H;
  const armY = o.F + Math.min(0.24, (o.H - o.F) * 0.45);

  for (let i = 0; i <= o.seats; i++) {
    const x = x0 + i * bay;
    rod([x, 0, zr], [x, o.H, rearAt(o.H)]); // tall rear post
    rod([x, 0, zf], [x, o.F, zf]); // low front post
    rod([x, o.F, zf], [x, armY, rearAt(armY)]); // sloped side / divider bar
    if (o.runners) rod([x, 0.02, zf + 0.05], [x, 0.02, zr - 0.04]); // base runner
    else rod([x, 0.04, zf], [x, 0.04, zr]);
    if (!wood) {
      k.sphere(0.021, x, o.H, rearAt(o.H), fm); // post caps
      k.sphere(0.02, x, o.F, zf, fm);
    }
  }
  rod([x0, o.H - 0.02, rearAt(o.H)], [x1, o.H - 0.02, rearAt(o.H)]); // top rear rail
  rod([x0, o.F - 0.02, zf], [x1, o.F - 0.02, zf]); // lower front rail
  const by = o.runners ? 0.05 : 0.04;
  rod([x0, by, zr], [x1, by, zr]);
  rod([x0, by, zf], [x1, by, zf]);

  // Rope netting, one sling per seat bay.
  const rope = c.mat('rope');
  const yTop = o.H - 0.04;
  const len = Math.hypot(yTop - o.F, zf - rearAt(yTop));
  for (let i = 0; i < o.seats; i++) {
    const cx = x0 + (i + 0.5) * bay;
    const sw = bay - 0.04;
    const geo = slingGeometry(sw, { y: yTop, z: rearAt(yTop) + 0.01 }, { y: o.F - 0.02, z: zf - 0.01 }, Math.min(0.2, len * 0.2), sw * 9, len * 9);
    const mesh = new THREE.Mesh(geo, rope);
    mesh.position.x = cx;
    k.add(mesh);
  }
}

function seatPlan(c: PlanCtx, x0: number, x1: number, y0: number, y1: number, seats: number): Sym[] {
  const out: Sym[] = [R(x0, y0, x1 - x0, y1 - y0, { r: 0.02 })];
  const bay = (x1 - x0) / seats;
  for (let i = 1; i < seats; i++) out.push(L([x0 + i * bay, y0, x0 + i * bay, y1]));
  // Sling hatch: a few diagonal rope lines in each bay.
  for (let i = 0; i < seats; i++) {
    const a = x0 + i * bay + 0.06;
    const b = a + bay - 0.12;
    out.push(L([a, y0 + 0.1, b, y1 - 0.12], false, { dash: true }));
    out.push(L([b, y0 + 0.1, a, y1 - 0.12], false, { dash: true }));
  }
  out.push(L([x0, y1 - 0.06, x1, y1 - 0.06]));
  void c;
  return out;
}

function standing(n: number): Generator {
  const w = n * SEAT_W + 0.12;
  return {
    id: `joali-${n}`,
    name: n === 1 ? 'Joali, 1 seat' : `Joali, ${n} seats`,
    category: 'Maldivian Joali & Outdoor Seating',
    tags: 'joali jolhi maldives rope net outdoor bench',
    size: [w, 0.95, 0.95],
    parts: parts(),
    params: [seatParam(n), ...frameParams(), { key: 'frontH', label: 'Front rail height', kind: 'length', min: 0.3, max: 0.55, def: 0.42 }],
    onParam: (item, key, p) => frameOnParam(item, key, p, 0.12),
    build: (c) => joaliSeat(c, c.k, { w: c.w, d: c.d, H: c.h, F: Math.min(c.n('frontH'), c.h - 0.2), seats: c.n('seats'), runners: true }),
    plan: (c) => seatPlan(c, -c.w / 2, c.w / 2, -c.d / 2, c.d / 2, c.n('seats')),
  };
}

const swingParams = (maxLen = 3, defLen = 1.2): ParamDef[] => [
  { key: 'ropeLen', label: 'Suspension rope length', kind: 'length', min: 0.3, max: maxLen, def: defLen },
  { key: 'ropeThick', label: 'Rope thickness', kind: 'range', min: 8, max: 40, step: 1, def: 18, suffix: 'mm' },
  { key: 'hang', label: 'Hangs by', kind: 'select', def: 'rope', options: opt(['rope', 'Rope'], ['chain', 'Chain']) },
  { key: 'sway', label: 'Sway animation', kind: 'bool', def: true },
];

const SEAT_FH = 0.85; // hanging seat frame height
const SEAT_D = 0.82;

/** Hangs a joali seat from a pivot at local (0, topY, 0); ropes rise to mount points at ±mx. */
function hangSeat(c: GenCtx, topY: number, mx: number, seatW: number) {
  const ropeLen = c.n('ropeLen');
  const base = Math.max(0.1, topY - ropeLen - SEAT_FH);
  const pivot = c.k.sub(0, topY, 0);
  const seat = pivot.sub(0, base - topY, 0);
  joaliSeat(c, seat, { w: seatW, d: SEAT_D, H: SEAT_FH, F: 0.38, seats: c.n('seats'), runners: false });
  const r = c.n('ropeThick') / 2000;
  const chain = c.s('hang') === 'chain';
  const hm = chain ? c.mat('chain') : c.mat('suspension');
  const yRear = base - topY + SEAT_FH;
  const yFront = base - topY + 0.38;
  const zr = -SEAT_D / 2 + 0.07 - 0.07;
  const zf = SEAT_D / 2 - 0.07;
  for (const s of [-1, 1]) {
    const x = s * (seatW / 2 - 0.04);
    const top: V3 = [s * mx, 0, 0];
    for (const p of [[x, yRear, zr], [x, yFront, zf]] as V3[]) {
      if (chain) {
        const links = Math.max(4, Math.round(Math.hypot(p[0] - top[0], p[1], p[2]) / 0.05));
        for (let j = 0; j < links; j++) {
          const t = (j + 0.5) / links;
          const m = new THREE.Mesh(new THREE.TorusGeometry(0.014, r * 0.45, 5, 10), hm);
          m.position.set(top[0] + (p[0] - top[0]) * t, p[1] * t, p[2] * t);
          m.rotation.set(Math.PI / 2, j % 2 ? Math.PI / 2 : 0, 0);
          pivot.add(m);
        }
      } else pivot.tube(top, p, r, hm, 6);
    }
    pivot.sphere(r * 2.2, s * mx, -r, 0, hm);
  }
  if (c.b('sway')) mark(pivot.g, { kind: 'sway', amp: 0.09, period: 3.2 });
}

const hangParts = () => [
  ...parts(),
  PT.custom('suspension', 'Suspension rope', 'rope-coir', '#a8794a', ['rope-nylon', 'rope-coir', 'fabric']),
  PT.custom('chain', 'Chain', 'brushed-steel', '#b8bcc1', ['brushed-steel', 'chrome', 'matte-black', 'brass']),
  PT.custom('support', 'Branch / beam', 'wood-teak', '#7a5636', ['wood-teak', 'wood-walnut', 'wood-oak', 'painted-steel', 'concrete']),
];

function treeSwing(n: number): Generator {
  const w = n * SEAT_W + 0.2;
  return {
    id: `joali-swing-${n}`,
    name: n === 1 ? 'Hanging swing joali, 1 seat' : 'Hanging swing joali, 2 seats',
    category: 'Maldivian Joali & Outdoor Seating',
    tags: 'joali swing hammock tree branch pergola beam rope chain',
    size: [w, 1.0, 2.6],
    parts: hangParts(),
    params: [
      seatParam(n, 2),
      ...frameParams(),
      ...swingParams(),
      { key: 'mount', label: 'Hung from', kind: 'select', def: 'branch', options: opt(['branch', 'Tree branch'], ['beam', 'Pergola / beam'], ['none', 'Existing structure (hidden)']) },
    ],
    onParam: (item, key, p) => {
      frameOnParam(item, key, p, 0.2);
      if (key === 'ropeLen') item.height = Math.max(item.height, p.n('ropeLen') + SEAT_FH + 0.25);
    },
    build: (c) => {
      const seatW = c.n('seats') * SEAT_W + 0.08;
      const mx = seatW / 2 - 0.02;
      const top = c.h;
      const sm = c.mat('support');
      if (c.s('mount') === 'branch') {
        const span = c.w + 1.4;
        const pts: V3[] = [];
        for (let i = 0; i <= 8; i++) {
          const t = i / 8;
          pts.push([-span / 2 + span * t, top + 0.07 + Math.sin(t * Math.PI * 1.3) * 0.08 + t * 0.12, Math.sin(t * 5) * 0.06]);
        }
        c.k.pipe(pts, 0.075, sm);
        c.k.tube([span * 0.18, top + 0.2, 0], [span * 0.42, top + 0.55, -0.25], 0.035, sm, 8);
      } else if (c.s('mount') === 'beam') {
        c.k.box(c.w + 0.8, 0.2, 0.12, 0, top, 0, sm);
      }
      hangSeat(c, top, mx, seatW);
    },
    plan: (c) => {
      const out = seatPlan(c, -c.w / 2 + 0.06, c.w / 2 - 0.06, -SEAT_D / 2, SEAT_D / 2, c.n('seats'));
      // Swing range and overhead support.
      const reach = Math.min(0.5, c.n('ropeLen') * 0.18) + 0.1;
      out.push(R(-c.w / 2, -SEAT_D / 2 - reach, c.w, SEAT_D + reach * 2, { dash: true, r: 0.1 }));
      if (c.s('mount') !== 'none') out.push(L([-c.w / 2 - 0.4, 0, c.w / 2 + 0.4, 0], false, { dash: true }));
      return out;
    },
  };
}

const aFrame: Generator = {
  id: 'joali-aframe',
  name: 'A-frame swing joali',
  category: 'Maldivian Joali & Outdoor Seating',
  tags: 'joali swing a-frame freestanding garden',
  size: [2.3, 1.9, 2.2],
  parts: hangParts().map((p) => (p.key === 'support' ? { ...p, label: 'A-frame', finish: 'painted-steel' as FinishId, color: PAINTS.brown } : p)),
  params: [seatParam(2, 3), ...frameParams(), ...swingParams(1.2, 0.7)],
  onParam: (item, key, p) => {
    frameOnParam(item, key, p, 0);
    if (key === 'seats') item.width = p.n('seats') * SEAT_W + 1.0;
  },
  build: (c) => {
    const seats = c.n('seats');
    const seatW = Math.min(seats * SEAT_W + 0.08, c.w - 0.5);
    const top = c.h - 0.06;
    const sm = c.mat('support');
    const ex = c.w / 2 - 0.08;
    const wood = c.s('build') === 'wood';
    const leg = (a: V3, b: V3) => (wood ? c.k.bar(a, b, 0.07, sm) : c.k.tube(a, b, 0.03, sm, 10));
    for (const s of [-1, 1]) {
      const x = s * ex;
      leg([x, 0, -c.d / 2 + 0.05], [x, top, 0]);
      leg([x, 0, c.d / 2 - 0.05], [x, top, 0]);
      leg([x, 0.55, -c.d / 2 * 0.72], [x, 0.55, c.d / 2 * 0.72]); // cross brace
      leg([x, 0.03, -c.d / 2 + 0.05], [x, 0.03, c.d / 2 - 0.05]); // foot runner
    }
    leg([-ex - 0.06, top + 0.02, 0], [ex + 0.06, top + 0.02, 0]); // top beam
    hangSeat(c, top, seatW / 2 - 0.02, seatW);
  },
  plan: (c) => {
    const ex = c.w / 2 - 0.08;
    const out: Sym[] = [];
    for (const s of [-1, 1]) {
      out.push(L([s * ex, -c.d / 2, s * ex, c.d / 2]));
      out.push(R(s * ex - 0.04, -c.d / 2, 0.08, 0.08), R(s * ex - 0.04, c.d / 2 - 0.08, 0.08, 0.08));
    }
    out.push(L([-ex, 0, ex, 0], false, { dash: true }));
    const seatW = Math.min(c.n('seats') * SEAT_W + 0.08, c.w - 0.5);
    out.push(...seatPlan(c, -seatW / 2, seatW / 2, -SEAT_D / 2, SEAT_D / 2, c.n('seats')));
    return out;
  },
};

export const JOALI: Generator[] = [1, 2, 3, 4, 5, 6, 7].map(standing).concat([treeSwing(1), treeSwing(2), aFrame]);
