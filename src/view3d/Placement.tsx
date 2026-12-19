import { useEffect, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { CATALOG_BY_ID, PLANTS_BY_ID } from '../core/catalog';
import { snap, uid } from '../core/geometry';
import { activeLevelId, createItem } from '../store/actions';
import { favoriteById } from '../store/favorites';
import { getProject, mutate } from '../store/projectStore';
import { useSettings, useUI } from '../store/uiStore';
import type { PlantSpecies } from '../core/types';

type Picked = { type: 'item' | 'plant' | 'favorite'; id: string };
export const placementEvents = new WeakSet<Event>();
export function picking() {
  const u = useUI.getState();
  return u.tool === 'item' || u.tool === 'plant';
}

function current(): Picked | null {
  const u = useUI.getState();
  if (u.tool === 'plant') return { type: 'plant', id: u.placePlant };
  if (u.tool === 'item')
    return u.placeCatalogId.startsWith('fav:')
      ? { type: 'favorite', id: u.placeCatalogId.slice(4) }
      : { type: 'item', id: u.placeCatalogId };
  return null;
}

// Use a horizontal work plane so roofs, leaves and existing items don't steal drops.
export function Placement() {
  const { camera, gl, invalidate, scene } = useThree();
  const marker = useRef<THREE.Group>(null);
  const consumed = useRef(false);
  const tool = useUI((s) => s.tool);
  const item = useUI((s) => s.placeCatalogId);
  const species = useUI((s) => s.placePlant);
  const level = useUI((s) => s.activeLevelId);
  useEffect(() => {
    const canvas = gl.domElement;
    const ray = new THREE.Raycaster();
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0));
    const cursor = marker.current!;
    const clear = () => {
      cursor.visible = false;
      invalidate();
    };
    let start: { x: number; y: number; id: number } | null = null;
    function aim(e: MouseEvent, pick: Picked, commit: boolean) {
      const p = getProject(),
        u = useUI.getState();
      const plant = pick.type === 'plant' ? PLANTS_BY_ID[pick.id as PlantSpecies] : undefined;
      const ref = pick.type === 'favorite' ? favoriteById(pick.id)?.item.catalogId : pick.id;
      const entry = ref ? CATALOG_BY_ID[ref] : undefined;
      if (!plant && !entry) return;
      if (commit && u.measure3d) u.set({ measure3d: false });
      const floor = p.levels.find((l) => l.id === activeLevelId())!;
      const ground = plant ? 0 : floor.elevation;
      const rect = canvas.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        (2 * (e.clientX - rect.left)) / rect.width - 1,
        1 - (2 * (e.clientY - rect.top)) / rect.height,
      );
      ray.setFromCamera(ndc, camera);
      plane.constant = -ground;
      const pos = ray.ray.intersectPlane(plane, new THREE.Vector3());
      // Mount against the clicked wall, even when looking horizontally in walk mode.
      if (entry?.wallMount) {
        const walls: THREE.Object3D[] = [];
        scene.traverse((o) => {
          if (
            o.userData.wallId &&
            p.walls.some((w) => w.id === o.userData.wallId && w.levelId === floor.id)
          )
            walls.push(o);
        });
        const hit = ray.intersectObjects(walls, false)[0];
        if (hit) return place(hit.point.x, hit.point.z);
      }
      if (
        !pos ||
        pos.distanceTo(ray.ray.origin) > 500 ||
        Math.abs(ndc.x) > 1 ||
        Math.abs(ndc.y) > 1
      ) {
        clear();
        if (commit) u.notify('Point at the floor or ground to place here');
        return;
      }
      const settings = useSettings.getState();
      const grid = (v: number) =>
        !plant && settings.snapGrid && !e.altKey ? snap(v, settings.gridSize) : v;
      place(grid(pos.x), grid(pos.z));
      function place(x: number, y: number) {
        const it = plant
          ? null
          : createItem(floor.id, pick.type === 'favorite' ? 'fav:' + pick.id : pick.id, x, y);
        if (!commit) {
          cursor.visible = true;
          cursor.position.set(it?.x ?? x, ground + (it?.elevation ?? 0) + 0.035, it?.y ?? y);
          cursor.rotation.y = -(it?.rotation ?? 0);
          cursor.scale.set(
            it?.width ?? plant!.canopy,
            it?.height ?? 0.1,
            it?.depth ?? plant!.canopy,
          );
          invalidate();
          return;
        }
        clear();
        if (plant) {
          const id = uid('plant');
          mutate((d) => {
            d.plants.push({
              id,
              species: plant.id,
              x,
              y,
              rotation: Math.random() * Math.PI * 2,
              scale: 1,
            });
          });
          u.set({
            selection: null,
            measure3d: false,
            phase: 'all',
            placePlant: plant.id,
            tool: 'plant',
          });
        } else if (it) {
          mutate((d) => {
            d.items.push(it);
          });
          u.set({
            selection: { kind: 'item', id: it.id },
            tool: 'select',
            measure3d: false,
            phase: 'all',
          });
        }
      }
    }
    function down(e: PointerEvent) {
      consumed.current = false;
      start =
        e.isPrimary && e.button === 0 && picking()
          ? { x: e.clientX, y: e.clientY, id: e.pointerId }
          : null;
    }
    function move(e: PointerEvent) {
      if (start && Math.hypot(start.x - e.clientX, start.y - e.clientY) > 5) start = null;
      const pick = current();
      if (pick && !e.buttons) aim(e, pick, false);
      else if (cursor.visible) clear();
    }
    function up(e: PointerEvent) {
      const pick = current();
      if (
        start?.id === e.pointerId &&
        pick &&
        Math.hypot(start.x - e.clientX, start.y - e.clientY) <= 5
      ) {
        placementEvents.add(e);
        consumed.current = true;
        aim(e, pick, true);
      }
      start = null;
    }
    function cancel() {
      start = null;
      clear();
    }
    function over(e: DragEvent) {
      if (e.dataTransfer?.types.includes('application/x-fps')) {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
      }
    }
    function drop(e: DragEvent) {
      const raw = e.dataTransfer?.getData('application/x-fps');
      if (!raw) return;
      e.preventDefault();
      e.stopPropagation();
      let data: Picked;
      try {
        data = JSON.parse(raw);
      } catch {
        return;
      }
      if (
        !data ||
        typeof data.id !== 'string' ||
        !['plant', 'favorite', 'item'].includes(data.type)
      )
        return;
      if (data.type === 'plant' && !Object.hasOwn(PLANTS_BY_ID, data.id)) return;
      if (data.type === 'item' && !Object.hasOwn(CATALOG_BY_ID, data.id)) return;
      aim(e, data, true);
    }
    function click(e: MouseEvent) {
      if (consumed.current) placementEvents.add(e);
      consumed.current = false;
    }
    canvas.addEventListener('click', click, true);
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up, true);
    canvas.addEventListener('pointercancel', cancel);
    canvas.addEventListener('pointerleave', cancel);
    canvas.addEventListener('dragover', over);
    canvas.addEventListener('drop', drop);
    return () => {
      clear();
      canvas.removeEventListener('click', click, true);
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up, true);
      canvas.removeEventListener('pointercancel', cancel);
      canvas.removeEventListener('pointerleave', cancel);
      canvas.removeEventListener('dragover', over);
      canvas.removeEventListener('drop', drop);
    };
  }, [camera, scene, gl, invalidate, tool, item, species, level]);
  return (
    <group ref={marker} visible={false}>
      <mesh position-y={0.5} renderOrder={100} raycast={() => null}>
        {tool === 'plant' ? <cylinderGeometry args={[0.5, 0.5, 1, 40]} /> : <boxGeometry />}
        <meshBasicMaterial
          color="#0fbda0"
          transparent
          opacity={0.42}
          depthWrite={false}
          depthTest={false}
        />
      </mesh>
    </group>
  );
}
