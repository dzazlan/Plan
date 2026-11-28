import type { Kit, LegStyle } from '../kit';
import type { GenCtx, Generator, ParamDef } from '../types';
import type { Sym } from '../../editor2d/symbols';
import { P, PT, R, L, box, opt } from '../common';

// Beds: headboard at the back (-z), foot towards +z.

const headParam = (def = 'panel'): ParamDef => ({ key: 'head', label: 'Headboard', kind: 'select', def, options: opt(['panel', 'Wood panel'], ['upholstered', 'Upholstered'], ['tufted', 'Tufted'], ['slatted', 'Slatted'], ['none', 'None']) });

const bedParts = (frame: [string, string] = ['wood-oak', '#c49a6c'], bedding = '#c9d6df') => [PT.bedding(bedding), PT.frame(frame[0] as never, frame[1]), PT.fabric('#9aa3ab', 'Headboard fabric'), PT.mattress(), PT.pillow('#f7f6f2'), PT.legs()];

interface Core {
  w: number;
  d: number;
  x?: number;
  y?: number;
  z?: number;
  head?: string;
  headH?: number;
  pillows?: number;
  legStyle?: LegStyle;
  legH?: number;
  frameH?: number;
  duvet?: boolean;
}

/** Frame, mattress, duvet, pillows and headboard. Returns the mattress top height. */
function bedCore(c: GenCtx, k: Kit, o: Core): number {
  const g = k.sub(o.x ?? 0, o.y ?? 0, o.z ?? 0);
  const { w, d } = o;
  const legH = o.legH ?? 0.1;
  const frameH = o.frameH ?? 0.22;
  const frame = c.mat('frame');
  if (o.legStyle !== 'none') g.legs(o.legStyle ?? 'block', w, d, legH, c.mat('legs'), 0.06, 0.06);
  g.box(w, frameH, d, 0, legH, 0, frame);
  const mTop = legH + frameH + 0.2;
  g.soft(w - 0.04, 0.22, d - 0.06, 0, legH + frameH - 0.02, 0.01, c.mat('mattress'), 0.05);
  if (o.duvet !== false) {
    g.soft(w + 0.02, 0.07, d * 0.68, 0, mTop - 0.02, d * 0.16 + 0.01, c.mat('bedding'), 0.03);
    g.soft(w + 0.03, mTop - legH - 0.02, 0.02, 0, legH + 0.02, d / 2 + 0.005, c.mat('bedding'), 0.01);
    g.soft(w - 0.06, 0.04, 0.3, 0, mTop + 0.04, d * 0.36, c.mat('bedding'), 0.02).rotation.x = 0.04;
  }
  const n = o.pillows ?? 2;
  const pw = Math.min(0.7, (w - 0.12) / Math.max(1, n));
  for (let i = 0; i < n; i++) g.soft(pw - 0.05, 0.13, 0.38, -((n - 1) * pw) / 2 + i * pw, mTop - 0.01, -d / 2 + 0.28, c.mat('pillow'), 0.06).rotation.x = -0.25;
  const head = o.head ?? 'panel';
  const hh = o.headH ?? 1.0;
  if (head !== 'none') {
    const z = -d / 2 - 0.04;
    switch (head) {
      case 'panel':
        g.box(w + 0.04, hh, 0.06, 0, 0, z, frame);
        break;
      case 'upholstered':
        g.box(w + 0.04, hh * 0.45, 0.05, 0, 0, z - 0.01, frame);
        g.soft(w + 0.08, hh * 0.62, 0.1, 0, hh * 0.38, z + 0.01, c.mat('fabric'), 0.05);
        break;
      case 'tufted': {
        g.soft(w + 0.12, hh, 0.12, 0, 0, z, c.mat('fabric'), 0.05);
        const cols = Math.max(4, Math.round(w / 0.2));
        for (let r = 0; r < 3; r++) for (let i = 0; i < cols; i++) g.sphere(0.012, -w / 2 + ((i + 0.5 + (r % 2) * 0.5) * w) / (cols + 0.5), mTop + 0.15 + r * 0.16, z + 0.061, c.mat('fabric'));
        break;
      }
      case 'slatted': {
        for (const s of [-1, 1]) g.box(0.06, hh, 0.06, s * (w / 2 - 0.03), 0, z, frame);
        g.box(w, 0.06, 0.05, 0, hh - 0.06, z, frame);
        const nsl = Math.max(5, Math.round(w / 0.14));
        for (let i = 0; i < nsl; i++) g.box(0.05, hh - mTop - 0.06, 0.03, -w / 2 + 0.1 + ((w - 0.2) * i) / (nsl - 1), mTop, z, frame);
        break;
      }
    }
  }
  return (o.y ?? 0) + mTop;
}

const bedPlan = (w: number, d: number, pillows: number, head = true): Sym[] => {
  const out: Sym[] = [box(w, d, 0.02)];
  if (head) out.push(R(-w / 2 - 0.02, -d / 2 - 0.07, w + 0.04, 0.07));
  const pw = Math.min(0.7, (w - 0.12) / Math.max(1, pillows));
  for (let i = 0; i < pillows; i++) out.push(R(-((pillows - 1) * pw) / 2 + i * pw - (pw - 0.06) / 2, -d / 2 + 0.08, pw - 0.06, 0.36, { r: 0.06 }));
  out.push(L([-w / 2, -d / 2 + d * 0.32, w / 2, -d / 2 + d * 0.32]), L([-w / 2, -d / 2 + d * 0.32, -w / 2 + 0.3, -d / 2 + d * 0.32 + 0.25], false));
  return out;
};

const standard = (id: string, name: string, size: [number, number, number], pillows: number, head = 'panel', extra: Partial<Generator> = {}): Generator => ({
  id,
  name,
  category: 'Beds',
  size,
  parts: bedParts(),
  params: [headParam(head), P.pillows(pillows), P.legs('block'), P.legH(0.1)],
  build: (c) => {
    bedCore(c, c.k, { w: c.w, d: c.d, head: c.s('head'), headH: c.h, pillows: c.n('pillows'), legStyle: c.s('legs') as LegStyle, legH: c.n('legH') });
  },
  plan: (c) => bedPlan(c.w, c.d, c.n('pillows'), c.s('head') !== 'none'),
  ...extra,
});

export const BEDS: Generator[] = [
  standard('bed-single-std', 'Single', [1.0, 2.05, 0.95], 1, 'slatted', { tags: 'kids twin small' }),
  standard('bed-double-std', 'Twin / double', [1.45, 2.05, 1.0], 2, 'panel', { tags: 'double full' }),
  {
    ...standard('bed-queen-platform', 'Queen platform', [1.7, 2.15, 0.85], 2, 'panel', { tags: 'low japanese platform' }),
    params: [headParam('panel'), P.pillows(2), { key: 'overhang', label: 'Platform overhang', kind: 'length', min: 0, max: 0.3, def: 0.12 }],
    build: (c) => {
      const o = c.n('overhang');
      c.k.box(c.w, 0.08, c.d, 0, 0.02, 0, c.mat('frame'));
      c.k.box(c.w - o * 2, 0.04, c.d - o * 2, 0, 0, 0, c.mat('legs'));
      bedCore(c, c.k, { w: c.w - o * 2, d: c.d - o, z: o / 2, y: 0.1, head: c.s('head'), headH: c.h - 0.1, pillows: c.n('pillows'), legStyle: 'none', legH: 0, frameH: 0.05 });
    },
    plan: (c) => [box(c.w, c.d, 0.02), ...bedPlan(c.w - c.n('overhang') * 2, c.d - c.n('overhang'), c.n('pillows'), false).map((s) => (s.t === 'rect' ? { ...s, y: s.y + c.n('overhang') / 2 } : s))],
  },
  standard('bed-king-upholstered', 'King upholstered', [1.95, 2.15, 1.3], 4, 'tufted', { parts: bedParts(['fabric', '#a3a8ad'], '#e7e1d6'), tags: 'king size padded' }),
  {
    ...standard('bed-storage', 'Storage / hydraulic bed', [1.65, 2.12, 1.05], 2, 'upholstered', { tags: 'lift up ottoman storage' }),
    params: [headParam('upholstered'), P.pillows(2), P.open('Lift open')],
    build: (c) => {
      const frame = c.mat('frame');
      const z0 = -c.d / 2;
      c.k.box(c.w, 0.36, c.d, 0, 0, 0, frame);
      if (c.b('open')) {
        c.k.box(c.w - 0.08, 0.01, c.d - 0.08, 0, 0.08, 0, c.mat('legs'));
        for (const s of [-1, 1]) c.k.tube([s * (c.w / 2 - 0.1), 0.2, z0 + 0.4], [s * (c.w / 2 - 0.1), 0.95, z0 + 1.1], 0.012, c.mat('legs'));
        const lid = c.k.sub(0, 0.36, z0 + 0.15);
        lid.g.rotation.x = -0.75;
        bedCore(c, lid, { w: c.w - 0.04, d: c.d - 0.2, z: (c.d - 0.2) / 2, head: 'none', pillows: 0, legStyle: 'none', legH: 0, frameH: 0.04, duvet: false });
      } else bedCore(c, c.k, { w: c.w - 0.04, d: c.d - 0.04, y: 0.32, head: 'none', pillows: c.n('pillows'), legStyle: 'none', legH: 0, frameH: 0.04 });
      bedCore(c, c.k, { w: c.w, d: 0.001, z: z0, head: c.s('head'), headH: c.h, pillows: 0, legStyle: 'none', legH: 0, frameH: 0.001, duvet: false });
    },
  },
  {
    id: 'bed-bunk',
    name: 'Bunk bed',
    category: 'Beds',
    tags: 'kids double decker',
    size: [1.05, 2.05, 1.72],
    parts: bedParts(['wood-white', '#efe9df'], '#7fb3d5'),
    params: [P.pillows(1, 2), { key: 'ladder', label: 'Ladder side', kind: 'select', def: 'right', options: opt(['left', 'Left'], ['right', 'Right']) }, { key: 'lowerBedding', label: 'Lower bedding colour', kind: 'select', def: 'same', options: opt(['same', 'Same as top'], ['contrast', 'Contrast']) }],
    build: (c) => {
      const f = c.mat('frame');
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) c.k.box(0.06, c.h, 0.06, sx * (c.w / 2 - 0.03), 0, sz * (c.d / 2 - 0.03), f);
      bedCore(c, c.k, { w: c.w - 0.06, d: c.d - 0.06, head: 'none', pillows: c.n('pillows'), legStyle: 'none', legH: 0.12, frameH: 0.12 });
      bedCore(c, c.k, { w: c.w - 0.06, d: c.d - 0.06, y: c.h - 0.62, head: 'none', pillows: c.n('pillows'), legStyle: 'none', legH: 0, frameH: 0.12 });
      for (const sz of [-1, 1]) c.k.box(c.w, 0.05, 0.03, 0, c.h - 0.08, sz * (c.d / 2 - 0.03), f);
      c.k.box(0.03, 0.05, c.d * 0.6, -c.w / 2 + 0.03, c.h - 0.18, -c.d * 0.2, f);
      const ls = c.s('ladder') === 'left' ? -1 : 1;
      const lz = c.d / 2 - 0.45;
      for (const s of [-1, 1]) c.k.box(0.04, c.h - 0.1, 0.05, ls * (c.w / 2 + 0.03), 0, lz + s * 0.18, f);
      for (let i = 1; i <= 4; i++) c.k.cyl(0.015, 0.015, 0.36, ls * (c.w / 2 + 0.03), (i * (c.h - 0.2)) / 4.5, lz - 0.18, f, 8).rotation.x = Math.PI / 2;
      c.k.box(0.03, 0.05, c.d - 0.06, ls * (c.w / 2 - 0.03), c.h - 0.18, 0, f).position.z = -0.25;
    },
    plan: (c) => {
      const ls = c.s('ladder') === 'left' ? -1 : 1;
      return [...bedPlan(c.w, c.d, c.n('pillows'), false), R(ls > 0 ? c.w / 2 : -c.w / 2 - 0.06, c.d / 2 - 0.65, 0.06, 0.4)];
    },
  },
  {
    id: 'bed-loft-desk',
    name: 'Loft bed with desk',
    category: 'Beds',
    tags: 'mezzanine study kids',
    size: [1.05, 2.05, 1.9],
    parts: [...bedParts(['painted-steel', '#2f3640'], '#d9c7a7'), PT.top('wood-oak', '#c49a6c', 'Desk top')],
    params: [P.pillows(1, 2), { key: 'shelves', label: 'Desk shelves', kind: 'bool', def: true }],
    build: (c) => {
      const f = c.mat('frame');
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) c.k.box(0.05, c.h, 0.05, sx * (c.w / 2 - 0.025), 0, sz * (c.d / 2 - 0.025), f);
      bedCore(c, c.k, { w: c.w - 0.05, d: c.d - 0.05, y: c.h - 0.55, head: 'none', pillows: c.n('pillows'), legStyle: 'none', legH: 0, frameH: 0.08 });
      for (const sz of [-1, 1]) c.k.box(c.w, 0.04, 0.03, 0, c.h - 0.05, sz * (c.d / 2 - 0.025), f);
      c.k.box(0.03, 0.04, c.d, c.w / 2 - 0.025, c.h - 0.05, 0, f);
      c.k.box(c.w - 0.1, 0.03, c.d - 0.2, 0, 0.74, -0.05, c.mat('top'));
      c.k.box(0.04, 0.03, 1.2, -c.w / 2 - 0.02, 0.0, c.d / 2 - 0.6, f);
      for (let i = 1; i <= 5; i++) c.k.box(0.3, 0.03, 0.03, -c.w / 2 - 0.15, (i * (c.h - 0.55)) / 5.5, c.d / 2 - 0.15, f);
      if (c.b('shelves')) for (let i = 0; i < 3; i++) c.k.box(c.w - 0.1, 0.02, 0.28, 0, 0.95 + i * 0.25, -c.d / 2 + 0.16, c.mat('top'));
    },
    plan: (c) => [...bedPlan(c.w, c.d, c.n('pillows'), false), R(-c.w / 2 + 0.05, -c.d / 2 + 0.1, c.w - 0.1, c.d - 0.2, { dash: true })],
  },
  {
    id: 'bed-four-poster',
    name: 'Four-poster canopy',
    category: 'Beds',
    tags: 'canopy poster drapes tropical',
    size: [1.85, 2.2, 2.2],
    parts: [...bedParts(['wood-teak', '#7a4f2c'], '#f4efe6'), PT.custom('drape', 'Drapes', 'fabric', '#fbf8f2')],
    params: [headParam('slatted'), P.pillows(4), { key: 'drapes', label: 'Drapes', kind: 'select', def: 'tied', options: opt(['none', 'None'], ['tied', 'Tied back'], ['closed', 'Closed (mosquito net)']) }],
    build: (c) => {
      const f = c.mat('frame');
      bedCore(c, c.k, { w: c.w - 0.12, d: c.d - 0.12, head: c.s('head'), headH: 1.15, pillows: c.n('pillows'), legStyle: 'none', legH: 0.12, frameH: 0.22 });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) c.k.cyl(0.045, 0.05, c.h, sx * (c.w / 2 - 0.05), 0, sz * (c.d / 2 - 0.05), f, 12);
      for (const sz of [-1, 1]) c.k.box(c.w, 0.06, 0.06, 0, c.h - 0.06, sz * (c.d / 2 - 0.05), f);
      for (const sx of [-1, 1]) c.k.box(0.06, 0.06, c.d, sx * (c.w / 2 - 0.05), c.h - 0.06, 0, f);
      const dr = c.s('drapes');
      if (dr !== 'none') {
        const m = c.mat('drape');
        for (const sx of [-1, 1])
          for (const sz of [-1, 1]) {
            if (dr === 'tied') {
              const cur = c.k.cyl(0.03, 0.12, c.h - 0.12, sx * (c.w / 2 - 0.05), 0.05, sz * (c.d / 2 - 0.05), m, 10, true);
              cur.scale.set(1, 1, 1);
            }
          }
        if (dr === 'closed') {
          const t = 0.005;
          for (const sx of [-1, 1]) c.k.box(t, c.h - 0.1, c.d - 0.1, sx * (c.w / 2 - 0.05), 0.05, 0, m);
          c.k.box(c.w - 0.1, c.h - 0.1, t, 0, 0.05, c.d / 2 - 0.05, m);
          c.k.box(c.w - 0.1, c.h - 0.1, t, 0, 0.05, -c.d / 2 + 0.05, m);
        }
      }
    },
    plan: (c) => {
      const out = bedPlan(c.w - 0.12, c.d - 0.12, c.n('pillows'), false);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) out.push({ t: 'circle', x: sx * (c.w / 2 - 0.05), y: sz * (c.d / 2 - 0.05), r: 0.05 });
      out.push(box(c.w, c.d, 0));
      return out;
    },
  },
  {
    id: 'bed-daybed-trundle',
    name: 'Daybed with trundle',
    category: 'Beds',
    tags: 'guest sofa bed pull out',
    size: [2.05, 1.0, 0.95],
    parts: bedParts(['wood-white', '#efe9df'], '#c7b299'),
    params: [P.pillows(3), P.open('Trundle pulled out')],
    build: (c) => {
      const f = c.mat('frame');
      const k = c.k.sub(0, 0, 0, Math.PI / 2);
      bedCore(c, k, { w: c.d - 0.06, d: c.w - 0.1, y: 0.18, head: 'none', pillows: 0, legStyle: 'none', legH: 0, frameH: 0.08 });
      c.k.box(c.w, c.h, 0.06, 0, 0, -c.d / 2 + 0.03, f);
      for (const s of [-1, 1]) c.k.box(0.06, c.h * 0.8, c.d, s * (c.w / 2 - 0.03), 0, 0, f);
      for (let i = 0; i < c.n('pillows'); i++) c.k.soft(0.5, 0.42, 0.14, -c.w / 2 + 0.4 + i * ((c.w - 0.8) / Math.max(1, c.n('pillows') - 1)), 0.52, -c.d / 2 + 0.14, c.mat('pillow'), 0.06).rotation.x = -0.2;
      const tz = c.b('open') ? c.d * 0.95 : 0.02;
      c.k.box(c.w - 0.16, 0.16, c.d - 0.06, 0, 0.01, tz, f);
      if (c.b('open')) c.k.soft(c.w - 0.2, 0.14, c.d - 0.1, 0, 0.17, tz, c.mat('mattress'), 0.04);
    },
    plan: (c) => {
      const out: Sym[] = [box(c.w, c.d, 0.02), R(-c.w / 2, -c.d / 2, c.w, 0.06), R(-c.w / 2, -c.d / 2, 0.06, c.d), R(c.w / 2 - 0.06, -c.d / 2, 0.06, c.d)];
      if (c.b('open')) out.push(R(-c.w / 2 + 0.08, c.d / 2, c.w - 0.16, c.d * 0.9, { dash: true }));
      return out;
    },
  },
  {
    id: 'bed-crib',
    name: 'Baby crib',
    category: 'Beds',
    tags: 'cot nursery infant',
    size: [0.68, 1.28, 0.95],
    parts: [PT.bedding('#f6e3c8'), PT.frame('wood-white', '#f4f1ea'), PT.fabric('#bcd7e6', 'Bumper'), PT.mattress(), PT.pillow('#ffffff'), PT.legs('wood-white', '#f4f1ea')],
    params: [{ key: 'mattressH', label: 'Mattress height', kind: 'select', def: 'high', options: opt(['high', 'High (newborn)'], ['low', 'Low (toddler)']) }, { key: 'canopy', label: 'Canopy', kind: 'bool', def: false }],
    build: (c) => {
      const f = c.mat('frame');
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) c.k.box(0.045, c.h, 0.045, sx * (c.w / 2 - 0.022), 0, sz * (c.d / 2 - 0.022), f);
      const my = c.s('mattressH') === 'low' ? 0.22 : 0.5;
      c.k.box(c.w - 0.05, 0.03, c.d - 0.05, 0, my - 0.03, 0, f);
      c.k.soft(c.w - 0.07, 0.1, c.d - 0.07, 0, my, 0, c.mat('mattress'), 0.03);
      c.k.soft(c.w - 0.1, 0.03, c.d * 0.5, 0, my + 0.1, c.d * 0.2, c.mat('bedding'), 0.012);
      for (const [lw, ld, z, x] of [
        [c.w, 0.03, c.d / 2 - 0.022, 0],
        [c.w, 0.03, -c.d / 2 + 0.022, 0],
      ] as const) {
        c.k.box(lw, 0.04, ld, x, c.h - 0.04, z, f);
        c.k.box(lw, 0.04, ld, x, my - 0.08, z, f);
        for (let i = 1; i < 6; i++) c.k.cyl(0.011, 0.011, c.h - my + 0.04, -c.w / 2 + (i * c.w) / 6, my - 0.04, z, f, 6);
      }
      for (const sx of [-1, 1]) {
        c.k.box(0.03, 0.04, c.d, sx * (c.w / 2 - 0.022), c.h - 0.04, 0, f);
        c.k.box(0.03, 0.04, c.d, sx * (c.w / 2 - 0.022), my - 0.08, 0, f);
        for (let i = 1; i < 12; i++) c.k.cyl(0.011, 0.011, c.h - my + 0.04, sx * (c.w / 2 - 0.022), my - 0.04, -c.d / 2 + (i * c.d) / 12, f, 6);
      }
      if (c.b('canopy')) {
        c.k.tube([0, c.h, -c.d / 2], [0, c.h + 0.7, -c.d / 2 + 0.05], 0.012, f);
        c.k.cyl(0.03, 0.4, 0.8, 0, c.h - 0.1, -c.d / 2 + 0.2, c.mat('fabric'), 16, true);
      }
    },
    plan: (c) => [box(c.w, c.d, 0), R(-c.w / 2 + 0.03, -c.d / 2 + 0.03, c.w - 0.06, c.d - 0.06, { dash: true })],
  },
];
