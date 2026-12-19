import type { Generator } from '../types';
import { PT, box, R, C } from '../common';

type Kind =
  | 'lounger'
  | 'couch'
  | 'cabinet'
  | 'desk'
  | 'cabana'
  | 'canopy'
  | 'crib'
  | 'pedestal'
  | 'swing'
  | 'stool';
const pieces: [string, string, Kind, number, number, number, string][] = [
  ['sunbed', 'Teak pool lounger', 'lounger', 0.78, 2.05, 0.78, '#e7c894'],
  ['double-sunbed', 'Double sunbed', 'lounger', 1.55, 2.12, 0.85, '#448b85'],
  ['reading', 'Slatted reading chair', 'couch', 0.88, 0.88, 0.91, '#bb6844'],
  ['loveseat', 'Garden loveseat', 'couch', 1.56, 0.85, 0.88, '#7b9884'],
  ['veranda', 'Veranda sofa', 'couch', 2.23, 0.9, 0.9, '#dacbaf'],
  ['buffet', 'Fluted dining buffet', 'cabinet', 1.9, 0.48, 0.86, '#944d31'],
  ['linen', 'Linen cupboard', 'cabinet', 1.12, 0.52, 1.92, '#638784'],
  ['shoe', 'Slim shoe cabinet', 'cabinet', 0.9, 0.3, 1.15, '#e7dfc7'],
  ['bedside', 'Fluted bedside cabinet', 'cabinet', 0.54, 0.42, 0.58, '#b98451'],
  ['study', 'Writing desk with drawers', 'desk', 1.44, 0.66, 0.76, '#528285'],
  ['console', 'Entry console with drawers', 'desk', 1.14, 0.36, 0.86, '#ae856b'],
  ['cabana', 'Poolside cabana', 'cabana', 2.35, 2.25, 2.4, '#e3d0b0'],
  ['fourposter', 'Four-poster bed', 'canopy', 1.92, 2.18, 2.15, '#7b9d99'],
  ['cot', 'Timber baby cot', 'crib', 1.34, 0.74, 0.96, '#e4c1b5'],
  ['bistro', 'Round bistro table', 'pedestal', 0.85, 0.85, 0.74, '#f6ead2'],
  ['drum', 'Drum side table', 'pedestal', 0.48, 0.48, 0.52, '#945739'],
  ['highseat', 'Counter stool with footrest', 'stool', 0.46, 0.46, 0.76, '#527288'],
  ['swing', 'Porch swing with canopy', 'swing', 2.08, 1.32, 2.07, '#778c60'],
];
export const COASTAL: Generator[] = pieces.map(([id, name, kind, width, depth, height, color]) => ({
  id: 'coast-' + id,
  name,
  category: 'Island living & decor',
  tags: 'resort coastal ' + kind,
  size: [width, depth, height],
  parts: [
    PT.body(['desk', 'cabinet', 'pedestal'].includes(kind) ? 'painted' : 'fabric', color, 'Surface'),
    PT.custom('wood', 'Frame', 'wood-teak', '#9c6e47'),
  ],
  build(c) {
    const { k, w, h, d } = c,
      wood = c.mat('wood'),
      accent = c.mat('body');
    const rail = (y: number) => k.box(w, 0.045, d, 0, y, 0, wood);
    const posts = (height: number) => k.legs('block', w, d, height, wood, 0.04, 0.055);
    const pads = (count: number, y: number, depth: number) => {
      for (let j = 0; j < count; j++)
        k.soft(
          (w - 0.15) / count - 0.014,
          0.125,
          depth,
          ((j + 0.5) / count - 0.5) * (w - 0.15),
          y,
          0,
          accent,
          0.04,
        );
    };
    if (kind === 'cabinet') {
      posts(h * 0.15);
      k.box(w, h * 0.83, d * 0.94, 0, h * 0.15, -d * 0.03, wood);
      const count = Math.max(1, Math.min(6, Math.round(w / 0.48)));
      for (let i = 0; i < count; i++) {
        const x = w * ((i + 0.5) / count - 0.5);
        k.box((w / count) * 0.98, h * 0.77, d * 0.05, x, h * 0.18, d * 0.455, accent);
        for (let j = 0; j < 10; j++)
          k.box(0.012, h * 0.735, 0.012, x + (w / count) * (j - 4.5) * 0.092, h * 0.2, d * 0.49, accent);
        k.box(0.018, h * 0.17, 0.04, x + (w / count) * 0.33, h * 0.49, d * 0.5, wood);
      }
      return;
    }
    if (kind === 'desk') {
      posts(h - 0.045);
      rail(h - 0.045);
      for (const side of [-1, 1]) {
        k.box(w * 0.48, 0.115, d * 0.88, w * 0.245 * side, h - 0.16, 0, accent);
        k.box(w * 0.14, 0.018, 0.032, w * 0.245 * side, h - 0.11, d * 0.45, wood);
      }
      return;
    }
    if (kind === 'pedestal' || kind === 'stool') {
      const r = w / 2;
      if (kind === 'stool') {
        posts(h - 0.08);
        for (const side of [-1, 1]) k.box(0.025, 0.035, d * 0.85, side * (r - 0.04), h * 0.33, 0, wood);
        k.box(w * 0.85, 0.035, 0.025, 0, h * 0.33, d * 0.41, wood);
      } else {
        k.cyl(r * 0.65, r * 0.83, h * 0.1, 0, 0, 0, wood);
        k.cyl(r * 0.25, r * 0.35, h * 0.85, 0, h * 0.08, 0, wood);
      }
      k.cyl(r, r, 0.08, 0, h - 0.08, 0, accent, 40).scale.z = d / w;
      return;
    }
    if (kind === 'crib') {
      posts(h);
      for (const y of [h * 0.24, h - 0.045]) {
        for (const side of [-1, 1]) {
          k.box(w, 0.045, 0.04, 0, y, side * (d / 2 - 0.04), wood);
          k.box(0.04, 0.045, d, side * (w / 2 - 0.04), y, 0, wood);
        }
      }
      for (const side of [-1, 1])
        for (let i = 1; i < 18; i++) {
          k.box(
            0.021,
            h * 0.7,
            0.021,
            (w - 0.08) * (i / 18 - 0.5),
            h * 0.25,
            side * (d / 2 - 0.04),
            wood,
          );
          if (i % 2 === 0)
            k.box(
              0.021,
              h * 0.7,
              0.021,
              side * (w / 2 - 0.04),
              h * 0.25,
              (d - 0.08) * (i / 18 - 0.5),
              wood,
            );
        }
      k.soft(w - 0.13, h * 0.13, d - 0.13, 0, h * 0.26, 0, accent, 0.03);
      return;
    }
    if (kind === 'cabana' || kind === 'canopy' || kind === 'swing') {
      posts(h);
      for (const side of [-1, 1]) {
        k.box(w, 0.065, 0.065, 0, h - 0.075, side * (d / 2 - 0.04), wood);
        k.box(0.065, 0.065, d, side * (w / 2 - 0.04), h - 0.075, 0, wood);
      }
      if (kind !== 'canopy') k.box(w, 0.04, d, 0, h - 0.04, 0, accent);
      if (kind === 'swing') {
        for (const side of [-1, 1])
          for (const z of [-0.25, 0.25])
            k.cyl(0.012, 0.012, h * 0.75, side * w * 0.445, h * 0.22, z * d, wood);
        k.box(w * 0.91, 0.06, d * 0.57, 0, h * 0.2, 0, wood);
        pads(2, h * 0.2 + 0.06, d * 0.54);
        k.soft(w * 0.86, 0.45, 0.12, 0, h * 0.25, -d * 0.25, accent, 0.035);
        return;
      }
      rail(h * 0.15);
      k.soft(w - 0.14, 0.22, d - 0.14, 0, h * 0.15 + 0.045, 0, accent, 0.05);
      for (const side of [-1, 1])
        k.soft(w * 0.36, 0.14, d * 0.21, w * 0.21 * side, h * 0.15 + 0.265, -d * 0.32, accent, 0.06);
      return;
    }
    if (kind === 'lounger') {
      posts(h * 0.29);
      rail(h * 0.29);
      for (const side of [-1, 1])
        k.cyl(0.105, 0.105, 0.035, side * w * 0.49, 0.108, -d * 0.36, wood).rotation.z = Math.PI / 2;
      const base = h * 0.29 + 0.05;
      k.soft(w - 0.06, 0.1, d * 0.61, 0, base, d * 0.185, accent, 0.03);
      const rise = h - base - 0.1,
        run = d * 0.35;
      k.soft(
        w - 0.06,
        0.1,
        Math.hypot(rise, run),
        0,
        base + rise / 2,
        -d * 0.295,
        accent,
        0.03,
      ).rotation.x = Math.atan2(rise, run);
      return;
    }
    posts(h * 0.33);
    rail(h * 0.33);
    for (const side of [-1, 1]) {
      k.box(0.06, h * 0.4, 0.06, side * (w / 2 - 0.04), h * 0.33, d * 0.42, wood);
      k.box(0.075, 0.05, d, side * (w / 2 - 0.04), h * 0.7, 0, wood);
    }
    for (let i = 0; i < 12; i++)
      k.box(w * 0.055, h * 0.65, 0.05, w * ((i + 0.5) / 12 - 0.5), h * 0.35, -d * 0.45, wood);
    pads(Math.max(1, Math.round(width / 0.76)), h * 0.33 + 0.05, d * 0.8);
    k.soft(w - 0.14, h * 0.5, 0.16, 0, h * 0.49, -d * 0.32, accent, 0.045).rotation.x = -0.13;
  },
  plan: ({ w, d }) =>
    ['pedestal', 'stool'].includes(kind)
      ? [C(0, 0, w / 2, color)]
      : [
          box(w, d),
          R(-w * 0.44, -d * 0.41, w * 0.88, d * 0.82, { fill: color }),
          R(-w * 0.43, -d * 0.4, w * 0.86, d * 0.19, { fill: '#ffffff66' }),
        ],
}));
