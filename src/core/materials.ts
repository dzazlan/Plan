import type { FloorMaterialId, TerrainKind, WallMaterialId } from './types';

export interface MaterialDef {
  id: string;
  name: string;
  color: string;
  roughness: number;
  metalness: number;
  /** Texture repeat size in metres. */
  tile: number;
  opacity?: number;
}

export const WALL_MATERIALS: Record<WallMaterialId, MaterialDef & { estimate: 'block' | 'brick' | 'coral' | 'drywall' | 'glass' | 'wood' | 'concrete' }> = {
  plaster: { id: 'plaster', name: 'Smooth plaster', color: '#f3efe6', roughness: 0.9, metalness: 0, tile: 2, estimate: 'block' },
  concrete: { id: 'concrete', name: 'Concrete', color: '#b9b6ae', roughness: 0.95, metalness: 0, tile: 2, estimate: 'concrete' },
  brick: { id: 'brick', name: 'Brick', color: '#a65a3f', roughness: 0.9, metalness: 0, tile: 1.2, estimate: 'brick' },
  coral: { id: 'coral', name: 'Coral stone', color: '#e4d9c2', roughness: 1, metalness: 0, tile: 1.5, estimate: 'coral' },
  drywall: { id: 'drywall', name: 'Drywall / gypsum', color: '#f7f7f4', roughness: 0.85, metalness: 0, tile: 2.4, estimate: 'drywall' },
  glass: { id: 'glass', name: 'Glass partition', color: '#a9d8e6', roughness: 0.05, metalness: 0.1, tile: 1.2, opacity: 0.28, estimate: 'glass' },
  wood: { id: 'wood', name: 'Wood paneling', color: '#9a6a3e', roughness: 0.7, metalness: 0, tile: 1.2, estimate: 'wood' },
  tile: { id: 'tile', name: 'Ceramic tiles', color: '#e8edf0', roughness: 0.35, metalness: 0, tile: 0.9, estimate: 'block' },
  boundary: { id: 'boundary', name: 'Exterior boundary wall', color: '#d8d2c4', roughness: 0.95, metalness: 0, tile: 2, estimate: 'block' },
};

export const FLOOR_MATERIALS: Record<FloorMaterialId, MaterialDef> = {
  'tile-white': { id: 'tile-white', name: 'White porcelain tile', color: '#eceae4', roughness: 0.3, metalness: 0, tile: 1.2 },
  'tile-terrazzo': { id: 'tile-terrazzo', name: 'Terrazzo', color: '#d9d3c7', roughness: 0.35, metalness: 0, tile: 1.5 },
  'wood-oak': { id: 'wood-oak', name: 'Oak planks', color: '#c39a6b', roughness: 0.6, metalness: 0, tile: 1.6 },
  'wood-dark': { id: 'wood-dark', name: 'Walnut planks', color: '#6e4a2f', roughness: 0.55, metalness: 0, tile: 1.6 },
  concrete: { id: 'concrete', name: 'Polished concrete', color: '#a9a8a3', roughness: 0.5, metalness: 0, tile: 3 },
  marble: { id: 'marble', name: 'Marble', color: '#f2f0ec', roughness: 0.15, metalness: 0, tile: 1.8 },
  carpet: { id: 'carpet', name: 'Office carpet', color: '#5d6773', roughness: 1, metalness: 0, tile: 1 },
  vinyl: { id: 'vinyl', name: 'Vinyl', color: '#cfc6b8', roughness: 0.55, metalness: 0, tile: 1.2 },
  deck: { id: 'deck', name: 'Outdoor decking', color: '#8a6243', roughness: 0.8, metalness: 0, tile: 1.4 },
};

export const TERRAIN_KINDS: Record<TerrainKind, { name: string; color: string }> = {
  grass: { name: 'Grass', color: '#5f9a3d' },
  sand: { name: 'Sand', color: '#e9dcb5' },
  paver: { name: 'Pavers', color: '#b5aa9a' },
  soil: { name: 'Garden soil', color: '#6b4c32' },
  water: { name: 'Water / pool', color: '#3aa7c9' },
  gravel: { name: 'Gravel', color: '#a49e93' },
};

// ---------------------------------------------------------------------------
// Procedural textures. Generated once per id onto an offscreen canvas and
// shared between the 2D editor (pattern fills) and the 3D view (CanvasTexture).

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.max(0, ((n >> 16) & 255) + amt));
  const g = Math.min(255, Math.max(0, ((n >> 8) & 255) + amt));
  const b = Math.min(255, Math.max(0, (n & 255) + amt));
  return `rgb(${r},${g},${b})`;
}

function noise(ctx: CanvasRenderingContext2D, size: number, amount: number, seed: number, dot = 1) {
  const r = rng(seed);
  const count = (size * size) / (dot * dot * 2);
  for (let i = 0; i < count; i++) {
    const a = (r() - 0.5) * amount;
    ctx.fillStyle = a > 0 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${-a})`;
    ctx.fillRect(r() * size, r() * size, dot, dot);
  }
}

const cache = new Map<string, HTMLCanvasElement>();

export type PatternKind = WallMaterialId | FloorMaterialId | `terrain-${TerrainKind}`;

export function patternCanvas(kind: PatternKind, baseColor?: string, size = 256): HTMLCanvasElement {
  const key = `${kind}|${baseColor ?? ''}|${size}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const def =
    (WALL_MATERIALS as Record<string, MaterialDef>)[kind] ??
    (FLOOR_MATERIALS as Record<string, MaterialDef>)[kind];
  const terrain = kind.startsWith('terrain-') ? TERRAIN_KINDS[kind.slice(8) as TerrainKind] : undefined;
  const base = baseColor ?? def?.color ?? terrain?.color ?? '#cccccc';
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  const r = rng(kind.length * 977 + size);

  switch (kind) {
    case 'brick':
    case 'coral': {
      const rows = kind === 'brick' ? 8 : 5;
      const h = size / rows;
      for (let row = 0; row < rows; row++) {
        const cols = kind === 'brick' ? 4 : 3;
        const w = size / cols;
        const off = row % 2 ? w / 2 : 0;
        for (let col = -1; col <= cols; col++) {
          const jitter = kind === 'coral' ? (r() - 0.5) * 30 : (r() - 0.5) * 22;
          ctx.fillStyle = shade(base, jitter);
          const x = col * w + off;
          const pad = kind === 'brick' ? 3 : 4;
          if (kind === 'coral') {
            ctx.beginPath();
            ctx.roundRect(x + pad, row * h + pad, w - pad * 2, h - pad * 2, 10);
            ctx.fill();
          } else ctx.fillRect(x + pad, row * h + pad, w - pad * 2, h - pad * 2);
        }
      }
      if (kind === 'coral') {
        for (let i = 0; i < 500; i++) {
          ctx.fillStyle = `rgba(90,70,40,${r() * 0.25})`;
          ctx.beginPath();
          ctx.arc(r() * size, r() * size, r() * 2.4 + 0.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      noise(ctx, size, 0.12, 7);
      break;
    }
    case 'concrete':
    case 'boundary':
      noise(ctx, size, 0.18, 3, 2);
      noise(ctx, size, 0.1, 9, 1);
      for (let i = 0; i < 40; i++) {
        ctx.fillStyle = `rgba(0,0,0,${r() * 0.12})`;
        ctx.beginPath();
        ctx.arc(r() * size, r() * size, r() * 2 + 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      if (kind === 'boundary') {
        ctx.fillStyle = 'rgba(0,0,0,0.12)';
        ctx.fillRect(0, size - 6, size, 6);
      }
      break;
    case 'plaster':
    case 'drywall':
      noise(ctx, size, kind === 'plaster' ? 0.08 : 0.04, 5, 2);
      break;
    case 'glass': {
      const g = ctx.createLinearGradient(0, 0, size, size);
      g.addColorStop(0, 'rgba(255,255,255,0.35)');
      g.addColorStop(0.5, 'rgba(255,255,255,0)');
      g.addColorStop(1, 'rgba(255,255,255,0.25)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = 'rgba(40,70,80,0.5)';
      ctx.lineWidth = 3;
      ctx.strokeRect(1.5, 1.5, size - 3, size - 3);
      break;
    }
    case 'wood':
    case 'wood-oak':
    case 'wood-dark':
    case 'deck': {
      const planks = kind === 'wood' ? 6 : kind === 'deck' ? 5 : 6;
      const ph = size / planks;
      for (let i = 0; i < planks; i++) {
        ctx.fillStyle = shade(base, (r() - 0.5) * 26);
        ctx.fillRect(0, i * ph, size, ph);
        for (let k = 0; k < 14; k++) {
          ctx.strokeStyle = `rgba(40,20,5,${0.05 + r() * 0.1})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          const y = i * ph + r() * ph;
          ctx.moveTo(0, y);
          ctx.bezierCurveTo(size * 0.3, y + (r() - 0.5) * 6, size * 0.7, y + (r() - 0.5) * 6, size, y);
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.fillRect(0, i * ph, size, kind === 'deck' ? 4 : 1.5);
        if (kind !== 'wood') {
          const jx = r() * size;
          ctx.fillRect(jx, i * ph, 1.5, ph);
        }
      }
      break;
    }
    case 'tile':
    case 'tile-white':
    case 'marble': {
      const n = kind === 'tile' ? 6 : kind === 'marble' ? 2 : 4;
      const t = size / n;
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++) {
          ctx.fillStyle = shade(base, (r() - 0.5) * (kind === 'marble' ? 6 : 8));
          ctx.fillRect(i * t, j * t, t, t);
        }
      if (kind === 'marble') {
        for (let k = 0; k < 9; k++) {
          ctx.strokeStyle = `rgba(110,110,120,${0.12 + r() * 0.2})`;
          ctx.lineWidth = 0.5 + r() * 1.6;
          ctx.beginPath();
          let x = r() * size;
          let y = 0;
          ctx.moveTo(x, y);
          while (y < size) {
            x += (r() - 0.5) * 30;
            y += 10 + r() * 20;
            ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      }
      ctx.strokeStyle = 'rgba(120,120,120,0.55)';
      ctx.lineWidth = 2;
      for (let i = 0; i <= n; i++) {
        ctx.beginPath();
        ctx.moveTo(i * t, 0);
        ctx.lineTo(i * t, size);
        ctx.moveTo(0, i * t);
        ctx.lineTo(size, i * t);
        ctx.stroke();
      }
      break;
    }
    case 'tile-terrazzo':
      for (let i = 0; i < 900; i++) {
        const cols = ['#8c8577', '#f5f2ea', '#b7a48a', '#6d6a64', '#c9b9a0'];
        ctx.fillStyle = cols[Math.floor(r() * cols.length)];
        ctx.beginPath();
        ctx.ellipse(r() * size, r() * size, r() * 3 + 0.6, r() * 2 + 0.6, r() * 3, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    case 'carpet':
      noise(ctx, size, 0.25, 11, 1);
      ctx.strokeStyle = 'rgba(0,0,0,0.25)';
      ctx.lineWidth = 2;
      ctx.strokeRect(0, 0, size, size);
      break;
    case 'vinyl':
      noise(ctx, size, 0.06, 13, 2);
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(0, size / 2, size, 1);
      ctx.fillRect(0, 0, size, 1);
      break;
    case 'terrain-grass':
      for (let i = 0; i < 2600; i++) {
        ctx.strokeStyle = shade(base, (r() - 0.5) * 60);
        ctx.lineWidth = 1;
        const x = r() * size;
        const y = r() * size;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (r() - 0.5) * 3, y - 2 - r() * 4);
        ctx.stroke();
      }
      break;
    case 'terrain-sand':
      noise(ctx, size, 0.18, 17, 1);
      noise(ctx, size, 0.08, 19, 2);
      break;
    case 'terrain-gravel':
      for (let i = 0; i < 1200; i++) {
        ctx.fillStyle = shade(base, (r() - 0.5) * 70);
        ctx.beginPath();
        ctx.ellipse(r() * size, r() * size, 1 + r() * 3, 1 + r() * 2.4, r() * 3, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    case 'terrain-soil':
      noise(ctx, size, 0.3, 23, 2);
      break;
    case 'terrain-water': {
      for (let i = 0; i < 60; i++) {
        ctx.strokeStyle = `rgba(255,255,255,${0.08 + r() * 0.15})`;
        ctx.lineWidth = 1 + r() * 2;
        ctx.beginPath();
        const y = r() * size;
        const x = r() * size;
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + 10, y - 4, x + 24, y);
        ctx.stroke();
      }
      break;
    }
    case 'terrain-paver': {
      const n = 8;
      const t = size / n;
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++) {
          ctx.fillStyle = shade(base, (r() - 0.5) * 30);
          const off = j % 2 ? t / 2 : 0;
          ctx.fillRect(i * t + off + 2, j * t + 2, t - 4, t - 4);
        }
      break;
    }
    default:
      noise(ctx, size, 0.06, 29, 2);
  }
  cache.set(key, c);
  return c;
}

export const COLOR_SWATCHES = [
  '#f5f5f4', '#e7e5e4', '#d6d3d1', '#a8a29e', '#57534e', '#1c1917',
  '#fef3c7', '#fcd34d', '#f59e0b', '#b45309', '#7c2d12', '#991b1b',
  '#ef4444', '#f472b6', '#a855f7', '#6366f1', '#3b82f6', '#0ea5e9',
  '#06b6d4', '#14b8a6', '#10b981', '#22c55e', '#65a30d', '#3f6212',
];
