import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Html, Line, OrbitControls, Sky, Stars } from '@react-three/drei';
import * as THREE from 'three';
import { create } from 'zustand';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { Building2, Eye, Footprints, Home, Layers, Lightbulb, Orbit, Ruler, ScanEye, Sun } from 'lucide-react';
import { useProject, getProject } from '../store/projectStore';
import { useSettings, useUI } from '../store/uiStore';
import { uncoveredRoof } from "../structure/roof";
import { useActiveLevelId, retraceRoof } from '../store/actions';
import type { Project } from '../core/types';
import { boundsOf } from '../core/geometry';
import { sunPosition, sunVector, formatHour, sunTimes } from '../core/sun';
import { formatLength } from '../core/units';
import { registry } from '../core/registry';
import { SceneCache, buildBuilding } from './sceneBuilder';
import { paintGround, type GroundInfo } from './ground';
import { plantGeometry, plantMaterial } from './builders/plants';
import { Placement, picking, placementEvents } from "./Placement";
import { PLANTS, catalogEntry, PLANTS_BY_ID } from '../core/catalog';
import { patternTexture } from './materials3d';
import PhaseBar from '../ui/PhaseBar';

/** Project snapshot for the 3D view, throttled while the user drags in 2D. */
function useDeferredProject(): Project {
  const [p, setP] = useState(getProject);
  useEffect(() => {
    let timer: number | undefined;
    let last = 0;
    const unsub = useProject.subscribe((s) => {
      window.clearTimeout(timer);
      if (!useUI.getState().dragging) {
        setP(s.project);
        return;
      }
      const now = performance.now();
      if (now - last > 120) {
        last = now;
        setP(s.project);
      } else
        timer = window.setTimeout(() => {
          last = performance.now();
          setP(useProject.getState().project);
        }, 120);
    });
    const unsubUI = useUI.subscribe((s, prev) => {
      if (prev.dragging && !s.dragging) setP(useProject.getState().project);
    });
    return () => {
      unsub();
      unsubUI();
      window.clearTimeout(timer);
    };
  }, []);
  return p;
}

function contentBounds(p: Project) {
  const pts = [...p.walls.flatMap((w) => [w.a, w.b]), ...p.items.map((i) => ({ x: i.x, y: i.y })), ...p.site.plot, ...p.plants.map((i) => ({ x: i.x, y: i.y }))];
  return boundsOf(pts.length ? pts : [{ x: -5, y: -5 }, { x: 5, y: 5 }]);
}

// ---------------------------------------------------------------------------

function Building({ project, cutaway, showCeilings }: { project: Project; cutaway: boolean; showCeilings: boolean }) {
  const cache = useMemo(() => new SceneCache(), []);
  const activeId = useActiveLevelId();
  const [asyncTick, setAsyncTick] = useState(0);
  // Service lines show in 3D while the MEP tab is open, so they don't clutter normal views.
  const mepTab = useUI((s) => s.sidebarTab === 'services' && s.sidebarOpen);
  const showElectrical = useSettings((s) => s.showElectrical) && mepTab;
  const showPlumbing = useSettings((s) => s.showPlumbing) && mepTab;
  const showNetwork = useSettings((s) => s.showNetwork) && mepTab;
  const phase = useUI((s) => s.phase);
  const showRoofs = useUI((s) => s.showRoofs && s.tool!=='item' && s.selection?.kind!=='item');
  const { invalidate } = useThree();
  const group = useMemo(() => {
    const active = project.levels.find((l) => l.id === activeId);
    const visible = new Set(project.levels.filter((l) => !cutaway || !active || l.elevation <= active.elevation + 0.01).map((l) => l.id));
    const g = buildBuilding(project, cache, { visibleLevels: visible, showCeilings, showElectrical, showPlumbing, showNetwork, phase, showRoofs, onAsyncLoad: () => setAsyncTick((t) => t + 1) });
    cache.sweep();
    return g;
    // asyncTick forces a re-render once imported models finish loading
  }, [project, cache, activeId, cutaway, showCeilings, asyncTick, showElectrical, showPlumbing, showNetwork, phase, showRoofs]); // eslint-disable-line react-hooks/exhaustive-deps

  // Animated parts (fan rotors, swinging joali) carry userData.anim from their generator.
  const animated = useMemo(() => {
    const out: THREE.Object3D[] = [];
    group.traverse((o) => {
      if (o.userData.anim) out.push(o);
    });
    for (const o of out) o.userData.anim.base = o.userData.anim.base ?? (o.userData.anim.kind === 'spin' ? 0 : o.rotation.x);
    return out;
  }, [group]);
  useFrame(({ clock }) => {
    if (!animated.length) return;
    const t = clock.getElapsedTime();
    for (const o of animated) {
      const a = o.userData.anim as { kind: 'spin'; speed: number; axis?: 'y' | 'z' } | { kind: 'sway'; amp: number; period: number; base?: number };
      if (a.kind === 'spin') {
        if (a.axis === 'z') o.rotation.z = t * a.speed;
        else o.rotation.y = t * a.speed;
      } else o.rotation.x = (a.base ?? 0) + Math.sin((t * Math.PI * 2) / a.period) * a.amp;
    }
  });

  useEffect(() => () => cache.dispose(), [cache]);
  useEffect(() => invalidate(), [group, invalidate]);
  return <primitive object={group} />;
}

function Plants({ project }: { project: Project }) {
  const meshes = useMemo(() => {
    const out: THREE.InstancedMesh[] = [];
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    for (const def of PLANTS) {
      const list = project.plants.filter((p) => p.species === def.id);
      if (!list.length) continue;
      const mesh = new THREE.InstancedMesh(plantGeometry(def.id), plantMaterial(), list.length);
      mesh.userData.sharedGeometry = true;
      mesh.userData.plantIds=list.map(p=>p.id);
      list.forEach((p, i) => {
        q.setFromAxisAngle(up, -p.rotation);
        m.compose(new THREE.Vector3(p.x, 0, p.y), q, new THREE.Vector3(p.scale, p.scale, p.scale));
        mesh.setMatrixAt(i, m);
      });
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      out.push(mesh);
    }
    return out;
  }, [project.plants]);
  useEffect(() => () => meshes.forEach((m) => m.dispose()), [meshes]);
  return (
    <group name="plants">
      {meshes.map((m, i) => (
        <primitive key={i} object={m} />
      ))}
    </group>
  );
}

function Ground({ project }: { project: Project }) {
  const ref = useRef<GroundInfo>();
  const info = useMemo(() => {
    ref.current = paintGround(project, ref.current);
    return { ...ref.current };
  }, [project.terrain, project.site, project.walls, project.plants, project.items]); // eslint-disable-line react-hooks/exhaustive-deps
  const far = useMemo(() => patternTexture(`terrain-${project.site.ground}`, undefined, 200), [project.site.ground]);
  const phase = useUI((s) => s.phase);
  const xray = useUI((s) => s.xrayGround) || phase === 'foundation' || phase === 'pillars';
  const op = xray ? 0.32 : 1;
  useEffect(() => () => ref.current?.texture.dispose(), []);
  return (
    <group name="ground">
      <mesh rotation-x={-Math.PI / 2} position={[info.center.x, -0.004, info.center.y]} receiveShadow>
        <planeGeometry args={[info.extent, info.extent]} />
        <meshStandardMaterial key={xray ? 'x' : 'o'} map={info.texture} roughness={0.95} transparent={xray} opacity={op} depthWrite={!xray} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[info.center.x, -0.02, info.center.y]} receiveShadow>
        <planeGeometry args={[1200, 1200]} />
        <meshStandardMaterial key={xray ? 'x' : 'o'} map={far} roughness={1} transparent={xray} opacity={xray ? 0.2 : 1} depthWrite={!xray} />
      </mesh>
    </group>
  );
}

function SunLight({ project }: { project: Project }) {
  const s = useSettings();
  const light = useRef<THREE.DirectionalLight>(null);
  const b = contentBounds(project);
  const cx = (b.minX + b.maxX) / 2;
  const cz = (b.minY + b.maxY) / 2;
  const radius = Math.max(12, Math.hypot(b.maxX - b.minX, b.maxY - b.minY) / 2 + 8);
  const pos = sunPosition(project.site.lat, project.site.lng, s.month, s.day, s.hour);
  const [vx, vy, vz] = sunVector(pos, project.site.northAngle);
  const dayK = THREE.MathUtils.clamp((pos.elevation + 4) / 20, 0, 1);
  const warm = THREE.MathUtils.clamp(pos.elevation / 25, 0, 1);
  const sunColor = new THREE.Color().setHSL(0.09 + 0.04 * warm, 0.9 - 0.6 * warm, 0.6 + 0.3 * warm);

  useEffect(() => {
    const l = light.current;
    if (!l) return;
    l.target.position.set(cx, 0, cz);
    l.target.updateMatrixWorld();
    const cam = l.shadow.camera as THREE.OrthographicCamera;
    cam.left = -radius;
    cam.right = radius;
    cam.top = radius;
    cam.bottom = -radius;
    cam.near = 1;
    cam.far = radius * 6;
    cam.updateProjectionMatrix();
  }, [cx, cz, radius]);

  return (
    <>
      <Sky distance={4500} sunPosition={[vx * 100, vy * 100, vz * 100]} turbidity={6} rayleigh={pos.elevation > 0 ? 1.2 : 0.2} mieCoefficient={0.006} mieDirectionalG={0.85} />
      {pos.elevation < 2 && <Stars radius={300} depth={60} count={2500} factor={4} fade />}
      <hemisphereLight args={['#cfe8ff', '#b8a88a', 0.15 + 0.85 * dayK]} />
      <ambientLight intensity={0.05 + 0.15 * dayK} />
      <directionalLight
        ref={light}
        position={[cx + vx * radius * 3, Math.max(0.5, vy * radius * 3), cz + vz * radius * 3]}
        intensity={pos.elevation > 0 ? 0.6 + 2.6 * warm : 0}
        color={sunColor}
        castShadow={s.shadows && pos.elevation > 0}
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-radius={4}
      />
      <directionalLight position={[cx - vx * 30, 20, cz - vz * 30]} intensity={0.12 * dayK} color="#bcd4ff" />
    </>
  );
}

// ---------------------------------------------------------------------------
// First-person walk mode: WASD / arrows to move, drag to look, click the floor to walk there.

function WalkControls({ eye, floorY }: { eye: number; floorY: number }) {
  const { camera, gl, scene } = useThree();
  const keys = useRef<Record<string, boolean>>({});
  const yaw = useRef(0);
  const pitch = useRef(0);
  const target = useRef<THREE.Vector3 | null>(null);
  const measure3d = useUI((s) => s.measure3d);

  useEffect(() => {
    // start inside the building: centre of the rooms on the current floor
    const p = getProject();
    const lvl = p.levels.find((l) => Math.abs(l.elevation - floorY) < 0.01);
    const roomPts = p.rooms.filter((r) => r.levelId === lvl?.id && r.showCeiling).flatMap((r) => r.points);
    const b = roomPts.length ? boundsOf(roomPts) : contentBounds(p);
    camera.position.set((b.minX + b.maxX) / 2, floorY + eye, b.minY + (b.maxY - b.minY) * 0.7);
    yaw.current = 0;
    pitch.current = -0.08;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA') return;
      keys.current[e.code] = true;
    };
    const ku = (e: KeyboardEvent) => (keys.current[e.code] = false);
    const el = gl.domElement;
    let down: { x: number; y: number; moved: boolean } | null = null;
    const pd = (e: PointerEvent) => {
      down = { x: e.clientX, y: e.clientY, moved: false };
      el.setPointerCapture(e.pointerId);
    };
    const pm = (e: PointerEvent) => {
      if (!down) return;
      const dx = e.clientX - down.x;
      const dy = e.clientY - down.y;
      if (Math.abs(dx) + Math.abs(dy) > 3) down.moved = true;
      yaw.current -= e.movementX * 0.004;
      pitch.current = THREE.MathUtils.clamp(pitch.current - e.movementY * 0.004, -1.4, 1.4);
    };
    const pu = (e: PointerEvent) => {
      if (down && !down.moved && !useUI.getState().measure3d && !picking() && !placementEvents.has(e)) {
        const rect = el.getBoundingClientRect();
        const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
        const ray = new THREE.Raycaster();
        ray.setFromCamera(ndc, camera);
        const hit = ray.intersectObjects(scene.children, true).find((h) => h.face && h.face.normal.y > 0.6 && (h.object as THREE.Mesh).isMesh);
        if (hit) target.current = new THREE.Vector3(hit.point.x, 0, hit.point.z);
      }
      down = null;
    };
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    el.addEventListener('pointerdown', pd);
    el.addEventListener('pointermove', pm);
    el.addEventListener('pointerup', pu);
    return () => {
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
      el.removeEventListener('pointerdown', pd);
      el.removeEventListener('pointermove', pm);
      el.removeEventListener('pointerup', pu);
    };
  }, [camera, gl, scene, measure3d]);

  const ray = useMemo(() => new THREE.Raycaster(), []);
  useFrame((_, dt) => {
    const k = keys.current;
    const speed = (k.ShiftLeft || k.ShiftRight ? 5 : 2.2) * Math.min(dt, 0.05);
    const fwd = new THREE.Vector3(-Math.sin(yaw.current), 0, -Math.cos(yaw.current));
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const move = new THREE.Vector3();
    if (k.KeyW || k.ArrowUp) move.add(fwd);
    if (k.KeyS || k.ArrowDown) move.sub(fwd);
    if (k.KeyD || k.ArrowRight) move.add(right);
    if (k.KeyA || k.ArrowLeft) move.sub(right);
    if (k.KeyQ) yaw.current += dt * 1.5;
    if (k.KeyE) yaw.current -= dt * 1.5;
    if (move.lengthSq() > 0) {
      target.current = null;
      move.normalize().multiplyScalar(speed);
    } else if (target.current) {
      const d = new THREE.Vector3(target.current.x - camera.position.x, 0, target.current.z - camera.position.z);
      if (d.length() < 0.05) target.current = null;
      else move.copy(d.clampLength(0, speed * 1.2));
    }
    if (move.lengthSq() > 0) {
      // simple collision: stop before walls / furniture
      const building = scene.getObjectByName('building');
      if (building) {
        ray.set(new THREE.Vector3(camera.position.x, floorY + 0.5, camera.position.z), move.clone().normalize());
        ray.far = move.length() + 0.3;
        const hit = ray.intersectObject(building, true).find((h) => !(h.object as THREE.Mesh).material || !((h.object as THREE.Mesh).material as THREE.Material).transparent);
        if (hit) move.set(0, 0, 0);
      }
      camera.position.add(move);
    }
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, floorY + eye, 0.2);
    camera.rotation.set(pitch.current, yaw.current, 0, 'YXZ');
  });
  return null;
}

// ---------------------------------------------------------------------------
// 3D measuring tape + sightline check

const useMeasure = create<{ pts: THREE.Vector3[]; set: (p: THREE.Vector3[]) => void }>((set) => ({ pts: [], set: (pts) => set({ pts }) }));

function onMeasureClick(e: ThreeEvent<MouseEvent>) {
  const ui=useUI.getState();
  if(placementEvents.has(e.nativeEvent) || picking() || e.delta>5)return;
  if(!ui.measure3d){
    if(ui.tool!=='select'||ui.cameraMode!=='orbit')return;
    let obj:THREE.Object3D|null=e.object;
    while(obj){
      const id=obj.userData.itemId;
      const plant=e.instanceId!==undefined&&obj.userData.plantIds?.[e.instanceId];
      if(id||plant){ui.select({kind:id?'item':'plant',id:id||plant});break}
      obj=obj.parent;
    }
    if(!obj)ui.select(null);
    e.stopPropagation();
    return;
  }
  e.stopPropagation();
  const p = e.point.clone();
  const cur = useMeasure.getState().pts;
  useMeasure.getState().set(cur.length >= 2 ? [p] : [...cur, p]);
}

function Measure3D() {
  const active = useUI((s) => s.measure3d);
  const units = useSettings((s) => s.units);
  const pts = useMeasure((s) => s.pts);
  const { scene } = useThree();
  useEffect(() => {
    if (!active) useMeasure.getState().set([]);
  }, [active]);

  const blocked = useMemo(() => {
    if (pts.length < 2) return false;
    const [a, b] = pts;
    const dir = b.clone().sub(a);
    const len = dir.length();
    const ray = new THREE.Raycaster(a.clone().add(dir.clone().normalize().multiplyScalar(0.05)), dir.normalize(), 0, len - 0.1);
    const building = scene.getObjectByName('building');
    return building ? ray.intersectObject(building, true).some((h) => !((h.object as THREE.Mesh).material as THREE.Material)?.transparent) : false;
  }, [pts, scene]);

  return (
    <>
      {pts.map((p, i) => (
        <mesh key={i} position={p}>
          <sphereGeometry args={[0.06, 12, 10]} />
          <meshBasicMaterial color="#f59e0b" depthTest={false} />
        </mesh>
      ))}
      {pts.length === 2 && (
        <>
          <Line points={pts} color={blocked ? '#ef4444' : '#22c55e'} lineWidth={3} depthTest={false} />
          <Html position={pts[0].clone().lerp(pts[1], 0.5)} center>
            <div className="whitespace-nowrap rounded-md bg-amber-400 px-2 py-1 text-xs font-semibold text-slate-900 shadow">
              {formatLength(pts[0].distanceTo(pts[1]), units)} · {blocked ? 'line of sight blocked' : 'clear line of sight'}
            </div>
          </Html>
        </>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------

function Registry() {
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    registry.gl = gl;
    registry.scene = scene;
    registry.camera = camera;
    return () => {
      registry.gl = null;
      registry.scene = null;
      registry.camera = null;
    };
  }, [gl, scene, camera]);
  return null;
}

function ExportRoot({ children }: { children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useEffect(() => {
    registry.exportRoot = ref.current;
    return () => {
      registry.exportRoot = null;
    };
  }, []);
  return (
    <group ref={ref} name="export-root" onClick={onMeasureClick}>
      {children}
    </group>
  );
}

function OrbitRig({ project }: { project: Project }) {
  const controls = useRef<OrbitControlsImpl>(null);
  const { camera } = useThree();
  const recording = useUI((s) => s.recording);
  const below = useUI((s) => s.xrayGround || s.phase === 'foundation' || s.phase === 'pillars');
  const loadId = useProject((s) => s.loadId);
  const fittedFor = useRef('');
  // refit when a project loads, and once more when an empty plan gets its first content
  const fitKey = `${loadId}|${project.walls.length || project.items.length ? 'c' : 'e'}`;
  useEffect(() => {
    if (fittedFor.current === fitKey) return;
    fittedFor.current = fitKey;
    const b = contentBounds(project);
    const cx = (b.minX + b.maxX) / 2;
    const cz = (b.minY + b.maxY) / 2;
    const r = Math.max(8, Math.hypot(b.maxX - b.minX, b.maxY - b.minY));
    camera.position.set(cx + r * 0.55, r * 0.7, cz + r * 0.85);
    controls.current?.target.set(cx, 0.8, cz);
    controls.current?.update();
  }, [camera, project, fitKey]);
  return <OrbitControls ref={controls} makeDefault enableDamping dampingFactor={0.1} maxPolarAngle={below ? Math.PI * 0.7 : Math.PI / 2.02} minDistance={1} maxDistance={600} autoRotate={recording} autoRotateSpeed={1.2} />;
}

export default function View3D() {
  const project = useDeferredProject();
  const settings = useSettings();
  const cameraMode = useUI((s) => s.cameraMode);
  const eyeHeight = useUI((s) => s.eyeHeight);
  const measure3d = useUI((s) => s.measure3d);
  const activeId = useActiveLevelId();
  const [cutaway, setCutaway] = useState(false);
  const [ceilings, setCeilings] = useState(true);
  const [showSun, setShowSun] = useState(false);
  const activeLevel = project.levels.find((l) => l.id === activeId) ?? project.levels[0];
  const set = useUI((s) => s.set);
  const showRoofs = useUI((s) => s.showRoofs);
  const tool=useUI(s=>s.tool);
  const selectedItem=useUI(s=>s.selection?.kind==='item');
  const furnishing=tool==='item'||selectedItem;
  const plant=useUI(s=>s.placePlant);
  const catalog=useUI(s=>s.placeCatalogId);
  const placing=tool==='plant'||tool==='item';
  useEffect(()=>{
    if(placing) set({measure3d:false,phase:'all'});
  },[placing,set]);
  const gap = useMemo(()=>uncoveredRoof(project,activeId),[project,activeId]);
  const xrayGround = useUI((s) => s.xrayGround);
  const pos = sunPosition(project.site.lat, project.site.lng, settings.month, settings.day, settings.hour);
  const times = sunTimes(project.site.lat, project.site.lng, settings.month, settings.day);

  return (
    <div className="relative h-full w-full bg-sky-100 dark:bg-slate-950">
      <Canvas
        shadows={{ type: THREE.PCFSoftShadowMap }}
        dpr={[1, 2]}
        gl={{ preserveDrawingBuffer: true, antialias: true }}
        camera={{ position: [14, 12, 16], fov: 50, near: 0.05, far: 5000 }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.05;
        }}
      >
        <Registry />
        <fog attach="fog" args={[pos.elevation > 0 ? '#dcebf5' : '#0b1220', 120, 900]} />
        <SunLight project={project} />
        <ExportRoot>
          <Ground project={project} />
          <Building project={project} cutaway={cutaway||furnishing} showCeilings={!furnishing && ceilings && cameraMode === 'walk'} />
          <Plants project={project} />
        </ExportRoot>
        <Placement />
        <Measure3D />
        {cameraMode === 'orbit' ? <OrbitRig key="orbit" project={project} /> : <WalkControls key={`walk-${activeLevel.id}`} eye={eyeHeight} floorY={activeLevel.elevation} />}
      </Canvas>

      {placing && <div className="absolute left-3 top-16 flex max-w-[94%] items-center gap-3 rounded-xl bg-slate-900 px-3 py-2 text-xs text-white shadow">
        <span>{tool==='plant'?PLANTS_BY_ID[plant].name+' · Tap to plant · Repeat as needed':(catalog.startsWith('fav:')?'Favourite':catalogEntry(catalog).name)+' · Tap to place on '+activeLevel.name}</span>
        <button className="rounded bg-teal-200 px-2 py-1 text-teal-950" onClick={()=>useUI.getState().setTool('select')}>Done</button>
      </div>}
      {showRoofs && !furnishing && gap && (
        <div className="absolute bottom-16 left-3 rounded-xl bg-slate-900 px-3 py-2 text-xs text-white shadow">
          Part of a room extends beyond the roof.
          <button className="ml-2 rounded bg-teal-200 px-2 py-1 font-semibold text-teal-950" onClick={()=>retraceRoof(gap.id)}>Fit roof to walls</button>
        </div>
      )}
      {/* 3D toolbar */}
      <div className="absolute left-3 top-3 flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-white/90 p-1 shadow-sm backdrop-blur dark:border-slate-700 dark:bg-slate-800/90">
        <Btn active={cameraMode === 'orbit'} title="Orbit / aerial view" onClick={() => set({ cameraMode: 'orbit' })}>
          <Orbit size={16} />
        </Btn>
        <Btn active={cameraMode === 'walk'} title="Walk-through (WASD, drag to look, click floor to walk)" onClick={() => set({ cameraMode: 'walk' })}>
          <Footprints size={16} />
        </Btn>
        <div className="mx-1 h-5 w-px bg-slate-200 dark:bg-slate-700" />
        <Btn active={cutaway} title="Show only floors up to the active level" onClick={() => setCutaway((v) => !v)}>
          <Layers size={16} />
        </Btn>
        <Btn active={ceilings} title="Ceilings in walk mode" onClick={() => setCeilings((v) => !v)}>
          <Building2 size={16} />
        </Btn>
        <Btn active={measure3d} title="Measure & sightline: click two points" onClick={() => set({ measure3d: !measure3d,tool:'select',selection:null })}>
          <Ruler size={16} />
        </Btn>
        <Btn active={showRoofs&&!furnishing} title="Show roofs" onClick={() => set({ showRoofs: furnishing||!showRoofs, ...(furnishing?{tool:'select' as const,selection:null}:{}) })}>
          <Home size={16} />
        </Btn>
        <Btn active={xrayGround} title="See-through ground (look at the foundation)" onClick={() => set({ xrayGround: !xrayGround })}>
          <ScanEye size={16} />
        </Btn>
        <Btn active={showSun} title="Sun & lighting" onClick={() => setShowSun((v) => !v)}>
          <Sun size={16} />
        </Btn>
      </div>

      {cameraMode === 'orbit' && (
        <div className="pointer-events-auto absolute bottom-3 left-1/2 max-w-[calc(100%-24px)] -translate-x-1/2 overflow-x-auto">
          <PhaseBar />
        </div>
      )}

      {cameraMode === 'walk' && (
        <div className="absolute bottom-3 left-3 rounded-xl border border-slate-200 bg-white/90 px-3 py-2 text-xs shadow-sm dark:border-slate-700 dark:bg-slate-800/90">
          <div className="mb-1 flex items-center gap-1 font-medium">
            <Eye size={13} /> Eye height {formatLength(eyeHeight, settings.units)}
          </div>
          <input type="range" min={0.9} max={2.2} step={0.01} value={eyeHeight} onChange={(e) => set({ eyeHeight: parseFloat(e.target.value) })} className="w-40 accent-cyan-600" />
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">WASD / arrows · drag to look · click floor to walk · Shift = run</div>
        </div>
      )}

      {showSun && (
        <div className="absolute right-3 top-3 w-64 rounded-xl border border-slate-200 bg-white/95 p-3 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-800/95">
          <div className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
            <Sun size={15} className="text-amber-500" /> Sun path
          </div>
          <label className="block">
            Time: <b>{formatHour(settings.hour)}</b>
            <input type="range" min={0} max={23.99} step={0.05} value={settings.hour} onChange={(e) => settings.update({ hour: parseFloat(e.target.value) })} className="w-full accent-amber-500" />
          </label>
          <label className="mt-1 block">
            Month: <b>{new Date(2025, settings.month - 1, 1).toLocaleString(undefined, { month: 'long' })}</b> · day {settings.day}
            <input type="range" min={1} max={12} step={1} value={settings.month} onChange={(e) => settings.update({ month: parseInt(e.target.value, 10) })} className="w-full accent-amber-500" />
            <input type="range" min={1} max={28} step={1} value={settings.day} onChange={(e) => settings.update({ day: parseInt(e.target.value, 10) })} className="w-full accent-amber-500" />
          </label>
          <div className="mt-1 grid grid-cols-2 gap-1 text-slate-600 dark:text-slate-300">
            <span>Elevation {pos.elevation.toFixed(1)}°</span>
            <span>Azimuth {pos.azimuth.toFixed(0)}°</span>
            <span>Sunrise {formatHour(times.sunrise)}</span>
            <span>Sunset {formatHour(times.sunset)}</span>
            <span className="col-span-2">
              Site {project.site.lat.toFixed(4)}, {project.site.lng.toFixed(4)} · north {project.site.northAngle.toFixed(0)}°
            </span>
          </div>
          <label className="mt-2 flex items-center gap-2">
            <input type="checkbox" checked={settings.shadows} onChange={(e) => settings.update({ shadows: e.target.checked })} /> Soft shadows
          </label>
          <div className="mt-1 flex items-center gap-1 text-slate-500 dark:text-slate-400">
            <Lightbulb size={12} /> Add lights from Furnish → Lighting
          </div>
        </div>
      )}
    </div>
  );
}

function Btn({ children, active, title, onClick }: { children: React.ReactNode; active?: boolean; title: string; onClick: () => void }) {
  return (
    <button title={title} onClick={onClick} className={`grid h-8 w-8 place-items-center rounded-lg transition ${active ? 'bg-cyan-600 text-white' : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-700'}`}>
      {children}
    </button>
  );
}
