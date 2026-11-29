import { useMemo } from 'react';
import { AlertTriangle, Columns3, Grid3x3, Home, Info, Sparkles, Wand2 } from 'lucide-react';
import { useProject, mutate } from '../../store/projectStore';
import { useSettings, useUI } from '../../store/uiStore';
import { autoPlaceColumns, roofFromWalls, setAutoPillars, useActiveLevelId } from '../../store/actions';
import type { RoofType, StructureSpec } from '../../core/types';
import { Button, LengthInput, NumberInput, Section, Select, Toggle } from '../common';
import { formatLength } from '../../core/units';
import { PHASES } from '../../structure/elements';
import { ROOF_TYPES } from '../../structure/spec';
import { analyzeStructure, applySuggestions } from '../../structure/analysis';
import { useAnalysis } from '../../structure/liveAnalysis';
import { CeilingFields } from '../CeilingFields';
import { FINISHES, ceilingRooms, isStockCeilingColor, levelCeiling } from '../../ceiling/ceiling';

const SOILS: { value: string; label: string; kpa: number }[] = [
  { value: '75', label: 'Loose / filled coral sand (75 kPa)', kpa: 75 },
  { value: '100', label: 'Compacted coral sand (100 kPa)', kpa: 100 },
  { value: '150', label: 'Dense sand over coral (150 kPa)', kpa: 150 },
  { value: '250', label: 'Coral rock / reef flat (250 kPa)', kpa: 250 },
];

export default function StructurePanel() {
  const project = useProject((s) => s.project);
  const units = useSettings((s) => s.units);
  const ui = useUI();
  const levelId = useActiveLevelId();
  const spec = project.structure;
  const level = project.levels.find((l) => l.id === levelId)!;
  const cols = project.columns.filter((c) => c.levelId === levelId);
  const roofs = project.roofs.filter((r) => r.levelId === levelId);
  const live = useAnalysis((s) => s.a);
  const analysis = useMemo(() => live ?? analyzeStructure(project), [live, project]);
  const fmt = (m: number) => formatLength(m, units);
  const upd = (patch: Partial<StructureSpec>) =>
    mutate((p) => {
      Object.assign(p.structure, patch);
    });
  const size = (s: [number, number]) => `${fmt(s[0])} × ${fmt(s[1])}`;
  const ceilRooms = ceilingRooms(project, levelId);
  const overridden = project.rooms.filter((r) => r.levelId === levelId && r.ceiling).length;
  const levelsTop = [...project.levels].sort((a, b) => a.elevation - b.elevation);

  return (
    <div>
      <Section title="Construction phase">
        <div className="space-y-1">
          {PHASES.map((p, i) => (
            <button
              key={p.id}
              onClick={() => ui.set({ phase: p.id })}
              className={`flex w-full items-start gap-2 rounded-lg border px-2 py-1.5 text-left transition ${ui.phase === p.id ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40' : 'border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800'}`}
            >
              <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-[10px] font-bold ${ui.phase === p.id ? 'bg-amber-500 text-white' : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300'}`}>{i + 1}</span>
              <span className="min-w-0">
                <span className="block text-sm font-medium text-slate-800 dark:text-slate-100">{p.name}</span>
                <span className="block text-[10.5px] leading-snug text-slate-500 dark:text-slate-400">{p.hint}</span>
              </span>
            </button>
          ))}
        </div>
        <div className="mt-2">
          <Toggle label="See-through ground in 3D" checked={ui.xrayGround} onChange={(v) => ui.set({ xrayGround: v })} />
          <Toggle label="Show roofs in 3D" checked={ui.showRoofs} onChange={(v) => ui.set({ showRoofs: v })} />
        </div>
      </Section>

      <Section title={`Pillars · ${level.name}`} right={<span className="text-[10px] text-slate-400">{cols.length} placed</span>}>
        <div className="grid grid-cols-3 gap-2">
          <LengthInput label={spec.autoSize ? "Min width" : "Width"} hint="small" value={spec.columnWidth} onChange={(v) => upd({ columnWidth: Math.max(0.1, v) })} />
          <LengthInput label={spec.autoSize ? "Min depth" : "Depth"} hint="small" value={spec.columnDepth} onChange={(v) => upd({ columnDepth: Math.max(0.1, v) })} />
          <LengthInput label="Max spacing" value={spec.columnSpacing} onChange={(v) => upd({ columnSpacing: Math.max(1, v) })} />
        </div>
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          <Button variant="primary" onClick={() => autoPlaceColumns([levelId])} title="Reset this floor's pillars: corners, junctions and wall ends, plus extra ones so no gap is over the max spacing">
            <Wand2 size={14} /> Re-place
          </Button>
          <Button onClick={() => autoPlaceColumns(project.levels.filter((l) => !/roof/i.test(l.name)).map((l) => l.id))} title="Reset pillars on every floor">
            <Wand2 size={14} /> All floors
          </Button>
          <Button onClick={() => ui.set({ tool: ui.tool === 'column' ? 'select' : 'column', selection: null, view: ui.view === '3d' ? 'split' : ui.view })} className={ui.tool === 'column' ? '!border-cyan-500 !bg-cyan-50 dark:!bg-cyan-950' : ''}>
            <Columns3 size={14} /> Pillar tool (P)
          </Button>
        </div>
        <div className="mt-2">
          <Toggle label="Automatic pillars (follow the walls)" checked={spec.autoPillars} onChange={setAutoPillars} />
          <Toggle label="Auto-size pillars & footings from the loads" checked={spec.autoSize} onChange={(v) => upd({ autoSize: v })} />
        </div>
        <p className="mt-1.5 text-[10.5px] leading-snug text-slate-500">RC pillars go in automatically at every corner and wall junction, and along walls so no gap is over the max spacing. They dodge doors and windows, sit on pad footings and tie into the ring beam. Drag one to move it, or select it to resize, rotate or delete it; your changes are kept. With auto-size on, each pillar and its footing grow to suit the load on it (the sizes above are the minimums), unless you set that pillar's size yourself.</p>
      </Section>

      <Section title="Foundation (below ground)">
        <div className="grid grid-cols-2 gap-2">
          <LengthInput label="Depth below ground" value={spec.foundationDepth} onChange={(v) => upd({ foundationDepth: Math.max(0.3, v) })} />
          <LengthInput label="Plinth top above floor" hint="small" min={-1} value={spec.plinthTop} onChange={(v) => upd({ plinthTop: v })} />
          <LengthInput label={spec.autoSize ? "Min pad footing size" : "Pad footing size"} value={spec.footingSize} onChange={(v) => upd({ footingSize: Math.max(0.4, v) })} />
          <LengthInput label={spec.autoSize ? "Min pad thickness" : "Pad thickness"} hint="small" value={spec.footingThickness} onChange={(v) => upd({ footingThickness: Math.max(0.15, v) })} />
          <LengthInput label={spec.autoSize ? "Min strip footing width" : "Strip footing width"} value={spec.stripWidth} onChange={(v) => upd({ stripWidth: Math.max(0.2, v) })} />
          <LengthInput label="Strip thickness" hint="small" value={spec.stripThickness} onChange={(v) => upd({ stripThickness: Math.max(0.1, v) })} />
          <LengthInput label="Plinth beam width" hint="small" value={spec.plinthWidth} onChange={(v) => upd({ plinthWidth: Math.max(0.1, v) })} />
          <LengthInput label="Plinth beam depth" hint="small" value={spec.plinthDepth} onChange={(v) => upd({ plinthDepth: Math.max(0.1, v) })} />
        </div>
        <Toggle label="Blockwork from strip footing up to plinth beam" checked={spec.foundationWall} onChange={(v) => upd({ foundationWall: v })} />
        <Select
          label="Soil bearing capacity"
          value={SOILS.some((s) => s.kpa === spec.soilBearing) ? String(spec.soilBearing) : 'custom'}
          options={[...SOILS.map((s) => ({ value: s.value, label: s.label })), ...(SOILS.some((s) => s.kpa === spec.soilBearing) ? [] : [{ value: 'custom', label: `Custom (${spec.soilBearing} kPa)` }])]}
          onChange={(v) => v !== 'custom' && upd({ soilBearing: parseFloat(v) })}
        />
        <div className="mt-1 grid grid-cols-2 gap-2">
          <NumberInput label="Bearing (kPa)" value={spec.soilBearing} min={30} max={600} step={5} onChange={(v) => upd({ soilBearing: Math.max(30, v) })} />
        </div>
        <p className="mt-1.5 text-[10.5px] leading-snug text-slate-500">Pick phase 1 to see footings in 2D and through the ground in 3D. Each pillar's footing can be sized on its own (select the pillar), or set for all by the structural check below.</p>
      </Section>

      <Section title="Beams, slabs & frames">
        <div className="grid grid-cols-2 gap-2">
          <LengthInput label="Ring / tie beam depth" hint="small" value={spec.ringBeamDepth} onChange={(v) => upd({ ringBeamDepth: Math.max(0.1, v) })} />
          <LengthInput label="Floor slab" hint="small" value={spec.slabThickness} onChange={(v) => upd({ slabThickness: Math.max(0.08, v) })} />
          <LengthInput label="Lintel depth" hint="small" value={spec.lintelDepth} onChange={(v) => upd({ lintelDepth: Math.max(0.05, v) })} />
          <LengthInput label="Lintel bearing each side" hint="small" value={spec.lintelBearing} onChange={(v) => upd({ lintelBearing: Math.max(0, v) })} />
          <LengthInput label="Door / window frame" hint="small" value={spec.frameWidth} onChange={(v) => upd({ frameWidth: Math.max(0.02, v) })} />
        </div>
        <p className="mt-1.5 text-[10.5px] leading-snug text-slate-500">Lintels are added over every door and window. If an opening's head is close to the ring beam, the beam acts as the lintel instead.</p>
      </Section>

      <Section title={`Roof · ${level.name}`}>
        <div className="grid grid-cols-4 gap-1.5">
          {(['hip', 'gable', 'shed', 'flat'] as RoofType[]).map((t) => (
            <button
              key={t}
              onClick={() => {
                const existing = roofs[0];
                if (existing)
                  mutate((p) => {
                    const r = p.roofs.find((x) => x.id === existing.id);
                    if (r && r.type !== t) {
                      r.type = t;
                      r.pitch = t === 'flat' ? 0 : r.pitch || ROOF_TYPES[t].pitch;
                      if (t === 'shed' && r.pitch > 20) r.pitch = ROOF_TYPES.shed.pitch;
                      if (t === 'flat') {
                        r.covering = 'concrete';
                        r.color = '#b8b5ae';
                        r.overhang = Math.min(r.overhang, 0.3);
                        r.thickness = spec.slabThickness;
                        r.parapet = r.parapet || 0.9;
                      } else if (r.covering === 'concrete') {
                        r.covering = 'sheet';
                        r.color = '#9a3b2e';
                        r.thickness = 0.1;
                      }
                    }
                  });
                else roofFromWalls(levelId, t);
                if (ui.phase !== 'all' && ui.phase !== 'roof') ui.set({ phase: 'roof' });
              }}
              className={`flex flex-col items-center gap-1 rounded-lg border px-1 py-1.5 text-[10px] font-medium transition ${roofs[0]?.type === t ? 'border-amber-500 bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200' : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'}`}
            >
              <RoofIcon type={t} />
              {t === 'shed' ? 'Mono-pitch' : ROOF_TYPES[t].name.split(' ')[0]}
            </button>
          ))}
        </div>
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          <Button onClick={() => roofFromWalls(levelId, roofs[0]?.type ?? 'hip')}>
            <Home size={14} /> {roofs.length ? 'Re-trace from walls' : 'Roof from walls'}
          </Button>
          {roofs[0] && (
            <Button variant="ghost" onClick={() => ui.select({ kind: 'roof', id: roofs[0].id })}>
              Edit pitch & overhang
            </Button>
          )}
        </div>
        <p className="mt-1.5 text-[10.5px] leading-snug text-slate-500">The roof follows the outline of this level's walls, including L, T and U shapes. Gable ends go on the short end of each wing. Drag the corner handles to adjust the outline.</p>
      </Section>

      <Section title={`Ceiling · ${level.name}`} right={<span className="text-[10px] text-slate-400">{ceilRooms.length} room{ceilRooms.length === 1 ? '' : 's'}</span>}>
        <CeilingFields
          spec={levelCeiling(level)}
          levelHeight={level.height}
          onChange={(patch) =>
            mutate((p) => {
              const l = p.levels.find((x) => x.id === levelId);
              if (!l) return;
              l.ceiling = { ...(l.ceiling ?? {}), ...patch };
              if (patch.finish)
                for (const r of p.rooms) if (r.levelId === levelId && !r.ceiling?.finish && isStockCeilingColor(r.ceilingColor)) r.ceilingColor = FINISHES[patch.finish].color;
            })
          }
        />
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          <Button variant="primary" onClick={() => ui.set({ phase: 'ceiling' })}>
            <Grid3x3 size={14} /> Show ceiling stage
          </Button>
          <Button
            disabled={!overridden}
            title="Clear the ceiling settings set on single rooms, so every room on this floor follows the settings above"
            onClick={() =>
              mutate((p) => {
                for (const r of p.rooms) if (r.levelId === levelId) delete r.ceiling;
              })
            }
          >
            Apply to all rooms{overridden ? ` (${overridden})` : ''}
          </Button>
        </div>
        <p className="mt-1.5 text-[10.5px] leading-snug text-slate-500">
          A pine grid is fixed at ceiling height: main joists bear on the walls or hang from the roof, cross battens go between them, and a batten runs round the walls. PVC panels, or gypsum board screwed on with the joints taped and plastered, finish it underneath. Treat the timber against termites. Select a room to give it its own height, finish, colour or grid; switch a room's ceiling off for open verandahs.
        </p>
      </Section>

      <Section title="Structural check" right={<span className="text-[10px] text-slate-400">{analysis.storeys} storey{analysis.storeys === 1 ? '' : 's'}</span>}>
        <div className="grid grid-cols-2 gap-2">
          <Select
            label="Concrete grade"
            value={String(spec.concreteGrade)}
            options={[20, 25, 30, 35].map((g) => ({ value: String(g), label: `C${g} (${g} N/mm²)` }))}
            onChange={(v) => upd({ concreteGrade: parseFloat(v) })}
          />
          <NumberInput label="Floor live load (kPa)" value={spec.liveLoad} step={0.5} min={1} max={10} onChange={(v) => upd({ liveLoad: Math.max(1, v) })} />
        </div>
        {project.columns.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500">Place pillars (Auto-place above) to get pillar and footing sizes.</p>
        ) : (
          <div className="mt-2 space-y-1 rounded-lg bg-slate-50 p-2 text-xs dark:bg-slate-800">
            <Row label="Heaviest pillar load (working)" value={`${Math.round(analysis.maxLoad)} kN (≈ ${(analysis.maxLoad / 9.81).toFixed(1)} t)`} />
            {levelsTop.map((l) => analysis.columnSize[l.id] && <Row key={l.id} label={`Pillars · ${l.name}`} value={size(analysis.columnSize[l.id])} />)}
            <Row label="Pad footings (largest)" value={`${fmt(analysis.footingSize)} sq × ${fmt(analysis.footingThickness)}`} />
            <Row label="Strip footing width" value={fmt(analysis.stripWidth)} />
            <Row label="Ring / tie beam depth" value={fmt(analysis.ringBeamDepth)} />
            <Row label="Suspended slab" value={fmt(analysis.slabThickness)} />
          </div>
        )}
        <Button
          variant="primary"
          className="mt-2 w-full"
          disabled={!project.columns.length}
          onClick={() => {
            mutate((p) => applySuggestions(p, analysis));
            ui.notify('Applied the suggested pillar, footing, beam and slab sizes');
          }}
        >
          <Sparkles size={14} /> Apply suggestions
        </Button>
        {analysis.warnings.length > 0 && (
          <div className="mt-2 space-y-1">
            {analysis.warnings.slice(0, 30).map((w, i) => (
              <div
                key={i}
                className={`flex gap-1.5 rounded-md px-2 py-1 text-[11px] leading-snug ${
                  w.severity === 'error' ? 'bg-red-50 text-red-800 dark:bg-red-950/50 dark:text-red-200' : w.severity === 'warn' ? 'bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200' : 'bg-sky-50 text-sky-900 dark:bg-sky-950/40 dark:text-sky-200'
                }`}
              >
                {w.severity === 'info' ? <Info size={13} className="mt-0.5 shrink-0" /> : <AlertTriangle size={13} className="mt-0.5 shrink-0" />}
                <span>
                  <b>{project.levels.find((l) => l.id === w.levelId)?.name}:</b> {w.text}
                </span>
              </div>
            ))}
            {analysis.warnings.length > 30 && <p className="text-[10.5px] text-slate-500">+{analysis.warnings.length - 30} more</p>}
          </div>
        )}
        {project.columns.length > 0 && analysis.warnings.length === 0 && <p className="mt-2 text-xs text-emerald-700 dark:text-emerald-400">No issues found with the current layout.</p>}
        <p className="mt-2 text-[10.5px] leading-snug text-slate-500">
          This is a preliminary guide based on a simple load takedown: slabs, walls, roof and the pillars above are shared to the nearest pillars, then checked against short-column capacity and the soil bearing pressure. A qualified structural engineer must design and sign off the structure before you build.
        </p>
      </Section>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-2 text-slate-600 dark:text-slate-300">
      <span>{label}</span>
      <span className="shrink-0 font-medium text-slate-800 dark:text-slate-100">{value}</span>
    </div>
  );
}

function RoofIcon({ type }: { type: RoofType }) {
  return (
    <svg viewBox="0 0 40 24" className="h-6 w-10" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
      {type === 'hip' && <path d="M3 20 L12 6 L28 6 L37 20 Z M12 6 L3 20 M28 6 L37 20" />}
      {type === 'gable' && <path d="M3 20 L20 4 L37 20 Z" />}
      {type === 'shed' && <path d="M3 20 L3 8 L37 16 L37 20 Z" />}
      {type === 'flat' && <path d="M3 20 L3 9 L37 9 L37 20 M1 9 L39 9 M3 6 L37 6" />}
    </svg>
  );
}
