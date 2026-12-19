import { useEffect, useState } from 'react';
import { Eraser, Paintbrush, Trees } from 'lucide-react';
import { PLANTS } from '../../core/catalog';
import { TERRAIN_KINDS, patternCanvas } from '../../core/materials';
import type { PlantSpecies, TerrainKind } from '../../core/types';
import { useUI } from '../../store/uiStore';
import { useProject, mutate } from '../../store/projectStore';
import { plantThumbnail } from '../../view3d/thumbnails';
import { Button, Section } from '../common';
import { formatLength } from '../../core/units';
import { useSettings } from '../../store/uiStore';
import { addLevel } from '../../store/actions';

function PlantThumb({ species }: { species: PlantSpecies }) {
  const [src, setSrc] = useState<string>();
  useEffect(() => {
    let alive = true;
    plantThumbnail(species).then((u) => alive && setSrc(u));
    return () => {
      alive = false;
    };
  }, [species]);
  if(src==="") return <div className="grid h-full place-items-center text-teal-600"><Trees size={26}/></div>;
  return src ? <img src={src} alt="" className="h-full w-full object-contain" draggable={false} /> : <div className="h-full w-full animate-pulse rounded bg-emerald-50 dark:bg-slate-800" />;
}

export default function GardenPanel() {
  const ui = useUI();
  const units = useSettings((s) => s.units);
  const site = useProject((s) => s.project.site);
  const plantCount = useProject((s) => s.project.plants.length);
  const levels = useProject((s) => s.project.levels);
  void addLevel;

  const lowest = [...levels].sort((a, b) => a.elevation - b.elevation)[0];
  const goGround = () => {
    if (ui.activeLevelId !== lowest.id) ui.set({ activeLevelId: lowest.id });
  };

  return (
    <div>
      <Section title="Tropical plants" right={<span className="text-[10px] text-slate-400">{plantCount} planted</span>}>
        <div className="grid grid-cols-3 gap-1.5">
          {PLANTS.map((p) => {
            const active = ui.tool === 'plant' && ui.placePlant === p.id;
            return (
              <button
                key={p.id}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData('application/x-fps', JSON.stringify({ type: 'plant', id: p.id }));
                  e.dataTransfer.effectAllowed = 'copy';
                }}
                onClick={() => {
                  goGround();
                  ui.set({ sidebarOpen:window.innerWidth>=768, tool: active ? 'select' : 'plant', placePlant: p.id, selection: null });
                }}
                data-tip={`${p.name} (${p.local}) · ~${formatLength(p.height, units)} tall`}
                className={`tip flex flex-col overflow-hidden rounded-lg border text-left transition ${active ? 'border-emerald-500 ring-1 ring-emerald-500' : 'border-slate-200 hover:border-slate-300 dark:border-slate-700'}`}
              >
                <div className="aspect-square w-full bg-gradient-to-b from-sky-50 to-emerald-50 p-1 dark:from-slate-800 dark:to-slate-900">
                  <PlantThumb species={p.id} />
                </div>
                <div className="px-1.5 py-1">
                  <div className="truncate text-[10.5px] font-medium text-slate-700 dark:text-slate-200">{p.name.split(' (')[0]}</div>
                  <div className="truncate text-[9.5px] text-slate-400">{p.local}</div>
                </div>
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-[11px] text-slate-500">Click to plant, or drag across the plan to paint a row. Plants use instanced rendering, so large gardens stay fast.</p>
      </Section>

      <Section title="Ground brushes">
        <div className="grid grid-cols-3 gap-1.5">
          {(Object.keys(TERRAIN_KINDS) as TerrainKind[]).map((k) => {
            const active = ui.tool === 'terrain' && ui.terrainKind === k;
            return (
              <button
                key={k}
                onClick={() => {
                  goGround();
                  ui.set({ tool: active ? 'select' : 'terrain', terrainKind: k, selection: null });
                }}
                className={`overflow-hidden rounded-lg border text-[10.5px] transition ${active ? 'border-emerald-500 ring-1 ring-emerald-500' : 'border-slate-200 dark:border-slate-700'}`}
              >
                <div className="h-9" style={{ backgroundImage: `url(${patternCanvas(`terrain-${k}`, undefined, 128).toDataURL()})`, backgroundSize: '64px' }} />
                <div className="flex items-center justify-center gap-1 py-0.5 text-slate-600 dark:text-slate-300">
                  <Paintbrush size={10} />
                  {TERRAIN_KINDS[k].name}
                </div>
              </button>
            );
          })}
        </div>
        <div className="mt-2 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
          Brush
          <input type="range" min={0.2} max={4} step={0.1} value={ui.brushRadius} onChange={(e) => ui.set({ brushRadius: parseFloat(e.target.value) })} className="flex-1 accent-emerald-600" />
          <span className="w-14 text-right">{formatLength(ui.brushRadius * 2, units)}</span>
        </div>
        <div className="mt-2 flex gap-2">
          <Button
            className="flex-1"
            variant={ui.tool === 'erase-terrain' ? 'primary' : 'default'}
            onClick={() => {
              goGround();
              ui.set({ tool: ui.tool === 'erase-terrain' ? 'select' : 'erase-terrain' });
            }}
          >
            <Eraser size={14} /> Eraser
          </Button>
          <Button
            className="flex-1"
            variant="danger"
            onClick={() =>
              mutate((p) => {
                p.terrain = [];
              })
            }
          >
            Clear ground
          </Button>
        </div>
      </Section>

      <Section title="Site surface">
        <div className="grid grid-cols-3 gap-1.5">
          {(Object.keys(TERRAIN_KINDS) as TerrainKind[]).map((k) => (
            <button
              key={k}
              onClick={() =>
                mutate((p) => {
                  p.site.ground = k;
                })
              }
              className={`rounded-lg border px-1 py-1.5 text-[11px] transition ${site.ground === k ? 'border-cyan-500 bg-cyan-50 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-200' : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'}`}
            >
              {TERRAIN_KINDS[k].name}
            </button>
          ))}
        </div>
        <p className="mt-2 flex items-center gap-1 text-[11px] text-slate-500">
          <Trees size={12} /> Landscaping lives on the ground level and shows in 3D and on exports.
        </p>
      </Section>
    </div>
  );
}
