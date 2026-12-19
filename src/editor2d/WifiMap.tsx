import {preset} from '../core/routers';
import { useMemo } from 'react';
import { Image } from 'react-konva';
import { useUI } from '../store/uiStore';
import { radio, signalAt } from '../core/wifi';
import { boundsOf, pointInPolygon } from '../core/geometry';
import type { Item, Wall, Room } from '../core/types';

export default function WifiMap({
  source,
  items,
  walls,
  rooms,
}: {
  source: Item;
  items: Item[];
  walls: Wall[];
  rooms: Room[];
}) {
  const mode = useUI((s) => s.wifiMode),
    requested = useUI((s) => s.wifiBand);
  const band = mode==='single' && preset(source)?.single ? '2.4' : requested;
  const map = useMemo(() => {
    if (!radio(source.catalogId) || mode === 'off') return null;
    const sources = mode === 'all' ? items.filter((i) => radio(i.catalogId)) : [source];
    const sample = signalAt(sources, walls, band);
    const b = boundsOf(
      rooms.length ? rooms.flatMap((r) => r.points) : [...sources, ...walls.flatMap((w) => [w.a, w.b])],
    );
    const pad = rooms.length ? 0 : 8;
    const width = b.maxX - b.minX + 2 * pad,
      height = b.maxY - b.minY + 2 * pad;
    if (!(width > 0 && height > 0)) return null;
    const step = Math.max(0.18, width / 96, height / 96);
    const image = document.createElement('canvas');
    image.width = Math.ceil(width / step);
    image.height = Math.ceil(height / step);
    const ctx = image.getContext('2d')!;
    for (let y = 0; y < image.height; y++)
      for (let x = 0; x < image.width; x++) {
        const point = {
          x: b.minX - pad + ((x + 0.5) * width) / image.width,
          y: b.minY - pad + ((y + 0.5) * height) / image.height,
        };
        if (rooms.length && !rooms.some((r) => pointInPolygon(point, r.points))) continue;
        const db = sample(point);
        ctx.fillStyle = db >= -67 ? '#10b981' : db >= -75 ? '#f59e0b' : '#ef334d';
        ctx.fillRect(x, y, 1, 1);
      }
    return { image, width, height, x: b.minX - pad, y: b.minY - pad };
  }, [source, items, walls, rooms, mode, band]);
  return map ? <Image {...map} opacity={0.46} listening={false} /> : null;
}
