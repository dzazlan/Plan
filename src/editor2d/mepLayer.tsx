import { Circle, Group, Line } from 'react-konva';
import type Konva from 'konva';
import type { Item, MepRun } from '../core/types';
import { dist } from '../core/geometry';
import { MEP_KINDS, elecPoint, plumbNeeds } from '../mep/mep';

type Down = (r: MepRun) => (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => void;

const SEL = '#0891b2';
const flat = (pts: { x: number; y: number }[]) => pts.flatMap((p) => [p.x, p.y]);

/** Electrical and plumbing runs on the active level, with connection markers at fixtures. */
export function MepLayer({ runs, items, scale, selectedId, showElectrical, showPlumbing, onDown, interactive }: { runs: MepRun[]; items: Item[]; scale: number; selectedId?: string; showElectrical: boolean; showPlumbing: boolean; onDown: Down; interactive: boolean }) {
  const visible = runs.filter((r) => (MEP_KINDS[r.kind].group === 'electrical' ? showElectrical : showPlumbing));
  const ends = visible.flatMap((r) => [r.points[0], r.points[r.points.length - 1]]);
  const markers: { x: number; y: number; ok: boolean; color: string }[] = [];
  for (const it of items) {
    const e = showElectrical && elecPoint(it);
    const n = showPlumbing && plumbNeeds(it);
    if (!e && !n) continue;
    const reach = Math.max(0.15, Math.min(it.width, it.depth) / 2 + 0.05);
    const ok = ends.some((p) => dist(p, it) < reach);
    markers.push({ x: it.x, y: it.y, ok, color: e ? '#dc2626' : '#2563eb' });
  }
  return (
    <Group listening={interactive}>
      {visible.map((r) => {
        const k = MEP_KINDS[r.kind];
        const sel = r.id === selectedId;
        return (
          <Group key={r.id}>
            {sel && <Line points={flat(r.points)} stroke={SEL} strokeWidth={7 / scale} opacity={0.35} lineCap="round" lineJoin="round" listening={false} />}
            <Line
              points={flat(r.points)}
              stroke={k.color}
              strokeWidth={(sel ? 2.6 : 1.8) / scale}
              dash={k.dash?.map((v) => v / scale)}
              lineJoin="round"
              hitStrokeWidth={10 / scale}
              onMouseDown={onDown(r)}
              onTouchStart={onDown(r)}
            />
            {[r.points[0], r.points[r.points.length - 1]].map((p, i) => (
              <Circle key={i} x={p.x} y={p.y} radius={2.5 / scale} fill={k.color} listening={false} />
            ))}
          </Group>
        );
      })}
      {markers.map((m, i) => (
        <Circle key={i} x={m.x} y={m.y} radius={(m.ok ? 3.5 : 5) / scale} fill={m.ok ? '#16a34a' : undefined} stroke={m.ok ? '#fff' : '#f59e0b'} strokeWidth={(m.ok ? 1 : 1.6) / scale} dash={m.ok ? undefined : [2 / scale, 2 / scale]} listening={false} />
      ))}
    </Group>
  );
}
