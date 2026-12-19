import type { Project, Roof, Vec2 } from '../core/types';
import { boundsOf, cross, dist, dot, norm, offsetPolygon, pointInPolygon, closestPointOnSegment, perp, polygonArea, sub, triangulate } from '../core/geometry';

/**
 * Roof surfaces are a height field over the eave outline.
 *
 * Every footprint edge that slopes owns a plane rising inward at the pitch; the roof is the
 * lowest valid plane at each point (ridges and hips form where planes meet). Reflex corners
 * of L/T/U shapes contribute a valley element (the higher of the two adjacent planes), which
 * approximates the straight-skeleton roof well for typical house shapes. Gable ends simply
 * carry no plane, so the neighbouring slopes run through to the eave.
 */

export interface RoofModel {
  roof: Roof;
  /** Footprint at the outer wall faces, counter-clockwise (positive area). */
  footprint: Vec2[];
  /** Eave line: footprint pushed out by the overhang. */
  eave: Vec2[];
  /** Absolute height of the wall tops (underside of the roof at the wall line). */
  base: number;
  gable: boolean[];
  /** Top surface height at a plan point. */
  height: (p: Vec2) => number;
  /** Id of the plane that forms the roof at p (-1 for flat / mono-pitch). */
  elementAt: (p: Vec2) => number;
  /** Inward distance from footprint edge `id` (the plane's height function before pitch). */
  plane: (id: number, p: Vec2) => number;
  tan: number;
}

/** Top of the walls the roof sits on: level elevation + tallest wall (or the storey height). */
export function roofBase(p: Project, roof: Roof): number {
  const lvl = p.levels.find((l) => l.id === roof.levelId) ?? p.levels[0];
  const walls = p.walls.filter((w) => w.levelId === lvl.id && w.material !== 'boundary');
  const top = walls.length ? Math.max(...walls.map((w) => Math.max(w.height, w.heightEnd))) : lvl.height;
  return lvl.elevation + top;
}

const SLOPE_DIR: Record<Roof['slope'], Vec2> = { down: { x: 0, y: 1 }, up: { x: 0, y: -1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };

function gableFlags(F: Vec2[], ridge: Roof['ridge']): boolean[] {
  const n = F.length;
  const u = F.map((a, i) => norm(sub(F[(i + 1) % n], a)));
  const L = F.map((a, i) => dist(a, F[(i + 1) % n]));
  const convex = F.map((_, i) => cross(u[(i - 1 + n) % n], u[i]) > 0);
  const cc = (i: number) => convex[i] && convex[(i + 1) % n];
  const byAxis = (axis: 'x' | 'y') => u.map((d, i) => cc(i) && (axis === 'x' ? Math.abs(d.y) > 0.7 : Math.abs(d.x) > 0.7));
  if (ridge !== 'auto') return byAxis(ridge);
  const flags = L.map((l, i) => cc(i) && l < L[(i - 1 + n) % n] * 0.99 && l < L[(i + 1) % n] * 0.99);
  if (flags.some(Boolean)) return flags;
  const b = boundsOf(F);
  return byAxis(b.maxX - b.minX >= b.maxY - b.minY ? 'x' : 'y');
}

export function roofModel(base: number, roof: Roof): RoofModel {
  let F = roof.points.map((p) => ({ ...p }));
  if (polygonArea(F) < 0) F.reverse();
  F = F.filter((p, i) => dist(p, F[(i + 1) % F.length]) > 1e-4);
  const n = F.length;
  const o = Math.max(0, roof.overhang);
  const eave = o > 0 ? offsetPolygon(F, -o) : F;
  const tan = roof.type === 'flat' ? 0 : Math.tan((Math.min(75, Math.max(0, roof.pitch)) * Math.PI) / 180);
  const top0 = base + roof.raise + roof.thickness;
  const gable = roof.type === 'gable' ? gableFlags(F, roof.ridge) : F.map(() => false);
  if (gable.every(Boolean)) gable.fill(false);

  if (roof.type === 'flat' || roof.type === 'shed' || n < 3) {
    const s = SLOPE_DIR[roof.slope];
    const maxProj = Math.max(...F.map((v) => dot(v, s)));
    const height = roof.type === 'shed' ? (p: Vec2) => top0 + tan * (maxProj - dot(p, s)) : () => top0;
    return { roof, footprint: F, eave, base, gable, height, elementAt: () => -1, plane: () => 0, tan };
  }

  const u = F.map((a, i) => norm(sub(F[(i + 1) % n], a)));
  const nrm = u.map((d) => perp(d)); // inward for CCW
  const L = F.map((a, i) => dist(a, F[(i + 1) % n]));
  const reflex = F.map((_, i) => cross(u[(i - 1 + n) % n], u[i]) < -1e-9);
  const eps = 1e-6;

  const evalAt = (p: Vec2): { s: number; id: number } => {
    const d = new Array<number>(n);
    const t = new Array<number>(n);
    for (let i = 0; i < n; i++) {
      const q = sub(p, F[i]);
      d[i] = dot(q, nrm[i]);
      t[i] = dot(q, u[i]) / L[i];
    }
    let best = Infinity;
    let id = -1;
    for (let i = 0; i < n; i++) {
      if (gable[i]) continue;
      if (d[i] < -o - 0.05) continue;
      const j0 = (i - 1 + n) % n; // previous edge (start vertex i)
      const j1 = (i + 1) % n; // next edge (end vertex i+1)
      const rs = reflex[i];
      const re = reflex[j1];
      if (t[i] < 0 && rs) continue;
      if (t[i] > 1 && re) continue;
      if (rs && d[i] < 0 && d[j0] < 0) continue;
      if (re && d[i] < 0 && d[j1] < 0) continue;
      if (d[i] < best - eps) {
        best = d[i];
        id = i;
      }
    }
    for (let v = 0; v < n; v++) {
      if (!reflex[v]) continue;
      const a = (v - 1 + n) % n;
      const b = v;
      const inWedge = (t[a] > 1 && t[b] < 0) || (d[a] < 0 && d[b] < 0);
      if (!inWedge) continue;
      const val = gable[a] && gable[b] ? Infinity : gable[a] ? d[b] : gable[b] ? d[a] : Math.max(d[a], d[b]);
      if (val < -o - 0.05) continue;
      if (val < best - eps) {
        best = val;
        id = val === d[a] ? a : b;
      }
    }
    if (!Number.isFinite(best)) {
      // outside every element's region (should only happen just beyond the eave)
      for (let i = 0; i < n; i++) if (!gable[i] && d[i] < best) {
        best = d[i];
        id = i;
      }
    }
    return { s: best, id };
  };
  return {
    roof,
    footprint: F,
    eave,
    base,
    gable,
    tan,
    height: (p) => top0 + tan * evalAt(p).s,
    elementAt: (p) => evalAt(p).id,
    plane: (id, p) => dot(sub(p, F[id]), nrm[id]),
  };
}

// ---------------------------------------------------------------------------
// Meshing

/** Clips a polygon to an axis-aligned rectangle (Sutherland–Hodgman). */
function clipRect(poly: Vec2[], x0: number, y0: number, x1: number, y1: number): Vec2[] {
  const planes: [(p: Vec2) => number][] = [[(p) => p.x - x0], [(p) => x1 - p.x], [(p) => p.y - y0], [(p) => y1 - p.y]];
  let out = poly;
  for (const [f] of planes) {
    if (!out.length) break;
    const inp = out;
    out = [];
    for (let i = 0; i < inp.length; i++) {
      const a = inp[i];
      const b = inp[(i + 1) % inp.length];
      const fa = f(a);
      const fb = f(b);
      if (fa >= 0) out.push(a);
      if ((fa >= 0) !== (fb >= 0)) {
        const k = fa / (fa - fb);
        out.push({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
      }
    }
  }
  return out;
}

export function cellSize(eave: Vec2[]): number {
  const b = boundsOf(eave);
  const ext = Math.max(b.maxX - b.minX, b.maxY - b.minY);
  return Math.min(0.25, Math.max(0.06, ext / 110));
}

function clipHalf(poly: Vec2[], f: (p: Vec2) => number): Vec2[] {
  const out: Vec2[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const fa = f(a);
    const fb = f(b);
    if (fa >= 0) out.push(a);
    if ((fa >= 0) !== (fb >= 0)) {
      const k = fa / (fa - fb);
      out.push({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
    }
  }
  // A cut through a vertex can emit the same point twice and stall ear clipping.
  return out.filter((p,i)=>dist(p,out[(i+1)%out.length])>1e-9);
}

const centroidOf = (pts: Vec2[]) => ({ x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length });

/** Splits a cell piece along the lines where neighbouring roof planes meet, so creases are exact. */
function splitByPlanes(m: RoofModel, piece: Vec2[]): Vec2[][] {
  const ids = new Set<number>(piece.map(m.elementAt));
  ids.add(m.elementAt(centroidOf(piece)));
  if (ids.size < 2) return [piece];
  const list = [...ids];
  let parts = [piece];
  for (let a = 0; a < list.length; a++)
    for (let b = a + 1; b < list.length; b++) {
      const i = list[a];
      const j = list[b];
      const f = (p: Vec2) => m.plane(i, p) - m.plane(j, p);
      const next: Vec2[][] = [];
      for (const q of parts) {
        const pos = clipHalf(q, f);
        const neg = clipHalf(q, (p) => -f(p));
        if (pos.length >= 3 && Math.abs(polygonArea(pos)) > 1e-10) next.push(pos);
        if (neg.length >= 3 && Math.abs(polygonArea(neg)) > 1e-10) next.push(neg);
      }
      parts = next;
    }
  return parts;
}

// Convex roofs are the lower envelope of their active planes. Clip each
// face once, avoiding duplicate vertices at grid/hip intersections.
function convexFaces(m: RoofModel): Vec2[][] | null {
  const F = m.footprint;
  if (F.length > 64 || F.some((a,i) => {
    const b = F[(i+1)%F.length], c = F[(i+2)%F.length];
    return cross(sub(b,a),sub(c,b)) <= 1e-9;
  })) return null;
  const triangles: Vec2[][] = [];
  for (let i=0;i<F.length;i++) {
    if (m.gable[i]) continue;
    let face = m.eave;
    for (let j=0;j<F.length && face.length;j++) {
      if (i===j || m.gable[j]) continue;
      face = clipHalf(face, p => m.plane(j,p)-m.plane(i,p));
    }
    for (let k=2;k<face.length;k++) {
      const tri = [face[0],face[k-1],face[k]];
      if (Math.abs(polygonArea(tri))>1e-10) triangles.push(tri);
    }
  }
  return triangles;
}

export function uncoveredRoof(project: Project, levelId: string) {
  const roofs = project.roofs.filter(r => r.levelId===levelId);
  if (roofs.length !== 1) return;
  const eave = roofModel(roofBase(project,roofs[0]), roofs[0]).eave;
  const outside = (p: Vec2) => !pointInPolygon(p,eave) &&
    !eave.some((a,i)=>closestPointOnSegment(p,a,eave[(i+1)%eave.length]).d<.01);
  if (project.rooms.some(r=>r.levelId===levelId && r.floor!=='deck' && r.points.some(outside))) return roofs[0];
}

/** Plan triangles covering the eave outline on a fine grid (so ridges and hips come out crisp). */
export function roofPlanTriangles(m: RoofModel): Vec2[][] {
  const E = m.eave;
  if (E.length < 3) return [];
  if (m.roof.type === 'flat' || m.roof.type === 'shed') {
    const idx = triangulate(E);
    const tris: Vec2[][] = [];
    for (let i = 0; i < idx.length; i += 3) tris.push([E[idx[i]], E[idx[i + 1]], E[idx[i + 2]]]);
    return tris;
  }
  const exact = convexFaces(m);
  if (exact) return exact;
  const c = cellSize(E);
  const b = boundsOf(E);
  const tris: Vec2[][] = [];
  for (let x = b.minX; x < b.maxX; x += c) {
    for (let y = b.minY; y < b.maxY; y += c) {
      const piece = clipRect(E, x, y, x + c, y + c);
      if (piece.length < 3 || Math.abs(polygonArea(piece)) < 1e-8) continue;
      const parts = splitByPlanes(m, piece);
      if (parts.length > 1) {
        for (const q of parts) {
          const idx = triangulate(q);
          for (let i = 0; i < idx.length; i += 3) tris.push([q[idx[i]], q[idx[i + 1]], q[idx[i + 2]]]);
        }
        continue;
      }
      if (piece.length === 4 && Math.abs(Math.abs(polygonArea(piece)) - c * c) < 1e-9) {
        // full cell: split along the diagonal that best follows the surface
        const [p0, p1, p2, p3] = piece;
        const h = [p0, p1, p2, p3].map(m.height);
        if (Math.abs(h[0] + h[2] - h[1] - h[3]) < 1e-9 || Math.abs(h[0] - h[2]) <= Math.abs(h[1] - h[3])) {
          tris.push([p0, p1, p2], [p0, p2, p3]);
        } else tris.push([p0, p1, p3], [p1, p2, p3]);
        continue;
      }
      const idx = triangulate(piece);
      for (let i = 0; i < idx.length; i += 3) tris.push([piece[idx[i]], piece[idx[i + 1]], piece[idx[i + 2]]]);
    }
  }
  return tris;
}

export interface RoofStats {
  planArea: number;
  slopeArea: number;
  ridge: number;
  /** Ridge height above the wall tops. */
  rise: number;
}

export function roofStats(m: RoofModel, tris = roofPlanTriangles(m)): RoofStats {
  let slope = 0;
  let ridge = -Infinity;
  for (const [a, b, c] of tris) {
    const ha = m.height(a);
    const hb = m.height(b);
    const hc = m.height(c);
    ridge = Math.max(ridge, ha, hb, hc);
    const u = [b.x - a.x, hb - ha, b.y - a.y];
    const v = [c.x - a.x, hc - ha, c.y - a.y];
    const cx = u[1] * v[2] - u[2] * v[1];
    const cy = u[2] * v[0] - u[0] * v[2];
    const cz = u[0] * v[1] - u[1] * v[0];
    slope += Math.hypot(cx, cy, cz) / 2;
  }
  if (!Number.isFinite(ridge)) ridge = m.base;
  const planArea = Math.abs(polygonArea(m.eave));
  return { planArea, slopeArea: m.roof.type === 'flat' ? planArea : slope, ridge, rise: ridge - m.base };
}

/** Ridge, hip and valley lines in plan, found where the governing plane changes. */
export function roofCreases(m: RoofModel): [Vec2, Vec2][] {
  if (m.roof.type === 'flat' || m.roof.type === 'shed') return [];
  const E = m.eave;
  const c = cellSize(E) * 1.5;
  const b = boundsOf(E);
  const nx = Math.ceil((b.maxX - b.minX) / c);
  const ny = Math.ceil((b.maxY - b.minY) / c);
  const P = (i: number, j: number): Vec2 => ({ x: b.minX + i * c, y: b.minY + j * c });
  const ids: number[][] = [];
  for (let i = 0; i <= nx; i++) {
    ids.push([]);
    for (let j = 0; j <= ny; j++) ids[i].push(m.elementAt(P(i, j)));
  }
  const cross2 = (a: Vec2, ia: number, bb: Vec2): Vec2 => {
    let lo = a;
    let hi = bb;
    for (let k = 0; k < 10; k++) {
      const mid = { x: (lo.x + hi.x) / 2, y: (lo.y + hi.y) / 2 };
      if (m.elementAt(mid) === ia) lo = mid;
      else hi = mid;
    }
    return { x: (lo.x + hi.x) / 2, y: (lo.y + hi.y) / 2 };
  };
  const inside = (p: Vec2) => {
    let ins = false;
    for (let i = 0, j = E.length - 1; i < E.length; j = i++) {
      const a = E[i];
      const q = E[j];
      if (a.y > p.y !== q.y > p.y && p.x < ((q.x - a.x) * (p.y - a.y)) / (q.y - a.y) + a.x) ins = !ins;
    }
    return ins;
  };
  const segs: [Vec2, Vec2][] = [];
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      const corners: [number, number][] = [
        [i, j],
        [i + 1, j],
        [i + 1, j + 1],
        [i, j + 1],
      ];
      const pts: Vec2[] = [];
      for (let k = 0; k < 4; k++) {
        const [ai, aj] = corners[k];
        const [bi, bj] = corners[(k + 1) % 4];
        if (ids[ai][aj] !== ids[bi][bj]) pts.push(cross2(P(ai, aj), ids[ai][aj], P(bi, bj)));
      }
      if (pts.length < 2) continue;
      if (pts.length === 2) segs.push([pts[0], pts[1]]);
      else {
        const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
        const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
        for (const p of pts) segs.push([p, { x: cx, y: cy }]);
      }
    }
  }
  return segs.filter(([a, bb]) => inside(a) || inside(bb));
}
