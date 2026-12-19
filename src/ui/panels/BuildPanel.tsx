import { ArrowUpFromLine, Copy, Eye, EyeOff, LayoutTemplate, MoveDiagonal, PenLine, Plus, Ruler, Spline, Square, SquareDashed, Trash2, Type } from 'lucide-react';
import { useProject, mutate } from '../../store/projectStore';
import { useSettings, useUI, type Tool } from '../../store/uiStore';
import { addLevel, copyLevelUp, deleteLevel, useActiveLevelId } from '../../store/actions';
import { OPENING_DEFAULTS } from '../../core/factory';
import type { OpeningKind, WallMaterialId } from '../../core/types';
import { WALL_MATERIALS, patternCanvas } from '../../core/materials';
import { CATALOG } from '../../core/catalog';
import { Button, LengthInput, Section, Toggle } from '../common';
import { CatalogTile } from './FurnishPanel';
import { formatLength } from '../../core/units';

const TOOLS: { id: Tool; label: string; icon: React.ReactNode; key: string }[] = [
  { id: 'wall', label: 'Wall', icon: <PenLine size={18} />, key: 'W' },
  { id: 'arc', label: 'Curved wall', icon: <Spline size={18} />, key: 'C' },
  { id: 'rect', label: 'Rectangle room', icon: <Square size={18} />, key: 'R' },
  { id: 'room', label: 'Room / floor', icon: <SquareDashed size={18} />, key: 'F' },
  { id: 'dimension', label: 'Dimension', icon: <MoveDiagonal size={18} />, key: 'D' },
  { id: 'label', label: 'Text note', icon: <Type size={18} />, key: 'T' },
  { id: 'measure', label: 'Measure tape', icon: <Ruler size={18} />, key: 'M' },
];

const OPENINGS: OpeningKind[] = ['door-single', 'door-double', 'door-sliding', 'door-glass', 'opening', 'window', 'window-wide', 'window-fixed'];

export function ToolGrid({ tools }: { tools: typeof TOOLS }) {
  const tool = useUI((s) => s.tool);
  const setTool = useUI((s) => s.setTool);
  return (
    <div className="grid grid-cols-4 gap-1.5">
      {tools.map((t) => (
        <button
          key={t.id}
          onClick={() => setTool(tool === t.id ? 'select' : t.id)}
          data-tip={`${t.label} (${t.key})`}
          className={`tip flex flex-col items-center gap-1 rounded-lg border px-1 py-2 text-[10.5px] font-medium leading-tight transition ${
            tool === t.id ? 'border-cyan-500 bg-cyan-50 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-200' : 'border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          {t.icon}
          <span className="text-center">{t.label}</span>
        </button>
      ))}
    </div>
  );
}

function OpeningIcon({ kind }: { kind: OpeningKind }) {
  const door = kind.startsWith('door') || kind === 'opening';
  return (
    <svg viewBox="0 0 40 24" className="h-6 w-10">
      <rect x="0" y="9" width="8" height="6" fill="currentColor" opacity="0.6" />
      <rect x="32" y="9" width="8" height="6" fill="currentColor" opacity="0.6" />
      {door ? (
        kind === 'door-sliding' ? (
          <>
            <line x1="8" y1="10" x2="22" y2="10" stroke="currentColor" strokeWidth="2" />
            <line x1="18" y1="14" x2="32" y2="14" stroke="currentColor" strokeWidth="2" />
          </>
        ) : kind === 'door-double' ? (
          <>
            <line x1="8" y1="12" x2="8" y2="0" stroke="currentColor" strokeWidth="1.6" />
            <line x1="32" y1="12" x2="32" y2="0" stroke="currentColor" strokeWidth="1.6" />
            <path d="M8 0 A12 12 0 0 1 20 12 M32 0 A12 12 0 0 0 20 12" fill="none" stroke="currentColor" strokeDasharray="2 2" />
          </>
        ) : kind === 'opening' ? (
          <line x1="8" y1="12" x2="32" y2="12" stroke="currentColor" strokeDasharray="3 2" />
        ) : (
          <>
            <line x1="8" y1="12" x2="8" y2="-12" stroke={kind === 'door-glass' ? '#0284c7' : 'currentColor'} strokeWidth="1.6" transform="translate(0 12) scale(1 0.5) translate(0 -12)" />
            <path d="M8 0 A24 12 0 0 1 32 12" fill="none" stroke="currentColor" strokeDasharray="2 2" />
          </>
        )
      ) : (
        <>
          <rect x="8" y="9" width="24" height="6" fill="#e0f2fe" stroke="currentColor" />
          <line x1="8" y1="12" x2="32" y2="12" stroke="#0284c7" />
        </>
      )}
    </svg>
  );
}

export default function BuildPanel() {
  const project = useProject((s) => s.project);
  const settings = useSettings();
  const ui = useUI();
  const levelId = useActiveLevelId();
  const levels = [...project.levels].sort((a, b) => b.elevation - a.elevation);
  const structure = CATALOG.filter((c) => c.group === 'build' && !c.hidden);

  const placeOpening = (k: OpeningKind) => {
    ui.set({ placeOpening: k, tool: 'opening', selection: null });
  };

  return (
    <div>
      <div className="lagoon m-3"><small>PLAN   /   HOME STUDIO</small><h2>{project.walls.length ? "Shape your space" : "Start your home"}</h2><p>{ui.tool==="rect" ? "Drag between opposite corners." : "Draw a room or explore a layout."}</p><button onClick={()=>{ui.set({view:"2d",sidebarOpen:window.innerWidth>=700});ui.setTool("rect")}}>+ Room</button> <button onClick={()=>ui.set({showTemplates:true})}>Templates</button></div>
      <Section title="Draw">
        <ToolGrid tools={TOOLS} />
        <p className="mt-2 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
          Type exact lengths while drawing walls: <b>12.6</b> = 12′ 6″, <b>30cm</b>, <b>3.5m</b>. Hold Shift for 15° angle lock, Alt to disable snapping.
        </p>
      </Section>

      <Section title="Doors & windows" right={<span className="text-[10px] text-slate-400">drag onto a wall</span>}>
        <div className="grid grid-cols-4 gap-1.5">
          {OPENINGS.map((k) => (
            <button
              key={k}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData('application/x-fps', JSON.stringify({ type: 'opening', id: k }));
                e.dataTransfer.effectAllowed = 'copy';
              }}
              onClick={() => placeOpening(k)}
              data-tip={`${OPENING_DEFAULTS[k].name} · ${formatLength(OPENING_DEFAULTS[k].width, settings.units)} wide`}
              className={`tip flex flex-col items-center gap-0.5 rounded-lg border px-1 py-1.5 text-[10px] leading-tight transition ${
                ui.tool === 'opening' && ui.placeOpening === k ? 'border-cyan-500 bg-cyan-50 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-200' : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <OpeningIcon kind={k} />
              <span className="text-center">{OPENING_DEFAULTS[k].name}</span>
            </button>
          ))}
        </div>
      </Section>

      <Section title="New wall defaults">
        <div className="grid grid-cols-2 gap-2">
          <LengthInput label="Thickness" hint="small" value={settings.defaultWallThickness} onChange={(v) => settings.update({ defaultWallThickness: Math.max(0.03, v) })} />
          <LengthInput label="Height" value={settings.defaultWallHeight} onChange={(v) => settings.update({ defaultWallHeight: Math.max(0.3, v) })} />
        </div>
      </Section>

      <Section title="Wall materials" right={<span className="text-[10px] text-slate-400">applies to selected wall</span>}>
        <div className="grid grid-cols-3 gap-1.5">
          {(Object.keys(WALL_MATERIALS) as WallMaterialId[]).map((m) => {
            const sel = ui.selection?.kind === 'wall' ? project.walls.find((w) => w.id === ui.selection!.id) : undefined;
            return (
              <button
                key={m}
                disabled={!sel}
                onClick={() =>
                  sel &&
                  mutate((p) => {
                    const w = p.walls.find((x) => x.id === sel.id);
                    if (w) {
                      w.material = m;
                      w.color = WALL_MATERIALS[m].color;
                    }
                  })
                }
                className={`group overflow-hidden rounded-lg border text-left text-[10px] transition disabled:cursor-default ${sel?.material === m ? 'border-cyan-500 ring-1 ring-cyan-500' : 'border-slate-200 dark:border-slate-700'}`}
                title={sel ? `Set wall to ${WALL_MATERIALS[m].name}` : 'Select a wall first'}
              >
                <div className="h-8 w-full" style={{ backgroundImage: `url(${patternCanvas(m, undefined, 128).toDataURL()})`, backgroundSize: '64px' }} />
                <div className="truncate px-1 py-0.5 text-slate-600 dark:text-slate-300">{WALL_MATERIALS[m].name}</div>
              </button>
            );
          })}
        </div>
      </Section>

      <Section
        title="Levels"
        right={
          <div className="flex gap-1">
            <Button variant="ghost" className="!px-1.5 !py-0.5 text-xs" onClick={() => addLevel('floor')} title="Add a floor above">
              <Plus size={13} /> Floor
            </Button>
            <Button variant="ghost" className="!px-1.5 !py-0.5 text-xs" onClick={() => addLevel('roof')} title="Add a roof level">
              <Plus size={13} /> Roof
            </Button>
          </div>
        }
      >
        <div className="space-y-1">
          {levels.map((l) => (
            <div
              key={l.id}
              onClick={() => ui.set({ activeLevelId: l.id, selection: null })}
              className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2 py-1.5 text-sm transition ${l.id === levelId ? 'border-cyan-500 bg-cyan-50 dark:bg-cyan-950/60' : 'border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800'}`}
            >
              <input
                className="min-w-0 flex-1 bg-transparent font-medium text-slate-800 outline-none dark:text-slate-100"
                value={l.name}
                onChange={(e) => {
                  const v = e.target.value;
                  mutate((p) => {
                    const x = p.levels.find((y) => y.id === l.id);
                    if (x) x.name = v;
                  });
                }}
                onKeyDown={(e) => e.stopPropagation()}
              />
              <span className="shrink-0 text-[11px] text-slate-500">{formatLength(l.elevation, settings.units)}</span>
              <button
                title={l.visible ? 'Hide in 3D' : 'Show in 3D'}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white"
                onClick={(e) => {
                  e.stopPropagation();
                  mutate((p) => {
                    const x = p.levels.find((y) => y.id === l.id);
                    if (x) x.visible = !x.visible;
                  });
                }}
              >
                {l.visible ? <Eye size={14} /> : <EyeOff size={14} />}
              </button>
              <button
                title="Copy walls & rooms to the level above"
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white"
                onClick={(e) => {
                  e.stopPropagation();
                  copyLevelUp(l.id);
                }}
              >
                <Copy size={14} />
              </button>
              <button
                title="Delete level"
                disabled={project.levels.length <= 1}
                className="text-slate-400 hover:text-red-600 disabled:opacity-30"
                onClick={(e) => {
                  e.stopPropagation();
                  deleteLevel(l.id);
                }}
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
        {(() => {
          const l = project.levels.find((x) => x.id === levelId)!;
          const upd = (fn: (x: typeof l) => void) =>
            mutate((p) => {
              const x = p.levels.find((y) => y.id === l.id);
              if (x) fn(x);
            });
          return (
            <div className="mt-2 grid grid-cols-2 gap-2">
              <LengthInput label="Elevation" value={l.elevation} onChange={(v) => upd((x) => (x.elevation = v))} />
              <LengthInput label="Storey height" value={l.height} onChange={(v) => upd((x) => (x.height = Math.max(0.5, v)))} />
            </div>
          );
        })()}
        <div className="mt-2">
          <Toggle label="Ghost the level below" checked={settings.showGhost} onChange={(v) => settings.update({ showGhost: v })} />
        </div>
      </Section>

      <Section title="Stairs & structure">
        <div className="grid grid-cols-3 gap-1.5">
          {structure.map((c) => (
            <CatalogTile key={c.id} entry={c} />
          ))}
        </div>
      </Section>

      <Section title="Drawing aids">
        <Toggle label="Snap to grid" checked={settings.snapGrid} onChange={(v) => settings.update({ snapGrid: v })} />
        <Toggle label="Angle snapping (15°)" checked={settings.snapAngle} onChange={(v) => settings.update({ snapAngle: v })} />
        <Toggle label="Automatic wall dimensions" checked={settings.showDimensions} onChange={(v) => settings.update({ showDimensions: v })} />
        <Toggle label="Furniture clearance zones" checked={settings.showClearance} onChange={(v) => settings.update({ showClearance: v })} />
        <div className="mt-2 grid grid-cols-2 gap-2">
          <LengthInput label="Grid size" hint="small" value={settings.gridSize} onChange={(v) => settings.update({ gridSize: Math.max(0.01, v) })} />
          <div className="flex items-end">
            <Button className="w-full" onClick={() => ui.set({ showTemplates: true })}>
              <LayoutTemplate size={14} /> Templates
            </Button>
          </div>
        </div>
        <p className="mt-2 flex items-center gap-1 text-[11px] text-slate-500">
          <ArrowUpFromLine size={12} /> Select a wall and drag its diamond handle to curve it.
        </p>
      </Section>
    </div>
  );
}
