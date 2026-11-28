import type { Vec2, Wall } from './types';

export const v = (x: number, y: number): Vec2 => ({ x, y });
export const add = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x + b.x, y: a.y + b.y });
export const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, y: a.y - b.y });
export const scale = (a: Vec2, s: number): Vec2 => ({ x: a.x * s, y: a.y * s });
export const dot = (a: Vec2, b: Vec2) => a.x * b.x + a.y * b.y;
export const cross = (a: Vec2, b: Vec2) => a.x * b.y - a.y * b.x;
export const len = (a: Vec2) => Math.hypot(a.x, a.y);
export const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);
export const lerp = (a: Vec2, b: Vec2, t: number): Vec2 => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
export const norm = (a: Vec2): Vec2 => {
  const l = len(a) || 1;
  return { x: a.x / l, y: a.y / l };
};
/** Perpendicular (rotated +90° in screen space). */
export const perp = (a: Vec2): Vec2 => ({ x: -a.y, y: a.x });
export const rotate = (p: Vec2, ang: number): Vec2 => {
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c };
};
export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
export const snap = (x: number, step: number) => Math.round(x / step) * step;

interface ArcInfo {
  c: Vec2;
  r: number;
  a0: number;
  sweep: number;
}

export function wallArc(w: Pick<Wall, 'a' | 'b' | 'bulge'>): ArcInfo | null {
  const chord = dist(w.a, w.b);
  if (Math.abs(w.bulge) < 1e-3 || chord < 1e-6) return null;
  const half = chord / 2;
  const s = w.bulge;
  const r = (half * half + s * s) / (2 * Math.abs(s));
  const m = lerp(w.a, w.b, 0.5);
  const n = perp(norm(sub(w.b, w.a)));
  const peak = add(m, scale(n, s));
  const c = add(m, scale(n, s - Math.sign(s) * r));
  const a0 = Math.atan2(w.a.y - c.y, w.a.x - c.x);
  const mag = 4 * Math.atan(Math.abs(s) / half);
  // Choose the sweep direction that passes through the peak point.
  const mid1 = { x: c.x + r * Math.cos(a0 + mag / 2), y: c.y + r * Math.sin(a0 + mag / 2) };
  const mid2 = { x: c.x + r * Math.cos(a0 - mag / 2), y: c.y + r * Math.sin(a0 - mag / 2) };
  const sweep = dist(mid1, peak) < dist(mid2, peak) ? mag : -mag;
  return { c, r, a0, sweep };
}

export function wallLength(w: Pick<Wall, 'a' | 'b' | 'bulge'>): number {
  const arc = wallArc(w);
  if (!arc) return dist(w.a, w.b);
  return arc.r * Math.abs(arc.sweep);
}

export function wallPointAt(w: Pick<Wall, 'a' | 'b' | 'bulge'>, t: number): Vec2 {
  const arc = wallArc(w);
  if (!arc) return lerp(w.a, w.b, t);
  const ang = arc.a0 + arc.sweep * t;
  return { x: arc.c.x + arc.r * Math.cos(ang), y: arc.c.y + arc.r * Math.sin(ang) };
}

/** Unit tangent (direction of travel a→b) at parameter t. */
export function wallTangentAt(w: Pick<Wall, 'a' | 'b' | 'bulge'>, t: number): Vec2 {
  const arc = wallArc(w);
  if (!arc) return norm(sub(w.b, w.a));
  const ang = arc.a0 + arc.sweep * t;
  const s = Math.sign(arc.sweep);
  return { x: -Math.sin(ang) * s, y: Math.cos(ang) * s };
}

/** Polyline along the wall centre, sampled densely for arcs. */
export function wallPolyline(w: Pick<Wall, 'a' | 'b' | 'bulge'>, t0 = 0, t1 = 1): Vec2[] {
  const arc = wallArc(w);
  if (!arc) return [lerp(w.a, w.b, t0), lerp(w.a, w.b, t1)];
  const n = Math.max(2, Math.ceil(Math.abs(arc.sweep) * (t1 - t0) * 16));
  const pts: Vec2[] = [];
  for (let i = 0; i <= n; i++) pts.push(wallPointAt(w, t0 + ((t1 - t0) * i) / n));
  return pts;
}

/** Closed outline polygon of a wall piece (between params t0..t1), with given thickness. */
export function wallOutline(w: Pick<Wall, 'a' | 'b' | 'bulge'>, thickness: number, t0 = 0, t1 = 1): Vec2[] {
  const arc = wallArc(w);
  const n = arc ? Math.max(2, Math.ceil(Math.abs(arc.sweep) * (t1 - t0) * 16)) : 1;
  const left: Vec2[] = [];
  const right: Vec2[] = [];
  for (let i = 0; i <= n; i++) {
    const t = t0 + ((t1 - t0) * i) / n;
    const p = wallPointAt(w, t);
    const nn = perp(wallTangentAt(w, t));
    left.push(add(p, scale(nn, thickness / 2)));
    right.push(sub(p, scale(nn, thickness / 2)));
  }
  return [...left, ...right.reverse()];
}

export function closestPointOnSegment(p: Vec2, a: Vec2, b: Vec2): { point: Vec2; t: number; d: number } {
  const ab = sub(b, a);
  const l2 = dot(ab, ab);
  const t = l2 === 0 ? 0 : clamp(dot(sub(p, a), ab) / l2, 0, 1);
  const point = lerp(a, b, t);
  return { point, t, d: dist(p, point) };
}

/** Nearest point on a wall's centre line: returns param t (0..1 by length) and distance. */
export function projectOnWall(p: Vec2, w: Pick<Wall, 'a' | 'b' | 'bulge'>): { t: number; d: number; point: Vec2 } {
  const arc = wallArc(w);
  if (!arc) {
    const r = closestPointOnSegment(p, w.a, w.b);
    return { t: r.t, d: r.d, point: r.point };
  }
  const pts = wallPolyline(w);
  let best = { t: 0, d: Infinity, point: w.a };
  const n = pts.length - 1;
  for (let i = 0; i < n; i++) {
    const r = closestPointOnSegment(p, pts[i], pts[i + 1]);
    if (r.d < best.d) best = { t: (i + r.t) / n, d: r.d, point: r.point };
  }
  return best;
}

export function polygonArea(pts: Vec2[]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % pts.length];
    a += p.x * q.y - q.x * p.y;
  }
  return a / 2;
}

export function polygonCentroid(pts: Vec2[]): Vec2 {
  const a = polygonArea(pts);
  if (Math.abs(a) < 1e-9) {
    const s = pts.reduce((acc, p) => add(acc, p), v(0, 0));
    return scale(s, 1 / Math.max(1, pts.length));
  }
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % pts.length];
    const f = p.x * q.y - q.x * p.y;
    cx += (p.x + q.x) * f;
    cy += (p.y + q.y) * f;
  }
  return { x: cx / (6 * a), y: cy / (6 * a) };
}

export function polygonPerimeter(pts: Vec2[]): number {
  let s = 0;
  for (let i = 0; i < pts.length; i++) s += dist(pts[i], pts[(i + 1) % pts.length]);
  return s;
}

export function pointInPolygon(p: Vec2, pts: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i];
    const b = pts[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Inset (positive d) or outset a simple polygon with mitred corners. */
export function offsetPolygon(pts: Vec2[], d: number): Vec2[] {
  if (pts.length < 3) return pts;
  const ccw = polygonArea(pts) > 0;
  const sign = ccw ? 1 : -1;
  const out: Vec2[] = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const n1 = scale(perp(norm(sub(p1, p0))), sign);
    const n2 = scale(perp(norm(sub(p2, p1))), sign);
    const bis = norm(add(n1, n2));
    const cosHalf = Math.max(0.2, dot(bis, n1));
    out.push(add(p1, scale(bis, d / cosHalf)));
  }
  return out;
}

export function boundsOf(points: Vec2[]): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  if (!isFinite(minX)) return { minX: -5, minY: -5, maxX: 5, maxY: 5 };
  return { minX, minY, maxX, maxY };
}

/** Corners of a rotated rectangle centred at (x, y). */
export function rectCorners(x: number, y: number, w: number, d: number, rot: number): Vec2[] {
  const hw = w / 2;
  const hd = d / 2;
  return [v(-hw, -hd), v(hw, -hd), v(hw, hd), v(-hw, hd)].map((p) => add(rotate(p, rot), v(x, y)));
}

/** Triangulates a simple polygon (ear clipping). Returns index triples. */
export function triangulate(pts: Vec2[]): number[] {
  const n = pts.length;
  if (n < 3) return [];
  const idx = Array.from({ length: n }, (_, i) => i);
  if (polygonArea(pts) < 0) idx.reverse();
  const tris: number[] = [];
  let guard = 0;
  while (idx.length > 3 && guard++ < 5000) {
    let earFound = false;
    for (let i = 0; i < idx.length; i++) {
      const i0 = idx[(i - 1 + idx.length) % idx.length];
      const i1 = idx[i];
      const i2 = idx[(i + 1) % idx.length];
      const a = pts[i0];
      const b = pts[i1];
      const c = pts[i2];
      if (cross(sub(b, a), sub(c, b)) <= 1e-12) continue;
      let contains = false;
      for (const j of idx) {
        if (j === i0 || j === i1 || j === i2) continue;
        if (pointInTriangle(pts[j], a, b, c)) {
          contains = true;
          break;
        }
      }
      if (contains) continue;
      tris.push(i0, i1, i2);
      idx.splice(i, 1);
      earFound = true;
      break;
    }
    if (!earFound) break;
  }
  if (idx.length === 3) tris.push(idx[0], idx[1], idx[2]);
  return tris;
}

function pointInTriangle(p: Vec2, a: Vec2, b: Vec2, c: Vec2): boolean {
  const d1 = cross(sub(b, a), sub(p, a));
  const d2 = cross(sub(c, b), sub(p, b));
  const d3 = cross(sub(a, c), sub(p, c));
  const neg = d1 < 0 || d2 < 0 || d3 < 0;
  const pos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(neg && pos);
}

export function uid(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-3)}`;
}
