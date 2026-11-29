import * as THREE from 'three';
import type { Level } from '../../core/types';
import { TIMBER, FINISHES, panelJoints, type CeilingGrid, type Seg } from '../../ceiling/ceiling';
import { solid } from '../materials3d';
import { buildCeiling } from './walls';

/** Adds an oriented box along a plan segment: width across it, from y0 to y1. */
function box(pos: number[], s: Seg, width: number, y0: number, y1: number) {
  const dx = s.b.x - s.a.x;
  const dz = s.b.y - s.a.y;
  const L = Math.hypot(dx, dz);
  if (L < 1e-4) return;
  const ux = dx / L;
  const uz = dz / L;
  const nx = -uz * (width / 2);
  const nz = ux * (width / 2);
  const a = { x: s.a.x, z: s.a.y };
  const b = { x: s.b.x, z: s.b.y };
  const P = (e: typeof a, side: number, y: number) => [e.x + nx * side, y, e.z + nz * side];
  const q = (p1: number[], p2: number[], p3: number[], p4: number[]) => pos.push(...p1, ...p2, ...p3, ...p1, ...p3, ...p4);
  const a0L = P(a, 1, y0), a0R = P(a, -1, y0), a1L = P(a, 1, y1), a1R = P(a, -1, y1);
  const b0L = P(b, 1, y0), b0R = P(b, -1, y0), b1L = P(b, 1, y1), b1R = P(b, -1, y1);
  q(a1L, b1L, b1R, a1R);
  q(a0L, a0R, b0R, b0L);
  q(a0L, b0L, b1L, a1L);
  q(a0R, a1R, b1R, b0R);
  q(a0L, a1L, a1R, a0R);
  q(b0L, b0R, b1R, b1L);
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

/**
 * The ceiling stage: the pine grid at ceiling height (main joists, cross battens and the
 * perimeter batten on the walls), the hangers going up to the roof, and the board under it
 * shown see-through so the grid stays visible from above.
 */
export function buildCeilingGrid(g: CeilingGrid, level: Level | undefined): THREE.Group {
  const out = new THREE.Group();
  out.name = `ceiling-grid ${g.room.name}`;
  const h = g.height;
  const J = TIMBER[g.spec.joist];
  const B = TIMBER[g.spec.batten];
  const timberPos: number[] = [];
  for (const s of g.joists) box(timberPos, s, J.b, h, h + J.d);
  for (const s of g.battens) box(timberPos, s, B.b, h, h + B.d);
  // perimeter batten fixed along the walls
  for (const s of g.perimeter) box(timberPos, s, B.b, h, h + B.d);
  out.add(meshFrom(timberPos, solid('#c9a16a', 0.85)));

  if (g.hangers.length) {
    const top = Math.max((level?.height ?? 3) + 0.25, h + J.d + 0.45);
    const len = top - (h + J.d);
    const geo = new THREE.BoxGeometry(0.03, len, 0.012);
    const mat = solid('#9ca3af', 0.5, 0.6);
    const inst = new THREE.InstancedMesh(geo, mat, g.hangers.length);
    const m4 = new THREE.Matrix4();
    g.hangers.forEach((p, i) => {
      m4.makeTranslation(p.x, h + J.d + len / 2, p.y);
      inst.setMatrixAt(i, m4);
    });
    inst.instanceMatrix.needsUpdate = true;
    out.add(inst);
  }

  // Underside: solid panels/boards, seen from inside the room looking up.
  const under = buildCeilingBoard(g);
  under.position.y = h - 0.002;
  out.add(under);
  // Top side: a faint see-through board so the grid reads clearly from above.
  const top = buildCeiling(g.room);
  // materials are cached and shared, so ask for a dedicated one rather than editing it
  top.material = solid(boardColor(g), 0.9, 0, { transparent: true, opacity: 0.35, side: THREE.BackSide, depthWrite: false });
  top.position.y = h - 0.002;
  top.receiveShadow = false;
  out.add(top);
  out.userData.roomId = g.room.id;
  return out;
}

const boardColor = (g: CeilingGrid) => g.room.ceilingColor || FINISHES[g.spec.finish].color;

/**
 * The finished ceiling seen from below: an opaque board facing down (so it hides the timber
 * grid above it) with the panel joints drawn on for PVC and plywood. Positioned at y = 0.
 */
export function buildCeilingBoard(g: CeilingGrid): THREE.Group {
  const out = new THREE.Group();
  const board = buildCeiling(g.room);
  board.material = solid(boardColor(g), g.spec.finish === 'pvc' ? 0.45 : 0.9);
  out.add(board);
  const joints = panelJoints(g);
  if (joints.length) {
    const pos: number[] = [];
    for (const s of joints) pos.push(s.a.x, -0.002, s.a.y, s.b.x, -0.002, s.b.y);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const col = new THREE.Color(boardColor(g)).multiplyScalar(0.55);
    out.add(new THREE.LineSegments(geo, lineMat(`#${col.getHexString()}`)));
  }
  return out;
}

const lineMats = new Map<string, THREE.LineBasicMaterial>();
function lineMat(color: string) {
  let m = lineMats.get(color);
  if (!m) {
    m = new THREE.LineBasicMaterial({ color });
    lineMats.set(color, m);
  }
  return m;
}
