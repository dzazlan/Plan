import {defaults, layout, sizeSolar} from '../../core/solar';
import * as THREE from 'three';
import type { Project, Roof, Vec2 } from '../../core/types';
import { cross, dist, norm, offsetPolygon, perp, polygonArea, sub } from '../../core/geometry';
import { ELEMENT_PHASE, phaseIndex, structuralMembers, type ElementKind, type Member, type Phase } from '../../structure/elements';
import { roofBase, roofModel, roofPlanTriangles, type RoofModel } from '../../structure/roof';
import { solid } from '../materials3d';

const COLORS: Record<ElementKind, string> = {
  pad: '#8d8880',
  strip: '#97928a',
  fwall: '#9aa3ad',
  plinth: '#aaa59d',
  column: '#bdb8af',
  ring: '#b3aea5',
  lintel: '#c6c1b8',
};

/** Prism along a member: 8 corners, 6 quads, flat normals. Plan (x, y) → world (x, h, y). */
function prismGeometry(m: Member): THREE.BufferGeometry {
  const d = norm(sub(m.b, m.a));
  const n = perp(d);
  const h = m.width / 2;
  const P = (end: 0 | 1, side: 1 | -1, top: boolean): number[] => {
    const base = end ? m.b : m.a;
    const y = top ? m.top[end] : m.bottom[end];
    return [base.x + n.x * h * side, y, base.y + n.y * h * side];
  };
  const pos: number[] = [];
  const quad = (a: number[], b: number[], c: number[], e: number[]) => pos.push(...a, ...b, ...c, ...a, ...c, ...e);
  const a0L = P(0, 1, false), a0R = P(0, -1, false), a1L = P(0, 1, true), a1R = P(0, -1, true);
  const b0L = P(1, 1, false), b0R = P(1, -1, false), b1L = P(1, 1, true), b1R = P(1, -1, true);
  quad(a1L, b1L, b1R, a1R); // top
  quad(a0L, a0R, b0R, b0L); // bottom
  quad(a0L, b0L, b1L, a1L); // left
  quad(a0R, a1R, b1R, b0R); // right
  quad(a0L, a1L, a1R, a0R); // start cap
  quad(b0L, b0R, b1R, b1L); // end cap
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

function rebars(m: Member, length: number, mat: THREE.Material, out: THREE.Group) {
  const d = norm(sub(m.b, m.a));
  const n = perp(d);
  const L = dist(m.a, m.b);
  const c = { x: (m.a.x + m.b.x) / 2, y: (m.a.y + m.b.y) / 2 };
  const ix = L / 2 - 0.045;
  const iy = m.width / 2 - 0.045;
  const geo = new THREE.CylinderGeometry(0.008, 0.008, length, 6);
  for (const sx of [-1, 1])
    for (const sy of [-1, 1]) {
      const bar = new THREE.Mesh(geo, mat);
      bar.position.set(c.x + d.x * ix * sx + n.x * iy * sy, m.top[0] + length / 2, c.y + d.y * ix * sx + n.y * iy * sy);
      out.add(bar);
    }
  geo.userData.shared = false;
}

export interface StructureBuildOptions {
  phase: Phase;
  visibleLevels: Set<string>;
}

/** Foundations, pillars, beams and lintels for the current construction phase. */
export function buildStructure(p: Project, o: StructureBuildOptions): THREE.Group {
  const g = new THREE.Group();
  g.name = 'structure';
  const idx = phaseIndex(o.phase);
  const finished = o.phase === 'all';
  const members = structuralMembers(p);
  const lowest = [...p.levels].sort((a, b) => a.elevation - b.elevation)[0];
  const plinthTop = (lowest?.elevation ?? 0) + p.structure.plinthTop;
  const steel = solid('#7c4a2d', 0.5, 0.6);
  for (const m of members) {
    if (!o.visibleLevels.has(m.levelId)) continue;
    if (finished) {
      if (m.kind !== 'column') continue;
      // finished pillars read as plastered pilasters above the floor
      const fm: Member = { ...m, bottom: [Math.max(m.bottom[0], plinthTop), Math.max(m.bottom[1], plinthTop)] };
      const mesh = new THREE.Mesh(prismGeometry(fm), solid('#efece6', 0.9));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);
      continue;
    }
    if (phaseIndex(ELEMENT_PHASE[m.kind]) > idx) continue;
    let mm = m;
    if (m.kind === 'column' && o.phase === 'foundation') {
      // only the starter stub up to the plinth, with bars sticking out
      if (m.levelId !== lowest?.id) continue;
      mm = { ...m, top: [plinthTop, plinthTop] };
      rebars(mm, 0.6, steel, g);
    }
    const mesh = new THREE.Mesh(prismGeometry(mm), solid(COLORS[m.kind], 0.92));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.structure = m.kind;
    if (m.columnId) mesh.userData.columnId = m.columnId;
    g.add(mesh);
  }
  return g;
}

// ---------------------------------------------------------------------------
// Roofs

function roofSurface(m: RoofModel, tris: Vec2[][], dy: number, up: boolean): number[] {
  const pos: number[] = [];
  for (const t of tris) {
    let [a, b, c] = t;
    if (cross(sub(b, a), sub(c, a)) < 0) [b, c] = [c, b];
    const pts = up ? [a, c, b] : [a, b, c];
    for (const q of pts) pos.push(q.x, m.height(q) + dy, q.y);
  }
  return pos;
}

/** Vertical band under a polyline: from `bottom(p)` to `top(p)`, sampled every ~cell. */
function band(poly: Vec2[], closed: boolean, bottom: (p: Vec2) => number, top: (p: Vec2) => number, step = 0.15): number[] {
  const pos: number[] = [];
  const n = closed ? poly.length : poly.length - 1;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const k = Math.max(1, Math.ceil(dist(a, b) / step));
    for (let j = 0; j < k; j++) {
      const p0 = { x: a.x + ((b.x - a.x) * j) / k, y: a.y + ((b.y - a.y) * j) / k };
      const p1 = { x: a.x + ((b.x - a.x) * (j + 1)) / k, y: a.y + ((b.y - a.y) * (j + 1)) / k };
      const b0 = bottom(p0), b1 = bottom(p1), t0 = top(p0), t1 = top(p1);
      if (t0 - b0 < 0.005 && t1 - b1 < 0.005) continue;
      pos.push(p0.x, b0, p0.y, p1.x, b1, p1.y, p1.x, Math.max(b1, t1), p1.y, p0.x, b0, p0.y, p1.x, Math.max(b1, t1), p1.y, p0.x, Math.max(b0, t0), p0.y);
    }
  }
  return pos;
}

function meshFrom(pos: number[], mat: THREE.Material): THREE.Mesh {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export function buildRoof(p: Project, roof: Roof): THREE.Group {
  const g = new THREE.Group();
  g.userData.roofId = roof.id;
  if (roof.points.length < 3) return g;
  const base = roofBase(p, roof);
  const m = roofModel(base, roof);
  const energy = { ...defaults, ...p.energy };
  const selected = p.roofs.find(r => r.id === energy.roofId) ?? p.roofs[0];
  if (roof.type === 'flat' && energy.showArray === 1 && selected?.id === roof.id) {
    const cells = layout(roof.points, energy) ?? [];
    const { count } = sizeSolar(energy, cells.length);
    const frame = solid('#96acbd', .4, .6);
    const glass = solid('#153862', .22, .25);
    const unit = new THREE.BoxGeometry();
    for (const c of cells.slice(0, count)) {
      const x = c.x + c.w / 2, z = c.y + c.h / 2;
      const y = m.height({x, y:z});
      const rail = new THREE.Mesh(unit, frame);
      rail.scale.set(c.w, .06, c.h);
      rail.position.set(x, y + .08, z);
      const panel = new THREE.Mesh(unit, glass);
      panel.scale.set(c.w - .045, .012, c.h - .045);
      panel.position.set(x, y + .116, z);
      g.add(rail, panel);
    }
  }
  const tris = roofPlanTriangles(m);
  const rough = roof.covering === 'sheet' ? 0.45 : roof.covering === 'tile' ? 0.8 : 0.9;
  const metal = roof.covering === 'sheet' ? 0.35 : 0;
  const top = solid(roof.color, rough, metal, { side: THREE.DoubleSide, flatShading: true });
  const under = solid('#e7e2d8', 0.9, 0, { side: THREE.DoubleSide });
  const T = roof.thickness;
  g.add(meshFrom(roofSurface(m, tris, 0, true), top));
  g.add(meshFrom(roofSurface(m, tris, -T, false), under));
  // fascia round the eave
  const E = polygonArea(m.eave) < 0 ? [...m.eave].reverse() : m.eave;
  g.add(meshFrom(band(E, true, (q) => m.height(q) - T, (q) => m.height(q)), solid(roof.type === 'flat' ? '#d6d3cc' : '#f4f1ea', 0.7, 0, { side: THREE.DoubleSide })));
  // gable / mono-pitch infill walls on the wall line, from the wall tops up to the roof underside
  const wallLine = offsetPolygon(m.footprint, 0.075);
  const infill = band(wallLine, true, () => base, (q) => m.height(q) - T, 0.1);
  if (infill.length) g.add(meshFrom(infill, solid('#efece6', 0.9, 0, { side: THREE.DoubleSide })));
  // parapet for flat roofs
  if (roof.type === 'flat' && roof.parapet > 0.01) {
    // parapet stands on the wall line; any overhang stays as a slab ledge outside it
    const outer = offsetPolygon(m.footprint, 0.001);
    const inner = offsetPolygon(m.footprint, 0.15);
    const topH = base + roof.raise + T + roof.parapet;
    const par = solid('#efece6', 0.9, 0, { side: THREE.DoubleSide });
    g.add(meshFrom(band(outer, true, () => base + roof.raise + T, () => topH), par));
    g.add(meshFrom(band(inner, true, () => base + roof.raise + T, () => topH), par));
    // coping
    const cap: number[] = [];
    for (let i = 0; i < outer.length; i++) {
      const a = outer[i], b = outer[(i + 1) % outer.length], c = inner[(i + 1) % inner.length], d = inner[i];
      cap.push(a.x, topH, a.y, c.x, topH, c.y, b.x, topH, b.y, a.x, topH, a.y, d.x, topH, d.y, c.x, topH, c.y);
    }
    g.add(meshFrom(cap, par));
  }
  return g;
}
