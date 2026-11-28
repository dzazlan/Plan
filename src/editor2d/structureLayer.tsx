import { useMemo } from 'react';
import { Circle, Group, Line, Shape, Text } from 'react-konva';
import type Konva from 'konva';
import type { Column, Project, Roof, UnitSystem } from '../core/types';
import { polygonCentroid, rectCorners } from '../core/geometry';
import { formatLength } from '../core/units';
import { memberOutline, padOutline, padSize, structuralMembers, type Phase } from '../structure/elements';
import { roofBase, roofCreases, roofModel, roofStats } from '../structure/roof';
import { ROOF_TYPES } from '../structure/spec';
import type { StructWarning } from '../structure/analysis';
import { SEL } from './layers';

type MouseHandler = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => void;
const flat = (pts: { x: number; y: number }[]) => pts.flatMap((p) => [p.x, p.y]);

export function FoundationLayer({ project, scale, units }: { project: Project; scale: number; units: UnitSystem }) {
  const members = useMemo(() => structuralMembers(project).filter((m) => m.kind === 'strip' || m.kind === 'plinth'), [project]);
  const ground = [...project.levels].sort((a, b) => a.elevation - b.elevation)[0];
  const cols = project.columns.filter((c) => c.levelId === ground?.id);
  // footing types: group by size so the drawing reads F1, F2…
  const sizes = [...new Set(cols.map((c) => Math.round(padSize(project, c) * 1000)))].sort((a, b) => a - b);
  return (
    <Group listening={false}>
      {members
        .filter((m) => m.kind === 'strip')
        .map((m, i) => (
          <Line key={`s${i}`} points={flat(memberOutline(m))} closed fill="rgba(180,120,60,0.10)" stroke="#a16207" strokeWidth={1 / scale} dash={[6 / scale, 4 / scale]} />
        ))}
      {members
        .filter((m) => m.kind === 'plinth')
        .map((m, i) => (
          <Line key={`p${i}`} points={flat(memberOutline(m))} closed fill="rgba(100,116,139,0.28)" stroke="#475569" strokeWidth={0.8 / scale} />
        ))}
      {cols.map((c) => {
        const s = padSize(project, c);
        const tag = `F${sizes.indexOf(Math.round(s * 1000)) + 1}`;
        return (
          <Group key={c.id}>
            <Line points={flat(padOutline(project, c))} closed fill="rgba(180,120,60,0.16)" stroke="#a16207" strokeWidth={1.4 / scale} dash={[8 / scale, 4 / scale]} />
            <Text x={c.x - s / 2 + 3 / scale} y={c.y - s / 2 + 2 / scale} text={`${tag} ${formatLength(s, units)}`} fontSize={10 / scale} fill="#92400e" />
          </Group>
        );
      })}
    </Group>
  );
}

export function ColumnShape({ c, scale, selected, onDown, finished }: { c: Column; scale: number; selected: boolean; onDown?: MouseHandler; finished: boolean }) {
  const pts = rectCorners(c.x, c.y, c.width, c.depth, c.rotation);
  return (
    <Line
      points={flat(pts)}
      closed
      fill={finished ? '#334155' : '#57534e'}
      stroke={selected ? SEL : '#0f172a'}
      strokeWidth={(selected ? 2.5 : 1) / scale}
      hitStrokeWidth={8 / scale}
      onMouseDown={onDown}
      onTouchStart={onDown}
    />
  );
}

export function RoofShape({ project, roof, scale, units, selected, onDown, emphasis }: { project: Project; roof: Roof; scale: number; units: UnitSystem; selected: boolean; onDown?: MouseHandler; emphasis: boolean }) {
  const lvl = project.levels.find((l) => l.id === roof.levelId);
  const wallTops = project.walls.filter((w) => w.levelId === roof.levelId).map((w) => Math.max(w.height, w.heightEnd)).join(',');
  const data = useMemo(() => {
    const m = roofModel(roofBase(project, roof), roof);
    return { m, creases: roofCreases(m), stats: roofStats(m) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(roof), wallTops, lvl?.elevation, lvl?.height]);
  const { m, creases, stats } = data;
  const c = polygonCentroid(m.footprint);
  const color = selected ? SEL : emphasis ? '#b45309' : '#78716c';
  const label = roof.type === 'flat' ? `${ROOF_TYPES.flat.name}` : `${ROOF_TYPES[roof.type].name} · ${roof.pitch}° · ridge +${formatLength(stats.rise, units)}`;
  return (
    <Group>
      <Line
        points={flat(m.eave)}
        closed
        fill={emphasis ? 'rgba(180,83,9,0.07)' : undefined}
        stroke={color}
        strokeWidth={(selected ? 2.2 : 1.4) / scale}
        dash={[10 / scale, 5 / scale]}
        hitStrokeWidth={10 / scale}
        fillEnabled={false}
        onMouseDown={onDown}
        onTouchStart={onDown}
      />
      {emphasis && <Line points={flat(m.eave)} closed fill="rgba(180,83,9,0.07)" listening={false} />}
      <Shape
        listening={false}
        sceneFunc={(ctx, shape) => {
          ctx.beginPath();
          for (const [a, b] of creases) {
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
          }
          ctx.strokeShape(shape);
        }}
        stroke={color}
        strokeWidth={(emphasis ? 1.6 : 1) / scale}
        lineCap="round"
      />
      {roof.type === 'shed' && (() => {
        const d = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0] }[roof.slope];
        const L = 1.2;
        return <Line points={[c.x - d[0] * L, c.y - d[1] * L, c.x + d[0] * L, c.y + d[1] * L]} stroke={color} strokeWidth={1.5 / scale} listening={false} />;
      })()}
      {(emphasis || selected) && <Text x={c.x} y={c.y + 0.3} text={label} fontSize={11 / scale} fill={color} offsetX={(label.length * 5.6) / scale / 2} listening={false} />}
    </Group>
  );
}

export function WarningMarkers({ warnings, levelId, scale }: { warnings: StructWarning[]; levelId: string; scale: number }) {
  return (
    <Group listening={false}>
      {warnings
        .filter((w) => w.levelId === levelId && w.at)
        .map((w, i) => {
          const col = w.severity === 'error' ? '#dc2626' : w.severity === 'warn' ? '#f59e0b' : '#0ea5e9';
          return (
            <Group key={i} x={w.at!.x} y={w.at!.y}>
              <Circle radius={9 / scale} fill={col} stroke="#fff" strokeWidth={1.5 / scale} opacity={0.92} />
              <Text text={w.severity === 'info' ? 'i' : '!'} fontSize={12 / scale} fontStyle="bold" fill="#fff" offsetX={3 / scale} offsetY={6 / scale} />
            </Group>
          );
        })}
    </Group>
  );
}

export const phaseGhostsWalls = (phase: Phase) => phase === 'foundation' || phase === 'pillars';
