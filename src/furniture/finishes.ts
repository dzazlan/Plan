import * as THREE from 'three';
import type { FinishId } from './types';

// Furniture surface finishes. Textures are drawn procedurally on canvases and cached,
// and materials are cached per finish + colour so identical parts share GPU resources.

export type FinishFamily = 'textile' | 'wood' | 'paint' | 'metal' | 'glass' | 'stone' | 'other' | 'rope';

interface FinishDef {
  label: string;
  family: FinishFamily;
  color: string;
}

export const FINISHES: Record<FinishId, FinishDef> = {
  fabric: { label: 'Fabric', family: 'textile', color: '#8a96a3' },
  boucle: { label: 'Bouclé', family: 'textile', color: '#ece6da' },
  velvet: { label: 'Velvet', family: 'textile', color: '#2f5d50' },
  leather: { label: 'Leather', family: 'textile', color: '#7b4a2d' },
  'wood-oak': { label: 'Oak', family: 'wood', color: '#c49a6c' },
  'wood-walnut': { label: 'Walnut', family: 'wood', color: '#6b4630' },
  'wood-teak': { label: 'Teak', family: 'wood', color: '#9a6a3e' },
  'wood-white': { label: 'White-washed wood', family: 'wood', color: '#e7e0d4' },
  painted: { label: 'Matte paint', family: 'paint', color: '#f1f1ef' },
  lacquer: { label: 'Gloss lacquer', family: 'paint', color: '#f7f7f5' },
  'matte-black': { label: 'Matte black', family: 'metal', color: '#1d1e21' },
  chrome: { label: 'Chrome', family: 'metal', color: '#e9eaec' },
  'brushed-steel': { label: 'Brushed steel', family: 'metal', color: '#b8bcc1' },
  brass: { label: 'Brass', family: 'metal', color: '#c9a14a' },
  copper: { label: 'Copper', family: 'metal', color: '#b8734a' },
  'painted-steel': { label: 'Painted steel', family: 'metal', color: '#6b4a32' },
  'glass-clear': { label: 'Clear glass', family: 'glass', color: '#d8eef4' },
  'glass-tinted': { label: 'Tinted glass', family: 'glass', color: '#5d6b70' },
  'glass-frosted': { label: 'Frosted glass', family: 'glass', color: '#eef4f6' },
  mirror: { label: 'Mirror', family: 'glass', color: '#dfe7ec' },
  marble: { label: 'Marble', family: 'stone', color: '#f2f0ec' },
  granite: { label: 'Granite', family: 'stone', color: '#4a4a4c' },
  concrete: { label: 'Concrete', family: 'stone', color: '#b5b1aa' },
  ceramic: { label: 'Ceramic', family: 'stone', color: '#fbfbfa' },
  plastic: { label: 'Plastic', family: 'other', color: '#f4f4f4' },
  rubber: { label: 'Rubber', family: 'other', color: '#202124' },
  'rope-nylon': { label: 'White nylon rope', family: 'rope', color: '#f4f2ec' },
  'rope-coir': { label: 'Natural coir rope', family: 'rope', color: '#a8794a' },
  'rope-striped': { label: 'Striped weave', family: 'rope', color: '#d6453d' },
};

const FAMILY_SETS: Record<FinishFamily, FinishId[]> = {
  textile: ['fabric', 'boucle', 'velvet', 'leather'],
  wood: ['wood-oak', 'wood-walnut', 'wood-teak', 'wood-white', 'painted', 'lacquer'],
  paint: ['painted', 'lacquer', 'wood-oak', 'wood-walnut', 'wood-white'],
  metal: ['matte-black', 'chrome', 'brushed-steel', 'brass', 'copper', 'painted-steel'],
  glass: ['glass-clear', 'glass-tinted', 'glass-frosted', 'mirror'],
  stone: ['marble', 'granite', 'concrete', 'ceramic', 'wood-oak', 'wood-walnut'],
  other: ['plastic', 'rubber', 'painted', 'matte-black'],
  rope: ['rope-nylon', 'rope-coir', 'rope-striped'],
};

export function finishOptions(f: FinishId, explicit?: FinishId[]): FinishId[] {
  return explicit ?? FAMILY_SETS[FINISHES[f].family];
}

// ---------------------------------------------------------------------------
// Procedural textures

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function canvas(size: number, draw: (ctx: CanvasRenderingContext2D, size: number) => void): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d')!, size);
  return c;
}

function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const cl = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `rgb(${cl(((n >> 16) & 255) + amt)},${cl(((n >> 8) & 255) + amt)},${cl((n & 255) + amt)})`;
}

const texCache = new Map<string, THREE.Texture>();

function tex(key: string, make: () => HTMLCanvasElement, repeat = 1): THREE.Texture {
  let t = texCache.get(key);
  if (!t) {
    t = new THREE.CanvasTexture(make());
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    t.repeat.set(repeat, repeat);
    texCache.set(key, t);
  }
  return t;
}

/** Continuous wood grain (white base, tinted by material colour). */
function woodGrain() {
  return tex('wood', () =>
    canvas(256, (ctx, s) => {
      const r = rng(7);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 70; i++) {
        ctx.strokeStyle = `rgba(90,60,30,${0.05 + r() * 0.16})`;
        ctx.lineWidth = 0.6 + r() * 2.2;
        ctx.beginPath();
        const y = r() * s;
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(s * 0.3, y + (r() - 0.5) * 18, s * 0.7, y + (r() - 0.5) * 18, s, y);
        ctx.stroke();
      }
      for (let i = 0; i < 3; i++) {
        const x = r() * s;
        const y = r() * s;
        ctx.strokeStyle = 'rgba(80,50,25,0.18)';
        for (let k = 1; k < 5; k++) {
          ctx.beginPath();
          ctx.ellipse(x, y, k * 5, k * 2, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }),
  );
}

function marbleVeins() {
  return tex('marble', () =>
    canvas(512, (ctx, s) => {
      const r = rng(31);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, s, s);
      for (let k = 0; k < 14; k++) {
        ctx.strokeStyle = `rgba(105,105,118,${0.1 + r() * 0.25})`;
        ctx.lineWidth = 0.6 + r() * 2.4;
        ctx.beginPath();
        let x = r() * s;
        let y = -10;
        ctx.moveTo(x, y);
        while (y < s + 10) {
          x += (r() - 0.5) * 46;
          y += 12 + r() * 26;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }),
  );
}

function speckle() {
  return tex('speckle', () =>
    canvas(256, (ctx, s) => {
      const r = rng(5);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 2600; i++) {
        const g = Math.floor(120 + r() * 135);
        ctx.fillStyle = `rgb(${g},${g},${g})`;
        ctx.fillRect(r() * s, r() * s, 1 + r() * 2.5, 1 + r() * 2.5);
      }
    }),
  );
}

function weave(kind: 'fabric' | 'boucle') {
  return tex(
    `weave|${kind}`,
    () =>
      canvas(128, (ctx, s) => {
        const r = rng(kind === 'fabric' ? 11 : 13);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, s, s);
        if (kind === 'fabric') {
          for (let i = 0; i < s; i += 2) {
            ctx.fillStyle = `rgba(0,0,0,${0.03 + r() * 0.05})`;
            ctx.fillRect(i, 0, 1, s);
            ctx.fillRect(0, i, s, 1);
          }
        } else {
          for (let i = 0; i < 900; i++) {
            ctx.fillStyle = `rgba(0,0,0,${0.05 + r() * 0.08})`;
            ctx.beginPath();
            ctx.arc(r() * s, r() * s, 1 + r() * 2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }),
    3,
  );
}

const STRIPES = ['#d6453d', '#f2c14e', '#2e86ab', '#3a9d5d', '#f4f2ec', '#7b3f98'];

/** Diamond rope netting with transparent gaps; striped weave cycles colours along the rows. */
export function ropeTexture(finish: FinishId, color: string): THREE.Texture {
  return tex(`rope|${finish}|${color}`, () =>
    canvas(256, (ctx, s) => {
      ctx.clearRect(0, 0, s, s);
      const n = 8;
      const step = s / n;
      ctx.lineCap = 'round';
      const lw = finish === 'rope-coir' ? 7 : 5;
      for (let i = -n; i <= n * 2; i++) {
        const c = finish === 'rope-striped' ? STRIPES[((i % STRIPES.length) + STRIPES.length) % STRIPES.length] : color;
        for (const dir of [1, -1]) {
          ctx.strokeStyle = shade(c.startsWith('#') ? c : '#cccccc', -55);
          ctx.lineWidth = lw + 2;
          ctx.beginPath();
          ctx.moveTo(i * step, 0);
          ctx.lineTo(i * step + dir * s, s);
          ctx.stroke();
          ctx.strokeStyle = c;
          ctx.lineWidth = lw;
          ctx.beginPath();
          ctx.moveTo(i * step, 0);
          ctx.lineTo(i * step + dir * s, s);
          ctx.stroke();
        }
      }
      if (finish === 'rope-coir') {
        const r = rng(3);
        for (let i = 0; i < 1400; i++) {
          ctx.fillStyle = `rgba(60,35,10,${r() * 0.25})`;
          ctx.fillRect(r() * s, r() * s, 1, 2);
        }
      }
    }),
  );
}

// ---------------------------------------------------------------------------
// Materials

const matCache = new Map<string, THREE.Material>();

export function finishMaterial(finish: FinishId, color: string): THREE.Material {
  const key = `${finish}|${color}`;
  const hit = matCache.get(key);
  if (hit) return hit;
  let m: THREE.Material;
  const S = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ color, ...p });
  switch (finish) {
    case 'fabric':
      m = S({ roughness: 0.95, map: weave('fabric') });
      break;
    case 'boucle':
      m = S({ roughness: 1, map: weave('boucle') });
      break;
    case 'velvet':
      m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.85, sheen: 1, sheenRoughness: 0.4, sheenColor: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.4) });
      break;
    case 'leather':
      m = S({ roughness: 0.42, map: speckle() });
      break;
    case 'wood-oak':
    case 'wood-walnut':
    case 'wood-teak':
    case 'wood-white':
      m = S({ roughness: 0.55, map: woodGrain() });
      break;
    case 'painted':
      m = S({ roughness: 0.6 });
      break;
    case 'lacquer':
      m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.25, clearcoat: 0.8, clearcoatRoughness: 0.1 });
      break;
    case 'matte-black':
      m = S({ roughness: 0.55, metalness: 0.4 });
      break;
    case 'chrome':
      m = S({ roughness: 0.06, metalness: 1 });
      break;
    case 'brushed-steel':
      m = S({ roughness: 0.32, metalness: 0.9 });
      break;
    case 'brass':
    case 'copper':
      m = S({ roughness: 0.28, metalness: 1 });
      break;
    case 'painted-steel':
      m = S({ roughness: 0.45, metalness: 0.35 });
      break;
    case 'glass-clear':
      m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.03, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false });
      break;
    case 'glass-tinted':
      m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.05, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
      break;
    case 'glass-frosted':
      m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.6, transparent: true, opacity: 0.7, side: THREE.DoubleSide });
      break;
    case 'mirror':
      m = S({ roughness: 0.02, metalness: 1 });
      break;
    case 'marble':
      m = S({ roughness: 0.18, map: marbleVeins() });
      break;
    case 'granite':
      m = S({ roughness: 0.3, map: speckle() });
      break;
    case 'concrete':
      m = S({ roughness: 0.9, map: speckle() });
      break;
    case 'ceramic':
      m = S({ roughness: 0.12 });
      break;
    case 'plastic':
      m = S({ roughness: 0.4 });
      break;
    case 'rubber':
      m = S({ roughness: 0.9 });
      break;
    case 'rope-nylon':
    case 'rope-coir':
    case 'rope-striped':
      m = new THREE.MeshStandardMaterial({ color: '#ffffff', map: ropeTexture(finish, color), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.9 });
      break;
  }
  matCache.set(key, m);
  return m;
}

/** Emissive material for screens, lamp shades and LEDs. */
export function glowMaterial(color: string, intensity: number): THREE.Material {
  const key = `glow|${color}|${intensity.toFixed(2)}`;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity, roughness: 0.4 });
    matCache.set(key, m);
  }
  return m;
}

/** Approximate colour of a black body at the given temperature (Kelvin), as hex. */
export function kelvinToHex(k: number): string {
  const t = k / 100;
  let r: number, g: number, b: number;
  if (t <= 66) {
    r = 255;
    g = 99.47 * Math.log(t) - 161.12;
    b = t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04;
  } else {
    r = 329.7 * Math.pow(t - 60, -0.1332);
    g = 288.12 * Math.pow(t - 60, -0.0755);
    b = 255;
  }
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${((1 << 24) | (c(r) << 16) | (c(g) << 8) | c(b)).toString(16).slice(1)}`;
}

/** Screen content for TVs: dark, ambient art, or a bright scene. */
export function screenTexture(state: 'art' | 'bright'): THREE.Texture {
  return tex(`screen|${state}`, () =>
    canvas(256, (ctx, s) => {
      if (state === 'art') {
        const g = ctx.createLinearGradient(0, 0, s, s);
        g.addColorStop(0, '#e9d8b8');
        g.addColorStop(1, '#c7a77a');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, s, s);
        const r = rng(19);
        const cols = ['#c0532f', '#1f4e5f', '#e7b04b', '#556b2f', '#f3ede0'];
        for (let i = 0; i < 9; i++) {
          ctx.fillStyle = cols[i % cols.length];
          ctx.globalAlpha = 0.85;
          ctx.beginPath();
          ctx.arc(r() * s, r() * s, 12 + r() * 50, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      } else {
        const g = ctx.createLinearGradient(0, 0, 0, s);
        g.addColorStop(0, '#3fa9f5');
        g.addColorStop(0.55, '#bde3ff');
        g.addColorStop(0.56, '#1f8fb0');
        g.addColorStop(1, '#0c4f6b');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, s, s);
        ctx.fillStyle = '#fff6c9';
        ctx.beginPath();
        ctx.arc(s * 0.72, s * 0.3, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f2d59b';
        ctx.beginPath();
        ctx.ellipse(s * 0.3, s * 0.62, 60, 10, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#2f7a34';
        ctx.fillRect(s * 0.28, s * 0.42, 4, 30);
      }
    }),
  );
}

export function screenMaterial(state: string, brightness = 1): THREE.Material {
  const key = `screenmat|${state}|${brightness}`;
  let m = matCache.get(key);
  if (!m) {
    if (state === 'off') m = new THREE.MeshStandardMaterial({ color: '#07090d', roughness: 0.12, metalness: 0.5 });
    else {
      const t = screenTexture(state === 'art' ? 'art' : 'bright');
      m = new THREE.MeshStandardMaterial({ color: '#000000', map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: (state === 'art' ? 0.55 : 1.3) * brightness, roughness: 0.3 });
    }
    matCache.set(key, m);
  }
  return m;
}
