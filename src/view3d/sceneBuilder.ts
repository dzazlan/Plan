import * as THREE from 'three';
import type { Item, Level, MepKind, MepRun, Project } from '../core/types';
import { MEP_KINDS } from '../mep/mep';
import { Kit } from '../furniture/kit';
import { isJoined } from '../core/wallUtils';
import { buildFloor, buildOpening, buildWallGeometry, wallMaterialFor } from './builders/walls';
import { buildFurniture } from './builders/furniture';
import { CUSTOM_MODEL_ID, catalogEntry } from '../core/catalog';
import { disposeObject, solid } from './materials3d';
import { fitInto, loadModelClone } from '../io/modelStore';
import { generatorFor } from '../furniture/registry';
import { generatedLight } from '../furniture/build';
import type { LightSpec } from '../furniture/types';
import { buildRoof, buildStructure } from './builders/structure';
import { phaseIndex, type Phase } from '../structure/elements';
import { ceilingGrid, ceilingHeight, ceilingRooms, roomCeiling } from '../ceiling/ceiling';
import { buildCeilingBoard, buildCeilingGrid } from './builders/ceiling';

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

const MEP_R: Record<MepKind, number> = { power: 0.01, lighting: 0.009, cold: 0.012, hot: 0.012, drain: 0.028, vent: 0.022, data: 0.006, fiber: 0.004 };

function mepObject(r: MepRun, levelHeight: number): THREE.Object3D {
  const k = MEP_KINDS[r.kind];
  const y = k.y(levelHeight);
  const kit = new Kit();
  const m = solid(k.color, 0.5, 0.1);
  const rad = MEP_R[r.kind];
  r.points.forEach((p, i) => {
    if (i) kit.tube([r.points[i - 1].x, y, r.points[i - 1].y], [p.x, y, p.y], rad, m, 8);
    kit.sphere(rad * 1.25, p.x, y, p.y, m);
  });
  kit.g.userData.mepId = r.id;
  return kit.g;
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
  showElectrical?: boolean;
  showPlumbing?: boolean;
  showNetwork?: boolean;
  /** Construction phase to show ('all' = finished building). */
  phase?: Phase;
  showRoofs?: boolean;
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
  const phase = opts.phase ?? 'all';
  const visible = new Set(levels.filter((l) => opts.visibleLevels.has(l.id) && l.visible).map((l) => l.id));
  const structKey = `struct|${phase}|${[...visible].join(',')}|${JSON.stringify(project.structure)}|${JSON.stringify(project.columns)}|${JSON.stringify(project.levels)}|${JSON.stringify(project.walls.map((w) => [w.id, w.levelId, w.a, w.b, w.bulge, w.thickness, w.height, w.heightEnd, w.material]))}|${JSON.stringify(project.openings)}`;
  if (project.columns.length || project.walls.length) root.add(cache.get(structKey, () => buildStructure(project, { phase, visibleLevels: visible })));
  // Roofs are left off in the ceiling stage so the timber grid can be seen from above.
  if (opts.showRoofs !== false && phaseIndex(phase) >= phaseIndex('roof') && phase !== 'ceiling') {
    for (const r of project.roofs) {
      if (!visible.has(r.levelId)) continue;
      const wallsKey = JSON.stringify(project.walls.filter((w) => w.levelId === r.levelId).map((w) => [w.height, w.heightEnd, w.material]));
      const lvl = project.levels.find((l) => l.id === r.levelId);
      root.add(cache.get(`roof|${JSON.stringify(project.energy)}|${project.roofs[0]?.id}|${JSON.stringify(r)}|${wallsKey}|${lvl?.elevation}|${lvl?.height}`, () => buildRoof(project, r)));
    }
  }
  return root;
}

function buildLevel(project: Project, level: Level, upper: boolean, cache: SceneCache, opts: BuildOptions): THREE.Group {
  const g = new THREE.Group();
  g.name = level.name;
  g.position.y = level.elevation;
  const pi = phaseIndex(opts.phase ?? 'all');
  const finished = pi >= phaseIndex('all');
  if (pi < phaseIndex('walls')) return g;
  for (const w of project.walls) {
    if (w.levelId !== level.id) continue;
    const ops = project.openings.filter((o) => o.wallId === w.id);
    const ja = isJoined(project, w, 'a');
    const jb = isJoined(project, w, 'b');
    const key = `wall|${JSON.stringify(w)}|${JSON.stringify(ops)}|${ja}|${jb}|${finished}`;
    g.add(
      cache.get(key, () => {
        const grp = new THREE.Group();
        const mesh = new THREE.Mesh(buildWallGeometry(w, project), wallMaterialFor(w));
        mesh.castShadow = w.material !== 'glass';
        mesh.receiveShadow = true;
        mesh.userData.wallId = w.id;
        grp.add(mesh);
        for (const o of ops) grp.add(buildOpening(o, w, !finished));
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
    if (opts.showCeilings && r.showCeiling && finished) {
      const spec = roomCeiling(project, r);
      const h = Math.min(ceilingHeight(spec, level), level.height);
      g.add(cache.get(`ceil|${JSON.stringify(r)}|${JSON.stringify(spec)}|${h}`, () => {
        const m = buildCeilingBoard(ceilingGrid(project, r));
        m.position.y = h - 0.005;
        return m;
      }));
    }
  }
  if (opts.phase === 'ceiling') {
    for (const r of ceilingRooms(project, level.id)) {
      const spec = roomCeiling(project, r);
      g.add(cache.get(`ceilgrid|${JSON.stringify(r)}|${JSON.stringify(spec)}|${level.height}`, () => buildCeilingGrid(ceilingGrid(project, r), level)));
    }
  }
  if (!finished) return g;
  for (const r of project.mep ?? []) {
    if (r.levelId !== level.id) continue;
    const k = MEP_KINDS[r.kind];
    if (k.group === 'electrical' ? !opts.showElectrical : k.group === 'network' ? !opts.showNetwork : !opts.showPlumbing) continue;
    g.add(cache.get(`mep|${JSON.stringify(r)}|${level.height}`, () => mepObject(r, level.height)));
  }
  for (const it of project.items) {
    if (it.levelId !== level.id) continue;
    g.add(cache.get(`item|${JSON.stringify(it)}`, () => itemObject(it, opts.onAsyncLoad)));
  }
  return g;
}
