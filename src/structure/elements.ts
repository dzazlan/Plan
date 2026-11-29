import type { Column, Project, Vec2 } from '../core/types';
import { add, norm, rectCorners, scale, sub, wallPointAt, wallPolyline, wallTangentAt } from '../core/geometry';
import { isStructuralWall } from './graph';

export type Phase = 'foundation' | 'pillars' | 'walls' | 'roof' | 'ceiling' | 'all';
export const PHASES: { id: Phase; name: string; short: string; hint: string }[] = [
  { id: 'foundation', name: 'Foundation', short: '1 Foundation', hint: 'Excavate, then cast pad footings under the pillars, strip footings under the walls and the plinth beam' },
  { id: 'pillars', name: 'Pillars & beams', short: '2 Pillars', hint: 'Cast the RC pillars and the ring / tie beams that tie them together' },
  { id: 'walls', name: 'Walls & frames', short: '3 Walls', hint: 'Block walls with door and window frames set in, plus lintels over openings' },
  { id: 'roof', name: 'Roof', short: '4 Roof', hint: 'Roof structure and covering, gable infill walls' },
  { id: 'ceiling', name: 'Ceiling', short: '5 Ceiling', hint: 'Pine timber grid (joists and battens) at ceiling height, then PVC panels or gypsum board screwed on and the joints plastered' },
  { id: 'all', name: 'Finished', short: '6 Finished', hint: 'Finished building with doors, windows, floors and furniture' },
];
export const phaseIndex = (p: Phase) => PHASES.findIndex((x) => x.id === p);

export type ElementKind = 'pad' | 'strip' | 'fwall' | 'plinth' | 'column' | 'ring' | 'lintel';
export const ELEMENT_PHASE: Record<ElementKind, Phase> = { pad: 'foundation', strip: 'foundation', fwall: 'foundation', plinth: 'foundation', column: 'pillars', ring: 'pillars', lintel: 'walls' };
export const ELEMENT_NAMES: Record<ElementKind, string> = {
  pad: 'Pad footings',
  strip: 'Strip footings',
  fwall: 'Foundation blockwork',
  plinth: 'Plinth beam',
  column: 'Pillars (columns)',
  ring: 'Ring / tie beams',
  lintel: 'Lintels',
};

/** A straight structural member: a prism along a→b (plan), width across, from bottom to top (absolute heights). */
export interface Member {
  kind: ElementKind;
  levelId: string;
  a: Vec2;
  b: Vec2;
  width: number;
  bottom: [number, number];
  top: [number, number];
  /** For pillars: the column it belongs to. */
  columnId?: string;
}

/** Corners of a member's plan rectangle. */
export function memberOutline(m: Member): Vec2[] {
  const d = norm(sub(m.b, m.a));
  const n = { x: -d.y, y: d.x };
  const h = m.width / 2;
  return [add(m.a, scale(n, h)), add(m.b, scale(n, h)), add(m.b, scale(n, -h)), add(m.a, scale(n, -h))];
}

export function memberVolume(m: Member): number {
  const L = Math.hypot(m.b.x - m.a.x, m.b.y - m.a.y);
  const h = (m.top[0] - m.bottom[0] + m.top[1] - m.bottom[1]) / 2;
  return Math.max(0, L * m.width * h);
}

function columnMember(c: Column, bottom: number, top: number, kind: ElementKind = 'column'): Member {
  const d = { x: Math.cos(c.rotation), y: Math.sin(c.rotation) };
  const a = add({ x: c.x, y: c.y }, scale(d, -c.width / 2));
  const b = add({ x: c.x, y: c.y }, scale(d, c.width / 2));
  return { kind, levelId: c.levelId, a, b, width: c.depth, bottom: [bottom, bottom], top: [top, top], columnId: c.id };
}

export function padSize(p: Project, c: Column): number {
  return c.footing ?? p.structure.footingSize;
}

export function padThickness(p: Project, c: Column): number {
  return c.footingThickness ?? p.structure.footingThickness;
}

/** Strip footing width in use: the set width, or the load-based width when auto-sizing asks for more. */
export function stripWidthOf(p: Project): number {
  const s = p.structure;
  return s.autoSize ? Math.max(s.stripWidth, s.autoStripWidth || 0) : s.stripWidth;
}

export function padOutline(p: Project, c: Column): Vec2[] {
  const s = padSize(p, c);
  return rectCorners(c.x, c.y, s, s, c.rotation);
}

/** Every structural member derived from walls, pillars and openings. Heights are absolute (ground = 0). */
export function structuralMembers(p: Project): Member[] {
  const s = p.structure;
  const out: Member[] = [];
  const levels = [...p.levels].sort((a, b) => a.elevation - b.elevation);
  const ground = levels[0];
  if (!ground) return out;
  const fBottom = -s.foundationDepth;
  const plinthTop = ground.elevation + s.plinthTop;
  const plinthBottom = plinthTop - s.plinthDepth;
  const stripTop = fBottom + s.stripThickness;
  const stripW = stripWidthOf(p);

  for (const L of levels) {
    const walls = p.walls.filter((w) => w.levelId === L.id && isStructuralWall(w));
    for (const w of walls) {
      const pl = wallPolyline(w);
      for (let i = 1; i < pl.length; i++) {
        let a = pl[i - 1];
        let b = pl[i];
        const t0 = (i - 1) / (pl.length - 1);
        const t1 = i / (pl.length - 1);
        const hA = L.elevation + w.height + (w.heightEnd - w.height) * t0;
        const hB = L.elevation + w.height + (w.heightEnd - w.height) * t1;
        if (L.id === ground.id) {
          // extend foundation members at the wall ends so corners overlap
          const d = norm(sub(b, a));
          const ea = i === 1 ? stripW / 2 : 0;
          const eb = i === pl.length - 1 ? stripW / 2 : 0;
          out.push({ kind: 'strip', levelId: L.id, a: sub(a, scale(d, ea)), b: add(b, scale(d, eb)), width: stripW, bottom: [fBottom, fBottom], top: [stripTop, stripTop] });
          if (s.foundationWall && plinthBottom > stripTop + 0.02)
            out.push({ kind: 'fwall', levelId: L.id, a, b, width: Math.max(w.thickness, 0.15), bottom: [stripTop, stripTop], top: [plinthBottom, plinthBottom] });
          const pe = s.plinthWidth / 2;
          out.push({ kind: 'plinth', levelId: L.id, a: sub(a, scale(d, i === 1 ? pe : 0)), b: add(b, scale(d, i === pl.length - 1 ? pe : 0)), width: s.plinthWidth, bottom: [plinthBottom, plinthBottom], top: [plinthTop, plinthTop] });
        }
        {
          const rd = Math.min(s.ringBeamDepth, Math.min(w.height, w.heightEnd) * 0.5);
          const d = norm(sub(b, a));
          const e = w.thickness / 2;
          a = i === 1 ? sub(a, scale(d, e)) : a;
          b = i === pl.length - 1 ? add(b, scale(d, e)) : b;
          out.push({ kind: 'ring', levelId: L.id, a, b, width: w.thickness + 0.01, bottom: [hA - rd, hB - rd], top: [hA, hB] });
        }
      }
      // lintels over openings
      for (const o of p.openings.filter((x) => x.wallId === w.id)) {
        if (o.kind === 'opening' && o.height + o.sill > Math.min(w.height, w.heightEnd) - 0.05) continue;
        const head = L.elevation + o.sill + o.height;
        const wallTop = L.elevation + Math.min(w.height, w.heightEnd);
        const ringBottom = wallTop - s.ringBeamDepth;
        if (head + s.lintelDepth > ringBottom - 0.05) continue; // the ring beam spans the opening
        const c = wallPointAt(w, o.t);
        const t = wallTangentAt(w, o.t);
        const half = o.width / 2 + s.lintelBearing;
        out.push({ kind: 'lintel', levelId: L.id, a: sub(c, scale(t, half)), b: add(c, scale(t, half)), width: w.thickness + 0.01, bottom: [head, head], top: [head + s.lintelDepth, head + s.lintelDepth] });
      }
    }
    for (const c of p.columns.filter((x) => x.levelId === L.id)) {
      const top = L.elevation + L.height;
      const bottom = L.id === ground.id ? fBottom + padThickness(p, c) : L.elevation;
      out.push(columnMember(c, bottom, top));
      if (L.id === ground.id) {
        const fs = padSize(p, c);
        const d = { x: Math.cos(c.rotation), y: Math.sin(c.rotation) };
        out.push({ kind: 'pad', levelId: L.id, a: add(c, scale(d, -fs / 2)), b: add(c, scale(d, fs / 2)), width: fs, bottom: [fBottom, fBottom], top: [fBottom + padThickness(p, c), fBottom + padThickness(p, c)], columnId: c.id });
      }
    }
  }
  return out;
}

/** Concrete volume by element kind (m³). */
export function memberVolumes(members: Member[]): Record<ElementKind, number> {
  const v: Record<ElementKind, number> = { pad: 0, strip: 0, fwall: 0, plinth: 0, column: 0, ring: 0, lintel: 0 };
  for (const m of members) v[m.kind] += memberVolume(m);
  return v;
}

export function memberLength(m: Member) {
  return Math.hypot(m.b.x - m.a.x, m.b.y - m.a.y);
}
