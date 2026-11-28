import * as THREE from 'three';
import type { HandleStyle, Kit, LegStyle } from '../kit';
import type { GenCtx, Generator, ParamReader } from '../types';
import type { Item } from '../../core/types';
import type { Sym } from '../../editor2d/symbols';
import { P, PT, R, L, box, opt, tvDims } from '../common';
import { screenMaterial } from '../finishes';

const tvParts = (bezel = '#1b1c1f') => [PT.custom('bezel', 'Bezel', 'matte-black', bezel), PT.body('wood-walnut', '#6b4630', 'Cabinet / stand'), PT.metal('matte-black', '#1d1e21', 'Mount / metal'), PT.custom('accent', 'Accent / LED', 'painted', '#f3ead8')];

const tvParams = (size = '55', state = 'off') => [P.screenSize(size), P.screenState(state), P.brightness()];

/** A TV panel centred at (x, y, z) facing +z, with bezel thickness and screen content. */
function tv(c: GenCtx, k: Kit, inches: number, x: number, y: number, z: number, depth = 0.05, bezel = 0.012) {
  const { w, h } = tvDims(inches);
  k.box(w + bezel * 2, h + bezel * 2, depth, x, y - h / 2 - bezel, z - depth / 2, c.mat('bezel'));
  k.panel(w, h, x, y, z + 0.001, screenMaterial(c.s('state'), c.n('brightness')));
  return { w, h };
}

/** Curves a flat geometry around a vertical axis in front of it (edges come towards +z). */
function bend(geo: THREE.BufferGeometry, radius: number): THREE.BufferGeometry {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const a = x / radius;
    const r = radius - z;
    pos.setXYZ(i, Math.sin(a) * r, pos.getY(i), radius - Math.cos(a) * r);
  }
  geo.computeVertexNormals();
  return geo;
}

const inchesOf = (p: ParamReader) => parseFloat(p.s('screen')) || 55;

const resizeWallTv = (padW = 0.03, padH = 0.03) => (item: Item, key: string, p: ParamReader) => {
  if (key !== 'screen') return;
  const d = tvDims(inchesOf(p));
  item.width = d.w + padW;
  item.height = d.h + padH;
};

export const MEDIA: Generator[] = [
  {
    id: 'tv-wall',
    name: 'Wall-mounted flat TV',
    category: 'TVs & Media',
    tags: 'television screen',
    size: [1.25, 0.06, 0.72],
    elevation: 1.05,
    wallMount: true,
    parts: tvParts(),
    params: tvParams('55', 'off'),
    onParam: resizeWallTv(),
    build: (c) => {
      c.k.box(0.3, 0.2, 0.02, 0, c.h / 2 - 0.1, -c.d / 2 + 0.01, c.mat('metal'));
      tv(c, c.k, inchesOf(c), 0, c.h / 2, c.d / 2, c.d - 0.02);
    },
    plan: (c) => [box(c.w, c.d, 0), L([-c.w / 2, c.d / 2 + 0.03, c.w / 2, c.d / 2 + 0.03], false, { dash: true })],
  },
  {
    id: 'tv-niche',
    name: 'Recessed wall-niche TV',
    category: 'TVs & Media',
    tags: 'feature wall built in led',
    size: [2.4, 0.25, 2.4],
    wallMount: true,
    parts: [...tvParts(), PT.custom('panel', 'Feature wall', 'wood-oak', '#c49a6c')],
    params: [...tvParams('65', 'art'), { key: 'led', label: 'LED cove light', kind: 'bool', def: true }],
    build: (c) => {
      const inches = inchesOf(c);
      const { w, h } = tvDims(inches);
      const nw = Math.min(c.w - 0.2, w + 0.3);
      const nh = h + 0.3;
      const ny = 1.1;
      const pm = c.mat('panel');
      c.k.box(c.w, c.h, 0.04, 0, 0, -c.d / 2 + 0.02, pm);
      // frame around the niche
      c.k.box((c.w - nw) / 2, c.h, c.d - 0.04, -(c.w + nw) / 4, 0, 0.02, pm);
      c.k.box((c.w - nw) / 2, c.h, c.d - 0.04, (c.w + nw) / 4, 0, 0.02, pm);
      c.k.box(nw, ny - nh / 2, c.d - 0.04, 0, 0, 0.02, pm);
      c.k.box(nw, c.h - ny - nh / 2, c.d - 0.04, 0, ny + nh / 2, 0.02, pm);
      tv(c, c.k, inches, 0, ny, -c.d / 2 + 0.1, 0.04);
      if (c.b('led')) c.k.box(nw - 0.04, 0.012, 0.012, 0, ny + nh / 2 - 0.02, c.d / 2 - 0.08, c.mat('accent'));
    },
    plan: (c) => [box(c.w, c.d, 0), R(-Math.min(c.w - 0.2, tvDims(inchesOf(c)).w + 0.3) / 2, -c.d / 2 + 0.04, Math.min(c.w - 0.2, tvDims(inchesOf(c)).w + 0.3), c.d - 0.04, { dash: true })],
  },
  {
    id: 'tv-credenza',
    name: 'TV on low credenza',
    category: 'TVs & Media',
    tags: 'tv unit console sideboard',
    size: [1.8, 0.45, 1.3],
    parts: tvParts(),
    params: [...tvParams('55', 'off'), P.drawers(2, 0, 4), P.handle('edge'), P.legs('tapered'), P.legH(0.1)],
    build: (c) => {
      const legH = c.s('legs') === 'none' ? 0 : c.n('legH');
      const ch = 0.5 - legH;
      c.k.legs(c.s('legs') as LegStyle, c.w, c.d, legH, c.mat('metal'), 0.06, 0.04);
      const n = Math.max(1, c.n('drawers'));
      const cw = c.w / n;
      for (let i = 0; i < n; i++) c.k.carcass({ w: cw, h: ch, d: c.d, x: -c.w / 2 + cw * (i + 0.5), y: legH, body: c.mat('body'), front: c.mat('body'), handleMat: c.mat('metal'), handle: c.s('handle') as HandleStyle, doors: 1 });
      const inches = inchesOf(c);
      const { h } = tvDims(inches);
      c.k.box(0.35, 0.02, 0.22, 0, 0.5, 0, c.mat('bezel'));
      c.k.box(0.06, 0.08, 0.04, 0, 0.52, 0, c.mat('bezel'));
      tv(c, c.k, inches, 0, 0.6 + h / 2, 0.03, 0.04);
    },
    plan: (c) => [box(c.w, c.d, 0.02), R(-tvDims(inchesOf(c)).w / 2, -0.02, tvDims(inchesOf(c)).w, 0.05)],
  },
  {
    id: 'tv-arm',
    name: 'Swivel / articulating arm TV',
    category: 'TVs & Media',
    tags: 'bracket swing arm',
    size: [1.1, 0.6, 0.65],
    elevation: 1.05,
    wallMount: true,
    parts: tvParts(),
    params: [...tvParams('50', 'off'), { key: 'swivel', label: 'Swivel', kind: 'range', min: -60, max: 60, step: 5, def: 20, suffix: '°' }, { key: 'reach', label: 'Arm extension', kind: 'range', min: 0.1, max: 1, step: 0.05, def: 0.6 }],
    build: (c) => {
      const inches = inchesOf(c);
      const reach = c.n('reach') * (c.d - 0.12);
      const sw = (c.n('swivel') * Math.PI) / 180;
      const y = c.h / 2;
      c.k.box(0.12, 0.3, 0.02, 0, y - 0.15, -c.d / 2 + 0.01, c.mat('metal'));
      const ex = Math.sin(sw) * reach * 0.4;
      c.k.tube([0, y, -c.d / 2 + 0.03], [ex, y, -c.d / 2 + 0.03 + reach * 0.55], 0.018, c.mat('metal'));
      c.k.tube([ex, y, -c.d / 2 + 0.03 + reach * 0.55], [0, y, -c.d / 2 + 0.03 + reach], 0.018, c.mat('metal'));
      const head = c.k.sub(0, 0, -c.d / 2 + 0.06 + reach, sw);
      tv(c, head, inches, 0, y, 0.04, 0.04);
    },
    plan: (c) => [R(-0.06, -c.d / 2, 0.12, 0.03), L([0, -c.d / 2, 0, -c.d / 2 + 0.06 + c.n('reach') * (c.d - 0.12)]), R(-c.w / 2, -c.d / 2 + 0.06 + c.n('reach') * (c.d - 0.12), c.w, 0.05)],
  },
  {
    id: 'tv-easel',
    name: 'Floor easel / tripod TV',
    category: 'TVs & Media',
    tags: 'stand art studio',
    size: [1.25, 0.7, 1.75],
    parts: [PT.custom('bezel', 'Bezel', 'matte-black', '#1b1c1f'), PT.body('wood-oak', '#c49a6c', 'Easel'), PT.metal('matte-black', '#1d1e21', 'Brackets'), PT.custom('accent', 'Accent', 'painted', '#f3ead8')],
    params: tvParams('55', 'art'),
    build: (c) => {
      const inches = inchesOf(c);
      const { h } = tvDims(inches);
      const top = c.h;
      for (const s of [-1, 1]) c.k.bar([s * 0.35, 0, 0.12], [s * 0.08, top, 0], 0.035, c.mat('body'));
      c.k.bar([0, 0, -c.d / 2 + 0.05], [0, top * 0.95, -0.02], 0.03, c.mat('body'));
      c.k.box(0.9, 0.03, 0.06, 0, 0.62, 0.08, c.mat('body'));
      const g = c.k.sub(0, 0, 0.1);
      g.g.rotation.x = -0.12;
      tv(c, g, inches, 0, 0.66 + h / 2, 0.02, 0.035);
    },
    plan: (c) => [L([-0.35, 0.12, 0.35, 0.12]), L([-0.35, 0.12, 0, -c.d / 2 + 0.05, 0.35, 0.12]), R(-c.w / 2, 0.06, c.w, 0.05)],
  },
  {
    id: 'tv-curved',
    name: 'Curved ultrawide TV',
    category: 'TVs & Media',
    tags: 'curved monitor gaming 21:9',
    size: [1.75, 0.35, 0.85],
    elevation: 0.5,
    parts: tvParts(),
    params: [{ key: 'screen', label: 'Screen size', kind: 'select', def: '65', options: opt(['49', '49"'], ['55', '55"'], ['65', '65"'], ['75', '75"']) }, P.screenState('bright'), P.brightness(), { key: 'curve', label: 'Curvature', kind: 'range', min: 0.2, max: 1, step: 0.05, def: 0.55 }],
    build: (c) => {
      const inches = inchesOf(c);
      const diag = inches * 0.0254;
      const w = (diag * 21) / Math.hypot(21, 9);
      const h = (diag * 9) / Math.hypot(21, 9);
      const curve = c.n('curve');
      const radius = w / (curve * 1.6);
      const y0 = 0.18;
      const screen = new THREE.Mesh(bend(new THREE.PlaneGeometry(w, h, 24, 1), radius), screenMaterial(c.s('state'), c.n('brightness')));
      screen.position.set(0, y0 + h / 2, 0.001);
      c.k.add(screen);
      const back = new THREE.Mesh(bend(new THREE.BoxGeometry(w + 0.02, h + 0.02, 0.03, 24, 1, 1), radius), c.mat('bezel'));
      back.position.set(0, y0 + h / 2, -0.016);
      c.k.add(back);
      c.k.box(0.08, y0 + 0.05, 0.04, 0, 0, -0.06, c.mat('metal'));
      c.k.box(0.5, 0.015, 0.26, 0, 0, 0, c.mat('metal'));
    },
    plan: (c) => [L([-c.w / 2, 0.02, -c.w / 4, -0.04, 0, -0.06, c.w / 4, -0.04, c.w / 2, 0.02]), R(-0.25, -0.13, 0.5, 0.26)],
  },
  {
    id: 'tv-frame-art',
    name: 'Frame / art TV',
    category: 'TVs & Media',
    tags: 'art mode picture frame',
    size: [1.3, 0.05, 0.77],
    elevation: 1.2,
    wallMount: true,
    parts: [PT.custom('bezel', 'Frame', 'wood-white', '#efe9df'), PT.body('wood-oak', '#c49a6c', 'Stand'), PT.metal('matte-black', '#1d1e21', 'Mount'), PT.custom('accent', 'Mat board', 'painted', '#f7f5f0')],
    params: [P.screenSize('55'), P.screenState('art'), P.brightness(0.8), { key: 'mat', label: 'Mat border', kind: 'bool', def: true }],
    onParam: resizeWallTv(0.1, 0.1),
    build: (c) => {
      const { w, h } = tvDims(inchesOf(c));
      c.k.box(c.w, c.h, c.d, 0, 0, 0, c.mat('bezel'));
      const inset = c.b('mat') ? 0.06 : 0;
      if (inset) c.k.panel(w, h, 0, c.h / 2, c.d / 2 + 0.001, c.mat('accent'));
      c.k.panel(w - inset * 2, h - inset * 2, 0, c.h / 2, c.d / 2 + 0.002, screenMaterial(c.s('state'), c.n('brightness')));
    },
    plan: (c) => [box(c.w, c.d, 0)],
  },
  {
    id: 'projector-screen',
    name: 'Ceiling projector + screen',
    category: 'TVs & Media',
    tags: 'home cinema theatre',
    size: [2.7, 3.4, 2.7],
    ceilingMount: false,
    parts: [PT.custom('bezel', 'Screen housing', 'painted', '#f1f1ef'), PT.body('plastic', '#e9e9e9', 'Projector'), PT.metal('matte-black', '#1d1e21', 'Mount'), PT.custom('accent', 'Screen surface', 'painted', '#fbfbfb')],
    params: [{ key: 'size', label: 'Screen size', kind: 'select', def: '120', options: opt(['100', '100"'], ['120', '120"'], ['135', '135"'], ['150', '150"']) }, { key: 'state', label: 'Projector', kind: 'select', def: 'off', options: opt(['off', 'Off / screen up'], ['art', 'Ambient'], ['bright', 'Movie playing']) }, P.brightness()],
    onParam: (item, key, p) => {
      if (key === 'size') item.width = tvDims(parseFloat(p.s('size'))).w + 0.2;
    },
    build: (c) => {
      const { w, h } = tvDims(parseFloat(c.s('size')) || 120);
      const top = c.h - 0.05;
      c.k.box(w + 0.15, 0.1, 0.1, 0, top - 0.1, -c.d / 2 + 0.06, c.mat('bezel'));
      const down = c.s('state') !== 'off';
      const sh = down ? h + 0.25 : 0.0;
      if (down) {
        c.k.panel(w, h, 0, top - 0.25 - h / 2, -c.d / 2 + 0.06, screenMaterial(c.s('state'), c.n('brightness')));
        c.k.box(w + 0.02, 0.025, 0.025, 0, top - 0.1 - sh, -c.d / 2 + 0.06, c.mat('metal'));
      }
      const pz = c.d / 2 - 0.3;
      c.k.box(0.04, 0.3, 0.04, 0, top - 0.3, pz, c.mat('metal'));
      c.k.box(0.4, 0.13, 0.32, 0, top - 0.43, pz, c.mat('body'));
      c.k.cyl(0.04, 0.04, 0.03, 0, top - 0.37, pz - 0.16, c.mat('metal'), 16).rotation.x = Math.PI / 2;
    },
    plan: (c) => {
      const { w } = tvDims(parseFloat(c.s('size')) || 120);
      return [R(-w / 2 - 0.07, -c.d / 2, w + 0.15, 0.1), R(-0.2, c.d / 2 - 0.46, 0.4, 0.32), L([-0.15, c.d / 2 - 0.46, -w / 2, -c.d / 2 + 0.1], false, { dash: true }), L([0.15, c.d / 2 - 0.46, w / 2, -c.d / 2 + 0.1], false, { dash: true })];
    },
  },
  {
    id: 'media-wall',
    name: 'Full media wall with shelves',
    category: 'TVs & Media',
    tags: 'entertainment unit bookcase',
    size: [3.2, 0.42, 2.4],
    wallMount: true,
    parts: [...tvParts(), PT.custom('panel', 'Back panel', 'wood-walnut', '#6b4630')],
    params: [...tvParams('65', 'off'), P.shelves(4, 7), P.handle('none'), { key: 'led', label: 'LED shelf lights', kind: 'bool', def: true }],
    build: (c) => {
      const tower = Math.min(0.75, c.w * 0.24);
      const mid = c.w - tower * 2;
      const base = 0.5;
      for (const s of [-1, 1]) c.k.carcass({ w: tower, h: c.h, d: c.d, x: s * (c.w / 2 - tower / 2), body: c.mat('body'), front: c.mat('body'), handleMat: c.mat('metal'), handle: 'none', shelves: c.n('shelves'), interior: c.mat('panel') });
      c.k.carcass({ w: mid, h: base, d: c.d, body: c.mat('body'), front: c.mat('body'), handleMat: c.mat('metal'), handle: c.s('handle') as HandleStyle, doors: 3 });
      c.k.box(mid, c.h - base, 0.03, 0, base, -c.d / 2 + 0.015, c.mat('panel'));
      c.k.box(mid, 0.04, c.d, 0, c.h - 0.04, 0, c.mat('body'));
      if (c.b('led')) for (let i = 1; i <= c.n('shelves'); i++) for (const s of [-1, 1]) c.k.box(tower - 0.06, 0.008, 0.01, s * (c.w / 2 - tower / 2), (c.h * i) / (c.n('shelves') + 1) - 0.01, c.d / 2 - 0.04, c.mat('accent'));
      const inches = inchesOf(c);
      const { h } = tvDims(inches);
      tv(c, c.k, inches, 0, base + 0.2 + h / 2, -c.d / 2 + 0.07, 0.04);
    },
    plan: (c) => {
      const tower = Math.min(0.75, c.w * 0.24);
      return [box(c.w, c.d, 0), R(-c.w / 2, -c.d / 2, tower, c.d), R(c.w / 2 - tower, -c.d / 2, tower, c.d), R(-tvDims(inchesOf(c)).w / 2, -c.d / 2 + 0.03, tvDims(inchesOf(c)).w, 0.05)];
    },
  },
  {
    id: 'desk-dual-monitor',
    name: 'Dual-monitor gaming / office setup',
    category: 'TVs & Media',
    tags: 'computer workstation gaming pc',
    size: [1.6, 0.75, 1.25],
    parts: [PT.custom('bezel', 'Monitors', 'matte-black', '#1b1c1f'), PT.top('wood-walnut', '#3e2c22', 'Desk top'), PT.metal('matte-black', '#1d1e21', 'Frame / arms'), PT.custom('accent', 'RGB accent', 'painted', '#7c3aed')],
    params: [{ key: 'monitors', label: 'Monitors', kind: 'int', min: 1, max: 3, def: 2 }, { key: 'msize', label: 'Monitor size', kind: 'select', def: '27', options: opt(['24', '24"'], ['27', '27"'], ['32', '32"']) }, P.screenState('bright'), P.brightness(), { key: 'tower', label: 'PC tower', kind: 'bool', def: true }],
    build: (c) => {
      const top = 0.74;
      c.k.box(c.w, 0.03, c.d, 0, top, 0, c.mat('top'));
      for (const s of [-1, 1]) {
        c.k.box(0.06, top, 0.06, s * (c.w / 2 - 0.08), 0, 0, c.mat('metal'));
        c.k.box(0.06, 0.03, c.d - 0.1, s * (c.w / 2 - 0.08), 0, 0, c.mat('metal'));
      }
      const n = c.n('monitors');
      const { w, h } = tvDims(parseFloat(c.s('msize')) || 27);
      const total = n * w + (n - 1) * 0.01;
      c.k.box(0.25, 0.015, 0.2, 0, top + 0.03, -c.d / 2 + 0.15, c.mat('metal'));
      c.k.box(0.04, 0.3, 0.04, 0, top + 0.03, -c.d / 2 + 0.12, c.mat('metal'));
      for (let i = 0; i < n; i++) {
        const x = -total / 2 + w / 2 + i * (w + 0.01);
        const ang = n > 1 ? (x / total) * -0.6 : 0;
        const g = c.k.sub(x, 0, -c.d / 2 + 0.2, ang);
        g.box(w + 0.02, h + 0.02, 0.03, 0, top + 0.17, -0.015, c.mat('bezel'));
        g.panel(w, h, 0, top + 0.18 + h / 2, 0.001, screenMaterial(c.s('state'), c.n('brightness')));
      }
      c.k.box(0.44, 0.02, 0.14, -0.05, top + 0.03, 0.1, c.mat('bezel'));
      c.k.box(0.07, 0.02, 0.11, 0.3, top + 0.03, 0.1, c.mat('bezel'));
      c.k.box(0.9, 0.003, 0.4, 0.05, top + 0.03, 0.08, c.mat('bezel'));
      if (c.b('tower')) {
        c.k.box(0.22, 0.48, 0.46, c.w / 2 - 0.25, 0, -0.05, c.mat('bezel'));
        c.k.box(0.005, 0.4, 0.38, c.w / 2 - 0.36, 0.04, -0.05, c.mat('accent'));
      }
    },
    plan: (c) => {
      const out: Sym[] = [box(c.w, c.d, 0.02)];
      const n = c.n('monitors');
      const { w } = tvDims(parseFloat(c.s('msize')) || 27);
      const total = n * w;
      out.push(R(-total / 2, -c.d / 2 + 0.17, total, 0.04), R(-0.27, 0.03, 0.44, 0.14));
      return out;
    },
  },
];
