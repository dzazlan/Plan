import { useState } from 'react';
import { Box, FileCode2, FileImage, FileText, Film, Image as ImageIcon, LayoutTemplate, Sparkles } from 'lucide-react';
import { Modal, Button, Field, Segmented, Toggle, LengthInput, NumberInput } from './common';
import { useSettings, useUI } from '../store/uiStore';
import { useProject } from '../store/projectStore';
import { TEMPLATES,plotIdeas,plotHouse } from '../templates/templates';
import { emptyProject } from '../core/factory';
import { exportGLB, exportOBJ, exportPDF, exportPNG2D, exportPNG3D, exportSVG, pickVideoMime, startRecording, stopRecording } from '../io/exporters';
import { useActiveLevelId } from '../store/actions';
import { registry } from '../core/registry';

const SHORTCUTS: [string, string][] = [
  ['V / Esc', 'Select tool / cancel'],
  ['W', 'Draw walls'],
  ['C', 'Curved wall'],
  ['R', 'Rectangle room'],
  ['F', 'Room / floor polygon'],
  ['D', 'Dimension line'],
  ['T', 'Text note'],
  ['M', 'Measure tape'],
  ['H or Space-drag', 'Pan'],
  ['Scroll', 'Zoom'],
  ['Shift (drawing)', 'Lock to 15° angles'],
  ['Alt (drawing/dragging)', 'Disable snapping'],
  ['Digits while drawing', 'Exact length, e.g. 12.6 = 12′ 6″, 3.5m, 30cm, 10@90'],
  ['Enter / double-click', 'Finish wall chain or room'],
  ['Backspace (drawing)', 'Remove last point'],
  ['Delete', 'Delete selection'],
  ['Ctrl/⌘ + D', 'Duplicate'],
  ['Q / E', 'Rotate item 15°'],
  ['Arrow keys', 'Nudge selection (Shift = 10×)'],
  ['Ctrl/⌘ + Z / Y', 'Undo / redo'],
  ['Ctrl/⌘ + S', 'Save project file'],
  ['1 / 2 / 3 / 4', '2D / Split / 3D / Map view'],
  ['WASD + drag (walk)', 'First-person walkthrough'],
  ['?', 'This cheat sheet'],
];

export function HelpModal() {
  const set = useUI((s) => s.set);
  return (
    <Modal title="Keyboard shortcuts & tips" onClose={() => set({ showHelp: false })} wide>
      <div className="grid gap-x-8 gap-y-1 text-sm sm:grid-cols-2">
        {SHORTCUTS.map(([k, d]) => (
          <div key={k} className="flex items-baseline justify-between gap-3 border-b border-slate-100 py-1 dark:border-slate-800">
            <span className="text-slate-600 dark:text-slate-300">{d}</span>
            <kbd className="shrink-0 rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200">{k}</kbd>
          </div>
        ))}
      </div>
      <div className="mt-4 rounded-xl bg-cyan-50 p-3 text-sm text-cyan-900 dark:bg-cyan-950 dark:text-cyan-100">
        <b>Units:</b> lengths of 1 ft and over show as feet + inches (12′ 6″); anything shorter shows in cm (wall thickness, gaps). Type <b>12.6</b> for 12′ 6″, or add a unit: <b>3.8m</b>, <b>15cm</b>, <b>6"</b>. Switch to pure metric or imperial in Settings.
      </div>
    </Modal>
  );
}

export function SettingsModal() {
  const s = useSettings();
  const set = useUI((x) => x.set);
  const [key, setKey] = useState(s.googleKey);
  return (
    <Modal title="Settings" onClose={() => set({ showSettings: false })}>
      <div className="space-y-4">
        <Field label="Measurement units">
          <Segmented
            value={s.units}
            onChange={(v) => s.update({ units: v })}
            options={[
              { value: 'hybrid', label: 'Smart hybrid (ft.in + cm)' },
              { value: 'metric', label: 'Metric (m / cm)' },
              { value: 'imperial', label: 'Imperial (ft / in)' },
            ]}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Currency">
            <Segmented value={s.currency} onChange={(v) => s.update({ currency: v })} options={[{ value: 'MVR', label: 'MVR (Rufiyaa)' }, { value: 'USD', label: 'USD' }]} />
          </Field>
          <NumberInput label="MVR per 1 USD" step={0.01} min={1} value={s.usdRate} onChange={(v) => s.update({ usdRate: v })} />
        </div>
        <Field label="Theme">
          <Segmented value={s.theme} onChange={(v) => s.update({ theme: v })} options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <LengthInput label="Grid size" hint="small" value={s.gridSize} onChange={(v) => s.update({ gridSize: Math.max(0.01, v) })} />
          <LengthInput label="Default wall thickness" hint="small" value={s.defaultWallThickness} onChange={(v) => s.update({ defaultWallThickness: Math.max(0.03, v) })} />
        </div>
        <div>
          <Toggle label="Soft shadows in 3D" checked={s.shadows} onChange={(v) => s.update({ shadows: v })} />
          <Toggle label="Snap to grid" checked={s.snapGrid} onChange={(v) => s.update({ snapGrid: v })} />
          <Toggle label="Angle snapping" checked={s.snapAngle} onChange={(v) => s.update({ snapAngle: v })} />
        </div>
        <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          <div className="mb-2 text-sm font-semibold text-slate-800 dark:text-white">Satellite imagery</div>
          <Segmented value={s.mapProvider} onChange={(v) => s.update({ mapProvider: v })} options={[{ value: 'esri', label: 'Esri World Imagery (no key)' }, { value: 'google', label: 'Google satellite' }]} />
          <div className="mt-2 flex gap-2">
            <input
              type="password"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              onKeyDown={(e) => e.stopPropagation()}
              placeholder="Google Maps Platform API key (Map Tiles API)"
              className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-sm dark:border-slate-600 dark:bg-slate-900"
            />
            <Button onClick={() => s.update({ googleKey: key.trim(), mapProvider: key.trim() ? 'google' : s.mapProvider })}>Save</Button>
          </div>
          <p className="mt-1 text-[11px] text-slate-500">The key is stored only in this browser&apos;s localStorage and sent only to Google&apos;s tile servers. Restrict it to your site&apos;s domain in Google Cloud.</p>
        </div>
      </div>
    </Modal>
  );
}

export function TemplatesModal() {
  const [width, W] = useState('30'),
    [depth, D] = useState('50');
  const valid = +width >= 20 && +depth >= 30 && +width <= 500 && +depth <= 500;
  const matches = plotIdeas
    .map((idea, index) => ({ ...idea, index }))
    .filter((t) => t.width <= +width && t.depth <= +depth)
    .reverse();
  const set = useUI((s) => s.set);
  const load = useProject((s) => s.load);
  const choose = (build: () => ReturnType<typeof emptyProject>) => {
    const current = useProject.getState().project;
    if (
      (current.walls.length ||
        current.items.length ||
        current.rooms.length ||
        current.site.plot.length ||
        current.plants.length) &&
      !window.confirm('Replace the current project and clear undo history? Save a copy first if needed.')
    )
      return;
    const p = build();
    load(p);
    set({ showTemplates: false, selection: null, activeLevelId: p.levels[0].id });
    window.setTimeout(() => registry.fit2d?.(), 60);
  };
  return (
    <Modal title="Start a new plan" onClose={() => set({ showTemplates: false })} wide>
      <div className="lagoon mb-4">
        <small>ISLAND HOMES</small>
        <h2>Find a layout for your land</h2>
        <p>
          Enter the street frontage and depth in feet. Select a layout to load a new furnished plan on your
          rectangle.
        </p>
        <div className="flex gap-3 mt-3">
          {[width, depth].map((v, i) => (
            <label key={i} className="text-xs">
              {i ? 'Depth' : 'Frontage'} (ft)
              <input
                className="block rounded-lg text-slate-900 bg-white mt-1 p-2 w-24"
                type="number"
                step="any"
                min={i ? 30 : 20}
                max={500}
                value={v}
                onChange={(e) => (i ? D : W)(e.target.value)}
              />
            </label>
          ))}
        </div>
        {plotIdeas.map((t) => (
          <button
            key={t.name}
            className="mr-1"
            onClick={() => {
              W(String(t.width));
              D(String(t.depth));
            }}
          >
            {t.width} × {t.depth}
          </button>
        ))}
      </div>
      <p className="mb-3 text-xs">
        {valid
          ? (+width * +depth).toLocaleString() +
            ' sq ft · ' +
            matches.length +
            ' layouts fit. Sample boundaries and setbacks only. Check access and local rules. Click a card to replace the current project.'
          : 'Enter 20–500 ft frontage and 30–500 ft depth.'}
      </p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 mb-5">
        {valid &&
          matches.map((t) => {
            const plan = plotHouse(t.index, +width, +depth);
            const start = plan.site.plot[0];
            return (
              <button
                key={t.name}
                className="text-left rounded-xl border border-slate-300 dark:border-slate-700 p-3 hover:border-teal-500"
                onClick={() => choose(() => plan)}
              >
                <svg
                  className="w-full h-28 rounded-lg bg-teal-50 mb-2"
                  viewBox={[start.x, start.y, +width * 0.3048, +depth * 0.3048].join(' ')}
                >
                  <polygon fill="#bde6ce" points={plan.site.plot.map((p) => p.x + ',' + p.y).join(' ')} />
                  {plan.rooms.map((r) => (
                    <polygon
                      key={r.id}
                      points={r.points.map((p) => p.x + ',' + p.y).join(' ')}
                      fill={r.name === 'Bath' ? '#9fd5ee' : r.floorColor}
                      stroke="#244849"
                      strokeWidth=".085"
                    />
                  ))}
                </svg>
                {plan.items
                  .filter((it) => it.elevation < 1)
                  .map((it) => (
                    <rect
                      key={it.id}
                      x={it.x - it.width / 2}
                      y={it.y - it.depth / 2}
                      width={it.width}
                      height={it.depth}
                      transform={'rotate(' + (it.rotation * 180) / Math.PI + ' ' + it.x + ' ' + it.y + ')'}
                      fill={it.color}
                      stroke="#374a47"
                      strokeWidth=".035"
                    />
                  ))}
                <b>{t.name}</b>
                <div className="text-xs my-1">
                  {plan.rooms.filter((r) => r.name.startsWith('Bedroom')).length} bedrooms · From {t.width} ×{' '}
                  {t.depth} ft
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-300">{t.idea}</div>
              </button>
            );
          })}
      </div>
      <h3 className="font-semibold mb-2">Other starting points</h3>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <button
          onClick={() => choose(() => emptyProject())}
          className="flex flex-col items-start gap-2 rounded-2xl border-2 border-dashed border-slate-300 p-4 text-left transition hover:border-cyan-500 hover:bg-cyan-50/50 dark:border-slate-600 dark:hover:bg-cyan-950/40"
        >
          <LayoutTemplate className="text-slate-400" />
          <div className="font-semibold text-slate-800 dark:text-white">Blank plan</div>
          <div className="text-xs text-slate-500">
            Start from scratch, trace a photo, or draw your plot on the map.
          </div>
        </button>
        {TEMPLATES.map((t) => (
          <button
            key={t.id}
            onClick={() => choose(t.build)}
            className="flex flex-col items-start gap-2 rounded-2xl border border-slate-200 p-4 text-left transition hover:border-cyan-500 hover:shadow-md dark:border-slate-700"
          >
            <Sparkles className="text-cyan-600" />
            <div className="font-semibold text-slate-800 dark:text-white">{t.name}</div>
            <div className="text-xs text-slate-500">{t.desc}</div>
          </button>
        ))}
      </div>
      <p className="mt-3 text-xs text-slate-500">
        Loading a template replaces the current plan and clears undo history, so save your work first (Ctrl+S).
      </p>
    </Modal>
  );
}

export function ExportModal() {
  const set = useUI((s) => s.set);
  const project = useProject((s) => s.project);
  const units = useSettings((s) => s.units);
  const levelId = useActiveLevelId();
  const recording = useUI((s) => s.recording);
  const view = useUI((s) => s.view);
  const need3d = () => {
    if (view === '2d' || view === 'map') set({ view: 'split' });
  };
  const need2d = () => {
    if (view === '3d' || view === 'map') set({ view: 'split' });
  };
  const mime = pickVideoMime();
  const Row = ({ icon, title, desc, action }: { icon: React.ReactNode; title: string; desc: string; action: () => void }) => (
    <button onClick={action} className="flex w-full items-center gap-3 rounded-xl border border-slate-200 p-3 text-left transition hover:border-cyan-500 hover:bg-cyan-50/40 dark:border-slate-700 dark:hover:bg-cyan-950/30">
      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">{icon}</div>
      <div>
        <div className="text-sm font-semibold text-slate-800 dark:text-white">{title}</div>
        <div className="text-xs text-slate-500">{desc}</div>
      </div>
    </button>
  );
  const level = project.levels.find((l) => l.id === levelId);
  return (
    <Modal title="Export" onClose={() => set({ showExport: false })} wide>
      <div className="grid gap-2 sm:grid-cols-2">
        <Row icon={<FileText />} title="PDF blueprint" desc={`Scaled A3 drawing of ${level?.name} with dimensions, areas & title block`} action={() => exportPDF(project, levelId, units)} />
        <Row icon={<FileCode2 />} title="SVG vector plan" desc="Editable vector drawing (1 unit = 1 cm)" action={() => exportSVG(project, levelId, units)} />
        <Row
          icon={<FileImage />}
          title="PNG plan (high-res)"
          desc="3× resolution snapshot of the 2D editor"
          action={() => {
            need2d();
            window.setTimeout(() => exportPNG2D(project.name), 150);
          }}
        />
        <Row
          icon={<ImageIcon />}
          title="PNG 3D render"
          desc="High-resolution snapshot of the current 3D camera"
          action={() => {
            need3d();
            window.setTimeout(() => exportPNG3D(project.name), 400);
          }}
        />
        <Row
          icon={<Box />}
          title="GLB 3D model"
          desc="Binary glTF with materials, for Blender, SketchUp, AR viewers"
          action={() => {
            need3d();
            window.setTimeout(() => exportGLB(project.name), 400);
          }}
        />
        <Row
          icon={<Box />}
          title="OBJ 3D model"
          desc="Universal mesh format (geometry only)"
          action={() => {
            need3d();
            window.setTimeout(() => exportOBJ(project.name), 400);
          }}
        />
      </div>
      <div className="mt-4 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
        <div className="flex items-center gap-3">
          <Film className="text-rose-500" />
          <div className="flex-1">
            <div className="text-sm font-semibold text-slate-800 dark:text-white">3D walkthrough video</div>
            <div className="text-xs text-slate-500">
              Records the 3D view as {mime.includes('mp4') ? 'MP4' : 'WebM'}. In orbit mode the camera flies around automatically; in walk mode it records your path.
            </div>
          </div>
          {!recording ? (
            <Button
              variant="primary"
              onClick={() => {
                need3d();
                set({ showExport: false });
                window.setTimeout(() => startRecording(project.name), 400);
              }}
            >
              Record
            </Button>
          ) : (
            <Button variant="danger" onClick={stopRecording}>
              Stop
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}
