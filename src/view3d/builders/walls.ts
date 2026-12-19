import * as THREE from 'three';
import type { Opening, Project, Room, Wall } from '../../core/types';
import { perp, wallLength, wallPointAt, wallTangentAt, wallArc, triangulate, polygonArea } from '../../core/geometry';
import { isJoined, wallHeightAt, wallSpans } from '../../core/wallUtils';
import { WALL_MATERIALS } from '../../core/materials';
import { floorMaterial, glassMaterial, solid, wallMaterial } from '../materials3d';
import { isDoor } from '../../core/factory';

type HeightFn = (t: number) => number;

/**
 * Extrudes a wall piece between params t0..t1, from bottom(t) to top(t).
 * World mapping: plan (x, y) → (x, elevation + h, y).
 */
function strip(w: Wall, t0: number, t1: number, bottom: HeightFn, top: HeightFn, tile: number, out: { pos: number[]; uv: number[] }, caps = true) {
  const arc = wallArc(w);
  const L = wallLength(w);
  const sloped = Math.abs(w.height - w.heightEnd) > 1e-3;
  const n = arc ? Math.max(2, Math.ceil(Math.abs(arc.sweep) * (t1 - t0) * 24)) : sloped ? 4 : 1;
  const half = w.thickness / 2;
  const L_: number[][] = [];
  const R_: number[][] = [];
  const S: number[] = [];
  const B: number[] = [];
  const T: number[] = [];
  for (let i = 0; i <= n; i++) {
    const t = t0 + ((t1 - t0) * i) / n;
    const p = wallPointAt(w, t);
    const nn = perp(wallTangentAt(w, t));
    L_.push([p.x + nn.x * half, p.y + nn.y * half]);
    R_.push([p.x - nn.x * half, p.y - nn.y * half]);
    S.push(t * L);
    B.push(bottom(t));
    T.push(top(t));
  }
  const pushTri = (a: number[], b: number[], c: number[], ua: number[], ub: number[], uc: number[]) => {
    out.pos.push(...a, ...b, ...c);
    out.uv.push(...ua, ...ub, ...uc);
  };
  const quad = (a: number[], b: number[], c: number[], d: number[], ua: number[], ub: number[], uc: number[], ud: number[]) => {
    pushTri(a, b, c, ua, ub, uc);
    pushTri(a, c, d, ua, uc, ud);
  };
  for (let i = 0; i < n; i++) {
    const [lx0, ly0] = L_[i];
    const [lx1, ly1] = L_[i + 1];
    const [rx0, ry0] = R_[i];
    const [rx1, ry1] = R_[i + 1];
    const u0 = S[i] / tile;
    const u1 = S[i + 1] / tile;
    // left face (outward +n)
    quad([lx0, B[i], ly0], [lx1, B[i + 1], ly1], [lx1, T[i + 1], ly1], [lx0, T[i], ly0], [u0, B[i] / tile], [u1, B[i + 1] / tile], [u1, T[i + 1] / tile], [u0, T[i] / tile]);
    // right face (outward -n)
    quad([rx0, B[i], ry0], [rx0, T[i], ry0], [rx1, T[i + 1], ry1], [rx1, B[i + 1], ry1], [u0, B[i] / tile], [u0, T[i] / tile], [u1, T[i + 1] / tile], [u1, B[i + 1] / tile]);
    // Plan Y is world Z. Walk along the left edge first so the cap faces up.
    quad([lx0,T[i],ly0], [lx1,T[i+1],ly1], [rx1,T[i+1],ry1], [rx0,T[i],ry0],
      [u0,0], [u1,0], [u1,w.thickness/tile], [u0,w.thickness/tile]);
    // Close the base too, so isolated walls and lintels are solid from below.
    quad([lx0,B[i],ly0], [rx0,B[i],ry0], [rx1,B[i+1],ry1], [lx1,B[i+1],ly1],
      [u0,0], [u0,w.thickness/tile], [u1,w.thickness/tile], [u1,0]);
  }
  if (caps) {
    const th = w.thickness / tile;
    const [lx, ly] = L_[0];
    const [rx, ry] = R_[0];
    quad([lx, B[0], ly], [lx, T[0], ly], [rx, T[0], ry], [rx, B[0], ry], [0, B[0] / tile], [0, T[0] / tile], [th, T[0] / tile], [th, B[0] / tile]);
    const [lx2, ly2] = L_[n];
    const [rx2, ry2] = R_[n];
    quad([lx2, B[n], ly2], [rx2, B[n], ry2], [rx2, T[n], ry2], [lx2, T[n], ly2], [0, B[n] / tile], [th, B[n] / tile], [th, T[n] / tile], [0, T[n] / tile]);
  }
}

export function buildWallGeometry(w: Wall, project: Project): THREE.BufferGeometry {
  const out = { pos: [] as number[], uv: [] as number[] };
  const tile = WALL_MATERIALS[w.material]?.tile ?? 2;
  const spans = wallSpans(w, project.openings, isJoined(project, w, 'a'), isJoined(project, w, 'b'));
  const top: HeightFn = (t) => wallHeightAt(w, t);
  const zero: HeightFn = () => 0;
  for (const s of spans) {
    if (!s.opening) {
      strip(w, s.t0, s.t1, zero, top, tile, out);
      continue;
    }
    const o = s.opening;
    const sill = Math.max(0, o.sill);
    const head = sill + o.height;
    if (sill > 0.01) strip(w, s.t0, s.t1, zero, () => sill, tile, out, false);
    // lintel above the opening, follows the sloped top
    strip(w, s.t0, s.t1, () => head, (t) => Math.max(head, top(t)), tile, out, false);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out.pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(out.uv, 2));
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------------------
// Doors & windows

function box(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, cast = true): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = true;
  return m;
}

export function buildOpening(o: Opening, w: Wall, framesOnly = false): THREE.Group {
  const g = new THREE.Group();
  const p = wallPointAt(w, o.t);
  const t = wallTangentAt(w, o.t);
  g.position.set(p.x, 0, p.y);
  // local x along the wall, local z across it
  g.rotation.y = -Math.atan2(t.y, t.x);
  const frameMat = solid('#f4f1ea', 0.5);
  const darkFrame = solid('#3f3f46', 0.4, 0.5);
  const wood = solid('#8a5a35', 0.55);
  const glass = glassMaterial('#cde8f2', 0.28);
  const th = w.thickness;
  const fw = 0.05;
  const W = o.width;
  const H = o.height;
  const sill = o.sill;
  const flip = o.flip ? -1 : 1;

  if (o.kind === 'opening') return g;
  // frame
  const fm = framesOnly ? wood : o.kind === 'door-glass' || o.kind === 'door-sliding' || !isDoor(o.kind) ? darkFrame : frameMat;
  g.add(box(fw, H, th + 0.02, fm, -W / 2 + fw / 2, sill + H / 2, 0));
  g.add(box(fw, H, th + 0.02, fm, W / 2 - fw / 2, sill + H / 2, 0));
  g.add(box(W, fw, th + 0.02, fm, 0, sill + H - fw / 2, 0));
  if (framesOnly) {
    // construction stage: just the frame set into the wall
    if (!isDoor(o.kind)) g.add(box(W, fw, th + 0.02, fm, 0, sill + fw / 2, 0));
    return g;
  }

  if (!isDoor(o.kind)) {
    g.add(box(W, fw, th + 0.04, fm, 0, sill + fw / 2, 0));
    // sill ledge
    g.add(box(W + 0.08, 0.03, th + 0.12, solid('#e7e5e4', 0.6), 0, sill - 0.015, 0));
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(W - fw * 2, H - fw * 2), glass);
    pane.position.set(0, sill + H / 2, 0);
    g.add(pane);
    if (o.kind === 'window' || o.kind === 'window-wide') {
      const mullions = o.kind === 'window-wide' ? 2 : 1;
      for (let i = 1; i <= mullions; i++) g.add(box(0.035, H - fw * 2, 0.05, fm, -W / 2 + (W * i) / (mullions + 1), sill + H / 2, 0));
      g.add(box(W - fw * 2, 0.035, 0.05, fm, 0, sill + H * 0.62, 0));
    }
    return g;
  }

  const leafT = 0.045;
  if (o.kind === 'door-sliding') {
    const pw = W / 2 + 0.05;
    const ph = H - fw;
    for (const side of [-1, 1]) {
      const pane = new THREE.Group();
      const bar = 0.04;
      pane.add(box(bar, ph, 0.04, darkFrame, -pw / 2 + bar / 2, ph / 2, 0, false));
      pane.add(box(bar, ph, 0.04, darkFrame, pw / 2 - bar / 2, ph / 2, 0, false));
      pane.add(box(pw, bar, 0.04, darkFrame, 0, bar / 2, 0, false));
      pane.add(box(pw, bar, 0.04, darkFrame, 0, ph - bar / 2, 0, false));
      const gl = new THREE.Mesh(new THREE.PlaneGeometry(pw - bar * 2, ph - bar * 2), glass);
      gl.position.set(0, ph / 2, 0);
      pane.add(gl);
      pane.position.set(side * (W / 4 - 0.025), 0, side * 0.03);
      g.add(pane);
    }
    return g;
  }

  const leaves = o.kind === 'door-double' ? 2 : 1;
  const lw = (W - fw * 2) / leaves;
  for (let i = 0; i < leaves; i++) {
    const hingeX = i === 0 ? -W / 2 + fw : W / 2 - fw;
    const dir = i === 0 ? 1 : -1;
    const pivot = new THREE.Group();
    pivot.position.set(hingeX, 0, (flip * th) / 2 - flip * leafT);
    const open = 0.35; // slightly ajar so the door reads in 3D
    pivot.rotation.y = dir * flip * open * -1;
    if (o.kind === 'door-glass') {
      const gl = new THREE.Mesh(new THREE.BoxGeometry(lw, H - fw, 0.012), glass);
      gl.position.set((dir * lw) / 2, (H - fw) / 2, 0);
      pivot.add(gl);
      pivot.add(box(0.03, 0.5, 0.03, solid('#d4d4d8', 0.2, 0.9), dir * (lw - 0.08), 1.0, 0.03));
    } else {
      const leaf = box(lw, H - fw, leafT, wood, (dir * lw) / 2, (H - fw) / 2, 0);
      pivot.add(leaf);
      const handle = box(0.12, 0.02, 0.05, solid('#c0c0c0', 0.25, 0.9), dir * (lw - 0.1), 1.0, flip * 0.04);
      pivot.add(handle);
    }
    g.add(pivot);
  }
  return g;
}

// ---------------------------------------------------------------------------
// Floors, slabs & ceilings

function shapeFrom(points: { x: number; y: number }[], flipY: boolean): THREE.Shape {
  const pts = polygonArea(points) < 0 ? [...points].reverse() : points;
  const s = new THREE.Shape();
  pts.forEach((p, i) => (i === 0 ? s.moveTo(p.x, flipY ? -p.y : p.y) : s.lineTo(p.x, flipY ? -p.y : p.y)));
  s.closePath();
  return s;
}

export function buildFloor(r: Room, slab: number): THREE.Mesh {
  let geom: THREE.BufferGeometry;
  if (slab > 0.001) {
    geom = new THREE.ExtrudeGeometry(shapeFrom(r.points, true), { depth: slab, bevelEnabled: false });
    geom.rotateX(-Math.PI / 2);
    geom.translate(0, -slab, 0);
  } else {
    geom = new THREE.ShapeGeometry(shapeFrom(r.points, true));
    geom.rotateX(-Math.PI / 2);
  }
  // world-space UVs so textures keep real scale
  const pos = geom.getAttribute('position');
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = pos.getX(i);
    uv[i * 2 + 1] = pos.getZ(i);
  }
  geom.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geom.computeVertexNormals();
  const m = new THREE.Mesh(geom, floorMaterial(r.floor, r.floorColor));
  m.receiveShadow = true;
  m.castShadow = slab > 0.001;
  return m;
}

export function buildCeiling(r: Room): THREE.Mesh {
  const geom = new THREE.ShapeGeometry(shapeFrom(r.points, false));
  geom.rotateX(Math.PI / 2);
  const m = new THREE.Mesh(geom, solid(r.ceilingColor, 0.9));
  m.receiveShadow = true;
  return m;
}

/** Flat polygon triangulated with our own ear-clipper (used for terrain-free outlines). */
export function polygonGeometry(points: { x: number; y: number }[], y = 0): THREE.BufferGeometry {
  const idx = triangulate(points);
  const pos: number[] = [];
  points.forEach((p) => pos.push(p.x, y, p.y));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function wallMaterialFor(w: Wall) {
  return wallMaterial(w.material, w.color);
}
