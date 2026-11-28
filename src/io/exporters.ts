import * as THREE from 'three';
import { jsPDF } from 'jspdf';
import { OBJExporter } from 'three/examples/jsm/exporters/OBJExporter.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import type { Project, UnitSystem, Vec2, Wall, Opening } from '../core/types';
import { add, boundsOf, norm, perp, polygonArea, polygonCentroid, rotate, scale as sc, sub, wallLength, wallOutline, wallPointAt, wallTangentAt, dist } from '../core/geometry';
import { isJoined, wallSpans } from '../core/wallUtils';
import { formatArea, formatLength } from '../core/units';
import { itemSymbols, type Sym } from '../editor2d/symbols';
import { MEP_KINDS } from '../mep/mep';
import { WALL_FILL_2D } from '../editor2d/layers';
import { isDoor } from '../core/factory';
import { registry } from '../core/registry';
import { downloadBlob, downloadDataUrl, safeName } from './download';
import { useUI } from '../store/uiStore';

// ---------------------------------------------------------------------------
// Vector plan primitives shared by the SVG and PDF exporters (world metres).

interface PlanPrims {
  walls: { pts: Vec2[]; fill: string }[];
  lines: { pts: Vec2[]; color: string; width: number; dash?: boolean }[];
  rooms: { pts: Vec2[]; name: string; area: number; center: Vec2 }[];
  texts: { p: Vec2; text: string; size: number; angle: number; color: string }[];
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
}

function arcPts(c: Vec2, r: number, a0: number, a1: number, n = 16): Vec2[] {
  const out: Vec2[] = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    out.push({ x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r });
  }
  return out;
}

function openingLines(w: Wall, o: Opening): PlanPrims['lines'] {
  const c = wallPointAt(w, o.t);
  const tan = wallTangentAt(w, o.t);
  const nrm = sc(perp(tan), o.flip ? -1 : 1);
  const half = o.width / 2;
  const a = sub(c, sc(tan, half));
  const b = add(c, sc(tan, half));
  const th = w.thickness;
  const out: PlanPrims['lines'] = [];
  if (!isDoor(o.kind)) {
    const n0 = perp(tan);
    out.push({ pts: [add(a, sc(n0, th / 2)), add(b, sc(n0, th / 2))], color: '#334155', width: 0.6 });
    out.push({ pts: [sub(a, sc(n0, th / 2)), sub(b, sc(n0, th / 2))], color: '#334155', width: 0.6 });
    out.push({ pts: [a, b], color: '#0284c7', width: 0.8 });
    return out;
  }
  if (o.kind === 'opening') return out;
  if (o.kind === 'door-sliding') {
    out.push({ pts: [add(a, sc(nrm, th * 0.18)), add(add(c, sc(tan, 0.05)), sc(nrm, th * 0.18))], color: '#334155', width: 1.2 });
    out.push({ pts: [sub(sub(c, sc(tan, 0.05)), sc(nrm, th * 0.18)), sub(b, sc(nrm, th * 0.18))], color: '#334155', width: 1.2 });
    return out;
  }
  const leaves = o.kind === 'door-double' ? 2 : 1;
  const lw = o.width / leaves;
  for (let i = 0; i < leaves; i++) {
    const hinge = i === 0 ? a : b;
    const along = i === 0 ? tan : sc(tan, -1);
    out.push({ pts: [hinge, add(hinge, sc(nrm, lw))], color: '#334155', width: 1 });
    const a0 = Math.atan2(along.y, along.x);
    let a1 = Math.atan2(nrm.y, nrm.x);
    while (a1 - a0 > Math.PI) a1 -= Math.PI * 2;
    while (a1 - a0 < -Math.PI) a1 += Math.PI * 2;
    out.push({ pts: arcPts(hinge, lw, a0, a1), color: '#64748b', width: 0.5, dash: true });
  }
  return out;
}

function symbolLines(syms: Sym[], x: number, y: number, rot: number): Vec2[][] {
  const tf = (p: Vec2) => add(rotate(p, rot), { x, y });
  const out: Vec2[][] = [];
  for (const s of syms) {
    if (s.t === 'rect') out.push([{ x: s.x, y: s.y }, { x: s.x + s.w, y: s.y }, { x: s.x + s.w, y: s.y + s.h }, { x: s.x, y: s.y + s.h }, { x: s.x, y: s.y }].map(tf));
    else if (s.t === 'circle') out.push(arcPts({ x: s.x, y: s.y }, s.r, 0, Math.PI * 2, 20).map(tf));
    else if (s.t === 'ellipse') out.push(arcPts({ x: 0, y: 0 }, 1, 0, Math.PI * 2, 24).map((p) => tf({ x: s.x + p.x * s.rx, y: s.y + p.y * s.ry })));
    else {
      const pts: Vec2[] = [];
      for (let i = 0; i < s.pts.length; i += 2) pts.push({ x: s.pts[i], y: s.pts[i + 1] });
      if (s.closed) pts.push(pts[0]);
      out.push(pts.map(tf));
    }
  }
  return out;
}

export function planPrimitives(p: Project, levelId: string, units: UnitSystem): PlanPrims {
  const prims: PlanPrims = { walls: [], lines: [], rooms: [], texts: [], bounds: { minX: 0, minY: 0, maxX: 1, maxY: 1 } };
  const walls = p.walls.filter((w) => w.levelId === levelId);
  const all: Vec2[] = [];
  for (const r of p.rooms.filter((r) => r.levelId === levelId)) {
    const area = Math.abs(polygonArea(r.points));
    prims.rooms.push({ pts: r.points, name: r.name, area, center: polygonCentroid(r.points) });
    all.push(...r.points);
  }
  const b0 = boundsOf(walls.flatMap((w) => [w.a, w.b]));
  const center = { x: (b0.minX + b0.maxX) / 2, y: (b0.minY + b0.maxY) / 2 };
  for (const w of walls) {
    const spans = wallSpans(w, p.openings, isJoined(p, w, 'a'), isJoined(p, w, 'b'));
    for (const s of spans) {
      if (!s.opening) {
        const pts = wallOutline(w, w.thickness, s.t0, s.t1);
        prims.walls.push({ pts, fill: WALL_FILL_2D[w.material] ?? '#555' });
        all.push(...pts);
      } else prims.lines.push(...openingLines(w, s.opening));
    }
    // dimension
    const L = wallLength(w);
    if (L > 0.3) {
      const n = perp(norm(sub(w.b, w.a)));
      const mid = wallPointAt(w, 0.5);
      const side = (mid.x - center.x) * n.x + (mid.y - center.y) * n.y >= 0 ? 1 : -1;
      const off = side * (w.thickness / 2 + 0.45);
      const a2 = add(w.a, sc(n, off));
      const b2 = add(w.b, sc(n, off));
      prims.lines.push({ pts: [a2, b2], color: '#64748b', width: 0.4 });
      prims.lines.push({ pts: [add(w.a, sc(n, off * 0.3)), add(a2, sc(n, side * 0.08))], color: '#94a3b8', width: 0.3 });
      prims.lines.push({ pts: [add(w.b, sc(n, off * 0.3)), add(b2, sc(n, side * 0.08))], color: '#94a3b8', width: 0.3 });
      let ang = Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x);
      if (ang > Math.PI / 2 + 1e-3 || ang < -Math.PI / 2 - 1e-3) ang += Math.PI;
      prims.texts.push({ p: add(add(a2, sc(sub(b2, a2), 0.5)), sc(n, side * 0.12)), text: formatLength(L, units), size: 0.2, angle: ang, color: '#475569' });
      all.push(a2, b2);
    }
  }
  for (const it of p.items.filter((i) => i.levelId === levelId)) {
    for (const pts of symbolLines(itemSymbols(it), it.x, it.y, it.rotation)) prims.lines.push({ pts, color: '#475569', width: 0.35 });
  }
  for (const r of (p.mep ?? []).filter((x) => x.levelId === levelId)) {
    const k = MEP_KINDS[r.kind];
    prims.lines.push({ pts: r.points, color: k.color, width: 0.6, dash: !!k.dash });
  }
  for (const d of p.dimensions.filter((x) => x.levelId === levelId)) {
    const n = perp(norm(sub(d.b, d.a)));
    const a2 = add(d.a, sc(n, d.offset));
    const b2 = add(d.b, sc(n, d.offset));
    prims.lines.push({ pts: [a2, b2], color: '#be185d', width: 0.5 });
    prims.lines.push({ pts: [d.a, a2], color: '#be185d', width: 0.3 });
    prims.lines.push({ pts: [d.b, b2], color: '#be185d', width: 0.3 });
    let ang = Math.atan2(d.b.y - d.a.y, d.b.x - d.a.x);
    if (ang > Math.PI / 2 + 1e-3 || ang < -Math.PI / 2 - 1e-3) ang += Math.PI;
    prims.texts.push({ p: add(add(a2, sc(sub(b2, a2), 0.5)), sc(n, -0.12)), text: formatLength(dist(d.a, d.b), units), size: 0.2, angle: ang, color: '#be185d' });
  }
  for (const l of p.labels.filter((x) => x.levelId === levelId)) prims.texts.push({ p: { x: l.x, y: l.y + l.size }, text: l.text, size: l.size, angle: 0, color: l.color });
  if (p.site.plot.length >= 2 && levelId === p.levels[0].id) {
    prims.lines.push({ pts: [...p.site.plot, p.site.plot[0]], color: '#16a34a', width: 0.8, dash: true });
    all.push(...p.site.plot);
  }
  prims.bounds = boundsOf(all.length ? all : [{ x: -5, y: -5 }, { x: 5, y: 5 }]);
  return prims;
}

// ---------------------------------------------------------------------------

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export function exportSVG(p: Project, levelId: string, units: UnitSystem) {
  const prims = planPrimitives(p, levelId, units);
  const pad = 1;
  const { minX, minY, maxX, maxY } = prims.bounds;
  const W = maxX - minX + pad * 2;
  const H = maxY - minY + pad * 2;
  const k = 100; // 1 m = 100 user units (cm)
  const X = (v: number) => ((v - minX + pad) * k).toFixed(1);
  const Y = (v: number) => ((v - minY + pad) * k).toFixed(1);
  const pts = (a: Vec2[]) => a.map((q) => `${X(q.x)},${Y(q.y)}`).join(' ');
  const parts: string[] = [];
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${(W * k).toFixed(0)}" height="${(H * k).toFixed(0)}" viewBox="0 0 ${(W * k).toFixed(0)} ${(H * k).toFixed(0)}" font-family="Inter, Arial, sans-serif">`);
  parts.push(`<rect width="100%" height="100%" fill="#ffffff"/>`);
  parts.push('<g id="rooms">');
  for (const r of prims.rooms) parts.push(`<polygon points="${pts(r.pts)}" fill="#f1f5f9" stroke="none"/>`);
  parts.push('</g><g id="walls">');
  for (const w of prims.walls) parts.push(`<polygon points="${pts(w.pts)}" fill="${w.fill}" stroke="#1f2937" stroke-width="1"/>`);
  parts.push('</g><g id="lines" fill="none">');
  for (const l of prims.lines) parts.push(`<polyline points="${pts(l.pts)}" stroke="${l.color}" stroke-width="${(l.width * 2).toFixed(1)}"${l.dash ? ' stroke-dasharray="8 6"' : ''}/>`);
  parts.push('</g><g id="text">');
  for (const r of prims.rooms) {
    parts.push(`<text x="${X(r.center.x)}" y="${Y(r.center.y)}" font-size="28" font-weight="600" text-anchor="middle" fill="#0f172a">${esc(r.name)}</text>`);
    parts.push(`<text x="${X(r.center.x)}" y="${(parseFloat(Y(r.center.y)) + 32).toFixed(1)}" font-size="22" text-anchor="middle" fill="#334155">${esc(formatArea(r.area, units))}</text>`);
  }
  for (const t of prims.texts)
    parts.push(`<text x="${X(t.p.x)}" y="${Y(t.p.y)}" font-size="${(t.size * k).toFixed(1)}" text-anchor="middle" fill="${t.color}" transform="rotate(${((t.angle * 180) / Math.PI).toFixed(2)} ${X(t.p.x)} ${Y(t.p.y)})">${esc(t.text)}</text>`);
  parts.push('</g></svg>');
  downloadBlob(new Blob([parts.join('\n')], { type: 'image/svg+xml' }), `${safeName(p.name)}-plan.svg`);
}

// ---------------------------------------------------------------------------

export function exportPDF(p: Project, levelId: string, units: UnitSystem) {
  const prims = planPrimitives(p, levelId, units);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a3' });
  const pageW = 420;
  const pageH = 297;
  const margin = 15;
  const titleH = 28;
  const { minX, minY, maxX, maxY } = prims.bounds;
  const dw = maxX - minX + 1.5;
  const dh = maxY - minY + 1.5;
  const availW = pageW - margin * 2;
  const availH = pageH - margin * 2 - titleH;
  const scales = [20, 25, 50, 75, 100, 150, 200, 250, 500, 1000];
  const scaleDen = scales.find((s) => (dw * 1000) / s <= availW && (dh * 1000) / s <= availH) ?? 1000;
  const mmPerM = 1000 / scaleDen;
  const ox = margin + (availW - dw * mmPerM) / 2 + 0.75 * mmPerM;
  const oy = margin + (availH - dh * mmPerM) / 2 + 0.75 * mmPerM;
  const X = (v: number) => ox + (v - minX) * mmPerM;
  const Y = (v: number) => oy + (v - minY) * mmPerM;
  const hex = (c: string): [number, number, number] => {
    const n = parseInt(c.replace('#', ''), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };

  doc.setDrawColor(30, 41, 59);
  doc.setLineWidth(0.5);
  doc.rect(8, 8, pageW - 16, pageH - 16);

  const poly = (pts: Vec2[], style: 'F' | 'S' | 'FD') => {
    if (pts.length < 2) return;
    const segs: [number, number][] = [];
    for (let i = 1; i < pts.length; i++) segs.push([(pts[i].x - pts[i - 1].x) * mmPerM, (pts[i].y - pts[i - 1].y) * mmPerM]);
    doc.lines(segs, X(pts[0].x), Y(pts[0].y), [1, 1], style, style !== 'S');
  };

  doc.setFillColor(241, 245, 249);
  for (const r of prims.rooms) poly(r.pts, 'F');
  for (const w of prims.walls) {
    doc.setFillColor(...hex(w.fill));
    doc.setDrawColor(31, 41, 55);
    doc.setLineWidth(0.15);
    poly(w.pts, 'FD');
  }
  for (const l of prims.lines) {
    doc.setDrawColor(...hex(l.color));
    doc.setLineWidth(Math.max(0.08, l.width * 0.25));
    if (l.dash) doc.setLineDashPattern([1.2, 0.8], 0);
    poly(l.pts, 'S');
    if (l.dash) doc.setLineDashPattern([], 0);
  }
  for (const r of prims.rooms) {
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(Math.max(6, Math.min(12, mmPerM * 3.2)));
    doc.text(r.name, X(r.center.x), Y(r.center.y), { align: 'center' });
    doc.setFontSize(Math.max(5, Math.min(9, mmPerM * 2.4)));
    doc.setTextColor(51, 65, 85);
    doc.text(formatArea(r.area, units), X(r.center.x), Y(r.center.y) + Math.max(3, mmPerM * 0.9), { align: 'center' });
  }
  for (const t of prims.texts) {
    doc.setTextColor(...hex(t.color.startsWith('#') ? t.color : '#334155'));
    doc.setFontSize(Math.max(4.5, t.size * mmPerM * 2.83));
    doc.text(t.text, X(t.p.x), Y(t.p.y), { align: 'center', angle: (-t.angle * 180) / Math.PI });
  }

  // title block
  const level = p.levels.find((l) => l.id === levelId);
  const tb = pageH - margin - titleH + 6;
  doc.setDrawColor(30, 41, 59);
  doc.setLineWidth(0.4);
  doc.line(8, tb - 2, pageW - 8, tb - 2);
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(16);
  doc.text(p.name, margin, tb + 7);
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  const total = prims.rooms.reduce((s, r) => s + r.area, 0);
  doc.text(`${level?.name ?? ''}  ·  Total floor area ${formatArea(total, units)}`, margin, tb + 13);
  doc.text(`Scale 1:${scaleDen} @ A3  ·  ${new Date().toLocaleDateString()}  ·  Floor Plan Studio`, margin, tb + 18);
  // scale bar
  const barM = scaleDen <= 50 ? 2 : scaleDen <= 100 ? 5 : scaleDen <= 250 ? 10 : 20;
  const bx = pageW - margin - barM * mmPerM - 10;
  doc.setFillColor(15, 23, 42);
  for (let i = 0; i < 4; i++) {
    if (i % 2 === 0) doc.rect(bx + (i * barM * mmPerM) / 4, tb + 8, (barM * mmPerM) / 4, 2, 'F');
    else doc.rect(bx + (i * barM * mmPerM) / 4, tb + 8, (barM * mmPerM) / 4, 2, 'S');
  }
  doc.setFontSize(8);
  doc.text('0', bx, tb + 14);
  doc.text(formatLength(barM, units), bx + barM * mmPerM, tb + 14, { align: 'right' });
  // north arrow
  const nx = pageW - margin - 4;
  const ny = tb + 9;
  const ang = (-p.site.northAngle * Math.PI) / 180;
  const tip = { x: nx + Math.sin(ang) * 5, y: ny - Math.cos(ang) * 5 };
  doc.setDrawColor(220, 38, 38);
  doc.setLineWidth(0.6);
  doc.line(nx, ny, tip.x, tip.y);
  doc.setTextColor(220, 38, 38);
  doc.text('N', tip.x, tip.y - 1, { align: 'center' });
  doc.save(`${safeName(p.name)}-blueprint.pdf`);
}

// ---------------------------------------------------------------------------

export function exportPNG2D(name: string) {
  const st = registry.stage2d;
  if (!st) return useUI.getState().notify('Open the 2D view to export a PNG of the plan');
  downloadDataUrl(st.toDataURL({ pixelRatio: 3 }), `${safeName(name)}-plan.png`);
}

export function exportPNG3D(name: string) {
  const { gl, scene, camera } = registry;
  if (!gl || !scene || !camera) return useUI.getState().notify('Open the 3D view to take a snapshot');
  const prev = gl.getPixelRatio();
  gl.setPixelRatio(Math.min(3, prev * 2));
  gl.render(scene, camera);
  const url = gl.domElement.toDataURL('image/png');
  gl.setPixelRatio(prev);
  gl.render(scene, camera);
  downloadDataUrl(url, `${safeName(name)}-3d.png`);
}

function exportableClone(): THREE.Object3D | null {
  const root = registry.exportRoot;
  if (!root) return null;
  const clone = root.clone(true);
  // OBJ cannot store instancing: expand instanced plants into plain meshes
  const replace: [THREE.InstancedMesh, THREE.Group][] = [];
  clone.traverse((o) => {
    const im = o as THREE.InstancedMesh;
    if (im.isInstancedMesh) {
      const g = new THREE.Group();
      const m = new THREE.Matrix4();
      for (let i = 0; i < im.count; i++) {
        im.getMatrixAt(i, m);
        const mesh = new THREE.Mesh(im.geometry, im.material);
        mesh.applyMatrix4(m);
        g.add(mesh);
      }
      replace.push([im, g]);
    }
  });
  for (const [im, g] of replace) {
    im.parent?.add(g);
    im.removeFromParent();
  }
  clone.traverse((o) => {
    if ((o as THREE.Light).isLight) o.visible = false;
  });
  return clone;
}

export function exportOBJ(name: string) {
  const obj = exportableClone();
  if (!obj) return useUI.getState().notify('Open the 3D view first');
  const text = new OBJExporter().parse(obj);
  downloadBlob(new Blob([text], { type: 'text/plain' }), `${safeName(name)}.obj`);
}

export function exportGLB(name: string) {
  const root = registry.exportRoot;
  if (!root) return useUI.getState().notify('Open the 3D view first');
  new GLTFExporter().parse(
    root,
    (res) => {
      downloadBlob(new Blob([res as ArrayBuffer], { type: 'model/gltf-binary' }), `${safeName(name)}.glb`);
    },
    (err) => useUI.getState().notify(`GLB export failed: ${String(err)}`),
    { binary: true, onlyVisible: true },
  );
}

// ---------------------------------------------------------------------------

let recorder: MediaRecorder | null = null;
let chunks: Blob[] = [];

export function pickVideoMime(): string {
  const candidates = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  return candidates.find((c) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c)) ?? 'video/webm';
}

export function startRecording(name: string) {
  const gl = registry.gl;
  if (!gl) return useUI.getState().notify('Open the 3D view to record a walkthrough');
  if (typeof MediaRecorder === 'undefined') return useUI.getState().notify('Video recording is not supported in this browser');
  const stream = gl.domElement.captureStream(30);
  const mime = pickVideoMime();
  chunks = [];
  recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8_000_000 });
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  recorder.onstop = () => {
    const ext = mime.includes('mp4') ? 'mp4' : 'webm';
    downloadBlob(new Blob(chunks, { type: mime.split(';')[0] }), `${safeName(name)}-walkthrough.${ext}`);
    stream.getTracks().forEach((t) => t.stop());
    recorder = null;
  };
  recorder.start(250);
  useUI.getState().set({ recording: true });
  useUI.getState().notify(useUI.getState().cameraMode === 'orbit' ? 'Recording an orbit fly-around… press Stop when done' : 'Recording your walkthrough… press Stop when done');
}

export function stopRecording() {
  recorder?.stop();
  useUI.getState().set({ recording: false });
}
