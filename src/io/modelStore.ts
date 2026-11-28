import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';

// Imported 3D models are stored as raw bytes in IndexedDB (localStorage is too small)
// and referenced from the project by id.

export interface StoredModel {
  id: string;
  name: string;
  format: 'glb' | 'gltf' | 'obj';
  data: ArrayBuffer;
}

const DB = 'fps-models';
const STORE = 'models';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function putModel(m: StoredModel): Promise<void> {
  const db = await open();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(m);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getModel(id: string): Promise<StoredModel | undefined> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE).objectStore(STORE).get(id);
    req.onsuccess = () => resolve(req.result as StoredModel | undefined);
    req.onerror = () => reject(req.error);
  });
}

export async function allModels(): Promise<StoredModel[]> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE).objectStore(STORE).getAll();
    req.onsuccess = () => resolve(req.result as StoredModel[]);
    req.onerror = () => reject(req.error);
  });
}

export function formatOf(name: string): StoredModel['format'] | null {
  const ext = name.toLowerCase().split('.').pop();
  return ext === 'glb' || ext === 'gltf' || ext === 'obj' ? ext : null;
}

export async function parseModel(m: StoredModel): Promise<THREE.Object3D> {
  if (m.format === 'obj') {
    const text = new TextDecoder().decode(m.data);
    const obj = new OBJLoader().parse(text);
    obj.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mesh.material = mats.map((mm) => {
          const c = (mm as THREE.MeshPhongMaterial).color?.getHex?.() ?? 0xcccccc;
          return new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 });
        })[0];
      }
    });
    return obj;
  }
  const loader = new GLTFLoader();
  const data = m.format === 'gltf' ? new TextDecoder().decode(m.data) : m.data;
  const gltf = await loader.parseAsync(data, '');
  return gltf.scene;
}

const parsed = new Map<string, Promise<THREE.Object3D>>();

/** Loads (once) and returns a fresh clone of a stored model. */
export async function loadModelClone(id: string): Promise<THREE.Object3D | null> {
  let p = parsed.get(id);
  if (!p) {
    p = getModel(id).then((m) => {
      if (!m) throw new Error('missing model');
      return parseModel(m);
    });
    parsed.set(id, p);
  }
  try {
    const obj = await p;
    return obj.clone(true);
  } catch {
    parsed.delete(id);
    return null;
  }
}

export function measure(obj: THREE.Object3D): THREE.Vector3 {
  const b = new THREE.Box3().setFromObject(obj);
  return b.getSize(new THREE.Vector3());
}

/** Wraps an object so it fits exactly into w×h×d with its base on y=0, centred on x/z. */
export function fitInto(obj: THREE.Object3D, w: number, h: number, d: number): THREE.Group {
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const inner = new THREE.Group();
  obj.position.sub(new THREE.Vector3(center.x, box.min.y, center.z));
  inner.add(obj);
  inner.scale.set(w / Math.max(size.x, 1e-4), h / Math.max(size.y, 1e-4), d / Math.max(size.z, 1e-4));
  const g = new THREE.Group();
  g.add(inner);
  g.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
  });
  return g;
}

function toBase64(buf: ArrayBuffer): string {
  let s = '';
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

function fromBase64(b64: string): ArrayBuffer {
  const s = atob(b64);
  const bytes = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
  return bytes.buffer;
}

export interface EmbeddedModel {
  id: string;
  name: string;
  format: StoredModel['format'];
  base64: string;
}

export async function embedModels(ids: string[]): Promise<EmbeddedModel[]> {
  const out: EmbeddedModel[] = [];
  for (const id of new Set(ids)) {
    const m = await getModel(id);
    if (m) out.push({ id: m.id, name: m.name, format: m.format, base64: toBase64(m.data) });
  }
  return out;
}

export async function restoreModels(list: EmbeddedModel[]): Promise<void> {
  for (const m of list) await putModel({ id: m.id, name: m.name, format: m.format, data: fromBase64(m.base64) });
}
