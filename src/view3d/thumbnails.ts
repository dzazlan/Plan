import * as THREE from 'three';
import { buildFurniture } from './builders/furniture';
import { plantGeometry, plantMaterial } from './builders/plants';
import { catalogEntry } from '../core/catalog';
import { makeItem } from '../core/factory';
import type { Item, PlantSpecies } from '../core/types';
import { disposeObject } from './materials3d';

// Renders catalog thumbnails from the same procedural meshes used in the scene,
// so the visual catalog never depends on external images.

let renderer: THREE.WebGLRenderer | null = null;
const cache = new Map<string, string>();
const queue: { key: string; build: () => THREE.Object3D; resolve: (url: string) => void }[] = [];
let busy = false;

function getRenderer() {
  if (!renderer) {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.setSize(160, 160);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
  }
  return renderer;
}

function render(obj: THREE.Object3D): string {
  const r = getRenderer();
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#ffffff', '#99a', 1.6));
  const dl = new THREE.DirectionalLight('#ffffff', 2.2);
  dl.position.set(3, 5, 4);
  scene.add(dl);
  scene.add(obj);
  obj.traverse((o) => {
    if ((o as THREE.Light).isLight && o !== dl) (o as THREE.Light).intensity = 0;
  });
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const radius = Math.max(size.x, size.y, size.z) * 0.62 + 0.05;
  const cam = new THREE.PerspectiveCamera(35, 1, 0.01, 100);
  const dir = new THREE.Vector3(0.9, 0.75, 1.15).normalize();
  cam.position.copy(center).add(dir.multiplyScalar(radius / Math.tan((35 * Math.PI) / 360)));
  cam.lookAt(center);
  r.render(scene, cam);
  const url = r.domElement.toDataURL('image/png');
  scene.remove(obj);
  return url;
}

function pump() {
  if (busy) return;
  const job = queue.shift();
  if (!job) return;
  busy = true;
  const run = () => {
    try {
      const hit = cache.get(job.key);
      if (hit) job.resolve(hit);
      else {
        const obj = job.build();
        const url = render(obj);
        disposeObject(obj);
        cache.set(job.key, url);
        job.resolve(url);
      }
    } catch (e) {
      console.warn('thumbnail failed', e);
      job.resolve('');
    }
    busy = false;
    pump();
  };
  if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 200 });
  else setTimeout(run, 16);
}

export function thumbnailFor(catalogId: string): Promise<string> {
  const key = `item|${catalogId}`;
  const hit = cache.get(key);
  if (hit) return Promise.resolve(hit);
  return new Promise((resolve) => {
    queue.push({
      key,
      resolve,
      build: () => {
        const c = catalogEntry(catalogId);
        const g = buildFurniture(makeItem('thumb', c.id, 0, 0));
        return g;
      },
    });
    pump();
  });
}

/** Thumbnail of a customised item (favourites), keyed by its settings. */
export function thumbnailForItem(item: Partial<Item> & { catalogId: string }): Promise<string> {
  const key = `custom|${JSON.stringify(item)}`;
  const hit = cache.get(key);
  if (hit) return Promise.resolve(hit);
  return new Promise((resolve) => {
    queue.push({
      key,
      resolve,
      build: () => {
        const it = { ...makeItem('thumb', item.catalogId, 0, 0), ...item };
        const g = buildFurniture(it);
        if (it.flipped) g.scale.x = -1;
        return g;
      },
    });
    pump();
  });
}

export function plantThumbnail(species: PlantSpecies): Promise<string> {
  const key = `plant|${species}`;
  const hit = cache.get(key);
  if (hit) return Promise.resolve(hit);
  return new Promise((resolve) => {
    queue.push({
      key,
      resolve,
      build: () => {
        const m = new THREE.Mesh(plantGeometry(species), plantMaterial());
        m.userData.sharedGeometry = true;
        return m;
      },
    });
    pump();
  });
}
