import type { HandleStyle, LegStyle } from '../kit';
import type { GenCtx, Generator } from '../types';
import type { Sym } from '../../editor2d/symbols';
import { P, PT, R, L, box } from '../common';

const storeParts = (body: [string, string] = ['painted', '#e8e2d8'], front: [string, string] = ['painted', '#e8e2d8']) => [
  PT.front(front[0] as never, front[1]),
  PT.body(body[0] as never, body[1], 'Carcass'),
  PT.handle(),
  PT.custom('interior', 'Interior', 'wood-oak', '#d8c3a5'),
  PT.custom('rod', 'Hanging rail / clothes', 'chrome', '#e9eaec'),
];

const wardrobeBuild = (c: GenCtx) => {
  const doors = c.n('doors');
  const plinth = 0.08;
  c.k.box(c.w - 0.02, plinth, c.d - 0.04, 0, 0, -0.01, c.mat('body'));
  c.k.carcass({ w: c.w, h: c.h - plinth, d: c.d, y: plinth, body: c.mat('body'), front: c.mat('front'), handleMat: c.mat('handle'), handle: c.s('handle') as HandleStyle, doors, open: c.b('open'), interior: c.mat('interior'), shelves: 0 });
  c.k.box(c.w - 0.04, 0.018, c.d - 0.04, 0, c.h - 0.38, 0, c.mat('interior'));
  if (c.b('open')) {
    const bw = c.w / Math.max(1, Math.ceil(doors / 2));
    for (let i = 0; i < Math.ceil(doors / 2); i++) {
      const x = -c.w / 2 + bw * (i + 0.5);
      if (i % 2 === 0) clothesSimple(c, x, bw, c.h - 0.45, 0);
      else for (let s = 0; s < 4; s++) c.k.box(bw - 0.04, 0.018, c.d - 0.06, x, plinth + 0.35 + s * 0.38, 0, c.mat('interior'));
    }
  }
};

/** Hanging rail plus garments, using the clothes part colour for the rail only. */
function clothesSimple(c: GenCtx, x: number, w: number, y: number, z: number) {
  const rail = c.k.cyl(0.012, 0.012, w - 0.04, x, y, z, c.mat('rod'), 8);
  rail.rotation.z = Math.PI / 2;
  rail.position.set(x, y, z);
  const n = Math.max(2, Math.floor(w / 0.09));
  for (let i = 0; i < n; i++) {
    const cx = x - w / 2 + 0.06 + (i * (w - 0.12)) / Math.max(1, n - 1);
    const len = 0.7 + ((i * 7) % 3) * 0.15;
    c.k.soft(0.035, len, Math.min(0.44, c.d - 0.12), cx, y - len - 0.04, z, c.mat('interior'), 0.015);
  }
}

const doorPlan = (w: number, d: number, doors: number, open: boolean): Sym[] => {
  const out: Sym[] = [box(w, d, 0)];
  const dw = w / doors;
  for (let i = 1; i < doors; i++) out.push(L([-w / 2 + dw * i, d / 2 - 0.03, -w / 2 + dw * i, d / 2]));
  if (open)
    for (let i = 0; i < doors; i++) {
      const left = i % 2 === 0;
      const hx = -w / 2 + dw * i + (left ? 0 : dw);
      out.push(L([hx, d / 2, hx, d / 2 + dw], false, { dash: true }));
    }
  return out;
};

export const STORAGE: Generator[] = [
  {
    id: 'wardrobe-2door',
    name: '2-door hinged wardrobe',
    category: 'Wardrobes & Storage',
    tags: 'closet cupboard armoire',
    size: [1.0, 0.6, 2.1],
    parts: storeParts(),
    params: [P.doors(2, 1, 4), P.handle('bar'), P.open()],
    build: wardrobeBuild,
    plan: (c) => doorPlan(c.w, c.d, c.n('doors'), c.b('open')),
  },
  {
    id: 'wardrobe-3door',
    name: '3-door hinged wardrobe',
    category: 'Wardrobes & Storage',
    tags: 'closet cupboard',
    size: [1.5, 0.6, 2.2],
    parts: storeParts(['wood-oak', '#c49a6c'], ['wood-oak', '#c49a6c']),
    params: [P.doors(3, 1, 6), P.handle('edge'), P.open()],
    build: wardrobeBuild,
    plan: (c) => doorPlan(c.w, c.d, c.n('doors'), c.b('open')),
  },
  {
    id: 'wardrobe-sliding',
    name: 'Sliding-door wardrobe',
    category: 'Wardrobes & Storage',
    tags: 'slider mirror closet',
    size: [2.0, 0.65, 2.3],
    parts: [...storeParts(['painted', '#f1f1ef'], ['glass-frosted', '#eef4f6']), PT.metal('matte-black', '#1d1e21', 'Track / frame')],
    params: [P.doors(2, 2, 4), P.open('Doors slid open'), { key: 'mirror', label: 'Mirror panel', kind: 'bool', def: false }],
    build: (c) => {
      const n = c.n('doors');
      const plinth = 0.08;
      c.k.box(c.w - 0.02, plinth, c.d - 0.04, 0, 0, -0.03, c.mat('body'));
      c.k.carcass({ w: c.w, h: c.h - plinth, d: c.d - 0.08, y: plinth, z: -0.04, body: c.mat('body'), front: c.mat('front'), handleMat: c.mat('handle'), handle: 'none', interior: c.mat('interior') });
      c.k.box(c.w, 0.05, 0.08, 0, c.h - 0.05, c.d / 2 - 0.04, c.mat('metal'));
      c.k.box(c.w, 0.02, 0.08, 0, plinth, c.d / 2 - 0.04, c.mat('metal'));
      const dw = c.w / n + 0.02;
      for (let i = 0; i < n; i++) {
        const shift = c.b('open') && i % 2 === 1 ? -dw : 0;
        const x = -c.w / 2 + dw / 2 + (i * (c.w - dw)) / Math.max(1, n - 1) + shift;
        const z = c.d / 2 - 0.02 - (i % 2) * 0.035;
        c.k.box(dw, c.h - plinth - 0.07, 0.025, x, plinth + 0.02, z, c.b('mirror') && i === 0 ? c.mat('rod') : c.mat('front'));
        c.k.box(dw, 0.03, 0.03, x, plinth + 0.02, z, c.mat('metal'));
        c.k.box(dw, 0.03, 0.03, x, c.h - 0.08, z, c.mat('metal'));
        for (const s of [-1, 1]) c.k.box(0.03, c.h - plinth - 0.07, 0.03, x + s * (dw / 2 - 0.015), plinth + 0.02, z, c.mat('metal'));
      }
      if (c.b('open')) clothesSimple(c, -c.w / 2 + c.w / n / 2, c.w / n, c.h - 0.4, -0.04);
    },
    plan: (c) => [box(c.w, c.d, 0), L([-c.w / 2, c.d / 2 - 0.03, c.w / 2, c.d / 2 - 0.03]), L([-c.w / 2, c.d / 2 - 0.065, c.w / 2, c.d / 2 - 0.065])],
  },
  {
    id: 'closet-walkin',
    name: 'Walk-in closet system',
    category: 'Wardrobes & Storage',
    tags: 'dressing room open shelving',
    size: [2.4, 2.0, 2.3],
    parts: storeParts(['wood-walnut', '#6b4630'], ['wood-walnut', '#6b4630']),
    params: [{ key: 'layout', label: 'Layout', kind: 'select', def: 'u', options: [{ value: 'u', label: 'U-shape' }, { value: 'l', label: 'L-shape' }, { value: 'i', label: 'Single wall' }] }, { key: 'island', label: 'Centre island', kind: 'bool', def: true }, P.handle('edge')],
    build: (c) => {
      const dd = 0.55;
      const unit = (x: number, z: number, w: number, ry: number, kind: number) => {
        const g = c.k.sub(x, 0, z, ry);
        g.box(0.02, c.h, dd, -w / 2, 0, 0, c.mat('body'));
        g.box(0.02, c.h, dd, w / 2, 0, 0, c.mat('body'));
        g.box(w, 0.02, dd, 0, c.h - 0.02, 0, c.mat('body'));
        g.box(w, 0.08, dd, 0, 0, 0, c.mat('body'));
        g.box(w, c.h, 0.01, 0, 0, -dd / 2, c.mat('interior'));
        const bays = Math.max(1, Math.round(w / 0.8));
        const bw = w / bays;
        for (let b = 0; b < bays; b++) {
          const bx = -w / 2 + bw * (b + 0.5);
          if (b > 0) g.box(0.02, c.h, dd, -w / 2 + bw * b, 0, 0, c.mat('body'));
          if ((b + kind) % 3 === 0) {
            const rail = g.cyl(0.012, 0.012, bw - 0.04, bx, c.h - 0.35, 0, c.mat('rod'), 8);
            rail.rotation.z = Math.PI / 2;
            rail.position.set(bx, c.h - 0.35, 0);
            for (let i = 0; i < 6; i++) g.soft(0.035, 0.85, 0.42, bx - bw / 2 + 0.08 + (i * (bw - 0.16)) / 5, c.h - 1.25, 0, c.mat('interior'), 0.015);
            g.box(bw - 0.04, 0.02, dd - 0.02, bx, c.h - 0.3, 0, c.mat('interior'));
          } else if ((b + kind) % 3 === 1) {
            for (let s = 0; s < 6; s++) g.box(bw - 0.04, 0.02, dd - 0.04, bx, 0.3 + s * 0.32, 0, c.mat('interior'));
          } else {
            for (let i = 0; i < 4; i++) {
              g.box(bw - 0.04, 0.2, 0.02, bx, 0.1 + i * 0.22, dd / 2 - 0.01, c.mat('front'));
              g.handle(c.s('handle') as HandleStyle, bx, 0.2 + i * 0.22, dd / 2, c.mat('handle'), false, 0.2);
            }
            for (let s = 0; s < 3; s++) g.box(bw - 0.04, 0.02, dd - 0.04, bx, 1.2 + s * 0.32, 0, c.mat('interior'));
          }
        }
      };
      const lay = c.s('layout');
      unit(0, -c.d / 2 + dd / 2, c.w, 0, 0);
      if (lay !== 'i') unit(-c.w / 2 + dd / 2, dd / 2, c.d - dd, Math.PI / 2, 1);
      if (lay === 'u') unit(c.w / 2 - dd / 2, dd / 2, c.d - dd, -Math.PI / 2, 2);
      if (c.b('island')) {
        c.k.carcass({ w: Math.min(1.2, c.w - 1.4), h: 0.9, d: 0.6, z: 0.25, body: c.mat('body'), front: c.mat('front'), handleMat: c.mat('handle'), handle: c.s('handle') as HandleStyle, drawers: 4 });
        c.k.box(Math.min(1.2, c.w - 1.4) + 0.04, 0.02, 0.64, 0, 0.9, 0.25, c.mat('handle'));
      }
    },
    plan: (c) => {
      const dd = 0.55;
      const lay = c.s('layout');
      const out: Sym[] = [R(-c.w / 2, -c.d / 2, c.w, dd)];
      if (lay !== 'i') out.push(R(-c.w / 2, -c.d / 2 + dd, dd, c.d - dd));
      if (lay === 'u') out.push(R(c.w / 2 - dd, -c.d / 2 + dd, dd, c.d - dd));
      if (c.b('island')) out.push(R(-Math.min(1.2, c.w - 1.4) / 2, -0.05, Math.min(1.2, c.w - 1.4), 0.6));
      return out;
    },
  },
  {
    id: 'chest-drawers',
    name: 'Chest of drawers',
    category: 'Wardrobes & Storage',
    tags: 'dresser tallboy',
    size: [0.9, 0.48, 1.1],
    parts: storeParts(['wood-oak', '#c49a6c'], ['wood-oak', '#c49a6c']),
    params: [P.drawers(5, 2, 8), { key: 'columns', label: 'Columns', kind: 'int', min: 1, max: 3, def: 1 }, P.handle('knob'), P.legs('tapered'), P.legH(0.1), P.open('Top drawer open')],
    build: (c) => {
      const legH = c.s('legs') === 'none' ? 0 : c.n('legH');
      c.k.legs(c.s('legs') as LegStyle, c.w, c.d, legH, c.mat('body'), 0.04, 0.04);
      const cols = c.n('columns');
      const cw = c.w / cols;
      for (let i = 0; i < cols; i++) c.k.carcass({ w: cw, h: c.h - legH, d: c.d, x: -c.w / 2 + cw * (i + 0.5), y: legH, body: c.mat('body'), front: c.mat('front'), handleMat: c.mat('handle'), handle: c.s('handle') as HandleStyle, drawers: c.n('drawers'), open: c.b('open') && i === 0, interior: c.mat('interior') });
    },
    plan: (c) => [box(c.w, c.d, 0.01), ...(c.b('open') ? [R(-c.w / 2, c.d / 2, c.w / c.n('columns'), c.d * 0.55, { dash: true })] : [])],
  },
  {
    id: 'bookshelf-tall',
    name: 'Tall bookshelf',
    category: 'Wardrobes & Storage',
    tags: 'bookcase library shelving',
    size: [0.9, 0.35, 2.0],
    parts: [...storeParts(['wood-walnut', '#6b4630'], ['wood-walnut', '#6b4630']), PT.custom('books', 'Books', 'painted', '#8a3b3b')],
    params: [P.shelves(5, 8), { key: 'books', label: 'Show books', kind: 'bool', def: true }, { key: 'lowerDoors', label: 'Lower doors', kind: 'bool', def: false }, P.handle('knob')],
    build: (c) => {
      c.k.carcass({ w: c.w, h: c.h, d: c.d, body: c.mat('body'), front: c.mat('front'), handleMat: c.mat('handle'), handle: 'none', shelves: c.n('shelves'), interior: c.mat('interior') });
      const n = c.n('shelves');
      const sh = c.h / (n + 1);
      if (c.b('lowerDoors')) c.k.carcass({ w: c.w - 0.036, h: sh, d: 0.02, z: c.d / 2 - 0.01, body: c.mat('front'), front: c.mat('front'), handleMat: c.mat('handle'), handle: c.s('handle') as HandleStyle, doors: 2 });
      if (c.b('books')) {
        const start = c.b('lowerDoors') ? 1 : 0;
        for (let r = start; r <= n; r++) {
          let x = -c.w / 2 + 0.03;
          let i = r * 3;
          while (x < c.w / 2 - 0.12) {
            const bw = 0.025 + ((i * 7) % 4) * 0.008;
            const bh = sh * (0.6 + ((i * 5) % 4) * 0.08);
            if ((i + r) % 9 !== 4) c.k.box(bw, bh, c.d * 0.7, x + bw / 2, r * sh + 0.018, 0.0, i % 3 === 0 ? c.mat('interior') : c.mat('books'));
            x += bw + 0.003;
            i++;
          }
        }
      }
    },
    plan: (c) => [box(c.w, c.d, 0), L([-c.w / 2 + 0.02, c.d / 2 - 0.02, c.w / 2 - 0.02, c.d / 2 - 0.02])],
  },
  {
    id: 'cube-organizer',
    name: 'Cube organizer',
    category: 'Wardrobes & Storage',
    tags: 'kallax cubby storage bins',
    size: [1.15, 0.39, 1.15],
    parts: [...storeParts(['painted', '#f4f4f2'], ['fabric', '#b9a88f']), PT.custom('books', 'Bins', 'fabric', '#b9a88f')],
    params: [{ key: 'cols', label: 'Columns', kind: 'int', min: 1, max: 5, def: 3 }, { key: 'rows', label: 'Rows', kind: 'int', min: 1, max: 5, def: 3 }, { key: 'bins', label: 'Fabric bins', kind: 'int', min: 0, max: 25, def: 4 }],
    onParam: (item, key, p) => {
      if (key === 'cols') item.width = p.n('cols') * 0.37 + 0.04;
      if (key === 'rows') item.height = p.n('rows') * 0.37 + 0.04;
    },
    build: (c) => {
      const cols = c.n('cols');
      const rows = c.n('rows');
      const t = 0.025;
      const cw = (c.w - t) / cols;
      const rh = (c.h - t) / rows;
      for (let i = 0; i <= cols; i++) c.k.box(t, c.h, c.d, -c.w / 2 + t / 2 + i * cw, 0, 0, c.mat('body'));
      for (let j = 0; j <= rows; j++) c.k.box(c.w, t, c.d, 0, j * rh, 0, c.mat('body'));
      c.k.box(c.w, c.h, 0.005, 0, 0, -c.d / 2, c.mat('body'));
      let b = c.n('bins');
      for (let j = 0; j < rows && b > 0; j++)
        for (let i = 0; i < cols && b > 0; i++) {
          if ((i + j) % 2 === 0) {
            c.k.soft(cw - t - 0.02, rh - t - 0.04, c.d - 0.04, -c.w / 2 + t + cw * (i + 0.5) - t / 2, j * rh + t, 0.01, c.mat('books'), 0.015);
            b--;
          }
        }
    },
    plan: (c) => {
      const out: Sym[] = [box(c.w, c.d, 0)];
      const cols = c.n('cols');
      for (let i = 1; i < cols; i++) out.push(L([-c.w / 2 + (i * c.w) / cols, -c.d / 2, -c.w / 2 + (i * c.w) / cols, c.d / 2]));
      return out;
    },
  },
  {
    id: 'shoe-cabinet',
    name: 'Shoe cabinet',
    category: 'Wardrobes & Storage',
    tags: 'entryway shoe rack tilt',
    size: [0.9, 0.3, 1.1],
    wallMount: true,
    parts: storeParts(['painted', '#ffffff'], ['painted', '#ffffff']),
    params: [{ key: 'flaps', label: 'Tilt-out flaps', kind: 'int', min: 1, max: 4, def: 3 }, P.handle('bar'), P.open('Flaps open')],
    build: (c) => {
      const n = c.n('flaps');
      c.k.carcass({ w: c.w, h: c.h, d: c.d, body: c.mat('body'), front: c.mat('front'), handleMat: c.mat('handle'), handle: 'none' });
      const fh = (c.h - 0.04) / n;
      for (let i = 0; i < n; i++) {
        const y = 0.02 + i * fh;
        const hinge = c.k.sub(0, y, c.d / 2 + 0.01);
        hinge.g.rotation.x = c.b('open') && i === n - 1 ? 0.6 : 0;
        hinge.box(c.w - 0.01, fh - 0.006, 0.02, 0, 0, 0, c.mat('front'));
        hinge.handle(c.s('handle') as HandleStyle, 0, fh - 0.04, 0.01, c.mat('handle'), false, 0.25);
      }
      c.k.box(c.w + 0.02, 0.025, c.d + 0.01, 0, c.h, 0, c.mat('interior'));
    },
    plan: (c) => [box(c.w, c.d, 0)],
  },
  {
    id: 'sideboard-buffet',
    name: 'Sideboard / buffet',
    category: 'Wardrobes & Storage',
    tags: 'credenza dining storage',
    size: [1.8, 0.48, 0.82],
    parts: storeParts(['wood-walnut', '#6b4630'], ['wood-walnut', '#6b4630']),
    params: [P.doors(4, 2, 6), { key: 'drawerRow', label: 'Top drawer row', kind: 'bool', def: true }, P.handle('cup'), P.legs('tapered'), P.legH(0.18), P.open()],
    build: (c) => {
      const legH = c.s('legs') === 'none' ? 0 : c.n('legH');
      c.k.legs(c.s('legs') as LegStyle, c.w, c.d, legH, c.mat('body'), 0.06, 0.045);
      const body = c.h - legH;
      const dr = c.b('drawerRow') ? 0.16 : 0;
      c.k.carcass({ w: c.w, h: body - dr, d: c.d, y: legH, body: c.mat('body'), front: c.mat('front'), handleMat: c.mat('handle'), handle: c.s('handle') as HandleStyle, doors: c.n('doors'), open: c.b('open'), interior: c.mat('interior'), shelves: 1 });
      if (dr) {
        const n = Math.max(2, Math.round(c.n('doors') / 2));
        const dw = c.w / n;
        for (let i = 0; i < n; i++) c.k.carcass({ w: dw, h: dr, d: c.d, x: -c.w / 2 + dw * (i + 0.5), y: c.h - dr, body: c.mat('body'), front: c.mat('front'), handleMat: c.mat('handle'), handle: c.s('handle') as HandleStyle, drawers: 1 });
      }
    },
    plan: (c) => doorPlan(c.w, c.d, c.n('doors'), c.b('open')),
  },
  {
    id: 'shelves-floating',
    name: 'Floating wall shelves',
    category: 'Wardrobes & Storage',
    tags: 'wall shelf ledge',
    size: [1.2, 0.25, 0.9],
    elevation: 1.1,
    wallMount: true,
    parts: [PT.front('wood-oak', '#c49a6c', 'Shelves'), PT.body('matte-black', '#1d1e21', 'Brackets'), PT.handle(), PT.custom('interior', 'Decor', 'ceramic', '#e9e4da'), PT.custom('rod', 'Plants', 'painted', '#4b7a3a')],
    params: [{ key: 'count', label: 'Shelves', kind: 'int', min: 1, max: 6, def: 3 }, { key: 'brackets', label: 'Visible brackets', kind: 'bool', def: false }, { key: 'decor', label: 'Decor items', kind: 'bool', def: true }],
    build: (c) => {
      const n = c.n('count');
      for (let i = 0; i < n; i++) {
        const y = n === 1 ? 0 : (i * (c.h - 0.04)) / (n - 1);
        c.k.box(c.w, 0.035, c.d, 0, y, 0, c.mat('front'));
        if (c.b('brackets')) for (const s of [-1, 1]) {
          c.k.box(0.02, 0.15, 0.02, s * (c.w / 2 - 0.12), y - 0.15, -c.d / 2 + 0.01, c.mat('body'));
          c.k.box(0.02, 0.02, c.d - 0.04, s * (c.w / 2 - 0.12), y - 0.02, -0.02, c.mat('body'));
        }
        if (c.b('decor')) {
          c.k.cyl(0.05, 0.04, 0.14, -c.w / 2 + 0.15 + ((i * 0.37) % 0.6), y + 0.035, 0, c.mat('interior'), 14);
          c.k.sphere(0.07, c.w / 2 - 0.2 - ((i * 0.23) % 0.4), y + 0.12, 0, c.mat('rod'), 1, 0.8, 1);
          for (let b = 0; b < 5; b++) c.k.box(0.025, 0.18, c.d * 0.7, -0.05 + b * 0.03, y + 0.035, 0, c.mat('front'));
        }
      }
    },
    plan: (c) => [box(c.w, c.d, 0)],
  },
];

