import * as THREE from 'three';
import type { Item, Level, Project } from '../core/types';
import { isJoined } from '../core/wallUtils';
import { buildCeiling, buildFloor, buildOpening, buildWallGeometry, wallMaterialFor } from './builders/walls';
import { buildFurniture } from './builders/furniture';
import { CUSTOM_MODEL_ID, catalogEntry } from '../core/catalog';
import { disposeObject, solid } from './materials3d';
import { fitInto, loadModelClone } from '../io/modelStore';
import { generatorFor } from '../furniture/registry';
import { generatedLight } from '../furniture/build';
import type { LightSpec } from '../furniture/types';

/**
 * Keeps 3D objects for unchanged entities between rebuilds. Keys are derived from the
 * entity's serialized state, so edits rebuild only what changed. Unused entries are disposed.
 */
export class SceneCache {
  private map = new Map<string, THREE.Object3D>();
  private used = new Set<string>();
  get(key: string, build: () => THREE.Object3D): THREE.Object3D {
    this.used.add(key);
    let o = this.map.get(key);
    if (!o) {
      o = build();
      this.map.set(key, o);
    }
    return o;
  }
  sweep() {
    for (const [k, o] of this.map) {
      if (!this.used.has(k)) {
        o.removeFromParent();
        disposeObject(o);
        this.map.delete(k);
      }
    }
    this.used.clear();
  }
  dispose() {
    for (const o of this.map.values()) disposeObject(o);
    this.map.clear();
  }
}

function addLight(outer: THREE.Object3D, s: LightSpec, flipped?: boolean) {
  const xs = s.xs?.length ? s.xs : [0];
  const per = s.intensity / xs.length;
  for (const x of xs) {
    const light = s.spot ? new THREE.SpotLight(s.color, per * 4, s.distance, Math.PI / 4, 0.5, 1.6) : new THREE.PointLight(s.color, per * 3, s.distance, 1.6);
    light.position.set(flipped ? -x : x, s.y, 0);
    if (light instanceof THREE.SpotLight) {
      light.target.position.set(flipped ? -x : x, s.y - 3, 0);
      outer.add(light.target);
    }
    light.castShadow = false;
    light.userData.isItemLight = true;
    outer.add(light);
  }
}

function itemObject(item: Item, onAsyncLoad: () => void): THREE.Object3D {
  const outer = new THREE.Group();
  outer.position.set(item.x, item.elevation, item.y);
  outer.rotation.y = -item.rotation;
  outer.userData.itemId = item.id;
  if (item.catalogId === CUSTOM_MODEL_ID && item.modelId) {
    const placeholder = new THREE.Mesh(new THREE.BoxGeometry(item.width, item.height, item.depth), solid('#94a3b8', 0.8, 0, { transparent: true, opacity: 0.4 }));
    placeholder.position.y = item.height / 2;
    outer.add(placeholder);
    loadModelClone(item.modelId).then((obj) => {
      if (!obj) return;
      placeholder.removeFromParent();
      placeholder.geometry.dispose();
      outer.add(fitInto(obj, item.width, item.height, item.depth));
      onAsyncLoad();
    });
  } else {
    const body = buildFurniture(item);
    if (item.flipped) body.scale.x = -1;
    outer.add(body);
  }
  const gen = generatorFor(item.catalogId);
  if (gen) {
    const spec = generatedLight(item, gen);
    if (spec) addLight(outer, spec, item.flipped);
    return outer;
  }
  const c = catalogEntry(item.catalogId);
  if (c.light) {
    const light = c.light.spot ? new THREE.SpotLight(c.light.color, c.light.intensity * 4, c.light.distance, Math.PI / 4, 0.5, 1.6) : new THREE.PointLight(c.light.color, c.light.intensity * 3, c.light.distance, 1.6);
    const y = item.catalogId === 'floor-lamp' || item.catalogId === 'garden-light' ? item.height - 0.15 : -0.12;
    light.position.set(0, y, 0);
    if (light instanceof THREE.SpotLight) {
      light.target.position.set(0, -3, 0);
      outer.add(light.target);
    }
    light.userData.isItemLight = true;
    outer.add(light);
  }
  return outer;
}

export interface BuildOptions {
  visibleLevels: Set<string>;
  showCeilings: boolean;
  onAsyncLoad: () => void;
}

export function buildBuilding(project: Project, cache: SceneCache, opts: BuildOptions): THREE.Group {
  const root = new THREE.Group();
  root.name = 'building';
  const levels = [...project.levels].sort((a, b) => a.elevation - b.elevation);
  const lowest = levels[0]?.elevation ?? 0;
  for (const level of levels) {
    if (!opts.visibleLevels.has(level.id) || !level.visible) continue;
    root.add(buildLevel(project, level, level.elevation > lowest + 0.01, cache, opts));
  }
  return root;
}

function buildLevel(project: Project, level: Level, upper: boolean, cache: SceneCache, opts: BuildOptions): THREE.Group {
  const g = new THREE.Group();
  g.name = level.name;
  g.position.y = level.elevation;
  for (const w of project.walls) {
    if (w.levelId !== level.id) continue;
    const ops = project.openings.filter((o) => o.wallId === w.id);
    const ja = isJoined(project, w, 'a');
    const jb = isJoined(project, w, 'b');
    const key = `wall|${JSON.stringify(w)}|${JSON.stringify(ops)}|${ja}|${jb}`;
    g.add(
      cache.get(key, () => {
        const grp = new THREE.Group();
        const mesh = new THREE.Mesh(buildWallGeometry(w, project), wallMaterialFor(w));
        mesh.castShadow = w.material !== 'glass';
        mesh.receiveShadow = true;
        mesh.userData.wallId = w.id;
        grp.add(mesh);
        for (const o of ops) grp.add(buildOpening(o, w));
        return grp;
      }),
    );
  }
  for (const r of project.rooms) {
    if (r.levelId !== level.id || r.points.length < 3) continue;
    const slab = upper ? 0.15 : 0.02;
    g.add(cache.get(`floor|${JSON.stringify(r)}|${slab}`, () => {
      const m = buildFloor(r, slab);
      m.position.y = upper ? 0.001 : 0.021;
      if (!upper) m.position.y = 0.002;
      m.userData.roomId = r.id;
      return m;
    }));
    if (opts.showCeilings && r.showCeiling) {
      g.add(cache.get(`ceil|${JSON.stringify(r)}|${level.height}`, () => {
        const m = buildCeiling(r);
        m.position.y = level.height - 0.005;
        return m;
      }));
    }
  }
  for (const it of project.items) {
    if (it.levelId !== level.id) continue;
    g.add(cache.get(`item|${JSON.stringify(it)}`, () => itemObject(it, opts.onAsyncLoad)));
  }
  return g;
}
