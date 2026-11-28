import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// Reusable parametric building blocks. Item-local space: x across the width,
// z across the depth (front faces +z), y up from the floor.

type Mat = THREE.Material;
export type V3 = [number, number, number];

export type LegStyle = 'block' | 'tapered' | 'round' | 'hairpin' | 'sled' | 'bun' | 'plinth' | 'none';
export type HandleStyle = 'bar' | 'knob' | 'cup' | 'edge' | 'none';
export type ArmStyle = 'track' | 'rolled' | 'slope' | 'none';

function prep<T extends THREE.Object3D>(o: T): T {
  o.traverse((c) => {
    c.castShadow = true;
    c.receiveShadow = true;
  });
  return o;
}

const UP = new THREE.Vector3(0, 1, 0);

export class Kit {
  g: THREE.Group;
  constructor(g?: THREE.Group) {
    this.g = g ?? new THREE.Group();
  }

  add<T extends THREE.Object3D>(o: T): T {
    this.g.add(prep(o));
    return o;
  }

  /** Child kit with its own transform. */
  sub(x = 0, y = 0, z = 0, ry = 0): Kit {
    const k = new Kit();
    k.g.position.set(x, y, z);
    k.g.rotation.y = ry;
    this.g.add(k.g);
    return k;
  }

  /** Box with its bottom face at y. */
  box(w: number, h: number, d: number, x: number, y: number, z: number, m: Mat, ry = 0): THREE.Mesh {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(Math.max(w, 0.002), Math.max(h, 0.002), Math.max(d, 0.002)), m);
    mesh.position.set(x, y + h / 2, z);
    if (ry) mesh.rotation.y = ry;
    return this.add(mesh);
  }

  /** Rounded box (cushions, mattresses, soft furniture), bottom at y. */
  soft(w: number, h: number, d: number, x: number, y: number, z: number, m: Mat, radius = 0.04): THREE.Mesh {
    const r = Math.max(0.002, Math.min(radius, w / 2.05, h / 2.05, d / 2.05));
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(Math.max(w, 0.01), Math.max(h, 0.01), Math.max(d, 0.01), 3, r), m);
    mesh.position.set(x, y + h / 2, z);
    return this.add(mesh);
  }

  cyl(rt: number, rb: number, h: number, x: number, y: number, z: number, m: Mat, seg = 20, open = false, thetaStart = 0, thetaLen = Math.PI * 2): THREE.Mesh {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(Math.max(rt, 0.001), Math.max(rb, 0.001), Math.max(h, 0.001), seg, 1, open, thetaStart, thetaLen), m);
    mesh.position.set(x, y + h / 2, z);
    return this.add(mesh);
  }

  sphere(r: number, x: number, y: number, z: number, m: Mat, sx = 1, sy = 1, sz = 1): THREE.Mesh {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), m);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    return this.add(mesh);
  }

  /** Round bar between two points. */
  tube(a: V3, b: V3, r: number, m: Mat, seg = 10): THREE.Mesh {
    const va = new THREE.Vector3(...a);
    const vb = new THREE.Vector3(...b);
    const len = va.distanceTo(vb);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, Math.max(len, 0.001), seg), m);
    mesh.position.copy(va).add(vb).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(UP, vb.clone().sub(va).normalize());
    return this.add(mesh);
  }

  /** Square bar between two points. */
  bar(a: V3, b: V3, s: number, m: Mat): THREE.Mesh {
    const va = new THREE.Vector3(...a);
    const vb = new THREE.Vector3(...b);
    const len = va.distanceTo(vb);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(s, Math.max(len, 0.001), s), m);
    mesh.position.copy(va).add(vb).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(UP, vb.clone().sub(va).normalize());
    return this.add(mesh);
  }

  /** Smooth tube through a list of points. */
  pipe(points: V3[], r: number, m: Mat, closed = false): THREE.Mesh {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed);
    return this.add(new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(8, points.length * 8), r, 8, closed), m));
  }

  torus(r: number, tube: number, x: number, y: number, z: number, m: Mat, arc = Math.PI * 2, rx = Math.PI / 2, ry = 0): THREE.Mesh {
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 8, 32, arc), m);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, 0);
    return this.add(mesh);
  }

  /** Revolved profile; points are (radius, y). */
  lathe(profile: [number, number][], x: number, y: number, z: number, m: Mat, seg = 28): THREE.Mesh {
    const mesh = new THREE.Mesh(new THREE.LatheGeometry(profile.map(([r, yy]) => new THREE.Vector2(Math.max(r, 0.0005), yy)), seg), m);
    mesh.position.set(x, y, z);
    return this.add(mesh);
  }

  /** Plan-shape prism: outline in (x, z), extruded up from y by h. */
  prism(outline: [number, number][], h: number, y: number, m: Mat, bevel = 0): THREE.Mesh {
    const shape = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -z)));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: Math.max(h - bevel * 2, 0.001), bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 24 });
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.y = y + bevel;
    return this.add(mesh);
  }

  /** Flat panel facing +z (screens, mirrors, art), centred at (x, y, z). */
  panel(w: number, h: number, x: number, y: number, z: number, m: Mat): THREE.Mesh {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    mesh.position.set(x, y, z);
    mesh.castShadow = false;
    this.g.add(mesh);
    return mesh;
  }

  legs(style: LegStyle, w: number, d: number, h: number, m: Mat, inset = 0.05, size = 0.045) {
    if (style === 'none' || h <= 0.001) return;
    const pts: [number, number][] = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ];
    if (style === 'plinth') {
      this.box(w - inset * 2, h, d - inset * 2, 0, 0, 0, m);
      return;
    }
    if (style === 'sled') {
      for (const sx of [-1, 1]) {
        const x = sx * (w / 2 - inset);
        this.tube([x, 0.01, -d / 2 + inset], [x, 0.01, d / 2 - inset], size / 3, m);
        this.tube([x, 0.01, -d / 2 + inset], [x, h, -d / 2 + inset], size / 3, m);
        this.tube([x, 0.01, d / 2 - inset], [x, h, d / 2 - inset], size / 3, m);
      }
      return;
    }
    for (const [sx, sz] of pts) {
      const x = sx * (w / 2 - inset);
      const z = sz * (d / 2 - inset);
      switch (style) {
        case 'block':
          this.box(size, h, size, x, 0, z, m);
          break;
        case 'tapered': {
          const leg = this.cyl(size * 0.5, size * 0.28, h, x, 0, z, m, 10);
          leg.rotation.z = -sx * 0.08;
          leg.rotation.x = sz * 0.08;
          break;
        }
        case 'round':
          this.cyl(size / 2, size / 2, h, x, 0, z, m, 12);
          break;
        case 'bun':
          this.sphere(Math.min(h, size * 1.2) / 2, x, Math.min(h, size * 1.2) / 2, z, m, 1, 0.9, 1);
          break;
        case 'hairpin':
          this.tube([x - sx * 0.04, h, z], [x, 0.005, z], 0.006, m, 6);
          this.tube([x + sx * 0.0, h, z - sz * 0.04], [x, 0.005, z], 0.006, m, 6);
          break;
      }
    }
  }

  /** Door/drawer pull at (x, y, z) on a front face. */
  handle(style: HandleStyle, x: number, y: number, z: number, m: Mat, vertical = true, len = 0.14) {
    switch (style) {
      case 'bar':
        if (vertical) {
          this.box(0.012, len, 0.012, x, y - len / 2, z + 0.022, m);
          this.box(0.01, 0.01, 0.022, x, y + len / 2 - 0.015, z + 0.011, m);
          this.box(0.01, 0.01, 0.022, x, y - len / 2 + 0.005, z + 0.011, m);
        } else {
          this.box(len, 0.012, 0.012, x, y, z + 0.022, m);
          this.box(0.01, 0.01, 0.022, x - len / 2 + 0.01, y, z + 0.011, m);
          this.box(0.01, 0.01, 0.022, x + len / 2 - 0.01, y, z + 0.011, m);
        }
        break;
      case 'knob':
        this.sphere(0.016, x, y, z + 0.02, m);
        break;
      case 'cup':
        this.box(vertical ? 0.03 : len * 0.7, vertical ? len * 0.5 : 0.025, 0.015, x, y - (vertical ? len * 0.25 : 0.012), z + 0.008, m);
        break;
      case 'edge':
        if (vertical) this.box(0.015, len * 1.4, 0.02, x, y - len * 0.7, z + 0.01, m);
        else this.box(len * 1.4, 0.015, 0.02, x, y, z + 0.01, m);
        break;
      case 'none':
        break;
    }
  }

  /** Cabinet carcass with door or drawer fronts. Fronts face +z. */
  carcass(o: {
    w: number;
    h: number;
    d: number;
    x?: number;
    y?: number;
    z?: number;
    body: Mat;
    front: Mat;
    handleMat: Mat;
    handle: HandleStyle;
    doors?: number;
    drawers?: number;
    open?: boolean;
    interior?: Mat;
    shelves?: number;
    gap?: number;
  }) {
    const { w, h, d, body, front, handleMat, handle } = o;
    const x0 = o.x ?? 0;
    const y0 = o.y ?? 0;
    const z0 = o.z ?? 0;
    const t = 0.018;
    const gap = o.gap ?? 0.004;
    // sides, top, bottom, back
    this.box(t, h, d, x0 - w / 2 + t / 2, y0, z0, body);
    this.box(t, h, d, x0 + w / 2 - t / 2, y0, z0, body);
    this.box(w - t * 2, t, d, x0, y0 + h - t, z0, body);
    this.box(w - t * 2, t, d, x0, y0, z0, body);
    this.box(w - t * 2, h - t * 2, 0.008, x0, y0 + t, z0 - d / 2 + 0.004, o.interior ?? body);
    const shelves = o.shelves ?? 0;
    for (let i = 1; i <= shelves; i++) this.box(w - t * 2, t, d - 0.03, x0, y0 + (h * i) / (shelves + 1), z0 + 0.01, o.interior ?? body);
    const zf = z0 + d / 2;
    const drawers = o.drawers ?? 0;
    const doors = o.doors ?? 0;
    if (drawers > 0) {
      const dh = h / drawers;
      for (let i = 0; i < drawers; i++) {
        const pull = o.open && i === drawers - 1 ? d * 0.55 : 0;
        const y = y0 + i * dh;
        const g = this.sub(x0, 0, pull);
        if (pull) {
          g.box(w - t * 2 - 0.01, dh * 0.7, d - 0.04, 0, y + 0.02, zf - d / 2 - 0.01, o.interior ?? body);
        }
        g.box(w - gap * 2, dh - gap * 2, 0.02, 0, y + gap, zf + 0.01, front);
        g.handle(handle, 0, y + dh / 2 + (handle === 'edge' ? dh / 2 - 0.02 : 0), zf + 0.02, handleMat, false, Math.min(0.3, w * 0.35));
      }
    } else if (doors > 0) {
      const dw = w / doors;
      for (let i = 0; i < doors; i++) {
        const left = i % 2 === 0;
        const hingeX = x0 - w / 2 + dw * i + (left ? 0 : dw);
        const leaf = this.sub(hingeX, 0, zf + 0.01, o.open ? (left ? -1 : 1) * 1.6 : 0);
        const cx = left ? dw / 2 : -dw / 2;
        leaf.box(dw - gap * 2, h - gap * 2, 0.02, cx, y0 + gap, 0, front);
        const hx = left ? dw - 0.05 : -dw + 0.05;
        leaf.handle(handle, hx, y0 + h * 0.55, 0.01, handleMat, true, Math.min(0.3, h * 0.25));
      }
    }
  }

  /** Railing along a polyline (plan points) with per-point heights (bottom of balusters). */
  railing(path: V3[], height: number, style: string, m: Mat, glass: Mat) {
    if (path.length < 2) return;
    const top = path.map(([x, y, z]) => [x, y + height, z] as V3);
    this.pipe(top.length === 2 ? [top[0], lerp3(top[0], top[1], 0.5), top[1]] : top, 0.02, m);
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i];
      const b = path[i + 1];
      const len = Math.hypot(b[0] - a[0], b[2] - a[2]);
      if (style === 'glass') {
        const n = Math.max(1, Math.round(len / 1));
        for (let j = 0; j < n; j++) {
          const p0 = lerp3(a, b, j / n);
          const p1 = lerp3(a, b, (j + 1) / n);
          const mid = lerp3(p0, p1, 0.5);
          const seg = Math.hypot(p1[0] - p0[0], p1[2] - p0[2]);
          const rise = p1[1] - p0[1];
          const pane = new THREE.Mesh(new THREE.BoxGeometry(Math.hypot(seg, rise) - 0.02, height - 0.08, 0.012), glass);
          pane.position.set(mid[0], mid[1] + height / 2 - 0.02, mid[2]);
          pane.rotation.order = 'YZX';
          pane.rotation.y = -Math.atan2(p1[2] - p0[2], p1[0] - p0[0]);
          pane.rotation.z = Math.atan2(rise, seg);
          this.g.add(pane);
        }
      } else {
        const spacing = style === 'wood' ? 0.15 : 0.12;
        const n = Math.max(1, Math.round(len / spacing));
        for (let j = 0; j <= n; j++) {
          const p = lerp3(a, b, j / n);
          if (style === 'wood') this.bar([p[0], p[1], p[2]], [p[0], p[1] + height, p[2]], 0.035, m);
          else this.tube([p[0], p[1], p[2]], [p[0], p[1] + height, p[2]], 0.009, m, 6);
        }
      }
    }
  }
}

export function lerp3(a: V3, b: V3, t: number): V3 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** Sagging sling surface between two rails (joali netting). */
export function slingGeometry(width: number, a: { y: number; z: number }, b: { y: number; z: number }, sag: number, repeatX: number, repeatY: number): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, 1, 6, 12);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const t = 0.5 - pos.getY(i); // 0 at rail a, 1 at rail b
    const y = a.y + (b.y - a.y) * t - Math.sin(t * Math.PI) * sag;
    const z = a.z + (b.z - a.z) * t;
    const xs = pos.getX(i) * (1 - Math.sin(t * Math.PI) * 0.04);
    pos.setXYZ(i, xs, y, z);
    uv.setXY(i, uv.getX(i) * repeatX, uv.getY(i) * repeatY);
  }
  geo.computeVertexNormals();
  return geo;
}

export function mark(o: THREE.Object3D, anim: { kind: 'spin'; speed: number; axis?: 'y' | 'z' } | { kind: 'sway'; amp: number; period: number }) {
  o.userData.anim = anim;
  return o;
}
