import type { Item, Project, Vec2, Wall } from '../core/types';
import { catalogEntry } from '../core/catalog';
import { projectOnWall, wallTangentAt } from '../core/geometry';
import type { Sym } from '../editor2d/symbols';
import { generatorFor, paramReader } from './registry';

/** Wall snap is on by default for wall-mounted items until the user turns it off. */
export function wallSnapOn(item: Pick<Item, 'catalogId' | 'wallSnap'>): boolean {
  return item.wallSnap ?? !!catalogEntry(item.catalogId).wallMount;
}

/**
 * Pose that puts the item's back flat against the nearest wall face, front facing into
 * the room on the side the pointer is on. Null when no wall is within reach.
 */
export function wallSnapPose(walls: Wall[], item: Pick<Item, 'depth'>, p: Vec2, reach = 0.6): { x: number; y: number; rotation: number } | null {
  let best: { w: Wall; t: number; d: number; point: Vec2 } | null = null;
  for (const w of walls) {
    const r = projectOnWall(p, w);
    if (r.d < w.thickness / 2 + item.depth / 2 + reach && (!best || r.d < best.d)) best = { w, ...r };
  }
  if (!best) return null;
  const tan = wallTangentAt(best.w, best.t);
  let n = { x: -tan.y, y: tan.x };
  if ((p.x - best.point.x) * n.x + (p.y - best.point.y) * n.y < 0) n = { x: -n.x, y: -n.y };
  const off = best.w.thickness / 2 + item.depth / 2 + 0.002;
  // Plan-local +y is the item's front; world front = (-sin r, cos r).
  return { x: best.point.x + n.x * off, y: best.point.y + n.y * off, rotation: Math.atan2(-n.x, n.y) };
}

/** Sets mount-dependent defaults for a freshly placed item: ceiling height, wall snap. */
export function placementDefaults(item: Item, project: Project): Item {
  const c = catalogEntry(item.catalogId);
  const lvl = project.levels.find((l) => l.id === item.levelId);
  if (c.ceilingMount && lvl) item.elevation = Math.max(0, lvl.height - item.height);
  if (c.wallMount) {
    const pose = wallSnapPose(project.walls.filter((w) => w.levelId === item.levelId), item, item, 1.0);
    if (pose) Object.assign(item, pose);
  }
  return item;
}

// ---------------------------------------------------------------------------
// Clearance zones (recommended free space), in plan-local metres, front = +y.

const FRONT: Record<string, number> = {
  Sofas: 0.75,
  'Chairs & Seating': 0.6,
  Beds: 0.6,
  'Wardrobes & Storage': 0.9,
  'Kitchen & Appliances': 1.0,
  Bathroom: 0.6,
  'TVs & Media': 0,
  'Maldivian Joali & Outdoor Seating': 0.7,
};

export function clearanceFor(item: Item): Sym[] {
  const c = catalogEntry(item.catalogId);
  const cat = c.furnCategory;
  const w = item.width;
  const d = item.depth;
  const r = (x: number, y: number, ww: number, hh: number): Sym => ({ t: 'rect', x, y, w: ww, h: hh, dash: true });
  if (item.elevation > 1.2) return [];
  if (cat === 'Tables') {
    if (/desk|console/.test(item.catalogId)) return [r(-w / 2, d / 2, w, 0.9)];
    return [r(-w / 2 - 0.75, -d / 2 - 0.75, w + 1.5, d + 1.5)];
  }
  if (cat === 'Beds') return [r(-w / 2 - 0.6, -d / 2 + 0.2, 0.6, d - 0.2), r(w / 2, -d / 2 + 0.2, 0.6, d - 0.2), r(-w / 2, d / 2, w, 0.6)];
  if (cat === 'Stairs') return [r(-w / 2, d / 2, w, 0.9)];
  if (cat === 'Maldivian Joali & Outdoor Seating' && /swing/.test(item.catalogId)) {
    const g = generatorFor(item.catalogId);
    const len = g ? paramReader(g, item.customParams).n('ropeLen') : 1;
    const reach = 0.3 + len * 0.35;
    return [r(-w / 2, -d / 2 - reach, w, d + reach * 2)];
  }
  const f = cat ? FRONT[cat] : 0;
  return f ? [r(-w / 2, d / 2, w, f)] : [];
}
