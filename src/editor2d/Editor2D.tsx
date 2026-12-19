import WifiMap from './WifiMap';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Circle, Group, Image as KImage, Layer, Line, Rect, Stage, Text } from 'react-konva';
import type Konva from 'konva';
import { Compass as CompassIcon, Maximize, Minus, Plus, RotateCcw, RotateCw, X } from 'lucide-react';
import { useProject, mutate, getProject } from '../store/projectStore';
import { useSettings, useUI } from '../store/uiStore';
import { createItem, selectedItems, moveJoinedEndpoint, useActiveLevelId } from '../store/actions';
import { wallSnapOn, wallSnapPose } from '../furniture/placement';
import { favoriteById } from '../store/favorites';
import { MEP_KINDS } from '../mep/mep';
import { MepLayer } from './mepLayer';
import type { MepRun, Item, Plant, Project, Room, TerrainStroke, Vec2, Wall, Dimension, Label, Opening } from '../core/types';
import { add, boundsOf, dist, norm, perp, polygonCentroid, projectOnWall, rotate, scale as sc, snap, sub, uid, wallLength, wallOutline, wallPointAt } from '../core/geometry';
import { formatLength, formatAngle, parseLength } from '../core/units';
import { makeItem, makeOpening, makeRoom, makeWall, OPENING_DEFAULTS, rectWalls } from '../core/factory';
import { catalogEntry, PLANTS_BY_ID } from '../core/catalog';
import { registry } from '../core/registry';
import { snapPoint, type SnapResult } from './snap';
import { pointAtDistance, rulerAt, snapAlongWall, STOP_NAMES, type WallRuler } from './wallRuler';
import {
  AutoDims,
  DimLine,
  DimensionShape,
  GridShape,
  ItemHandles,
  ItemShape,
  OpeningHighlight,
  PlantShape,
  PlotLayer,
  RoomShape,
  SEL,
  SymbolShapes,
  TerrainLayer,
  WallShape,
  viewRot,
} from './layers';
import { itemSymbols } from './symbols';
import { CeilingLayer } from './ceilingLayer';
import { ColumnShape, FoundationLayer, RoofShape, WarningMarkers, phaseGhostsWalls } from './structureLayer';
import { makeColumn } from '../structure/spec';
import { useAnalysis } from '../structure/liveAnalysis';
import type { Column, Roof } from '../core/types';

type KEvt = Konva.KonvaEventObject<MouseEvent | TouchEvent>;

type Drag =
  | { type: 'pan'; sx: number; sy: number; vx: number; vy: number }
  | { type: 'wall-move'; id: string; start: Vec2; a: Vec2; b: Vec2; moved: boolean }
  | { type: 'wall-end'; id: string; end: 'a' | 'b'; orig: Vec2; moved: boolean }
  | { type: 'wall-bulge'; id: string; moved: boolean }
  | { type: 'opening'; id: string; moved: boolean }
  | { type: 'room-move'; id: string; start: Vec2; pts: Vec2[]; moved: boolean }
  | { type: 'room-vertex'; id: string; index: number; moved: boolean }
  | { type: 'item-move'; id: string; grab: Vec2; moved: boolean }
  | { type: 'item-rotate'; id: string; moved: boolean }
  | { type: 'item-resize'; id: string; moved: boolean }
  | { type: 'plant-move'; id: string; grab: Vec2; moved: boolean }
  | { type: 'label-move'; id: string; grab: Vec2; moved: boolean }
  | { type: 'dim-offset'; id: string; moved: boolean }
  | { type: 'column-move'; id: string; grab: Vec2; moved: boolean }
  | { type: 'roof-move'; id: string; start: Vec2; pts: Vec2[]; moved: boolean }
  | { type: 'roof-vertex'; id: string; index: number; moved: boolean }
  | { type: 'rect'; start: Vec2 }
  | { type: 'measure' }
  | { type: 'terrain'; stroke: TerrainStroke }
  | { type: 'erase' }
  | { type: 'plant-paint'; last: Vec2 };

interface Draft {
  pts: Vec2[];
  arc?: { a: Vec2; b: Vec2 };
  rect?: { a: Vec2; b: Vec2 };
  measure?: { a: Vec2; b: Vec2 };
  dimA?: Vec2;
  stroke?: TerrainStroke;
}

const flat = (pts: Vec2[]) => pts.flatMap((p) => [p.x, p.y]);
const rectCornersLocal = (c: Vec2, w: number, d: number, rot: number): Vec2[] => {
  const cs = Math.cos(rot);
  const sn = Math.sin(rot);
  return [
    [-w / 2, -d / 2],
    [w / 2, -d / 2],
    [w / 2, d / 2],
    [-w / 2, d / 2],
  ].map(([x, y]) => ({ x: c.x + x * cs - y * sn, y: c.y + x * sn + y * cs }));
};

function useImage(src?: string) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    if (!src) {
      setImg(null);
      return;
    }
    const i = new window.Image();
    i.onload = () => setImg(i);
    i.src = src;
  }, [src]);
  return img;
}

export default function Editor2D() {
  const project = useProject((s) => s.project);
  const settings = useSettings();
  const tool = useUI((s) => s.tool);
  const selection = useUI((s) => s.selection);
  const multi = useUI((s) => s.multi);
  const mepKind = useUI((s) => s.mepKind);
  const overlay = useUI((s) => s.overlay);
  const phase = useUI((s) => s.phase);
  const structureTab = useUI((s) => s.sidebarTab === 'structure' && s.sidebarOpen);
  const levelId = useActiveLevelId();
  const ui = useUI.getState;
  const dark = settings.theme === 'dark';
  const units = settings.units;

  const wrapRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Konva.Stage>(null);
  const [size, setSize] = useState({ w: 800, h: 600 });
  const [view, setView] = useState({ x: 400, y: 300, scale: 45, rot: loadViewRot() });
  viewRot.deg = view.rot;
  const [draft, setDraft] = useState<Draft>({ pts: [] });
  const [hover, setHover] = useState<SnapResult | null>(null);
  const [lengthInput, setLengthInput] = useState<string | null>(null);
  /** Typed distance along the hovered wall, to place a new wall's start point exactly. */
  const [offsetInput, setOffsetInput] = useState<{ text: string; ruler: WallRuler; from: 'prev' | 'next' } | null>(null);
  const drag = useRef<Drag | null>(null);
  const keys = useRef({ shift: false, alt: false, space: false });
  const overlayImg = useImage(overlay?.dataUrl);

  // ----- sizing & registry
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    registry.stage2d = stageRef.current;
    return () => {
      registry.stage2d = null;
    };
  }, []);

  const level = project.levels.find((l) => l.id === levelId)!;
  const isGroundLevel = useMemo(() => Math.min(...project.levels.map((l) => l.elevation)) === level.elevation, [project.levels, level]);
  const ghostLevel = useMemo(() => {
    const below = project.levels.filter((l) => l.elevation < level.elevation).sort((a, b) => b.elevation - a.elevation);
    return below[0];
  }, [project.levels, level]);

  const walls = useMemo(() => project.walls.filter((w) => w.levelId === levelId), [project.walls, levelId]);
  const rooms = useMemo(() => project.rooms.filter((w) => w.levelId === levelId), [project.rooms, levelId]);
  const items = useMemo(() => project.items.filter((w) => w.levelId === levelId), [project.items, levelId]);
  const dims = useMemo(() => project.dimensions.filter((w) => w.levelId === levelId), [project.dimensions, levelId]);
  const labels = useMemo(() => project.labels.filter((w) => w.levelId === levelId), [project.labels, levelId]);
  const columns = useMemo(() => project.columns.filter((w) => w.levelId === levelId), [project.columns, levelId]);
  const roofs = useMemo(() => project.roofs.filter((w) => w.levelId === levelId), [project.roofs, levelId]);
  const liveAnalysis = useAnalysis((s) => s.a);
  const analysis = structureTab || phase !== 'all' ? liveAnalysis : null;

  const planCenter = useMemo(() => {
    const b = boundsOf(walls.flatMap((w) => [w.a, w.b]));
    return { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 };
  }, [walls]);

  const viewRotRef = useRef(view.rot);
  viewRotRef.current = view.rot;
  useEffect(() => {
    try {
      localStorage.setItem(VIEW_ROT_KEY, String(view.rot));
    } catch {
      /* storage unavailable */
    }
  }, [view.rot]);

  /** Turns the 2D view to `deg` (clockwise), keeping the centre of the canvas in place. */
  const setRotation = (deg: number) => {
    const r = ((((Math.round(deg * 10) / 10) % 360) + 540) % 360) - 180;
    setView((v) => {
      const c = { x: size.w / 2, y: size.h / 2 };
      const w = rotDeg({ x: (c.x - v.x) / v.scale, y: (c.y - v.y) / v.scale }, -v.rot);
      const q = rotDeg({ x: w.x * v.scale, y: w.y * v.scale }, r);
      return { ...v, rot: r === -180 ? 180 : r, x: c.x - q.x, y: c.y - q.y };
    });
  };

  // ----- fit view
  const fit = useCallback(() => {
    const p = getProject();
    const pts: Vec2[] = [
      ...p.walls.flatMap((w) => [w.a, w.b]),
      ...p.items.map((i) => ({ x: i.x, y: i.y })),
      ...p.plants.map((i) => ({ x: i.x, y: i.y })),
      ...p.site.plot,
      ...p.rooms.flatMap((r) => r.points),
    ];
    const ov = useUI.getState().overlay;
    if (ov?.visible) pts.push({ x: ov.x, y: ov.y }, { x: ov.x + ov.widthPx * ov.scale, y: ov.y + ov.heightPx * ov.scale });
    const rot = viewRotRef.current;
    const b = pts.length ? boundsOf(pts.map((q) => rotDeg(q, rot))) : { minX: -6, minY: -5, maxX: 6, maxY: 5 };
    const el = wrapRef.current;
    const w = el?.clientWidth ?? size.w;
    const h = el?.clientHeight ?? size.h;
    const bw = Math.max(4, b.maxX - b.minX);
    const bh = Math.max(4, b.maxY - b.minY);
    const s = Math.max(1, Math.min(Math.max(w - 120, w * .65) / bw, Math.max(h - 120, h * .65) / bh, 160));
    setView({ rot, scale: s, x: w / 2 - ((b.minX + b.maxX) / 2) * s, y: h / 2 - ((b.minY + b.maxY) / 2) * s });
  }, [size.w, size.h]);

  useEffect(() => {
    registry.fit2d = fit;
    return () => {
      registry.fit2d = null;
    };
  }, [fit]);

  const fittedOnce = useRef(false);
  useEffect(() => {
    if (!fittedOnce.current && size.w > 100) {
      fittedOnce.current = true;
      fit();
    }
  }, [size.w, fit]);

  // reset draft when the tool or level changes
  useEffect(() => {
    setDraft({ pts: [] });
    setLengthInput(null);
    setOffsetInput(null);
  }, [tool, levelId]);

  // ----- helpers
  const toWorld = (px: number, py: number): Vec2 => rotDeg({ x: (px - view.x) / view.scale, y: (py - view.y) / view.scale }, -view.rot);
  const toScreen = (p: Vec2): Vec2 => {
    const q = rotDeg(p, view.rot);
    return { x: q.x * view.scale + view.x, y: q.y * view.scale + view.y };
  };
  const pointer = (): Vec2 | null => {
    const st = stageRef.current;
    const p = st?.getPointerPosition();
    return p ? toWorld(p.x, p.y) : null;
  };

  const doSnap = (raw: Vec2, opts: { anchor?: Vec2 | null; toWalls?: boolean; exclude?: Set<string>; extra?: Vec2[] } = {}) =>
    snapPoint(raw, {
      project: getProject(),
      levelId,
      scale: view.scale,
      gridSize: settings.gridSize,
      snapGrid: settings.snapGrid,
      snapAngle: settings.snapAngle,
      strictAngle: keys.current.shift,
      free: keys.current.alt,
      ...opts,
    });

  /**
   * Snapping for the wall tools: also snaps onto existing walls (so a new wall can start or end part-way along one),
   * at round distances from the nearest wall end, junction or opening edge.
   */
  const wallToolSnap = (raw: Vec2, anchor?: Vec2 | null, extra?: Vec2[]): SnapResult => {
    const s = doSnap(raw, { anchor, extra, toWalls: !(anchor && keys.current.shift) });
    if (s.kind !== 'wall' || !s.wall || s.t === undefined) return s;
    const t = settings.snapGrid && !keys.current.alt ? snapAlongWall(getProject(), s.wall, s.t, view.scale, units) : s.t;
    return { ...s, t, p: wallPointAt(s.wall, t) };
  };

  const gridSnap = (p: Vec2): Vec2 => (settings.snapGrid && !keys.current.alt ? { x: snap(p.x, settings.gridSize), y: snap(p.y, settings.gridSize) } : p);

  const startMutation = (d: { moved: boolean }) => {
    if (!d.moved) {
      useProject.getState().checkpoint();
      d.moved = true;
      ui().set({ dragging: true });
    }
  };
  const live = (fn: (p: Project) => void) => mutate(fn, { record: false });

  const newWallDefaults = () => ({ thickness: settings.defaultWallThickness, height: level.height || settings.defaultWallHeight, heightEnd: level.height || settings.defaultWallHeight });

  // ----- shape handlers (select tool)
  const canSelect = tool === 'select';
  const begin = (e: KEvt) => {
    e.cancelBubble = true;
    const ev = e.evt as MouseEvent;
    if ('button' in ev && ev.button !== 0) return false;
    return true;
  };

  const onWallDown = (w: Wall) => (e: KEvt) => {
    if (!canSelect || !begin(e)) return;
    const p = pointer()!;
    // clicking within an opening span selects the opening
    const proj = projectOnWall(p, w);
    const L = wallLength(w);
    const op = getProject().openings.find((o) => o.wallId === w.id && Math.abs(o.t - proj.t) * L < o.width / 2);
    if (op) {
      ui().select({ kind: 'opening', id: op.id });
      drag.current = { type: 'opening', id: op.id, moved: false };
      return;
    }
    ui().select({ kind: 'wall', id: w.id });
    drag.current = { type: 'wall-move', id: w.id, start: p, a: { ...w.a }, b: { ...w.b }, moved: false };
  };
  const onRoomDown = (r: Room) => (e: KEvt) => {
    if (!canSelect || !begin(e)) return;
    ui().select({ kind: 'room', id: r.id });
    drag.current = { type: 'room-move', id: r.id, start: pointer()!, pts: r.points.map((q) => ({ ...q })), moved: false };
  };
  const onItemDown = (it: Item) => (e: KEvt) => {
    if (!canSelect || !begin(e)) return;
    const ev = e.evt as MouseEvent;
    const cur = ui().selection;
    if (ev.shiftKey && cur?.kind === 'item' && cur.id !== it.id) {
      // Shift-click picks extra items for grouping.
      const picked=new Set([cur.id,...ui().multi]);
      const peers=items.filter(i=>it.groupId?i.groupId===it.groupId:i.id===it.id);
      const remove=picked.has(it.id);
      for(const peer of peers)if(peer.id!==cur.id){if(remove)picked.delete(peer.id);else picked.add(peer.id)}
      ui().set({multi:[...picked].filter(id=>id!==cur.id)});
      return;
    }
    if(cur?.kind==='item' && multi.includes(it.id)){
      ui().set({selection:{kind:'item',id:it.id},multi:[cur.id,...multi.filter(id=>id!==it.id)]});
    }else if(cur?.id!==it.id) ui().select({ kind: 'item', id: it.id });
    const p = pointer()!;
    drag.current = { type: 'item-move', id: it.id, grab: sub(p, it), moved: false };
  };
  const onPlantDown = (pl: Plant) => (e: KEvt) => {
    if (!canSelect || !begin(e)) return;
    ui().select({ kind: 'plant', id: pl.id });
    drag.current = { type: 'plant-move', id: pl.id, grab: sub(pointer()!, pl), moved: false };
  };
  const onLabelDown = (l: Label) => (e: KEvt) => {
    if (!canSelect || !begin(e)) return;
    ui().select({ kind: 'label', id: l.id });
    drag.current = { type: 'label-move', id: l.id, grab: sub(pointer()!, l), moved: false };
  };
  const onMepDown = (r: MepRun) => (e: KEvt) => {
    if (!canSelect || !begin(e)) return;
    ui().select({ kind: 'mep', id: r.id });
  };
  const onColumnDown = (c: Column) => (e: KEvt) => {
    if (!canSelect || !begin(e)) return;
    ui().select({ kind: 'column', id: c.id });
    drag.current = { type: 'column-move', id: c.id, grab: sub(pointer()!, c), moved: false };
  };
  const onRoofDown = (r: Roof) => (e: KEvt) => {
    if (!canSelect || !begin(e)) return;
    const editing = phase === 'roof' || structureTab || (selection?.kind==='roof' && selection.id===r.id);
    ui().select({ kind: 'roof', id: r.id });
    if (!editing) return;
    drag.current = { type: 'roof-move', id: r.id, start: pointer()!, pts: r.points.map((q) => ({ ...q })), moved: false };
  };
  /** Snaps a pillar to wall corners / wall lines and turns it to follow the wall. */
  const columnPose = (raw: Vec2, exclude?: string): { p: Vec2; rotation?: number } => {
    let s = doSnap(raw, { toWalls: true, extra: columns.filter((c) => c.id !== exclude).map((c) => ({ x: c.x, y: c.y })) });
    if (s.kind === 'wall' && s.wall && s.t !== undefined && settings.snapGrid && !keys.current.alt) {
      const t = snapAlongWall(getProject(), s.wall, s.t, view.scale, units);
      s = { ...s, t, p: wallPointAt(s.wall, t) };
    }
    setHover(s);
    const w = s.wall ?? (s.kind === 'endpoint' ? walls.find((x) => dist(x.a, s.p) < 0.02 || dist(x.b, s.p) < 0.02) : undefined);
    if (!w) return { p: s.kind === 'none' ? gridSnap(raw) : s.p };
    const d = sub(w.b, w.a);
    let r = Math.atan2(d.y, d.x) % (Math.PI / 2);
    if (r > Math.PI / 4) r -= Math.PI / 2;
    if (r <= -Math.PI / 4) r += Math.PI / 2;
    return { p: s.p, rotation: r };
  };
  const onDimDown = (d: Dimension) => (e: KEvt) => {
    if (!canSelect || !begin(e)) return;
    ui().select({ kind: 'dimension', id: d.id });
    drag.current = { type: 'dim-offset', id: d.id, moved: false };
  };
  const onTerrainDown = (s: TerrainStroke, e: KEvt) => {
    if (!canSelect || !isGroundLevel || !begin(e)) return;
    ui().select({ kind: 'terrain', id: s.id });
  };

  // ----- stage events
  /** Screen positions of the last two presses, so a double-click only counts when both hit the same spot. */
  const downs = useRef<[Vec2 | null, Vec2 | null]>([null, null]);
  const onDown = (e: KEvt) => {
    const ev = e.evt as MouseEvent;
    const st = stageRef.current!;
    const sp = st.getPointerPosition();
    if (!sp) return;
    downs.current = [downs.current[1], { x: sp.x, y: sp.y }];
    const isMiddle = 'button' in ev && ev.button === 1;
    const isRight = 'button' in ev && ev.button === 2;
    if (isMiddle || keys.current.space || tool === 'pan' || (isRight && !draft.pts.length && !draft.arc && !draft.dimA)) {
      drag.current = { type: 'pan', sx: sp.x, sy: sp.y, vx: view.x, vy: view.y };
      return;
    }
    if (isRight) {
      setDraft({ pts: [] });
      return;
    }
    const raw = toWorld(sp.x, sp.y);
    const last = draft.pts[draft.pts.length - 1];

    switch (tool) {
      case 'select':
        ui().select(null);
        drag.current = { type: 'pan', sx: sp.x, sy: sp.y, vx: view.x, vy: view.y };
        return;
      case 'wall':
      case 'arc': {
        if (draft.arc) {
          const { a, b } = draft.arc;
          const n = perp(norm(sub(b, a)));
          const bulge = (raw.x - (a.x + b.x) / 2) * n.x + (raw.y - (a.y + b.y) / 2) * n.y;
          mutate((p) => {
            p.walls.push(makeWall(levelId, a, b, { ...newWallDefaults(), bulge }));
          });
          setDraft({ pts: [b] });
          return;
        }
        const s = wallToolSnap(raw, last, draft.pts);
        if (!last) {
          setDraft({ pts: [s.p] });
          return;
        }
        if (dist(last, s.p) < 0.05) return;
        if (tool === 'arc') {
          setDraft({ pts: [], arc: { a: last, b: s.p } });
          return;
        }
        mutate((p) => {
          p.walls.push(makeWall(levelId, last, s.p, newWallDefaults()));
        });
        const closed = draft.pts.length > 1 && dist(s.p, draft.pts[0]) < 0.02;
        setDraft({ pts: closed ? [] : [...draft.pts, s.p] });
        setLengthInput(null);
        return;
      }
      case 'marquee':
        drag.current={type:'rect',start:raw};
        setDraft({pts:[],rect:{a:raw,b:raw}});
        return;
      case 'rect': {
        const s = doSnap(raw);
        drag.current = { type: 'rect', start: s.p };
        setDraft({ pts: [], rect: { a: s.p, b: s.p } });
        return;
      }
      case 'mep': {
        const s = doSnap(raw, { anchor: last, extra: [...draft.pts, ...mepAnchors()] });
        if (last && dist(last, s.p) < 0.02) return;
        setDraft({ pts: [...draft.pts, s.p] });
        return;
      }
      case 'room': {
        const s = doSnap(raw, { anchor: last, extra: draft.pts });
        if (draft.pts.length >= 3 && dist(s.p, draft.pts[0]) < 12 / view.scale) {
          finishRoom(draft.pts);
          return;
        }
        setDraft({ pts: [...draft.pts, s.p] });
        return;
      }
      case 'opening': {
        const hit = nearestWall(raw);
        if (!hit) {
          ui().notify('Click on a wall to place the opening');
          return;
        }
        const kind = ui().placeOpening;
        const d = OPENING_DEFAULTS[kind];
      if (!d) return;
        const L = wallLength(hit.wall);
        const half = d.width / 2 / L;
        const t = Math.min(1 - half, Math.max(half, hit.t));
        const o = makeOpening(hit.wall.id, kind, t, { width: Math.min(d.width, L * 0.95) });
        mutate((p) => {
          p.openings.push(o);
        });
        ui().set({ selection: { kind: 'opening', id: o.id } });
        return;
      }
      case 'item': {
        const ref = ui().placeCatalogId;
        const p = gridSnap(raw);
        const it = ui().placeModelId ? makeItem(levelId, ref, p.x, p.y, { modelId: ui().placeModelId, name: 'Imported model' }) : createItem(levelId, ref, p.x, p.y);
        if (ui().placeModelId) {
          const meta = getProject().items.find((i) => i.modelId === ui().placeModelId);
          if (meta) Object.assign(it, { width: meta.width, depth: meta.depth, height: meta.height, name: meta.name });
        }
        mutate((d) => {
          d.items.push(it);
        });
        ui().set({ selection: { kind: 'item', id: it.id }, tool: 'select' });
        return;
      }
      case 'plant': {
        addPlant(raw);
        drag.current = { type: 'plant-paint', last: raw };
        return;
      }
      case 'dimension': {
        const s = doSnap(raw, { anchor: draft.dimA, toWalls: true });
        if (!draft.dimA) {
          setDraft({ pts: [], dimA: s.p });
          return;
        }
        const a = draft.dimA;
        mutate((p) => {
          p.dimensions.push({ id: uid('dim'), levelId, a, b: s.p, offset: -0.4 });
        });
        setDraft({ pts: [] });
        return;
      }
      case 'column': {
        const pose = columnPose(raw);
        const sp = getProject().structure;
        const c = makeColumn(levelId, pose.p.x, pose.p.y, { width: sp.columnWidth, depth: sp.columnDepth, rotation: pose.rotation ?? 0 });
        mutate((p) => {
          p.columns.push(c);
        });
        ui().set({ selection: { kind: 'column', id: c.id } });
        return;
      }
      case 'label': {
        const l: Label = { id: uid('label'), levelId, x: raw.x, y: raw.y, text: 'Label', size: 0.35, color: dark ? '#f8fafc' : '#0f172a' };
        mutate((p) => {
          p.labels.push(l);
        });
        ui().set({ selection: { kind: 'label', id: l.id }, tool: 'select' });
        return;
      }
      case 'measure': {
        const s = doSnap(raw, { toWalls: true });
        setDraft({ pts: [], measure: { a: s.p, b: s.p } });
        drag.current = { type: 'measure' };
        return;
      }
      case 'terrain': {
        const stroke: TerrainStroke = { id: uid('ter'), kind: ui().terrainKind, radius: ui().brushRadius, points: [raw] };
        drag.current = { type: 'terrain', stroke };
        setDraft({ pts: [], stroke });
        return;
      }
      case 'erase-terrain': {
        useProject.getState().checkpoint();
        eraseAt(raw);
        drag.current = { type: 'erase' };
        return;
      }
      default:
        return;
    }
  };

  const nearestWall = (p: Vec2) => {
    let best: { wall: Wall; t: number; d: number } | null = null;
    for (const w of walls) {
      const r = projectOnWall(p, w);
      if (r.d < w.thickness / 2 + 0.4 && (!best || r.d < best.d)) best = { wall: w, t: r.t, d: r.d };
    }
    return best;
  };

  const addPlant = (p: Vec2) => {
    const species = ui().placePlant;
    const pl: Plant = { id: uid('plant'), species, x: p.x, y: p.y, scale: 0.85 + Math.random() * 0.3, rotation: Math.random() * Math.PI * 2 };
    mutate((d) => {
      d.plants.push(pl);
    });
  };

  const eraseAt = (p: Vec2) => {
    const r = ui().brushRadius;
    const hit = getProject().terrain.filter((s) => s.points.some((q) => dist(q, p) < s.radius + r * 0.5));
    if (hit.length) {
      const ids = new Set(hit.map((h) => h.id));
      live((d) => {
        d.terrain = d.terrain.filter((s) => !ids.has(s.id));
      });
    }
  };

  const finishRoom = (pts: Vec2[]) => {
    if (pts.length < 3) return;
    const r = makeRoom(levelId, pts, { name: `Room ${rooms.length + 1}` });
    mutate((p) => {
      p.rooms.push(r);
    });
    setDraft({ pts: [] });
    ui().set({ selection: { kind: 'room', id: r.id }, tool: 'select' });
  };

  const finishMep = (pts: Vec2[]) => {
    setDraft({ pts: [] });
    if (pts.length < 2) return;
    const run: MepRun = { id: uid('mep'), levelId, kind: ui().mepKind, points: pts };
    mutate((p) => {
      p.mep.push(run);
    });
  };
  const mepAnchors = () => items.map((i) => ({ x: i.x, y: i.y }));

  const onMove = () => {
    const st = stageRef.current!;
    const sp = st.getPointerPosition();
    if (!sp) return;
    const raw = toWorld(sp.x, sp.y);
    ui().set({ cursor: raw });
    const d = drag.current;
    const last = draft.pts[draft.pts.length - 1];

    if (!d) {
      if (tool === 'wall' || tool === 'arc') setHover(draft.arc ? doSnap(raw) : wallToolSnap(raw, last, draft.pts));
      else if (tool === 'room') setHover(doSnap(raw, { anchor: last, extra: draft.pts }));
      else if (tool === 'mep') setHover(doSnap(raw, { anchor: last, extra: [...draft.pts, ...mepAnchors()] }));
      else if (tool === 'rect' || tool === 'measure') setHover(doSnap(raw, { toWalls: tool === 'measure' }));
      else if (tool === 'dimension') setHover(doSnap(raw, { anchor: draft.dimA, toWalls: true }));
      else if (tool === 'column') columnPose(raw);
      else if (tool === 'opening') {
        const hit = nearestWall(raw);
        setHover(hit ? { p: raw, kind: 'wall', guides: [], wall: hit.wall, t: hit.t } : { p: raw, kind: 'none', guides: [] });
      } else setHover({ p: tool === 'item' ? gridSnap(raw) : raw, kind: 'none', guides: [] });
      return;
    }

    switch (d.type) {
      case 'pan':
        setView((v) => ({ ...v, x: d.vx + sp.x - d.sx, y: d.vy + sp.y - d.sy }));
        return;
      case 'wall-move': {
        const delta = gridSnapDelta(sub(raw, d.start));
        if (!d.moved && Math.hypot(delta.x, delta.y) < 1e-6) return;
        startMutation(d);
        live((p) => {
          const w = p.walls.find((x) => x.id === d.id);
          if (!w) return;
          const na = add(d.a, delta);
          const nb = add(d.b, delta);
          moveJoinedEndpoint(p, levelId, w.a, na);
          moveJoinedEndpoint(p, levelId, w.b, nb);
          w.a = na;
          w.b = nb;
        });
        return;
      }
      case 'wall-end': {
        const w = getProject().walls.find((x) => x.id === d.id);
        if (!w) return;
        const other = d.end === 'a' ? w.b : w.a;
        const s = doSnap(raw, { anchor: other, exclude: new Set([w.id]) });
        setHover(s);
        startMutation(d);
        live((p) => {
          const ww = p.walls.find((x) => x.id === d.id)!;
          moveJoinedEndpoint(p, levelId, ww[d.end], s.p);
          ww[d.end] = { ...s.p };
        });
        return;
      }
      case 'wall-bulge': {
        startMutation(d);
        live((p) => {
          const w = p.walls.find((x) => x.id === d.id);
          if (!w) return;
          const n = perp(norm(sub(w.b, w.a)));
          let b = (raw.x - (w.a.x + w.b.x) / 2) * n.x + (raw.y - (w.a.y + w.b.y) / 2) * n.y;
          if (Math.abs(b) < 6 / view.scale) b = 0;
          w.bulge = b;
        });
        return;
      }
      case 'opening': {
        startMutation(d);
        live((p) => {
          const o = p.openings.find((x) => x.id === d.id);
          const w = o && p.walls.find((x) => x.id === o.wallId);
          if (!o || !w) return;
          const L = wallLength(w);
          const half = o.width / 2 / L;
          let t = projectOnWall(raw, w).t;
          if (settings.snapGrid && !keys.current.alt) t = snap(t * L, settings.gridSize / 2) / L;
          o.t = Math.min(1 - half, Math.max(half, t));
        });
        return;
      }
      case 'room-move': {
        const delta = gridSnapDelta(sub(raw, d.start));
        startMutation(d);
        live((p) => {
          const r = p.rooms.find((x) => x.id === d.id);
          if (r) r.points = d.pts.map((q) => add(q, delta));
        });
        return;
      }
      case 'room-vertex': {
        const r = getProject().rooms.find((x) => x.id === d.id);
        if (!r) return;
        const s = doSnap(raw, { toWalls: false });
        startMutation(d);
        live((p) => {
          const rr = p.rooms.find((x) => x.id === d.id);
          if (rr) rr.points[d.index] = { ...s.p };
        });
        return;
      }
      case 'item-move': {
        startMutation(d);
        const target = sub(raw, d.grab);
        const cur = getProject().items.find((x) => x.id === d.id);
        const lone = cur && !cur.groupId && !multi.length;
        const pose = cur && lone && wallSnapOn(cur) && !keys.current.alt ? wallSnapPose(walls, cur, target, 0.35) : null;
        const s = pose ?? alignItem(target, d.id);
        if (pose) setHover({ p: pose, kind: 'wall', guides: [] });
        live((p) => {
          const it = p.items.find((x) => x.id === d.id);
          if (!it) return;
          const dx = s.x - it.x;
          const dy = s.y - it.y;
          for (const m of selectedItems(p, it.id)) {
            m.x += dx;
            m.y += dy;
          }
          if (pose) it.rotation = pose.rotation;
        });
        return;
      }
      case 'item-rotate': {
        startMutation(d);
        live((p) => {
          const it = p.items.find((x) => x.id === d.id);
          if (!it) return;
          let a = Math.atan2(raw.y - it.y, raw.x - it.x) + Math.PI / 2;
          const step = keys.current.shift ? Math.PI / 4 : Math.PI / 12;
          if (!keys.current.alt) a = Math.round(a / step) * step;
          it.rotation = a;
        });
        return;
      }
      case 'item-resize': {
        startMutation(d);
        live((p) => {
          const it = p.items.find((x) => x.id === d.id);
          if (!it) return;
          const local = rotate(sub(raw, it), -it.rotation);
          let w = Math.max(0.05, Math.abs(local.x) * 2);
          let dd = Math.max(0.05, Math.abs(local.y) * 2);
          if (settings.snapGrid && !keys.current.alt) {
            w = Math.max(settings.gridSize / 2, snap(w, settings.gridSize / 2));
            dd = Math.max(settings.gridSize / 2, snap(dd, settings.gridSize / 2));
          }
          if (keys.current.shift) {
            const k = Math.max(w / it.width, dd / it.depth);
            w = it.width * k;
            dd = it.depth * k;
          }
          it.width = w;
          it.depth = dd;
        });
        return;
      }
      case 'plant-move':
      case 'label-move': {
        startMutation(d);
        const t = sub(raw, d.grab);
        live((p) => {
          const arr: { id: string; x: number; y: number }[] = d.type === 'plant-move' ? p.plants : p.labels;
          const o = arr.find((x) => x.id === d.id);
          if (o) {
            const g = d.type === 'label-move' ? gridSnap(t) : t;
            o.x = g.x;
            o.y = g.y;
          }
        });
        return;
      }
      case 'column-move': {
        startMutation(d);
        const pose = keys.current.alt ? { p: sub(raw, d.grab) } : columnPose(sub(raw, d.grab), d.id);
        live((p) => {
          const c = p.columns.find((x) => x.id === d.id);
          if (!c) return;
          c.x = pose.p.x;
          c.y = pose.p.y;
          if (pose.rotation !== undefined) c.rotation = pose.rotation;
          c.auto = false;
        });
        return;
      }
      case 'roof-move': {
        startMutation(d);
        const delta = gridSnapDelta(sub(raw, d.start));
        live((p) => {
          const r = p.roofs.find((x) => x.id === d.id);
          if (r) r.points = d.pts.map((q) => add(q, delta));
        });
        return;
      }
      case 'roof-vertex': {
        startMutation(d);
        const sn = doSnap(raw, { toWalls: false });
        setHover(sn);
        live((p) => {
          const r = p.roofs.find((x) => x.id === d.id);
          if (r) r.points[d.index] = { ...sn.p };
        });
        return;
      }
      case 'dim-offset': {
        startMutation(d);
        live((p) => {
          const dm = p.dimensions.find((x) => x.id === d.id);
          if (!dm) return;
          const n = perp(norm(sub(dm.b, dm.a)));
          dm.offset = (raw.x - dm.a.x) * n.x + (raw.y - dm.a.y) * n.y;
        });
        return;
      }
      case 'rect': {
        const s = doSnap(raw);
        setHover(s);
        setDraft({ pts: [], rect: { a: d.start, b: tool==='marquee'?raw:s.p } });
        return;
      }
      case 'measure': {
        const s = doSnap(raw, { toWalls: true, anchor: draft.measure?.a });
        setHover(s);
        setDraft((dr) => (dr.measure ? { ...dr, measure: { a: dr.measure.a, b: s.p } } : dr));
        return;
      }
      case 'terrain': {
        const lastP = d.stroke.points[d.stroke.points.length - 1];
        if (dist(lastP, raw) > d.stroke.radius * 0.3) {
          d.stroke = { ...d.stroke, points: [...d.stroke.points, raw] };
          setDraft({ pts: [], stroke: d.stroke });
        }
        setHover({ p: raw, kind: 'none', guides: [] });
        return;
      }
      case 'erase':
        eraseAt(raw);
        setHover({ p: raw, kind: 'none', guides: [] });
        return;
      case 'plant-paint': {
        const def = PLANTS_BY_ID[ui().placePlant];
        if (dist(d.last, raw) > def.canopy * 0.9) {
          addPlant(raw);
          d.last = raw;
        }
        setHover({ p: raw, kind: 'none', guides: [] });
        return;
      }
    }
  };

  const gridSnapDelta = (v: Vec2): Vec2 => (settings.snapGrid && !keys.current.alt ? { x: snap(v.x, settings.gridSize), y: snap(v.y, settings.gridSize) } : v);

  /** Grid snap + smart alignment of an item's centre with other items and wall endpoints. */
  const alignItem = (p: Vec2, id: string): Vec2 => {
    let q = gridSnap(p);
    if (keys.current.alt) return p;
    const tol = 8 / view.scale;
    const guides: { from: Vec2; to: Vec2 }[] = [];
    const targets = [...items.filter((i) => i.id !== id).map((i) => ({ x: i.x, y: i.y })), ...walls.flatMap((w) => [w.a, w.b])];
    let bx: Vec2 | null = null;
    let by: Vec2 | null = null;
    for (const t of targets) {
      if (Math.abs(t.x - p.x) < tol && (!bx || Math.abs(t.x - p.x) < Math.abs(bx.x - p.x))) bx = t;
      if (Math.abs(t.y - p.y) < tol && (!by || Math.abs(t.y - p.y) < Math.abs(by.y - p.y))) by = t;
    }
    q = { ...q };
    if (bx) {
      q.x = bx.x;
      guides.push({ from: bx, to: q });
    }
    if (by) {
      q.y = by.y;
      guides.push({ from: by, to: q });
    }
    setHover({ p: q, kind: guides.length ? 'align' : 'none', guides });
    return q;
  };

  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (ui().dragging) ui().set({ dragging: false });
    if (d.type === 'rect' && draft.rect) {
      const { a, b } = draft.rect;
      const x0 = Math.min(a.x, b.x);
      const x1 = Math.max(a.x, b.x);
      const y0 = Math.min(a.y, b.y);
      const y1 = Math.max(a.y, b.y);
      if(tool==='marquee'){
        const hit=items.filter(i=>i.x>=x0&&i.x<=x1&&i.y>=y0&&i.y<=y1);
        const groups=new Set(hit.filter(i=>i.groupId).map(i=>i.groupId));
        const ids=items.filter(i=>hit.includes(i)||(i.groupId&&groups.has(i.groupId))).map(i=>i.id);
        ui().set({tool:'select',selection:ids.length?{kind:'item',id:ids[0]}:null,multi:ids.slice(1)});
        ui().notify(ids.length?ids.length+' items selected':'No item centres inside the box');
      }else if (x1 - x0 > 0.3 && y1 - y0 > 0.3) {
        const ws = rectWalls(levelId, x0, y0, x1, y1, newWallDefaults());
        const r = makeRoom(levelId, [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }], { name: `Room ${rooms.length + 1}` });
        mutate((p) => {
          p.walls.push(...ws);
          p.rooms.push(r);
        });
      }
      setDraft({ pts: [] });
    }
    if (d.type === 'terrain') {
      const s = d.stroke;
      mutate((p) => {
        p.terrain.push(s);
      });
      setDraft({ pts: [] });
    }
    if ('moved' in d && d.moved) ui().set({ dragging: false });
    setHover((h) => (h && h.guides.length ? { ...h, guides: [] } : h));
  };

  const onDbl = () => {
    // Konva fires dblclick for any two quick clicks; only treat it as "finish" when both clicks hit the same spot
    const [a, b] = downs.current;
    if (!a || !b || Math.hypot(a.x - b.x, a.y - b.y) > 8) return;
    if (tool === 'wall' || tool === 'arc') setDraft({ pts: [] });
    if (tool === 'room' && draft.pts.length >= 3) finishRoom(draft.pts);
    if (tool === 'mep') finishMep(draft.pts);
  };

  const onWheel = (e: Konva.KonvaEventObject<WheelEvent>) => {
    e.evt.preventDefault();
    const st = stageRef.current!;
    const p = st.getPointerPosition();
    if (!p) return;
    const factor = Math.exp(-e.evt.deltaY * 0.0015);
    zoomAt(p, factor);
  };

  const zoomAt = (p: { x: number; y: number }, factor: number) => {
    setView((v) => {
      const s = Math.min(800, Math.max(2, v.scale * factor));
      const wx = (p.x - v.x) / v.scale;
      const wy = (p.y - v.y) / v.scale;
      return { ...v, scale: s, x: p.x - wx * s, y: p.y - wy * s };
    });
  };

  // ----- keyboard (editor-local)
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      keys.current.shift = e.shiftKey;
      keys.current.alt = e.altKey;
      const target = e.target as HTMLElement;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) return;
      if (e.code === 'Space') {
        keys.current.space = true;
        e.preventDefault();
      }
      const t = useUI.getState().tool;
      if ((t === 'wall' || t === 'arc') && !draft.pts.length && !draft.arc && hover?.kind === 'wall' && hover.wall && hover.t !== undefined && /^[0-9.]$/.test(e.key)) {
        const ruler = rulerAt(getProject(), hover.wall, hover.t);
        const key = e.key;
        setOffsetInput({ text: key, ruler, from: ruler.d - ruler.prev.d <= ruler.next.d - ruler.d ? 'prev' : 'next' });
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if ((t === 'wall' || t === 'arc') && draft.pts.length && /^[0-9.]$/.test(e.key)) {
        const key = e.key;
        setLengthInput((v) => (v ?? '') + key);
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (e.key === 'Escape') {
        if (draft.pts.length || draft.arc || draft.dimA || draft.measure) {
          setDraft({ pts: [] });
          e.stopPropagation();
        }
      }
      if (e.key === 'Enter') {
        if (t === 'room' && draft.pts.length >= 3) finishRoom(draft.pts);
        else if (t === 'mep') finishMep(draft.pts);
        else if (t === 'wall' || t === 'arc') setDraft({ pts: [] });
      }
      if (e.key === 'Backspace' && draft.pts.length) {
        setDraft((d) => ({ ...d, pts: d.pts.slice(0, -1) }));
        e.stopPropagation();
      }
    };
    const up = (e: KeyboardEvent) => {
      keys.current.shift = e.shiftKey;
      keys.current.alt = e.altKey;
      if (e.code === 'Space') keys.current.space = false;
    };
    window.addEventListener('keydown', down, true);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down, true);
      window.removeEventListener('keyup', up);
    };
  });

  const applyLengthInput = (text: string) => {
    const last = draft.pts[draft.pts.length - 1];
    if (!last) return;
    const [lenStr, angStr] = text.split('@');
    const L = parseLength(lenStr, units, 'large');
    if (!L || L <= 0) {
      ui().notify(`Couldn't read "${lenStr}". Try 12.6 (12' 6"), 3.5m or 350cm`);
      return;
    }
    let dir: Vec2;
    if (angStr !== undefined && angStr.trim() !== '' && !isNaN(parseFloat(angStr))) {
      const a = (parseFloat(angStr) * Math.PI) / 180;
      dir = { x: Math.cos(a), y: -Math.sin(a) };
    } else {
      const h = hover?.p ?? { x: last.x + 1, y: last.y };
      dir = dist(h, last) > 1e-6 ? norm(sub(h, last)) : { x: 1, y: 0 };
    }
    const end = add(last, sc(dir, L));
    if (tool === 'arc') {
      setDraft({ pts: [], arc: { a: last, b: end } });
    } else {
      mutate((p) => {
        p.walls.push(makeWall(levelId, last, end, newWallDefaults()));
      });
      setDraft({ pts: [...draft.pts, end] });
    }
    setLengthInput(null);
  };

  /** Where a typed along-wall distance puts the start point, or null if it can't be read. */
  const offsetTarget = (o: NonNullable<typeof offsetInput>): { p: Vec2; d: number; clamped: boolean } | null => {
    const v = parseLength(o.text, units, 'large');
    if (v === null || v < 0) return null;
    const { ruler } = o;
    const raw = o.from === 'prev' ? ruler.prev.d + v : ruler.next.d - v;
    const d = Math.min(ruler.L, Math.max(0, raw));
    return { p: pointAtDistance(ruler.wall, d), d, clamped: Math.abs(d - raw) > 1e-6 };
  };
  const applyOffsetInput = (o: NonNullable<typeof offsetInput>) => {
    const r = offsetTarget(o);
    if (!r) {
      ui().notify(`Couldn't read "${o.text}". Try 5 (5'), 5.6 (5' 6"), 1.2m or 90cm`);
      return;
    }
    if (r.clamped) ui().notify('That distance runs past the end of the wall, so the start point was put at the wall end');
    setDraft({ pts: [r.p] });
    setOffsetInput(null);
  };

  // ----- drag & drop from the sidebar palettes
  const onPaletteDrop = (e: React.DragEvent) => {
    const raw = e.dataTransfer.getData('application/x-fps');
    if (!raw) return;
    e.preventDefault();
    e.stopPropagation();
    let data: { type: 'opening' | 'item' | 'plant' | 'favorite'; id: string };
    try {
      data = JSON.parse(raw);
    } catch {
      return;
    }
    const r = wrapRef.current!.getBoundingClientRect();
    const w = toWorld(e.clientX - r.left, e.clientY - r.top);
    if (data.type === 'opening') {
      const hit = nearestWall(w);
      if (!hit) return ui().notify('Drop doors and windows onto a wall');
      const kind = data.id as keyof typeof OPENING_DEFAULTS;
      const d = OPENING_DEFAULTS[kind];
      const L = wallLength(hit.wall);
      const width = Math.min(d.width, L * 0.95);
      const half = width / 2 / L;
      const o = makeOpening(hit.wall.id, kind, Math.min(1 - half, Math.max(half, hit.t)), { width });
      mutate((p) => {
        p.openings.push(o);
      });
      ui().set({ selection: { kind: 'opening', id: o.id }, tool: 'select' });
    } else if (data.type === 'item' || data.type === 'favorite') {
      const p = gridSnap(w);
      const it = createItem(levelId, data.type === 'favorite' ? `fav:${data.id}` : data.id, p.x, p.y);
      mutate((d) => {
        d.items.push(it);
      });
      ui().set({ selection: { kind: 'item', id: it.id }, tool: 'select' });
    } else if (data.type === 'plant') {
      ui().set({ placePlant: data.id as Plant['species'] });
      addPlant(w);
    }
  };

  // ----- derived render data
  const selWall = selection?.kind === 'wall' ? walls.find((w) => w.id === selection.id) : undefined;
  const selRoom = selection?.kind === 'room' ? rooms.find((w) => w.id === selection.id) : undefined;
  const selItem = selection?.kind === 'item' ? items.find((w) => w.id === selection.id) : undefined;
  const selOpening: Opening | undefined = selection?.kind === 'opening' ? project.openings.find((o) => o.id === selection.id) : undefined;
  const selOpeningWall = selOpening ? walls.find((w) => w.id === selOpening.wallId) : undefined;

  const s = view.scale;
  const last = draft.pts[draft.pts.length - 1];
  const hp = hover?.p;
  const ghostWalls = ghostLevel && settings.showGhost ? project.walls.filter((w) => w.levelId === ghostLevel.id) : [];

  const cursorStyle =
    tool === 'pan' ? 'grab' : tool === 'select' ? 'default' : tool === 'erase-terrain' ? 'cell' : 'crosshair';

  const lengthScreen = hp ? (() => {
    const q = toScreen(hp);
    return { x: Math.min(q.x + 16, size.w - 250), y: Math.min(q.y + 16, size.h - 90) };
  })() : { x: 20, y: 20 };

  // Live distances along the wall being snapped onto (wall and pillar tools).
  const offsetPreview = offsetInput ? offsetTarget(offsetInput) : null;
  const ruler: { r: WallRuler; p: Vec2; side: number } | null = (() => {
    if (offsetInput) return offsetPreview ? { r: { ...offsetInput.ruler, d: offsetPreview.d }, p: offsetPreview.p, side: 1 } : null;
    if (!hover || hover.kind !== 'wall' || !hover.wall || hover.t === undefined || !hp) return null;
    if (tool !== 'wall' && tool !== 'arc' && tool !== 'column') return null;
    const r = rulerAt(project, hover.wall, hover.t);
    // labels go on the side away from where the new wall comes from
    const n = perp(norm(sub(hover.wall.b, hover.wall.a)));
    const side = last ? ((last.x - hp.x) * n.x + (last.y - hp.y) * n.y > 0 ? -1 : 1) : 1;
    return { r, p: hp, side };
  })();

  return (
    <div
      ref={wrapRef}
      className="relative h-full w-full overflow-hidden bg-slate-50 dark:bg-slate-900"
      style={{ cursor: cursorStyle }}
      onContextMenu={(e) => e.preventDefault()}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('application/x-fps')) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
        }
      }}
      onDrop={onPaletteDrop}
    >
      <Stage
        ref={stageRef}
        width={size.w}
        height={size.h}
        onMouseDown={onDown}
        onTouchStart={onDown}
        onMouseMove={onMove}
        onTouchMove={onMove}
        onMouseUp={onUp}
        onTouchEnd={onUp}
        onMouseLeave={() => {
          ui().set({ cursor: null });
        }}
        onDblClick={onDbl}
        onWheel={onWheel}
      >
        <Layer listening={false}>
          <Rect x={0} y={0} width={size.w} height={size.h} fill={dark ? '#0f172a' : '#f8fafc'} />
          <GridShape width={size.w} height={size.h} view={view} gridSize={settings.gridSize} dark={dark} />
        </Layer>
        <Layer>
          <Group x={view.x} y={view.y} scaleX={s} scaleY={s} rotation={view.rot}>
            {overlayImg && overlay?.visible && (
              <KImage image={overlayImg} x={overlay.x} y={overlay.y} width={overlay.widthPx * overlay.scale} height={overlay.heightPx * overlay.scale} opacity={overlay.opacity} listening={false} />
            )}
            <Group opacity={isGroundLevel ? 1 : 0.35} listening={isGroundLevel}>
              <TerrainLayer strokes={project.terrain} selectedId={selection?.kind === 'terrain' ? selection.id : undefined} onDown={onTerrainDown} />
              {draft.stroke && <TerrainLayer strokes={[draft.stroke]} />}
            </Group>
            <PlotLayer plot={project.site.plot} setback={project.site.setback} scale={s} units={units} />
            {rooms.map((r) => (
              <RoomShape key={r.id} room={r} scale={s} units={units} selected={selRoom?.id === r.id} onDown={onRoomDown(r)} dark={dark} />
            ))}
            {selItem && !multi.length && <WifiMap source={selItem} items={items} walls={walls} rooms={rooms}/>}
            {ghostWalls.map((w) => (
              <WallShape key={w.id} wall={w} project={project} scale={s} selected={false} ghost />
            ))}
            {isGroundLevel && phase === 'foundation' && <FoundationLayer project={project} scale={s} units={units} />}
            <Group opacity={phaseGhostsWalls(phase) ? 0.3 : 1}>
              {walls.map((w) => (
                <WallShape key={w.id} wall={w} project={project} scale={s} selected={selWall?.id === w.id} onDown={onWallDown(w)} />
              ))}
            </Group>
            {columns.map((c) => (
              <ColumnShape key={c.id} c={c} scale={s} selected={selection?.kind === 'column' && selection.id === c.id} onDown={onColumnDown(c)} finished={phase === 'all'} />
            ))}
            {selOpening && selOpeningWall && <OpeningHighlight wall={selOpeningWall} o={selOpening} scale={s} />}
            {phase === 'all' && items
              .slice()
              .sort((a, b) => a.elevation - b.elevation)
              .map((it) => (
                <ItemShape
                  key={it.id}
                  item={it}
                  scale={s}
                  selected={selItem?.id === it.id || multi.includes(it.id) || (!!selItem?.groupId && it.groupId === selItem.groupId)}
                  onDown={onItemDown(it)}
                  dark={dark}
                  clearance={settings.showClearance}
                />
              ))}
            {phase === 'ceiling' && <CeilingLayer project={project} levelId={levelId} scale={s} units={units} />}
            {(phase === 'roof' || phase === 'all') &&
              roofs.map((r) => <RoofShape key={r.id} project={project} roof={r} scale={s} units={units} selected={selection?.kind === 'roof' && selection.id === r.id} onDown={onRoofDown(r)} emphasis={phase === 'roof' || structureTab} />)}
            {analysis && <WarningMarkers warnings={analysis.warnings} levelId={levelId} scale={s} />}
            {phase === 'all' && <MepLayer
              runs={project.mep.filter((r) => r.levelId === levelId)}
              items={items}
              scale={s}
              selectedId={selection?.kind === 'mep' ? selection.id : undefined}
              showElectrical={settings.showElectrical || tool === 'mep'}
              showPlumbing={settings.showPlumbing || tool === 'mep'}
              showNetwork={settings.showNetwork || tool === 'mep'}
              interactive={tool === 'select'}
              onDown={onMepDown}
            />}
            <Group opacity={isGroundLevel ? 1 : 0.35} listening={isGroundLevel}>
              {project.plants.map((pl) => (
                <PlantShape key={pl.id} plant={pl} scale={s} selected={selection?.kind === 'plant' && selection.id === pl.id} onDown={onPlantDown(pl)} />
              ))}
            </Group>
            {settings.showDimensions && <AutoDims walls={walls} scale={s} units={units} center={planCenter} />}
            {dims.map((d) => (
              <DimensionShape key={d.id} d={d} scale={s} units={units} selected={selection?.kind === 'dimension' && selection.id === d.id} onDown={onDimDown(d)} />
            ))}
            {labels.map((l) => (
              <Text
                key={l.id}
                x={l.x}
                y={l.y}
                text={l.text}
                fontSize={l.size}
                fill={l.color}
                fontStyle="600"
                stroke={selection?.kind === 'label' && selection.id === l.id ? SEL : undefined}
                strokeWidth={0.5 / s}
                onMouseDown={onLabelDown(l)}
                onTouchStart={onLabelDown(l)}
              />
            ))}
          </Group>
        </Layer>
        <Layer>
          <Group x={view.x} y={view.y} scaleX={s} scaleY={s} rotation={view.rot}>
            {/* selected wall handles */}
            {selWall && canSelect && (
              <>
                {(['a', 'b'] as const).map((end) => (
                  <Circle
                    key={end}
                    x={selWall[end].x}
                    y={selWall[end].y}
                    radius={7 / s}
                    fill="#fff"
                    stroke={SEL}
                    strokeWidth={2 / s}
                    onMouseDown={(e) => {
                      if (!begin(e)) return;
                      drag.current = { type: 'wall-end', id: selWall.id, end, orig: { ...selWall[end] }, moved: false };
                    }}
                    onTouchStart={(e) => {
                      e.cancelBubble = true;
                      drag.current = { type: 'wall-end', id: selWall.id, end, orig: { ...selWall[end] }, moved: false };
                    }}
                  />
                ))}
                {(() => {
                  const m = wallPointAt(selWall, 0.5);
                  return (
                    <Rect
                      x={m.x}
                      y={m.y}
                      width={11 / s}
                      height={11 / s}
                      offsetX={5.5 / s}
                      offsetY={5.5 / s}
                      rotation={45}
                      fill={SEL}
                      stroke="#fff"
                      strokeWidth={1.5 / s}
                      onMouseDown={(e) => {
                        if (!begin(e)) return;
                        drag.current = { type: 'wall-bulge', id: selWall.id, moved: false };
                      }}
                      onTouchStart={(e) => {
                        e.cancelBubble = true;
                        drag.current = { type: 'wall-bulge', id: selWall.id, moved: false };
                      }}
                    />
                  );
                })()}
                <DimLine a={selWall.a} b={selWall.b} offset={-(selWall.thickness / 2 + 40 / s)} scale={s} units={units} color={SEL} label={formatLength(wallLength(selWall), units)} />
              </>
            )}
            {/* selected room vertices */}
            {selRoom &&
              canSelect &&
              selRoom.points.map((p, i) => (
                <Rect
                  key={i}
                  x={p.x - 5 / s}
                  y={p.y - 5 / s}
                  width={10 / s}
                  height={10 / s}
                  fill="#fff"
                  stroke={SEL}
                  strokeWidth={2 / s}
                  onMouseDown={(e) => {
                    if (!begin(e)) return;
                    drag.current = { type: 'room-vertex', id: selRoom.id, index: i, moved: false };
                  }}
                />
              ))}
            {selection?.kind === 'roof' &&
              canSelect &&
              roofs
                .find((r) => r.id === selection.id)
                ?.points.map((p, i) => (
                  <Rect
                    key={`rv${i}`}
                    x={p.x - 5 / s}
                    y={p.y - 5 / s}
                    width={10 / s}
                    height={10 / s}
                    fill="#fff"
                    stroke="#b45309"
                    strokeWidth={2 / s}
                    onMouseDown={(e) => {
                      if (!begin(e)) return;
                      drag.current = { type: 'roof-vertex', id: selection.id, index: i, moved: false };
                    }}
                  />
                ))}
            {tool === 'column' && hp && (() => {
              const sp = project.structure;
              const pose = hover?.wall ? Math.atan2(hover.wall.b.y - hover.wall.a.y, hover.wall.b.x - hover.wall.a.x) : 0;
              return <Line points={flat(rectCornersLocal(hp, sp.columnWidth, sp.columnDepth, pose))} closed fill="rgba(87,83,78,0.5)" stroke={SEL} strokeWidth={1.5 / s} listening={false} />;
            })()}
            {selItem && canSelect && (
              <ItemHandles
                item={selItem}
                scale={s}
                onRotate={(e) => {
                  if (!begin(e)) return;
                  drag.current = { type: 'item-rotate', id: selItem.id, moved: false };
                }}
                onResize={() => (e) => {
                  if (!begin(e)) return;
                  drag.current = { type: 'item-resize', id: selItem.id, moved: false };
                }}
              />
            )}

            {/* tool previews */}
            {tool === 'mep' && draft.pts.length > 0 && (
              <Line points={flat(hp ? [...draft.pts, hp] : draft.pts)} stroke={MEP_KINDS[mepKind].color} strokeWidth={2.5 / s} dash={MEP_KINDS[mepKind].dash?.map((v) => v / s)} />
            )}
            {(tool === 'wall' || tool === 'arc' || tool === 'room') && draft.pts.length > 0 && (
              <Line points={flat(draft.pts)} stroke={SEL} strokeWidth={2 / s} dash={tool === 'room' ? [6 / s, 4 / s] : undefined} />
            )}
            {(tool === 'wall' || tool === 'arc') && last && hp && !draft.arc && (
              <>
                <Line points={flat(wallOutline({ a: last, b: hp, bulge: 0 }, settings.defaultWallThickness))} closed fill="rgba(8,145,178,0.25)" stroke={SEL} strokeWidth={1 / s} />
                <DimLine a={last} b={hp} offset={-(settings.defaultWallThickness / 2 + 26 / s)} scale={s} units={units} color={SEL} label={`${formatLength(dist(last, hp), units)} · ${formatAngle(-Math.atan2(hp.y - last.y, hp.x - last.x))}`} />
              </>
            )}
            {draft.arc && hp && (() => {
              const { a, b } = draft.arc;
              const n = perp(norm(sub(b, a)));
              const bulge = (hp.x - (a.x + b.x) / 2) * n.x + (hp.y - (a.y + b.y) / 2) * n.y;
              const w = { a, b, bulge };
              return (
                <>
                  <Line points={flat(wallOutline(w, settings.defaultWallThickness))} closed fill="rgba(8,145,178,0.25)" stroke={SEL} strokeWidth={1 / s} />
                  <Text x={hp.x + 10 / s} y={hp.y + 10 / s} text={`Arc length ${formatLength(wallLength(w), units)}`} fontSize={12 / s} fill={SEL} />
                </>
              );
            })()}
            {tool === 'room' && last && hp && <Line points={flat([last, hp, ...(draft.pts.length >= 2 ? [draft.pts[0]] : [])])} stroke={SEL} strokeWidth={1.5 / s} dash={[6 / s, 4 / s]} />}
            {draft.rect && (() => {
              const { a, b } = draft.rect;
              const pts = [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }];
              return (
                <>
                  <Line points={flat(pts)} closed fill="rgba(8,145,178,0.12)" stroke={SEL} strokeWidth={settings.defaultWallThickness} opacity={0.7} />
                  <DimLine a={pts[0]} b={pts[1]} offset={-0.5} scale={s} units={units} color={SEL} />
                  <DimLine a={pts[1]} b={pts[2]} offset={-0.5} scale={s} units={units} color={SEL} />
                </>
              );
            })()}
            {tool === 'opening' && hover?.wall && (() => {
              const kind = useUI.getState().placeOpening;
              const d = OPENING_DEFAULTS[kind];
              const w = hover.wall;
              const L = wallLength(w);
              const half = d.width / 2 / L;
              const t = Math.min(1 - half, Math.max(half, hover.t ?? 0.5));
              return <Line points={flat(wallOutline(w, w.thickness + 0.08, t - half, t + half))} closed fill="rgba(8,145,178,0.45)" stroke={SEL} strokeWidth={1.5 / s} />;
            })()}
            {tool === 'item' && hp && (() => {
              const ref = useUI.getState().placeCatalogId;
              const fav = ref.startsWith('fav:') ? favoriteById(ref.slice(4)) : undefined;
              const c = catalogEntry(ref);
              const ghost = fav ? fav.item : { catalogId: c.id, width: c.width, depth: c.depth, height: c.height };
              return (
                <Group x={hp.x} y={hp.y} opacity={0.6} listening={false}>
                  <SymbolShapes syms={itemSymbols(ghost)} stroke={SEL} fill="rgba(8,145,178,0.15)" sw={1.5 / s} />
                </Group>
              );
            })()}
            {tool === 'plant' && hp && (
              <Circle x={hp.x} y={hp.y} radius={PLANTS_BY_ID[useUI.getState().placePlant].canopy / 2} stroke="#16a34a" strokeWidth={1.5 / s} dash={[4 / s, 3 / s]} listening={false} />
            )}
            {(tool === 'terrain' || tool === 'erase-terrain') && hp && (
              <Circle x={hp.x} y={hp.y} radius={useUI.getState().brushRadius} stroke={tool === 'erase-terrain' ? '#dc2626' : '#16a34a'} strokeWidth={1.5 / s} dash={[4 / s, 3 / s]} listening={false} />
            )}
            {tool === 'dimension' && draft.dimA && hp && <DimLine a={draft.dimA} b={hp} offset={-0.4} scale={s} units={units} color="#be185d" />}
            {draft.measure && (
              <>
                <Line points={flat([draft.measure.a, draft.measure.b])} stroke="#f59e0b" strokeWidth={2 / s} dash={[8 / s, 4 / s]} />
                <Circle x={draft.measure.a.x} y={draft.measure.a.y} radius={4 / s} fill="#f59e0b" />
                <Circle x={draft.measure.b.x} y={draft.measure.b.y} radius={4 / s} fill="#f59e0b" />
                <Group x={draft.measure.b.x + 12 / s} y={draft.measure.b.y - 28 / s}>
                  <Rect width={170 / s} height={24 / s} fill="#f59e0b" cornerRadius={4 / s} />
                  <Text x={8 / s} y={6 / s} text={`📏 ${formatLength(dist(draft.measure.a, draft.measure.b), units)}`} fontSize={13 / s} fill="#111827" fontStyle="600" />
                </Group>
              </>
            )}
            {ruler && <WallRulerMarks ruler={ruler} scale={s} units={units} />}
            {/* snap indicator + guides */}
            {hover && tool !== 'select' && hover.kind === 'endpoint' && <Rect x={hover.p.x - 6 / s} y={hover.p.y - 6 / s} width={12 / s} height={12 / s} stroke="#f43f5e" strokeWidth={2 / s} listening={false} />}
            {hover && tool !== 'select' && hover.kind === 'wall' && tool !== 'opening' && <Circle x={hover.p.x} y={hover.p.y} radius={6 / s} stroke="#f43f5e" strokeWidth={2 / s} listening={false} />}
            {hover?.guides.map((g, i) => (
              <Line key={i} points={[g.from.x, g.from.y, g.to.x, g.to.y]} stroke="#f43f5e" strokeWidth={1 / s} dash={[5 / s, 4 / s]} listening={false} />
            ))}
            {draft.pts.map((p, i) => (
              <Circle key={i} x={p.x} y={p.y} radius={3.5 / s} fill={SEL} listening={false} />
            ))}
            {selRoom && (() => {
              const c = polygonCentroid(selRoom.points);
              return <Circle x={c.x} y={c.y} radius={2 / s} fill={SEL} listening={false} />;
            })()}
          </Group>
        </Layer>
      </Stage>

      {lengthInput !== null && (
        <div className="absolute z-20 rounded-lg border border-cyan-500 bg-white p-2 shadow-xl dark:bg-slate-800" style={{ left: lengthScreen.x, top: lengthScreen.y }}>
          <div className="mb-1 text-[11px] text-slate-500 dark:text-slate-400">Length (e.g. 12.6 = 12′6″, 3.5m) · add @angle</div>
          <input
            autoFocus
            className="w-44 rounded border border-slate-300 bg-transparent px-2 py-1 text-sm outline-none focus:border-cyan-500 dark:border-slate-600"
            value={lengthInput}
            onChange={(e) => setLengthInput(e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter') applyLengthInput(lengthInput);
              if (e.key === 'Escape') setLengthInput(null);
            }}
            onBlur={() => setLengthInput(null)}
          />
        </div>
      )}

      {offsetInput && (() => {
        const o = offsetInput;
        const stop = o.from === 'prev' ? o.ruler.prev : o.ruler.next;
        const room = o.ruler.next.d - o.ruler.prev.d;
        return (
          <div className="absolute z-20 rounded-lg border border-rose-500 bg-white p-2 shadow-xl dark:bg-slate-800" style={{ left: lengthScreen.x, top: lengthScreen.y }}>
            <div className="mb-1 text-[11px] text-slate-500 dark:text-slate-400">
              Start the wall this far from the {STOP_NAMES[stop.kind]} ({formatLength(room, units)} free) · Tab = other side
            </div>
            <input
              autoFocus
              className="w-44 rounded border border-slate-300 bg-transparent px-2 py-1 text-sm outline-none focus:border-rose-500 dark:border-slate-600"
              value={o.text}
              onChange={(e) => setOffsetInput({ ...o, text: e.target.value })}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === 'Enter') applyOffsetInput(o);
                if (e.key === 'Escape') setOffsetInput(null);
                if (e.key === 'Tab') {
                  e.preventDefault();
                  setOffsetInput({ ...o, from: o.from === 'prev' ? 'next' : 'prev' });
                }
              }}
              onBlur={() => setOffsetInput(null)}
            />
          </div>
        );
      })()}

      <Compass northAngle={project.site.northAngle} viewRotation={view.rot} onRotate={setRotation} />
      <ScaleBar scale={s} units={units} />
      <div className="absolute bottom-3 right-3 flex flex-col gap-1">
        <ZoomBtn title="Zoom in" onClick={() => zoomAt({ x: size.w / 2, y: size.h / 2 }, 1.25)}>
          <Plus size={16} />
        </ZoomBtn>
        <ZoomBtn title="Zoom out" onClick={() => zoomAt({ x: size.w / 2, y: size.h / 2 }, 0.8)}>
          <Minus size={16} />
        </ZoomBtn>
        <ZoomBtn title="Fit to drawing" onClick={fit}>
          <Maximize size={16} />
        </ZoomBtn>
      </div>
      <ToolHint drawing={draft.pts.length > 0 || !!draft.arc || !!draft.dimA} onWall={!!ruler && !draft.pts.length && (tool === 'wall' || tool === 'arc')} />
    </div>
  );
}

function ZoomBtn({ children, onClick, title }: { children: React.ReactNode; onClick: () => void; title: string }) {
  return (
    <button title={title} onClick={onClick} className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 bg-white/90 text-slate-700 shadow-sm hover:bg-white dark:border-slate-700 dark:bg-slate-800/90 dark:text-slate-200">
      {children}
    </button>
  );
}

const VIEW_ROT_KEY = 'fps.view2dRotation.v1';
function loadViewRot(): number {
  try {
    const v = parseFloat(localStorage.getItem(VIEW_ROT_KEY) ?? '0');
    return Number.isFinite(v) ? v : 0;
  } catch {
    return 0;
  }
}

/** Rotates a point about the origin, clockwise on screen (y points down), by `deg` degrees. */
function rotDeg(p: Vec2, deg: number): Vec2 {
  if (!deg) return p;
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c };
}

const RULER = '#e11d48';

/** Distance labels along the wall being snapped onto: snap point to the nearest end, junction or opening edge each way. */
function WallRulerMarks({ ruler, scale, units }: { ruler: { r: WallRuler; p: Vec2; side: number }; scale: number; units: 'hybrid' | 'metric' | 'imperial' }) {
  const { r, p, side } = ruler;
  const w = r.wall;
  const curved = Math.abs(w.bulge) > 1e-6;
  const off = side * -(w.thickness / 2 + 20 / scale);
  const t = norm(sub(w.b, w.a));
  const n = perp(t);
  const tick = (w.thickness / 2 + 8 / scale) ;
  const segs = [
    { from: r.prev, a: pointAtDistance(w, r.prev.d), b: p, len: r.d - r.prev.d },
    { from: r.next, a: p, b: pointAtDistance(w, r.next.d), len: r.next.d - r.d },
  ];
  return (
    <Group listening={false}>
      <Line points={[p.x - n.x * tick, p.y - n.y * tick, p.x + n.x * tick, p.y + n.y * tick]} stroke={RULER} strokeWidth={2 / scale} />
      {segs.map((sg, i) =>
        sg.len > 0.005 ? (
          <DimLine key={i} a={sg.a} b={sg.b} offset={off} scale={scale} units={units} color={RULER} label={`${curved ? '⌒ ' : ''}${formatLength(sg.len, units)}`} />
        ) : null,
      )}
    </Group>
  );
}

function Compass({ northAngle, viewRotation, onRotate }: { northAngle: number; viewRotation: number; onRotate: (deg: number) => void }) {
  const [open, setOpen] = useState(false);
  const screenNorth = viewRotation - northAngle;
  const setNorth = (deg: number, record = true) => {
    const v = ((((Math.round(deg) % 360) + 540) % 360) - 180) || 0;
    mutate(
      (p) => {
        p.site.northAngle = v === -180 ? 180 : v;
      },
      { record },
    );
  };
  const fmt = (d: number) => `${d > 0 ? '+' : ''}${Math.round(d)}°`;
  return (
    <div className="absolute right-3 top-3 z-10 flex flex-col items-end gap-2">
      <button
        onClick={() => setOpen((o) => !o)}
        className="grid h-14 w-14 place-items-center rounded-full border border-slate-200 bg-white/85 shadow-sm hover:border-cyan-500 dark:border-slate-700 dark:bg-slate-800/85"
        title="North and view rotation (click to edit)"
      >
        <div className="relative grid h-11 w-11 place-items-center" style={{ transform: `rotate(${screenNorth}deg)` }}>
          <svg viewBox="-20 -20 40 40" width="44" height="44">
            <polygon points="0,-13 5,2 0,-1 -5,2" fill="#dc2626" />
            <polygon points="0,15 5,2 0,5 -5,2" fill="#94a3b8" />
          </svg>
          <span className="absolute -top-0.5 text-[9px] font-bold leading-none text-red-600">N</span>
        </div>
      </button>
      {open && (
        <div className="w-64 rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-700 shadow-xl dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
          <div className="mb-2 flex items-center justify-between">
            <span className="flex items-center gap-1 font-semibold">
              <CompassIcon size={14} /> North and view
            </span>
            <button onClick={() => setOpen(false)} className="rounded p-0.5 hover:bg-slate-100 dark:hover:bg-slate-700" title="Close">
              <X size={14} />
            </button>
          </div>

          <div className="mb-1 flex items-center justify-between">
            <span>Rotate view</span>
            <span className="font-mono">{fmt(viewRotation)}</span>
          </div>
          <div className="mb-1 flex gap-1">
            {[
              { d: -90, icon: <RotateCcw size={13} />, t: '90°' },
              { d: -15, icon: <RotateCcw size={13} />, t: '15°' },
              { d: 15, icon: <RotateCw size={13} />, t: '15°' },
              { d: 90, icon: <RotateCw size={13} />, t: '90°' },
            ].map((b) => (
              <button key={b.d} onClick={() => onRotate(viewRotation + b.d)} className="flex flex-1 items-center justify-center gap-0.5 rounded-md border border-slate-200 py-1 hover:border-cyan-500 dark:border-slate-600">
                {b.icon}
                {b.t}
              </button>
            ))}
          </div>
          <input type="range" min={-180} max={180} step={1} value={viewRotation} onChange={(e) => onRotate(parseFloat(e.target.value))} className="w-full accent-cyan-600" />
          <div className="mb-3 flex gap-1">
            <button onClick={() => onRotate(0)} className="flex-1 rounded-md border border-slate-200 py-1 hover:border-cyan-500 dark:border-slate-600">
              Reset view
            </button>
            <button onClick={() => onRotate(northAngle)} className="flex-1 rounded-md border border-slate-200 py-1 hover:border-cyan-500 dark:border-slate-600">
              North up
            </button>
          </div>

          <div className="mb-1 flex items-center justify-between">
            <span>North direction</span>
            <input
              type="number"
              value={Math.round(northAngle)}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (Number.isFinite(v)) setNorth(v);
              }}
              className="w-16 rounded border border-slate-300 bg-transparent px-1 py-0.5 text-right font-mono outline-none focus:border-cyan-500 dark:border-slate-600"
            />
          </div>
          <input
            type="range"
            min={-180}
            max={180}
            step={1}
            value={northAngle}
            onPointerDown={() => useProject.getState().checkpoint()}
            onChange={(e) => setNorth(parseFloat(e.target.value), false)}
            className="w-full accent-red-600"
          />
          <button onClick={() => setNorth(viewRotation)} className="mb-2 w-full rounded-md border border-slate-200 py-1 hover:border-red-500 dark:border-slate-600">
            Make the top of the screen North
          </button>
          <p className="leading-snug text-slate-500 dark:text-slate-400">
            Rotating the view only turns the drawing on screen. North is saved with the plan and sets the sun direction in 3D and how the plan sits on the map.
          </p>
        </div>
      )}
    </div>
  );
}

function ScaleBar({ scale, units }: { scale: number; units: 'hybrid' | 'metric' | 'imperial' }) {
  const candidates = units === 'metric' ? [0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 50] : [0.3048, 0.6096, 1.524, 3.048, 6.096, 15.24, 30.48];
  const target = 110 / scale;
  const len = candidates.reduce((best, c) => (Math.abs(c - target) < Math.abs(best - target) ? c : best), candidates[0]);
  return (
    <div className="pointer-events-none absolute bottom-3 left-3 rounded-md bg-white/85 px-2 py-1 text-[11px] text-slate-700 shadow-sm dark:bg-slate-800/85 dark:text-slate-200">
      <div className="h-1.5 border-x-2 border-b-2 border-slate-700 dark:border-slate-200" style={{ width: len * scale }} />
      <div className="mt-0.5 text-center">{formatLength(len, units)}</div>
    </div>
  );
}

const HINTS: Record<string, string> = {
  marquee: 'Drag around furniture centres · drag a selected item to move the set',
  select: 'Click to select · drag to move · Space/right-drag to pan · scroll to zoom',
  pan: 'Drag to pan the view',
  wall: 'Click to start a wall, click again for each corner · type a number for exact length · Shift = 15° lock · Alt = no snap · Esc/double-click to finish',
  arc: 'Click start, click end, then move to bend and click to set the curve',
  rect: 'Drag to draw a rectangular room with four walls',
  room: 'Click the room corners · click the first point or press Enter to close',
  mep: 'Click along the route · snaps to fixtures and points · double-click or Enter to finish · Backspace removes the last point',
  opening: 'Click on a wall to cut the opening · then drag it along the wall',
  column: 'Click to place a pillar · snaps to wall corners and along walls · Alt = no snap · Esc to finish',
  item: 'Click to place the item',
  dimension: 'Click two points to add a dimension line · drag it later to offset',
  label: 'Click to add a text note',
  measure: 'Drag between two points to measure',
  plant: 'Click to plant · drag to paint a row of plants',
  terrain: 'Drag to paint the ground surface',
  'erase-terrain': 'Drag over painted ground to erase it',
};

function ToolHint({ drawing, onWall }: { drawing: boolean; onWall?: boolean }) {
  const tool = useUI((s) => s.tool);
  const hint = onWall ? 'Click to start the wall here · or type a distance from the nearer marked point + Enter (Tab = other side)' : HINTS[tool];
  if (!hint) return null;
  return (
    <div className="pointer-events-none absolute left-1/2 top-3 max-w-[80%] -translate-x-1/2 truncate rounded-full bg-slate-900/80 px-3 py-1 text-xs text-white shadow">
      {drawing && (tool === 'wall' || tool === 'arc') ? 'Type a length + Enter for exact walls · Backspace undoes the last point · Esc finishes' : hint}
    </div>
  );
}
