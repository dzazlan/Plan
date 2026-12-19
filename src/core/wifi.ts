import {preset} from './routers.ts';
import { wallPolyline, dist } from './geometry.ts';
import type { Vec2, Wall } from './types';
export const radio = (id: string) => id === 'net-router' || id === 'net-ap';
const loss = {
  concrete: 14,
  brick: 9,
  coral: 11,
  drywall: 3,
  glass: 3,
  wood: 4,
  tile: 8,
  plaster: 6,
  boundary: 12,
};
export function signalAt(sources: (Vec2 & Pick<import('./types').Item,'customParams'>)[], walls: Wall[], band: '2.4' | '5') {
  const barriers = walls.map((w) => {
    const pts = wallPolyline(w);
    return { loss: loss[w.material] ?? 7, edges: pts.slice(1).map((b, i) => ({ a: pts[i], b })) };
  });
  const side = (a: Vec2, b: Vec2, c: Vec2) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  return (point: Vec2) => {
    let best = -Infinity;
    for (const source of sources) {
      if (band==='5' && preset(source)?.single) continue;
      let db = (band === '5' ? -38 : -32) - 26 * Math.log10(Math.max(1, dist(source, point)));
      for (const wall of barriers) {
        if (db <= best) break;
        if (
          wall.edges.some(
            ({ a, b }) =>
              side(source, point, a) > 0 !== side(source, point, b) > 0 &&
              side(a, b, source) > 0 !== side(a, b, point) > 0,
          )
        )
          db -= wall.loss * (band === '5' ? 1.2 : 1);
      }
      best = Math.max(db, best);
    }
    return best;
  };
}
