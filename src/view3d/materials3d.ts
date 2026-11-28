import * as THREE from 'three';
import { FLOOR_MATERIALS, WALL_MATERIALS, patternCanvas, type PatternKind } from '../core/materials';
import type { FloorMaterialId, WallMaterialId } from '../core/types';

const texCache = new Map<string, THREE.CanvasTexture>();
const matCache = new Map<string, THREE.Material>();

export function patternTexture(kind: PatternKind, color?: string, repeat = 1): THREE.CanvasTexture {
  const key = `${kind}|${color ?? ''}|${repeat}`;
  let t = texCache.get(key);
  if (!t) {
    t = new THREE.CanvasTexture(patternCanvas(kind, color, 256));
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    t.repeat.set(repeat, repeat);
    texCache.set(key, t);
  }
  return t;
}

/** Wall material; wall geometry carries UVs already scaled by the material's tile size. */
export function wallMaterial(id: WallMaterialId, color: string): THREE.Material {
  const key = `wall|${id}|${color}`;
  let m = matCache.get(key);
  if (!m) {
    const def = WALL_MATERIALS[id];
    if (id === 'glass') {
      m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.05, metalness: 0, transparent: true, opacity: def.opacity ?? 0.3, side: THREE.DoubleSide, depthWrite: false });
    } else {
      m = new THREE.MeshStandardMaterial({ map: patternTexture(id, color), roughness: def.roughness, metalness: def.metalness });
    }
    matCache.set(key, m);
  }
  return m;
}

export function floorMaterial(id: FloorMaterialId, color: string): THREE.Material {
  const key = `floor|${id}|${color}`;
  let m = matCache.get(key);
  if (!m) {
    const def = FLOOR_MATERIALS[id];
    m = new THREE.MeshStandardMaterial({ map: patternTexture(id, color, 1 / def.tile), roughness: def.roughness, metalness: def.metalness });
    matCache.set(key, m);
  }
  return m;
}

export function solid(color: string, roughness = 0.6, metalness = 0, extra: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  const key = `solid|${color}|${roughness}|${metalness}|${JSON.stringify(extra)}`;
  let m = matCache.get(key) as THREE.MeshStandardMaterial | undefined;
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
    matCache.set(key, m);
  }
  return m;
}

export function glassMaterial(tint = '#bfe6f2', opacity = 0.3): THREE.Material {
  const key = `glass|${tint}|${opacity}`;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshPhysicalMaterial({ color: tint, roughness: 0.04, metalness: 0.1, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false });
    matCache.set(key, m);
  }
  return m;
}

/** Materials are shared and cached; dispose only owned geometry. */
export function disposeObject(obj: THREE.Object3D) {
  obj.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.geometry && !mesh.userData.sharedGeometry) mesh.geometry.dispose();
    const ownMats = mesh.userData.ownMaterial as THREE.Material | THREE.Material[] | undefined;
    if (ownMats) (Array.isArray(ownMats) ? ownMats : [ownMats]).forEach((m) => m.dispose());
  });
}
