import * as THREE from 'three';
import type { Project } from '../core/types';
import { boundsOf, offsetPolygon } from '../core/geometry';
import { patternCanvas } from '../core/materials';

export interface GroundInfo {
  center: { x: number; y: number };
  extent: number;
  texture: THREE.CanvasTexture;
}

/** Paints the site ground (base surface, landscaping strokes, plot lines) onto one canvas texture. */
export function paintGround(project: Project, prev?: GroundInfo): GroundInfo {
  const pts = [
    ...project.walls.flatMap((w) => [w.a, w.b]),
    ...project.terrain.flatMap((t) => t.points),
    ...project.plants.map((p) => ({ x: p.x, y: p.y })),
    ...project.site.plot,
    ...project.items.map((i) => ({ x: i.x, y: i.y })),
  ];
  const b = boundsOf(pts);
  const center = { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 };
  const extent = Math.min(400, Math.max(60, (Math.max(b.maxX - b.minX, b.maxY - b.minY) + 30) * 1.4));
  const size = 2048;
  const canvas = (prev?.texture.image as HTMLCanvasElement | undefined) ?? document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const ppm = size / extent;
  const toPx = (p: { x: number; y: number }) => [(p.x - center.x + extent / 2) * ppm, (p.y - center.y + extent / 2) * ppm] as const;

  const pattern = (kind: string, metres: number) => {
    const src = patternCanvas(`terrain-${kind}` as never, undefined, 128);
    const pat = ctx.createPattern(src, 'repeat')!;
    const k = (metres * ppm) / 128;
    pat.setTransform(new DOMMatrix([k, 0, 0, k, 0, 0]));
    return pat;
  };

  ctx.fillStyle = pattern(project.site.ground, 2.5);
  ctx.fillRect(0, 0, size, size);

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const s of project.terrain) {
    ctx.strokeStyle = pattern(s.kind, s.kind === 'paver' ? 1.6 : 2.5);
    ctx.lineWidth = s.radius * 2 * ppm;
    ctx.beginPath();
    s.points.forEach((p, i) => {
      const [x, y] = toPx(p);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    if (s.points.length === 1) {
      const [x, y] = toPx(s.points[0]);
      ctx.lineTo(x + 0.1, y);
    }
    ctx.stroke();
  }

  const plot = project.site.plot;
  if (plot.length >= 2) {
    ctx.setLineDash([ppm * 0.6, ppm * 0.4]);
    ctx.strokeStyle = 'rgba(22,163,74,0.95)';
    ctx.lineWidth = Math.max(2, ppm * 0.12);
    ctx.beginPath();
    plot.forEach((p, i) => {
      const [x, y] = toPx(p);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    if (plot.length >= 3) ctx.closePath();
    ctx.stroke();
    if (plot.length >= 3 && project.site.setback > 0) {
      const inner = offsetPolygon(plot, project.site.setback);
      ctx.strokeStyle = 'rgba(245,158,11,0.9)';
      ctx.lineWidth = Math.max(1.5, ppm * 0.06);
      ctx.beginPath();
      inner.forEach((p, i) => {
        const [x, y] = toPx(p);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.closePath();
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  let texture = prev?.texture;
  if (!texture) {
    texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
  }
  texture.needsUpdate = true;
  return { center, extent, texture };
}
