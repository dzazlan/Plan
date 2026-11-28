// Client-side floor-plan auto-tracer.
// Pipeline: downscale → grayscale → contrast stretch → threshold (Otsu or manual)
// → morphological opening (removes text & thin lines) → horizontal/vertical run
// banding (wall detection with thickness) → optional Hough transform for diagonal
// walls → merge collinear pieces → snap corners.

export interface TraceParams {
  /** 0..255; null = automatic (Otsu) */
  threshold: number | null;
  contrast: number;
  /** wall detection limits, in processed pixels */
  minLength: number;
  minThickness: number;
  maxThickness: number;
  diagonal: boolean;
  invert: boolean;
}

export const DEFAULT_TRACE: TraceParams = { threshold: null, contrast: 1.2, minLength: 28, minThickness: 3, maxThickness: 26, diagonal: true, invert: false };

export interface Segment {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  thickness: number;
}

export interface Processed {
  w: number;
  h: number;
  /** processed px → original image px */
  factor: number;
  gray: Uint8ClampedArray;
  mask: Uint8Array;
  threshold: number;
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = reject;
    i.src = src;
  });
}

function otsu(gray: Uint8ClampedArray): number {
  const hist = new Array(256).fill(0);
  for (let i = 0; i < gray.length; i++) hist[gray[i]]++;
  const total = gray.length;
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0;
  let wB = 0;
  let best = 0;
  let thr = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > best) {
      best = between;
      thr = t;
    }
  }
  // class B holds values <= thr; the mask uses `gray < threshold`
  return thr + 1;
}

function erode(m: Uint8Array, w: number, h: number, r: number): Uint8Array {
  if (r <= 0) return m;
  // separable min filter
  const tmp = new Uint8Array(m.length);
  const out = new Uint8Array(m.length);
  for (let y = 0; y < h; y++) {
    let run = 0;
    const row = y * w;
    // count consecutive ones to the left/right via two passes
    const left = new Int32Array(w);
    for (let x = 0; x < w; x++) {
      run = m[row + x] ? run + 1 : 0;
      left[x] = run;
    }
    run = 0;
    for (let x = w - 1; x >= 0; x--) {
      run = m[row + x] ? run + 1 : 0;
      tmp[row + x] = left[x] > r && run > r ? 1 : 0;
    }
  }
  for (let x = 0; x < w; x++) {
    const up = new Int32Array(h);
    let run = 0;
    for (let y = 0; y < h; y++) {
      run = tmp[y * w + x] ? run + 1 : 0;
      up[y] = run;
    }
    run = 0;
    for (let y = h - 1; y >= 0; y--) {
      run = tmp[y * w + x] ? run + 1 : 0;
      out[y * w + x] = up[y] > r && run > r ? 1 : 0;
    }
  }
  return out;
}

function dilate(m: Uint8Array, w: number, h: number, r: number): Uint8Array {
  if (r <= 0) return m;
  const tmp = new Uint8Array(m.length);
  const out = new Uint8Array(m.length);
  for (let y = 0; y < h; y++) {
    let last = -1e9;
    const row = y * w;
    for (let x = 0; x < w; x++) {
      if (m[row + x]) last = x;
      if (x - last <= r) tmp[row + x] = 1;
    }
    last = 1e9;
    for (let x = w - 1; x >= 0; x--) {
      if (m[row + x]) last = x;
      if (last - x <= r) tmp[row + x] = 1;
    }
  }
  for (let x = 0; x < w; x++) {
    let last = -1e9;
    for (let y = 0; y < h; y++) {
      if (tmp[y * w + x]) last = y;
      if (y - last <= r) out[y * w + x] = 1;
    }
    last = 1e9;
    for (let y = h - 1; y >= 0; y--) {
      if (tmp[y * w + x]) last = y;
      if (last - y <= r) out[y * w + x] = 1;
    }
  }
  return out;
}

export function preprocess(img: HTMLImageElement, p: TraceParams, maxDim = 1100): Processed {
  const factor = Math.max(1, Math.max(img.naturalWidth, img.naturalHeight) / maxDim);
  const w = Math.round(img.naturalWidth / factor);
  const h = Math.round(img.naturalHeight / factor);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  const gray = new Uint8ClampedArray(w * h);
  for (let i = 0; i < w * h; i++) {
    let g = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
    if (p.invert) g = 255 - g;
    gray[i] = g;
  }
  // contrast stretch around the 2nd–98th percentiles
  const hist = new Array(256).fill(0);
  for (let i = 0; i < gray.length; i++) hist[gray[i]]++;
  let lo = 0;
  let hi = 255;
  let acc = 0;
  for (let i = 0; i < 256; i++) {
    acc += hist[i];
    if (acc > gray.length * 0.02) {
      lo = i;
      break;
    }
  }
  acc = 0;
  for (let i = 255; i >= 0; i--) {
    acc += hist[i];
    if (acc > gray.length * 0.02) {
      hi = i;
      break;
    }
  }
  const range = Math.max(1, hi - lo);
  for (let i = 0; i < gray.length; i++) {
    const n = ((gray[i] - lo) / range - 0.5) * p.contrast + 0.5;
    gray[i] = Math.max(0, Math.min(255, n * 255));
  }
  const threshold = p.threshold ?? otsu(gray);
  let mask = new Uint8Array(w * h);
  for (let i = 0; i < gray.length; i++) mask[i] = gray[i] < threshold ? 1 : 0;
  const r = Math.max(0, Math.floor((p.minThickness - 1) / 2));
  mask = dilate(erode(mask, w, h, r), w, h, r);
  return { w, h, factor, gray, mask, threshold };
}

interface Band {
  a0: number; // start along scan direction
  a1: number;
  c0: number; // first cross index (row for horizontal)
  c1: number;
  sumA0: number;
  sumA1: number;
  n: number;
}

/** Detects axis-aligned walls as bands of long runs in consecutive rows (or columns). */
function bands(mask: Uint8Array, w: number, h: number, horizontal: boolean, p: TraceParams): Segment[] {
  const outer = horizontal ? h : w;
  const inner = horizontal ? w : h;
  const at = (o: number, i: number) => (horizontal ? mask[o * w + i] : mask[i * w + o]);
  let active: Band[] = [];
  const done: Band[] = [];
  for (let o = 0; o < outer; o++) {
    const runs: [number, number][] = [];
    let start = -1;
    for (let i = 0; i <= inner; i++) {
      const v = i < inner ? at(o, i) : 0;
      if (v && start < 0) start = i;
      if (!v && start >= 0) {
        if (i - start >= p.minLength) runs.push([start, i - 1]);
        start = -1;
      }
    }
    const next: Band[] = [];
    const used = new Set<Band>();
    for (const [r0, r1] of runs) {
      const b = active.find((bb) => !used.has(bb) && Math.min(bb.a1, r1) - Math.max(bb.a0, r0) > 0.6 * Math.min(bb.a1 - bb.a0, r1 - r0));
      if (b) {
        used.add(b);
        b.c1 = o;
        b.a0 = Math.min(b.a0, r0);
        b.a1 = Math.max(b.a1, r1);
        b.sumA0 += r0;
        b.sumA1 += r1;
        b.n++;
        next.push(b);
      } else next.push({ a0: r0, a1: r1, c0: o, c1: o, sumA0: r0, sumA1: r1, n: 1 });
    }
    for (const b of active) if (!used.has(b)) done.push(b);
    active = next;
  }
  done.push(...active);
  const segs: Segment[] = [];
  for (const b of done) {
    const th = b.c1 - b.c0 + 1;
    if (th < p.minThickness || th > p.maxThickness) continue;
    const a0 = (b.a0 + b.sumA0 / b.n) / 2;
    const a1 = (b.a1 + b.sumA1 / b.n) / 2;
    if (a1 - a0 < p.minLength) continue;
    const c = (b.c0 + b.c1) / 2;
    segs.push(horizontal ? { x0: a0, y0: c, x1: a1, y1: c, thickness: th } : { x0: c, y0: a0, x1: c, y1: a1, thickness: th });
  }
  return segs;
}

function clearAround(mask: Uint8Array, w: number, h: number, s: Segment, pad: number) {
  const L = Math.hypot(s.x1 - s.x0, s.y1 - s.y0);
  const steps = Math.ceil(L);
  const r = Math.ceil(s.thickness / 2 + pad);
  for (let i = 0; i <= steps; i++) {
    const x = Math.round(s.x0 + ((s.x1 - s.x0) * i) / Math.max(1, steps));
    const y = Math.round(s.y0 + ((s.y1 - s.y0) * i) / Math.max(1, steps));
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        const xx = x + dx;
        const yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < w && yy < h) mask[yy * w + xx] = 0;
      }
  }
}

/** Hough transform on the residual mask for diagonal walls. */
function hough(mask: Uint8Array, w: number, h: number, p: TraceParams): Segment[] {
  const res = mask.slice();
  const nTheta = 180;
  const diag = Math.ceil(Math.hypot(w, h));
  const cos = new Float32Array(nTheta);
  const sin = new Float32Array(nTheta);
  for (let t = 0; t < nTheta; t++) {
    cos[t] = Math.cos((t * Math.PI) / nTheta);
    sin[t] = Math.sin((t * Math.PI) / nTheta);
  }
  const out: Segment[] = [];
  for (let iter = 0; iter < 24; iter++) {
    const acc = new Uint32Array(nTheta * diag * 2);
    let count = 0;
    for (let y = 0; y < h; y += 1)
      for (let x = 0; x < w; x += 1) {
        if (!res[y * w + x]) continue;
        count++;
        for (let t = 0; t < nTheta; t++) {
          // skip near-axis angles (handled by banding)
          if (t < 8 || t > nTheta - 8 || Math.abs(t - 90) < 8) continue;
          const r = Math.round(x * cos[t] + y * sin[t]) + diag;
          acc[t * diag * 2 + r]++;
        }
      }
    if (count < p.minLength) break;
    let best = 0;
    let bi = -1;
    for (let i = 0; i < acc.length; i++)
      if (acc[i] > best) {
        best = acc[i];
        bi = i;
      }
    if (best < p.minLength * p.minThickness * 0.8 || bi < 0) break;
    const t = Math.floor(bi / (diag * 2));
    const r = (bi % (diag * 2)) - diag;
    // walk along the line and collect continuous pieces
    const dx = -sin[t];
    const dy = cos[t];
    const x0 = cos[t] * r;
    const y0 = sin[t] * r;
    let segStart: number | null = null;
    let gap = 0;
    let found = false;
    const pieces: [number, number][] = [];
    for (let s = -diag; s <= diag; s++) {
      const x = Math.round(x0 + dx * s);
      const y = Math.round(y0 + dy * s);
      const on = x >= 0 && y >= 0 && x < w && y < h && res[y * w + x] === 1;
      if (on) {
        if (segStart === null) segStart = s;
        gap = 0;
      } else if (segStart !== null) {
        gap++;
        if (gap > 4) {
          pieces.push([segStart, s - gap]);
          segStart = null;
          gap = 0;
        }
      }
    }
    if (segStart !== null) pieces.push([segStart, diag]);
    for (const [a, b] of pieces) {
      if (b - a < p.minLength) continue;
      // estimate thickness by probing perpendicular to the line at the middle
      const m = (a + b) / 2;
      const cx = x0 + dx * m;
      const cy = y0 + dy * m;
      let th = 0;
      for (let k = -p.maxThickness; k <= p.maxThickness; k++) {
        const xx = Math.round(cx + cos[t] * k);
        const yy = Math.round(cy + sin[t] * k);
        if (xx >= 0 && yy >= 0 && xx < w && yy < h && res[yy * w + xx]) th++;
      }
      if (th < p.minThickness) continue;
      const seg = { x0: x0 + dx * a, y0: y0 + dy * a, x1: x0 + dx * b, y1: y0 + dy * b, thickness: Math.min(th, p.maxThickness) };
      out.push(seg);
      clearAround(res, w, h, seg, 2);
      found = true;
    }
    if (!found) {
      // suppress this peak by clearing the thin line footprint
      clearAround(res, w, h, { x0: x0 - dx * diag, y0: y0 - dy * diag, x1: x0 + dx * diag, y1: y0 + dy * diag, thickness: 1 }, 0);
    }
  }
  return out;
}

function mergeCollinear(segs: Segment[], tol: number): Segment[] {
  const out: Segment[] = [];
  const used = new Array(segs.length).fill(false);
  for (let i = 0; i < segs.length; i++) {
    if (used[i]) continue;
    let s = { ...segs[i] };
    used[i] = true;
    let merged = true;
    while (merged) {
      merged = false;
      for (let j = 0; j < segs.length; j++) {
        if (used[j]) continue;
        const o = segs[j];
        const h1 = Math.abs(s.y1 - s.y0) < 1e-6;
        const h2 = Math.abs(o.y1 - o.y0) < 1e-6;
        const v1 = Math.abs(s.x1 - s.x0) < 1e-6;
        const v2 = Math.abs(o.x1 - o.x0) < 1e-6;
        if (h1 && h2 && Math.abs(s.y0 - o.y0) < tol) {
          const a0 = Math.min(s.x0, s.x1);
          const a1 = Math.max(s.x0, s.x1);
          const b0 = Math.min(o.x0, o.x1);
          const b1 = Math.max(o.x0, o.x1);
          if (b0 <= a1 + tol * 1.5 && a0 <= b1 + tol * 1.5) {
            const y = (s.y0 * (a1 - a0) + o.y0 * (b1 - b0)) / (a1 - a0 + b1 - b0);
            s = { x0: Math.min(a0, b0), y0: y, x1: Math.max(a1, b1), y1: y, thickness: Math.max(s.thickness, o.thickness) };
            used[j] = merged = true;
          }
        } else if (v1 && v2 && Math.abs(s.x0 - o.x0) < tol) {
          const a0 = Math.min(s.y0, s.y1);
          const a1 = Math.max(s.y0, s.y1);
          const b0 = Math.min(o.y0, o.y1);
          const b1 = Math.max(o.y0, o.y1);
          if (b0 <= a1 + tol * 1.5 && a0 <= b1 + tol * 1.5) {
            const x = (s.x0 * (a1 - a0) + o.x0 * (b1 - b0)) / (a1 - a0 + b1 - b0);
            s = { x0: x, y0: Math.min(a0, b0), x1: x, y1: Math.max(a1, b1), thickness: Math.max(s.thickness, o.thickness) };
            used[j] = merged = true;
          }
        }
      }
    }
    out.push(s);
  }
  return out;
}

/** Extends / trims endpoints onto nearby perpendicular walls and fuses close endpoints. */
function snapCorners(segs: Segment[], tol: number): Segment[] {
  const s = segs.map((x) => ({ ...x }));
  const isH = (x: Segment) => Math.abs(x.y1 - x.y0) < 1e-6;
  const isV = (x: Segment) => Math.abs(x.x1 - x.x0) < 1e-6;
  for (const a of s) {
    for (const b of s) {
      if (a === b) continue;
      if (isH(a) && isV(b)) {
        const yIn = a.y0 >= Math.min(b.y0, b.y1) - tol && a.y0 <= Math.max(b.y0, b.y1) + tol;
        if (!yIn) continue;
        if (Math.abs(a.x0 - b.x0) < tol + b.thickness / 2) a.x0 = b.x0;
        if (Math.abs(a.x1 - b.x0) < tol + b.thickness / 2) a.x1 = b.x0;
        if (Math.abs(b.y0 - a.y0) < tol + a.thickness / 2) b.y0 = a.y0;
        if (Math.abs(b.y1 - a.y0) < tol + a.thickness / 2) b.y1 = a.y0;
      }
    }
  }
  // fuse arbitrary endpoints
  const ends: { s: Segment; k: 0 | 1 }[] = [];
  s.forEach((x) => ends.push({ s: x, k: 0 }, { s: x, k: 1 }));
  const get = (e: { s: Segment; k: 0 | 1 }) => (e.k ? { x: e.s.x1, y: e.s.y1 } : { x: e.s.x0, y: e.s.y0 });
  const put = (e: { s: Segment; k: 0 | 1 }, p: { x: number; y: number }) => {
    if (e.k) {
      e.s.x1 = p.x;
      e.s.y1 = p.y;
    } else {
      e.s.x0 = p.x;
      e.s.y0 = p.y;
    }
  };
  for (let i = 0; i < ends.length; i++)
    for (let j = i + 1; j < ends.length; j++) {
      if (ends[i].s === ends[j].s) continue;
      const a = get(ends[i]);
      const b = get(ends[j]);
      if (Math.hypot(a.x - b.x, a.y - b.y) < tol && (a.x !== b.x || a.y !== b.y)) {
        const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const ha = isH(ends[i].s) || isV(ends[i].s);
        const hb = isH(ends[j].s) || isV(ends[j].s);
        // keep axis-aligned walls straight: move only the diagonal one when possible
        if (ha && !hb) put(ends[j], a);
        else if (hb && !ha) put(ends[i], b);
        else if (!ha && !hb) {
          put(ends[i], m);
          put(ends[j], m);
        }
      }
    }
  return s.filter((x) => Math.hypot(x.x1 - x.x0, x.y1 - x.y0) > 2);
}

export function traceWalls(pre: Processed, p: TraceParams): Segment[] {
  const { w, h, mask } = pre;
  let segs = [...bands(mask, w, h, true, p), ...bands(mask, w, h, false, p)];
  if (p.diagonal) {
    const residual = mask.slice();
    for (const s of segs) clearAround(residual, w, h, s, 2);
    segs.push(...hough(residual, w, h, p));
  }
  segs = mergeCollinear(segs, Math.max(4, p.minThickness * 1.5));
  segs = snapCorners(segs, Math.max(6, p.maxThickness * 0.8));
  // back to original image pixels
  return segs.map((s) => ({ x0: s.x0 * pre.factor, y0: s.y0 * pre.factor, x1: s.x1 * pre.factor, y1: s.y1 * pre.factor, thickness: s.thickness * pre.factor }));
}

export function maskToImageData(pre: Processed, view: 'gray' | 'mask'): ImageData {
  const img = new ImageData(pre.w, pre.h);
  for (let i = 0; i < pre.w * pre.h; i++) {
    const v = view === 'gray' ? pre.gray[i] : pre.mask[i] ? 20 : 250;
    img.data[i * 4] = v;
    img.data[i * 4 + 1] = view === 'mask' && pre.mask[i] ? 60 : v;
    img.data[i * 4 + 2] = view === 'mask' && pre.mask[i] ? 90 : v;
    img.data[i * 4 + 3] = 255;
  }
  return img;
}
