import * as THREE from 'three';
import type { Item } from '../../core/types';
import { glassMaterial, solid } from '../materials3d';
import { generatorFor } from '../../furniture/registry';
import { buildGenerated } from '../../furniture/build';

// Procedural furniture. Each builder works in item-local space:
// x across the width, z across the depth (front faces +z), y up from the floor.

type Mat = THREE.Material;

class Kit {
  g = new THREE.Group();
  /** Box with its bottom face at y. */
  box(w: number, h: number, d: number, x: number, y: number, z: number, m: Mat, r = 0) {
    const geo = new THREE.BoxGeometry(Math.max(w, 0.001), Math.max(h, 0.001), Math.max(d, 0.001));
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y + h / 2, z);
    if (r) mesh.rotation.y = r;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.g.add(mesh);
    return mesh;
  }
  cyl(rt: number, rb: number, h: number, x: number, y: number, z: number, m: Mat, seg = 20) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m);
    mesh.position.set(x, y + h / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.g.add(mesh);
    return mesh;
  }
  sphere(r: number, x: number, y: number, z: number, m: Mat, sy = 1) {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), m);
    mesh.position.set(x, y, z);
    mesh.scale.y = sy;
    mesh.castShadow = true;
    this.g.add(mesh);
    return mesh;
  }
  legs(w: number, d: number, h: number, inset: number, size: number, m: Mat, round = false) {
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const x = sx * (w / 2 - inset);
        const z = sz * (d / 2 - inset);
        if (round) this.cyl(size / 2, size / 2, h, x, 0, z, m, 10);
        else this.box(size, h, size, x, 0, z, m);
      }
  }
}

const M = {
  wood: () => solid('#8a5a35', 0.6),
  darkWood: () => solid('#4a3222', 0.6),
  metal: () => solid('#a1a1aa', 0.3, 0.85),
  black: () => solid('#1f2023', 0.5, 0.2),
  white: () => solid('#f5f5f4', 0.45),
  ceramic: () => solid('#fbfbfb', 0.15),
  screen: () => solid('#0b0f17', 0.15, 0.4),
  glow: (c: string) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 2.2, roughness: 0.4 }),
};

function chair(k: Kit, x: number, z: number, rot: number, color: string, seatH = 0.46, w = 0.44, d = 0.46) {
  const c = new Kit();
  const m = solid(color, 0.7);
  c.legs(w, d, seatH - 0.04, 0.03, 0.035, M.darkWood());
  c.box(w, 0.05, d, 0, seatH - 0.05, 0, m);
  c.box(w, 0.42, 0.04, 0, seatH, -d / 2 + 0.02, m);
  c.g.position.set(x, 0, z);
  c.g.rotation.y = rot;
  k.g.add(c.g);
}

function sofa(k: Kit, w: number, d: number, h: number, color: string, seats: number) {
  const fabric = solid(color, 0.95);
  const cushion = solid(color, 1);
  const arm = Math.min(0.2, w * 0.1);
  const seatH = Math.min(0.45, h * 0.52);
  k.box(w, 0.08, d, 0, 0, 0, M.darkWood());
  k.box(w, seatH - 0.18, d, 0, 0.08, 0, fabric);
  k.box(w, h - 0.08, d * 0.22, 0, 0.08, -d / 2 + (d * 0.22) / 2, fabric);
  k.box(arm, h * 0.72 - 0.08, d, -w / 2 + arm / 2, 0.08, 0, fabric);
  k.box(arm, h * 0.72 - 0.08, d, w / 2 - arm / 2, 0.08, 0, fabric);
  const sw = (w - arm * 2) / seats;
  for (let i = 0; i < seats; i++) {
    k.box(sw - 0.02, 0.14, d * 0.74, -w / 2 + arm + sw * (i + 0.5), seatH - 0.1, d * 0.11, cushion);
    k.box(sw - 0.06, h * 0.45, 0.14, -w / 2 + arm + sw * (i + 0.5), seatH, -d / 2 + d * 0.22 + 0.07, cushion).rotation.x = -0.12;
  }
}

function bed(k: Kit, w: number, d: number, h: number, color: string, pillows: number) {
  const frame = M.wood();
  k.box(w, 0.3, d, 0, 0.05, 0, frame);
  k.legs(w, d, 0.05, 0.05, 0.06, M.darkWood());
  k.box(w, Math.max(0.5, h), 0.08, 0, 0, -d / 2 + 0.04, frame);
  k.box(w - 0.06, 0.22, d - 0.12, 0, 0.35, 0.03, M.white());
  k.box(w - 0.02, 0.06, d * 0.62, 0, 0.55, d * 0.17, solid(color, 0.95));
  const pw = (w - 0.2) / pillows;
  for (let i = 0; i < pillows; i++) k.box(pw - 0.06, 0.13, 0.35, -w / 2 + 0.1 + pw * (i + 0.5), 0.56, -d / 2 + 0.3, solid('#ffffff', 0.9));
}

function cabinet(k: Kit, w: number, d: number, h: number, color: string, doors: number, top?: Mat) {
  const body = solid(color, 0.55);
  k.box(w, 0.08, d - 0.05, 0, 0, -0.02, M.black());
  k.box(w, h - 0.08 - (top ? 0.04 : 0), d, 0, 0.08, 0, body);
  if (top) k.box(w + 0.02, 0.04, d + 0.03, 0, h - 0.04, 0.01, top);
  const dw = w / doors;
  for (let i = 0; i < doors; i++) {
    k.box(dw - 0.01, h - 0.16 - (top ? 0.04 : 0), 0.02, -w / 2 + dw * (i + 0.5), 0.1, d / 2 + 0.005, solid(color, 0.45));
    k.box(0.012, 0.15, 0.025, -w / 2 + dw * (i + 0.5) + (i % 2 ? -1 : 1) * (dw / 2 - 0.05), h * 0.55, d / 2 + 0.02, M.metal());
  }
}

function desk(k: Kit, w: number, d: number, h: number, color: string, legsMetal = true) {
  k.box(w, 0.035, d, 0, h - 0.035, 0, solid(color, 0.5));
  const leg = legsMetal ? M.metal() : M.wood();
  for (const sx of [-1, 1]) {
    k.box(0.05, h - 0.035, d - 0.1, sx * (w / 2 - 0.05), 0, 0, leg);
  }
  k.box(w - 0.1, 0.3, 0.02, 0, h - 0.33, -d / 2 + 0.06, leg);
}

function monitor(k: Kit, x: number, y: number, z: number) {
  k.box(0.18, 0.02, 0.15, x, y, z, M.black());
  k.box(0.04, 0.25, 0.03, x, y, z - 0.03, M.black());
  k.box(0.56, 0.33, 0.025, x, y + 0.2, z - 0.01, M.screen());
}

function officeChair(k: Kit, color: string, x = 0, z = 0, rot = 0, h = 1.15) {
  const c = new Kit();
  const fabric = solid(color, 0.85);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    c.box(0.3, 0.03, 0.04, Math.cos(a) * 0.15, 0.05, Math.sin(a) * 0.15, M.black(), -a);
    c.sphere(0.03, Math.cos(a) * 0.3, 0.03, Math.sin(a) * 0.3, M.black());
  }
  c.cyl(0.025, 0.025, 0.38, 0, 0.06, 0, M.metal(), 10);
  c.box(0.5, 0.08, 0.48, 0, 0.44, 0.02, fabric);
  c.box(0.46, h - 0.62, 0.06, 0, 0.6, -0.24, fabric).rotation.x = -0.1;
  c.box(0.05, 0.2, 0.3, -0.27, 0.52, 0, M.black());
  c.box(0.05, 0.2, 0.3, 0.27, 0.52, 0, M.black());
  c.g.position.set(x, 0, z);
  c.g.rotation.y = rot;
  k.g.add(c.g);
}

function lamp(k: Kit, color: string) {
  k.g.userData.lightOffset = 0;
  return M.glow(color);
}

function plantPot(k: Kit, w: number, h: number) {
  k.cyl(w * 0.4, w * 0.32, h * 0.32, 0, 0, 0, solid('#d6d3d1', 0.8));
  const leaf = solid('#3f7d32', 0.8);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const l = k.sphere(w * 0.18, Math.cos(a) * w * 0.18, h * 0.45 + (i % 3) * h * 0.15, Math.sin(a) * w * 0.18, leaf, 1.8);
    l.rotation.z = Math.cos(a) * 0.4;
  }
}

export function buildFurniture(item: Item): THREE.Group {
  const gen = generatorFor(item.catalogId);
  if (gen) return buildGenerated(item, gen);
  const k = new Kit();
  const { width: w, depth: d, height: h, color } = item;
  const main = solid(color, 0.7);
  switch (item.catalogId) {
    case 'sofa-3':
      sofa(k, w, d, h, color, 3);
      break;
    case 'office-sofa':
      sofa(k, w, d, h, color, 2);
      break;
    case 'sofa-l': {
      const left = new Kit();
      sofa(left, w, Math.min(0.95, d / 2), h, color, 3);
      left.g.position.z = -d / 2 + Math.min(0.95, d / 2) / 2;
      k.g.add(left.g);
      const fab = solid(color, 0.95);
      const cw = 0.9;
      k.box(cw, 0.42, d - 0.9, w / 2 - cw / 2, 0.08, 0.45, fab);
      k.box(cw - 0.04, 0.12, d - 0.95, w / 2 - cw / 2, 0.42, 0.45, solid(color, 1));
      k.box(0.2, h * 0.72 - 0.08, d - 0.9, w / 2 - 0.1, 0.08, 0.45, fab);
      break;
    }
    case 'armchair':
      sofa(k, w, d, h, color, 1);
      break;
    case 'joali': {
      const frame = M.darkWood();
      for (const sx of [-1, 1]) {
        k.box(0.04, 0.04, d, sx * (w / 2 - 0.03), 0.55, 0, frame).rotation.x = -0.45;
        k.box(0.04, 0.6, 0.04, sx * (w / 2 - 0.03), 0, -d / 2 + 0.08, frame);
        k.box(0.04, 0.85, 0.04, sx * (w / 2 - 0.03), 0, d / 2 - 0.1, frame).rotation.x = 0.35;
      }
      const rope = solid(color, 1);
      for (let i = 0; i < 9; i++) k.box(w - 0.08, 0.012, 0.03, 0, 0.18 + i * 0.075, -d / 2 + 0.14 + i * 0.085, rope);
      break;
    }
    case 'coffee-table':
    case 'side-table':
      k.box(w, 0.04, d, 0, h - 0.04, 0, main);
      k.box(w - 0.06, 0.02, d - 0.06, 0, h * 0.3, 0, main);
      k.legs(w, d, h - 0.04, 0.04, 0.04, M.darkWood());
      break;
    case 'tv-unit':
      cabinet(k, w, d, Math.min(0.5, h * 0.4), color, 3);
      k.box(Math.min(1.45, w * 0.8), 0.82, 0.05, 0, Math.min(0.5, h * 0.4) + 0.08, -d / 2 + 0.12, M.screen());
      k.box(0.3, 0.08, 0.2, 0, Math.min(0.5, h * 0.4), -d / 2 + 0.12, M.black());
      break;
    case 'bookshelf': {
      k.box(w, h, 0.02, 0, 0, -d / 2 + 0.01, main);
      k.box(0.03, h, d, -w / 2 + 0.015, 0, 0, main);
      k.box(0.03, h, d, w / 2 - 0.015, 0, 0, main);
      const shelves = Math.max(3, Math.round(h / 0.38));
      const colors = ['#b91c1c', '#1d4ed8', '#15803d', '#ca8a04', '#7c3aed', '#0f766e', '#e5e7eb'];
      for (let i = 0; i <= shelves; i++) {
        const y = (i * (h - 0.03)) / shelves;
        k.box(w - 0.06, 0.03, d, 0, y, 0, main);
        if (i < shelves) {
          let x = -w / 2 + 0.06;
          let j = i * 3;
          while (x < w / 2 - 0.12) {
            const bw = 0.025 + ((j * 7) % 5) * 0.008;
            const bh = (h / shelves) * (0.6 + ((j * 13) % 4) * 0.08);
            k.box(bw, bh, d * 0.7, x + bw / 2, y + 0.03, 0.02, solid(colors[j % colors.length], 0.8));
            x += bw + 0.004;
            j++;
          }
        }
      }
      break;
    }
    case 'rug':
      k.box(w, Math.max(0.01, h), d, 0, 0, 0, solid(color, 1));
      k.box(w * 0.8, Math.max(0.011, h) + 0.001, d * 0.75, 0, 0, 0, solid('#efe4d0', 1));
      k.box(w * 0.72, Math.max(0.012, h) + 0.002, d * 0.65, 0, 0, 0, solid(color, 1));
      break;
    case 'bed-double':
    case 'bed-king':
      bed(k, w, d, h, color, 2);
      break;
    case 'bed-single':
      bed(k, w, d, h, color, 1);
      break;
    case 'wardrobe':
      cabinet(k, w, d, h, color, Math.max(2, Math.round(w / 0.5)));
      break;
    case 'storage-cabinet':
      cabinet(k, w, d, h, color, 2);
      break;
    case 'nightstand':
    case 'dresser': {
      k.box(w, h - 0.06, d, 0, 0.06, 0, main);
      k.legs(w, d, 0.06, 0.04, 0.04, M.darkWood());
      const drawers = item.catalogId === 'dresser' ? 3 : 2;
      for (let i = 0; i < drawers; i++) {
        const dh = (h - 0.1) / drawers;
        k.box(w - 0.04, dh - 0.02, 0.02, 0, 0.08 + i * dh, d / 2, solid(color, 0.45));
        k.box(0.12, 0.015, 0.02, 0, 0.08 + i * dh + dh / 2, d / 2 + 0.015, M.metal());
      }
      break;
    }
    case 'desk-home':
      desk(k, w, d, h, color, false);
      break;
    case 'kitchen-counter':
      cabinet(k, w, d, h, color, Math.max(2, Math.round(w / 0.6)), solid('#d6d3d1', 0.25));
      break;
    case 'kitchen-island':
      cabinet(k, w, d, h, color, Math.max(2, Math.round(w / 0.6)), solid('#ececec', 0.15));
      k.box(w + 0.02, 0.04, 0.3, 0, h - 0.04, -d / 2 - 0.14, solid('#ececec', 0.15));
      break;
    case 'upper-cabinet':
      k.box(w, h, d, 0, 0, 0, main);
      for (let i = 0; i < Math.max(1, Math.round(w / 0.6)); i++) {
        const n = Math.max(1, Math.round(w / 0.6));
        k.box(w / n - 0.01, h - 0.02, 0.02, -w / 2 + (w / n) * (i + 0.5), 0.01, d / 2, solid(color, 0.45));
      }
      break;
    case 'sink-cabinet':
      cabinet(k, w, d, h, color, 2, solid('#d6d3d1', 0.25));
      k.box(w * 0.55, 0.02, d * 0.5, 0, h, 0, M.metal());
      k.cyl(0.015, 0.015, 0.25, 0, h, -d / 2 + 0.08, M.metal(), 8);
      break;
    case 'fridge':
      k.box(w, h, d, 0, 0, 0, main);
      k.box(w - 0.01, h * 0.62, 0.02, 0, h * 0.37, d / 2, solid(color, 0.25, 0.3));
      k.box(w - 0.01, h * 0.34, 0.02, 0, 0.01, d / 2, solid(color, 0.25, 0.3));
      k.box(0.025, 0.4, 0.04, w / 2 - 0.07, h * 0.5, d / 2 + 0.02, M.metal());
      break;
    case 'stove':
      k.box(w, h - 0.02, d, 0, 0, 0, solid('#d4d4d8', 0.3, 0.6));
      k.box(w - 0.04, h * 0.5, 0.02, 0, 0.12, d / 2, M.black());
      k.box(w, 0.02, d, 0, h - 0.02, 0, M.black());
      for (const [x, z] of [
        [-0.14, -0.14],
        [0.14, -0.14],
        [-0.14, 0.14],
        [0.14, 0.14],
      ])
        k.cyl(0.08, 0.08, 0.012, x * (w / 0.6), h, z * (d / 0.62), solid('#3f3f46', 0.6), 18);
      break;
    case 'toilet':
      k.box(w * 0.9, 0.38, 0.18, 0, 0.38, -d / 2 + 0.09, M.ceramic());
      k.cyl(w * 0.4, w * 0.3, 0.4, 0, 0, 0.06, M.ceramic(), 24).scale.z = 1.35;
      k.cyl(w * 0.45, w * 0.45, 0.03, 0, 0.4, 0.06, M.white(), 24).scale.z = 1.3;
      break;
    case 'vanity':
      cabinet(k, w, d, h - 0.05, color, 2, solid('#e7e5e4', 0.2));
      k.cyl(0.2, 0.16, 0.12, 0, h - 0.05, 0.02, M.ceramic(), 24);
      k.cyl(0.012, 0.012, 0.2, 0, h - 0.05, -d / 2 + 0.06, M.metal(), 8);
      k.box(w * 0.85, 0.7, 0.02, 0, h + 0.25, -d / 2 + 0.01, solid('#dbeef5', 0.05, 0.9));
      break;
    case 'shower':
      k.box(w, 0.06, d, 0, 0, 0, M.ceramic());
      k.box(w, h - 0.06, 0.01, 0, 0.06, d / 2 - 0.005, glassMaterial('#d5eef6', 0.25));
      k.box(0.01, h - 0.06, d, w / 2 - 0.005, 0.06, 0, glassMaterial('#d5eef6', 0.25));
      k.cyl(0.012, 0.012, 1.9, -w / 2 + 0.1, 0.06, -d / 2 + 0.06, M.metal(), 8);
      k.cyl(0.1, 0.1, 0.02, -w / 2 + 0.2, 1.95, -d / 2 + 0.12, M.metal(), 16);
      break;
    case 'bathtub':
      k.box(w, h, d, 0, 0, 0, M.ceramic());
      k.box(w - 0.14, 0.02, d - 0.14, 0, h - 0.019, 0, solid('#cfe9f2', 0.05));
      k.cyl(0.015, 0.015, 0.2, w / 2 - 0.12, h, 0, M.metal(), 8);
      break;
    case 'washing-machine':
      k.box(w, h, d, 0, 0, 0, main);
      k.cyl(0.2, 0.2, 0.03, 0, h * 0.45, d / 2, solid('#64748b', 0.2, 0.6), 24).rotation.x = Math.PI / 2;
      k.box(w - 0.04, 0.1, 0.01, 0, h - 0.12, d / 2 + 0.005, M.black());
      break;
    case 'dining-table-6': {
      k.box(w, 0.045, d, 0, h - 0.045, 0, main);
      k.legs(w, d, h - 0.045, 0.08, 0.07, M.darkWood());
      const per = 2;
      for (let i = 0; i < per; i++) {
        const x = -w / 2 + (w * (i + 0.5)) / per;
        chair(k, x, -d / 2 - 0.12, 0, '#6f4e37');
        chair(k, x, d / 2 + 0.12, Math.PI, '#6f4e37');
      }
      chair(k, -w / 2 - 0.15, 0, Math.PI / 2, '#6f4e37');
      chair(k, w / 2 + 0.15, 0, -Math.PI / 2, '#6f4e37');
      break;
    }
    case 'dining-table-4':
    case 'meeting-table': {
      const r = Math.min(w, d) / 2;
      k.cyl(r, r, 0.04, 0, h - 0.04, 0, main, 32);
      k.cyl(0.05, 0.05, h - 0.04, 0, 0, 0, M.darkWood(), 12);
      k.cyl(0.25, 0.28, 0.03, 0, 0, 0, M.darkWood(), 20);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        if (item.catalogId === 'meeting-table') officeChair(k, '#334155', Math.cos(a) * (r + 0.35), Math.sin(a) * (r + 0.35), -a - Math.PI / 2, 1);
        else chair(k, Math.cos(a) * (r + 0.12), Math.sin(a) * (r + 0.12), -a - Math.PI / 2, '#6f4e37');
      }
      break;
    }
    case 'outdoor-table': {
      const r = Math.min(w, d) * 0.3;
      k.cyl(r, r, 0.04, 0, h - 0.04, 0, main, 28);
      k.cyl(0.04, 0.04, h - 0.04, 0, 0, 0, M.darkWood(), 10);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        chair(k, Math.cos(a) * (r + 0.25), Math.sin(a) * (r + 0.25), -a - Math.PI / 2, color);
      }
      break;
    }
    case 'dining-chair':
      chair(k, 0, 0, 0, color, 0.46, w, d);
      break;
    case 'bar-stool':
      k.cyl(w / 2, w / 2, 0.06, 0, h - 0.06, 0, main, 20);
      k.cyl(0.025, 0.025, h - 0.06, 0, 0, 0, M.metal(), 8);
      k.cyl(0.18, 0.18, 0.02, 0, 0, 0, M.metal(), 20);
      k.cyl(0.15, 0.15, 0.015, 0, h * 0.35, 0, M.metal(), 20);
      break;
    case 'workstation':
    case 'standing-desk':
      desk(k, w, d, h, color);
      monitor(k, 0, h, -d / 2 + 0.18);
      k.box(0.44, 0.02, 0.14, 0, h, 0.05, M.black());
      if (item.catalogId === 'workstation') officeChair(k, '#2b2f36', 0, d / 2 + 0.2, Math.PI);
      break;
    case 'workstation-pod': {
      const dw = w / 2;
      const dd = d / 2;
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) {
          const cx = (sx * dw) / 2;
          const cz = (sz * dd) / 2;
          k.box(dw - 0.02, 0.03, dd - 0.02, cx, 0.72, cz, main);
          k.box(0.04, 0.72, dd - 0.1, cx + (sx * (dw - 0.06)) / 2, 0, cz, M.metal());
          monitor(k, cx, 0.75, cz - sz * (dd / 2 - 0.15));
          officeChair(k, '#2b2f36', cx, cz + sz * (dd / 2 + 0.25), sz > 0 ? Math.PI : 0);
        }
      k.box(w, h - 0.75, 0.04, 0, 0.75, 0, solid('#4d6a8a', 1));
      k.box(0.04, h - 0.75, d, 0, 0.75, 0, solid('#4d6a8a', 1));
      break;
    }
    case 'ergo-chair':
      officeChair(k, color, 0, 0, 0, h);
      break;
    case 'conference-table': {
      k.box(w, 0.05, d, 0, h - 0.05, 0, main);
      k.box(w * 0.6, h - 0.05, 0.3, 0, 0, 0, M.metal());
      const n = Math.max(2, Math.floor(w / 0.8));
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + (w * (i + 0.5)) / n;
        officeChair(k, '#1f2937', x, -d / 2 - 0.3, 0, 1);
        officeChair(k, '#1f2937', x, d / 2 + 0.3, Math.PI, 1);
      }
      officeChair(k, '#1f2937', -w / 2 - 0.35, 0, Math.PI / 2, 1);
      officeChair(k, '#1f2937', w / 2 + 0.35, 0, -Math.PI / 2, 1);
      break;
    }
    case 'whiteboard':
      k.box(w, h, d, 0, 0, 0, M.metal());
      k.box(w - 0.04, h - 0.04, d + 0.005, 0, 0.02, 0, solid('#ffffff', 0.15));
      k.box(w * 0.8, 0.03, 0.06, 0, -0.01, d / 2 + 0.03, M.metal());
      break;
    case 'reception-desk': {
      const front = solid(color, 0.4);
      k.box(w, h, 0.06, 0, 0, -d / 2 + 0.03, front);
      k.box(0.06, h, d, w / 2 - 0.03, 0, 0, front);
      k.box(w + 0.05, 0.04, 0.35, 0, h, -d / 2 + 0.15, solid('#3f3f46', 0.3));
      k.box(w - 0.1, 0.03, 0.6, -0.05, 0.72, -d / 2 + 0.4, solid('#d6d3d1', 0.5));
      k.box(0.6, 0.03, d - 0.4, w / 2 - 0.35, 0.72, 0.15, solid('#d6d3d1', 0.5));
      k.box(w * 0.6, 0.06, 0.02, -w * 0.1, h * 0.55, -d / 2 - 0.001, M.glow('#67e8f9'));
      monitor(k, -0.3, 0.75, -d / 2 + 0.5);
      officeChair(k, '#2b2f36', -0.3, 0, Math.PI);
      break;
    }
    case 'filing-cabinet': {
      k.box(w, h, d, 0, 0, 0, main);
      const n = Math.max(2, Math.round(h / 0.33));
      for (let i = 0; i < n; i++) {
        const dh = h / n;
        k.box(w - 0.03, dh - 0.02, 0.015, 0, i * dh + 0.01, d / 2, solid(color, 0.35, 0.4));
        k.box(0.12, 0.02, 0.025, 0, i * dh + dh * 0.7, d / 2 + 0.015, M.metal());
      }
      break;
    }
    case 'glass-partition':
      k.box(w, 0.05, d, 0, 0, 0, M.metal());
      k.box(w, 0.04, d, 0, h - 0.04, 0, M.metal());
      k.box(w, h - 0.09, 0.012, 0, 0.05, 0, glassMaterial(color, 0.3));
      k.box(w, 0.08, 0.014, 0, 1.1, 0, solid('#ffffff', 0.6, 0, { transparent: true, opacity: 0.6 }));
      break;
    case 'acoustic-partition':
      k.box(w, h, d, 0, 0.05, 0, solid(color, 1));
      k.box(0.04, 0.05, 0.4, -w / 2 + 0.2, 0, 0, M.metal());
      k.box(0.04, 0.05, 0.4, w / 2 - 0.2, 0, 0, M.metal());
      break;
    case 'printer':
      k.box(w, h * 0.7, d, 0, 0, 0, main);
      k.box(w, h * 0.3, d * 0.7, 0, h * 0.7, -d * 0.15, solid('#cbd5e1', 0.5));
      k.box(w * 0.3, 0.02, d * 0.2, w * 0.25, h, d * 0.15, M.black());
      break;
    case 'planter':
      plantPot(k, w, h);
      break;
    case 'sun-lounger': {
      const frame = solid('#8a6243', 0.7);
      k.legs(w, d, 0.25, 0.05, 0.05, frame);
      k.box(w, 0.05, d * 0.65, 0, 0.25, d * 0.17, frame);
      k.box(w - 0.04, 0.06, d * 0.63, 0, 0.3, d * 0.17, solid(color, 0.95));
      const back = k.box(w - 0.04, 0.06, d * 0.36, 0, 0.42, -d * 0.3, solid(color, 0.95));
      back.rotation.x = 0.6;
      break;
    }
    case 'parasol': {
      k.cyl(0.025, 0.025, h, 0, 0, 0, M.wood(), 8);
      k.cyl(0.25, 0.3, 0.06, 0, 0, 0, M.black(), 16);
      const canopy = new THREE.Mesh(new THREE.ConeGeometry(w / 2, 0.55, 12, 1, true), solid(color, 0.95, 0, { side: THREE.DoubleSide }));
      canopy.position.y = h - 0.25;
      canopy.castShadow = true;
      k.g.add(canopy);
      break;
    }
    case 'hammock': {
      const post = M.darkWood();
      k.cyl(0.06, 0.07, h, -w / 2 + 0.08, 0, 0, post, 10);
      k.cyl(0.06, 0.07, h, w / 2 - 0.08, 0, 0, post, 10);
      const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-w / 2 + 0.1, h - 0.15, 0), new THREE.Vector3(0, 0.1, 0), new THREE.Vector3(w / 2 - 0.1, h - 0.15, 0));
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, d * 0.32, 10, false), solid(color, 1));
      tube.scale.z = 0.35;
      tube.castShadow = true;
      k.g.add(tube);
      break;
    }
    case 'pool': {
      const tile = solid('#e5f4f8', 0.3);
      const rim = 0.25;
      k.box(w, 0.1, rim, 0, 0, -d / 2 + rim / 2, tile);
      k.box(w, 0.1, rim, 0, 0, d / 2 - rim / 2, tile);
      k.box(rim, 0.1, d, -w / 2 + rim / 2, 0, 0, tile);
      k.box(rim, 0.1, d, w / 2 - rim / 2, 0, 0, tile);
      const water = new THREE.Mesh(new THREE.BoxGeometry(w - rim * 2, 0.04, d - rim * 2), new THREE.MeshPhysicalMaterial({ color: '#2fb4d8', roughness: 0.05, metalness: 0.1, transmission: 0, transparent: true, opacity: 0.85, clearcoat: 1 }));
      water.position.y = 0.06;
      water.receiveShadow = true;
      water.userData.ownMaterial = water.material;
      k.g.add(water);
      break;
    }
    case 'stair-straight': {
      const steps = Math.max(4, Math.round(h / 0.17));
      const run = d / steps;
      const mat = solid(color, 0.7);
      for (let i = 0; i < steps; i++) {
        const sh = ((i + 1) * h) / steps;
        k.box(w, 0.04, run + 0.02, 0, sh - 0.04, d / 2 - run * (i + 0.5), mat);
        k.box(w, sh - 0.04, run, 0, 0, d / 2 - run * (i + 0.5), solid(color, 0.9));
      }
      k.box(0.04, 0.9, 0.04, w / 2 - 0.02, 0, d / 2 - 0.02, M.metal());
      const rail = k.box(0.04, 0.04, Math.hypot(d, h), w / 2 - 0.02, h / 2 + 0.88, 0, M.metal());
      rail.position.y = h / 2 + 0.9;
      rail.rotation.x = Math.atan2(h, d);
      break;
    }
    case 'stair-l': {
      const fw = Math.min(1, w / 2);
      const total = Math.max(8, Math.round(h / 0.17));
      const n1 = Math.floor(total / 2);
      const n2 = total - n1 - 1;
      const sh = h / total;
      const mat = solid(color, 0.8);
      const run1 = (d - fw) / n1;
      for (let i = 0; i < n1; i++) k.box(fw, sh * (i + 1), run1, -w / 2 + fw / 2, 0, d / 2 - run1 * (i + 0.5), mat);
      k.box(fw, sh * (n1 + 1), fw, -w / 2 + fw / 2, 0, -d / 2 + fw / 2, mat);
      const run2 = (w - fw) / n2;
      for (let i = 0; i < n2; i++) k.box(run2, sh * (n1 + 2 + i), fw, -w / 2 + fw + run2 * (i + 0.5), 0, -d / 2 + fw / 2, mat);
      break;
    }
    case 'stair-spiral': {
      const steps = Math.max(10, Math.round(h / 0.19));
      const r = Math.min(w, d) / 2;
      k.cyl(0.07, 0.07, h + 0.9, 0, 0, 0, M.metal(), 12);
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * Math.PI * 1.75;
        const tread = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.04, 16, 1, false, a, (Math.PI * 2) / 12), solid(color, 0.5, 0.5));
        tread.position.y = ((i + 1) * h) / steps - 0.02;
        tread.castShadow = true;
        tread.receiveShadow = true;
        k.g.add(tread);
        k.cyl(0.012, 0.012, 0.9, Math.sin(a + 0.25) * (r - 0.03), ((i + 1) * h) / steps, Math.cos(a + 0.25) * (r - 0.03), M.metal(), 6);
      }
      break;
    }
    case 'column-square':
      k.box(w, h, d, 0, 0, 0, main);
      break;
    case 'column-round':
      k.cyl(w / 2, w / 2, h, 0, 0, 0, main, 24);
      break;
    case 'slab':
      k.box(w, h, d, 0, 0, 0, solid(color, 0.9));
      break;
    case 'ceiling-light':
      k.cyl(w / 2, w / 2.2, h, 0, 0, 0, lamp(k, '#fff7e0'), 24);
      break;
    case 'pendant-light':
      k.cyl(0.006, 0.006, h, 0, 0, 0, M.black(), 6);
      k.cyl(w * 0.15, w / 2, w * 0.45, 0, -0.01, 0, solid(color, 0.4, 0.4, { side: THREE.DoubleSide }), 24);
      k.sphere(0.05, 0, 0.04, 0, lamp(k, '#ffd79a'));
      break;
    case 'spot-light':
      k.cyl(w / 2, w / 2, h, 0, 0, 0, solid(color, 0.3, 0.6), 16);
      k.cyl(w / 2.6, w / 2.6, 0.005, 0, -0.004, 0, lamp(k, '#fffaf0'), 16);
      break;
    case 'floor-lamp':
      k.cyl(0.15, 0.17, 0.03, 0, 0, 0, M.black(), 20);
      k.cyl(0.012, 0.012, h - 0.3, 0, 0.03, 0, M.metal(), 8);
      k.cyl(0.12, w / 2, 0.3, 0, h - 0.3, 0, solid(color, 0.9, 0, { side: THREE.DoubleSide, transparent: true, opacity: 0.92 }), 20);
      k.sphere(0.05, 0, h - 0.2, 0, lamp(k, '#ffe1b0'));
      break;
    case 'garden-light':
      k.cyl(w / 2, w / 2, h, 0, 0, 0, M.black(), 12);
      k.cyl(w / 2.2, w / 2.2, 0.12, 0, h - 0.17, 0, lamp(k, '#ffe2b0'), 12);
      break;
    default:
      k.box(w, h, d, 0, 0, 0, main);
  }
  return k.g;
}
