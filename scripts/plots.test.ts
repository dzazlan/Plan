import { plotIdeas, plotHouse } from '../src/templates/templates';
import { pointInPolygon, polygonArea } from '../src/core/geometry';
for (const [i, t] of plotIdeas.entries()) {
  for (const [w, d] of [
    [t.width, t.depth],
    [50, 80],
  ]) {
    const p = plotHouse(i, w, d);
    if (Math.abs(polygonArea(p.site.plot) - w * d * 0.3048 ** 2) > 0.001) throw Error(t.name);
    for (const pt of [...p.rooms.flatMap((r) => r.points), ...p.items, ...p.plants]) {
      if (!pointInPolygon(pt, p.site.plot)) throw Error(t.name + JSON.stringify(pt));
    }
    if (!p.openings.every((o) => p.walls.some((w) => w.id === o.wallId) && o.t > 0 && o.t < 1))
      throw Error(t.name);
    console.log(t.name, w, d, p.rooms.length);
  }
}
