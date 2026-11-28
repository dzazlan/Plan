import { useProject, mutate, getProject } from './projectStore';
import { useUI } from './uiStore';
import type { Project, Selection, Vec2 } from '../core/types';
import { dist, uid } from '../core/geometry';
import { makeLevel } from '../core/factory';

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
    case 'item':
      p.items = p.items.filter((r) => r.id !== sel.id);
      break;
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
  const off = 0.5;
  let next: Selection | null = null;
  mutate((p) => {
    if (sel.kind === 'item') {
      const it = p.items.find((i) => i.id === sel.id);
      if (it) {
        const c = { ...it, id: uid('item'), x: it.x + off, y: it.y + off };
        p.items.push(c);
        next = { kind: 'item', id: c.id };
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
    } else if (sel.kind === 'label') {
      const r = p.labels.find((i) => i.id === sel.id);
      if (r) {
        const c = { ...r, id: uid('label'), x: r.x + off, y: r.y + off };
        p.labels.push(c);
        next = { kind: 'label', id: c.id };
      }
    }
  });
  if (next) useUI.getState().select(next);
}

export function nudgeSelection(dx: number, dy: number) {
  const sel = useUI.getState().selection;
  if (!sel) return;
  mutate((p) => {
    const mv = (q: Vec2) => {
      q.x += dx;
      q.y += dy;
    };
    if (sel.kind === 'item') p.items.filter((i) => i.id === sel.id).forEach(mv);
    if (sel.kind === 'plant') p.plants.filter((i) => i.id === sel.id).forEach(mv);
    if (sel.kind === 'label') p.labels.filter((i) => i.id === sel.id).forEach(mv);
    if (sel.kind === 'wall')
      p.walls.filter((i) => i.id === sel.id).forEach((w) => {
        mv(w.a);
        mv(w.b);
      });
    if (sel.kind === 'room') p.rooms.filter((i) => i.id === sel.id).forEach((r) => r.points.forEach(mv));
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
    if (sel.kind === 'item') p.items.filter((i) => i.id === sel.id).forEach((i) => (i.rotation += r));
    if (sel.kind === 'plant') p.plants.filter((i) => i.id === sel.id).forEach((i) => (i.rotation += r));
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
  });
  useUI.getState().set({ activeLevelId: target.id, selection: null });
}
