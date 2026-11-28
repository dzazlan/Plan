import type { ArmStyle, Kit, LegStyle } from '../kit';
import type { GenCtx, Generator, PlanCtx } from '../types';
import type { Sym } from '../../editor2d/symbols';
import { P, PT, R, L, box } from '../common';

type Arms = 'both' | 'left' | 'right' | 'none';

interface Block {
  w: number;
  d: number;
  x?: number;
  z?: number;
  arms: Arms;
  seats: number;
  back?: boolean;
  pillows?: number;
  tufted?: boolean;
  backH?: number;
}

/** Upholstered seating block: base, back, arms, seat and back cushions, pillows. */
export function sofaBlock(c: GenCtx, k: Kit, o: Block) {
  const legStyle = c.s('legs') as LegStyle;
  const legH = legStyle === 'none' ? 0 : Math.min(c.n('legH'), 0.35);
  const armStyle = (c.s('arms') || 'track') as ArmStyle;
  const fab = c.mat('fabric');
  const cush = c.mat('cushion');
  const g = k.sub(o.x ?? 0, 0, o.z ?? 0);
  const { w, d } = o;
  const h = o.backH ?? c.h;
  const seatTop = Math.max(legH + 0.24, Math.min(0.46, h * 0.55));
  g.legs(legStyle, w, d, legH, c.mat('legs'), 0.07, 0.05);
  g.soft(w, Math.max(0.08, seatTop - legH - 0.13), d, 0, legH, 0, fab, 0.03);
  const backT = o.back === false ? 0 : Math.min(0.22, d * 0.24);
  if (backT) {
    g.soft(w, h - legH, backT, 0, legH, -d / 2 + backT / 2, fab, 0.04);
    if (o.tufted) {
      const rows = 2;
      const cols = Math.max(3, Math.round(w / 0.18));
      for (let r = 0; r < rows; r++)
        for (let i = 0; i < cols; i++) g.sphere(0.012, -w / 2 + 0.12 + ((w - 0.24) * (i + (r % 2) * 0.5)) / cols, seatTop + 0.1 + r * 0.14, -d / 2 + backT + 0.003, fab);
    }
  }
  const armW = armStyle === 'none' || o.arms === 'none' ? 0 : armStyle === 'rolled' ? 0.2 : 0.16;
  const armH = Math.min(h - legH, seatTop - legH + 0.2);
  const sides: number[] = o.arms === 'both' ? [-1, 1] : o.arms === 'left' ? [-1] : o.arms === 'right' ? [1] : [];
  if (armW)
    for (const s of sides) {
      const x = s * (w / 2 - armW / 2);
      if (armStyle === 'rolled') {
        g.soft(armW * 0.8, armH - armW * 0.4, d, x - s * armW * 0.1, legH, 0, fab, 0.03);
        const roll = g.cyl(armW * 0.55, armW * 0.55, d, x, legH + armH - armW * 0.55 - d / 2, 0, fab, 18);
        roll.rotation.x = Math.PI / 2;
        roll.position.y = legH + armH - armW * 0.55;
      } else if (armStyle === 'slope') {
        g.soft(armW, armH, d * 0.6, x, legH, -d * 0.2, fab, 0.03);
        g.soft(armW, armH * 0.72, d * 0.42, x, legH, d * 0.29, fab, 0.03);
      } else g.soft(armW, armH, d, x, legH, 0, fab, 0.03);
    }
  const left = sides.includes(-1) ? armW : 0;
  const right = sides.includes(1) ? armW : 0;
  const iw = w - left - right;
  const n = Math.max(1, o.seats);
  const sw = iw / n;
  const seatD = d - backT - 0.02;
  for (let i = 0; i < n; i++) {
    const cx = -w / 2 + left + sw * (i + 0.5);
    g.soft(sw - 0.012, 0.14, seatD, cx, seatTop - 0.14, -d / 2 + backT + seatD / 2 + 0.01, cush, 0.05);
    if (backT && !o.tufted) {
      const bc = g.soft(sw - 0.03, Math.max(0.15, (h - seatTop) * 0.82), 0.16, cx, seatTop - 0.02, -d / 2 + backT + 0.07, cush, 0.06);
      bc.rotation.x = -0.12;
    }
  }
  const pillows = o.pillows ?? 0;
  for (let i = 0; i < pillows; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const slot = Math.floor(i / 2);
    const px = side * (iw / 2 - 0.25 - slot * 0.3) + (left - right) / 2;
    const p = g.soft(0.42, 0.4, 0.12, px, seatTop, -d / 2 + backT + 0.2 + slot * 0.03, c.mat('pillow'), 0.05);
    p.rotation.set(-0.25, side * 0.25, side * 0.1);
  }
}

const sofaParts = (fabric = '#8a96a3', cushion = '#9aa5b1') => [PT.fabric(fabric), PT.cushion(cushion), PT.pillow(), PT.legs()];

function seatsPlan(w: number, d: number, n: number, arms: Arms, back = 0.22): Sym[] {
  const a = arms === 'none' ? 0 : 0.16;
  const l = arms === 'both' || arms === 'left' ? a : 0;
  const r = arms === 'both' || arms === 'right' ? a : 0;
  const out: Sym[] = [box(w, d, 0.05), R(-w / 2, -d / 2, w, back, { r: 0.04 })];
  if (l) out.push(R(-w / 2, -d / 2, l, d, { r: 0.04 }));
  if (r) out.push(R(w / 2 - r, -d / 2, r, d, { r: 0.04 }));
  const sw = (w - l - r) / n;
  for (let i = 0; i < n; i++) out.push(R(-w / 2 + l + sw * i + 0.02, -d / 2 + back + 0.02, sw - 0.04, d - back - 0.05, { r: 0.05 }));
  return out;
}

const armsOf = (c: PlanCtx): Arms => (c.s('arms') === 'none' ? 'none' : 'both');

const simple = (id: string, name: string, size: [number, number, number], seats: number, extra: Partial<Generator> = {}): Generator => ({
  id,
  name,
  category: 'Sofas',
  size,
  parts: sofaParts(),
  params: [P.cushions(seats), P.arms(), P.legs('tapered'), P.legH(0.12), P.pillows(2)],
  build: (c) => sofaBlock(c, c.k, { w: c.w, d: c.d, arms: 'both', seats: c.n('cushions'), pillows: c.n('pillows') }),
  plan: (c) => seatsPlan(c.w, c.d, c.n('cushions'), armsOf(c)),
  ...extra,
});

export const SOFAS: Generator[] = [
  simple('sofa-loveseat', '2-seater loveseat', [1.55, 0.9, 0.84], 2, { tags: 'couch two seat' }),
  simple('sofa-classic-3', '3-seater classic', [2.15, 0.92, 0.86], 3, { tags: 'couch three seat' }),
  {
    id: 'sofa-sectional-l',
    name: 'L-shaped sectional',
    category: 'Sofas',
    tags: 'corner couch chaise left right',
    size: [2.8, 1.75, 0.85],
    parts: sofaParts('#8d8170', '#9b8f7e'),
    params: [P.side('right'), P.cushions(3), P.arms(), P.legs('block'), P.legH(0.08), P.pillows(3)],
    build: (c) => {
      const s = c.s('side') === 'left' ? -1 : 1;
      const d0 = Math.min(0.95, c.d * 0.6);
      const cw = Math.min(1, c.w * 0.4);
      sofaBlock(c, c.k, { w: c.w, d: d0, z: -c.d / 2 + d0 / 2, arms: s > 0 ? 'left' : 'right', seats: c.n('cushions'), pillows: c.n('pillows') });
      sofaBlock(c, c.k, { w: cw, d: c.d - d0, x: s * (c.w / 2 - cw / 2), z: -c.d / 2 + d0 + (c.d - d0) / 2, arms: s > 0 ? 'right' : 'left', seats: 1, back: false });
    },
    plan: (c) => {
      const s = c.s('side') === 'left' ? -1 : 1;
      const d0 = Math.min(0.95, c.d * 0.6);
      const cw = Math.min(1, c.w * 0.4);
      const hw = c.w / 2;
      const hd = c.d / 2;
      const pts = s > 0 ? [-hw, -hd, hw, -hd, hw, hd, hw - cw, hd, hw - cw, -hd + d0, -hw, -hd + d0] : [hw, -hd, -hw, -hd, -hw, hd, -hw + cw, hd, -hw + cw, -hd + d0, hw, -hd + d0];
      return [L(pts, true), R(-hw, -hd, c.w, 0.22), s > 0 ? R(hw - 0.16, -hd, 0.16, c.d) : R(-hw, -hd, 0.16, c.d), L([s * (hw - cw), -hd + d0, s * hw, -hd + d0], false, { dash: true })];
    },
  },
  {
    id: 'sofa-u-modular',
    name: 'U-shaped modular',
    category: 'Sofas',
    tags: 'sectional modular corner',
    size: [3.3, 2.3, 0.82],
    parts: sofaParts('#5f6b73', '#6f7b84'),
    params: [P.cushions(3), P.arms('track'), P.legs('plinth'), P.legH(0.06), P.pillows(4)],
    build: (c) => {
      const d0 = Math.min(0.95, c.d * 0.45);
      const cw = Math.min(0.95, c.w * 0.3);
      sofaBlock(c, c.k, { w: c.w, d: d0, z: -c.d / 2 + d0 / 2, arms: 'none', seats: c.n('cushions'), pillows: c.n('pillows') });
      for (const s of [-1, 1]) {
        const k2 = c.k.sub(s * (c.w / 2 - cw / 2), 0, -c.d / 2 + d0 + (c.d - d0) / 2, -s * Math.PI / 2);
        sofaBlock(c, k2, { w: c.d - d0, d: cw, arms: s < 0 ? 'left' : 'right', seats: 1 });
      }
    },
    plan: (c) => {
      const d0 = Math.min(0.95, c.d * 0.45);
      const cw = Math.min(0.95, c.w * 0.3);
      const hw = c.w / 2;
      const hd = c.d / 2;
      return [L([-hw, -hd, hw, -hd, hw, hd, hw - cw, hd, hw - cw, -hd + d0, -hw + cw, -hd + d0, -hw + cw, hd, -hw, hd], true), R(-hw, -hd, c.w, 0.22), R(-hw, -hd, 0.22, c.d), R(hw - 0.22, -hd, 0.22, c.d)];
    },
  },
  {
    id: 'sofa-chesterfield',
    name: 'Chesterfield tufted',
    category: 'Sofas',
    tags: 'leather classic button',
    size: [2.1, 0.95, 0.78],
    parts: [PT.custom('fabric', 'Upholstery', 'leather', '#6e3b22'), PT.custom('cushion', 'Seat cushions', 'leather', '#6e3b22'), PT.pillow('#c9a66b'), PT.legs('wood-walnut', '#3d2617')],
    params: [P.cushions(3), P.arms('rolled'), P.legs('bun'), P.legH(0.07), P.pillows(0)],
    build: (c) => sofaBlock(c, c.k, { w: c.w, d: c.d, arms: 'both', seats: c.n('cushions'), tufted: true, pillows: c.n('pillows') }),
    plan: (c) => seatsPlan(c.w, c.d, c.n('cushions'), armsOf(c), 0.2),
  },
  {
    id: 'sofa-sleeper',
    name: 'Sleeper sofa bed',
    category: 'Sofas',
    tags: 'sofa bed guest pull out',
    size: [2.0, 0.95, 0.88],
    parts: [...sofaParts('#7a8a7c', '#879788'), PT.mattress(), PT.bedding('#e4ddd0')],
    params: [{ key: 'bed', label: 'Open as bed', kind: 'bool', def: false }, P.cushions(3), P.arms('track'), P.legs('block'), P.legH(0.08), P.pillows(2)],
    build: (c) => {
      if (c.b('bed')) {
        sofaBlock(c, c.k, { w: c.w, d: c.d * 0.45, z: -c.d / 2 + c.d * 0.225, arms: 'both', seats: c.n('cushions'), back: true });
        const mw = c.w - 0.36;
        const len = 1.9;
        c.k.soft(mw, 0.14, len, 0, 0.3, -c.d / 2 + c.d * 0.35 + len / 2, c.mat('mattress'), 0.04);
        c.k.soft(mw + 0.02, 0.03, len * 0.6, 0, 0.44, -c.d / 2 + c.d * 0.35 + len * 0.65, c.mat('bedding'), 0.01);
        c.k.box(0.03, 0.3, 0.03, -mw / 2, 0, -c.d / 2 + c.d * 0.35 + len - 0.05, c.mat('legs'));
        c.k.box(0.03, 0.3, 0.03, mw / 2, 0, -c.d / 2 + c.d * 0.35 + len - 0.05, c.mat('legs'));
      } else sofaBlock(c, c.k, { w: c.w, d: c.d, arms: 'both', seats: c.n('cushions'), pillows: c.n('pillows') });
    },
    plan: (c) => {
      const out = seatsPlan(c.w, c.d, c.n('cushions'), armsOf(c));
      if (c.b('bed')) out.push(R(-(c.w - 0.36) / 2, -c.d / 2 + c.d * 0.35, c.w - 0.36, 1.9, { dash: true }));
      return out;
    },
  },
  {
    id: 'sofa-curved',
    name: 'Curved modern sofa',
    category: 'Sofas',
    tags: 'round arc boucle',
    size: [2.6, 1.15, 0.78],
    parts: [PT.custom('fabric', 'Upholstery', 'boucle', '#ece6da'), PT.custom('cushion', 'Seat', 'boucle', '#e6dfd2'), PT.pillow('#b88a5a'), PT.legs('matte-black', '#1d1e21')],
    params: [P.cushions(3), P.legs('plinth'), P.legH(0.05), P.pillows(2)],
    build: (c) => {
      const { outer, inner } = curvedOutline(c.w, c.d, 0);
      const legH = c.s('legs') === 'none' ? 0 : c.n('legH');
      if (legH) c.k.prism(curvedBand(c.w, c.d, 0.1, 0.9), legH, 0, c.mat('legs'));
      c.k.prism([...outer, ...inner.slice().reverse()], 0.42 - legH, legH, c.mat('fabric'), 0.02);
      c.k.prism(curvedBand(c.w, c.d, 0, 0.22), c.h - legH, legH, c.mat('fabric'), 0.03);
      const n = c.n('cushions');
      for (let i = 0; i < n; i++) {
        const t0 = i / n + 0.01;
        const t1 = (i + 1) / n - 0.01;
        c.k.prism(curvedBand(c.w, c.d, 0.22, 0.98, t0, t1), 0.13, 0.42, c.mat('cushion'), 0.025);
      }
      for (let i = 0; i < c.n('pillows'); i++) {
        const t = (i + 0.5) / Math.max(1, c.n('pillows'));
        const p = curvePoint(c.w, c.d, t, 0.3);
        const pw = c.k.soft(0.4, 0.38, 0.12, p[0], 0.55, p[1], c.mat('pillow'), 0.05);
        pw.rotation.set(-0.2, -p[2], 0);
      }
    },
    plan: (c) => {
      const { outer, inner } = curvedOutline(c.w, c.d, 0);
      const back = curvedBand(c.w, c.d, 0, 0.22);
      return [L([...outer, ...inner.slice().reverse()].flat(), true), L(back.flat(), true)];
    },
  },
  {
    id: 'sofa-recliner',
    name: 'Recliner sofa',
    category: 'Sofas',
    tags: 'reclining power home theatre',
    size: [2.2, 1.0, 1.02],
    parts: [PT.custom('fabric', 'Upholstery', 'leather', '#3b3b3f'), PT.custom('cushion', 'Seats', 'leather', '#434348'), PT.pillow(), PT.legs('matte-black', '#1d1e21')],
    params: [{ key: 'seats', label: 'Seats', kind: 'int', min: 1, max: 4, def: 3 }, { key: 'reclined', label: 'Reclined', kind: 'bool', def: false }],
    onParam: (item, key, p) => {
      if (key === 'seats') item.width = p.n('seats') * 0.62 + 0.36;
    },
    build: (c) => {
      const n = c.n('seats');
      const arm = 0.18;
      const sw = (c.w - arm * 2) / n;
      const fab = c.mat('fabric');
      const cush = c.mat('cushion');
      const rec = c.b('reclined');
      c.k.box(c.w - 0.06, 0.05, c.d - 0.1, 0, 0, 0, c.mat('legs'));
      for (const s of [-1, 1]) c.k.soft(arm, 0.62, c.d, s * (c.w / 2 - arm / 2), 0.04, 0, fab, 0.05);
      for (let i = 0; i < n; i++) {
        const cx = -c.w / 2 + arm + sw * (i + 0.5);
        const g = c.k.sub(cx, 0, 0);
        g.soft(sw - 0.02, 0.36, c.d - 0.25, 0, 0.05, 0.08, fab, 0.04);
        g.soft(sw - 0.04, 0.14, c.d - 0.32, 0, 0.41, 0.1, cush, 0.05);
        const back = g.sub(0, 0.45, -c.d / 2 + 0.16);
        back.soft(sw - 0.03, c.h - 0.45, 0.22, 0, 0, 0, fab, 0.06);
        back.soft(sw - 0.12, 0.22, 0.1, 0, c.h - 0.72, 0.13, cush, 0.04);
        back.g.rotation.x = rec ? -0.55 : -0.08;
        if (rec) {
          const foot = g.sub(0, 0.3, c.d / 2 - 0.05);
          foot.soft(sw - 0.06, 0.1, 0.45, 0, 0, 0.22, cush, 0.04);
          foot.g.rotation.x = -0.2;
        }
        if (i < n - 1) g.box(0.04, 0.02, c.d - 0.3, sw / 2, 0.6, 0.05, c.mat('legs'));
      }
    },
    plan: (c) => {
      const n = c.n('seats');
      const arm = 0.18;
      const sw = (c.w - arm * 2) / n;
      const out: Sym[] = [box(c.w, c.d, 0.06), R(-c.w / 2, -c.d / 2, arm, c.d), R(c.w / 2 - arm, -c.d / 2, arm, c.d)];
      for (let i = 0; i < n; i++) {
        out.push(R(-c.w / 2 + arm + sw * i + 0.02, -c.d / 2 + 0.24, sw - 0.04, c.d - 0.3, { r: 0.05 }));
        if (c.b('reclined')) out.push(R(-c.w / 2 + arm + sw * i + 0.05, c.d / 2, sw - 0.1, 0.5, { dash: true }));
      }
      return out;
    },
  },
  {
    id: 'sofa-chaise',
    name: 'Daybed / chaise lounge',
    category: 'Sofas',
    tags: 'chaise longue recliner',
    size: [1.75, 0.75, 0.82],
    parts: [PT.fabric('#b56f5a'), PT.cushion('#bf7c66'), PT.pillow('#efe6d5'), PT.legs()],
    params: [P.side('left', 'Backrest end'), P.legs('tapered'), P.legH(0.15), P.pillows(1)],
    build: (c) => {
      const s = c.s('side') === 'right' ? 1 : -1;
      const legH = c.s('legs') === 'none' ? 0 : c.n('legH');
      c.k.legs(c.s('legs') as LegStyle, c.w, c.d, legH, c.mat('legs'), 0.07, 0.045);
      c.k.soft(c.w, 0.2, c.d, 0, legH, 0, c.mat('fabric'), 0.03);
      c.k.soft(c.w - 0.04, 0.1, c.d - 0.04, 0, legH + 0.2, 0, c.mat('cushion'), 0.05);
      const back = c.k.sub(s * (c.w / 2 - 0.25), legH + 0.22, 0);
      const br = back.soft(0.14, Math.max(0.3, c.h - legH - 0.2), c.d, 0, 0, 0, c.mat('fabric'), 0.05);
      br.position.x = s * 0.18;
      back.g.rotation.z = -s * 0.45;
      if (c.n('pillows') > 0) {
        const p = c.k.cyl(0.09, 0.09, c.d * 0.9, s * (c.w / 2 - 0.45), legH + 0.38, 0, c.mat('pillow'), 16);
        p.rotation.x = Math.PI / 2;
        p.position.y = legH + 0.39;
      }
    },
    plan: (c) => {
      const s = c.s('side') === 'right' ? 1 : -1;
      return [box(c.w, c.d, 0.06), R(s > 0 ? c.w / 2 - 0.45 : -c.w / 2, -c.d / 2, 0.45, c.d, { r: 0.05 }), R(-c.w / 2 + 0.03, -c.d / 2 + 0.03, c.w - 0.06, c.d - 0.06, { r: 0.05 })];
    },
  },
  {
    id: 'sofa-majlis',
    name: 'Floor / majlis low seating',
    category: 'Sofas',
    tags: 'arabic floor cushion low',
    size: [3.0, 0.82, 0.62],
    parts: [PT.custom('fabric', 'Mattress', 'fabric', '#8c2f39'), PT.custom('cushion', 'Back cushions', 'velvet', '#a83a45'), PT.pillow('#d4a24c'), PT.custom('legs', 'Base platform', 'wood-teak', '#9a6a3e')],
    params: [P.cushions(4, 8, 'Back cushions'), { key: 'platform', label: 'Wooden platform', kind: 'bool', def: false }, { key: 'bolsters', label: 'Arm bolsters', kind: 'bool', def: true }],
    build: (c) => {
      const base = c.b('platform') ? 0.1 : 0;
      if (base) c.k.box(c.w, base, c.d, 0, 0, 0, c.mat('legs'));
      c.k.soft(c.w, 0.14, c.d, 0, base, 0, c.mat('fabric'), 0.04);
      const n = c.n('cushions');
      const cw = c.w / n;
      for (let i = 0; i < n; i++) {
        const b = c.k.soft(cw - 0.03, Math.max(0.3, c.h - base - 0.14), 0.18, -c.w / 2 + cw * (i + 0.5), base + 0.12, -c.d / 2 + 0.1, c.mat('cushion'), 0.07);
        b.rotation.x = -0.15;
      }
      if (c.b('bolsters'))
        for (const s of [-1, 1]) {
          const bo = c.k.cyl(0.11, 0.11, c.d - 0.22, s * (c.w / 2 - 0.12), base + 0.25, 0.08, c.mat('pillow'), 18);
          bo.rotation.x = Math.PI / 2;
          bo.position.set(s * (c.w / 2 - 0.12), base + 0.25, 0.08);
        }
    },
    plan: (c) => {
      const n = c.n('cushions');
      const cw = c.w / n;
      const out: Sym[] = [box(c.w, c.d, 0.05)];
      for (let i = 0; i < n; i++) out.push(R(-c.w / 2 + cw * i + 0.02, -c.d / 2 + 0.02, cw - 0.04, 0.2, { r: 0.06 }));
      return out;
    },
  },
];

// ----- curved sofa geometry (plan points in x, z)

function curveParams(w: number, d: number) {
  // circle through the two front corners and the back centre
  const half = w / 2;
  const R0 = (half * half + d * d) / (2 * d);
  const cz = -d / 2 + R0;
  const span = Math.asin(Math.min(1, half / R0));
  return { R0, cz, span };
}

function curvePoint(w: number, d: number, t: number, inset: number): [number, number, number] {
  const { R0, cz, span } = curveParams(w, d);
  const a = -span + 2 * span * t;
  const r = R0 - inset;
  return [Math.sin(a) * r, cz - Math.cos(a) * r, a];
}

function curvedBand(w: number, d: number, i0: number, i1: number, t0 = 0, t1 = 1): [number, number][] {
  const depth = Math.min(0.95, d * 0.85);
  const a: [number, number][] = [];
  const b: [number, number][] = [];
  const n = 24;
  for (let i = 0; i <= n; i++) {
    const t = t0 + ((t1 - t0) * i) / n;
    const p = curvePoint(w, d, t, i0 * depth);
    const q = curvePoint(w, d, t, i1 * depth);
    a.push([p[0], p[1]]);
    b.push([q[0], q[1]]);
  }
  return [...a, ...b.reverse()];
}

function curvedOutline(w: number, d: number, inset: number) {
  const depth = Math.min(0.95, d * 0.85);
  const outer: [number, number][] = [];
  const inner: [number, number][] = [];
  for (let i = 0; i <= 24; i++) {
    const p = curvePoint(w, d, i / 24, inset);
    const q = curvePoint(w, d, i / 24, depth);
    outer.push([p[0], p[1]]);
    inner.push([q[0], q[1]]);
  }
  return { outer, inner };
}
