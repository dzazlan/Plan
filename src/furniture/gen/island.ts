import type { Generator, GenCtx } from '../types';
import { PT, C, R, box } from '../common';

type Style = 'bench' | 'shelf' | 'screen' | 'pouf' | 'vase' | 'bowl' | 'art' | 'books' | 'rack' | 'tray';
type Design = [string, string, Style, number, number, number, string, number?];
const designs: Design[] = [
  ['entry-seat', 'Cane entry bench', 'bench', 1.25, 0.44, 0.48, '#c88750'],
  ['window-seat', 'Upholstered window seat', 'bench', 1.86, 0.63, 0.52, '#428c82'],
  ['foot-seat', 'Bed-end stool', 'bench', 0.86, 0.43, 0.4, '#a87585'],
  ['day-seat', 'Veranda daybed', 'bench', 2, 0.86, 0.56, '#286c81'],
  ['shoe-rack', 'Open shoe rack', 'shelf', 0.96, 0.35, 0.68, '#925536'],
  ['plant-rack', 'Plant display stand', 'shelf', 1.08, 0.45, 1.34, '#45664d'],
  ['library-divider', 'Open library divider', 'shelf', 1.9, 0.34, 1.82, '#916d52'],
  ['tea-cart', 'Tea trolley', 'rack', 0.78, 0.43, 0.86, '#87553f'],
  ['island-screen', 'Timber privacy screen', 'screen', 1.62, 0.28, 1.9, '#ac7451'],
  ['balcony-screen', 'Low slatted balcony divider', 'screen', 2.1, 0.32, 1.12, '#57786a'],
  ['round-pouf', 'Velvet drum pouf', 'pouf', 0.62, 0.62, 0.42, '#cc825d'],
  ['floor-pouf', 'Round floor cushion', 'pouf', 0.76, 0.76, 0.2, '#367678'],
  ['orchid-vase', 'Blossom vase', 'vase', 0.32, 0.32, 0.55, '#d99bb6', 0.76],
  ['floor-vase', 'Tall branch vase', 'vase', 0.51, 0.51, 1.18, '#fff2dd'],
  ['sun-vase', 'Golden bouquet', 'vase', 0.28, 0.28, 0.36, '#edb340', 0.76],
  ['fruit-dish', 'Citrus fruit bowl', 'bowl', 0.36, 0.36, 0.19, '#f1a326', 0.76],
  ['wood-tray', 'Oval serving tray', 'tray', 0.51, 0.3, 0.052, '#775034', 0.76],
  ['art-lagoon', 'Lagoon sunset print', 'art', 1.2, 0.055, 0.78, '#328b98', 1.14],
  ['art-dune', 'Dune sunrise print', 'art', 0.61, 0.05, 0.95, '#ce7851', 1.08],
  ['art-forest', 'Forest mist print', 'art', 0.86, 0.05, 0.86, '#457264', 1.14],
  ['book-stack', 'Coffee table books', 'books', 0.31, 0.23, 0.114, '#436982', 0.44],
];
function shape(c: GenCtx, style: Style) {
  const { k, w, h, d } = c,
    wood = c.mat('frame'),
    tint = c.mat('body'),
    cream = ['vase','books','art','pouf','rack'].includes(style) ? c.mat('trim') : tint;
  const oval = (y: number, height: number, factor: number, m: typeof wood) => {
    k.cyl(w * 0.5 * factor, w * 0.5 * factor, height, 0, y, 0, m, 36).scale.z = d / w;
  };
  switch (style) {
    case 'bench':
      k.legs('tapered', w, d, h * 0.65, wood, 0.055, 0.07);
      k.box(w, h * 0.12, d, 0, h * 0.65, 0, wood);
      k.soft(w, h * 0.23, d, 0, h * 0.77, 0, tint, 0.04);
      break;
    case 'shelf':
    case 'rack': {
      const rows = style === 'rack' ? 2 : Math.max(2, Math.min(10, Math.round(h / 0.36)));
      for (const x of [-1, 1])
        for (const z of [-1, 1]) {
          k.box(0.036, h * 0.94, 0.036, x * w * 0.46, h * 0.06, z * d * 0.43, wood);
          if (style === 'rack') k.sphere(0.035, x * w * 0.46, 0.035, z * d * 0.43, cream);
        }
      for (let i = 0; i <= rows; i++)
        k.box(w, 0.032, d, 0, h * (0.12 + (i * 0.83) / rows), 0, i % 2 ? wood : tint);
      break;
    }
    case 'screen': {
      const n = Math.max(5, Math.min(80, Math.round(w / 0.085)));
      for (const y of [0.07, 0.95]) k.box(w, h * 0.045, d * 0.32, 0, y * h, 0, wood);
      for (let i = 0; i < n; i++)
        k.box((w / n) * 0.51, 0.84 * h, d * 0.22, w * ((i + 0.5) / n - 0.5), h * 0.115, 0, tint);
      for (const x of [-0.38, 0.38]) k.box(w * 0.1, 0.07 * h, d, x * w, 0, 0, wood);
      break;
    }
    case 'pouf':
      oval(0, h * 0.17, 0.86, wood);
      oval(0.17 * h, 0.73 * h, 1, tint);
      oval(0.9 * h, 0.022 * h, 1, cream);
      k.sphere(0.5, 0, 0.917 * h, 0, tint, w, 0.16 * h, d);
      break;
    case 'books':
      for (let i = 0; i < 3; i++) {
        const g = k.sub(0, (i * h) / 3, 0, (i - 1) * 0.09);
        g.box(w, h * 0.32, d, 0, 0, 0, i === 1 ? wood : tint);
        g.box(w * 0.96, h * 0.22, d, 0, h * 0.05, d * 0.01, cream);
      }
      break;
    case 'art':
      k.box(w, h, d * 0.55, 0, 0, 0, wood);
      k.box(w * 0.94, h * 0.92, d * 0.12, 0, h * 0.04, d * 0.33, cream);
      k.sphere(0.14 * Math.min(w, h), w * 0.17, h * 0.65, d * 0.4, tint, 1, 1, 0.04);
      for (let i = 0; i < 3; i++)
        k.sphere(
          0.5,
          (i - 1) * w * 0.175,
          h * (0.25 - i * 0.04),
          d * (0.41 + i * 0.03),
          i === 1 ? wood : tint,
          w * 0.54,
          h * (0.4 - 0.09 * i),
          d * 0.07,
        );
      break;
    case 'bowl':
    case 'tray':
      oval(0, h * 0.22, 0.82, style==='tray'?tint:wood);
      k.cyl(w * 0.5, w * 0.4, h * 0.42, 0, h * 0.22, 0, wood, 36, true).scale.z = d / w;
      if (style === 'bowl')
        for (let i = 0; i < 6; i++)
          k.sphere(
            w * 0.122,
            Math.sin(i * 1.26) * w * (i === 5 ? 0 : 0.235),
            h * (i === 5 ? 0.75 : 0.54),
            Math.cos(i * 1.26) * w * (i === 5 ? 0 : 0.235),
            i % 2 ? tint : c.mat('leaf'),
          );
      break;
    case 'vase':
      k.cyl(w * 0.13, w * 0.235, h * 0.44, 0, 0, 0, cream);
      oval(0.42 * h, h * 0.05, 0.34, wood);
      for (let i = 0; i < 7; i++) {
        const g = k.sub(0, h * 0.43, 0, i * 2.4),
          len = h * (0.33 + i * 0.032),
          x = w * (0.18 + 0.12 * Math.sin(i));
        const stem = g.cyl(
          0.005,
          0.005,
          Math.hypot(len, x),
          x / 2,
          (len - Math.hypot(len, x)) / 2,
          0,
          c.mat('leaf'),
        );
        stem.rotation.z = -Math.atan2(x, len);
        g.sphere(w * 0.07, x * 0.72, len * 0.72, 0, c.mat('leaf'), 1.55, 0.44, 1);
        for (let j = 0; j < 5; j++)
          g.sphere(
            w * 0.049,
            x + w * 0.065 * Math.sin(j * 1.257),
            len,
            w * 0.065 * Math.cos(j * 1.257),
            tint,
            1,
            0.65,
            1,
          );
        g.sphere(0.032 * w, x, len + 0.018 * w, 0, cream);
      }
      break;
  }
}
export const ISLAND: Generator[] = designs.map(([id, name, style, w, d, h, color, elevation]) => ({
  id,
  name,
  category: 'Island living & decor',
  tags: style + ' decoration tropical',
  size: [w, d, h],
  elevation,
  wallMount: style === 'art',
  parts: [
    PT.body(style === 'bench' || style === 'pouf' ? 'fabric' : 'painted', color, 'Accent'),
    PT.custom('frame', 'Timber', 'wood-oak', '#98653f'),
    ...(['vase','books','art','pouf','rack'].includes(style)?[PT.custom('trim', 'Detail', 'painted', '#fff1cd')]:[]),
    ...(style==='bowl'||style==='vase'?[PT.custom('leaf', 'Leaves', 'painted', '#588140')]:[]),
  ],
  build: (c) => shape(c, style),
  plan: (c) =>
    ['bowl', 'vase', 'pouf'].includes(style)
      ? [C(0, 0, Math.min(c.w, c.d) / 2, color)]
      : [box(c.w, c.d), R(-c.w * 0.44, -c.d * 0.38, c.w * 0.88, c.d * 0.76, { fill: color })],
}));
