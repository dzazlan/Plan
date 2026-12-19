import { useProject, mutate, getProject } from './projectStore';
import { useUI } from './uiStore';
import type { Project, Selection, Vec2 } from '../core/types';
import { dist, uid } from '../core/geometry';
import { makeItem, makeLevel } from '../core/factory';
import type { Item } from '../core/types';
import { catalogEntry } from '../core/catalog';
import { generatorFor, paramReader } from '../furniture/registry';
import { placementDefaults } from '../furniture/placement';
import { favoriteById } from './favorites';
import type { RoofType } from '../core/types';
import { buildingOutline } from '../structure/graph';
import { syncAutoColumns } from '../structure/sync';
import { makeRoof } from '../structure/spec';

export function activeLevelId(): string {
  const p = getProject();
  const id = useUI.getState().activeLevelId;
  return p.levels.some((l) => l.id === id) ? id : p.levels[0].id;
}

export function useActiveLevelId(): string {
  const levels = useProject((s) => s.project.levels);
  const id = useUI((s) => s.activeLevelId);
  return levels.some((l) => l.id === id) ? id : levels[0].id;
}

function removeFrom(p: Project, sel: Selection) {
  switch (sel.kind) {
    case 'wall':
      p.walls = p.walls.filter((w) => w.id !== sel.id);
      p.openings = p.openings.filter((o) => o.wallId !== sel.id);
      break;
    case 'opening':
      p.openings = p.openings.filter((o) => o.id !== sel.id);
      break;
    case 'room':
      p.rooms = p.rooms.filter((r) => r.id !== sel.id);
      break;
    case 'item': {
      const ids = new Set(selectedItems(p, sel.id).map((i) => i.id));
      p.items = p.items.filter((r) => !ids.has(r.id));
      break;
    }
    case 'plant':
      p.plants = p.plants.filter((r) => r.id !== sel.id);
      break;
    case 'dimension':
      p.dimensions = p.dimensions.filter((r) => r.id !== sel.id);
      break;
    case 'label':
      p.labels = p.labels.filter((r) => r.id !== sel.id);
      break;
    case 'terrain':
      p.terrain = p.terrain.filter((r) => r.id !== sel.id);
      break;
    case 'mep':
      p.mep = p.mep.filter((r) => r.id !== sel.id);
      break;
    case 'column': {
      const c = p.columns.find((r) => r.id === sel.id);
      if (c?.auto) p.structure.pillarExclusions.push({ levelId: c.levelId, x: c.x, y: c.y });
      p.columns = p.columns.filter((r) => r.id !== sel.id);
      break;
    }
    case 'roof':
      p.roofs = p.roofs.filter((r) => r.id !== sel.id);
      break;
  }
}

export function deleteSelection() {
  const sel = useUI.getState().selection;
  if (!sel) return;
  mutate((p) => removeFrom(p, sel));
  useUI.getState().select(null);
}

export function duplicateSelection() {
  const sel = useUI.getState().selection;
  if (!sel) return;
  const copies:string[]=[];
  const groups=new Map<string,string>();
  const off = 0.5;
  let next: Selection | null = null;
  mutate((p) => {
    if (sel.kind === 'item') {
      const members = selectedItems(p, sel.id);

      for (const it of members) {
        if(it.groupId && !groups.has(it.groupId)) groups.set(it.groupId,uid('grp'));
        const gid=it.groupId?groups.get(it.groupId):undefined;
        const c: Item = JSON.parse(JSON.stringify({ ...it, id: uid('item'), x: it.x + off, y: it.y + off, groupId: gid }));
        p.items.push(c);
        if(it.id!==sel.id) copies.push(c.id);
        if (it.id === sel.id) next = { kind: 'item', id: c.id };
      }
    } else if (sel.kind === 'plant') {
      const it = p.plants.find((i) => i.id === sel.id);
      if (it) {
        const c = { ...it, id: uid('plant'), x: it.x + off, y: it.y + off };
        p.plants.push(c);
        next = { kind: 'plant', id: c.id };
      }
    } else if (sel.kind === 'wall') {
      const w = p.walls.find((i) => i.id === sel.id);
      if (w) {
        const c = { ...w, id: uid('wall'), a: { x: w.a.x + off, y: w.a.y + off }, b: { x: w.b.x + off, y: w.b.y + off } };
        p.walls.push(c);
        p.openings.filter((o) => o.wallId === w.id).forEach((o) => p.openings.push({ ...o, id: uid('open'), wallId: c.id }));
        next = { kind: 'wall', id: c.id };
      }
    } else if (sel.kind === 'room') {
      const r = p.rooms.find((i) => i.id === sel.id);
      if (r) {
        const c = { ...r, id: uid('room'), points: r.points.map((q) => ({ x: q.x + off, y: q.y + off })) };
        p.rooms.push(c);
        next = { kind: 'room', id: c.id };
      }
    } else if (sel.kind === 'column') {
      const r = p.columns.find((i) => i.id === sel.id);
      if (r) {
        const c = { ...r, id: uid('col'), x: r.x + off, y: r.y + off, auto: false };
        p.columns.push(c);
        next = { kind: 'column', id: c.id };
      }
    } else if (sel.kind === 'label') {
      const r = p.labels.find((i) => i.id === sel.id);
      if (r) {
        const c = { ...r, id: uid('label'), x: r.x + off, y: r.y + off };
        p.labels.push(c);
        next = { kind: 'label', id: c.id };
      }
    }
  });
  if (next) useUI.getState().set({selection:next,multi:copies});
}

export function nudgeSelection(dx: number, dy: number) {
  const sel = useUI.getState().selection;
  if (!sel) return;
  mutate((p) => {
    const mv = (q: Vec2) => {
      q.x += dx;
      q.y += dy;
    };
    if (sel.kind === 'item') selectedItems(p, sel.id).forEach(mv);
    if (sel.kind === 'plant') p.plants.filter((i) => i.id === sel.id).forEach(mv);
    if (sel.kind === 'label') p.labels.filter((i) => i.id === sel.id).forEach(mv);
    if (sel.kind === 'wall')
      p.walls.filter((i) => i.id === sel.id).forEach((w) => {
        mv(w.a);
        mv(w.b);
      });
    if (sel.kind === 'room') p.rooms.filter((i) => i.id === sel.id).forEach((r) => r.points.forEach(mv));
    if (sel.kind === 'roof') p.roofs.filter((i) => i.id === sel.id).forEach((r) => r.points.forEach(mv));
    if (sel.kind === 'column') p.columns.filter((i) => i.id === sel.id).forEach(mv);
    if (sel.kind === 'dimension')
      p.dimensions.filter((i) => i.id === sel.id).forEach((d) => {
        mv(d.a);
        mv(d.b);
      });
  });
}

export function rotateSelection(deg: number) {
  const sel = useUI.getState().selection;
  if (!sel) return;
  const r = (deg * Math.PI) / 180;
  mutate((p) => {
    if (sel.kind === 'item') {
      const batch=selectedItems(p,sel.id);
      const x=batch.reduce((a,i)=>a+i.x,0)/batch.length, y=batch.reduce((a,i)=>a+i.y,0)/batch.length;
      for(const i of batch){
        const dx=i.x-x, dy=i.y-y;
        i.x=x+dx*Math.cos(r)-dy*Math.sin(r);
        i.y=y+dx*Math.sin(r)+dy*Math.cos(r);
        i.rotation+=r;
      }
    }
    if (sel.kind === 'plant') p.plants.filter((i) => i.id === sel.id).forEach((i) => (i.rotation += r));
    if (sel.kind === 'column') p.columns.filter((i) => i.id === sel.id).forEach((i) => (i.rotation += r));
  });
}

/** Moves a wall endpoint and any other wall endpoints that were joined to it. */
export function moveJoinedEndpoint(p: Project, levelId: string, from: Vec2, to: Vec2, tol = 0.02) {
  for (const w of p.walls) {
    if (w.levelId !== levelId) continue;
    if (dist(w.a, from) < tol) w.a = { ...to };
    if (dist(w.b, from) < tol) w.b = { ...to };
  }
}

const LEVEL_NAMES = ['Ground floor', '1st floor', '2nd floor', '3rd floor', '4th floor', '5th floor'];

export function addLevel(kind: 'floor' | 'roof' = 'floor') {
  const p = getProject();
  const top = [...p.levels].sort((a, b) => b.elevation - a.elevation)[0];
  const elevation = top ? top.elevation + top.height : 0;
  const floors = p.levels.filter((l) => !/roof/i.test(l.name)).length;
  const name = kind === 'roof' ? 'Roof' : LEVEL_NAMES[floors] ?? `Level ${floors}`;
  const lvl = makeLevel(name, elevation, kind === 'roof' ? 1.1 : 3);
  mutate((d) => {
    d.levels.push(lvl);
  });
  useUI.getState().set({ activeLevelId: lvl.id, selection: null });
}

export function deleteLevel(id: string) {
  const p = getProject();
  if (p.levels.length <= 1) return;
  mutate((d) => {
    const wallIds = new Set(d.walls.filter((w) => w.levelId === id).map((w) => w.id));
    d.levels = d.levels.filter((l) => l.id !== id);
    d.walls = d.walls.filter((w) => w.levelId !== id);
    d.openings = d.openings.filter((o) => !wallIds.has(o.wallId));
    d.rooms = d.rooms.filter((w) => w.levelId !== id);
    d.items = d.items.filter((w) => w.levelId !== id);
    d.dimensions = d.dimensions.filter((w) => w.levelId !== id);
    d.labels = d.labels.filter((w) => w.levelId !== id);
    d.mep = d.mep.filter((w) => w.levelId !== id);
    d.columns = d.columns.filter((w) => w.levelId !== id);
    d.roofs = d.roofs.filter((w) => w.levelId !== id);
  });
  useUI.getState().set({ activeLevelId: getProject().levels[0].id, selection: null });
}

/** Copies all walls/openings of the active level to a new level above (handy for multi-storey). */
export function copyLevelUp(id: string) {
  const p = getProject();
  const src = p.levels.find((l) => l.id === id);
  if (!src) return;
  const above = p.levels.find((l) => Math.abs(l.elevation - (src.elevation + src.height)) < 0.01);
  const target = above ?? makeLevel(LEVEL_NAMES[p.levels.length] ?? `Level ${p.levels.length}`, src.elevation + src.height, src.height);
  mutate((d) => {
    if (!above) d.levels.push(target);
    for (const w of d.walls.filter((x) => x.levelId === id)) {
      const nw = { ...w, id: uid('wall'), levelId: target.id, a: { ...w.a }, b: { ...w.b } };
      d.walls.push(nw);
      d.openings.filter((o) => o.wallId === w.id).forEach((o) => d.openings.push({ ...o, id: uid('open'), wallId: nw.id }));
    }
    for (const r of d.rooms.filter((x) => x.levelId === id)) d.rooms.push({ ...r, id: uid('room'), levelId: target.id, points: r.points.map((q) => ({ ...q })) });
    if (!d.columns.some((c) => c.levelId === target.id)) for (const c of d.columns.filter((x) => x.levelId === id)) d.columns.push({ ...c, id: uid('col'), levelId: target.id, footing: undefined });
  });
  useUI.getState().set({ activeLevelId: target.id, selection: null });
}

// ---------------------------------------------------------------------------
// Furniture: groups, placement, type swap, parameters

/** The item and every item sharing its group. */
export function groupMembers(p: Project, id: string): Item[] {
  const it = p.items.find((i) => i.id === id);
  if (!it) return [];
  return it.groupId ? p.items.filter((i) => i.groupId === it.groupId) : [it];
}

export function groupItems(ids: string[]) {
  if (ids.length < 2) return;
  const gid = uid('grp');
  mutate((p) => {
    const set = new Set(ids);
    // Absorb any existing groups the picked items belong to.
    const groups = new Set(p.items.filter((i) => set.has(i.id) && i.groupId).map((i) => i.groupId));
    for (const i of p.items) if (set.has(i.id) || (i.groupId && groups.has(i.groupId))) i.groupId = gid;
  });
  useUI.getState().set({ multi: [] });
  useUI.getState().notify(`Grouped ${ids.length} items`);
}

export function ungroupItem(id: string) {
  mutate((p) => {
    const it = p.items.find((i) => i.id === id);
    if (!it?.groupId) return;
    const g = it.groupId;
    for (const i of p.items) if (i.groupId === g) delete i.groupId;
  });
}

/** Creates an item from a catalog id or a saved favourite ("fav:<id>"), with mount defaults applied. */
export function createItem(levelId: string, ref: string, x: number, y: number): Item {
  const p = getProject();
  if (ref.startsWith('fav:')) {
    const f = favoriteById(ref.slice(4));
    if (f) {
      const it = makeItem(levelId, f.item.catalogId, x, y, JSON.parse(JSON.stringify(f.item)));
      return placementDefaults({ ...it, elevation: f.item.elevation }, p);
    }
  }
  return placementDefaults(makeItem(levelId, ref.startsWith('fav:') ? 'sofa-classic-3' : ref, x, y), p);
}

/** Swaps an item to another type in place, keeping position, rotation, colours and matching options. */
export function swapItemType(id: string, catalogId: string) {
  mutate((p) => {
    const it = p.items.find((i) => i.id === id);
    if (!it || it.catalogId === catalogId) return;
    const from = catalogEntry(it.catalogId);
    const to = catalogEntry(catalogId);
    const g = generatorFor(catalogId);
    const keepSize = from.furnCategory === to.furnCategory && Math.abs(from.width - to.width) < 0.6;
    it.catalogId = catalogId;
    if (!keepSize) {
      it.width = to.width;
      it.depth = to.depth;
      it.height = to.height;
      it.elevation = to.elevation ?? (from.elevation === undefined ? it.elevation : 0);
    }
    if (g) {
      const keys = new Set((g.params ?? []).map((q) => q.key));
      // Seat count defines each joali / recliner variant, so the new type starts from its own.
      it.customParams = Object.fromEntries(Object.entries(it.customParams ?? {}).filter(([k]) => keys.has(k) && k !== 'seats'));
      const parts = new Set(g.parts.map((q) => q.key));
      it.partMaterials = Object.fromEntries(Object.entries(it.partMaterials ?? {}).filter(([k]) => parts.has(k)));
      if (keepSize) {
        // Re-run size-driving params (seat count etc.) so the new type keeps a consistent size.
        const r = paramReader(g, it.customParams);
        for (const q of g.params ?? []) if (q.key in (it.customParams ?? {})) g.onParam?.(it, q.key, r);
      }
    } else {
      delete it.customParams;
      delete it.partMaterials;
    }
  });
}

export function setItemParam(id: string, key: string, value: number | string | boolean) {
  mutate((p) => {
    const it = p.items.find((i) => i.id === id);
    const g = it && generatorFor(it.catalogId);
    if (!it || !g) return;
    it.customParams = { ...(it.customParams ?? {}), [key]: value };
    g.onParam?.(it, key, paramReader(g, it.customParams));
  });
}

// ---------------------------------------------------------------------------
// Structure: pillars and roofs

/** Re-runs automatic placement on the given levels, bringing back any auto pillars that were deleted. */
export function autoPlaceColumns(levelIds: string[]) {
  const ids = new Set(levelIds);
  mutate((d) => {
    d.structure.autoPillars = true;
    d.structure.pillarExclusions = d.structure.pillarExclusions.filter((e) => !ids.has(e.levelId));
    d.columns = d.columns.filter((c) => !ids.has(c.levelId) || !c.auto);
    syncAutoColumns(d);
  });
  const n = getProject().columns.filter((c) => ids.has(c.levelId)).length;
  useUI.getState().notify(n ? `${n} pillars placed` : 'Draw walls first, then pillars are placed automatically');
}

/** Turns automatic pillars on or off. Off removes the automatic ones and keeps those you placed or moved. */
export function setAutoPillars(on: boolean) {
  mutate((d) => {
    d.structure.autoPillars = on;
    if (on) syncAutoColumns(d);
    else d.columns = d.columns.filter((c) => !c.auto);
  });
}

/** Traces the building outline on a level and adds a roof over it. */
export function roofFromWalls(levelId: string, type: RoofType) {
  const p = getProject();
  const outline = buildingOutline(p, levelId);
  if (!outline) {
    useUI.getState().notify('Draw the walls of this level first');
    return;
  }
  const existing = p.roofs.find((r) => r.levelId === levelId);
  const roof = existing ? { ...existing, points: outline } : makeRoof(levelId, outline, type);
  mutate((d) => {
    if (existing) {
      const r = d.roofs.find((x) => x.id === existing.id);
      if (r) r.points = outline;
    } else d.roofs.push(roof);
  });
  useUI.getState().set({ selection: { kind: 'roof', id: roof.id } });
}

export function retraceRoof(id: string) {
  const r = getProject().roofs.find((x) => x.id === id);
  if (!r) return;
  const outline = buildingOutline(getProject(), r.levelId);
  if (!outline) return;
  mutate((d) => {
    const x = d.roofs.find((y) => y.id === id);
    if (x) x.points = outline;
  });
}

export function selectedItems(p:Project,id:string){
 const {selection,multi}=useUI.getState();
 const ids=new Set([id,...(selection?.kind==='item'&&selection.id===id?multi:[])]);
 const groups=new Set(p.items.filter(i=>ids.has(i.id)&&i.groupId).map(i=>i.groupId));
 return p.items.filter(i=>ids.has(i.id)||(i.groupId&&groups.has(i.groupId)));
}
