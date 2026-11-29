import type { Column, Project } from '../core/types';
import { dist } from '../core/geometry';
import { autoColumns, isStructuralWall } from './graph';

const isRoofLevel = (name: string) => /roof/i.test(name);

/** What auto pillar placement depends on; when it changes the pillars are regenerated. */
export function pillarSignature(p: Project): string {
  const s = p.structure;
  return JSON.stringify([
    s.autoPillars,
    s.columnWidth,
    s.columnDepth,
    s.columnSpacing,
    s.pillarExclusions,
    p.levels.map((l) => [l.id, l.name]),
    p.walls.map((w) => [w.levelId, w.a.x, w.a.y, w.b.x, w.b.y, w.bulge, w.thickness, w.material]),
    p.openings.map((o) => [o.wallId, o.t, o.width]),
  ]);
}

/**
 * Keeps the automatic RC pillars in step with the walls: corners, junctions, wall ends and
 * regular intervals on every floor. Pillars the user placed or moved are kept; auto pillars the
 * user deleted stay deleted; surviving auto pillars keep their id, size and footing.
 */
export function syncAutoColumns(p: Project, oldSize?: [number, number]): void {
  // pillars still at the previous default size follow a change of the default size
  const follows = (c: Column) => !!oldSize && Math.abs(c.width - oldSize[0]) < 1e-6 && Math.abs(c.depth - oldSize[1]) < 1e-6;
  const s = p.structure;
  if (!s.autoPillars) return;
  const out: Column[] = [];
  for (const lvl of p.levels) {
    const mine = p.columns.filter((c) => c.levelId === lvl.id);
    const manual = mine.filter((c) => !c.auto);
    const oldAuto = mine.filter((c) => c.auto);
    out.push(...manual);
    if (isRoofLevel(lvl.name) || !p.walls.some((w) => w.levelId === lvl.id && isStructuralWall(w))) continue;
    const clear = Math.max(s.columnWidth, s.columnDepth) * 1.5;
    const excl = s.pillarExclusions.filter((e) => e.levelId === lvl.id);
    for (const c of autoColumns(p, lvl.id, { width: s.columnWidth, depth: s.columnDepth }, s.columnSpacing)) {
      if (manual.some((m) => dist(m, c) < clear)) continue;
      if (excl.some((e) => dist(e, c) < 0.3)) continue;
      const prev = oldAuto.find((o) => dist(o, c) < 0.05);
      out.push(prev ? { ...prev, x: c.x, y: c.y, rotation: c.rotation, ...(follows(prev) ? { width: c.width, depth: c.depth } : {}) } : c);
    }
  }
  p.columns = out;
}
