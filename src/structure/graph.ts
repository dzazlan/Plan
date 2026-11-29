import type { Column, Opening, Project, Vec2, Wall } from '../core/types';
import { add, cross, dist, dot, len, norm, offsetPolygon, polygonArea, projectOnWall, scale, sub, wallLength, wallPointAt, wallPolyline, wallTangentAt } from '../core/geometry';
import { makeColumn } from './spec';

/** Walls that carry load and sit on foundations (not glass, drywall or garden boundary walls unless asked). */
export function isStructuralWall(w: Wall, includeBoundary = true): boolean {
  if (w.material === 'glass' || w.material === 'drywall') return false;
  if (w.material === 'boundary') return includeBoundary;
  return true;
}

// ---------------------------------------------------------------------------
// Planar graph of wall centre lines (split at junctions and crossings)

interface Graph {
  nodes: Vec2[];
  adj: Set<number>[];
}

function segIntersect(a: Vec2, b: Vec2, c: Vec2, d: Vec2): { t: number; u: number } | null {
  const r = sub(b, a);
  const s = sub(d, c);
  const den = cross(r, s);
  if (Math.abs(den) < 1e-9) return null;
  const t = cross(sub(c, a), s) / den;
  const u = cross(sub(c, a), r) / den;
  if (t < -1e-6 || t > 1 + 1e-6 || u < -1e-6 || u > 1 + 1e-6) return null;
  return { t, u };
}

export function buildWallGraph(walls: Wall[], tol = 0.05): Graph {
  const segs: [Vec2, Vec2][] = [];
  for (const w of walls) {
    const pl = wallPolyline(w);
    for (let i = 1; i < pl.length; i++) segs.push([pl[i - 1], pl[i]]);
  }
  // split parameters for each segment
  const cuts: number[][] = segs.map(() => [0, 1]);
  for (let i = 0; i < segs.length; i++) {
    for (let j = i + 1; j < segs.length; j++) {
      const [a, b] = segs[i];
      const [c, d] = segs[j];
      const x = segIntersect(a, b, c, d);
      if (x) {
        cuts[i].push(Math.min(1, Math.max(0, x.t)));
        cuts[j].push(Math.min(1, Math.max(0, x.u)));
      }
      // T-junctions within tolerance (endpoint near the other segment)
      for (const [p, k, other] of [
        [c, i, segs[i]],
        [d, i, segs[i]],
        [a, j, segs[j]],
        [b, j, segs[j]],
      ] as [Vec2, number, [Vec2, Vec2]][]) {
        const ab = sub(other[1], other[0]);
        const L2 = dot(ab, ab);
        if (L2 < 1e-9) continue;
        const t = dot(sub(p, other[0]), ab) / L2;
        if (t <= 0.001 || t >= 0.999) continue;
        const q = add(other[0], scale(ab, t));
        if (dist(q, p) < tol) cuts[k].push(t);
      }
    }
  }
  const nodes: Vec2[] = [];
  const adj: Set<number>[] = [];
  const nodeAt = (p: Vec2) => {
    for (let i = 0; i < nodes.length; i++) if (dist(nodes[i], p) < tol) return i;
    nodes.push({ ...p });
    adj.push(new Set());
    return nodes.length - 1;
  };
  segs.forEach(([a, b], i) => {
    const ts = [...new Set(cuts[i].map((t) => Math.round(t * 1e5) / 1e5))].sort((x, y) => x - y);
    let prev = nodeAt(a);
    for (let k = 1; k < ts.length; k++) {
      const cur = nodeAt(add(a, scale(sub(b, a), ts[k])));
      if (cur !== prev) {
        adj[prev].add(cur);
        adj[cur].add(prev);
      }
      prev = cur;
    }
  });
  return { nodes, adj };
}

function convexHull(pts: Vec2[]): Vec2[] {
  const p = [...pts].sort((a, b) => a.x - b.x || a.y - b.y);
  if (p.length < 3) return p;
  const lower: Vec2[] = [];
  for (const q of p) {
    while (lower.length >= 2 && cross(sub(lower[lower.length - 1], lower[lower.length - 2]), sub(q, lower[lower.length - 1])) <= 0) lower.pop();
    lower.push(q);
  }
  const upper: Vec2[] = [];
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i];
    while (upper.length >= 2 && cross(sub(upper[upper.length - 1], upper[upper.length - 2]), sub(q, upper[upper.length - 1])) <= 0) upper.pop();
    upper.push(q);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

/** Removes nearly collinear and duplicate vertices. */
export function simplifyPolygon(pts: Vec2[], tol = 0.01): Vec2[] {
  let out = pts.filter((p, i) => dist(p, pts[(i + 1) % pts.length]) > tol);
  let changed = true;
  while (changed && out.length > 3) {
    changed = false;
    for (let i = 0; i < out.length; i++) {
      const a = out[(i - 1 + out.length) % out.length];
      const b = out[i];
      const c = out[(i + 1) % out.length];
      const area = Math.abs(cross(sub(b, a), sub(c, a))) / Math.max(1e-6, dist(a, c));
      if (area < tol) {
        out = out.filter((_, k) => k !== i);
        changed = true;
        break;
      }
    }
  }
  return out;
}

/** Traces the outer boundary of the wall graph (a closed loop of wall centre lines). */
function outerLoop(g: Graph): Vec2[] | null {
  // prune dangling walls
  const alive = g.adj.map((s) => new Set(s));
  let pruned = true;
  while (pruned) {
    pruned = false;
    alive.forEach((s, i) => {
      if (s.size === 1) {
        const [j] = s;
        alive[j].delete(i);
        s.clear();
        pruned = true;
      }
    });
  }
  const live = alive.map((s, i) => (s.size ? i : -1)).filter((i) => i >= 0);
  if (live.length < 3) return null;
  let start = live[0];
  for (const i of live) if (g.nodes[i].x < g.nodes[start].x - 1e-6 || (Math.abs(g.nodes[i].x - g.nodes[start].x) < 1e-6 && g.nodes[i].y < g.nodes[start].y)) start = i;
  const ang = (a: number, b: number) => Math.atan2(g.nodes[b].y - g.nodes[a].y, g.nodes[b].x - g.nodes[a].x);
  let best: Vec2[] | null = null;
  for (const dir of [1, -1]) {
    const loop: number[] = [start];
    let prevAng = 0; // arriving as if travelling east from outside (west)
    let cur = start;
    let prev = -1;
    for (let guard = 0; guard < 2000; guard++) {
      const back = prevAng + Math.PI;
      let pick = -1;
      let bestTurn = Infinity;
      for (const n of alive[cur]) {
        if (n === prev && alive[cur].size > 1) continue;
        let turn = (dir * (ang(cur, n) - back)) % (Math.PI * 2);
        if (turn <= 1e-9) turn += Math.PI * 2;
        if (turn < bestTurn) {
          bestTurn = turn;
          pick = n;
        }
      }
      if (pick < 0) break;
      prevAng = ang(cur, pick);
      prev = cur;
      cur = pick;
      if (cur === start) break;
      loop.push(cur);
    }
    if (cur !== start || loop.length < 3) continue;
    const pts = loop.map((i) => g.nodes[i]);
    if (!best || Math.abs(polygonArea(pts)) > Math.abs(polygonArea(best))) best = pts;
  }
  return best;
}

/**
 * Outline of the building on a level, at the outer face of the walls.
 * Uses the outer loop of the wall graph; falls back to the convex hull of rooms or walls.
 */
export function buildingOutline(p: Project, levelId: string): Vec2[] | null {
  const walls = p.walls.filter((w) => w.levelId === levelId && w.material !== 'boundary');
  const rooms = p.rooms.filter((r) => r.levelId === levelId && r.points.length >= 3);
  if (!walls.length && !rooms.length) return null;
  const avgT = walls.length ? walls.reduce((s, w) => s + w.thickness, 0) / walls.length : 0;
  let loop = walls.length ? outerLoop(buildWallGraph(walls)) : null;
  if (!loop) {
    const pts = rooms.length ? rooms.flatMap((r) => r.points) : walls.flatMap((w) => wallPolyline(w));
    loop = convexHull(pts);
    if (loop.length < 3) return null;
  }
  loop = simplifyPolygon(loop);
  if (polygonArea(loop) < 0) loop.reverse();
  return avgT > 0 ? offsetPolygon(loop, -avgT / 2) : loop;
}

// ---------------------------------------------------------------------------
// Pillar auto-placement

function openingSpans(w: Wall, openings: Opening[]): [number, number][] {
  const L = wallLength(w);
  return openings.filter((o) => o.wallId === w.id).map((o) => [o.t * L - o.width / 2, o.t * L + o.width / 2]);
}

/**
 * Places pillars at wall corners, junctions and free ends, then along long walls so that no
 * gap exceeds `spacing`. Pillars that would land in a door or window move to its jamb.
 */
export function autoColumns(p: Project, levelId: string, size: { width: number; depth: number }, spacing: number): Column[] {
  const walls = p.walls.filter((w) => w.levelId === levelId && isStructuralWall(w));
  const out: { pt: Vec2; rot: number }[] = [];
  const minGap = Math.max(size.width, size.depth) * 1.5;
  const push = (pt: Vec2, rot: number) => {
    if (out.some((c) => dist(c.pt, pt) < minGap)) return;
    out.push({ pt, rot });
  };
  const g = buildWallGraph(walls);
  // nodes: corners, junctions and ends. Skip straight-through joints (two collinear walls).
  g.nodes.forEach((n, i) => {
    const nb = [...g.adj[i]];
    if (nb.length === 2) {
      const d1 = norm(sub(g.nodes[nb[0]], n));
      const d2 = norm(sub(g.nodes[nb[1]], n));
      if (dot(d1, d2) < -0.985) return;
    }
    if (!nb.length) return;
    const d = sub(g.nodes[nb[0]], n);
    push(n, Math.atan2(d.y, d.x));
  });
  // intermediate pillars along each wall
  for (const w of walls) {
    const L = wallLength(w);
    if (L < 0.3) continue;
    // stations along this wall where a pillar already is
    const stations = out
      .map((c) => projectOnWall(c.pt, w))
      .filter((r) => r.d < w.thickness / 2 + 0.05)
      .map((r) => r.t * L)
      .concat([0, L])
      .sort((a, b) => a - b);
    const spans = openingSpans(w, p.openings);
    const tang = (s: number) => wallTangentAt(w, s / L);
    for (let i = 1; i < stations.length; i++) {
      const gap = stations[i] - stations[i - 1];
      if (gap <= spacing + 1e-3) continue;
      const n = Math.ceil(gap / spacing) - 1;
      for (let k = 1; k <= n; k++) {
        let s = stations[i - 1] + (gap * k) / (n + 1);
        // keep clear of openings: shift to the nearer jamb
        for (const [a, b] of spans) {
          const half = size.width / 2 + 0.02;
          if (s > a - half && s < b + half) s = s - (a - half) < b + half - s ? a - half : b + half;
        }
        s = Math.min(L, Math.max(0, s));
        const t = tang(s);
        push(wallPointAt(w, s / L), Math.atan2(t.y, t.x));
      }
    }
  }
  return out.map((c) => makeColumn(levelId, c.pt.x, c.pt.y, { width: size.width, depth: size.depth, rotation: normaliseRot(c.rot), auto: true }));
}

function normaliseRot(r: number): number {
  // pillars are symmetric: keep the rotation within (-45°, 45°]
  let a = r % (Math.PI / 2);
  if (a > Math.PI / 4) a -= Math.PI / 2;
  if (a <= -Math.PI / 4) a += Math.PI / 2;
  return Math.abs(a) < 1e-6 ? 0 : a;
}

/** Wall stations (distance along wall) where pillars sit, including both wall ends if pillars are there. */
export function columnsOnWall(w: Wall, cols: Column[]): number[] {
  const L = wallLength(w);
  return cols
    .map((c) => projectOnWall(c, w))
    .filter((r) => r.d < w.thickness / 2 + 0.12)
    .map((r) => r.t * L)
    .sort((a, b) => a - b);
}

export const vecLen = len;
