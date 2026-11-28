import type { HandleStyle } from '../kit';
import type { GenCtx, Generator } from '../types';
import type { Sym } from '../../editor2d/symbols';
import { P, PT, R, L, C, box, opt } from '../common';
import { glowMaterial } from '../finishes';

const kParts = (front: [string, string] = ['lacquer', '#f4f4f2']) => [PT.front(front[0] as never, front[1]), PT.body('painted', '#ece9e4', 'Carcass'), PT.stone('granite', '#3d3d40', 'Worktop'), PT.handle(), PT.metal('brushed-steel', '#b8bcc1', 'Appliance steel'), PT.glass('glass-tinted', '#2a2d31', 'Glass / display')];

/** Base cabinet run with plinth and worktop. */
function baseRun(c: GenCtx, o: { doors?: number; drawers?: number; worktop?: boolean; w?: number; x?: number }) {
  const w = o.w ?? c.w;
  const x = o.x ?? 0;
  const plinth = 0.1;
  const top = o.worktop === false ? 0 : 0.04;
  c.k.box(w - 0.02, plinth, c.d - 0.08, x, 0, -0.04, c.mat('body'));
  c.k.carcass({ w, h: c.h - plinth - top, d: c.d - 0.03, x, y: plinth, z: -0.015, body: c.mat('body'), front: c.mat('front'), handleMat: c.mat('handle'), handle: c.s('handle') as HandleStyle, doors: o.doors, drawers: o.drawers, open: c.b('open'), shelves: 1 });
  if (top) c.k.box(w, top, c.d, x, c.h - top, 0.0, c.mat('stone'));
}

const runPlan = (w: number, d: number): Sym[] => [box(w, d, 0), L([-w / 2, d / 2 - 0.03, w / 2, d / 2 - 0.03])];

export const KITCHEN: Generator[] = [
  {
    id: 'k-base',
    name: 'Base cabinet',
    category: 'Kitchen & Appliances',
    tags: 'lower cabinet counter',
    size: [0.8, 0.62, 0.9],
    wallMount: true,
    parts: kParts(),
    params: [{ key: 'type', label: 'Front type', kind: 'select', def: 'doors', options: opt(['doors', 'Doors'], ['drawers', 'Drawers'], ['mixed', 'Drawer over doors']) }, P.doors(2, 1, 4), P.drawers(3, 1, 5), P.handle('bar'), P.open()],
    build: (c) => {
      const t = c.s('type');
      if (t === 'mixed') {
        baseRun(c, { doors: c.n('doors') });
        c.k.carcass({ w: c.w, h: 0.16, d: c.d - 0.03, y: c.h - 0.2, z: -0.015, body: c.mat('body'), front: c.mat('front'), handleMat: c.mat('handle'), handle: c.s('handle') as HandleStyle, drawers: 1 });
      } else baseRun(c, t === 'drawers' ? { drawers: c.n('drawers') } : { doors: c.n('doors') });
    },
    plan: (c) => runPlan(c.w, c.d),
  },
  {
    id: 'k-wall',
    name: 'Wall cabinet',
    category: 'Kitchen & Appliances',
    tags: 'upper cabinet overhead',
    size: [0.8, 0.35, 0.72],
    elevation: 1.45,
    wallMount: true,
    parts: kParts(),
    params: [P.doors(2, 1, 4), P.handle('edge'), { key: 'glass', label: 'Glass doors', kind: 'bool', def: false }, { key: 'underLight', label: 'Under-cabinet light', kind: 'bool', def: true }, P.open()],
    build: (c) => {
      c.k.carcass({ w: c.w, h: c.h, d: c.d, body: c.mat('body'), front: c.b('glass') ? c.mat('glass') : c.mat('front'), handleMat: c.mat('handle'), handle: c.s('handle') as HandleStyle, doors: c.n('doors'), open: c.b('open'), shelves: 1 });
      if (c.b('underLight')) c.k.box(c.w - 0.06, 0.01, 0.03, 0, -0.01, c.d / 2 - 0.06, glowMaterial('#fff4dc', 1.6));
    },
    plan: (c) => [{ ...box(c.w, c.d, 0), t: 'rect', dash: true } as Sym],
  },
  {
    id: 'k-corner',
    name: 'Corner cabinet',
    category: 'Kitchen & Appliances',
    tags: 'blind corner lazy susan',
    size: [0.95, 0.95, 0.9],
    wallMount: true,
    parts: kParts(),
    params: [P.side('left', 'Opening side'), { key: 'carousel', label: 'Carousel shelves', kind: 'bool', def: true }, P.handle('bar'), P.open()],
    build: (c) => {
      const s = c.s('side') === 'right' ? 1 : -1;
      const dd = 0.62;
      const plinth = 0.1;
      const pts: [number, number][] = [
        [-c.w / 2, -c.d / 2],
        [c.w / 2, -c.d / 2],
        [c.w / 2, -c.d / 2 + dd],
        [-c.w / 2 + dd, -c.d / 2 + dd],
        [-c.w / 2 + dd, c.d / 2],
        [-c.w / 2, c.d / 2],
      ].map(([x, z]) => [s > 0 ? -x : x, z] as [number, number]);
      c.k.prism(pts, plinth, 0, c.mat('body'));
      c.k.prism(pts, c.h - plinth - 0.04, plinth, c.mat('body'));
      c.k.prism(pts, 0.04, c.h - 0.04, c.mat('stone'));
      const fw = c.w - dd;
      const ox = s > 0 ? -(c.w / 2 - dd - fw / 2) : c.w / 2 - fw / 2;
      const leaf = c.k.sub(ox, 0, -c.d / 2 + dd + 0.01, c.b('open') ? s * 1.3 : 0);
      leaf.box(fw - 0.01, c.h - plinth - 0.06, 0.02, 0, plinth + 0.005, 0, c.mat('front'));
      leaf.handle(c.s('handle') as HandleStyle, -s * (fw / 2 - 0.05), c.h * 0.7, 0.01, c.mat('handle'));
      const oz = c.d / 2 - (c.d - dd) / 2;
      const leaf2 = c.k.sub((s > 0 ? 1 : -1) * (c.w / 2 - dd) - (s > 0 ? 0.01 : -0.01), 0, oz, Math.PI / 2 * (s > 0 ? -1 : 1));
      leaf2.box(c.d - dd - 0.01, c.h - plinth - 0.06, 0.02, 0, plinth + 0.005, 0, c.mat('front'));
      if (c.b('carousel') && c.b('open')) for (let i = 0; i < 2; i++) c.k.cyl(0.32, 0.32, 0.015, (s > 0 ? 1 : -1) * (c.w / 2 - 0.4), 0.25 + i * 0.32, -c.d / 2 + 0.4, c.mat('metal'), 24, false, 0, Math.PI * 1.5);
    },
    plan: (c) => {
      const s = c.s('side') === 'right' ? -1 : 1;
      const dd = 0.62;
      const pts = [-c.w / 2, -c.d / 2, c.w / 2, -c.d / 2, c.w / 2, -c.d / 2 + dd, -c.w / 2 + dd, -c.d / 2 + dd, -c.w / 2 + dd, c.d / 2, -c.w / 2, c.d / 2];
      return [L(pts.map((v, i) => (i % 2 === 0 ? v * s : v)), true)];
    },
  },
  {
    id: 'k-pantry',
    name: 'Pantry tall unit',
    category: 'Kitchen & Appliances',
    tags: 'larder tall cabinet oven housing',
    size: [0.6, 0.62, 2.2],
    wallMount: true,
    parts: kParts(),
    params: [P.doors(1, 1, 2), { key: 'split', label: 'Split top / bottom doors', kind: 'bool', def: true }, P.handle('bar'), P.open('Open (show pull-out shelves)')],
    build: (c) => {
      const plinth = 0.1;
      c.k.box(c.w - 0.02, plinth, c.d - 0.08, 0, 0, -0.04, c.mat('body'));
      const h = c.h - plinth;
      if (c.b('split')) {
        c.k.carcass({ w: c.w, h: h * 0.62, d: c.d, y: plinth, body: c.mat('body'), front: c.mat('front'), handleMat: c.mat('handle'), handle: c.s('handle') as HandleStyle, doors: c.n('doors'), open: c.b('open'), shelves: 4 });
        c.k.carcass({ w: c.w, h: h * 0.38, d: c.d, y: plinth + h * 0.62, body: c.mat('body'), front: c.mat('front'), handleMat: c.mat('handle'), handle: c.s('handle') as HandleStyle, doors: c.n('doors'), shelves: 1 });
      } else c.k.carcass({ w: c.w, h, d: c.d, y: plinth, body: c.mat('body'), front: c.mat('front'), handleMat: c.mat('handle'), handle: c.s('handle') as HandleStyle, doors: c.n('doors'), open: c.b('open'), shelves: 6 });
      if (c.b('open')) {
        const jars = ['#d9a441', '#b5462f', '#6a8f3f', '#e8e0cf'];
        for (let r = 0; r < 4; r++) for (let i = 0; i < 4; i++) c.k.cyl(0.04, 0.04, 0.14, -c.w / 2 + 0.1 + i * 0.13, plinth + 0.03 + (r * h * 0.62) / 5 + 0.02, 0.05, glowMaterial(jars[(r + i) % 4], 0.05), 10);
      }
    },
    plan: (c) => runPlan(c.w, c.d),
  },
  {
    id: 'k-fridge',
    name: 'Single / double fridge',
    category: 'Kitchen & Appliances',
    tags: 'refrigerator freezer side by side',
    size: [0.9, 0.72, 1.82],
    wallMount: true,
    parts: kParts(['brushed-steel', '#b8bcc1']),
    params: [{ key: 'style', label: 'Style', kind: 'select', def: 'french', options: opt(['single', 'Single door'], ['topfreezer', 'Top freezer'], ['french', 'French door (double)'], ['sbs', 'Side by side']) }, { key: 'dispenser', label: 'Water dispenser', kind: 'bool', def: true }, P.open('Doors open')],
    onParam: (item, key, p) => {
      if (key === 'style') item.width = p.s('style') === 'single' || p.s('style') === 'topfreezer' ? 0.6 : 0.9;
    },
    build: (c) => {
      const st = c.s('style');
      const f = c.mat('front');
      const op = c.b('open');
      c.k.box(c.w, c.h, c.d - 0.06, 0, 0, -0.03, c.mat('body'));
      if (op) {
        c.k.box(c.w - 0.08, c.h - 0.1, 0.02, 0, 0.05, c.d / 2 - 0.08, glowMaterial('#f6f8fa', 0.35));
        for (let i = 1; i < 5; i++) c.k.box(c.w - 0.1, 0.01, c.d - 0.2, 0, (i * c.h) / 5, 0, c.mat('glass'));
      }
      const leaf = (w: number, h: number, x: number, y: number, left: boolean, handleX: number) => {
        const hx = left ? x - w / 2 : x + w / 2;
        const g = c.k.sub(hx, 0, c.d / 2 - 0.03, op ? (left ? -1.7 : 1.7) : 0);
        g.box(w - 0.005, h - 0.005, 0.05, left ? w / 2 : -w / 2, y, 0.0, f);
        g.box(0.02, Math.min(0.6, h * 0.6), 0.03, (left ? w / 2 : -w / 2) + handleX, y + h * 0.2, 0.04, c.mat('handle'));
      };
      if (st === 'single') leaf(c.w, c.h, 0, 0, true, c.w / 2 - 0.05);
      else if (st === 'topfreezer') {
        leaf(c.w, c.h * 0.68, 0, 0, true, c.w / 2 - 0.05);
        leaf(c.w, c.h * 0.32, 0, c.h * 0.68, true, c.w / 2 - 0.05);
      } else if (st === 'sbs') {
        leaf(c.w * 0.42, c.h, -c.w * 0.29, 0, true, c.w * 0.21 - 0.04);
        leaf(c.w * 0.58, c.h, c.w * 0.21, 0, false, -c.w * 0.29 + 0.04);
      } else {
        leaf(c.w / 2, c.h * 0.62, -c.w / 4, c.h * 0.38, true, c.w / 4 - 0.04);
        leaf(c.w / 2, c.h * 0.62, c.w / 4, c.h * 0.38, false, -c.w / 4 + 0.04);
        c.k.box(c.w - 0.005, c.h * 0.37, 0.05, 0, 0.01, c.d / 2 - 0.03 + (op ? 0.4 : 0), f);
        c.k.box(c.w * 0.6, 0.02, 0.03, 0, c.h * 0.33, c.d / 2 + 0.01 + (op ? 0.4 : 0), c.mat('handle'));
      }
      if (c.b('dispenser') && !op && st !== 'single' && st !== 'topfreezer') c.k.box(0.16, 0.26, 0.012, -c.w / 4, c.h * 0.62, c.d / 2 + 0.0, c.mat('glass'));
    },
    plan: (c) => [box(c.w, c.d, 0.01), L([-c.w / 2, c.d / 2 - 0.05, c.w / 2, c.d / 2 - 0.05]), ...(c.s('style') === 'french' || c.s('style') === 'sbs' ? [L([0, c.d / 2 - 0.05, 0, c.d / 2])] : [])],
  },
  {
    id: 'k-oven-stove',
    name: 'Built-in oven / stove',
    category: 'Kitchen & Appliances',
    tags: 'cooktop hob range oven gas induction',
    size: [0.6, 0.62, 0.9],
    wallMount: true,
    parts: kParts(),
    params: [{ key: 'hob', label: 'Cooktop', kind: 'select', def: 'gas', options: opt(['gas', 'Gas (4 burner)'], ['induction', 'Induction'], ['gas5', 'Gas (5 burner)']) }, { key: 'ovenOn', label: 'Oven light on', kind: 'bool', def: false }, P.handle('bar')],
    onParam: (item, key, p) => {
      if (key === 'hob') item.width = p.s('hob') === 'gas5' ? 0.9 : 0.6;
    },
    build: (c) => {
      const plinth = 0.1;
      c.k.box(c.w - 0.02, plinth, c.d - 0.08, 0, 0, -0.04, c.mat('body'));
      c.k.box(c.w, c.h - plinth - 0.04, c.d - 0.03, 0, plinth, -0.015, c.mat('body'));
      c.k.box(c.w, 0.04, c.d, 0, c.h - 0.04, 0, c.mat('stone'));
      const oz = c.d / 2;
      c.k.box(c.w - 0.02, 0.6, 0.025, 0, plinth + 0.04, oz - 0.01, c.mat('metal'));
      c.k.box(c.w - 0.12, 0.36, 0.01, 0, plinth + 0.14, oz + 0.005, c.b('ovenOn') ? glowMaterial('#ff9a3c', 0.9) : c.mat('glass'));
      c.k.box(c.w - 0.1, 0.02, 0.02, 0, plinth + 0.58, oz + 0.03, c.mat('handle'));
      c.k.box(c.w - 0.02, 0.08, 0.02, 0, c.h - 0.13, oz, c.mat('glass'));
      const hob = c.s('hob');
      c.k.box(c.w - 0.04, 0.008, c.d - 0.1, 0, c.h, 0, hob === 'induction' ? c.mat('glass') : c.mat('metal'));
      const n = hob === 'gas5' ? 5 : 4;
      const pts = n === 5 ? [[-0.3, -0.12], [-0.3, 0.12], [0, 0], [0.3, -0.12], [0.3, 0.12]] : [[-0.14, -0.12], [-0.14, 0.12], [0.14, -0.12], [0.14, 0.12]];
      for (const [x, z] of pts) {
        if (hob === 'induction') c.k.torus(0.08, 0.004, x, c.h + 0.009, z, glowMaterial('#ff5a3c', 0.25));
        else {
          c.k.cyl(0.05, 0.055, 0.02, x, c.h + 0.008, z, c.mat('handle'), 16);
          c.k.torus(0.09, 0.006, x, c.h + 0.03, z, c.mat('front'));
        }
      }
    },
    plan: (c) => {
      const out: Sym[] = runPlan(c.w, c.d);
      const pts = c.s('hob') === 'gas5' ? [[-0.3, -0.12], [-0.3, 0.12], [0, 0], [0.3, -0.12], [0.3, 0.12]] : [[-0.14, -0.12], [-0.14, 0.12], [0.14, -0.12], [0.14, 0.12]];
      for (const [x, z] of pts) out.push(C(x, z, 0.08));
      return out;
    },
  },
  {
    id: 'k-hood',
    name: 'Range hood',
    category: 'Kitchen & Appliances',
    tags: 'extractor chimney',
    size: [0.9, 0.5, 1.0],
    elevation: 1.55,
    wallMount: true,
    parts: kParts(['brushed-steel', '#b8bcc1']),
    params: [{ key: 'style', label: 'Style', kind: 'select', def: 'chimney', options: opt(['chimney', 'Chimney'], ['box', 'Box canopy'], ['island', 'Island (ceiling)'], ['slim', 'Slim under-cabinet']) }, { key: 'light', label: 'Hood lights on', kind: 'bool', def: true }],
    build: (c) => {
      const st = c.s('style');
      const f = c.mat('front');
      if (st === 'slim') c.k.box(c.w, 0.12, c.d, 0, 0, 0, f);
      else if (st === 'box') c.k.box(c.w, 0.35, c.d, 0, 0, 0, f);
      else {
        c.k.prism([[-c.w / 2, -c.d / 2], [c.w / 2, -c.d / 2], [c.w / 2, c.d / 2], [-c.w / 2, c.d / 2]], 0.06, 0, f);
        const t = c.k.cyl(0.18, Math.max(c.w, c.d) * 0.6, 0.28, 0, 0.06, 0, f, 4);
        t.rotation.y = Math.PI / 4;
        t.scale.set(c.w / Math.max(c.w, c.d), 1, c.d / Math.max(c.w, c.d));
        c.k.box(0.28, c.h - 0.34, 0.26, 0, 0.34, st === 'island' ? 0 : -c.d / 2 + 0.13, f);
      }
      if (c.b('light')) for (const s of [-1, 1]) c.k.cyl(0.03, 0.03, 0.005, s * c.w * 0.25, -0.004, 0.05, glowMaterial('#fff6e0', 2), 12);
    },
    plan: (c) => [{ ...box(c.w, c.d, 0), dash: true } as Sym, R(-0.14, c.s('style') === 'island' ? -0.13 : -c.d / 2, 0.28, 0.26)],
  },
  {
    id: 'k-sink',
    name: 'Sink + faucet unit',
    category: 'Kitchen & Appliances',
    tags: 'kitchen sink tap basin',
    size: [1.0, 0.62, 0.9],
    wallMount: true,
    parts: kParts(),
    params: [{ key: 'bowls', label: 'Bowls', kind: 'int', min: 1, max: 2, def: 2 }, { key: 'drainer', label: 'Drainer board', kind: 'bool', def: false }, { key: 'faucet', label: 'Faucet', kind: 'select', def: 'gooseneck', options: opt(['gooseneck', 'Gooseneck'], ['pulldown', 'Pull-down spray'], ['bridge', 'Bridge (classic)']) }, P.handle('bar'), P.open()],
    build: (c) => {
      baseRun(c, { doors: 2, worktop: false });
      const top = 0.04;
      const n = c.n('bowls');
      const drain = c.b('drainer') ? 0.4 : 0;
      const bw = Math.min(0.42, (c.w - 0.12 - drain) / n);
      const y = c.h - top;
      const startX = -(n * bw + (n - 1) * 0.04) / 2 - drain / 2;
      // worktop with cut-outs
      const edges: number[] = [-c.w / 2];
      for (let i = 0; i < n; i++) edges.push(startX + i * (bw + 0.04), startX + i * (bw + 0.04) + bw);
      edges.push(c.w / 2);
      for (let i = 0; i < edges.length; i += 2) c.k.box(edges[i + 1] - edges[i], top, c.d, (edges[i] + edges[i + 1]) / 2, y, 0, c.mat('stone'));
      for (let i = 0; i < n; i++) {
        const bx = startX + i * (bw + 0.04) + bw / 2;
        c.k.box(bw, top, 0.08, bx, y, -c.d / 2 + 0.04, c.mat('stone'));
        c.k.box(bw, top, c.d - 0.08 - 0.42, bx, y, c.d / 2 - (c.d - 0.08 - 0.42) / 2, c.mat('stone'));
        const bz = -c.d / 2 + 0.08 + 0.21;
        c.k.box(bw, 0.006, 0.42, bx, y - 0.2, bz, c.mat('metal'));
        for (const s of [-1, 1]) {
          c.k.box(0.006, 0.2, 0.42, bx + s * (bw / 2 - 0.003), y - 0.2, bz, c.mat('metal'));
          c.k.box(bw, 0.2, 0.006, bx, y - 0.2, bz + s * 0.207, c.mat('metal'));
        }
        c.k.cyl(0.03, 0.03, 0.004, bx, y - 0.194, bz, c.mat('handle'), 12);
      }
      if (drain) {
        const dx = c.w / 2 - 0.06 - drain / 2;
        for (let i = 0; i < 6; i++) c.k.box(drain - 0.04, 0.004, 0.012, dx, y + top, -0.15 + i * 0.06, c.mat('metal'));
      }
      const fx = startX + (n * bw + (n - 1) * 0.04) / 2;
      const fz = -c.d / 2 + 0.05;
      const fm = c.mat('handle');
      const fs = c.s('faucet');
      c.k.cyl(0.025, 0.028, 0.05, fx, y + top, fz, fm, 14);
      if (fs === 'bridge') {
        for (const s of [-1, 1]) c.k.cyl(0.02, 0.02, 0.1, fx + s * 0.1, y + top, fz, fm, 10);
        c.k.tube([fx - 0.1, y + top + 0.1, fz], [fx + 0.1, y + top + 0.1, fz], 0.012, fm);
        c.k.pipe([[fx, y + top + 0.1, fz], [fx, y + top + 0.22, fz + 0.04], [fx, y + top + 0.16, fz + 0.18]], 0.012, fm);
      } else {
        c.k.pipe([[fx, y + top + 0.04, fz], [fx, y + top + 0.33, fz + 0.02], [fx, y + top + 0.36, fz + 0.12], [fx, y + top + 0.26, fz + 0.22]], fs === 'pulldown' ? 0.016 : 0.012, fm);
        c.k.box(0.012, 0.012, 0.08, fx + 0.035, y + top + 0.12, fz, fm);
      }
    },
    plan: (c) => {
      const n = c.n('bowls');
      const drain = c.b('drainer') ? 0.4 : 0;
      const bw = Math.min(0.42, (c.w - 0.12 - drain) / n);
      const startX = -(n * bw + (n - 1) * 0.04) / 2 - drain / 2;
      const out: Sym[] = runPlan(c.w, c.d);
      for (let i = 0; i < n; i++) out.push(R(startX + i * (bw + 0.04), -c.d / 2 + 0.08, bw, 0.42, { r: 0.04 }));
      if (drain) for (let i = 0; i < 6; i++) out.push(L([c.w / 2 - 0.06 - drain + 0.02, -0.15 + i * 0.06, c.w / 2 - 0.08, -0.15 + i * 0.06]));
      return out;
    },
  },
  {
    id: 'k-dishwasher',
    name: 'Dishwasher',
    category: 'Kitchen & Appliances',
    tags: 'integrated dish washer',
    size: [0.6, 0.62, 0.9],
    wallMount: true,
    parts: kParts(['brushed-steel', '#b8bcc1']),
    params: [{ key: 'integrated', label: 'Integrated (cabinet front)', kind: 'bool', def: false }, P.open('Door open'), P.handle('bar')],
    build: (c) => {
      const plinth = 0.1;
      c.k.box(c.w - 0.02, plinth, c.d - 0.08, 0, 0, -0.04, c.mat('body'));
      c.k.box(c.w, c.h - plinth - 0.04, c.d - 0.05, 0, plinth, -0.025, c.mat('metal'));
      c.k.box(c.w, 0.04, c.d, 0, c.h - 0.04, 0, c.mat('stone'));
      const door = c.k.sub(0, plinth, c.d / 2 - 0.02);
      door.g.rotation.x = c.b('open') ? Math.PI / 2 - 0.05 : 0;
      door.box(c.w - 0.006, c.h - plinth - 0.05, 0.03, 0, 0, 0, c.b('integrated') ? c.mat('front') : c.mat('metal'));
      door.handle(c.s('handle') as HandleStyle, 0, c.h - plinth - 0.12, 0.015, c.mat('handle'), false, 0.35);
      if (!c.b('integrated')) door.box(c.w - 0.04, 0.05, 0.005, 0, c.h - plinth - 0.1, 0.017, c.mat('glass'));
      if (c.b('open')) for (let i = 0; i < 2; i++) c.k.box(c.w - 0.06, 0.008, c.d - 0.12, 0, 0.25 + i * 0.3, -0.02, c.mat('handle'));
    },
    plan: (c) => [...runPlan(c.w, c.d), ...(c.b('open') ? [R(-c.w / 2, c.d / 2, c.w, c.h - 0.15, { dash: true })] : [])],
  },
  {
    id: 'k-microwave',
    name: 'Microwave / countertop appliance',
    category: 'Kitchen & Appliances',
    tags: 'microwave toaster coffee machine kettle',
    size: [0.5, 0.38, 0.3],
    elevation: 0.9,
    parts: kParts(['matte-black', '#1d1e21']),
    params: [{ key: 'kind', label: 'Appliance', kind: 'select', def: 'microwave', options: opt(['microwave', 'Microwave'], ['coffee', 'Coffee machine'], ['toaster', 'Toaster + kettle'], ['airfryer', 'Air fryer']) }, { key: 'on', label: 'Display on', kind: 'bool', def: true }],
    onParam: (item, key, p) => {
      if (key !== 'kind') return;
      const dims: Record<string, [number, number, number]> = { microwave: [0.5, 0.38, 0.3], coffee: [0.25, 0.4, 0.38], toaster: [0.55, 0.22, 0.26], airfryer: [0.3, 0.35, 0.33] };
      const d = dims[p.s('kind')];
      if (d) [item.width, item.depth, item.height] = d;
    },
    build: (c) => {
      const k = c.s('kind');
      const f = c.mat('front');
      const disp = c.b('on') ? glowMaterial('#3ee07a', 1.2) : c.mat('glass');
      if (k === 'microwave') {
        c.k.soft(c.w, c.h, c.d, 0, 0, 0, f, 0.01);
        c.k.box(c.w * 0.68, c.h * 0.78, 0.005, -c.w * 0.12, c.h * 0.11, c.d / 2, c.mat('glass'));
        c.k.box(0.08, 0.025, 0.005, c.w * 0.36, c.h * 0.75, c.d / 2, disp);
      } else if (k === 'coffee') {
        c.k.soft(c.w, c.h, c.d * 0.6, 0, 0, -c.d * 0.2, f, 0.02);
        c.k.box(c.w, 0.03, c.d, 0, 0, 0, f);
        c.k.box(c.w * 0.8, 0.06, c.d * 0.4, 0, c.h - 0.08, c.d * 0.25, f);
        c.k.cyl(0.035, 0.03, 0.08, 0, 0.03, c.d * 0.25, c.mat('stone'), 14);
        c.k.box(0.06, 0.02, 0.005, 0, c.h - 0.15, c.d * 0.1, disp);
      } else if (k === 'toaster') {
        c.k.soft(0.28, c.h * 0.75, c.d * 0.7, -c.w / 2 + 0.15, 0, 0, f, 0.03);
        c.k.cyl(0.08, 0.09, c.h, c.w / 2 - 0.12, 0, 0, c.mat('metal'), 18);
        c.k.box(0.03, 0.12, 0.02, c.w / 2 - 0.03, c.h * 0.4, 0, f);
      } else {
        c.k.soft(c.w, c.h, c.d, 0, 0, 0, f, 0.08);
        c.k.box(0.08, 0.04, 0.005, 0, c.h * 0.8, c.d / 2, disp);
      }
    },
    plan: (c) => [box(c.w, c.d, 0.02)],
  },
];
