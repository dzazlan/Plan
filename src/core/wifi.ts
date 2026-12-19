import { preset } from './routers.ts';
import { wallPolyline, dist, boundsOf, pointInPolygon } from './geometry.ts';
import type { Vec2, Wall, Item, Room } from './types';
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

type Source = Vec2 & Pick<Item, 'customParams'>;
type Band = '2.4' | '5';
// Illustrative scenarios only. Never interpret these as a manufacturer's RF test.
const examples: Record<string, [number, number]> = {
  hax2: [-33, -39],
  hax3: [-31, -37],
  hmesh3: [-32, -38],
  hws5200: [-34, -40],
  hbe3: [-31, -36],
  ax55: [-31, -37],
  x20: [-32, -38],
  wr840: [-34, -38],
  ax53: [-32, -37],
  hap: [-33, -39],
  beryl: [-35, -41],
};
export function reference(source: Source, band: Band) {
  const id = String(source.customParams?.routerModel ?? 'custom');
  const key = 'rssi_' + id + '_' + band;
  const value = source.customParams?.[key];
  const measured = typeof value === 'number' && value >= -90 && value <= -10;
  return { key, measured, db: measured ? value : (examples[id] ?? [-32, -38])[band === '5' ? 1 : 0] };
}
export function signalAt(sources: Source[], walls: Wall[], band: Band) {
  const radios = sources
    .filter((s) => band !== '5' || !preset(s)?.single)
    .map((source) => ({ source, db: reference(source, band).db }));
  const barriers = walls.map((w) => {
    const pts = wallPolyline(w);
    return { loss: loss[w.material] ?? 7, edges: pts.slice(1).map((b, i) => ({ a: pts[i], b })) };
  });
  const side = (a: Vec2, b: Vec2, c: Vec2) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  return (point: Vec2) => {
    let best = -Infinity;
    for (const { source, db: start } of radios) {
      let db = start - 26 * Math.log10(Math.max(1, dist(source, point)));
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

export function weakRooms(rooms: Room[], sample: (point: Vec2) => number) {
  return rooms
    .map((room) => {
      const b = boundsOf(room.points);
      let weak = 0,
        total = 0;
      for (let i = 0; i < 10; i++)
        for (let j = 0; j < 10; j++) {
          const p = {
            x: b.minX + ((b.maxX - b.minX) * (i + 0.5)) / 10,
            y: b.minY + ((b.maxY - b.minY) * (j + 0.5)) / 10,
          };
          if (!pointInPolygon(p, room.points)) continue;
          total++;
          if (sample(p) < -75) weak++;
        }
      return { room, percent: total ? Math.round((weak * 100) / total) : 0 };
    })
    .filter((r) => r.percent > 0)
    .sort((a, b) => b.percent - a.percent);
}
