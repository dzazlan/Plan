import { Copy, FlipHorizontal, RotateCw, Trash2, X } from 'lucide-react';
import { useProject, mutate } from '../store/projectStore';
import { useSettings, useUI } from '../store/uiStore';
import { deleteSelection, duplicateSelection, moveJoinedEndpoint } from '../store/actions';
import type { FloorMaterialId, OpeningKind, PlantSpecies, Project, TerrainKind, WallMaterialId } from '../core/types';
import { FLOOR_MATERIALS, TERRAIN_KINDS, WALL_MATERIALS, COLOR_SWATCHES } from '../core/materials';
import { OPENING_DEFAULTS } from '../core/factory';
import { PLANTS, PLANTS_BY_ID, catalogEntry } from '../core/catalog';
import { dist, polygonArea, polygonPerimeter, wallLength, norm, sub, add, scale as sc } from '../core/geometry';
import { formatArea, formatLength } from '../core/units';
import { ColorInput, Field, LengthInput, NumberInput, Select, TextInput, Toggle } from './common';

function Swatches({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <div className="grid grid-cols-12 gap-1">
      {COLOR_SWATCHES.map((c) => (
        <button key={c} onClick={() => onChange(c)} title={c} className={`h-4 w-4 rounded-sm border ${value === c ? 'ring-2 ring-cyan-500' : 'border-black/10'}`} style={{ background: c }} />
      ))}
    </div>
  );
}

type Draft = Project;

export default function Inspector() {
  const sel = useUI((s) => s.selection);
  const select = useUI((s) => s.select);
  const project = useProject((s) => s.project);
  const units = useSettings((s) => s.units);
  if (!sel) return null;

  const edit = (fn: (p: Draft) => void) => mutate(fn);
  let title = '';
  let body: React.ReactNode = null;

  if (sel.kind === 'wall') {
    const w = project.walls.find((x) => x.id === sel.id);
    if (!w) return null;
    const upd = (fn: (x: NonNullable<typeof w>) => void) =>
      edit((p) => {
        const x = p.walls.find((y) => y.id === w.id);
        if (x) fn(x);
      });
    const L = wallLength(w);
    title = w.bulge ? 'Curved wall' : 'Wall';
    body = (
      <>
        <div className="grid grid-cols-2 gap-2">
          <LengthInput
            label={w.bulge ? 'Chord length' : 'Length'}
            value={dist(w.a, w.b)}
            onChange={(v) =>
              edit((p) => {
                const x = p.walls.find((y) => y.id === w.id);
                if (!x || v <= 0) return;
                const nb = add(x.a, sc(norm(sub(x.b, x.a)), v));
                moveJoinedEndpoint(p, x.levelId, x.b, nb);
                x.b = nb;
              })
            }
          />
          <LengthInput label="Thickness" hint="small" value={w.thickness} onChange={(v) => upd((x) => (x.thickness = Math.max(0.02, v)))} />
          <LengthInput label="Height (start)" value={w.height} onChange={(v) => upd((x) => (x.height = Math.max(0.1, v)))} />
          <LengthInput label="Height (end)" value={w.heightEnd} onChange={(v) => upd((x) => (x.heightEnd = Math.max(0.1, v)))} />
          <LengthInput label="Curve (bulge)" hint="large" min={-1000} value={w.bulge} onChange={(v) => upd((x) => (x.bulge = v))} />
          <Field label="Arc length">
            <div className="py-1 text-sm text-slate-600 dark:text-slate-300">{formatLength(L, units)}</div>
          </Field>
        </div>
        <Select<WallMaterialId>
          label="Material"
          value={w.material}
          options={(Object.keys(WALL_MATERIALS) as WallMaterialId[]).map((m) => ({ value: m, label: WALL_MATERIALS[m].name }))}
          onChange={(m) =>
            upd((x) => {
              x.material = m;
              x.color = WALL_MATERIALS[m].color;
            })
          }
        />
        <ColorInput label="Finish colour" value={w.color} onChange={(c) => upd((x) => (x.color = c))} />
        <Swatches value={w.color} onChange={(c) => upd((x) => (x.color = c))} />
        <p className="text-[11px] text-slate-500">Different start/end heights make a sloping wall. Drag the diamond handle in 2D to curve it.</p>
      </>
    );
  } else if (sel.kind === 'opening') {
    const o = project.openings.find((x) => x.id === sel.id);
    const w = o && project.walls.find((x) => x.id === o.wallId);
    if (!o || !w) return null;
    const L = wallLength(w);
    const upd = (fn: (x: NonNullable<typeof o>) => void) =>
      edit((p) => {
        const x = p.openings.find((y) => y.id === o.id);
        if (x) fn(x);
      });
    title = OPENING_DEFAULTS[o.kind].name;
    body = (
      <>
        <Select<OpeningKind>
          label="Type"
          value={o.kind}
          options={(Object.keys(OPENING_DEFAULTS) as OpeningKind[]).map((k) => ({ value: k, label: OPENING_DEFAULTS[k].name }))}
          onChange={(k) =>
            upd((x) => {
              x.kind = k;
              x.width = Math.min(OPENING_DEFAULTS[k].width, L * 0.95);
              x.height = OPENING_DEFAULTS[k].height;
              x.sill = OPENING_DEFAULTS[k].sill;
            })
          }
        />
        <div className="grid grid-cols-2 gap-2">
          <LengthInput label="Width" value={o.width} onChange={(v) => upd((x) => (x.width = Math.min(L, Math.max(0.2, v))))} />
          <LengthInput label="Height" value={o.height} onChange={(v) => upd((x) => (x.height = Math.max(0.2, v)))} />
          <LengthInput label="Sill height" value={o.sill} onChange={(v) => upd((x) => (x.sill = Math.max(0, v)))} />
          <LengthInput
            label="From wall start"
            value={o.t * L - o.width / 2}
            onChange={(v) => upd((x) => (x.t = Math.min(1 - x.width / 2 / L, Math.max(x.width / 2 / L, (v + x.width / 2) / L))))}
          />
        </div>
        <button onClick={() => upd((x) => (x.flip = !x.flip))} className="flex items-center gap-1.5 rounded-lg border border-slate-300 px-2 py-1 text-xs hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-800">
          <FlipHorizontal size={13} /> Flip swing side
        </button>
      </>
    );
  } else if (sel.kind === 'room') {
    const r = project.rooms.find((x) => x.id === sel.id);
    if (!r) return null;
    const upd = (fn: (x: NonNullable<typeof r>) => void) =>
      edit((p) => {
        const x = p.rooms.find((y) => y.id === r.id);
        if (x) fn(x);
      });
    title = 'Room';
    body = (
      <>
        <TextInput label="Name" value={r.name} onChange={(v) => upd((x) => (x.name = v))} />
        <div className="grid grid-cols-2 gap-2 text-xs">
          <Field label="Area">
            <div className="py-1 text-sm font-medium text-slate-700 dark:text-slate-200">{formatArea(Math.abs(polygonArea(r.points)), units)}</div>
          </Field>
          <Field label="Perimeter">
            <div className="py-1 text-sm text-slate-700 dark:text-slate-200">{formatLength(polygonPerimeter(r.points), units)}</div>
          </Field>
        </div>
        <Select<FloorMaterialId>
          label="Floor finish"
          value={r.floor}
          options={(Object.keys(FLOOR_MATERIALS) as FloorMaterialId[]).map((m) => ({ value: m, label: FLOOR_MATERIALS[m].name }))}
          onChange={(m) =>
            upd((x) => {
              x.floor = m;
              x.floorColor = FLOOR_MATERIALS[m].color;
            })
          }
        />
        <ColorInput label="Floor tint" value={r.floorColor} onChange={(c) => upd((x) => (x.floorColor = c))} />
        <Toggle label="Ceiling" checked={r.showCeiling} onChange={(v) => upd((x) => (x.showCeiling = v))} />
        {r.showCeiling && <ColorInput label="Ceiling colour" value={r.ceilingColor} onChange={(c) => upd((x) => (x.ceilingColor = c))} />}
      </>
    );
  } else if (sel.kind === 'item') {
    const it = project.items.find((x) => x.id === sel.id);
    if (!it) return null;
    const c = catalogEntry(it.catalogId);
    const upd = (fn: (x: NonNullable<typeof it>) => void) =>
      edit((p) => {
        const x = p.items.find((y) => y.id === it.id);
        if (x) fn(x);
      });
    title = it.name ?? c.name;
    body = (
      <>
        <div className="grid grid-cols-3 gap-2">
          <LengthInput label="Width" value={it.width} onChange={(v) => upd((x) => (x.width = Math.max(0.02, v)))} />
          <LengthInput label="Depth" value={it.depth} onChange={(v) => upd((x) => (x.depth = Math.max(0.02, v)))} />
          <LengthInput label="Height" value={it.height} onChange={(v) => upd((x) => (x.height = Math.max(0.01, v)))} />
          <LengthInput label="Elevation" value={it.elevation} onChange={(v) => upd((x) => (x.elevation = v))} />
          <NumberInput label="Rotation" suffix="°" value={Math.round(((((it.rotation * 180) / Math.PI) % 360) + 360) % 360)} onChange={(v) => upd((x) => (x.rotation = (v * Math.PI) / 180))} />
          <div className="flex items-end">
            <button onClick={() => upd((x) => (x.rotation += Math.PI / 2))} className="flex w-full items-center justify-center gap-1 rounded-md border border-slate-300 py-1 text-xs hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-800" title="Rotate 90°">
              <RotateCw size={13} /> 90°
            </button>
          </div>
          <LengthInput label="X" min={-1e6} value={it.x} onChange={(v) => upd((x) => (x.x = v))} />
          <LengthInput label="Y" min={-1e6} value={it.y} onChange={(v) => upd((x) => (x.y = v))} />
        </div>
        <ColorInput label="Colour / material" value={it.color} onChange={(col) => upd((x) => (x.color = col))} />
        <Swatches value={it.color} onChange={(col) => upd((x) => (x.color = col))} />
        <Select
          label="Level"
          value={it.levelId}
          options={project.levels.map((l) => ({ value: l.id, label: l.name }))}
          onChange={(v) => upd((x) => (x.levelId = v))}
        />
      </>
    );
  } else if (sel.kind === 'plant') {
    const pl = project.plants.find((x) => x.id === sel.id);
    if (!pl) return null;
    const upd = (fn: (x: NonNullable<typeof pl>) => void) =>
      edit((p) => {
        const x = p.plants.find((y) => y.id === pl.id);
        if (x) fn(x);
      });
    const def = PLANTS_BY_ID[pl.species];
    title = def.name;
    body = (
      <>
        <Select<PlantSpecies> label="Species" value={pl.species} options={PLANTS.map((p) => ({ value: p.id, label: `${p.name} · ${p.local}` }))} onChange={(v) => upd((x) => (x.species = v))} />
        <Field label={`Size ${(pl.scale * 100).toFixed(0)}% · ~${formatLength(def.height * pl.scale, units)} tall`}>
          <input type="range" min={0.3} max={2} step={0.05} value={pl.scale} onChange={(e) => upd((x) => (x.scale = parseFloat(e.target.value)))} className="w-full accent-emerald-600" />
        </Field>
        <NumberInput label="Rotation" suffix="°" value={Math.round((pl.rotation * 180) / Math.PI) % 360} onChange={(v) => upd((x) => (x.rotation = (v * Math.PI) / 180))} />
      </>
    );
  } else if (sel.kind === 'label') {
    const l = project.labels.find((x) => x.id === sel.id);
    if (!l) return null;
    const upd = (fn: (x: NonNullable<typeof l>) => void) =>
      edit((p) => {
        const x = p.labels.find((y) => y.id === l.id);
        if (x) fn(x);
      });
    title = 'Text note';
    body = (
      <>
        <TextInput label="Text" value={l.text} onChange={(v) => upd((x) => (x.text = v))} />
        <LengthInput label="Text height" value={l.size} onChange={(v) => upd((x) => (x.size = Math.max(0.05, v)))} />
        <ColorInput label="Colour" value={l.color} onChange={(c) => upd((x) => (x.color = c))} />
      </>
    );
  } else if (sel.kind === 'dimension') {
    const d = project.dimensions.find((x) => x.id === sel.id);
    if (!d) return null;
    title = 'Dimension';
    body = (
      <>
        <div className="text-2xl font-semibold text-slate-800 dark:text-white">{formatLength(dist(d.a, d.b), units)}</div>
        <LengthInput
          label="Offset"
          min={-1000}
          value={d.offset}
          onChange={(v) =>
            edit((p) => {
              const x = p.dimensions.find((y) => y.id === d.id);
              if (x) x.offset = v;
            })
          }
        />
      </>
    );
  } else if (sel.kind === 'terrain') {
    const t = project.terrain.find((x) => x.id === sel.id);
    if (!t) return null;
    const upd = (fn: (x: NonNullable<typeof t>) => void) =>
      edit((p) => {
        const x = p.terrain.find((y) => y.id === t.id);
        if (x) fn(x);
      });
    title = 'Ground stroke';
    body = (
      <>
        <Select<TerrainKind> label="Surface" value={t.kind} options={(Object.keys(TERRAIN_KINDS) as TerrainKind[]).map((k) => ({ value: k, label: TERRAIN_KINDS[k].name }))} onChange={(k) => upd((x) => (x.kind = k))} />
        <LengthInput label="Brush width" value={t.radius * 2} onChange={(v) => upd((x) => (x.radius = Math.max(0.05, v / 2)))} />
      </>
    );
  }

  if (!body) return null;
  return (
    <div className="pointer-events-auto absolute right-3 top-3 z-30 flex max-h-[calc(100%-24px)] w-72 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white/95 shadow-xl backdrop-blur dark:border-slate-700 dark:bg-slate-900/95">
      <div className="flex items-center gap-1 border-b border-slate-200 px-3 py-2 dark:border-slate-800">
        <h3 className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-800 dark:text-white">{title}</h3>
        {['item', 'plant', 'wall', 'room', 'label'].includes(sel.kind) && (
          <button onClick={duplicateSelection} className="rounded p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" title="Duplicate (Ctrl+D)">
            <Copy size={15} />
          </button>
        )}
        <button onClick={deleteSelection} className="rounded p-1 text-slate-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950" title="Delete (Del)">
          <Trash2 size={15} />
        </button>
        <button onClick={() => select(null)} className="rounded p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" title="Close (Esc)">
          <X size={15} />
        </button>
      </div>
      <div className="space-y-2.5 overflow-y-auto p-3">{body}</div>
    </div>
  );
}
