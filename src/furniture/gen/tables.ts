import type { HandleStyle, Kit, LegStyle } from '../kit';
import type { GenCtx, Generator, ParamDef } from '../types';
import type { Sym } from '../../editor2d/symbols';
import { P, PT, R, C, E, box, opt } from '../common';

const chairsParam = (def: number, max = 10): ParamDef => ({ key: 'chairs', label: 'Chairs', kind: 'int', min: 0, max, def });
const shapeParam = (def: string, opts: [string, string][]): ParamDef => ({ key: 'shape', label: 'Top shape', kind: 'select', def, options: opt(...opts) });

/** Simple upholstered dining chair facing +z of its own frame. */
export function diningChair(c: GenCtx, k: Kit, x: number, z: number, rot: number) {
  const g = k.sub(x, 0, z, rot);
  const seat = 0.46;
  g.legs('tapered', 0.44, 0.44, seat - 0.05, c.mat('chairFrame'), 0.03, 0.035);
  g.soft(0.46, 0.07, 0.46, 0, seat - 0.06, 0, c.mat('chair'), 0.025);
  g.soft(0.44, 0.42, 0.05, 0, seat, -0.21, c.mat('chair'), 0.02).rotation.x = -0.08;
}

function chairsAroundRect(c: GenCtx, w: number, d: number, n: number) {
  if (n <= 0) return;
  const ends = n >= 6 || (n % 2 === 1 && n > 2) ? Math.min(2, n - 2 * Math.floor((n - (n >= 6 ? 2 : 1)) / 2)) : 0;
  const perSide = Math.floor((n - ends) / 2);
  const extra = n - ends - perSide * 2;
  for (const s of [-1, 1]) {
    const count = perSide + (s > 0 ? extra : 0);
    for (let i = 0; i < count; i++) {
      const x = -w / 2 + ((i + 0.5) * w) / count;
      diningChair(c, c.k, x, s * (d / 2 + 0.14), s > 0 ? Math.PI : 0);
    }
  }
  if (ends >= 1) diningChair(c, c.k, -w / 2 - 0.14, 0, Math.PI / 2);
  if (ends >= 2) diningChair(c, c.k, w / 2 + 0.14, 0, -Math.PI / 2);
}

function chairsPlanRect(w: number, d: number, n: number): Sym[] {
  if (n <= 0) return [];
  const out: Sym[] = [];
  const ends = n >= 6 || (n % 2 === 1 && n > 2) ? Math.min(2, n - 2 * Math.floor((n - (n >= 6 ? 2 : 1)) / 2)) : 0;
  const perSide = Math.floor((n - ends) / 2);
  const extra = n - ends - perSide * 2;
  for (const s of [-1, 1]) {
    const count = perSide + (s > 0 ? extra : 0);
    for (let i = 0; i < count; i++) {
      const x = -w / 2 + ((i + 0.5) * w) / count;
      out.push(R(x - 0.23, s > 0 ? d / 2 - 0.09 : -d / 2 - 0.37, 0.46, 0.46, { r: 0.05 }));
    }
  }
  if (ends >= 1) out.push(R(-w / 2 - 0.37, -0.23, 0.46, 0.46, { r: 0.05 }));
  if (ends >= 2) out.push(R(w / 2 - 0.09, -0.23, 0.46, 0.46, { r: 0.05 }));
  return out;
}

const tableParts = (top: [string, string] = ['wood-oak', '#b88b5a']) => [PT.top(top[0] as never, top[1]), PT.legs('wood-walnut', '#5a3a26'), PT.custom('chair', 'Chair seats', 'fabric', '#c8bca8'), PT.custom('chairFrame', 'Chair frames', 'wood-walnut', '#5a3a26'), PT.handle()];

function tableTop(c: GenCtx, shape: string, w: number, d: number, y: number, t: number, m = c.mat('top')) {
  if (shape === 'round') c.k.cyl(w / 2, w / 2, t, 0, y, 0, m, 40).scale.z = d / w;
  else if (shape === 'oval') c.k.cyl(w / 2, w / 2, t, 0, y, 0, m, 40).scale.z = d / w;
  else if (shape === 'racetrack') {
    const r = d / 2;
    c.k.box(w - d, t, d, 0, y, 0, m);
    for (const s of [-1, 1]) c.k.cyl(r, r, t, s * (w / 2 - r), y, 0, m, 24);
  } else c.k.box(w, t, d, 0, y, 0, m);
}

function topPlan(shape: string, w: number, d: number): Sym {
  if (shape === 'round' || shape === 'oval') return E(0, 0, w / 2, d / 2);
  if (shape === 'racetrack') return R(-w / 2, -d / 2, w, d, { r: d / 2 });
  return box(w, d, 0.02);
}

export const TABLES: Generator[] = [
  {
    id: 'table-dining-rect',
    name: 'Rectangular dining',
    category: 'Tables',
    tags: 'dining table 6 seater',
    size: [1.8, 0.9, 0.75],
    parts: tableParts(),
    params: [chairsParam(6), P.legs('block', 'Leg style'), { key: 'apron', label: 'Apron rail', kind: 'bool', def: true }],
    build: (c) => {
      const t = 0.04;
      const legs = c.s('legs') as LegStyle;
      c.k.legs(legs === 'none' ? 'block' : legs, c.w, c.d, c.h - t, c.mat('legs'), 0.07, 0.07);
      if (c.b('apron')) c.k.box(c.w - 0.12, 0.08, c.d - 0.12, 0, c.h - t - 0.08, 0, c.mat('legs'));
      tableTop(c, 'rect', c.w, c.d, c.h - t, t);
      chairsAroundRect(c, c.w, c.d, c.n('chairs'));
    },
    plan: (c) => [box(c.w, c.d, 0.02), ...chairsPlanRect(c.w, c.d, c.n('chairs'))],
  },
  {
    id: 'table-dining-round',
    name: 'Round dining',
    category: 'Tables',
    tags: 'round pedestal 4 seater',
    size: [1.2, 1.2, 0.75],
    parts: tableParts(['wood-walnut', '#6b4630']),
    params: [chairsParam(4, 8), { key: 'base', label: 'Base', kind: 'select', def: 'pedestal', options: opt(['pedestal', 'Pedestal'], ['legs', 'Four legs'], ['tulip', 'Tulip']) }],
    build: (c) => {
      const t = 0.04;
      const b = c.s('base');
      if (b === 'pedestal') {
        c.k.cyl(0.08, 0.1, c.h - t, 0, 0, 0, c.mat('legs'), 18);
        c.k.cyl(c.w * 0.28, c.w * 0.3, 0.04, 0, 0, 0, c.mat('legs'), 24);
      } else if (b === 'tulip') c.k.lathe([[c.w * 0.26, 0], [c.w * 0.25, 0.03], [0.07, 0.15], [0.05, c.h * 0.6], [0.12, c.h - t]], 0, 0, 0, c.mat('legs'));
      else c.k.legs('tapered', c.w * 0.7, c.d * 0.7, c.h - t, c.mat('legs'), 0.0, 0.05);
      tableTop(c, 'round', c.w, c.d, c.h - t, t);
      const n = c.n('chairs');
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        diningChair(c, c.k, Math.cos(a) * (c.w / 2 + 0.12), Math.sin(a) * (c.d / 2 + 0.12), -a - Math.PI / 2);
      }
    },
    plan: (c) => {
      const out: Sym[] = [E(0, 0, c.w / 2, c.d / 2)];
      const n = c.n('chairs');
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        out.push(C(Math.cos(a) * (c.w / 2 + 0.12), Math.sin(a) * (c.d / 2 + 0.12), 0.21));
      }
      return out;
    },
  },
  {
    id: 'table-extendable',
    name: 'Extendable dining',
    category: 'Tables',
    tags: 'extending leaf butterfly',
    size: [1.6, 0.9, 0.75],
    parts: tableParts(['wood-oak', '#c49a6c']),
    params: [{ key: 'extended', label: 'Extended', kind: 'bool', def: false }, { key: 'leaf', label: 'Leaf length', kind: 'length', min: 0.3, max: 1, def: 0.5 }, chairsParam(6, 10)],
    onParam: (item, key, p) => {
      if (key === 'extended') item.width = Math.max(0.6, item.width + (p.b('extended') ? 1 : -1) * p.n('leaf'));
    },
    build: (c) => {
      const t = 0.04;
      const leaf = c.b('extended') ? c.n('leaf') : 0;
      c.k.legs('block', c.w, c.d, c.h - t, c.mat('legs'), 0.07, 0.07);
      c.k.box(c.w - 0.12, 0.08, c.d - 0.12, 0, c.h - t - 0.08, 0, c.mat('legs'));
      const half = (c.w - leaf) / 2;
      c.k.box(half - 0.002, t, c.d, -c.w / 2 + half / 2, c.h - t, 0, c.mat('top'));
      c.k.box(half - 0.002, t, c.d, c.w / 2 - half / 2, c.h - t, 0, c.mat('top'));
      if (leaf) c.k.box(leaf - 0.004, t, c.d, 0, c.h - t, 0, c.mat('top'));
      chairsAroundRect(c, c.w, c.d, c.n('chairs'));
    },
    plan: (c) => {
      const out: Sym[] = [box(c.w, c.d, 0.02), ...chairsPlanRect(c.w, c.d, c.n('chairs'))];
      if (c.b('extended')) out.push(R(-c.n('leaf') / 2, -c.d / 2, c.n('leaf'), c.d, { dash: true }));
      return out;
    },
  },
  {
    id: 'coffee-marble',
    name: 'Marble coffee table',
    category: 'Tables',
    tags: 'living room stone',
    size: [1.2, 0.65, 0.4],
    parts: [PT.top('marble', '#f2f0ec'), PT.legs('brass', '#c9a14a'), PT.custom('chair', 'Unused', 'fabric', '#cccccc'), PT.custom('chairFrame', 'Unused', 'wood-oak', '#cccccc'), PT.handle()],
    params: [shapeParam('racetrack', [['rect', 'Rectangle'], ['racetrack', 'Racetrack'], ['oval', 'Oval'], ['round', 'Round']]), { key: 'base', label: 'Base', kind: 'select', def: 'sled', options: opt(['sled', 'Sled frame'], ['hairpin', 'Hairpin'], ['drum', 'Drum plinth'], ['block', 'Block legs']) }],
    build: (c) => {
      const t = 0.03;
      const b = c.s('base');
      if (b === 'drum') c.k.cyl(Math.min(c.w, c.d) * 0.32, Math.min(c.w, c.d) * 0.32, c.h - t, 0, 0, 0, c.mat('legs'), 32).scale.x = c.w / c.d;
      else c.k.legs(b as LegStyle, c.w * 0.85, c.d * 0.8, c.h - t, c.mat('legs'), 0.04, 0.04);
      tableTop(c, c.s('shape'), c.w, c.d, c.h - t, t);
    },
    plan: (c) => [topPlan(c.s('shape'), c.w, c.d)],
  },
  {
    id: 'coffee-glass',
    name: 'Glass coffee table',
    category: 'Tables',
    tags: 'tempered glass chrome',
    size: [1.1, 0.6, 0.42],
    parts: [PT.top('glass-clear', '#d8eef4', 'Glass top'), PT.legs('chrome', '#e9eaec'), PT.custom('chair', 'Lower shelf', 'wood-walnut', '#6b4630'), PT.custom('chairFrame', 'Unused', 'wood-oak', '#cccccc'), PT.handle()],
    params: [shapeParam('rect', [['rect', 'Rectangle'], ['oval', 'Oval'], ['round', 'Round']]), { key: 'shelf', label: 'Lower shelf', kind: 'bool', def: true }],
    build: (c) => {
      const t = 0.012;
      c.k.legs('round', c.w - 0.08, c.d - 0.08, c.h - t, c.mat('legs'), 0.02, 0.025);
      for (const s of [-1, 1]) {
        c.k.tube([-c.w / 2 + 0.06, c.h - 0.03, s * (c.d / 2 - 0.06)], [c.w / 2 - 0.06, c.h - 0.03, s * (c.d / 2 - 0.06)], 0.01, c.mat('legs'));
        c.k.tube([s * (c.w / 2 - 0.06), c.h - 0.03, -c.d / 2 + 0.06], [s * (c.w / 2 - 0.06), c.h - 0.03, c.d / 2 - 0.06], 0.01, c.mat('legs'));
      }
      tableTop(c, c.s('shape'), c.w, c.d, c.h - t, t);
      if (c.b('shelf')) c.k.box(c.w - 0.14, 0.02, c.d - 0.14, 0, 0.12, 0, c.mat('chair'));
    },
    plan: (c) => [topPlan(c.s('shape'), c.w, c.d), box(c.w - 0.14, c.d - 0.14, 0)],
  },
  {
    id: 'coffee-nesting',
    name: 'Nesting coffee tables',
    category: 'Tables',
    tags: 'nest set side tables',
    size: [0.95, 0.65, 0.45],
    parts: [PT.top('wood-walnut', '#6b4630'), PT.legs('matte-black', '#1d1e21'), PT.custom('chair', 'Second top', 'marble', '#f2f0ec'), PT.custom('chairFrame', 'Unused', 'wood-oak', '#cccccc'), PT.handle()],
    params: [{ key: 'count', label: 'Tables', kind: 'int', min: 2, max: 3, def: 3 }, shapeParam('round', [['round', 'Round'], ['rect', 'Square']])],
    build: (c) => {
      const n = c.n('count');
      const sizes = [0.6, 0.48, 0.38].slice(0, n);
      const hs = [c.h, c.h * 0.88, c.h * 0.76];
      const pos = [
        [-c.w / 2 + 0.3, -c.d / 2 + 0.3],
        [c.w / 2 - 0.24, c.d / 2 - 0.26],
        [-c.w / 2 + 0.3, c.d / 2 - 0.12],
      ];
      sizes.forEach((s, i) => {
        const g = c.k.sub(pos[i][0], 0, pos[i][1]);
        const m = i === 1 ? c.mat('chair') : c.mat('top');
        if (c.s('shape') === 'round') {
          g.cyl(s / 2, s / 2, 0.025, 0, hs[i] - 0.025, 0, m, 32);
          for (let j = 0; j < 3; j++) {
            const a = (j / 3) * Math.PI * 2;
            g.tube([Math.cos(a) * s * 0.4, 0, Math.sin(a) * s * 0.4], [Math.cos(a) * s * 0.3, hs[i] - 0.025, Math.sin(a) * s * 0.3], 0.01, c.mat('legs'), 6);
          }
        } else {
          g.box(s, 0.025, s, 0, hs[i] - 0.025, 0, m);
          g.legs('round', s, s, hs[i] - 0.025, c.mat('legs'), 0.03, 0.02);
        }
      });
    },
    plan: (c) => {
      const n = c.n('count');
      const sizes = [0.6, 0.48, 0.38].slice(0, n);
      const pos = [
        [-c.w / 2 + 0.3, -c.d / 2 + 0.3],
        [c.w / 2 - 0.24, c.d / 2 - 0.26],
        [-c.w / 2 + 0.3, c.d / 2 - 0.12],
      ];
      return sizes.map((s, i) => (c.s('shape') === 'round' ? C(pos[i][0], pos[i][1], s / 2) : R(pos[i][0] - s / 2, pos[i][1] - s / 2, s, s)));
    },
  },
  {
    id: 'table-console',
    name: 'Console / entryway table',
    category: 'Tables',
    tags: 'hallway foyer slim',
    size: [1.2, 0.35, 0.8],
    wallMount: true,
    parts: tableParts(['wood-oak', '#c49a6c']),
    params: [P.drawers(2, 0, 3), P.handle('knob'), { key: 'shelf', label: 'Lower shelf', kind: 'bool', def: true }, P.legs('tapered')],
    build: (c) => {
      const t = 0.03;
      const legs = c.s('legs') as LegStyle;
      c.k.legs(legs === 'none' ? 'tapered' : legs, c.w, c.d, c.h - t, c.mat('legs'), 0.04, 0.04);
      c.k.box(c.w, t, c.d, 0, c.h - t, 0, c.mat('top'));
      const n = c.n('drawers');
      if (n > 0) {
        const dw = (c.w - 0.1) / n;
        for (let i = 0; i < n; i++) c.k.carcass({ w: dw, h: 0.12, d: c.d - 0.04, x: -c.w / 2 + 0.05 + dw * (i + 0.5), y: c.h - t - 0.12, body: c.mat('legs'), front: c.mat('top'), handleMat: c.mat('handle'), handle: c.s('handle') as HandleStyle, drawers: 1 });
      }
      if (c.b('shelf')) c.k.box(c.w - 0.08, 0.02, c.d - 0.06, 0, 0.18, 0, c.mat('top'));
    },
    plan: (c) => [box(c.w, c.d, 0.01)],
  },
  {
    id: 'desk-writing',
    name: 'Study / writing desk',
    category: 'Tables',
    tags: 'desk home office study',
    size: [1.2, 0.6, 0.75],
    parts: tableParts(['wood-oak', '#d2b48c']),
    params: [P.drawers(3, 0, 4), P.handle('bar'), { key: 'hutch', label: 'Shelf hutch', kind: 'bool', def: false }, { key: 'chair', label: 'Include chair', kind: 'bool', def: true }],
    build: (c) => {
      const t = 0.03;
      c.k.box(c.w, t, c.d, 0, c.h - t, 0, c.mat('top'));
      const n = c.n('drawers');
      const pw = 0.42;
      if (n > 0) c.k.carcass({ w: pw, h: c.h - t, d: c.d - 0.02, x: c.w / 2 - pw / 2, body: c.mat('top'), front: c.mat('top'), handleMat: c.mat('handle'), handle: c.s('handle') as HandleStyle, drawers: n });
      else c.k.box(0.04, c.h - t, c.d - 0.04, c.w / 2 - 0.02, 0, 0, c.mat('legs'));
      c.k.box(0.04, c.h - t, c.d - 0.04, -c.w / 2 + 0.02, 0, 0, c.mat('legs'));
      c.k.box(c.w - 0.08, 0.3, 0.02, 0, c.h - t - 0.3, -c.d / 2 + 0.04, c.mat('legs'));
      if (c.b('hutch')) {
        c.k.box(c.w, 0.02, 0.26, 0, c.h + 0.35, -c.d / 2 + 0.13, c.mat('top'));
        c.k.box(c.w, 0.02, 0.26, 0, c.h + 0.7, -c.d / 2 + 0.13, c.mat('top'));
        for (const s of [-1, 1]) c.k.box(0.02, 0.72, 0.26, s * (c.w / 2 - 0.01), c.h, -c.d / 2 + 0.13, c.mat('top'));
      }
      if (c.b('chair')) diningChair(c, c.k, -0.1, c.d / 2 + 0.05, Math.PI);
    },
    plan: (c) => [box(c.w, c.d, 0.01), ...(c.b('chair') ? [R(-0.33, c.d / 2 - 0.18, 0.46, 0.46, { r: 0.05 })] : [])],
  },
  {
    id: 'desk-l-office',
    name: 'L-shaped office desk',
    category: 'Tables',
    tags: 'corner desk workstation',
    size: [1.7, 1.5, 0.75],
    parts: tableParts(['wood-white', '#ece7de']),
    params: [P.side('right', 'Return side'), P.drawers(3, 0, 4), P.handle('cup'), { key: 'modesty', label: 'Modesty panel', kind: 'bool', def: true }],
    build: (c) => {
      const t = 0.03;
      const s = c.s('side') === 'left' ? -1 : 1;
      const dd = 0.7;
      const rw = 0.6;
      c.k.box(c.w, t, dd, 0, c.h - t, -c.d / 2 + dd / 2, c.mat('top'));
      c.k.box(rw, t, c.d - dd, s * (c.w / 2 - rw / 2), c.h - t, -c.d / 2 + dd + (c.d - dd) / 2, c.mat('top'));
      c.k.box(0.04, c.h - t, dd - 0.04, -s * (c.w / 2 - 0.02), 0, -c.d / 2 + dd / 2, c.mat('legs'));
      c.k.box(rw - 0.04, c.h - t, 0.04, s * (c.w / 2 - rw / 2), 0, c.d / 2 - 0.02, c.mat('legs'));
      if (c.n('drawers') > 0) c.k.carcass({ w: 0.42, h: c.h - t - 0.02, d: dd - 0.06, x: s * (c.w / 2 - 0.21 - 0.02), z: -c.d / 2 + dd / 2, body: c.mat('legs'), front: c.mat('top'), handleMat: c.mat('handle'), handle: c.s('handle') as HandleStyle, drawers: c.n('drawers') });
      if (c.b('modesty')) c.k.box(c.w - 0.1, 0.4, 0.02, 0, c.h - t - 0.45, -c.d / 2 + 0.04, c.mat('legs'));
    },
    plan: (c) => {
      const s = c.s('side') === 'left' ? -1 : 1;
      const dd = 0.7;
      const rw = 0.6;
      return [R(-c.w / 2, -c.d / 2, c.w, dd), R(s > 0 ? c.w / 2 - rw : -c.w / 2, -c.d / 2 + dd, rw, c.d - dd)];
    },
  },
  {
    id: 'kitchen-island-bar',
    name: 'Kitchen island / bar table',
    category: 'Tables',
    tags: 'breakfast bar counter stools',
    size: [1.9, 1.0, 0.92],
    parts: [PT.top('marble', '#f2f0ec', 'Worktop'), PT.legs('painted', '#40505e'), PT.custom('chair', 'Stool seats', 'leather', '#7b4a2d'), PT.custom('chairFrame', 'Stool frames', 'matte-black', '#1d1e21'), PT.handle('brass', '#c9a14a')],
    params: [{ key: 'stools', label: 'Bar stools', kind: 'int', min: 0, max: 5, def: 3 }, { key: 'overhang', label: 'Seating overhang', kind: 'length', min: 0.15, max: 0.45, def: 0.3 }, P.handle('bar'), { key: 'waterfall', label: 'Waterfall ends', kind: 'bool', def: false }],
    build: (c) => {
      const o = c.n('overhang');
      const t = 0.04;
      const cd = c.d - o;
      const n = Math.max(2, Math.round(c.w / 0.6));
      c.k.carcass({ w: c.w - 0.04, h: c.h - t - 0.1, d: cd - 0.02, y: 0.1, z: -c.d / 2 + cd / 2, body: c.mat('legs'), front: c.mat('legs'), handleMat: c.mat('handle'), handle: c.s('handle') as HandleStyle, doors: n });
      c.k.box(c.w - 0.1, 0.1, cd - 0.08, 0, 0, -c.d / 2 + cd / 2, c.mat('chairFrame'));
      c.k.box(c.w, t, c.d, 0, c.h - t, 0, c.mat('top'));
      if (c.b('waterfall')) for (const s of [-1, 1]) c.k.box(t, c.h - t, c.d, s * (c.w / 2 - t / 2), 0, 0, c.mat('top'));
      const k = c.n('stools');
      for (let i = 0; i < k; i++) {
        const x = -c.w / 2 + ((i + 0.5) * c.w) / k;
        const g = c.k.sub(x, 0, c.d / 2 + 0.15);
        g.cyl(0.18, 0.2, 0.02, 0, 0, 0, c.mat('chairFrame'), 20);
        g.cyl(0.025, 0.025, 0.62, 0, 0.02, 0, c.mat('chairFrame'), 10);
        g.torus(0.15, 0.008, 0, 0.3, 0, c.mat('chairFrame'));
        g.soft(0.38, 0.06, 0.38, 0, 0.64, 0, c.mat('chair'), 0.03);
      }
    },
    plan: (c) => {
      const out: Sym[] = [box(c.w, c.d, 0.02), box(c.w - 0.04, c.d - c.n('overhang'), 0)];
      out[1] = R(-c.w / 2 + 0.02, -c.d / 2, c.w - 0.04, c.d - c.n('overhang'));
      const k = c.n('stools');
      for (let i = 0; i < k; i++) out.push(C(-c.w / 2 + ((i + 0.5) * c.w) / k, c.d / 2 + 0.15, 0.19));
      return out;
    },
  },
];
