import { dist, wallLength } from './geometry';
import type { Opening, Project, Wall } from './types';

export interface WallSpan {
  t0: number;
  t1: number;
  /** null for solid spans; otherwise the opening occupying this span. */
  opening: Opening | null;
}

export function isJoined(p: Project | { walls: Wall[] }, w: Wall, end: 'a' | 'b', tol = 0.03): boolean {
  const pt = w[end];
  return p.walls.some((o) => o.id !== w.id && o.levelId === w.levelId && (dist(o.a, pt) < tol || dist(o.b, pt) < tol));
}

/**
 * Splits a wall into solid spans and opening spans (param t along length).
 * Joined ends are extended by half the thickness so corners close neatly.
 */
export function wallSpans(w: Wall, openings: Opening[], joinA: boolean, joinB: boolean): WallSpan[] {
  const L = Math.max(1e-6, wallLength(w));
  const extA = joinA ? w.thickness / 2 / L : 0;
  const extB = joinB ? w.thickness / 2 / L : 0;
  const ops = openings
    .filter((o) => o.wallId === w.id)
    .map((o) => {
      const half = o.width / 2 / L;
      return { o, t0: Math.max(0, o.t - half), t1: Math.min(1, o.t + half) };
    })
    .sort((a, b) => a.t0 - b.t0);
  const spans: WallSpan[] = [];
  let cursor = -extA;
  for (const { o, t0, t1 } of ops) {
    if (t0 < cursor) continue; // overlapping openings: skip the later one
    if (t0 > cursor + 1e-6) spans.push({ t0: cursor, t1: t0, opening: null });
    spans.push({ t0, t1, opening: o });
    cursor = t1;
  }
  if (1 + extB > cursor + 1e-6) spans.push({ t0: cursor, t1: 1 + extB, opening: null });
  return spans;
}

export function wallHeightAt(w: Wall, t: number): number {
  return w.height + (w.heightEnd - w.height) * Math.min(1, Math.max(0, t));
}

export function levelWalls(p: Project, levelId: string): Wall[] {
  return p.walls.filter((w) => w.levelId === levelId);
}
