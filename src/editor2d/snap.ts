import { dist, projectOnWall, snap } from '../core/geometry';
import type { Project, Vec2, Wall } from '../core/types';

export interface Guide {
  from: Vec2;
  to: Vec2;
}

export interface SnapResult {
  p: Vec2;
  kind: 'none' | 'grid' | 'endpoint' | 'wall' | 'angle' | 'align';
  guides: Guide[];
  wall?: Wall;
  t?: number;
}

export interface SnapOptions {
  project: Project;
  levelId: string;
  scale: number;
  gridSize: number;
  snapGrid: boolean;
  snapAngle: boolean;
  /** Previous point when drawing a line; enables angle locking. */
  anchor?: Vec2 | null;
  /** Force strict 15° angle lock (Shift held). */
  strictAngle?: boolean;
  /** Allow snapping onto a wall's centre line. */
  toWalls?: boolean;
  /** Ignore these wall ids (e.g. the wall being dragged). */
  exclude?: Set<string>;
  /** Extra snap targets (e.g. polygon vertices being drawn). */
  extra?: Vec2[];
  /** Disable all snapping (Alt held). */
  free?: boolean;
}

export function snapTargets(project: Project, levelId: string, exclude?: Set<string>): Vec2[] {
  const pts: Vec2[] = [];
  for (const w of project.walls) {
    if (w.levelId !== levelId || exclude?.has(w.id)) continue;
    pts.push(w.a, w.b);
  }
  for (const r of project.rooms) if (r.levelId === levelId) pts.push(...r.points);
  return pts;
}

export function snapPoint(raw: Vec2, o: SnapOptions): SnapResult {
  if (o.free) return { p: raw, kind: 'none', guides: [] };
  const tol = 12 / o.scale;
  const targets = [...snapTargets(o.project, o.levelId, o.exclude), ...(o.extra ?? [])];

  // 1. endpoints
  let best: Vec2 | null = null;
  let bd = tol;
  for (const t of targets) {
    const d = dist(t, raw);
    if (d < bd) {
      bd = d;
      best = t;
    }
  }
  if (best) return { p: { ...best }, kind: 'endpoint', guides: [] };

  // 2. onto walls
  if (o.toWalls) {
    let bw: { wall: Wall; t: number; point: Vec2; d: number } | null = null;
    for (const w of o.project.walls) {
      if (w.levelId !== o.levelId || o.exclude?.has(w.id)) continue;
      const r = projectOnWall(raw, w);
      if (r.d < Math.max(tol, w.thickness / 2) && (!bw || r.d < bw.d)) bw = { wall: w, ...r };
    }
    if (bw) return { p: bw.point, kind: 'wall', guides: [], wall: bw.wall, t: bw.t };
  }

  let p = { ...raw };
  let kind: SnapResult['kind'] = 'none';

  // 3. angle lock relative to the anchor
  if (o.anchor && (o.snapAngle || o.strictAngle)) {
    const dx = raw.x - o.anchor.x;
    const dy = raw.y - o.anchor.y;
    const L = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);
    const step = Math.PI / 12;
    const snapped = Math.round(ang / step) * step;
    if (o.strictAngle || Math.abs(snapped - ang) < (5 * Math.PI) / 180) {
      const Ls = o.snapGrid ? Math.max(o.gridSize, snap(L, o.gridSize / 6)) : L;
      p = { x: o.anchor.x + Math.cos(snapped) * Ls, y: o.anchor.y + Math.sin(snapped) * Ls };
      kind = 'angle';
    }
  }

  // 4. grid
  if (kind === 'none' && o.snapGrid) {
    p = { x: snap(raw.x, o.gridSize), y: snap(raw.y, o.gridSize) };
    kind = 'grid';
  }

  // 5. alignment guides with existing points
  const guides: Guide[] = [];
  let ax: Vec2 | null = null;
  let ay: Vec2 | null = null;
  for (const t of targets) {
    if (Math.abs(t.x - p.x) < tol * 0.6 && (!ax || dist(t, p) < dist(ax, p))) ax = t;
    if (Math.abs(t.y - p.y) < tol * 0.6 && (!ay || dist(t, p) < dist(ay, p))) ay = t;
  }
  if (ax && kind !== 'angle') {
    p.x = ax.x;
    guides.push({ from: ax, to: p });
    kind = 'align';
  }
  if (ay && kind !== 'angle') {
    p.y = ay.y;
    guides.push({ from: ay, to: p });
    kind = 'align';
  }
  if (kind === 'angle') {
    if (ax && Math.abs(ax.x - p.x) < 1e-3) guides.push({ from: ax, to: p });
    if (ay && Math.abs(ay.y - p.y) < 1e-3) guides.push({ from: ay, to: p });
  }
  return { p, kind, guides };
}
