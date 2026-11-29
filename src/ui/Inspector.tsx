import { Copy, FlipHorizontal, Trash2, X } from 'lucide-react';
import { useProject, mutate } from '../store/projectStore';
import { useSettings, useUI } from '../store/uiStore';
import { deleteSelection, duplicateSelection, moveJoinedEndpoint, retraceRoof } from '../store/actions';
import { useAnalysis } from '../structure/liveAnalysis';
import { roofBase, roofModel, roofStats } from '../structure/roof';
import { ROOF_COVERINGS, ROOF_TYPES } from '../structure/spec';
import type { Roof, RoofCovering, RoofType, MepKind, FloorMaterialId, OpeningKind, PlantSpecies, Project, TerrainKind, WallMaterialId } from '../core/types';
import { FLOOR_MATERIALS, TERRAIN_KINDS, WALL_MATERIALS, COLOR_SWATCHES } from '../core/materials';
import { OPENING_DEFAULTS } from '../core/factory';
import { PLANTS, PLANTS_BY_ID, catalogEntry } from '../core/catalog';
import { dist, polygonArea, polygonPerimeter, wallLength, norm, sub, add, scale as sc } from '../core/geometry';
import { formatArea, formatLength } from '../core/units';
import { ItemInspector } from './ItemInspector';
import { CeilingFields } from './CeilingFields';
import { FINISHES, isStockCeilingColor, roomCeiling } from '../ceiling/ceiling';
import { MEP_KINDS, MEP_ORDER, runLength } from '../mep/mep';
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
  const liveAnalysis = useAnalysis((s) => s.a);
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
        {r.showCeiling && (
          <>
            <ColorInput label="Ceiling colour" value={r.ceilingColor} onChange={(c) => upd((x) => (x.ceilingColor = c))} />
            <div className="flex items-center justify-between pt-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <span>Ceiling grid</span>
              {r.ceiling ? (
                <button className="text-[10.5px] font-medium normal-case tracking-normal text-cyan-700 hover:underline dark:text-cyan-400" onClick={() => upd((x) => delete x.ceiling)}>
                  Use floor settings
                </button>
              ) : (
                <span className="text-[10.5px] font-normal normal-case tracking-normal text-slate-400">same as the floor</span>
              )}
            </div>
            <CeilingFields
              spec={roomCeiling(project, r)}
              levelHeight={project.levels.find((l) => l.id === r.levelId)?.height ?? 3}
              onChange={(patch) =>
                upd((x) => {
                  x.ceiling = { ...(x.ceiling ?? {}), ...patch };
                  if (patch.finish && isStockCeilingColor(x.ceilingColor)) x.ceilingColor = FINISHES[patch.finish].color;
                })
              }
            />
          </>
        )}
      </>
    );
  } else if (sel.kind === 'item') {
    const it = project.items.find((x) => x.id === sel.id);
    if (!it) return null;
    const c = catalogEntry(it.catalogId);
    title = it.name ?? c.name;
    body = <ItemInspector item={it} project={project} />;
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
  } else if (sel.kind === 'mep') {
    const r = project.mep.find((x) => x.id === sel.id);
    if (!r) return null;
    const def = MEP_KINDS[r.kind];
    title = def.label;
    body = (
      <>
        <Select<MepKind>
          label="Line type"
          value={r.kind}
          options={MEP_ORDER.map((k) => ({ value: k, label: MEP_KINDS[k].label }))}
          onChange={(k) =>
            edit((p) => {
              const x = p.mep.find((y) => y.id === r.id);
              if (x) x.kind = k;
            })
          }
        />
        <div className="grid grid-cols-2 gap-2">
          <Field label="Run length">
            <div className="py-1 text-sm font-medium text-slate-700 dark:text-slate-200">{formatLength(runLength(r), units)}</div>
          </Field>
          <Field label="Bends">
            <div className="py-1 text-sm text-slate-700 dark:text-slate-200">{Math.max(0, r.points.length - 2)}</div>
          </Field>
        </div>
        <p className="text-[11px] text-slate-500">
          {def.size}. Drops to sockets and fixture tails are added in the estimate automatically.
        </p>
      </>
    );
  } else if (sel.kind === 'column') {
    const c = project.columns.find((x) => x.id === sel.id);
    if (!c) return null;
    const upd = (fn: (x: NonNullable<typeof c>) => void) =>
      edit((p) => {
        const x = p.columns.find((y) => y.id === c.id);
        if (x) {
          fn(x);
          x.auto = false;
        }
      });
    const lowest = [...project.levels].sort((a, b) => a.elevation - b.elevation)[0];
    const r = liveAnalysis?.columns.get(c.id);
    title = 'Pillar (RC column)';
    body = (
      <>
        <div className="grid grid-cols-2 gap-2">
          <LengthInput label={c.sizeCustom || !project.structure.autoSize ? 'Width' : 'Width (auto)'} hint="small" value={c.width} onChange={(v) => upd((x) => {
            x.width = Math.max(0.1, v);
            x.sizeCustom = true;
          })} />
          <LengthInput label={c.sizeCustom || !project.structure.autoSize ? 'Depth' : 'Depth (auto)'} hint="small" value={c.depth} onChange={(v) => upd((x) => {
            x.depth = Math.max(0.1, v);
            x.sizeCustom = true;
          })} />
          <NumberInput label="Rotation" suffix="°" value={Math.round((c.rotation * 180) / Math.PI)} onChange={(v) => upd((x) => (x.rotation = (v * Math.PI) / 180))} />
          {c.levelId === lowest?.id && (
            <LengthInput label={c.footingCustom ? 'Pad footing (yours)' : 'Pad footing (auto)'} value={c.footing ?? project.structure.footingSize} onChange={(v) => upd((x) => {
              x.footing = Math.max(0.4, v);
              x.footingCustom = true;
            })} />
          )}
        </div>
        {r && (
          <div className={`rounded-lg p-2 text-[11px] leading-snug ${r.utilisation > 1 ? 'bg-red-50 text-red-800 dark:bg-red-950/50 dark:text-red-200' : 'bg-slate-50 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>
            Carries about <b>{Math.round(r.service)} kN</b> working load ({formatArea(r.tributary, units)} of floor), {Math.round(r.ultimate)} kN factored. Capacity {Math.round(r.capacity)} kN ({Math.round(r.utilisation * 100)}% used).
            <br />
            Suggested: {formatLength(r.suggested[0], units)} × {formatLength(r.suggested[1], units)}
            {r.footing ? ` on a ${formatLength(r.footing, units)} square footing` : ''}.
          </div>
        )}
        {project.structure.autoSize && (c.sizeCustom || c.footingCustom) && (
          <button onClick={() => upd((x) => {
            x.sizeCustom = false;
            x.footingCustom = false;
          })} className="rounded-lg border border-slate-300 px-2 py-1 text-xs hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-800">
            Back to automatic sizes
          </button>
        )}
        <p className="text-[11px] text-slate-500">Q / E rotate by 15°. Drag in 2D to move; it snaps to wall corners and wall lines.</p>
      </>
    );
  } else if (sel.kind === 'roof') {
    const rf = project.roofs.find((x) => x.id === sel.id);
    if (!rf) return null;
    const upd = (fn: (x: NonNullable<typeof rf>) => void) =>
      edit((p) => {
        const x = p.roofs.find((y) => y.id === rf.id);
        if (x) fn(x);
      });
    const m = roofModel(roofBase(project, rf), rf);
    const st = roofStats(m);
    title = ROOF_TYPES[rf.type].name;
    body = (
      <>
        <Select<RoofType>
          label="Roof type"
          value={rf.type}
          options={(Object.keys(ROOF_TYPES) as RoofType[]).map((k) => ({ value: k, label: ROOF_TYPES[k].name }))}
          onChange={(k) =>
            upd((x) => {
              x.type = k;
              if (k === 'flat') {
                x.covering = 'concrete';
                x.color = ROOF_COVERINGS.concrete.color;
                x.thickness = project.structure.slabThickness;
                x.overhang = Math.min(x.overhang, 0.3);
              } else {
                if (!x.pitch) x.pitch = ROOF_TYPES[k].pitch;
                if (x.covering === 'concrete') {
                  x.covering = 'sheet';
                  x.color = ROOF_COVERINGS.sheet.color;
                  x.thickness = 0.1;
                }
              }
            })
          }
        />
        <div className="grid grid-cols-2 gap-2">
          {rf.type !== 'flat' && <NumberInput label="Pitch" suffix="°" min={2} max={60} value={rf.pitch} onChange={(v) => upd((x) => (x.pitch = Math.min(60, Math.max(2, v))))} />}
          <LengthInput label="Overhang" value={rf.overhang} onChange={(v) => upd((x) => (x.overhang = Math.max(0, Math.min(3, v))))} />
          <LengthInput label="Thickness" hint="small" value={rf.thickness} onChange={(v) => upd((x) => (x.thickness = Math.max(0.02, v)))} />
          <LengthInput label="Raise above walls" hint="small" min={-2} value={rf.raise} onChange={(v) => upd((x) => (x.raise = v))} />
          {rf.type === 'flat' && <LengthInput label="Parapet" value={rf.parapet} onChange={(v) => upd((x) => (x.parapet = Math.max(0, v)))} />}
        </div>
        {(rf.type === 'gable' || rf.type === 'hip') && rf.type === 'gable' && (
          <Select<Roof['ridge']>
            label="Gable ends"
            value={rf.ridge}
            options={[
              { value: 'auto', label: 'Auto (short end of each wing)' },
              { value: 'x', label: 'Ridge left–right' },
              { value: 'y', label: 'Ridge top–bottom' },
            ]}
            onChange={(v) => upd((x) => (x.ridge = v))}
          />
        )}
        {rf.type === 'shed' && (
          <Select<Roof['slope']>
            label="Slopes down towards"
            value={rf.slope}
            options={[
              { value: 'down', label: 'Bottom of plan' },
              { value: 'up', label: 'Top of plan' },
              { value: 'left', label: 'Left' },
              { value: 'right', label: 'Right' },
            ]}
            onChange={(v) => upd((x) => (x.slope = v))}
          />
        )}
        <Select<RoofCovering>
          label="Covering"
          value={rf.covering}
          options={(Object.keys(ROOF_COVERINGS) as RoofCovering[]).map((k) => ({ value: k, label: ROOF_COVERINGS[k].name }))}
          onChange={(k) =>
            upd((x) => {
              x.covering = k;
              x.color = ROOF_COVERINGS[k].color;
            })
          }
        />
        <ColorInput label="Colour" value={rf.color} onChange={(v) => upd((x) => (x.color = v))} />
        <div className="rounded-lg bg-slate-50 p-2 text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
          Plan area {formatArea(st.planArea, units)} · roof surface {formatArea(st.slopeArea, units)}
          {rf.type !== 'flat' && <> · ridge {formatLength(st.rise, units)} above the wall tops</>}
        </div>
        <button onClick={() => retraceRoof(rf.id)} className="rounded-lg border border-slate-300 px-2 py-1 text-xs hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-800">
          Re-trace outline from walls
        </button>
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
        {['item', 'plant', 'wall', 'room', 'label', 'column'].includes(sel.kind) && (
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
