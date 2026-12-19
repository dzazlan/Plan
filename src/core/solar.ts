import type { Vec2 } from './types';
import { boundsOf, pointInPolygon } from './geometry.ts';

export const defaults = {
  monthly: 450,
  target: 80,
  watts: 450,
  sun: 4.5,
  losses: 20,
  width: 1.13,
  length: 1.9,
  margin: 0.6,
  roofId: '',
  extraKW: 0,
  hours: 8,
  inverterId: '',
  boardId: '',
  season: 225,
  showArray: 0,
  essential: 0.5,
  backup: 4,
  usable: 80,
  efficiency: 90,
  tariff: 0,
  selfUse: 60,
  cost: 0,
  rain: 50,
  capture: 85,
  cooling: 140,
  ach: 10,
};
export type Energy = typeof defaults;

export function sizeSolar(e: Energy, capacity?: number) {
  const demand = e.monthly + e.extraKW * e.hours * 30;
  const yieldPerPanel = (e.watts / 1000) * e.sun * 30 * (1 - e.losses / 100);
  const need = Math.ceil((demand * e.target) / 100 / yieldPerPanel);
  const count = Math.min(need, capacity ?? need);
  return { demand, need, count, kWp: (count * e.watts) / 1000, output: count * yieldPerPanel };
}

// Reject any edge entering the clearance rectangle, including concave roof notches.
function crosses(a: Vec2, b: Vec2, x: number, y: number, w: number, h: number) {
  let lo = 0,
    hi = 1;
  for (const [start, delta, min, max] of [
    [a.x, b.x - a.x, x, x + w],
    [a.y, b.y - a.y, y, y + h],
  ]) {
    if (!delta) {
      if (start <= min || start >= max) return false;
      continue;
    }
    const u = (min - start) / delta,
      v = (max - start) / delta;
    lo = Math.max(lo, Math.min(u, v));
    hi = Math.min(hi, Math.max(u, v));
  }
  return lo < hi;
}

export function layout(points: Vec2[], e: Energy) {
  if (!(e.width >= .5 && e.length >= .5 && e.margin >= 0) || points.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y)||Math.max(Math.abs(p.x),Math.abs(p.y))>1e7)) return;
  const { minX, minY, maxX, maxY } = boundsOf(points);
  const m = e.margin;
  function grid(w: number, h: number) {
    const cells = [];
    for (let y = minY + m; y + h <= maxY - m + 1e-8; y += h + 0.03)
      for (let x = minX + m; x + w <= maxX - m + 1e-8; x += w + 0.03) {
        if (!pointInPolygon({ x: x + w / 2, y: y + h / 2 }, points)) continue;
        if (
          points.some((a, i) =>
            crosses(
              a,
              points[(i + 1) % points.length],
              x - m + 1e-7,
              y - m + 1e-7,
              w + 2 * m - 2e-7,
              h + 2 * m - 2e-7,
            ),
          )
        )
          continue;
        cells.push({ x, y, w, h });
      }
    return cells;
  }
  if ((maxX - minX) * (maxY - minY) > 5000 || points.length > 500 || points.length < 3) return;
  const a = grid(e.width, e.length),
    b = grid(e.length, e.width);
  return a.length >= b.length ? a : b;
}

export function storageAndSavings(e: Energy, output: number, demand: number) {
  const kWh = (e.essential * e.backup) / (e.usable / 100) / (e.efficiency / 100);
  const saved = Math.min((output * e.selfUse) / 100, demand) * e.tariff;
  return { kWh, saved, years: saved > 0 && e.cost > 0 ? e.cost / saved / 12 : null };
}

export function roomEstimate(area: number, height: number, e: Energy) {
  const btu = area * e.cooling * 3.412142;
  return {
    btu,
    split: [9000, 12000, 18000, 24000, 30000, 36000, 48000, 60000].find((n) => n >= btu),
    flow: area * height * e.ach,
  };
}
