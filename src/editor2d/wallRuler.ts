import { projectOnWall, wallLength, wallPointAt } from '../core/geometry';
import { FOOT, INCH } from '../core/units';
import type { Project, UnitSystem, Vec2, Wall } from '../core/types';

/** A point along a wall where a measurement can start: a wall end, a junction with another wall, or an opening edge. */
export interface WallStop {
  /** Distance from the wall's `a` end, metres. */
  d: number;
  kind: 'end' | 'junction' | 'opening';
}

export interface WallRuler {
  wall: Wall;
  L: number;
  /** Distance of the snap point from the wall's `a` end, metres. */
  d: number;
  prev: WallStop;
  next: WallStop;
}

/** Ends, junctions and opening edges along a wall, sorted by distance from `a`. */
export function wallStops(project: Project, wall: Wall): WallStop[] {
  const L = wallLength(wall);
  const stops: WallStop[] = [
    { d: 0, kind: 'end' },
    { d: L, kind: 'end' },
  ];
  const tol = wall.thickness / 2 + 0.02;
  for (const w of project.walls) {
    if (w.id === wall.id || w.levelId !== wall.levelId) continue;
    for (const e of [w.a, w.b]) {
      const r = projectOnWall(e, wall);
      const d = r.t * L;
      if (r.d < tol && d > 0.01 && d < L - 0.01) stops.push({ d, kind: 'junction' });
    }
  }
  for (const o of project.openings) {
    if (o.wallId !== wall.id) continue;
    const c = o.t * L;
    for (const d of [c - o.width / 2, c + o.width / 2]) if (d > 0.01 && d < L - 0.01) stops.push({ d, kind: 'opening' });
  }
  stops.sort((a, b) => a.d - b.d);
  // drop near-duplicates (e.g. two walls meeting at the same junction)
  return stops.filter((s, i) => i === 0 || s.d - stops[i - 1].d > 0.005);
}

export function rulerAt(project: Project, wall: Wall, t: number): WallRuler {
  const L = wallLength(wall);
  const d = Math.min(L, Math.max(0, t * L));
  const stops = wallStops(project, wall);
  let prev = stops[0];
  let next = stops[stops.length - 1];
  for (const s of stops) {
    if (s.d <= d + 1e-6) prev = s;
    else {
      next = s;
      break;
    }
  }
  if (next.d < d) next = prev;
  return { wall, L, d, prev, next };
}

/** A round step for snapping along a wall, coarse enough to be at least a few pixels on screen. */
export function niceStep(scale: number, units: UnitSystem): number {
  const steps = units === 'metric' ? [0.01, 0.02, 0.05, 0.1, 0.25, 0.5, 1, 2] : [INCH, 2 * INCH, 3 * INCH, 6 * INCH, FOOT, 2 * FOOT, 5 * FOOT];
  return steps.find((s) => s * scale >= 5) ?? steps[steps.length - 1];
}

/**
 * Snaps a point on a wall so that its distance from the nearer stop (end, junction or opening edge) is a round number.
 * Returns the new wall parameter t.
 */
export function snapAlongWall(project: Project, wall: Wall, t: number, scale: number, units: UnitSystem): number {
  const r = rulerAt(project, wall, t);
  if (r.L < 1e-6) return t;
  const step = niceStep(scale, units);
  const fromPrev = r.d - r.prev.d;
  const fromNext = r.next.d - r.d;
  let d = fromPrev <= fromNext ? r.prev.d + Math.round(fromPrev / step) * step : r.next.d - Math.round(fromNext / step) * step;
  d = Math.min(r.next.d, Math.max(r.prev.d, d));
  return d / r.L;
}

export function pointAtDistance(wall: Wall, d: number): Vec2 {
  const L = wallLength(wall);
  return wallPointAt(wall, L > 0 ? Math.min(1, Math.max(0, d / L)) : 0);
}

export const STOP_NAMES: Record<WallStop['kind'], string> = {
  end: 'wall end',
  junction: 'wall junction',
  opening: 'opening edge',
};
