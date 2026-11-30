import { Circle, Group, Line } from 'react-konva';
import type Konva from 'konva';
import type { Item, MepRun } from '../core/types';
import { dist } from '../core/geometry';
import { MEP_KINDS, elecPoint, netPoint, plumbNeeds } from '../mep/mep';

type Down = (r: MepRun) => (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => void;

const SEL = '#0891b2';
const flat = (pts: { x: number; y: number }[]) => pts.flatMap((p) => [p.x, p.y]);

/** Electrical, plumbing and network runs on the active level, with connection markers at fixtures. */
export function MepLayer({ runs, items, scale, selectedId, showElectrical, showPlumbing, showNetwork, onDown, interactive }: { runs: MepRun[]; items: Item[]; scale: number; selectedId?: string; showElectrical: boolean; showPlumbing: boolean; showNetwork: boolean; onDown: Down; interactive: boolean }) {
  const shown = { electrical: showElectrical, plumbing: showPlumbing, network: showNetwork };
  const visible = runs.filter((r) => shown[MEP_KINDS[r.kind].group]);
  const ends = visible.flatMap((r) => [r.points[0], r.points[r.points.length - 1]]);
  const markers: { x: number; y: number; ok: boolean; color: string }[] = [];
  for (const it of items) {
    const reach = Math.max(0.15, Math.min(it.width, it.depth) / 2 + 0.05);
    const near = (group: 'electrical' | 'plumbing' | 'network') => ends.some((p, i) => MEP_KINDS[visible[i >> 1].kind].group === group && dist(p, it) < reach);
    const e = showElectrical && elecPoint(it);
    const n = showPlumbing && plumbNeeds(it);
    const d = showNetwork && netPoint(it);
    if (e || n) markers.push({ x: it.x, y: it.y, ok: near(e ? 'electrical' : 'plumbing'), color: e ? '#dc2626' : '#2563eb' });
    // Network points get their own ring, offset so it does not hide a power marker on the same item (rack, router).
    if (d) markers.push({ x: it.x + (e ? 0.06 : 0), y: it.y, ok: near('network'), color: '#7c3aed' });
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
