import { Fragment, useMemo } from 'react';
import { Arc, Circle, Ellipse, Group, Line, Rect, Shape, Text } from 'react-konva';
import type Konva from 'konva';
import type { Dimension, Item, Opening, Plant, Project, Room, TerrainStroke, UnitSystem, Vec2, Wall } from '../core/types';
import { add, perp, polygonArea, polygonCentroid, scale as sc, sub, norm, wallLength, wallOutline, wallPointAt, wallTangentAt, wallPolyline, dist, offsetPolygon } from '../core/geometry';
import { formatAreaShort, formatLength } from '../core/units';
import { isJoined, wallSpans } from '../core/wallUtils';
import { FLOOR_MATERIALS, TERRAIN_KINDS, patternCanvas } from '../core/materials';
import { PLANTS_BY_ID, catalogEntry } from '../core/catalog';
import { itemSymbols, type Sym } from './symbols';
import { clearanceFor } from '../furniture/placement';
import { isDoor } from '../core/factory';

export const SEL = '#0891b2';

export const WALL_FILL_2D: Record<string, string> = {
  plaster: '#5b6470',
  concrete: '#4a4a4a',
  brick: '#a0523a',
  coral: '#b9a47c',
  drywall: '#9aa3ad',
  glass: '#7dd3fc',
  wood: '#8b5e34',
  tile: '#6c8a99',
  boundary: '#6f675e',
};

const flat = (pts: Vec2[]) => pts.flatMap((p) => [p.x, p.y]);

type MouseHandler = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => void;

// ---------------------------------------------------------------------------

/** Current 2D view rotation in degrees (clockwise), so text can stay upright on screen. Set by the editor each render. */
export const viewRot = { deg: 0 };

/** Turns a text angle (degrees, world) so it never reads upside down on the rotated screen. */
export function uprightAngle(ang: number): number {
  let a = ang;
  const sc = ((((a + viewRot.deg) % 360) + 540) % 360) - 180;
  if (sc > 90.01 || sc < -89.99) a += 180;
  return a;
}

export function GridShape({ width, height, view, gridSize, dark }: { width: number; height: number; view: { x: number; y: number; scale: number; rot?: number }; gridSize: number; dark: boolean }) {
  return (
    <Shape
      listening={false}
      sceneFunc={(ctx) => {
        const { x, y, scale } = view;
        const rot = ((view.rot ?? 0) * Math.PI) / 180;
        let step = gridSize * scale;
        if (!Number.isFinite(step) || step <= 0) return;
        let major = 10;
        // keep lines at least 8px apart
        while (step < 8) {
          step *= 5;
          major = 2;
        }
        const minor = dark ? 'rgba(255,255,255,0.05)' : 'rgba(15,23,42,0.06)';
        const majorC = dark ? 'rgba(255,255,255,0.11)' : 'rgba(15,23,42,0.13)';
        // work in the rotated frame centred on the world origin
        const c = Math.cos(-rot);
        const sn = Math.sin(-rot);
        const local = [
          [0, 0],
          [width, 0],
          [0, height],
          [width, height],
        ].map(([px, py]) => ({ x: (px - x) * c - (py - y) * sn, y: (px - x) * sn + (py - y) * c }));
        const minX = Math.min(...local.map((q) => q.x));
        const maxX = Math.max(...local.map((q) => q.x));
        const minY = Math.min(...local.map((q) => q.y));
        const maxY = Math.max(...local.map((q) => q.y));
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rot);
        const aligned = Math.abs(rot) < 1e-9;
        const px = (v: number) => (aligned ? Math.round(v) + 0.5 : v);
        ctx.lineWidth = 1;
        const mod = (n: number) => ((n % major) + major) % major;
        for (let i = Math.ceil(minX / step); i * step <= maxX; i++) {
          ctx.beginPath();
          ctx.strokeStyle = mod(i) === 0 ? majorC : minor;
          const gx = aligned ? px(i * step + x) - x : i * step;
          ctx.moveTo(gx, minY);
          ctx.lineTo(gx, maxY);
          ctx.stroke();
        }
        for (let j = Math.ceil(minY / step); j * step <= maxY; j++) {
          ctx.beginPath();
          ctx.strokeStyle = mod(j) === 0 ? majorC : minor;
          const gy = aligned ? px(j * step + y) - y : j * step;
          ctx.moveTo(minX, gy);
          ctx.lineTo(maxX, gy);
          ctx.stroke();
        }
        // origin cross
        ctx.strokeStyle = dark ? 'rgba(34,211,238,0.35)' : 'rgba(8,145,178,0.35)';
        ctx.beginPath();
        ctx.moveTo(-10, 0);
        ctx.lineTo(10, 0);
        ctx.moveTo(0, -10);
        ctx.lineTo(0, 10);
        ctx.stroke();
        ctx.restore();
      }}
    />
  );
}

// ---------------------------------------------------------------------------

export function TerrainLayer({ strokes, selectedId, onDown }: { strokes: TerrainStroke[]; selectedId?: string; onDown?: (s: TerrainStroke, e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => void }) {
  return (
    <>
      {strokes.map((s) => {
        const img = patternCanvas(`terrain-${s.kind}`, undefined, 128);
        const pts = s.points.length === 1 ? [s.points[0].x, s.points[0].y, s.points[0].x + 0.001, s.points[0].y] : flat(s.points);
        return (
          <Line
            key={s.id}
            points={pts}
            stroke={TERRAIN_KINDS[s.kind].color}
            strokeWidth={s.radius * 2}
            lineCap="round"
            lineJoin="round"
            opacity={selectedId === s.id ? 0.7 : 0.9}
            shadowColor={selectedId === s.id ? SEL : undefined}
            shadowBlur={selectedId === s.id ? 10 : 0}
            onMouseDown={(e) => onDown?.(s, e)}
            onTouchStart={(e) => onDown?.(s, e)}
            // Pattern strokes are not supported by Konva, so the texture is shown via a fill hint image on hover
            name={img ? 'terrain' : undefined}
          />
        );
      })}
    </>
  );
}

// ---------------------------------------------------------------------------

export function PlotLayer({ plot, setback, scale, units }: { plot: Vec2[]; setback: number; scale: number; units: UnitSystem }) {
  if (plot.length < 2) return null;
  const inner = plot.length >= 3 && setback > 0 ? offsetPolygon(plot, setback) : [];
  return (
    <Group listening={false}>
      <Line points={flat(plot)} closed={plot.length >= 3} stroke="#16a34a" strokeWidth={2.5 / scale} dash={[10 / scale, 6 / scale]} fill="rgba(22,163,74,0.05)" />
      {inner.length > 0 && <Line points={flat(inner)} closed stroke="#f59e0b" strokeWidth={1.5 / scale} dash={[4 / scale, 4 / scale]} />}
      {plot.map((p, i) => {
        const q = plot[(i + 1) % plot.length];
        if (plot.length < 3 && i === plot.length - 1) return null;
        const m = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
        const ang = uprightAngle((Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI);
        return (
          <Text key={i} x={m.x} y={m.y} rotation={ang} text={formatLength(dist(p, q), units)} fontSize={11 / scale} fill="#15803d" offsetY={14 / scale} align="center" width={200 / scale} offsetX={100 / scale} />
        );
      })}
    </Group>
  );
}

// ---------------------------------------------------------------------------

export function RoomShape({ room, scale, units, selected, onDown, dark }: { room: Room; scale: number; units: UnitSystem; selected: boolean; onDown?: MouseHandler; dark: boolean }) {
  const img = useMemo(() => patternCanvas(room.floor, room.floorColor, 256), [room.floor, room.floorColor]);
  const tile = FLOOR_MATERIALS[room.floor]?.tile ?? 1;
  const c = polygonCentroid(room.points);
  const area = Math.abs(polygonArea(room.points));
  const fs = 12 / scale;
  return (
    <Group>
      <Line
        points={flat(room.points)}
        closed
        fillPatternImage={img as unknown as HTMLImageElement}
        fillPatternScale={{ x: tile / 256, y: tile / 256 }}
        opacity={0.75}
        stroke={selected ? SEL : 'transparent'}
        strokeWidth={3 / scale}
        onMouseDown={onDown}
        onTouchStart={onDown}
      />
      <Group x={c.x} y={c.y} rotation={-viewRot.deg} listening={false}>
        <Text y={-fs} text={room.name} fontSize={fs} fontStyle="600" fill={dark ? '#f1f5f9' : '#0f172a'} align="center" width={300 / scale} offsetX={150 / scale} />
        <Text y={2 / scale} text={formatAreaShort(area, units)} fontSize={fs * 0.9} fill={dark ? '#cbd5e1' : '#334155'} align="center" width={300 / scale} offsetX={150 / scale} />
      </Group>
    </Group>
  );
}

// ---------------------------------------------------------------------------

function OpeningSymbol({ w, o, scale }: { w: Wall; o: Opening; scale: number }) {
  const c = wallPointAt(w, o.t);
  const tan = wallTangentAt(w, o.t);
  const n = sc(perp(tan), o.flip ? -1 : 1);
  const half = o.width / 2;
  const a = sub(c, sc(tan, half));
  const b = add(c, sc(tan, half));
  const th = w.thickness;
  const sw = 1.5 / scale;
  const stroke = '#334155';
  if (!isDoor(o.kind)) {
    // window: frame with glass lines
    return (
      <Group listening={false}>
        <Line points={flat([add(a, sc(perp(tan), th / 2)), add(b, sc(perp(tan), th / 2)), sub(b, sc(perp(tan), th / 2)), sub(a, sc(perp(tan), th / 2))])} closed fill="#e0f2fe" stroke={stroke} strokeWidth={sw} />
        <Line points={flat([a, b])} stroke="#0284c7" strokeWidth={sw} />
        {o.kind !== 'window-fixed' && <Line points={flat([add(a, sc(perp(tan), th / 6)), add(b, sc(perp(tan), th / 6))])} stroke="#0284c7" strokeWidth={sw * 0.7} />}
      </Group>
    );
  }
  if (o.kind === 'opening') {
    return <Line listening={false} points={flat([add(a, sc(n, th / 2)), add(b, sc(n, th / 2))])} stroke={stroke} strokeWidth={sw} dash={[4 / scale, 3 / scale]} />;
  }
  if (o.kind === 'door-sliding') {
    const off = sc(n, th * 0.18);
    return (
      <Group listening={false}>
        <Line points={flat([add(a, off), add(add(c, sc(tan, 0.05)), off)])} stroke={stroke} strokeWidth={sw * 2.2} />
        <Line points={flat([sub(sub(c, sc(tan, 0.05)), off), sub(b, off)])} stroke={stroke} strokeWidth={sw * 2.2} />
      </Group>
    );
  }
  // swing doors: leaf + arc
  const leaves = o.kind === 'door-double' ? 2 : 1;
  const leafW = o.width / leaves;
  const angN = (Math.atan2(n.y, n.x) * 180) / Math.PI;
  const els = [];
  for (let i = 0; i < leaves; i++) {
    const hinge = i === 0 ? a : b;
    const dirAlong = i === 0 ? tan : sc(tan, -1);
    const leafEnd = add(hinge, sc(n, leafW));
    const startAng = (Math.atan2(dirAlong.y, dirAlong.x) * 180) / Math.PI;
    // sweep from the along-wall direction to the normal direction
    let delta = angN - startAng;
    while (delta > 180) delta -= 360;
    while (delta < -180) delta += 360;
    els.push(
      <Fragment key={i}>
        <Line points={flat([hinge, leafEnd])} stroke={o.kind === 'door-glass' ? '#0284c7' : stroke} strokeWidth={sw * 1.6} />
        <Arc x={hinge.x} y={hinge.y} innerRadius={leafW} outerRadius={leafW} angle={Math.abs(delta)} rotation={delta < 0 ? startAng + delta : startAng} stroke={stroke} strokeWidth={sw * 0.7} dash={[4 / scale, 3 / scale]} />
      </Fragment>,
    );
  }
  return <Group listening={false}>{els}</Group>;
}

export function WallShape({ wall, project, scale, selected, onDown, ghost }: { wall: Wall; project: Project; scale: number; selected: boolean; onDown?: MouseHandler; ghost?: boolean }) {
  const spans = wallSpans(wall, project.openings, isJoined(project, wall, 'a'), isJoined(project, wall, 'b'));
  const fill = WALL_FILL_2D[wall.material] ?? '#555';
  return (
    <Group opacity={ghost ? 0.22 : 1} listening={!ghost}>
      {spans.map((s, i) =>
        s.opening ? (
          <Fragment key={i}>
            <Line points={flat(wallOutline(wall, wall.thickness, s.t0, s.t1))} closed fill="rgba(255,255,255,0.01)" onMouseDown={onDown} onTouchStart={onDown} />
            {!ghost && <OpeningSymbol w={wall} o={s.opening} scale={scale} />}
          </Fragment>
        ) : (
          <Line
            key={i}
            points={flat(wallOutline(wall, wall.thickness, s.t0, s.t1))}
            closed
            fill={fill}
            opacity={wall.material === 'glass' ? 0.6 : 1}
            stroke={selected ? SEL : '#1f2937'}
            strokeWidth={(selected ? 2.5 : 1) / scale}
            onMouseDown={onDown}
            onTouchStart={onDown}
            hitStrokeWidth={8 / scale}
          />
        ),
      )}
      {wall.material === 'boundary' && !ghost && (
        <Line points={flat(wallPolyline(wall))} stroke="rgba(255,255,255,0.5)" strokeWidth={1 / scale} dash={[6 / scale, 4 / scale]} listening={false} />
      )}
    </Group>
  );
}

export function OpeningHighlight({ wall, o, scale }: { wall: Wall; o: Opening; scale: number }) {
  const L = wallLength(wall);
  const half = o.width / 2 / L;
  const pts = wallOutline(wall, wall.thickness + 0.06, Math.max(0, o.t - half), Math.min(1, o.t + half));
  return <Line points={flat(pts)} closed stroke={SEL} strokeWidth={2.5 / scale} listening={false} />;
}

// ---------------------------------------------------------------------------

export function DimLine({ a, b, offset, scale, units, color = '#0f766e', label }: { a: Vec2; b: Vec2; offset: number; scale: number; units: UnitSystem; color?: string; label?: string }) {
  const d = dist(a, b);
  if (d < 1e-3) return null;
  const t = norm(sub(b, a));
  const n = perp(t);
  const a2 = add(a, sc(n, offset));
  const b2 = add(b, sc(n, offset));
  const tick = 5 / scale;
  const sw = 1 / scale;
  const ang = uprightAngle((Math.atan2(t.y, t.x) * 180) / Math.PI);
  const m = { x: (a2.x + b2.x) / 2, y: (a2.y + b2.y) / 2 };
  const text = label ?? formatLength(d, units);
  const fs = 11 / scale;
  const ext = Math.sign(offset || 1) * 3 / scale;
  return (
    <Group listening={false}>
      <Line points={[a.x + n.x * (offset ? ext : 0), a.y + n.y * (offset ? ext : 0), a2.x + n.x * ext, a2.y + n.y * ext]} stroke={color} strokeWidth={sw} opacity={0.6} />
      <Line points={[b.x + n.x * (offset ? ext : 0), b.y + n.y * (offset ? ext : 0), b2.x + n.x * ext, b2.y + n.y * ext]} stroke={color} strokeWidth={sw} opacity={0.6} />
      <Line points={[a2.x, a2.y, b2.x, b2.y]} stroke={color} strokeWidth={sw} />
      <Line points={[a2.x - (t.x - n.x) * tick * 0.7, a2.y - (t.y - n.y) * tick * 0.7, a2.x + (t.x - n.x) * tick * 0.7, a2.y + (t.y - n.y) * tick * 0.7]} stroke={color} strokeWidth={sw * 1.5} />
      <Line points={[b2.x - (t.x - n.x) * tick * 0.7, b2.y - (t.y - n.y) * tick * 0.7, b2.x + (t.x - n.x) * tick * 0.7, b2.y + (t.y - n.y) * tick * 0.7]} stroke={color} strokeWidth={sw * 1.5} />
      <Group x={m.x} y={m.y} rotation={ang}>
        <Rect x={-(text.length * fs * 0.32) - 3 / scale} y={-fs - 2 / scale} width={text.length * fs * 0.64 + 6 / scale} height={fs + 2 / scale} fill="rgba(255,255,255,0.85)" cornerRadius={2 / scale} />
        <Text text={text} fontSize={fs} fill={color} width={400 / scale} offsetX={200 / scale} y={-fs - 1 / scale} align="center" fontStyle="600" />
      </Group>
    </Group>
  );
}

export function AutoDims({ walls, scale, units, center }: { walls: Wall[]; scale: number; units: UnitSystem; center: Vec2 }) {
  return (
    <>
      {walls.map((w) => {
        const L = wallLength(w);
        if (L < 0.3) return null;
        const mid = wallPointAt(w, 0.5);
        const n = perp(norm(sub(w.b, w.a)));
        // place the dimension on the side away from the plan centre
        const side = (mid.x - center.x) * n.x + (mid.y - center.y) * n.y >= 0 ? 1 : -1;
        const off = side * (w.thickness / 2 + Math.abs(w.bulge) * (Math.sign(w.bulge) === side ? 1 : 0) + 22 / scale);
        return <DimLine key={w.id} a={w.a} b={w.b} offset={off} scale={scale} units={units} color="#64748b" label={w.bulge ? `⌒ ${formatLength(L, units)}` : undefined} />;
      })}
    </>
  );
}

export function DimensionShape({ d, scale, units, selected, onDown }: { d: Dimension; scale: number; units: UnitSystem; selected: boolean; onDown?: MouseHandler }) {
  const t = norm(sub(d.b, d.a));
  const n = perp(t);
  const a2 = add(d.a, sc(n, d.offset));
  const b2 = add(d.b, sc(n, d.offset));
  return (
    <Group>
      <Line points={[a2.x, a2.y, b2.x, b2.y]} stroke="transparent" hitStrokeWidth={10 / scale} onMouseDown={onDown} onTouchStart={onDown} />
      <DimLine a={d.a} b={d.b} offset={d.offset} scale={scale} units={units} color={selected ? SEL : '#be185d'} />
    </Group>
  );
}

// ---------------------------------------------------------------------------

export function SymbolShapes({ syms, stroke, fill, sw }: { syms: Sym[]; stroke: string; fill: string; sw: number }) {
  return (
    <>
      {syms.map((s, i) => {
        const dash = 'dash' in s && s.dash ? [sw * 4, sw * 3] : undefined;
        switch (s.t) {
          case 'rect':
            return <Rect key={i} x={s.x} y={s.y} width={s.w} height={s.h} cornerRadius={s.r ?? 0} fill={s.fill ?? fill} stroke={stroke} strokeWidth={sw} dash={dash} />;
          case 'circle':
            return <Circle key={i} x={s.x} y={s.y} radius={s.r} fill={s.fill ?? fill} stroke={stroke} strokeWidth={sw} />;
          case 'ellipse':
            return <Ellipse key={i} x={s.x} y={s.y} radiusX={s.rx} radiusY={s.ry} fill={s.fill ?? fill} stroke={stroke} strokeWidth={sw} />;
          case 'line':
            return <Line key={i} points={s.pts} closed={s.closed} fill={s.closed ? s.fill ?? fill : undefined} stroke={stroke} strokeWidth={sw} dash={dash} />;
        }
        return null;
      })}
    </>
  );
}

function tint(hex: string, alpha: number) {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

export function ItemShape({ item, scale, selected, onDown, dark, clearance }: { item: Item; scale: number; selected: boolean; onDown?: MouseHandler; dark: boolean; clearance?: boolean }) {
  const zones = useMemo(() => (clearance ? clearanceFor(item) : []), [clearance, item]);
  const syms = useMemo(() => itemSymbols(item), [item.catalogId, item.width, item.depth, item.height, item.flipped, JSON.stringify(item.customParams ?? null)]); // eslint-disable-line react-hooks/exhaustive-deps
  const stroke = selected ? SEL : dark ? '#e2e8f0' : '#1e293b';
  const isOverhead = (catalogEntry(item.catalogId).elevation ?? 0) > 1 || item.elevation > 1.2;
  return (
    <Group x={item.x} y={item.y} rotation={(item.rotation * 180) / Math.PI} onMouseDown={onDown} onTouchStart={onDown} opacity={isOverhead ? 0.75 : 1}>
      <Rect x={-item.width / 2} y={-item.depth / 2} width={item.width} height={item.depth} fill="rgba(0,0,0,0.001)" />
      {zones.length > 0 && (
        <Group listening={false} scaleX={item.flipped ? -1 : 1}>
          <SymbolShapes syms={zones} stroke="#f59e0b" fill="rgba(245,158,11,0.10)" sw={1 / scale} />
        </Group>
      )}
      <SymbolShapes syms={syms} stroke={stroke} fill={tint(item.color, 0.55)} sw={(selected ? 2 : 1) / scale} />
    </Group>
  );
}

export function ItemHandles({ item, scale, onRotate, onResize }: { item: Item; scale: number; onRotate: MouseHandler; onResize: (corner: number) => MouseHandler }) {
  const r = 6 / scale;
  const hw = item.width / 2;
  const hd = item.depth / 2;
  return (
    <Group x={item.x} y={item.y} rotation={(item.rotation * 180) / Math.PI}>
      <Rect x={-hw} y={-hd} width={item.width} height={item.depth} stroke={SEL} strokeWidth={1 / scale} dash={[4 / scale, 3 / scale]} listening={false} />
      <Line points={[0, -hd, 0, -hd - 26 / scale]} stroke={SEL} strokeWidth={1 / scale} listening={false} />
      <Circle x={0} y={-hd - 26 / scale} radius={r * 1.1} fill="#fff" stroke={SEL} strokeWidth={2 / scale} onMouseDown={onRotate} onTouchStart={onRotate} />
      {[
        [-hw, -hd],
        [hw, -hd],
        [hw, hd],
        [-hw, hd],
      ].map(([x, y], i) => (
        <Rect key={i} x={x - r} y={y - r} width={r * 2} height={r * 2} fill={SEL} stroke="#fff" strokeWidth={1 / scale} onMouseDown={onResize(i)} onTouchStart={onResize(i)} />
      ))}
    </Group>
  );
}

// ---------------------------------------------------------------------------

export function PlantShape({ plant, scale, selected, onDown }: { plant: Plant; scale: number; selected: boolean; onDown?: MouseHandler }) {
  const def = PLANTS_BY_ID[plant.species];
  const r = (def.canopy / 2) * plant.scale;
  const n = plant.species === 'coconut' || ['pandanus','areca','aloe','calathea','fern'].includes(plant.species) ? 9 : plant.species === 'banana' || plant.species === 'papaya' ? 7 : 0;
  return (
    <Group x={plant.x} y={plant.y} rotation={(plant.rotation * 180) / Math.PI} onMouseDown={onDown} onTouchStart={onDown}>
      {n > 0 ? (
        <>
          <Circle radius={r} fill="rgba(0,0,0,0.001)" />
          {Array.from({ length: n }, (_, i) => {
            const a = (i / n) * Math.PI * 2;
            return <Line key={i} points={[0, 0, Math.cos(a) * r, Math.sin(a) * r]} stroke={def.color} strokeWidth={r * 0.22} lineCap="round" opacity={0.9} />;
          })}
          <Circle radius={r * 0.12} fill="#7c5a3a" />
        </>
      ) : (
        <>
          <Circle radius={r} fill={tint(def.color, 0.55)} stroke={def.color} strokeWidth={1.5 / scale} dash={[3 / scale, 2 / scale]} />
          <Circle radius={r * 0.6} fill={tint(def.color, 0.45)} />
          {['bougainvillea','hibiscus','frangipani','ixora','periwinkle','marigold'].includes(plant.species) &&
            Array.from({ length: 6 }, (_, i) => <Circle key={i} x={Math.cos(i * 1.7) * r * 0.55} y={Math.sin(i * 2.3) * r * 0.55} radius={r * 0.1} fill={plant.species === 'frangipani' ? '#fff7d6' : def.color} />)}
          <Circle radius={r * 0.08} fill="#6b4a2f" />
        </>
      )}
      {selected && <Circle radius={r + 3 / scale} stroke={SEL} strokeWidth={2 / scale} />}
    </Group>
  );
}
