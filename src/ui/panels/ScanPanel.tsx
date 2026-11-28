import { useEffect, useMemo, useRef, useState } from 'react';
import { ImageUp, Ruler, ScanLine, Wand2, Check } from 'lucide-react';
import { useSettings, useUI } from '../../store/uiStore';
import { mutate } from '../../store/projectStore';
import { activeLevelId } from '../../store/actions';
import { Button, Field, LengthInput, Section, Segmented, Toggle } from '../common';
import { DEFAULT_TRACE, loadImage, maskToImageData, preprocess, traceWalls, type Processed, type Segment, type TraceParams } from '../../scan/tracer';
import { formatLength, parseLength } from '../../core/units';
import { makeWall } from '../../core/factory';
import { registry } from '../../core/registry';

type PreviewMode = 'original' | 'gray' | 'mask';

export default function ScanPanel() {
  const overlay = useUI((s) => s.overlay);
  const set = useUI((s) => s.set);
  const notify = useUI((s) => s.notify);
  const units = useSettings((s) => s.units);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [params, setParams] = useState<TraceParams>(DEFAULT_TRACE);
  const [pre, setPre] = useState<Processed | null>(null);
  const [segs, setSegs] = useState<Segment[]>([]);
  const [mode, setMode] = useState<PreviewMode>('original');
  const [calib, setCalib] = useState<{ pts: { x: number; y: number }[]; active: boolean; text: string }>({ pts: [], active: false, text: '' });
  const [busy, setBusy] = useState(false);
  const [replace, setReplace] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const PREVIEW_W = 296;

  // restore the image when the panel re-mounts
  useEffect(() => {
    if (overlay?.dataUrl && !img) loadImage(overlay.dataUrl).then(setImg);
  }, [overlay?.dataUrl, img]);

  const dispScale = img ? PREVIEW_W / img.naturalWidth : 1;
  const mPerPx = overlay?.scale ?? 0.02;

  // wall-size limits are entered in real units and converted to processed pixels
  const [limits, setLimits] = useState({ minLen: 0.6, minTh: 0.08, maxTh: 0.45 });
  const effective = useMemo<TraceParams>(() => {
    if (!img) return params;
    const factor = Math.max(1, Math.max(img.naturalWidth, img.naturalHeight) / 1100);
    const toPx = (m: number) => m / mPerPx / factor;
    return { ...params, minLength: Math.max(8, toPx(limits.minLen)), minThickness: Math.max(2, Math.round(toPx(limits.minTh))), maxThickness: Math.max(4, Math.round(toPx(limits.maxTh))) };
  }, [params, limits, img, mPerPx]);

  useEffect(() => {
    if (!img) return;
    const t = window.setTimeout(() => setPre(preprocess(img, effective)), 60);
    return () => window.clearTimeout(t);
  }, [img, effective]);

  // draw preview
  useEffect(() => {
    const c = canvas.current;
    if (!c || !img) return;
    const H = Math.round(img.naturalHeight * dispScale);
    c.width = PREVIEW_W;
    c.height = H;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, c.width, H);
    if (mode === 'original' || !pre) ctx.drawImage(img, 0, 0, PREVIEW_W, H);
    else {
      const tmp = document.createElement('canvas');
      tmp.width = pre.w;
      tmp.height = pre.h;
      tmp.getContext('2d')!.putImageData(maskToImageData(pre, mode), 0, 0);
      ctx.drawImage(tmp, 0, 0, PREVIEW_W, H);
    }
    ctx.lineCap = 'round';
    for (const s of segs) {
      ctx.strokeStyle = 'rgba(239,68,68,0.85)';
      ctx.lineWidth = Math.max(2, s.thickness * dispScale);
      ctx.beginPath();
      ctx.moveTo(s.x0 * dispScale, s.y0 * dispScale);
      ctx.lineTo(s.x1 * dispScale, s.y1 * dispScale);
      ctx.stroke();
    }
    if (calib.pts.length) {
      ctx.strokeStyle = '#f59e0b';
      ctx.fillStyle = '#f59e0b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      calib.pts.forEach((p, i) => (i ? ctx.lineTo(p.x * dispScale, p.y * dispScale) : ctx.moveTo(p.x * dispScale, p.y * dispScale)));
      ctx.stroke();
      calib.pts.forEach((p) => {
        ctx.beginPath();
        ctx.arc(p.x * dispScale, p.y * dispScale, 4, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  }, [img, pre, segs, mode, calib.pts, dispScale]);

  const onUpload = async (f: File | undefined) => {
    if (!f) return;
    const url = await new Promise<string>((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result as string);
      r.readAsDataURL(f);
    });
    const image = await loadImage(url);
    setImg(image);
    setSegs([]);
    // assume a typical plan width of ~15 m until calibrated
    const scale = 15 / image.naturalWidth;
    set({ overlay: { dataUrl: url, widthPx: image.naturalWidth, heightPx: image.naturalHeight, scale, x: 0, y: 0, opacity: 0.5, visible: true } });
    window.setTimeout(() => registry.fit2d?.(), 50);
    notify('Image loaded — calibrate the scale with a known dimension for accurate walls');
  };

  const onCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!calib.active) return;
    const r = (e.target as HTMLCanvasElement).getBoundingClientRect();
    const p = { x: (e.clientX - r.left) / dispScale, y: (e.clientY - r.top) / dispScale };
    setCalib((c) => ({ ...c, pts: c.pts.length >= 2 ? [p] : [...c.pts, p] }));
  };

  const applyCalibration = () => {
    if (calib.pts.length < 2 || !overlay) return;
    const real = parseLength(calib.text, units, 'large');
    if (!real || real <= 0) return notify('Enter the real length of the line, e.g. 12.6 or 3.8m');
    const px = Math.hypot(calib.pts[1].x - calib.pts[0].x, calib.pts[1].y - calib.pts[0].y);
    set({ overlay: { ...overlay, scale: real / px } });
    setCalib({ pts: [], active: false, text: '' });
    window.setTimeout(() => registry.fit2d?.(), 50);
    notify(`Scale set: 1 px = ${((real / px) * 100).toFixed(2)} cm`);
  };

  const detect = () => {
    if (!img) return;
    setBusy(true);
    window.setTimeout(() => {
      const p = pre ?? preprocess(img, effective);
      const found = traceWalls(p, effective);
      setSegs(found);
      setBusy(false);
      notify(found.length ? `Detected ${found.length} wall segments` : 'No walls found — try adjusting the threshold or wall sizes');
    }, 30);
  };

  const applyWalls = () => {
    if (!overlay || !segs.length) return;
    const lvl = activeLevelId();
    const s = overlay.scale;
    mutate((p) => {
      if (replace) {
        const ids = new Set(p.walls.filter((w) => w.levelId === lvl).map((w) => w.id));
        p.walls = p.walls.filter((w) => !ids.has(w.id));
        p.openings = p.openings.filter((o) => !ids.has(o.wallId));
      }
      for (const g of segs) {
        const th = Math.min(0.45, Math.max(0.08, Math.round(g.thickness * s * 100) / 100));
        p.walls.push(makeWall(lvl, { x: overlay.x + g.x0 * s, y: overlay.y + g.y0 * s }, { x: overlay.x + g.x1 * s, y: overlay.y + g.y1 * s }, { thickness: th }));
      }
    });
    notify(`Added ${segs.length} walls — fine-tune them over the overlay`);
    set({ view: useUI.getState().view === '3d' ? 'split' : useUI.getState().view });
  };

  return (
    <div>
      <Section title="1 · Upload plan image">
        <label className="flex cursor-pointer flex-col items-center gap-1 rounded-xl border-2 border-dashed border-slate-300 px-3 py-4 text-center text-xs text-slate-500 hover:border-cyan-500 dark:border-slate-600">
          <ImageUp size={20} />
          Photo, scan or hand sketch (PNG / JPG)
          <input type="file" accept="image/*" className="hidden" onChange={(e) => onUpload(e.target.files?.[0])} />
        </label>
      </Section>

      {img && overlay && (
        <>
          <Section title="Preview" right={<Segmented small value={mode} onChange={setMode} options={[{ value: 'original', label: 'Photo' }, { value: 'gray', label: 'Gray' }, { value: 'mask', label: 'Walls' }]} />}>
            <canvas ref={canvas} onClick={onCanvasClick} className={`w-full rounded-lg border border-slate-200 dark:border-slate-700 ${calib.active ? 'cursor-crosshair' : ''}`} />
            <p className="mt-1 text-[11px] text-slate-500">
              1 px = {(overlay.scale * 100).toFixed(2)} cm · image ≈ {formatLength(overlay.widthPx * overlay.scale, units)} wide
            </p>
          </Section>

          <Section title="2 · Calibrate with a ruler line">
            {!calib.active ? (
              <Button className="w-full" onClick={() => setCalib({ pts: [], active: true, text: '' })}>
                <Ruler size={14} /> Draw a line of known length
              </Button>
            ) : (
              <div className="space-y-2">
                <p className="text-[11px] text-slate-500">{calib.pts.length < 2 ? 'Click both ends of a known dimension on the preview.' : 'Now type its real length:'}</p>
                {calib.pts.length === 2 && (
                  <Field label="Real length">
                    <input
                      autoFocus
                      value={calib.text}
                      placeholder="e.g. 12.6 (12′ 6″) or 3.8m"
                      onChange={(e) => setCalib((c) => ({ ...c, text: e.target.value }))}
                      onKeyDown={(e) => {
                        e.stopPropagation();
                        if (e.key === 'Enter') applyCalibration();
                      }}
                      className="w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-sm outline-none focus:border-cyan-500 dark:border-slate-600 dark:bg-slate-900"
                    />
                  </Field>
                )}
                <div className="flex gap-2">
                  <Button variant="primary" className="flex-1" disabled={calib.pts.length < 2} onClick={applyCalibration}>
                    <Check size={14} /> Set scale
                  </Button>
                  <Button onClick={() => setCalib({ pts: [], active: false, text: '' })}>Cancel</Button>
                </div>
              </div>
            )}
          </Section>

          <Section title="3 · Detect walls">
            <Field label={`Threshold: ${params.threshold === null ? `auto (${pre?.threshold ?? '…'})` : params.threshold}`}>
              <input type="range" min={0} max={255} value={params.threshold ?? pre?.threshold ?? 128} onChange={(e) => setParams({ ...params, threshold: parseInt(e.target.value, 10) })} className="w-full accent-cyan-600" />
            </Field>
            <div className="mb-1 flex justify-end">
              <button className="text-[11px] text-cyan-700 hover:underline dark:text-cyan-400" onClick={() => setParams({ ...params, threshold: null })}>
                Auto threshold
              </button>
            </div>
            <Field label={`Contrast: ${params.contrast.toFixed(1)}×`}>
              <input type="range" min={0.5} max={3} step={0.1} value={params.contrast} onChange={(e) => setParams({ ...params, contrast: parseFloat(e.target.value) })} className="w-full accent-cyan-600" />
            </Field>
            <div className="mt-2 grid grid-cols-3 gap-2">
              <LengthInput label="Min length" value={limits.minLen} onChange={(v) => setLimits({ ...limits, minLen: v })} />
              <LengthInput label="Min thick" hint="small" value={limits.minTh} onChange={(v) => setLimits({ ...limits, minTh: v })} />
              <LengthInput label="Max thick" hint="small" value={limits.maxTh} onChange={(v) => setLimits({ ...limits, maxTh: v })} />
            </div>
            <Toggle label="Detect diagonal walls (Hough)" checked={params.diagonal} onChange={(v) => setParams({ ...params, diagonal: v })} />
            <Toggle label="Light lines on dark background" checked={params.invert} onChange={(v) => setParams({ ...params, invert: v })} />
            <Button variant="primary" className="mt-2 w-full" onClick={detect} disabled={busy}>
              <Wand2 size={14} /> {busy ? 'Detecting…' : 'Auto-trace walls'}
            </Button>
            {segs.length > 0 && (
              <div className="mt-2 space-y-2 rounded-lg bg-emerald-50 p-2 text-xs text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
                <div>{segs.length} walls found (red in the preview).</div>
                <Toggle label="Replace walls on this level" checked={replace} onChange={setReplace} />
                <Button variant="primary" className="w-full" onClick={applyWalls}>
                  <ScanLine size={14} /> Add walls to plan
                </Button>
              </div>
            )}
          </Section>

          <Section title="Overlay in 2D">
            <Toggle label="Show image under the plan" checked={overlay.visible} onChange={(v) => set({ overlay: { ...overlay, visible: v } })} />
            <Field label={`Opacity ${(overlay.opacity * 100).toFixed(0)}%`}>
              <input type="range" min={0.05} max={1} step={0.05} value={overlay.opacity} onChange={(e) => set({ overlay: { ...overlay, opacity: parseFloat(e.target.value) } })} className="w-full accent-cyan-600" />
            </Field>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <LengthInput label="Offset X" min={-1e6} value={overlay.x} onChange={(v) => set({ overlay: { ...overlay, x: v } })} />
              <LengthInput label="Offset Y" min={-1e6} value={overlay.y} onChange={(v) => set({ overlay: { ...overlay, y: v } })} />
            </div>
            <Button variant="danger" className="mt-2 w-full" onClick={() => (set({ overlay: null }), setImg(null), setSegs([]))}>
              Remove image
            </Button>
          </Section>
        </>
      )}
    </div>
  );
}
