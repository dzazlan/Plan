// Top-down plan symbols for catalog items, in item-local metres.
// The item is centred at (0, 0); width runs along x, depth along y, the front faces +y.

import type { Item } from '../core/types';
import { generatorFor, planCtx } from '../furniture/registry';

export type Sym =
  | { t: 'rect'; x: number; y: number; w: number; h: number; r?: number; fill?: string; dash?: boolean }
  | { t: 'circle'; x: number; y: number; r: number; fill?: string }
  | { t: 'ellipse'; x: number; y: number; rx: number; ry: number; fill?: string }
  | { t: 'line'; pts: number[]; closed?: boolean; fill?: string; dash?: boolean };

const R = (x: number, y: number, w: number, h: number, extra: Partial<Extract<Sym, { t: 'rect' }>> = {}): Sym => ({ t: 'rect', x, y, w, h, ...extra });
const C = (x: number, y: number, r: number, fill?: string): Sym => ({ t: 'circle', x, y, r, fill });

function chairsAround(w: number, d: number, n: number, round: boolean): Sym[] {
  const out: Sym[] = [];
  const cw = 0.42;
  if (round) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      out.push(R(Math.cos(a) * (w / 2 + 0.22) - cw / 2, Math.sin(a) * (d / 2 + 0.22) - cw / 2, cw, cw, { r: 0.06 }));
    }
    return out;
  }
  const perSide = Math.max(1, Math.floor((n - 2) / 2));
  for (let i = 0; i < perSide; i++) {
    const x = -w / 2 + ((i + 0.5) * w) / perSide - cw / 2;
    out.push(R(x, -d / 2 - 0.42, cw, 0.38, { r: 0.05 }));
    out.push(R(x, d / 2 + 0.04, cw, 0.38, { r: 0.05 }));
  }
  if (n > 2 * perSide) {
    out.push(R(-w / 2 - 0.42, -cw / 2, 0.38, cw, { r: 0.05 }));
    out.push(R(w / 2 + 0.04, -cw / 2, 0.38, cw, { r: 0.05 }));
  }
  return out;
}

export function planSymbol(id: string, w: number, d: number): Sym[] {
  const hw = w / 2;
  const hd = d / 2;
  const base = R(-hw, -hd, w, d, { r: Math.min(w, d) * 0.05 });
  switch (id) {
    case 'sofa-3':
    case 'office-sofa': {
      const back = d * 0.25;
      const arm = Math.min(0.2, w * 0.1);
      const seats = id === 'sofa-3' ? 3 : 2;
      const out: Sym[] = [base, R(-hw, -hd, w, back, { r: 0.05 }), R(-hw, -hd, arm, d, { r: 0.05 }), R(hw - arm, -hd, arm, d, { r: 0.05 })];
      const sw = (w - arm * 2) / seats;
      for (let i = 0; i < seats; i++) out.push(R(-hw + arm + i * sw + 0.02, -hd + back + 0.02, sw - 0.04, d - back - 0.06, { r: 0.05 }));
      return out;
    }
    case 'sofa-l':
      return [
        { t: 'line', pts: [-hw, -hd, hw, -hd, hw, hd, hw - 0.9, hd, hw - 0.9, -hd + 0.9, -hw, -hd + 0.9], closed: true },
        R(-hw, -hd, w, 0.22),
        R(hw - 0.22, -hd, 0.22, d),
      ];
    case 'armchair':
      return [base, R(-hw, -hd, w, d * 0.25, { r: 0.05 }), R(-hw, -hd, w * 0.18, d), R(hw - w * 0.18, -hd, w * 0.18, d)];
    case 'joali':
      return [base, { t: 'line', pts: [-hw, -hd, hw, hd, -hw, hd, hw, -hd], dash: true }];
    case 'bed-double':
    case 'bed-king':
    case 'bed-single': {
      const pillows = id === 'bed-single' ? 1 : 2;
      const out: Sym[] = [base, R(-hw, -hd, w, 0.08, { fill: '#8b6b4a' })];
      const pw = (w - 0.2) / pillows;
      for (let i = 0; i < pillows; i++) out.push(R(-hw + 0.1 + i * pw + 0.03, -hd + 0.15, pw - 0.06, 0.35, { r: 0.08, fill: '#ffffff' }));
      out.push(R(-hw + 0.03, -hd + 0.62, w - 0.06, d - 0.66, { r: 0.04 }));
      out.push({ t: 'line', pts: [-hw + 0.03, -hd + 0.75, hw - 0.03, -hd + 0.75] });
      return out;
    }
    case 'wardrobe':
    case 'storage-cabinet':
    case 'bookshelf':
      return [base, { t: 'line', pts: [0, -hd, 0, hd] }, { t: 'line', pts: [-hw, -hd, hw, hd], dash: true }];
    case 'dining-table-6':
      return [...chairsAround(w, d, 6, false), base];
    case 'conference-table':
      return [...chairsAround(w, d, 10, false), R(-hw, -hd, w, d, { r: Math.min(w, d) * 0.4 })];
    case 'meeting-table':
    case 'dining-table-4':
      return [...chairsAround(w, d, 4, true), { t: 'ellipse', x: 0, y: 0, rx: hw, ry: hd }];
    case 'outdoor-table':
      return [...chairsAround(w * 0.6, d * 0.6, 4, true), { t: 'ellipse', x: 0, y: 0, rx: hw * 0.55, ry: hd * 0.55 }];
    case 'dining-chair':
      return [base, R(-hw, -hd, w, d * 0.18)];
    case 'bar-stool':
    case 'side-table':
    case 'column-round':
    case 'planter':
      return [{ t: 'ellipse', x: 0, y: 0, rx: hw, ry: hd }];
    case 'ergo-chair':
      return [C(0, 0.04, Math.min(hw, hd) * 0.8), R(-hw * 0.7, -hd, w * 0.7 * 2, d * 0.22, { r: 0.06 }), R(-hw, -0.1, w * 0.12, 0.3), R(hw - w * 0.12, -0.1, w * 0.12, 0.3)];
    case 'toilet':
      return [R(-hw, -hd, w, d * 0.3, { r: 0.04 }), { t: 'ellipse', x: 0, y: hd * 0.25, rx: hw * 0.92, ry: hd * 0.68 }];
    case 'vanity':
    case 'sink-cabinet':
      return [base, { t: 'ellipse', x: 0, y: 0.04, rx: Math.min(0.24, hw * 0.6), ry: Math.min(0.17, hd * 0.6) }, C(0, -hd + 0.07, 0.025)];
    case 'bathtub':
      return [base, R(-hw + 0.08, -hd + 0.08, w - 0.16, d - 0.16, { r: Math.min(w, d) * 0.3 }), C(hw - 0.25, 0, 0.03)];
    case 'shower':
      return [base, { t: 'line', pts: [-hw, -hd, hw, hd] }, { t: 'line', pts: [hw, -hd, -hw, hd] }, C(0, 0, 0.05)];
    case 'stove':
      return [base, C(-w * 0.22, -d * 0.2, 0.09), C(w * 0.22, -d * 0.2, 0.09), C(-w * 0.22, d * 0.2, 0.09), C(w * 0.22, d * 0.2, 0.09)];
    case 'fridge':
    case 'washing-machine':
      return [base, R(-hw + 0.04, -hd + 0.04, w - 0.08, d - 0.08), ...(id === 'washing-machine' ? [C(0, 0, Math.min(hw, hd) * 0.6)] : [])];
    case 'kitchen-counter':
    case 'kitchen-island':
    case 'upper-cabinet':
    case 'dresser':
    case 'nightstand':
    case 'filing-cabinet':
      return [base, R(-hw + 0.03, hd - 0.08, w - 0.06, 0.05)];
    case 'tv-unit':
      return [base, R(-hw * 0.8, -0.05, w * 0.8 * 2, 0.06, { fill: '#111827' })];
    case 'coffee-table':
    case 'desk-home':
    case 'workstation':
    case 'standing-desk':
      return [base, R(-hw + 0.04, -hd + 0.04, w - 0.08, d - 0.08, { dash: true })];
    case 'workstation-pod':
      return [base, { t: 'line', pts: [0, -hd, 0, hd] }, { t: 'line', pts: [-hw, 0, hw, 0] }, C(-hw / 2, -hd - 0.35, 0.25), C(hw / 2, -hd - 0.35, 0.25), C(-hw / 2, hd + 0.35, 0.25), C(hw / 2, hd + 0.35, 0.25)];
    case 'reception-desk':
      return [{ t: 'line', pts: [-hw, -hd, hw, -hd, hw, hd, hw - 0.6, hd, hw - 0.6, -hd + 0.6, -hw, -hd + 0.6], closed: true }];
    case 'glass-partition':
    case 'acoustic-partition':
    case 'whiteboard':
      return [base];
    case 'rug':
      return [R(-hw, -hd, w, d, { dash: true }), R(-hw + 0.1, -hd + 0.1, w - 0.2, d - 0.2, { dash: true })];
    case 'sun-lounger':
      return [base, R(-hw + 0.03, -hd + 0.03, w - 0.06, d * 0.33)];
    case 'parasol':
      return [{ t: 'ellipse', x: 0, y: 0, rx: hw, ry: hd, fill: 'rgba(255,255,255,0.4)' }, C(0, 0, 0.04), { t: 'line', pts: [-hw, 0, hw, 0], dash: true }, { t: 'line', pts: [0, -hd, 0, hd], dash: true }];
    case 'hammock':
      return [{ t: 'ellipse', x: 0, y: 0, rx: hw * 0.75, ry: hd * 0.45 }, C(-hw + 0.08, 0, 0.08), C(hw - 0.08, 0, 0.08)];
    case 'pool':
      return [R(-hw, -hd, w, d, { r: 0.2, fill: 'rgba(56,170,210,0.55)' }), R(-hw + 0.15, -hd + 0.15, w - 0.3, d - 0.3, { r: 0.15 })];
    case 'stair-straight': {
      const out: Sym[] = [base];
      const steps = Math.max(4, Math.round(d / 0.28));
      for (let i = 1; i < steps; i++) out.push({ t: 'line', pts: [-hw, -hd + (i * d) / steps, hw, -hd + (i * d) / steps] });
      out.push({ t: 'line', pts: [0, hd - 0.15, 0, -hd + 0.3] }, { t: 'line', pts: [-0.12, -hd + 0.45, 0, -hd + 0.3, 0.12, -hd + 0.45] });
      return out;
    }
    case 'stair-l': {
      const fw = Math.min(1, w / 2);
      const out: Sym[] = [{ t: 'line', pts: [-hw, hd, -hw, -hd, hw, -hd, hw, -hd + fw, -hw + fw, -hd + fw, -hw + fw, hd], closed: true }];
      const n1 = Math.max(3, Math.round((d - fw) / 0.28));
      for (let i = 1; i <= n1; i++) {
        const y = hd - (i * (d - fw)) / n1;
        out.push({ t: 'line', pts: [-hw, y, -hw + fw, y] });
      }
      const n2 = Math.max(3, Math.round((w - fw) / 0.28));
      for (let i = 1; i < n2; i++) {
        const x = -hw + fw + (i * (w - fw)) / n2;
        out.push({ t: 'line', pts: [x, -hd, x, -hd + fw] });
      }
      return out;
    }
    case 'stair-spiral': {
      const out: Sym[] = [{ t: 'ellipse', x: 0, y: 0, rx: hw, ry: hd }, C(0, 0, 0.08)];
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        out.push({ t: 'line', pts: [0, 0, Math.cos(a) * hw, Math.sin(a) * hd] });
      }
      return out;
    }
    case 'column-square':
      return [R(-hw, -hd, w, d, { fill: '#9ca3af' }), { t: 'line', pts: [-hw, -hd, hw, hd] }, { t: 'line', pts: [hw, -hd, -hw, hd] }];
    case 'slab':
      return [R(-hw, -hd, w, d, { dash: true, fill: 'rgba(160,160,160,0.25)' })];
    case 'ceiling-light':
    case 'pendant-light':
    case 'spot-light':
    case 'floor-lamp':
    case 'garden-light':
      return [C(0, 0, Math.max(0.08, Math.min(hw, hd)), '#fde68a'), { t: 'line', pts: [-hw * 1.3, 0, hw * 1.3, 0] }, { t: 'line', pts: [0, -hd * 1.3, 0, hd * 1.3] }];
    case 'printer':
      return [base, R(-hw + 0.08, -hd + 0.05, w - 0.16, d * 0.35)];
    default:
      return [base, { t: 'line', pts: [-hw, -hd, hw, hd] }, { t: 'line', pts: [hw, -hd, -hw, hd] }];
  }
}

function mirrorSym(s: Sym): Sym {
  switch (s.t) {
    case 'rect':
      return { ...s, x: -(s.x + s.w) };
    case 'circle':
    case 'ellipse':
      return { ...s, x: -s.x };
    case 'line':
      return { ...s, pts: s.pts.map((v, i) => (i % 2 === 0 ? -v : v)) };
  }
}

/** Plan symbol for a placed item: the generator's own footprint when it has one, mirrored when flipped. */
export function itemSymbols(item: Pick<Item, 'catalogId' | 'width' | 'depth' | 'height' | 'customParams' | 'flipped'>): Sym[] {
  const g = generatorFor(item.catalogId);
  let syms: Sym[];
  try {
    syms = g ? g.plan(planCtx(g, item.width, item.depth, item.height, item.customParams)) : planSymbol(item.catalogId, item.width, item.depth);
  } catch {
    syms = planSymbol('', item.width, item.depth);
  }
  return item.flipped ? syms.map(mirrorSym) : syms;
}
