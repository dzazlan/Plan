import { useMemo } from 'react';
import { Circle, Group, Line, Text } from 'react-konva';
import type { Project, UnitSystem } from '../core/types';
import { boundsOf, polygonCentroid } from '../core/geometry';
import { formatLength } from '../core/units';
import { TIMBER, ceilingGrids, ceilingSummary } from '../ceiling/ceiling';

/** Ceiling stage in plan: the pine grid of each room, its hangers, and a note of the finish and height. */
export function CeilingLayer({ project, levelId, scale, units }: { project: Project; levelId: string; scale: number; units: UnitSystem }) {
  const grids = useMemo(() => ceilingGrids(project, levelId), [project, levelId]);
  return (
    <Group listening={false}>
      {grids.map((g) => {
        const c = polygonCentroid(g.room.points);
        const b = boundsOf(g.room.points);
        const fs = Math.min(9 / scale, Math.max(0.08, (b.maxX - b.minX) / 28));
        const jw = TIMBER[g.spec.joist].b;
        const bw = TIMBER[g.spec.batten].b;
        return (
          <Group key={g.room.id}>
            {g.battens.map((s, i) => (
              <Line key={`b${i}`} points={[s.a.x, s.a.y, s.b.x, s.b.y]} stroke="#c08a3e" strokeWidth={Math.max(bw, 1 / scale)} opacity={0.7} />
            ))}
            {g.joists.map((s, i) => (
              <Line key={`j${i}`} points={[s.a.x, s.a.y, s.b.x, s.b.y]} stroke="#8a5a1c" strokeWidth={Math.max(jw * (TIMBER[g.spec.joist].d / 0.045), 1.6 / scale)} />
            ))}
            <Line points={g.room.points.flatMap((p) => [p.x, p.y])} closed stroke="#8a5a1c" strokeWidth={Math.max(bw, 1.2 / scale)} dash={[6 / scale, 3 / scale]} />
            {g.hangers.map((p, i) => (
              <Circle key={`h${i}`} x={p.x} y={p.y} radius={Math.min(2.5 / scale, 0.05)} fill="#475569" stroke="#fff" strokeWidth={0.8 / scale} />
            ))}
            <Text
              x={c.x - 200 / scale}
              y={c.y + 26 / scale}
              width={400 / scale}
              align="center"
              text={`Ceiling ${formatLength(g.height, units)}\n${ceilingSummary(g.spec)}`}
              fontSize={fs}
              lineHeight={1.25}
              fill="#78350f"
              fontStyle="600"
            />
          </Group>
        );
      })}
    </Group>
  );
}
