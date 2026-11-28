import * as THREE from 'three';
import type { Kit, V3 } from '../kit';
import type { GenCtx, Generator, ParamDef, ParamReader } from '../types';
import type { Item } from '../../core/types';
import type { Sym } from '../../editor2d/symbols';
import { PT, R, L, C, opt, stepLines, box } from '../common';

// Stairs climb from the front (+z, floor) towards the back (-z, top floor) unless noted.

const railParams = (side = 'right', style = 'metal'): ParamDef[] => [
  { key: 'rail', label: 'Railing side', kind: 'select', def: side, options: opt(['none', 'None'], ['left', 'Left'], ['right', 'Right'], ['both', 'Both']) },
  { key: 'railStyle', label: 'Railing style', kind: 'select', def: style, options: opt(['glass', 'Glass'], ['metal', 'Metal balusters'], ['wood', 'Wood balusters']) },
];

const stepParams = (steps: number, open = false): ParamDef[] => [
  { key: 'steps', label: 'Step count', kind: 'int', min: 3, max: 30, def: steps },
  { key: 'riser', label: 'Riser height', kind: 'length', min: 0.1, max: 0.25, def: 0.175, get: (item: Item, p: ParamReader) => item.height / Math.max(1, p.n('steps')) },
  { key: 'openRisers', label: 'Open risers', kind: 'bool', def: open },
];

const stairOnParam = (widthFromTread: boolean) => (item: Item, key: string, p: ParamReader) => {
  if (key === 'riser') item.height = p.n('steps') * p.n('riser');
  if (key === 'tread' && widthFromTread) item.width = p.n('tread');
};

const treadParam = (def: number): ParamDef => ({ key: 'tread', label: 'Tread width', kind: 'length', min: 0.6, max: 2.5, def });

const stairParts = (tread = '#c49a6c', structure = '#bfb6a8') => [PT.custom('tread', 'Treads', 'wood-oak', tread), PT.custom('structure', 'Risers / structure', 'painted', structure), PT.metal('matte-black', '#1d1e21', 'Railing'), PT.glass()];

interface FlightOpts {
  x: number;
  z: number;
  dir: [number, number];
  width: number;
  y0: number;
  steps: number;
  riser: number;
  tread: number;
  open: boolean;
  stringers?: 'side' | 'mono' | 'none';
}

/** Builds one straight flight; returns rail paths for its left and right edges. */
function flight(c: GenCtx, k: Kit, o: FlightOpts): { left: V3[]; right: V3[] } {
  const th = Math.atan2(-o.dir[0], -o.dir[1]);
  const g = k.sub(o.x, 0, o.z, th);
  const tm = c.mat('tread');
  const sm = c.mat('structure');
  for (let i = 0; i < o.steps; i++) {
    const top = o.y0 + (i + 1) * o.riser;
    const z = -(i + 0.5) * o.tread;
    g.box(o.width, 0.04, o.tread + 0.02, 0, top - 0.04, z, tm);
    if (!o.open) g.box(o.width, top - 0.04, o.tread, 0, 0, z + 0.0, sm);
  }
  const len = o.steps * o.tread;
  const rise = o.steps * o.riser;
  const ang = Math.atan2(rise, len);
  if (o.open) {
    const mode = o.stringers ?? 'side';
    const xs = mode === 'mono' ? [0] : mode === 'side' ? [-o.width / 2 + 0.03, o.width / 2 - 0.03] : [];
    for (const x of xs) {
      const s = g.box(mode === 'mono' ? 0.16 : 0.04, 0.22, Math.hypot(len, rise), x, 0, 0, sm);
      s.position.set(x, o.y0 + rise / 2 - 0.08, -len / 2);
      s.rotation.x = ang;
    }
  }
  const world = (lx: number, y: number, lz: number): V3 => [o.x + lx * Math.cos(th) + lz * Math.sin(th), y, o.z - lx * Math.sin(th) + lz * Math.cos(th)];
  const side = (s: number) => [world(s * (o.width / 2 - 0.03), o.y0 + o.riser, -o.tread / 2), world(s * (o.width / 2 - 0.03), o.y0 + rise, -len + o.tread / 2)];
  return { left: side(-1), right: side(1) };
}

function rails(c: GenCtx, paths: { left?: V3[]; right?: V3[] }) {
  const side = c.s('rail');
  const style = c.s('railStyle');
  const m = style === 'wood' ? c.mat('tread') : c.mat('metal');
  if ((side === 'left' || side === 'both') && paths.left) c.k.railing(paths.left, 0.9, style, m, c.mat('glass'));
  if ((side === 'right' || side === 'both') && paths.right) c.k.railing(paths.right, 0.9, style, m, c.mat('glass'));
}

function landing(c: GenCtx, w: number, d: number, x: number, z: number, y: number, open: boolean) {
  c.k.box(w, 0.06, d, x, y - 0.06, z, c.mat('tread'));
  if (!open) c.k.box(w, y - 0.06, d, x, 0, z, c.mat('structure'));
  else for (const sx of [-1, 1]) for (const sz of [-1, 1]) c.k.box(0.06, y - 0.06, 0.06, x + sx * (w / 2 - 0.04), 0, z + sz * (d / 2 - 0.04), c.mat('structure'));
}

const straightPlan = (c: { w: number; d: number; n: (k: string) => number }): Sym[] => [box(c.w, c.d, 0), ...stepLines(-c.w / 2, c.w / 2, c.d / 2, -c.d / 2, c.n('steps'))];

export const STAIRS: Generator[] = [
  {
    id: 'stair-run',
    name: 'Straight run',
    category: 'Stairs',
    size: [1.0, 4.0, 3.0],
    parts: stairParts(),
    params: [...stepParams(17), treadParam(1.0), ...railParams('right', 'metal')],
    onParam: stairOnParam(true),
    build: (c) => {
      const steps = c.n('steps');
      rails(c, flight(c, c.k, { x: 0, z: c.d / 2, dir: [0, -1], width: c.w, y0: 0, steps, riser: c.h / steps, tread: c.d / steps, open: c.b('openRisers') }));
    },
    plan: straightPlan,
  },
  {
    id: 'stair-l-quarter',
    name: 'L-shaped (quarter-turn)',
    category: 'Stairs',
    size: [2.2, 2.8, 3.0],
    parts: stairParts(),
    params: [...stepParams(17), treadParam(1.0), { key: 'turn', label: 'Turns', kind: 'select', def: 'right', options: opt(['left', 'Left'], ['right', 'Right']) }, ...railParams('left', 'metal')],
    onParam: stairOnParam(false),
    build: (c) => {
      const steps = c.n('steps');
      const riser = c.h / steps;
      const fw = Math.min(c.n('tread'), c.w / 2, c.d / 2);
      const s = c.s('turn') === 'left' ? -1 : 1;
      const n1 = Math.max(1, Math.floor((steps - 1) / 2));
      const n2 = steps - 1 - n1;
      const x1 = -s * (c.w / 2 - fw / 2);
      const run1 = (c.d - fw) / n1;
      const f1 = flight(c, c.k, { x: x1, z: c.d / 2, dir: [0, -1], width: fw, y0: 0, steps: n1, riser, tread: run1, open: c.b('openRisers') });
      landing(c, fw, fw, x1, -c.d / 2 + fw / 2, (n1 + 1) * riser, c.b('openRisers'));
      const run2 = (c.w - fw) / Math.max(1, n2);
      const f2 = flight(c, c.k, { x: x1 + s * (fw / 2), z: -c.d / 2 + fw / 2, dir: [s, 0], width: fw, y0: (n1 + 1) * riser, steps: n2, riser, tread: run2, open: c.b('openRisers') });
      rails(c, { left: [...f1.left, ...f2.left], right: [...f1.right, ...f2.right] });
    },
    plan: (c) => {
      const steps = c.n('steps');
      const fw = Math.min(c.n('tread'), c.w / 2, c.d / 2);
      const s = c.s('turn') === 'left' ? -1 : 1;
      const n1 = Math.max(1, Math.floor((steps - 1) / 2));
      const n2 = steps - 1 - n1;
      const x0 = s > 0 ? -c.w / 2 : c.w / 2 - fw;
      const out: Sym[] = [R(x0, -c.d / 2, fw, c.d), R(s > 0 ? -c.w / 2 + fw : -c.w / 2, -c.d / 2, c.w - fw, fw), ...stepLines(x0, x0 + fw, c.d / 2, -c.d / 2 + fw, n1)];
      const run2 = (c.w - fw) / Math.max(1, n2);
      for (let i = 0; i <= n2; i++) {
        const x = s > 0 ? -c.w / 2 + fw + i * run2 : c.w / 2 - fw - i * run2;
        out.push(L([x, -c.d / 2, x, -c.d / 2 + fw]));
      }
      return out;
    },
  },
  {
    id: 'stair-u-half',
    name: 'U-shaped (half-turn)',
    category: 'Stairs',
    size: [2.2, 3.0, 3.0],
    parts: stairParts(),
    params: [...stepParams(18), treadParam(1.0), ...railParams('both', 'wood')],
    onParam: stairOnParam(false),
    build: (c) => {
      const steps = c.n('steps');
      const riser = c.h / steps;
      const fw = Math.min(c.n('tread'), (c.w - 0.1) / 2);
      const land = Math.min(1.1, c.d * 0.35);
      const n1 = Math.floor((steps - 1) / 2);
      const n2 = steps - 1 - n1;
      const run = (c.d - land) / Math.max(n1, n2);
      const f1 = flight(c, c.k, { x: -c.w / 2 + fw / 2, z: c.d / 2, dir: [0, -1], width: fw, y0: 0, steps: n1, riser, tread: run, open: c.b('openRisers') });
      landing(c, c.w, land, 0, -c.d / 2 + land / 2, (n1 + 1) * riser, c.b('openRisers'));
      const f2 = flight(c, c.k, { x: c.w / 2 - fw / 2, z: -c.d / 2 + land, dir: [0, 1], width: fw, y0: (n1 + 1) * riser, steps: n2, riser, tread: run, open: c.b('openRisers') });
      rails(c, { left: f1.left, right: f2.left });
    },
    plan: (c) => {
      const steps = c.n('steps');
      const fw = Math.min(c.n('tread'), (c.w - 0.1) / 2);
      const land = Math.min(1.1, c.d * 0.35);
      const n1 = Math.floor((steps - 1) / 2);
      return [box(c.w, c.d, 0), R(-c.w / 2, -c.d / 2, c.w, land), ...stepLines(-c.w / 2, -c.w / 2 + fw, c.d / 2, -c.d / 2 + land, n1), ...stepLines(c.w / 2 - fw, c.w / 2, -c.d / 2 + land, c.d / 2, steps - 1 - n1, false)];
    },
  },
  {
    id: 'stair-spiral-pole',
    name: 'Spiral staircase',
    category: 'Stairs',
    size: [1.8, 1.8, 3.0],
    parts: stairParts('#7d8288', '#7d8288'),
    params: [...stepParams(14, true), { key: 'sweep', label: 'Rotation', kind: 'range', min: 180, max: 450, step: 15, def: 330, suffix: '°' }, ...railParams('right', 'metal')],
    onParam: stairOnParam(false),
    build: (c) => {
      const steps = c.n('steps');
      const r = Math.min(c.w, c.d) / 2;
      const sweep = (c.n('sweep') * Math.PI) / 180;
      c.k.cyl(0.07, 0.07, c.h + 0.95, 0, 0, 0, c.mat('structure'), 14);
      const wedge = (sweep / steps) * 1.15;
      const rail: V3[] = [];
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * sweep;
        const y = ((i + 1) * c.h) / steps;
        const t = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.045, 18, 1, false, a, wedge), c.mat('tread'));
        t.position.y = y - 0.0225;
        c.k.add(t);
        const ba = a + wedge * 0.8;
        c.k.tube([Math.sin(ba) * (r - 0.04), y, Math.cos(ba) * (r - 0.04)], [Math.sin(ba) * (r - 0.04), y + 0.9, Math.cos(ba) * (r - 0.04)], 0.009, c.mat('metal'), 6);
        rail.push([Math.sin(ba) * (r - 0.04), y + 0.9, Math.cos(ba) * (r - 0.04)]);
      }
      if (c.s('rail') !== 'none' && rail.length > 2) c.k.pipe(rail, 0.02, c.s('railStyle') === 'wood' ? c.mat('tread') : c.mat('metal'));
    },
    plan: (c) => {
      const r = Math.min(c.w, c.d) / 2;
      const steps = c.n('steps');
      const sweep = (c.n('sweep') * Math.PI) / 180;
      const out: Sym[] = [C(0, 0, r), C(0, 0, 0.07)];
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * Math.min(sweep, Math.PI * 2);
        // 3D angle a around +y maps to plan (sin a, cos a)
        out.push(L([0, 0, Math.sin(a) * r, Math.cos(a) * r]));
      }
      return out;
    },
  },
  {
    id: 'stair-floating',
    name: 'Floating cantilever',
    category: 'Stairs',
    tags: 'wall mounted modern',
    size: [1.0, 4.0, 3.0],
    parts: [PT.custom('tread', 'Treads', 'wood-oak', '#b98a5c'), PT.custom('structure', 'Wall plate', 'painted', '#e8e6e1'), PT.metal('brushed-steel', '#b8bcc1', 'Railing'), PT.glass()],
    params: [{ key: 'steps', label: 'Step count', kind: 'int', min: 3, max: 30, def: 17 }, stepParams(17)[1], treadParam(1.0), { key: 'wallSide', label: 'Wall side', kind: 'select', def: 'left', options: opt(['left', 'Left'], ['right', 'Right']) }, ...railParams('right', 'glass')],
    onParam: stairOnParam(true),
    build: (c) => {
      const steps = c.n('steps');
      const riser = c.h / steps;
      const run = c.d / steps;
      const ws = c.s('wallSide') === 'right' ? 1 : -1;
      for (let i = 0; i < steps; i++) {
        c.k.box(c.w, 0.08, run + 0.01, 0, (i + 1) * riser - 0.08, c.d / 2 - run * (i + 0.5), c.mat('tread'));
      }
      const plate = c.k.box(0.02, 0.12, Math.hypot(c.d, c.h), ws * (c.w / 2 + 0.01), 0, 0, c.mat('structure'));
      plate.position.set(ws * (c.w / 2 + 0.01), c.h / 2 - 0.02, 0);
      plate.rotation.x = Math.atan2(c.h, c.d);
      const edge = (s: number): V3[] => [
        [s * (c.w / 2 - 0.03), riser, c.d / 2 - run / 2],
        [s * (c.w / 2 - 0.03), c.h, -c.d / 2 + run / 2],
      ];
      const side = c.s('rail');
      const style = c.s('railStyle');
      const m = style === 'wood' ? c.mat('tread') : c.mat('metal');
      for (const s of [-1, 1]) if (s !== ws && (side === 'both' || (side === 'left' && s < 0) || (side === 'right' && s > 0))) c.k.railing(edge(s), 0.9, style, m, c.mat('glass'));
    },
    plan: (c) => {
      const ws = c.s('wallSide') === 'right' ? 1 : -1;
      return [...straightPlan(c), L([ws * c.w / 2, -c.d / 2, ws * c.w / 2, c.d / 2])];
    },
  },
  {
    id: 'stair-helical',
    name: 'Curved / helical',
    category: 'Stairs',
    tags: 'sweeping grand curved',
    size: [3.0, 3.0, 3.0],
    parts: stairParts('#f2f0ec', '#f4f2ee'),
    params: [...stepParams(16), treadParam(1.1), { key: 'sweep', label: 'Sweep', kind: 'range', min: 90, max: 270, step: 15, def: 180, suffix: '°' }, ...railParams('both', 'glass')],
    onParam: stairOnParam(false),
    build: (c) => {
      const steps = c.n('steps');
      const R0 = Math.min(c.w, c.d) / 2;
      const fw = Math.min(c.n('tread'), R0 - 0.2);
      const ri = R0 - fw;
      const sweep = (c.n('sweep') * Math.PI) / 180;
      const da = sweep / steps;
      const inner: V3[] = [];
      const outer: V3[] = [];
      for (let i = 0; i < steps; i++) {
        const a = Math.PI / 2 + i * da;
        const y = ((i + 1) * c.h) / steps;
        const ring = new THREE.Mesh(new THREE.RingGeometry(ri, R0, 6, 1, a - Math.PI / 2, da * 1.02), c.mat('tread'));
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = y;
        c.k.add(ring);
        if (!c.b('openRisers')) {
          const blk = new THREE.Mesh(new THREE.CylinderGeometry(R0, R0, y, 12, 1, true, a, da * 1.02), c.mat('structure'));
          blk.position.y = y / 2;
          c.k.add(blk);
          const inn = new THREE.Mesh(new THREE.CylinderGeometry(ri, ri, y, 8, 1, true, a, da * 1.02), c.mat('structure'));
          inn.position.y = y / 2;
          (inn.material as THREE.Material).side = THREE.DoubleSide;
          c.k.add(inn);
        }
        const am = a + da / 2;
        inner.push([Math.sin(am) * (ri + 0.04), y, Math.cos(am) * (ri + 0.04)]);
        outer.push([Math.sin(am) * (R0 - 0.04), y, Math.cos(am) * (R0 - 0.04)]);
      }
      if (c.b('openRisers')) {
        for (const r of [ri + 0.02, R0 - 0.02]) c.k.pipe(inner.map((p, i) => [Math.sin(Math.PI / 2 + (i + 0.5) * da) * r, p[1] - 0.12, Math.cos(Math.PI / 2 + (i + 0.5) * da) * r] as V3), 0.04, c.mat('structure'));
      }
      rails(c, { left: inner, right: outer });
    },
    plan: (c) => {
      const steps = c.n('steps');
      const R0 = Math.min(c.w, c.d) / 2;
      const fw = Math.min(c.n('tread'), R0 - 0.2);
      const sweep = (c.n('sweep') * Math.PI) / 180;
      const out: Sym[] = [];
      // 3D angle a → plan point (sin a, cos a); start at a = 90°
      const ptsAt = (r: number) => {
        const pts: number[] = [];
        for (let i = 0; i <= 32; i++) {
          const a = Math.PI / 2 + (sweep * i) / 32;
          pts.push(Math.sin(a) * r, Math.cos(a) * r);
        }
        return pts;
      };
      out.push(L(ptsAt(R0)), L(ptsAt(R0 - fw)));
      for (let i = 0; i <= steps; i++) {
        const a = Math.PI / 2 + (sweep * i) / steps;
        out.push(L([Math.sin(a) * (R0 - fw), Math.cos(a) * (R0 - fw), Math.sin(a) * R0, Math.cos(a) * R0]));
      }
      return out;
    },
  },
  {
    id: 'stair-winder',
    name: 'Split / winder',
    category: 'Stairs',
    tags: 'winder bifurcated split',
    size: [2.0, 2.8, 3.0],
    parts: stairParts(),
    params: [...stepParams(16), treadParam(0.95), { key: 'mode', label: 'Layout', kind: 'select', def: 'winder', options: opt(['winder', 'Winder (L with turning treads)'], ['split', 'Split (one flight to two)']) }, ...railParams('left', 'metal')],
    onParam: stairOnParam(false),
    build: (c) => {
      const steps = c.n('steps');
      const riser = c.h / steps;
      const fw = Math.min(c.n('tread'), c.w / 2);
      const open = c.b('openRisers');
      if (c.s('mode') === 'split') {
        const n1 = Math.floor(steps * 0.5);
        const land = Math.min(1.1, c.d * 0.35);
        const run = (c.d - land) / n1;
        const f1 = flight(c, c.k, { x: 0, z: c.d / 2, dir: [0, -1], width: fw, y0: 0, steps: n1, riser, tread: run, open });
        landing(c, c.w, land, 0, -c.d / 2 + land / 2, (n1 + 1) * riser, open);
        const n2 = steps - n1 - 1;
        const side = (c.w - fw) / 2;
        for (const s of [-1, 1]) {
          const fl = flight(c, c.k, { x: s * (fw / 2 + side / 2), z: -c.d / 2 + land, dir: [0, 1], width: side - 0.04, y0: (n1 + 1) * riser, steps: n2, riser, tread: Math.min(run, (c.d - land) / n2), open });
          if (c.s('rail') !== 'none') c.k.railing(s < 0 ? fl.right : fl.left, 0.9, c.s('railStyle'), c.s('railStyle') === 'wood' ? c.mat('tread') : c.mat('metal'), c.mat('glass'));
        }
        rails(c, f1);
        return;
      }
      // winder: straight flight, three turning treads in the corner, then a short flight
      const nw = 3;
      const n1 = Math.max(1, Math.floor((steps - nw) * 0.6));
      const n2 = Math.max(1, steps - nw - n1);
      const x1 = -c.w / 2 + fw / 2;
      const run1 = (c.d - fw) / n1;
      const f1 = flight(c, c.k, { x: x1, z: c.d / 2, dir: [0, -1], width: fw, y0: 0, steps: n1, riser, tread: run1, open });
      const cx = -c.w / 2 + fw;
      const cz = -c.d / 2 + fw;
      for (let i = 0; i < nw; i++) {
        const y = (n1 + i + 1) * riser;
        const a0 = Math.PI + (i * Math.PI) / 2 / nw;
        const a1 = Math.PI + ((i + 1) * Math.PI) / 2 / nw;
        const far = (a: number): [number, number] => {
          const dx = Math.cos(a);
          const dz = Math.sin(a);
          const t = Math.min(fw / Math.max(1e-6, Math.abs(dx)), fw / Math.max(1e-6, Math.abs(dz)));
          return [cx + dx * t, cz + dz * t];
        };
        const pts: [number, number][] = [[cx, cz], far(a0)];
        if (a0 < Math.PI * 1.25 && a1 > Math.PI * 1.25) pts.push([cx - fw, cz - fw]);
        pts.push(far(a1));
        c.k.prism(pts, 0.04, y - 0.04, c.mat('tread'));
        if (!open) c.k.prism(pts, y - 0.04, 0, c.mat('structure'));
      }
      const run2 = (c.w - fw) / n2;
      const f2 = flight(c, c.k, { x: cx, z: cz - fw / 2, dir: [1, 0], width: fw, y0: (n1 + nw) * riser, steps: n2, riser, tread: run2, open });
      rails(c, { left: [...f1.left, ...f2.left], right: [...f1.right, ...f2.right] });
    },
    plan: (c) => {
      const steps = c.n('steps');
      const fw = Math.min(c.n('tread'), c.w / 2);
      if (c.s('mode') === 'split') {
        const land = Math.min(1.1, c.d * 0.35);
        const n1 = Math.floor(steps * 0.5);
        return [box(c.w, c.d, 0), R(-c.w / 2, -c.d / 2, c.w, land), ...stepLines(-fw / 2, fw / 2, c.d / 2, -c.d / 2 + land, n1), ...stepLines(-c.w / 2, -fw / 2, -c.d / 2 + land, c.d / 2, steps - n1 - 1, false), ...stepLines(fw / 2, c.w / 2, -c.d / 2 + land, c.d / 2, steps - n1 - 1, false)];
      }
      const n1 = Math.max(1, Math.floor((steps - 3) * 0.6));
      const cx = -c.w / 2 + fw;
      const cz = -c.d / 2 + fw;
      return [
        R(-c.w / 2, -c.d / 2, fw, c.d),
        R(cx, -c.d / 2, c.w - fw, fw),
        ...stepLines(-c.w / 2, cx, c.d / 2, cz, n1),
        L([cx, cz, -c.w / 2, cz - fw * 0.42]),
        L([cx, cz, cx - fw * 0.42, -c.d / 2]),
        L([cx, cz, cx, -c.d / 2]),
      ];
    },
  },
  {
    id: 'stair-open-riser',
    name: 'Open-riser modern',
    category: 'Stairs',
    tags: 'mono stringer steel',
    size: [1.0, 4.0, 3.0],
    parts: [PT.custom('tread', 'Treads', 'wood-walnut', '#6b4630'), PT.custom('structure', 'Stringer', 'matte-black', '#1d1e21'), PT.metal('matte-black', '#1d1e21', 'Railing'), PT.glass()],
    params: [{ key: 'steps', label: 'Step count', kind: 'int', min: 3, max: 30, def: 17 }, stepParams(17)[1], treadParam(1.0), { key: 'stringer', label: 'Stringer', kind: 'select', def: 'mono', options: opt(['mono', 'Central mono'], ['side', 'Twin side']) }, ...railParams('right', 'metal')],
    onParam: stairOnParam(true),
    build: (c) => {
      const steps = c.n('steps');
      rails(c, flight(c, c.k, { x: 0, z: c.d / 2, dir: [0, -1], width: c.w, y0: 0, steps, riser: c.h / steps, tread: c.d / steps, open: true, stringers: c.s('stringer') === 'side' ? 'side' : 'mono' }));
    },
    plan: (c) => [...straightPlan(c), L([0, -c.d / 2, 0, c.d / 2], false, { dash: true })],
  },
  {
    id: 'stair-loft-ladder',
    name: 'Attic / loft ladder',
    category: 'Stairs',
    tags: 'ship ladder steep mezzanine',
    size: [0.6, 1.3, 2.7],
    parts: [PT.custom('tread', 'Treads', 'wood-oak', '#c8a273'), PT.custom('structure', 'Rails', 'wood-oak', '#b88d5f'), PT.metal('matte-black', '#1d1e21', 'Handrails'), PT.glass()],
    params: [{ key: 'steps', label: 'Treads', kind: 'int', min: 4, max: 16, def: 11 }, { key: 'handrails', label: 'Handrails', kind: 'bool', def: true }, { key: 'hatch', label: 'Ceiling hatch frame', kind: 'bool', def: true }],
    build: (c) => {
      const n = c.n('steps');
      for (const s of [-1, 1]) c.k.bar([s * (c.w / 2 - 0.03), 0, c.d / 2], [s * (c.w / 2 - 0.03), c.h, -c.d / 2], 0.05, c.mat('structure'));
      for (let i = 1; i <= n; i++) {
        const t = i / (n + 1);
        const tr = c.k.box(c.w - 0.08, 0.03, 0.14, 0, c.h * t, c.d / 2 - c.d * t, c.mat('tread'));
        tr.rotation.x = 0;
      }
      if (c.b('handrails')) for (const s of [-1, 1]) c.k.tube([s * (c.w / 2 + 0.02), 0.85, c.d / 2], [s * (c.w / 2 + 0.02), c.h + 0.9, -c.d / 2], 0.015, c.mat('metal'));
      if (c.b('hatch')) {
        c.k.box(c.w + 0.2, 0.05, 0.06, 0, c.h, -c.d / 2 - 0.03, c.mat('structure'));
        c.k.box(c.w + 0.2, 0.05, 0.06, 0, c.h, -c.d / 2 + 1.0, c.mat('structure'));
      }
    },
    plan: (c) => [box(c.w, c.d, 0), ...stepLines(-c.w / 2 + 0.04, c.w / 2 - 0.04, c.d / 2, -c.d / 2, c.n('steps') + 1)],
  },
  {
    id: 'stair-porch',
    name: 'Exterior concrete / porch steps',
    category: 'Stairs',
    tags: 'outdoor entrance concrete',
    size: [1.8, 1.2, 0.6],
    parts: [PT.custom('tread', 'Treads', 'concrete', '#b5b1aa'), PT.custom('structure', 'Body', 'concrete', '#a9a59e'), PT.metal('matte-black', '#1d1e21', 'Railing'), PT.glass()],
    params: [{ key: 'steps', label: 'Step count', kind: 'int', min: 1, max: 8, def: 4 }, stepParams(4)[1], { key: 'cheeks', label: 'Side cheek walls', kind: 'bool', def: true }, ...railParams('none', 'metal')],
    onParam: stairOnParam(false),
    build: (c) => {
      const n = c.n('steps');
      const run = c.d / n;
      for (let i = 0; i < n; i++) {
        const y = ((i + 1) * c.h) / n;
        c.k.box(c.w, y - 0.03, run, 0, 0, c.d / 2 - run * (i + 0.5), c.mat('structure'));
        c.k.box(c.w + 0.02, 0.03, run + 0.03, 0, y - 0.03, c.d / 2 - run * (i + 0.5) + 0.015, c.mat('tread'));
      }
      if (c.b('cheeks')) for (const s of [-1, 1]) c.k.prism([[s * c.w / 2, c.d / 2], [s * (c.w / 2 + 0.15), c.d / 2], [s * (c.w / 2 + 0.15), -c.d / 2], [s * c.w / 2, -c.d / 2]], c.h + 0.05, 0, c.mat('structure'));
      const side = c.s('rail');
      const edge = (s: number): V3[] => [
        [s * (c.w / 2 - 0.05), c.h / n, c.d / 2 - run / 2],
        [s * (c.w / 2 - 0.05), c.h, -c.d / 2 + run / 2],
      ];
      rails(c, { left: side === 'left' || side === 'both' ? edge(-1) : undefined, right: side === 'right' || side === 'both' ? edge(1) : undefined });
    },
    plan: (c) => [box(c.w, c.d, 0), ...stepLines(-c.w / 2, c.w / 2, c.d / 2, -c.d / 2, c.n('steps'), false), ...(c.b('cheeks') ? [R(-c.w / 2 - 0.15, -c.d / 2, 0.15, c.d), R(c.w / 2, -c.d / 2, 0.15, c.d)] : [])],
  },
];

