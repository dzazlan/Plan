import * as THREE from 'three';
import type { Generator } from '../types';
import type { Sym } from '../../editor2d/symbols';
import { PT, R, L, C, box, opt, lightParams, arcPts } from '../common';
import { glowMaterial, kelvinToHex } from '../finishes';
import { mark } from '../kit';

const lampGlow = (c: { b: (k: string) => boolean; n: (k: string) => number }, base = 2) => (c.b('on') ? glowMaterial(kelvinToHex(c.n('kelvin')), base * c.n('brightness')) : glowMaterial('#f3efe6', 0.05));
const lightOf = (intensity: number, distance: number, y: (h: number) => number, spot = false) => (c: { b: (k: string) => boolean; n: (k: string) => number; h: number }) => (c.b('on') ? { color: kelvinToHex(c.n('kelvin')), intensity: intensity * c.n('brightness'), distance, y: y(c.h), spot } : null);

const fParts = (main: [string, string] = ['plastic', '#f6f6f4'], label = 'Body') => [PT.body(main[0] as never, main[1], label), PT.metal('brushed-steel', '#b8bcc1', 'Metal / trim'), PT.shade(), PT.custom('blade', 'Blades / fabric', 'wood-walnut', '#6b4630')];

export const FITTINGS: Generator[] = [
  {
    id: 'ac-split-indoor',
    name: 'Split AC indoor unit',
    category: 'Fittings & Lighting',
    tags: 'air conditioner aircon wall split',
    size: [0.9, 0.24, 0.3],
    elevation: 2.25,
    wallMount: true,
    parts: fParts(),
    params: [{ key: 'capacity', label: 'Capacity', kind: 'select', def: '12000', options: opt(['9000', '9,000 BTU'], ['12000', '12,000 BTU'], ['18000', '18,000 BTU'], ['24000', '24,000 BTU']) }, { key: 'on', label: 'Running (louver open)', kind: 'bool', def: false }, { key: 'display', label: 'Temperature display', kind: 'bool', def: true }],
    onParam: (item, key, p) => {
      if (key === 'capacity') item.width = { '9000': 0.8, '12000': 0.9, '18000': 1.0, '24000': 1.1 }[p.s('capacity')] ?? 0.9;
    },
    build: (c) => {
      c.k.soft(c.w, c.h, c.d, 0, 0, 0, c.mat('body'), 0.04);
      c.k.box(c.w - 0.06, 0.01, 0.06, 0, 0.03, c.d / 2 - 0.05, c.mat('metal'));
      const louver = c.k.sub(0, 0.04, c.d / 2 - 0.02);
      louver.g.rotation.x = c.b('on') ? 0.7 : 0;
      louver.box(c.w - 0.1, 0.012, 0.07, 0, 0, -0.03, c.mat('body'));
      if (c.b('display')) c.k.box(0.05, 0.02, 0.005, c.w * 0.3, c.h * 0.55, c.d / 2, c.b('on') ? glowMaterial('#5ad1ff', 1.5) : glowMaterial('#cfd8dc', 0.05));
    },
    plan: (c) => [{ ...box(c.w, c.d, 0.03), dash: true } as Sym, L([-c.w / 2 + 0.05, c.d / 2 + 0.05, c.w / 2 - 0.05, c.d / 2 + 0.05], false, { dash: true })],
  },
  {
    id: 'ac-condenser',
    name: 'Split AC outdoor condenser',
    category: 'Fittings & Lighting',
    tags: 'outdoor unit compressor',
    size: [0.8, 0.3, 0.55],
    parts: fParts(['painted', '#e9e8e4']),
    params: [{ key: 'mount', label: 'Mounting', kind: 'select', def: 'floor', options: opt(['floor', 'Floor pad'], ['wall', 'Wall brackets']) }, { key: 'on', label: 'Running (fan spins)', kind: 'bool', def: true }],
    build: (c) => {
      const y0 = c.s('mount') === 'wall' ? 0.05 : 0.08;
      if (c.s('mount') === 'wall') for (const s of [-1, 1]) {
        c.k.box(0.04, 0.04, c.d + 0.1, s * (c.w / 2 - 0.08), 0, 0, c.mat('metal'));
        c.k.bar([s * (c.w / 2 - 0.08), 0.02, -c.d / 2 - 0.05], [s * (c.w / 2 - 0.08), c.h * 0.6, -c.d / 2 - 0.05], 0.04, c.mat('metal'));
      } else c.k.box(c.w + 0.1, 0.08, c.d + 0.1, 0, 0, 0, glowMaterial('#a9a59e', 0.02));
      c.k.box(c.w, c.h - y0, c.d, 0, y0, 0, c.mat('body'));
      const r = Math.min(c.h - y0, c.w * 0.7) * 0.42;
      const fx = -c.w * 0.12;
      const fy = y0 + (c.h - y0) / 2;
      const ring = c.k.torus(r, 0.008, fx, fy, c.d / 2 + 0.01, c.mat('metal'), Math.PI * 2, 0);
      ring.rotation.set(0, 0, 0);
      for (let i = -3; i <= 3; i++) c.k.box(r * 2, 0.004, 0.006, fx, fy + (i * r) / 3.5, c.d / 2 + 0.012, c.mat('metal'));
      const fan = new THREE.Group();
      fan.position.set(fx, fy, c.d / 2 - 0.03);
      for (let b = 0; b < 3; b++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(r * 0.9, r * 0.35, 0.01), c.mat('blade'));
        blade.position.set(Math.cos((b * Math.PI * 2) / 3) * r * 0.45, Math.sin((b * Math.PI * 2) / 3) * r * 0.45, 0);
        blade.rotation.z = (b * Math.PI * 2) / 3;
        fan.add(blade);
      }
      c.k.add(fan);
      if (c.b('on')) mark(fan, { kind: 'spin', speed: 14, axis: 'z' });
      c.k.box(0.12, 0.12, 0.02, c.w / 2 - 0.12, y0 + 0.08, c.d / 2, c.mat('metal'));
    },
    plan: (c) => [box(c.w, c.d, 0), C(-c.w * 0.12, 0, Math.min(c.w * 0.3, 0.22))],
  },
  {
    id: 'fan-ceiling',
    name: 'Ceiling fan',
    category: 'Fittings & Lighting',
    tags: 'fan light kit',
    size: [1.32, 1.32, 0.45],
    elevation: 2.25,
    ceilingMount: true,
    parts: fParts(['matte-black', '#1d1e21'], 'Motor / rod'),
    params: [{ key: 'blades', label: 'Blades', kind: 'int', min: 2, max: 8, def: 4 }, { key: 'spin', label: 'Spinning', kind: 'bool', def: true }, { key: 'speed', label: 'Fan speed', kind: 'range', min: 1, max: 5, step: 1, def: 3 }, { key: 'lightKit', label: 'Light kit', kind: 'bool', def: true }, ...lightParams(3000)],
    light: (c) => (c.b('lightKit') && c.b('on') ? { color: kelvinToHex(c.n('kelvin')), intensity: 4 * c.n('brightness'), distance: 7, y: c.h - 0.36 } : null),
    build: (c) => {
      const top = c.h;
      c.k.cyl(0.07, 0.07, 0.04, 0, top - 0.04, 0, c.mat('body'), 18);
      c.k.cyl(0.012, 0.012, c.h - 0.22, 0, 0.18, 0, c.mat('body'), 8);
      c.k.cyl(0.11, 0.12, 0.1, 0, 0.1, 0, c.mat('body'), 24);
      const rotor = new THREE.Group();
      rotor.position.y = 0.12;
      const n = c.n('blades');
      const len = c.w / 2 - 0.1;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.01, 0.025), c.mat('metal'));
        arm.position.set(Math.cos(a) * 0.15, 0, Math.sin(a) * 0.15);
        arm.rotation.y = -a;
        rotor.add(arm);
        const blade = new THREE.Mesh(new THREE.BoxGeometry(len, 0.008, 0.13), c.mat('blade'));
        blade.position.set(Math.cos(a) * (0.12 + len / 2), -0.005, Math.sin(a) * (0.12 + len / 2));
        blade.rotation.y = -a;
        blade.rotation.x = 0.12;
        blade.castShadow = true;
        rotor.add(blade);
      }
      c.k.add(rotor);
      if (c.b('spin')) mark(rotor, { kind: 'spin', speed: c.n('speed') * 1.6 });
      if (c.b('lightKit')) c.k.sphere(0.1, 0, 0.06, 0, lampGlow(c, 1.6), 1, 0.6, 1);
    },
    plan: (c) => {
      const out: Sym[] = [C(0, 0, 0.12)];
      const n = c.n('blades');
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        out.push(L([Math.cos(a) * 0.15, Math.sin(a) * 0.15, Math.cos(a) * (c.w / 2), Math.sin(a) * (c.w / 2)]));
      }
      out.push({ t: 'circle', x: 0, y: 0, r: c.w / 2 });
      return out;
    },
  },
  {
    id: 'light-downlight',
    name: 'Recessed downlight',
    category: 'Fittings & Lighting',
    tags: 'pot light can spot led',
    size: [0.12, 0.12, 0.03],
    elevation: 2.65,
    ceilingMount: true,
    parts: fParts(['painted', '#ffffff'], 'Trim'),
    params: [{ key: 'trim', label: 'Trim', kind: 'select', def: 'round', options: opt(['round', 'Round'], ['square', 'Square']) }, { key: 'beam', label: 'Beam', kind: 'select', def: 'wide', options: opt(['wide', 'Wide flood'], ['spot', 'Narrow spot']) }, ...lightParams(3000)],
    light: (c) => (c.b('on') ? { color: kelvinToHex(c.n('kelvin')), intensity: (c.s('beam') === 'spot' ? 7 : 5) * c.n('brightness'), distance: 6, y: -0.05, spot: true } : null),
    build: (c) => {
      if (c.s('trim') === 'square') {
        c.k.box(c.w, c.h, c.d, 0, 0, 0, c.mat('body'));
        c.k.box(c.w * 0.7, 0.003, c.d * 0.7, 0, -0.002, 0, lampGlow(c, 3));
      } else {
        c.k.cyl(c.w / 2, c.w / 2, c.h, 0, 0, 0, c.mat('body'), 20);
        c.k.cyl(c.w * 0.35, c.w * 0.35, 0.003, 0, -0.002, 0, lampGlow(c, 3), 20);
      }
    },
    plan: (c) => [C(0, 0, c.w / 2), L([-c.w / 2, 0, c.w / 2, 0]), L([0, -c.w / 2, 0, c.w / 2])],
  },
  {
    id: 'light-pendant',
    name: 'Pendant light',
    category: 'Fittings & Lighting',
    tags: 'hanging lamp dining',
    size: [0.4, 0.4, 0.9],
    elevation: 1.8,
    ceilingMount: true,
    parts: fParts(['matte-black', '#1d1e21'], 'Shade outer'),
    params: [{ key: 'shape', label: 'Shade', kind: 'select', def: 'dome', options: opt(['dome', 'Dome'], ['globe', 'Glass globe'], ['cone', 'Cone'], ['drum', 'Fabric drum'], ['rattan', 'Rattan basket']) }, { key: 'drop', label: 'Drop length', kind: 'length', min: 0.2, max: 2, def: 0.6 }, ...lightParams(2700)],
    light: lightOf(5, 6, () => 0.12),
    build: (c) => {
      const sh = c.s('shape');
      const r = c.w / 2;
      c.k.cyl(0.05, 0.05, 0.02, 0, c.h - 0.02, 0, c.mat('body'), 14);
      c.k.cyl(0.004, 0.004, c.h - 0.25, 0, 0.25, 0, c.mat('metal'), 6);
      const glow = lampGlow(c, 2.4);
      if (sh === 'globe') {
        c.k.sphere(r, 0, r * 0.9, 0, new THREE.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: 0.35, roughness: 0.1 }));
        c.k.sphere(0.04, 0, r * 0.9, 0, glow);
      } else if (sh === 'drum') {
        c.k.cyl(r, r, 0.25, 0, 0.05, 0, c.mat('shade'), 32, true);
        c.k.cyl(r * 0.9, r * 0.9, 0.003, 0, 0.06, 0, glow, 24);
      } else if (sh === 'rattan') {
        c.k.lathe([[0.02, 0.3], [r * 0.7, 0.26], [r, 0.12], [r * 0.85, 0.02], [r * 0.5, 0.0]], 0, 0, 0, c.mat('blade'));
        c.k.sphere(0.05, 0, 0.1, 0, glow);
      } else {
        const prof: [number, number][] = sh === 'cone' ? [[0.03, 0.3], [r, 0.0]] : [[0.03, 0.28], [r * 0.45, 0.25], [r * 0.85, 0.13], [r, 0.0]];
        const m = c.k.lathe(prof, 0, 0, 0, c.mat('body'));
        (m.material as THREE.Material).side = THREE.DoubleSide;
        c.k.sphere(0.05, 0, 0.06, 0, glow);
      }
    },
    plan: (c) => [{ t: 'circle', x: 0, y: 0, r: c.w / 2 }, L([-0.06, -0.06, 0.06, 0.06]), L([-0.06, 0.06, 0.06, -0.06])],
    onParam: (item, key, p) => {
      if (key === 'drop') {
        const top = item.elevation + item.height;
        item.height = p.n('drop') + 0.3;
        item.elevation = Math.max(0.5, top - item.height);
      }
    },
  },
  {
    id: 'light-chandelier',
    name: 'Chandelier',
    category: 'Fittings & Lighting',
    tags: 'crystal candle classic',
    size: [0.8, 0.8, 0.9],
    elevation: 1.7,
    ceilingMount: true,
    parts: fParts(['brass', '#c9a14a'], 'Frame'),
    params: [{ key: 'arms', label: 'Arms', kind: 'int', min: 3, max: 12, def: 6 }, { key: 'tiers', label: 'Tiers', kind: 'int', min: 1, max: 2, def: 1 }, { key: 'crystals', label: 'Crystal drops', kind: 'bool', def: true }, ...lightParams(2700)],
    light: lightOf(8, 8, (h) => h * 0.35),
    build: (c) => {
      const f = c.mat('body');
      c.k.cyl(0.07, 0.07, 0.03, 0, c.h - 0.03, 0, f, 16);
      c.k.cyl(0.008, 0.008, c.h * 0.45, 0, c.h * 0.55, 0, f, 8);
      c.k.lathe([[0.0, 0], [0.05, 0.03], [0.04, 0.18], [0.07, 0.28], [0.0, 0.32]], 0, c.h * 0.25, 0, f);
      const glow = lampGlow(c, 2.4);
      const crystal = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.02, transmission: 0.6, transparent: true, opacity: 0.7 });
      for (let t = 0; t < c.n('tiers'); t++) {
        const n = c.n('arms') - t * 2;
        const R0 = (c.w / 2 - 0.05) * (1 - t * 0.4);
        const y = c.h * 0.3 + t * 0.2;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          const x = Math.cos(a) * R0;
          const z = Math.sin(a) * R0;
          c.k.pipe([[0, y + 0.08, 0], [x * 0.5, y - 0.04, z * 0.5], [x, y + 0.02, z], [x, y + 0.06, z]], 0.008, f);
          c.k.cyl(0.03, 0.025, 0.02, x, y + 0.06, z, f, 10);
          c.k.cyl(0.012, 0.012, 0.09, x, y + 0.08, z, glowMaterial('#fbf6ea', 0.2), 8);
          c.k.sphere(0.02, x, y + 0.19, z, glow, 1, 1.4, 1);
          if (c.b('crystals')) c.k.sphere(0.018, x * 0.75, y - 0.08, z * 0.75, crystal, 1, 1.8, 1);
        }
      }
    },
    plan: (c) => {
      const out: Sym[] = [{ t: 'circle', x: 0, y: 0, r: c.w / 2 }];
      const n = c.n('arms');
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        out.push(C(Math.cos(a) * (c.w / 2 - 0.05), Math.sin(a) * (c.w / 2 - 0.05), 0.03));
      }
      return out;
    },
  },
  {
    id: 'light-sconce',
    name: 'Wall sconce',
    category: 'Fittings & Lighting',
    tags: 'wall light bracket lamp',
    size: [0.18, 0.2, 0.3],
    elevation: 1.7,
    wallMount: true,
    parts: fParts(['brass', '#c9a14a'], 'Body'),
    params: [{ key: 'style', label: 'Style', kind: 'select', def: 'updown', options: opt(['updown', 'Up / down cylinder'], ['shade', 'Fabric shade on arm'], ['globe', 'Globe']) }, ...lightParams(2700)],
    light: lightOf(2.5, 4, (h) => h / 2),
    build: (c) => {
      const st = c.s('style');
      const glow = lampGlow(c, 2);
      c.k.box(0.08, 0.14, 0.02, 0, c.h / 2 - 0.07, -c.d / 2 + 0.01, c.mat('body'));
      if (st === 'updown') {
        c.k.cyl(0.04, 0.04, c.h * 0.8, 0, c.h * 0.1, -c.d / 2 + 0.07, c.mat('body'), 18);
        c.k.cyl(0.03, 0.03, 0.003, 0, c.h * 0.1 - 0.002, -c.d / 2 + 0.07, glow, 14);
        c.k.cyl(0.03, 0.03, 0.003, 0, c.h * 0.9, -c.d / 2 + 0.07, glow, 14);
      } else if (st === 'shade') {
        c.k.tube([0, c.h / 2, -c.d / 2 + 0.02], [0, c.h / 2 + 0.02, c.d / 2 - 0.08], 0.007, c.mat('body'));
        c.k.cyl(0.06, c.w / 2, c.h * 0.5, 0, c.h * 0.45, c.d / 2 - c.w / 2, c.mat('shade'), 24, true);
        c.k.sphere(0.035, 0, c.h * 0.55, c.d / 2 - c.w / 2, glow);
      } else {
        c.k.tube([0, c.h / 2, -c.d / 2 + 0.02], [0, c.h / 2, 0], 0.01, c.mat('body'));
        c.k.sphere(Math.min(c.w, c.d) / 2, 0, c.h / 2, c.d / 2 - Math.min(c.w, c.d) / 2, glow);
      }
    },
    plan: (c) => [R(-0.04, -c.d / 2, 0.08, 0.02), arcSym(0, -c.d / 2, c.w / 2)],
  },
  {
    id: 'light-floor-lamp',
    name: 'Floor lamp',
    category: 'Fittings & Lighting',
    tags: 'standing lamp arc reading',
    size: [0.45, 0.45, 1.65],
    parts: fParts(['matte-black', '#1d1e21'], 'Stand'),
    params: [{ key: 'style', label: 'Style', kind: 'select', def: 'shade', options: opt(['shade', 'Drum shade'], ['arc', 'Arc lamp'], ['tripod', 'Tripod'], ['reading', 'Reading lamp']) }, ...lightParams(2700)],
    light: (c) => (c.b('on') ? { color: kelvinToHex(c.n('kelvin')), intensity: 3 * c.n('brightness'), distance: 5, y: c.h - 0.2 } : null),
    build: (c) => {
      const st = c.s('style');
      const glow = lampGlow(c, 2.2);
      const m = c.mat('body');
      if (st === 'tripod') {
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2;
          c.k.tube([Math.cos(a) * c.w * 0.4, 0, Math.sin(a) * c.w * 0.4], [0, c.h - 0.4, 0], 0.012, c.mat('blade'));
        }
      } else {
        c.k.cyl(0.15, 0.17, 0.03, 0, 0, 0, m, 24);
        if (st === 'arc') c.k.pipe([[0, 0.03, -c.d * 0.3], [0, c.h * 0.8, -c.d * 0.25], [0, c.h, c.d * 0.1], [0, c.h - 0.15, c.d * 0.4]], 0.012, m);
        else c.k.cyl(0.012, 0.012, c.h - 0.3, 0, 0.03, 0, m, 10);
      }
      if (st === 'arc') {
        c.k.lathe([[0.02, 0.18], [0.15, 0.12], [0.2, 0.0]], 0, c.h - 0.33, c.d * 0.4, m);
        c.k.sphere(0.05, 0, c.h - 0.3, c.d * 0.4, glow);
      } else if (st === 'reading') {
        c.k.tube([0, c.h - 0.3, 0], [0, c.h - 0.1, 0.15], 0.01, m);
        c.k.cyl(0.04, 0.08, 0.14, 0, c.h - 0.2, 0.18, m, 18, true);
        c.k.sphere(0.035, 0, c.h - 0.16, 0.18, glow);
      } else {
        c.k.cyl(c.w * 0.32, c.w / 2, 0.32, 0, c.h - 0.32, 0, c.mat('shade'), 28, true);
        c.k.sphere(0.05, 0, c.h - 0.2, 0, glow);
      }
    },
    plan: (c) => [{ t: 'circle', x: 0, y: 0, r: c.w / 2 }, C(0, 0, 0.03)],
  },
  {
    id: 'window-curtains',
    name: 'Curtains / blinds',
    category: 'Fittings & Lighting',
    tags: 'drapes roller roman venetian window treatment',
    size: [1.8, 0.15, 2.4],
    wallMount: true,
    parts: [PT.body('matte-black', '#1d1e21', 'Rod / headrail'), PT.metal('brushed-steel', '#b8bcc1', 'Rings / chain'), PT.shade('#efe6d6', 'Fabric'), PT.custom('blade', 'Sheer / slats', 'fabric', '#fbf9f4')],
    params: [{ key: 'type', label: 'Type', kind: 'select', def: 'curtains', options: opt(['curtains', 'Curtains (pair)'], ['sheer', 'Curtains + sheers'], ['roller', 'Roller blind'], ['roman', 'Roman blind'], ['venetian', 'Venetian blind']) }, { key: 'openAmt', label: 'Open', kind: 'range', min: 0, max: 1, step: 0.05, def: 0.6 }],
    build: (c) => {
      const t = c.s('type');
      const open = c.n('openAmt');
      if (t === 'curtains' || t === 'sheer') {
        c.k.cyl(0.012, 0.012, c.w + 0.1, 0, c.h - 0.04, 0, c.mat('body'), 10).rotation.z = Math.PI / 2;
        c.k.g.children[c.k.g.children.length - 1].position.set(0, c.h - 0.04, 0);
        for (const s of [-1, 1]) c.k.sphere(0.025, s * (c.w / 2 + 0.05), c.h - 0.04, 0, c.mat('body'));
        const panelW = (c.w / 2) * (1 - open * 0.75);
        const folds = Math.max(4, Math.round(panelW / 0.08));
        for (const s of [-1, 1]) {
          for (let i = 0; i < folds; i++) {
            const x = s * (c.w / 2 - (i + 0.5) * (panelW / folds));
            c.k.cyl(panelW / folds / 1.6, panelW / folds / 1.4, c.h - 0.08, x, 0.01, 0.02 + (i % 2) * 0.015, c.mat('shade'), 8, true);
          }
        }
        if (t === 'sheer') c.k.box(c.w - 0.04, c.h - 0.1, 0.004, 0, 0.02, -0.03, glowMaterial('#fbf9f4', 0.05));
      } else {
        c.k.box(c.w, 0.06, 0.06, 0, c.h - 0.06, 0, c.mat('body'));
        const dropH = (c.h - 0.06) * (1 - open);
        if (t === 'roller') {
          c.k.cyl(0.035, 0.035, c.w - 0.04, 0, c.h - 0.1, 0.03, c.mat('shade'), 16).rotation.z = Math.PI / 2;
          c.k.g.children[c.k.g.children.length - 1].position.set(0, c.h - 0.1, 0.03);
          c.k.box(c.w - 0.06, dropH, 0.004, 0, c.h - 0.1 - dropH, 0.05, c.mat('shade'));
          c.k.box(c.w - 0.06, 0.02, 0.012, 0, c.h - 0.11 - dropH, 0.05, c.mat('body'));
        } else if (t === 'roman') {
          const n = Math.max(2, Math.round((c.h - 0.06) / 0.25));
          const fold = Math.max(0.05, dropH / n);
          for (let i = 0; i < n; i++) c.k.soft(c.w - 0.06, Math.max(0.04, fold), 0.03 + (open > 0.05 ? 0.03 : 0), 0, c.h - 0.06 - (i + 1) * fold, 0.04, c.mat('shade'), 0.012);
        } else {
          const n = Math.max(3, Math.round(dropH / 0.03));
          for (let i = 0; i < n; i++) {
            const s = c.k.box(c.w - 0.06, 0.002, 0.025, 0, c.h - 0.08 - i * 0.03, 0.04, c.mat('blade'));
            s.rotation.x = 0.6;
          }
          c.k.box(c.w - 0.06, 0.02, 0.03, 0, c.h - 0.1 - dropH, 0.04, c.mat('body'));
        }
      }
    },
    plan: (c) => {
      const t = c.s('type');
      if (t === 'curtains' || t === 'sheer') {
        const pw = (c.w / 2) * (1 - c.n('openAmt') * 0.75);
        const wave = (x0: number, x1: number) => {
          const pts: number[] = [];
          const n = Math.max(4, Math.round(Math.abs(x1 - x0) / 0.05));
          for (let i = 0; i <= n; i++) pts.push(x0 + ((x1 - x0) * i) / n, (i % 2 ? 0.03 : -0.03) + 0.02);
          return L(pts);
        };
        return [L([-c.w / 2 - 0.05, -0.03, c.w / 2 + 0.05, -0.03]), wave(-c.w / 2, -c.w / 2 + pw), wave(c.w / 2 - pw, c.w / 2)];
      }
      return [box(c.w, 0.06, 0)];
    },
  },
  {
    id: 'elec-outlet',
    name: 'Electrical outlet / switch panel',
    category: 'Fittings & Lighting',
    tags: 'socket switch plug power data usb',
    size: [0.086, 0.03, 0.086],
    elevation: 0.3,
    wallMount: true,
    parts: [PT.body('plastic', '#fbfbfa', 'Plate'), PT.metal('chrome', '#e9eaec', 'Accents'), PT.shade('#f3ead8'), PT.custom('blade', 'Rocker / pins', 'plastic', '#e9e9e7')],
    params: [{ key: 'kind', label: 'Type', kind: 'select', def: 'socket', options: opt(['socket', '13 A socket (UK)'], ['switch', 'Light switch'], ['combo', 'Switch + socket'], ['usb', 'Socket with USB'], ['data', 'Data / TV point'], ['ac', 'AC isolator (20 A)']) }, { key: 'gangs', label: 'Gangs', kind: 'int', min: 1, max: 4, def: 2 }],
    onParam: (item, key, p) => {
      if (key === 'gangs' || key === 'kind') {
        item.width = 0.086 * (p.s('kind') === 'switch' ? 1 : Math.max(1, p.n('gangs') > 2 ? 2 : p.n('gangs'))) + (p.n('gangs') > 2 ? 0.06 : 0);
        if (p.s('kind') === 'switch' && item.elevation < 0.9) item.elevation = 1.2;
        if (p.s('kind') !== 'switch' && p.s('kind') !== 'ac' && item.elevation > 1.0) item.elevation = 0.3;
        if (p.s('kind') === 'ac' && item.elevation < 1.5) item.elevation = 1.8;
      }
    },
    build: (c) => {
      const k = c.s('kind');
      const n = c.n('gangs');
      c.k.soft(c.w, c.h, 0.01, 0, 0, -c.d / 2 + 0.005, c.mat('body'), 0.004);
      const gw = c.w / Math.max(1, n);
      for (let i = 0; i < n; i++) {
        const x = -c.w / 2 + gw * (i + 0.5);
        if (k === 'switch' || (k === 'combo' && i === 0) || k === 'ac') c.k.box(Math.min(gw * 0.5, 0.03), c.h * 0.45, 0.008, x, c.h * 0.27, -c.d / 2 + 0.012, c.mat('blade'));
        else if (k === 'data') c.k.box(0.016, 0.014, 0.004, x, c.h * 0.45, -c.d / 2 + 0.011, c.mat('metal'));
        else {
          c.k.box(0.006, 0.012, 0.004, x, c.h * 0.6, -c.d / 2 + 0.011, glowMaterial('#222', 0));
          for (const s of [-1, 1]) c.k.box(0.004, 0.009, 0.004, x + s * 0.012, c.h * 0.32, -c.d / 2 + 0.011, glowMaterial('#222', 0));
          if (k === 'usb') c.k.box(0.012, 0.005, 0.004, x, c.h * 0.15, -c.d / 2 + 0.011, c.mat('metal'));
        }
      }
    },
    plan: (c) => {
      const k = c.s('kind');
      if (k === 'switch') return [L([0, -c.d / 2, 0.06, c.d / 2 + 0.06]), C(0, -c.d / 2, 0.02)];
      return [L(arcPts(0, -c.d / 2, 0.05, 0, Math.PI, 8)), L([-0.05, -c.d / 2, 0.05, -c.d / 2]), L([-0.02, c.d / 2 - 0.01, -0.02, c.d / 2 + 0.03]), L([0.02, c.d / 2 - 0.01, 0.02, c.d / 2 + 0.03])];
    },
  },
];

function arcSym(x: number, y: number, r: number): Sym {
  return L(arcPts(x, y, r, 0, Math.PI, 12));
}
