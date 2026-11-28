import type { Sym } from '../editor2d/symbols';
import type { HandleStyle, LegStyle, ArmStyle } from './kit';
import type { ParamDef, PartDef, FinishId } from './types';

// Shared parameter presets, part presets and plan-symbol helpers for the generators.

export const opt = (...pairs: [string, string][]) => pairs.map(([value, label]) => ({ value, label }));

export const P = {
  legs: (def: LegStyle = 'tapered', label = 'Leg style'): ParamDef => ({
    key: 'legs',
    label,
    kind: 'select',
    def,
    options: opt(['tapered', 'Tapered wood'], ['block', 'Block'], ['round', 'Round'], ['hairpin', 'Hairpin metal'], ['sled', 'Sled frame'], ['bun', 'Bun feet'], ['plinth', 'Plinth'], ['none', 'None (on floor)']),
  }),
  legH: (def = 0.12, max = 0.4): ParamDef => ({ key: 'legH', label: 'Leg height', kind: 'length', min: 0, max, def }),
  arms: (def: ArmStyle = 'track'): ParamDef => ({ key: 'arms', label: 'Armrest style', kind: 'select', def, options: opt(['track', 'Track (square)'], ['rolled', 'Rolled'], ['slope', 'Sloped'], ['none', 'Armless']) }),
  cushions: (def: number, max = 6, label = 'Seat cushions'): ParamDef => ({ key: 'cushions', label, kind: 'int', min: 1, max, def }),
  pillows: (def: number, max = 6): ParamDef => ({ key: 'pillows', label: 'Pillows', kind: 'int', min: 0, max, def }),
  side: (def = 'right', label = 'Chaise / return side'): ParamDef => ({ key: 'side', label, kind: 'select', def, options: opt(['left', 'Left'], ['right', 'Right']) }),
  handle: (def: HandleStyle = 'bar'): ParamDef => ({ key: 'handle', label: 'Handle style', kind: 'select', def, options: opt(['bar', 'Bar pull'], ['knob', 'Knob'], ['cup', 'Cup pull'], ['edge', 'Edge profile'], ['none', 'Push to open']) }),
  doors: (def: number, min = 1, max = 6): ParamDef => ({ key: 'doors', label: 'Doors', kind: 'int', min, max, def }),
  drawers: (def: number, min = 1, max = 8): ParamDef => ({ key: 'drawers', label: 'Drawers', kind: 'int', min, max, def }),
  open: (label = 'Open preview'): ParamDef => ({ key: 'open', label, kind: 'bool', def: false }),
  shelves: (def: number, max = 8): ParamDef => ({ key: 'shelves', label: 'Shelves', kind: 'int', min: 0, max, def }),
  lightOn: (def = true): ParamDef => ({ key: 'on', label: 'Light on', kind: 'bool', def }),
  brightness: (def = 1): ParamDef => ({ key: 'brightness', label: 'Brightness', kind: 'range', min: 0.1, max: 2, step: 0.05, def }),
  kelvin: (def = 3000): ParamDef => ({ key: 'kelvin', label: 'Warmth', kind: 'range', min: 2700, max: 6500, step: 100, def, suffix: 'K' }),
  screenSize: (def = '55'): ParamDef => ({ key: 'screen', label: 'Screen size', kind: 'select', def, options: opt(['43', '43"'], ['55', '55"'], ['65', '65"'], ['75', '75"'], ['85', '85"']) }),
  screenState: (def = 'off'): ParamDef => ({ key: 'state', label: 'Screen', kind: 'select', def, options: opt(['off', 'Off'], ['art', 'Ambient art'], ['bright', 'Bright display']) }),
};

export const lightParams = (kelvin = 3000) => [P.lightOn(), P.brightness(), P.kelvin(kelvin)];

/** TV panel sizes (16:9) by diagonal in inches, metres. */
export function tvDims(inches: number): { w: number; h: number } {
  const diag = inches * 0.0254;
  return { w: (diag * 16) / Math.hypot(16, 9), h: (diag * 9) / Math.hypot(16, 9) };
}

const part = (key: string, label: string, finish: FinishId, color: string, finishes?: FinishId[]): PartDef => ({ key, label, finish, color, finishes });
export const PT = {
  fabric: (color = '#8a96a3', label = 'Upholstery') => part('fabric', label, 'fabric', color),
  cushion: (color = '#a3adb8') => part('cushion', 'Cushions', 'fabric', color),
  pillow: (color = '#e9e2d4') => part('pillow', 'Pillows / throws', 'fabric', color),
  frame: (finish: FinishId = 'wood-walnut', color = '#6b4630', label = 'Frame') => part('frame', label, finish, color),
  legs: (finish: FinishId = 'wood-walnut', color = '#5a3a26') => part('legs', 'Legs', finish, color),
  top: (finish: FinishId = 'wood-oak', color = '#c49a6c', label = 'Top') => part('top', label, finish, color),
  body: (finish: FinishId = 'painted', color = '#f1f1ef', label = 'Body') => part('body', label, finish, color),
  front: (finish: FinishId = 'painted', color = '#f1f1ef', label = 'Doors / fronts') => part('front', label, finish, color),
  handle: (finish: FinishId = 'brushed-steel', color = '#b8bcc1') => part('handle', 'Handles', finish, color),
  metal: (finish: FinishId = 'brushed-steel', color = '#b8bcc1', label = 'Metal') => part('metal', label, finish, color),
  glass: (finish: FinishId = 'glass-clear', color = '#d8eef4', label = 'Glass') => part('glass', label, finish, color),
  ceramic: (color = '#fbfbfa', label = 'Ceramic') => part('ceramic', label, 'ceramic', color),
  mattress: (color = '#f6f4ef') => part('mattress', 'Mattress', 'fabric', color),
  bedding: (color = '#c9d6df') => part('bedding', 'Bedding', 'fabric', color),
  stone: (finish: FinishId = 'marble', color = '#f2f0ec', label = 'Worktop') => part('stone', label, finish, color),
  shade: (color = '#f3ead8', label = 'Shade') => part('shade', label, 'fabric', color),
  custom: part,
};

// ---------------------------------------------------------------------------
// Plan symbol helpers (item-local metres, front faces +y)

export const R = (x: number, y: number, w: number, h: number, extra: Partial<Extract<Sym, { t: 'rect' }>> = {}): Sym => ({ t: 'rect', x, y, w, h, ...extra });
export const C = (x: number, y: number, r: number, fill?: string): Sym => ({ t: 'circle', x, y, r, fill });
export const E = (x: number, y: number, rx: number, ry: number, fill?: string): Sym => ({ t: 'ellipse', x, y, rx, ry, fill });
export const L = (pts: number[], closed = false, extra: { dash?: boolean; fill?: string } = {}): Sym => ({ t: 'line', pts, closed, ...extra });
export const box = (w: number, d: number, r = 0.03): Sym => R(-w / 2, -d / 2, w, d, { r });

/** Arc polyline points (centre cx, cy), angles in radians, y down. */
export function arcPts(cx: number, cy: number, r: number, a0: number, a1: number, n = 16): number[] {
  const out: number[] = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    out.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  return out;
}

/** Step lines across a run (for stair plans), plus the walking arrow. */
export function stepLines(x0: number, x1: number, y0: number, y1: number, n: number, arrow = true): Sym[] {
  const out: Sym[] = [];
  for (let i = 0; i <= n; i++) {
    const y = y0 + ((y1 - y0) * i) / n;
    out.push(L([x0, y, x1, y]));
  }
  if (arrow) {
    const cx = (x0 + x1) / 2;
    out.push(L([cx, y0 - (y0 - y1) * 0.05, cx, y1 + (y0 - y1) * 0.12]));
    const ay = y1 + (y0 - y1) * 0.12;
    const s = Math.sign(y0 - y1) * 0.12;
    out.push(L([cx - 0.08, ay + s, cx, ay, cx + 0.08, ay + s]));
  }
  return out;
}
