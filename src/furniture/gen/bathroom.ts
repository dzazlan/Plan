import type { HandleStyle } from '../kit';
import type { GenCtx, Generator } from '../types';
import type { Sym } from '../../editor2d/symbols';
import { P, PT, R, L, C, E, box, opt, lightParams } from '../common';
import { glowMaterial, kelvinToHex } from '../finishes';

const bParts = () => [PT.ceramic('#fbfbfa', 'Ceramic'), PT.metal('chrome', '#e9eaec', 'Fittings'), PT.front('wood-oak', '#c49a6c', 'Vanity / fronts'), PT.stone('marble', '#f2f0ec', 'Counter / tiles'), PT.glass('glass-clear', '#d8eef4', 'Glass / mirror'), PT.handle('chrome', '#e9eaec')];

function toiletBowl(c: GenCtx, z0: number, y0: number) {
  const cer = c.mat('ceramic');
  c.k.lathe([[0.0, 0], [0.17, 0], [0.19, 0.12], [0.2, 0.25], [0.0, 0.25]], 0, y0 + 0.12, z0, cer).scale.z = 1.3;
  c.k.soft(0.37, 0.03, 0.46, 0, y0 + 0.37, z0 - 0.02, c.mat('ceramic'), 0.012);
}

function basin(c: GenCtx, x: number, y: number, z: number, style: string, w = 0.48, d = 0.38) {
  const cer = c.mat('ceramic');
  if (style === 'vessel') {
    c.k.lathe([[0, 0], [0.12, 0], [0.19, 0.1], [0.2, 0.14], [0.18, 0.14], [0.11, 0.03], [0, 0.03]], x, y, z, cer);
    tap(c, x, y, z - 0.22, true);
  } else {
    c.k.box(w, 0.02, d, x, y - 0.02, z, cer);
    c.k.sphere(Math.min(w, d) * 0.42, x, y - 0.03, z, cer, w / d, 0.35, 1);
    tap(c, x, y, z - d / 2 + 0.05, false);
  }
}

function tap(c: GenCtx, x: number, y: number, z: number, tall: boolean) {
  const m = c.mat('metal');
  const h = tall ? 0.3 : 0.16;
  c.k.cyl(0.02, 0.022, h, x, y, z, m, 12);
  c.k.tube([x, y + h - 0.01, z], [x, y + h - 0.03, z + 0.12], 0.011, m);
  c.k.box(0.014, 0.014, 0.06, x + 0.03, y + h - 0.05, z, m);
}

export const BATHROOM: Generator[] = [
  {
    id: 'b-toilet-bidet',
    name: 'Standard toilet + bidet sprayer',
    category: 'Bathroom',
    tags: 'wc close coupled health faucet shattaf',
    size: [0.4, 0.7, 0.8],
    wallMount: true,
    parts: bParts(),
    params: [{ key: 'sprayer', label: 'Bidet sprayer (health faucet)', kind: 'bool', def: true }, { key: 'lid', label: 'Lid', kind: 'select', def: 'closed', options: opt(['closed', 'Closed'], ['open', 'Open']) }],
    build: (c) => {
      const cer = c.mat('ceramic');
      c.k.soft(0.38, c.h - 0.42, 0.18, 0, 0.42, -c.d / 2 + 0.09, cer, 0.03);
      c.k.box(0.4, 0.03, 0.2, 0, c.h - 0.03, -c.d / 2 + 0.1, cer);
      c.k.cyl(0.025, 0.025, 0.008, 0, c.h, -c.d / 2 + 0.1, c.mat('metal'), 14);
      c.k.cyl(0.11, 0.13, 0.12, 0, 0, 0.0, cer, 20).scale.z = 1.3;
      toiletBowl(c, 0.05, 0);
      if (c.s('lid') === 'open') c.k.soft(0.36, 0.42, 0.025, 0, 0.4, -c.d / 2 + 0.2, cer, 0.012).rotation.x = -0.15;
      else c.k.soft(0.36, 0.025, 0.44, 0, 0.4, 0.03, cer, 0.012);
      if (c.b('sprayer')) {
        const sx = c.w / 2 + 0.12;
        c.k.box(0.05, 0.08, 0.03, sx, 0.55, -c.d / 2 + 0.015, c.mat('metal'));
        c.k.box(0.03, 0.1, 0.04, sx, 0.48, -c.d / 2 + 0.05, c.mat('metal'));
        c.k.pipe([[sx, 0.55, -c.d / 2 + 0.03], [sx + 0.02, 0.3, -c.d / 2 + 0.06], [sx, 0.48, -c.d / 2 + 0.06]], 0.006, c.mat('metal'));
      }
    },
    plan: (c) => [R(-0.19, -c.d / 2, 0.38, 0.19, { r: 0.03 }), E(0, 0.07, 0.19, 0.25), ...(c.b('sprayer') ? [C(c.w / 2 + 0.12, -c.d / 2 + 0.04, 0.03)] : [])],
  },
  {
    id: 'b-toilet-wallhung',
    name: 'Wall-hung toilet',
    category: 'Bathroom',
    tags: 'concealed cistern floating wc',
    size: [0.37, 0.54, 0.4],
    elevation: 0,
    wallMount: true,
    parts: bParts(),
    params: [{ key: 'flush', label: 'Flush plate', kind: 'bool', def: true }, { key: 'seatH', label: 'Seat height', kind: 'length', min: 0.38, max: 0.5, def: 0.42 }],
    build: (c) => {
      const y = c.n('seatH') - 0.37;
      c.k.soft(c.w, 0.32, c.d - 0.06, 0, y + 0.06, 0.03, c.mat('ceramic'), 0.12);
      c.k.soft(c.w - 0.02, 0.025, c.d - 0.1, 0, y + 0.38, 0.04, c.mat('ceramic'), 0.012);
      if (c.b('flush')) c.k.box(0.22, 0.15, 0.012, 0, 0.95, -c.d / 2 + 0.006, c.mat('metal'));
    },
    plan: (c) => [E(0, 0.03, c.w / 2, c.d / 2 - 0.03), L([-0.11, -c.d / 2, 0.11, -c.d / 2])],
  },
  {
    id: 'b-vanity-single',
    name: 'Single vanity + basin',
    category: 'Bathroom',
    tags: 'wash basin sink cabinet',
    size: [0.8, 0.5, 0.85],
    wallMount: true,
    parts: bParts(),
    params: [{ key: 'basin', label: 'Basin', kind: 'select', def: 'undermount', options: opt(['undermount', 'Integrated / undermount'], ['vessel', 'Vessel (on top)']) }, { key: 'floating', label: 'Wall-floating cabinet', kind: 'bool', def: true }, P.drawers(2, 0, 3), P.handle('edge'), { key: 'mirror', label: 'Mirror above', kind: 'bool', def: true }],
    build: (c) => vanity(c, 1),
    plan: (c) => vanityPlan(c, 1),
  },
  {
    id: 'b-vanity-double',
    name: 'Double vanity',
    category: 'Bathroom',
    tags: 'his and hers twin basin',
    size: [1.5, 0.52, 0.85],
    wallMount: true,
    parts: bParts(),
    params: [{ key: 'basin', label: 'Basins', kind: 'select', def: 'vessel', options: opt(['undermount', 'Integrated / undermount'], ['vessel', 'Vessel (on top)']) }, { key: 'floating', label: 'Wall-floating cabinet', kind: 'bool', def: false }, P.drawers(2, 0, 3), P.handle('bar'), { key: 'mirror', label: 'Mirrors above', kind: 'bool', def: true }],
    build: (c) => vanity(c, 2),
    plan: (c) => vanityPlan(c, 2),
  },
  {
    id: 'b-shower-walkin',
    name: 'Glass walk-in shower',
    category: 'Bathroom',
    tags: 'wet room rain shower screen',
    size: [1.4, 0.9, 2.0],
    parts: bParts(),
    params: [{ key: 'panels', label: 'Glass panels', kind: 'select', def: 'one', options: opt(['one', 'Single screen'], ['two', 'Screen + return']) }, { key: 'rain', label: 'Rain head', kind: 'bool', def: true }, { key: 'niche', label: 'Tiled niche', kind: 'bool', def: true }],
    build: (c) => {
      c.k.box(c.w, 0.03, c.d, 0, 0, 0, c.mat('stone'));
      c.k.box(c.w * 0.6, 0.004, 0.06, 0, 0.03, -c.d / 2 + 0.12, c.mat('metal'));
      c.k.box(0.01, c.h, c.d * 0.95, c.w / 2 - 0.25, 0.03, -c.d * 0.025, c.mat('glass'));
      if (c.s('panels') === 'two') c.k.box(0.25, c.h, 0.01, c.w / 2 - 0.125, 0.03, c.d / 2 - 0.02, c.mat('glass'));
      c.k.tube([c.w / 2 - 0.25, c.h, -c.d / 2], [c.w / 2 - 0.25, c.h, c.d * 0.45], 0.008, c.mat('metal'));
      showerFixtures(c, -c.w * 0.1, -c.d / 2, c.b('rain'));
      if (c.b('niche')) c.k.box(0.4, 0.3, 0.02, -c.w * 0.3, 1.1, -c.d / 2 + 0.01, glowMaterial('#d9d2c5', 0.05));
    },
    plan: (c) => [box(c.w, c.d, 0), L([c.w / 2 - 0.25, -c.d / 2, c.w / 2 - 0.25, c.d * 0.45]), ...(c.s('panels') === 'two' ? [L([c.w / 2 - 0.25, c.d / 2 - 0.02, c.w / 2, c.d / 2 - 0.02])] : []), L([-c.w / 2, -c.d / 2, c.w / 2, c.d / 2], false, { dash: true }), C(-c.w * 0.1, -c.d / 2 + 0.25, 0.1)],
  },
  {
    id: 'b-shower-corner',
    name: 'Corner shower enclosure',
    category: 'Bathroom',
    tags: 'quadrant square cubicle',
    size: [0.9, 0.9, 2.0],
    wallMount: true,
    parts: bParts(),
    params: [{ key: 'shape', label: 'Shape', kind: 'select', def: 'quadrant', options: opt(['quadrant', 'Quadrant (curved)'], ['square', 'Square'], ['neo', 'Neo-angle']) }, P.side('left', 'Corner side'), { key: 'rain', label: 'Rain head', kind: 'bool', def: false }],
    build: (c) => {
      const s = c.s('side') === 'right' ? 1 : -1;
      const cx = s * c.w / 2;
      const cz = -c.d / 2;
      c.k.box(c.w, 0.05, c.d, 0, 0, 0, c.mat('ceramic'));
      const sh = c.s('shape');
      const g = c.mat('glass');
      if (sh === 'square') {
        c.k.box(0.01, c.h, c.d, -s * c.w / 2, 0.05, 0, g);
        c.k.box(c.w, c.h, 0.01, 0, 0.05, c.d / 2, g);
      } else if (sh === 'neo') {
        const cut = Math.min(c.w, c.d) * 0.45;
        c.k.box(0.01, c.h, c.d - cut, -s * c.w / 2, 0.05, -cut / 2, g);
        c.k.box(c.w - cut, c.h, 0.01, s * cut / 2, 0.05, c.d / 2, g);
        const diag = c.k.box(Math.hypot(cut, cut), c.h, 0.01, -s * (c.w / 2 - cut / 2), 0.05, c.d / 2 - cut / 2, g);
        diag.rotation.y = s * Math.PI / 4;
      } else {
        const r = Math.min(c.w, c.d);
        const seg = 10;
        for (let i = 0; i < seg; i++) {
          const a0 = (i / seg) * (Math.PI / 2);
          const a1 = ((i + 1) / seg) * (Math.PI / 2);
          const p0 = [cx - s * Math.sin(a0) * r, cz + Math.cos(a0) * r];
          const p1 = [cx - s * Math.sin(a1) * r, cz + Math.cos(a1) * r];
          const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
          const pane = c.k.box(len + 0.004, c.h, 0.01, (p0[0] + p1[0]) / 2, 0.05, (p0[1] + p1[1]) / 2, g);
          pane.rotation.y = -Math.atan2(p1[1] - p0[1], p1[0] - p0[0]);
        }
      }
      showerFixtures(c, cx - s * 0.25, cz, c.b('rain'));
    },
    plan: (c) => {
      const s = c.s('side') === 'right' ? 1 : -1;
      const sh = c.s('shape');
      if (sh === 'square') return [box(c.w, c.d, 0), L([-c.w / 2, -c.d / 2, c.w / 2, c.d / 2], false, { dash: true })];
      const r = Math.min(c.w, c.d);
      const pts: number[] = [s * c.w / 2, -c.d / 2];
      for (let i = 0; i <= 12; i++) {
        const a = (i / 12) * (Math.PI / 2);
        pts.push(s * c.w / 2 - s * Math.sin(a) * r, -c.d / 2 + Math.cos(a) * r);
      }
      return [L(pts, true)];
    },
  },
  {
    id: 'b-tub-freestanding',
    name: 'Freestanding bathtub',
    category: 'Bathroom',
    tags: 'soaking tub clawfoot',
    size: [1.7, 0.8, 0.6],
    parts: bParts(),
    params: [{ key: 'style', label: 'Style', kind: 'select', def: 'modern', options: opt(['modern', 'Modern oval'], ['clawfoot', 'Clawfoot'], ['slipper', 'Slipper (raised end)']) }, { key: 'filler', label: 'Floor-standing filler', kind: 'bool', def: true }, { key: 'water', label: 'Filled with water', kind: 'bool', def: false }],
    build: (c) => {
      const st = c.s('style');
      const cer = c.mat('ceramic');
      const lift = st === 'clawfoot' ? 0.12 : 0;
      c.k.sphere(c.w / 2, 0, lift + c.h * 0.5, 0, cer, 1, (c.h * 0.95) / c.w, c.d / c.w).scale.y = (c.h - lift) / c.w * 1.3;
      const rim = c.k.torus(c.w / 2 - 0.03, 0.035, 0, c.h - 0.02, 0, cer);
      rim.scale.set(1, c.d / c.w, 1);
      c.k.sphere(c.w / 2 - 0.06, 0, c.h - 0.01, 0, c.b('water') ? glowMaterial('#7fc8dd', 0.25) : glowMaterial('#f6f7f8', 0.02), 1, 0.02, (c.d - 0.12) / (c.w - 0.12));
      if (st === 'slipper') c.k.soft(0.35, 0.25, c.d * 0.8, -c.w / 2 + 0.2, c.h - 0.12, 0, cer, 0.12);
      if (st === 'clawfoot') for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) c.k.sphere(0.05, sx * c.w * 0.36, 0.05, sz * c.d * 0.28, c.mat('metal'), 1, 1.3, 1);
      else c.k.cyl(c.w * 0.38, c.w * 0.4, 0.05, 0, 0, 0, cer, 28).scale.z = c.d / c.w;
      if (c.b('filler')) {
        c.k.cyl(0.02, 0.02, 0.95, c.w / 2 + 0.15, 0, 0, c.mat('metal'), 10);
        c.k.tube([c.w / 2 + 0.15, 0.95, 0], [c.w / 2 - 0.05, 0.85, 0], 0.015, c.mat('metal'));
      }
    },
    plan: (c) => [E(0, 0, c.w / 2, c.d / 2), E(0, 0, c.w / 2 - 0.06, c.d / 2 - 0.06), ...(c.b('filler') ? [C(c.w / 2 + 0.15, 0, 0.03)] : [])],
  },
  {
    id: 'b-tub-alcove',
    name: 'Built-in alcove tub',
    category: 'Bathroom',
    tags: 'bathtub shower combo',
    size: [1.7, 0.75, 0.58],
    wallMount: true,
    parts: bParts(),
    params: [{ key: 'screen', label: 'Bath screen', kind: 'bool', def: true }, { key: 'apron', label: 'Tiled apron', kind: 'bool', def: true }, { key: 'water', label: 'Filled with water', kind: 'bool', def: false }],
    build: (c) => {
      c.k.box(c.w, c.h - 0.04, c.d, 0, 0, 0, c.b('apron') ? c.mat('stone') : c.mat('ceramic'));
      c.k.box(c.w, 0.04, c.d, 0, c.h - 0.04, 0, c.mat('ceramic'));
      c.k.soft(c.w - 0.16, 0.012, c.d - 0.16, 0, c.h - 0.005, 0, c.b('water') ? glowMaterial('#7fc8dd', 0.25) : glowMaterial('#eef1f3', 0.02), 0.005);
      tap(c, -c.w / 2 + 0.1, c.h, -c.d / 2 + 0.06, false);
      if (c.b('screen')) c.k.box(0.8, 1.4, 0.01, -c.w / 2 + 0.4, c.h, c.d / 2 - 0.08, c.mat('glass'));
      showerFixtures(c, -c.w / 2 + 0.35, -c.d / 2, false, c.h);
    },
    plan: (c) => [box(c.w, c.d, 0), R(-c.w / 2 + 0.08, -c.d / 2 + 0.08, c.w - 0.16, c.d - 0.16, { r: 0.12 })],
  },
  {
    id: 'b-mirror-led',
    name: 'LED backlit mirror',
    category: 'Bathroom',
    tags: 'illuminated mirror demister',
    size: [0.8, 0.04, 0.7],
    elevation: 1.2,
    wallMount: true,
    parts: bParts(),
    params: [{ key: 'shape', label: 'Shape', kind: 'select', def: 'rect', options: opt(['rect', 'Rectangle'], ['round', 'Round'], ['arch', 'Arch']) }, ...lightParams(4000)],
    light: (c) => (c.b('on') ? { color: kelvinToHex(c.n('kelvin')), intensity: 1.2 * c.n('brightness'), distance: 2.5, y: c.h / 2 } : null),
    build: (c) => {
      const sh = c.s('shape');
      const glow = c.b('on') ? glowMaterial(kelvinToHex(c.n('kelvin')), 1.5 * c.n('brightness')) : c.mat('metal');
      if (sh === 'round') {
        const r = Math.min(c.w, c.h) / 2;
        c.k.cyl(r, r, 0.02, 0, c.h / 2, -c.d / 2 + 0.01, glow, 40).rotation.x = Math.PI / 2;
        c.k.g.children[c.k.g.children.length - 1].position.set(0, c.h / 2, -c.d / 2 + 0.01);
        const m = c.k.cyl(r - 0.02, r - 0.02, 0.01, 0, 0, c.d / 2 - 0.01, c.mat('metal'), 40);
        m.rotation.x = Math.PI / 2;
        m.position.set(0, c.h / 2, 0.005);
      } else {
        c.k.box(c.w, c.h, 0.015, 0, 0, -c.d / 2 + 0.0075, glow);
        c.k.box(c.w - 0.03, c.h - (sh === 'arch' ? 0.2 : 0.03), 0.01, 0, 0.015, 0.0, c.mat('metal'));
        if (sh === 'arch') {
          const a = c.k.cyl(c.w / 2 - 0.015, c.w / 2 - 0.015, 0.01, 0, 0, 0, c.mat('metal'), 32, false, -Math.PI / 2, Math.PI);
          a.rotation.x = Math.PI / 2;
          a.position.set(0, c.h - 0.2 + 0.015, 0);
        }
      }
    },
    plan: (c) => [box(c.w, c.d, 0)],
  },
  {
    id: 'b-towel-warmer',
    name: 'Towel warmer / rack',
    category: 'Bathroom',
    tags: 'heated towel rail ladder',
    size: [0.5, 0.1, 0.9],
    elevation: 0.3,
    wallMount: true,
    parts: [...bParts(), PT.custom('towel', 'Towels', 'fabric', '#f4f1ea')],
    params: [{ key: 'bars', label: 'Rails', kind: 'int', min: 3, max: 14, def: 8 }, { key: 'towels', label: 'Towels hanging', kind: 'int', min: 0, max: 3, def: 1 }, { key: 'heated', label: 'Heated (on)', kind: 'bool', def: false }],
    build: (c) => {
      const m = c.b('heated') ? glowMaterial('#ffd7b0', 0.15) : c.mat('metal');
      for (const s of [-1, 1]) c.k.cyl(0.012, 0.012, c.h, s * (c.w / 2 - 0.012), 0, 0, m, 10);
      const n = c.n('bars');
      for (let i = 0; i < n; i++) c.k.tube([-c.w / 2 + 0.012, 0.03 + (i * (c.h - 0.06)) / (n - 1), 0], [c.w / 2 - 0.012, 0.03 + (i * (c.h - 0.06)) / (n - 1), 0], 0.008, m);
      for (let t = 0; t < c.n('towels'); t++) {
        const y = c.h - 0.08 - t * 0.25;
        c.k.soft(c.w - 0.08, 0.35, 0.02, 0, y - 0.35, 0.02, c.mat('towel'), 0.008);
        c.k.soft(c.w - 0.08, 0.35, 0.02, 0, y - 0.3, -0.02, c.mat('towel'), 0.008);
      }
      for (const s of [-1, 1]) c.k.box(0.03, 0.03, 0.06, s * (c.w / 2 - 0.012), c.h * 0.8, -0.03, c.mat('metal'));
    },
    plan: (c) => [box(c.w, c.d, 0)],
  },
];

function showerFixtures(c: GenCtx, x: number, zWall: number, rain: boolean, y0 = 0) {
  const m = c.mat('metal');
  c.k.cyl(0.012, 0.012, 1.1, x, y0 + 0.9, zWall + 0.05, m, 10);
  c.k.box(0.08, 0.12, 0.04, x, y0 + 1.0, zWall + 0.02, m);
  c.k.cyl(0.05, 0.05, 0.02, x, y0 + 2.0, zWall + 0.1, m, 16).rotation.x = Math.PI / 2;
  if (rain) {
    c.k.tube([x, 2.05, zWall], [x, 2.05, zWall + 0.35], 0.01, m);
    c.k.cyl(0.13, 0.13, 0.012, x, 2.03, zWall + 0.35, m, 24);
  }
}

function vanity(c: GenCtx, n: number) {
  const top = 0.85;
  const floating = c.b('floating');
  const cabH = floating ? 0.45 : top - 0.03;
  const y0 = top - 0.03 - cabH;
  const dr = c.n('drawers');
  c.k.carcass({ w: c.w, h: cabH, d: c.d - 0.02, y: y0, z: -0.01, body: c.mat('front'), front: c.mat('front'), handleMat: c.mat('handle'), handle: c.s('handle') as HandleStyle, drawers: dr || undefined, doors: dr ? undefined : n * 2 });
  c.k.box(c.w + 0.01, 0.03, c.d, 0, top - 0.03, 0, c.mat('stone'));
  const vessel = c.s('basin') === 'vessel';
  for (let i = 0; i < n; i++) {
    const x = n === 1 ? 0 : (i === 0 ? -1 : 1) * c.w * 0.25;
    basin(c, x, top, 0.02, vessel ? 'vessel' : 'under');
    if (c.b('mirror')) {
      c.k.box(0.6, 0.8, 0.02, x, top + 0.35, -c.d / 2 + 0.01, c.mat('glass'));
    }
  }
}

function vanityPlan(c: { w: number; d: number; s: (k: string) => string }, n: number): Sym[] {
  const out: Sym[] = [box(c.w, c.d, 0.01)];
  for (let i = 0; i < n; i++) {
    const x = n === 1 ? 0 : (i === 0 ? -1 : 1) * c.w * 0.25;
    out.push(c.s('basin') === 'vessel' ? C(x, 0.02, 0.2) : E(x, 0.02, 0.2, 0.15));
  }
  return out;
}
