import * as THREE from 'three';
import type { LegStyle } from '../kit';
import type { GenCtx, Generator } from '../types';
import { P, PT, R, C, E, box, opt } from '../common';

// Chairs face +z (seat front); the backrest is at -z.

const chairParts = (fabric = '#c8bca8', frame: [string, string] = ['wood-walnut', '#5a3a26']) => [PT.fabric(fabric, 'Seat / upholstery'), PT.frame(frame[0] as never, frame[1]), PT.legs(frame[0] as never, frame[1]), PT.cushion(fabric)];

function officeBase(c: GenCtx, seatH: number) {
  const k = c.k;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const x = Math.cos(a) * 0.3;
    const z = Math.sin(a) * 0.3;
    k.tube([0, 0.07, 0], [x, 0.05, z], 0.018, c.mat('legs'), 8);
    k.sphere(0.028, x, 0.028, z, c.mat('legs'));
  }
  k.cyl(0.025, 0.025, seatH - 0.12, 0, 0.07, 0, c.mat('frame'), 10);
}

export const CHAIRS: Generator[] = [
  {
    id: 'chair-dining',
    name: 'Dining chair',
    category: 'Chairs & Seating',
    size: [0.46, 0.52, 0.88],
    parts: chairParts(),
    params: [{ key: 'back', label: 'Back style', kind: 'select', def: 'upholstered', options: opt(['upholstered', 'Upholstered'], ['slat', 'Slatted'], ['cross', 'Cross-back'], ['spindle', 'Spindle']) }, P.legs('tapered'), { key: 'arms', label: 'Armrests', kind: 'bool', def: false }],
    build: (c) => {
      const seat = 0.46;
      const legs = c.s('legs') as LegStyle;
      c.k.legs(legs === 'none' ? 'tapered' : legs, c.w - 0.02, c.d - 0.06, seat - 0.05, c.mat('legs'), 0.03, 0.035);
      c.k.soft(c.w, 0.07, c.d - 0.06, 0, seat - 0.06, 0.02, c.mat('fabric'), 0.025);
      const bz = -c.d / 2 + 0.03;
      const bh = c.h - seat;
      const f = c.mat('frame');
      switch (c.s('back')) {
        case 'upholstered':
          c.k.soft(c.w - 0.02, bh, 0.05, 0, seat, bz, c.mat('fabric'), 0.02).rotation.x = -0.08;
          break;
        case 'slat':
          for (const s of [-1, 1]) c.k.box(0.03, bh, 0.03, s * (c.w / 2 - 0.03), seat, bz, f);
          for (let i = 0; i < 3; i++) c.k.box(c.w - 0.06, 0.05, 0.02, 0, seat + bh * 0.35 + i * bh * 0.22, bz, f);
          break;
        case 'cross':
          for (const s of [-1, 1]) {
            c.k.box(0.03, bh, 0.03, s * (c.w / 2 - 0.03), seat, bz, f);
            c.k.bar([s * (c.w / 2 - 0.04), seat + 0.05, bz], [-s * (c.w / 2 - 0.04), seat + bh * 0.75, bz], 0.02, f);
          }
          c.k.box(c.w - 0.04, 0.06, 0.025, 0, seat + bh - 0.07, bz, f);
          break;
        case 'spindle':
          c.k.box(c.w - 0.02, 0.05, 0.03, 0, seat + bh - 0.06, bz, f);
          for (let i = 0; i < 6; i++) c.k.cyl(0.008, 0.008, bh - 0.06, -c.w / 2 + 0.04 + (i * (c.w - 0.08)) / 5, seat, bz, f, 6);
          break;
      }
      if (c.b('arms')) for (const s of [-1, 1]) {
        c.k.box(0.04, 0.03, c.d * 0.7, s * (c.w / 2 - 0.01), seat + 0.2, -0.04, f);
        c.k.box(0.025, 0.2, 0.025, s * (c.w / 2 - 0.01), seat, c.d * 0.25, f);
      }
    },
    plan: (c) => [box(c.w, c.d, 0.04), R(-c.w / 2, -c.d / 2, c.w, 0.06)],
  },
  {
    id: 'chair-accent',
    name: 'Armchair / accent chair',
    category: 'Chairs & Seating',
    tags: 'lounge club chair',
    size: [0.82, 0.85, 0.82],
    parts: chairParts('#b07d54'),
    params: [P.arms('track'), P.legs('tapered'), P.legH(0.14), P.pillows(1, 2)],
    build: (c) => {
      const legH = c.s('legs') === 'none' ? 0 : c.n('legH');
      const armW = c.s('arms') === 'none' ? 0 : 0.14;
      c.k.legs(c.s('legs') as LegStyle, c.w, c.d, legH, c.mat('legs'), 0.06, 0.04);
      c.k.soft(c.w, 0.2, c.d, 0, legH, 0, c.mat('fabric'), 0.03);
      c.k.soft(c.w, c.h - legH, 0.16, 0, legH, -c.d / 2 + 0.08, c.mat('fabric'), 0.04).rotation.x = -0.06;
      if (armW) for (const s of [-1, 1]) c.k.soft(armW, 0.42, c.d, s * (c.w / 2 - armW / 2), legH, 0, c.mat('fabric'), c.s('arms') === 'rolled' ? 0.07 : 0.03);
      c.k.soft(c.w - armW * 2 - 0.01, 0.13, c.d - 0.2, 0, legH + 0.2, 0.08, c.mat('cushion'), 0.05);
      for (let i = 0; i < c.n('pillows'); i++) c.k.soft(0.38, 0.34, 0.12, (i - (c.n('pillows') - 1) / 2) * 0.25, legH + 0.33, -c.d / 2 + 0.24, c.mat('cushion'), 0.05).rotation.x = -0.3;
    },
    plan: (c) => [box(c.w, c.d, 0.05), R(-c.w / 2, -c.d / 2, c.w, 0.16), R(-c.w / 2, -c.d / 2, 0.14, c.d), R(c.w / 2 - 0.14, -c.d / 2, 0.14, c.d)],
  },
  {
    id: 'chair-wingback',
    name: 'Wingback chair',
    category: 'Chairs & Seating',
    tags: 'classic reading chair',
    size: [0.8, 0.85, 1.12],
    parts: chairParts('#2f5d50'),
    params: [P.legs('tapered'), P.legH(0.16), { key: 'ottoman', label: 'Matching ottoman', kind: 'bool', def: false }],
    build: (c) => {
      const legH = c.n('legH');
      const f = c.mat('fabric');
      c.k.legs(c.s('legs') as LegStyle, c.w - 0.08, c.d - 0.08, legH, c.mat('legs'), 0.05, 0.04);
      c.k.soft(c.w - 0.06, 0.2, c.d - 0.05, 0, legH, 0.02, f, 0.03);
      c.k.soft(c.w - 0.06, c.h - legH, 0.14, 0, legH, -c.d / 2 + 0.07, f, 0.04).rotation.x = -0.08;
      for (const s of [-1, 1]) {
        const wing = c.k.soft(0.1, c.h - legH - 0.32, 0.36, s * (c.w / 2 - 0.08), legH + 0.32, -c.d / 2 + 0.25, f, 0.04);
        wing.rotation.y = -s * 0.35;
        c.k.soft(0.12, 0.42, c.d - 0.15, s * (c.w / 2 - 0.06), legH, 0.06, f, 0.06);
      }
      c.k.soft(c.w - 0.3, 0.12, c.d - 0.22, 0, legH + 0.2, 0.08, c.mat('cushion'), 0.05);
      if (c.b('ottoman')) {
        c.k.legs(c.s('legs') as LegStyle, 0.5, 0.4, legH, c.mat('legs'), 0.04, 0.035);
        c.k.soft(0.55, 0.42 - legH, 0.45, 0, legH, c.d / 2 + 0.35, f, 0.04);
      }
    },
    plan: (c) => [box(c.w, c.d, 0.06), R(-c.w / 2 + 0.03, -c.d / 2, c.w - 0.06, 0.14), ...(c.b('ottoman') ? [R(-0.275, c.d / 2 + 0.125, 0.55, 0.45, { r: 0.04 })] : [])],
  },
  {
    id: 'chair-office-swivel',
    name: 'Swivel office chair',
    category: 'Chairs & Seating',
    tags: 'task chair executive',
    size: [0.65, 0.65, 1.15],
    parts: [PT.fabric('#2b2f36', 'Upholstery'), PT.frame('chrome', '#e9eaec', 'Column'), PT.legs('chrome', '#e9eaec'), PT.cushion('#2b2f36')],
    params: [{ key: 'arms', label: 'Armrests', kind: 'bool', def: true }, { key: 'headrest', label: 'Headrest', kind: 'bool', def: false }, { key: 'swivel', label: 'Swivel', kind: 'range', min: -180, max: 180, step: 15, def: 0, suffix: '°' }],
    build: (c) => {
      officeBase(c, 0.48);
      const top = c.k.sub(0, 0, 0, (c.n('swivel') * Math.PI) / 180);
      top.soft(0.52, 0.09, 0.5, 0, 0.44, 0.02, c.mat('fabric'), 0.04);
      const back = top.soft(0.48, c.h - 0.6 - (c.b('headrest') ? 0.15 : 0), 0.08, 0, 0.58, -0.24, c.mat('fabric'), 0.04);
      back.rotation.x = -0.1;
      if (c.b('headrest')) top.soft(0.3, 0.13, 0.08, 0, c.h - 0.15, -0.3, c.mat('fabric'), 0.04);
      if (c.b('arms')) for (const s of [-1, 1]) {
        top.box(0.03, 0.2, 0.03, s * 0.28, 0.5, 0, c.mat('frame'));
        top.soft(0.06, 0.03, 0.26, s * 0.28, 0.7, 0.01, c.mat('cushion'), 0.012);
      }
    },
    plan: () => [C(0, 0, 0.3), R(-0.26, -0.23, 0.52, 0.5, { r: 0.06 }), R(-0.24, -0.3, 0.48, 0.08, { r: 0.03 })],
  },
  {
    id: 'chair-ergo-mesh',
    name: 'Ergonomic mesh chair',
    category: 'Chairs & Seating',
    tags: 'ergonomic lumbar office',
    size: [0.68, 0.68, 1.22],
    parts: [PT.custom('fabric', 'Mesh back', 'rope-nylon', '#3a3f47', ['rope-nylon', 'rope-coir', 'fabric']), PT.frame('matte-black', '#1d1e21', 'Frame'), PT.legs('matte-black', '#1d1e21'), PT.cushion('#2b2f36')],
    params: [{ key: 'headrest', label: 'Headrest', kind: 'bool', def: true }, { key: 'lumbar', label: 'Lumbar support', kind: 'bool', def: true }, { key: 'recline', label: 'Recline', kind: 'range', min: 0, max: 25, step: 1, def: 6, suffix: '°' }],
    build: (c) => {
      officeBase(c, 0.5);
      c.k.soft(0.52, 0.08, 0.5, 0, 0.46, 0.02, c.mat('cushion'), 0.04);
      const back = c.k.sub(0, 0.56, -0.24);
      back.g.rotation.x = -(c.n('recline') * Math.PI) / 180;
      const bh = c.h - 0.62 - (c.b('headrest') ? 0.12 : 0);
      for (const s of [-1, 1]) back.tube([s * 0.24, 0, 0], [s * 0.21, bh, -0.03], 0.016, c.mat('frame'));
      back.tube([-0.21, bh, -0.03], [0.21, bh, -0.03], 0.016, c.mat('frame'));
      back.tube([-0.24, 0, 0], [0.24, 0, 0], 0.016, c.mat('frame'));
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.46, bh), c.mat('fabric'));
      mesh.position.set(0, bh / 2, -0.015);
      back.add(mesh);
      if (c.b('lumbar')) back.soft(0.36, 0.08, 0.04, 0, bh * 0.2, 0.01, c.mat('cushion'), 0.015);
      if (c.b('headrest')) back.soft(0.28, 0.11, 0.06, 0, bh + 0.05, -0.04, c.mat('cushion'), 0.03);
      for (const s of [-1, 1]) {
        c.k.box(0.03, 0.22, 0.03, s * 0.29, 0.5, -0.02, c.mat('frame'));
        c.k.soft(0.07, 0.03, 0.26, s * 0.29, 0.72, 0, c.mat('cushion'), 0.012);
      }
    },
    plan: () => [C(0, 0, 0.31), R(-0.26, -0.23, 0.52, 0.5, { r: 0.06 }), R(-0.24, -0.3, 0.48, 0.07, { r: 0.03 })],
  },
  {
    id: 'stool-bar',
    name: 'Bar stool',
    category: 'Chairs & Seating',
    tags: 'backless stool high',
    size: [0.42, 0.42, 0.76],
    parts: [PT.fabric('#7b4a2d', 'Seat'), PT.frame('matte-black', '#1d1e21'), PT.legs('matte-black', '#1d1e21'), PT.cushion('#7b4a2d')],
    params: [{ key: 'base', label: 'Base', kind: 'select', def: 'four', options: opt(['four', 'Four legs'], ['pedestal', 'Pedestal (gas lift)']) }, { key: 'seatShape', label: 'Seat', kind: 'select', def: 'round', options: opt(['round', 'Round'], ['square', 'Square']) }],
    build: (c) => {
      const seat = c.h - 0.05;
      if (c.s('base') === 'pedestal') {
        c.k.cyl(0.2, 0.21, 0.02, 0, 0, 0, c.mat('frame'), 24);
        c.k.cyl(0.03, 0.03, seat, 0, 0.02, 0, c.mat('frame'), 12);
        c.k.torus(0.17, 0.009, 0, seat * 0.38, 0, c.mat('frame'));
      } else {
        for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) c.k.tube([sx * (c.w / 2 - 0.03), 0, sz * (c.d / 2 - 0.03)], [sx * 0.13, seat, sz * 0.13], 0.014, c.mat('legs'), 8);
        c.k.torus(0.15, 0.008, 0, seat * 0.35, 0, c.mat('frame'), Math.PI * 2, Math.PI / 2, Math.PI / 4).scale.set(1, 1, 1);
      }
      if (c.s('seatShape') === 'round') c.k.cyl(0.19, 0.18, 0.06, 0, seat, 0, c.mat('fabric'), 24);
      else c.k.soft(0.38, 0.06, 0.38, 0, seat, 0, c.mat('fabric'), 0.02);
    },
    plan: (c) => [c.s('seatShape') === 'round' ? C(0, 0, 0.19) : box(0.38, 0.38, 0.02), box(c.w, c.d, 0)],
  },
  {
    id: 'stool-counter-back',
    name: 'Counter stool with back',
    category: 'Chairs & Seating',
    tags: 'kitchen counter stool',
    size: [0.44, 0.46, 0.95],
    parts: [PT.fabric('#c8bca8', 'Seat'), PT.frame('wood-oak', '#c49a6c'), PT.legs('wood-oak', '#c49a6c'), PT.cushion('#c8bca8')],
    params: [{ key: 'seatH', label: 'Seat height', kind: 'length', min: 0.55, max: 0.8, def: 0.65 }, { key: 'footrest', label: 'Footrest', kind: 'bool', def: true }],
    build: (c) => {
      const s = c.n('seatH');
      c.k.legs('tapered', c.w - 0.02, c.d - 0.06, s - 0.04, c.mat('legs'), 0.03, 0.035);
      if (c.b('footrest')) for (const z of [-1, 1]) c.k.box(c.w - 0.06, 0.02, 0.02, 0, s * 0.33, z * (c.d / 2 - 0.06), c.mat('frame'));
      c.k.soft(c.w, 0.06, c.d - 0.06, 0, s - 0.05, 0.02, c.mat('fabric'), 0.025);
      for (const x of [-1, 1]) c.k.box(0.03, c.h - s, 0.03, x * (c.w / 2 - 0.03), s, -c.d / 2 + 0.04, c.mat('frame'));
      c.k.soft(c.w - 0.02, 0.18, 0.04, 0, c.h - 0.2, -c.d / 2 + 0.04, c.mat('fabric'), 0.015);
    },
    plan: (c) => [box(c.w, c.d, 0.04), R(-c.w / 2, -c.d / 2, c.w, 0.05)],
  },
  {
    id: 'bean-bag',
    name: 'Bean bag',
    category: 'Chairs & Seating',
    tags: 'kids lounge floor',
    size: [0.9, 0.9, 0.75],
    parts: [PT.fabric('#e07a5f', 'Cover'), PT.frame('fabric', '#e07a5f', 'Piping'), PT.legs('fabric', '#e07a5f'), PT.cushion('#e07a5f')],
    params: [{ key: 'style', label: 'Style', kind: 'select', def: 'classic', options: opt(['classic', 'Classic teardrop'], ['lounger', 'Lounger'], ['pouf', 'Round pouf']) }],
    build: (c) => {
      const st = c.s('style');
      if (st === 'pouf') c.k.sphere(c.w / 2, 0, c.h * 0.42, 0, c.mat('fabric'), 1, (c.h * 0.85) / c.w, c.d / c.w);
      else if (st === 'lounger') {
        c.k.soft(c.w, c.h * 0.35, c.d, 0, 0, 0, c.mat('fabric'), 0.15);
        c.k.soft(c.w, c.h * 0.8, c.d * 0.35, 0, c.h * 0.15, -c.d * 0.32, c.mat('fabric'), 0.15).rotation.x = -0.3;
      } else {
        c.k.sphere(c.w / 2, 0, c.h * 0.32, 0.05, c.mat('fabric'), 1, 0.65, c.d / c.w);
        c.k.sphere(c.w * 0.35, 0, c.h * 0.6, -c.d * 0.2, c.mat('fabric'), 1, 1.1, 0.7);
      }
    },
    plan: (c) => [c.s('style') === 'lounger' ? box(c.w, c.d, 0.15) : E(0, 0, c.w / 2, c.d / 2)],
  },
  {
    id: 'chair-rocking',
    name: 'Rocking chair',
    category: 'Chairs & Seating',
    tags: 'rocker porch nursery',
    size: [0.62, 0.95, 1.05],
    parts: chairParts('#e9e2d4', ['wood-teak', '#9a6a3e']),
    params: [{ key: 'cushion', label: 'Seat cushion', kind: 'bool', def: true }, { key: 'rock', label: 'Rock angle', kind: 'range', min: -12, max: 12, step: 1, def: 0, suffix: '°' }],
    build: (c) => {
      const g = c.k.sub(0, 0, 0);
      g.g.rotation.x = (c.n('rock') * Math.PI) / 180;
      const f = c.mat('frame');
      const R0 = 1.4;
      for (const s of [-1, 1]) {
        const pts: [number, number, number][] = [];
        for (let i = 0; i <= 10; i++) {
          const a = -0.34 + (0.68 * i) / 10;
          pts.push([s * (c.w / 2 - 0.04), R0 - Math.cos(a) * R0 + 0.02, Math.sin(a) * R0]);
        }
        g.pipe(pts, 0.018, f);
        g.bar([s * (c.w / 2 - 0.04), 0.06, 0.25], [s * (c.w / 2 - 0.04), 0.44, 0.22], 0.035, f);
        g.bar([s * (c.w / 2 - 0.04), 0.04, -0.25], [s * (c.w / 2 - 0.04), c.h, -0.38], 0.035, f);
        g.box(0.05, 0.03, 0.5, s * (c.w / 2 - 0.04), 0.64, -0.02, f);
        g.box(0.03, 0.2, 0.03, s * (c.w / 2 - 0.04), 0.44, 0.2, f);
      }
      g.box(c.w - 0.08, 0.03, 0.46, 0, 0.42, -0.02, f).rotation.x = 0.06;
      for (let i = 0; i < 5; i++) g.bar([-c.w / 2 + 0.1 + (i * (c.w - 0.2)) / 4, 0.46, -0.28], [-c.w / 2 + 0.1 + (i * (c.w - 0.2)) / 4, c.h - 0.05, -0.37], 0.022, f);
      g.box(c.w - 0.06, 0.06, 0.03, 0, c.h - 0.08, -0.37, f);
      if (c.b('cushion')) g.soft(c.w - 0.1, 0.06, 0.44, 0, 0.45, -0.02, c.mat('fabric'), 0.025);
    },
    plan: (c) => [box(c.w - 0.06, 0.5, 0.03), R(-c.w / 2 + 0.02, -c.d / 2, 0.04, c.d), R(c.w / 2 - 0.06, -c.d / 2, 0.04, c.d)],
  },
  {
    id: 'bench-ottoman',
    name: 'Bench / ottoman',
    category: 'Chairs & Seating',
    tags: 'footstool end of bed pouf',
    size: [1.2, 0.42, 0.46],
    parts: chairParts('#9c8f7d', ['wood-oak', '#c49a6c']),
    params: [{ key: 'style', label: 'Style', kind: 'select', def: 'upholstered', options: opt(['upholstered', 'Upholstered bench'], ['wood', 'Slatted wood bench'], ['storage', 'Storage ottoman'], ['tufted', 'Tufted ottoman']) }, P.legs('tapered'), P.legH(0.14)],
    build: (c) => {
      const st = c.s('style');
      const legH = st === 'storage' ? 0.03 : c.s('legs') === 'none' ? 0 : c.n('legH');
      c.k.legs(st === 'storage' ? 'plinth' : (c.s('legs') as LegStyle), c.w, c.d, legH, c.mat('legs'), 0.05, 0.04);
      if (st === 'wood') {
        const n = Math.max(3, Math.round(c.d / 0.08));
        for (let i = 0; i < n; i++) c.k.box(c.w, 0.035, c.d / n - 0.012, 0, c.h - 0.035, -c.d / 2 + (c.d / n) * (i + 0.5), c.mat('frame'));
        c.k.box(c.w - 0.1, 0.06, c.d - 0.06, 0, c.h - 0.1, 0, c.mat('frame'));
      } else {
        c.k.soft(c.w, c.h - legH, c.d, 0, legH, 0, c.mat('fabric'), st === 'tufted' ? 0.06 : 0.035);
        if (st === 'tufted') for (let i = 0; i < Math.max(2, Math.round(c.w / 0.25)); i++) c.k.sphere(0.012, -c.w / 2 + 0.15 + i * 0.25, c.h + 0.001, 0, c.mat('fabric'));
        if (st === 'storage') c.k.box(c.w + 0.01, 0.01, c.d + 0.01, 0, c.h - 0.09, 0, c.mat('frame'));
      }
    },
    plan: (c) => [box(c.w, c.d, 0.04)],
  },
];

