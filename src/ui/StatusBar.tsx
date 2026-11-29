import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, CloudUpload, Layers } from 'lucide-react';
import { useAnalysis } from '../structure/liveAnalysis';
import { useProject, onAutosave } from '../store/projectStore';
import { useSettings, useUI } from '../store/uiStore';
import { useActiveLevelId } from '../store/actions';
import { formatLength } from '../core/units';

export default function StatusBar() {
  const levels = useProject((s) => s.project.levels);
  const counts = {
    w: useProject((s) => s.project.walls.length),
    i: useProject((s) => s.project.items.length),
    p: useProject((s) => s.project.plants.length),
  };
  const cursor = useUI((s) => s.cursor);
  const tool = useUI((s) => s.tool);
  const set = useUI((s) => s.set);
  const units = useSettings((s) => s.units);
  const active = useActiveLevelId();
  const [saved, setSaved] = useState<number | null>(null);
  useEffect(() => {
    const off = onAutosave((t) => setSaved(t));
    return () => {
      off();
    };
  }, []);

  const analysis = useAnalysis((st) => st.a);
  const hasColumns = useProject((st) => st.project.columns.length > 0);
  const errors = analysis?.warnings.filter((w) => w.severity === 'error').length ?? 0;
  const warns = analysis?.warnings.filter((w) => w.severity === 'warn').length ?? 0;
  const openStructure = () => set({ sidebarTab: 'structure', sidebarOpen: true });
  const sorted = [...levels].sort((a, b) => a.elevation - b.elevation);
  return (
    <footer className="flex h-8 shrink-0 items-center gap-3 border-t border-slate-200 bg-white px-3 text-[11.5px] text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
      <div className="flex items-center gap-1">
        <Layers size={13} />
        {sorted.map((l) => (
          <button
            key={l.id}
            onClick={() => set({ activeLevelId: l.id, selection: null })}
            className={`rounded px-1.5 py-0.5 transition ${l.id === active ? 'bg-cyan-600 font-medium text-white' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}
          >
            {l.name}
          </button>
        ))}
      </div>
      <div className="hidden sm:block">Tool: {tool}</div>
      <div className="w-48 truncate">{cursor ? `x ${formatLength(cursor.x, units)} · y ${formatLength(cursor.y, units)}` : ''}</div>
      <div className="flex-1" />
      {analysis && (counts.w > 0 || hasColumns) && (
        <button
          onClick={openStructure}
          title="Structural check (a guide only; a structural engineer must sign off the design). Click to see the details."
          className={`flex items-center gap-1 rounded px-1.5 py-0.5 font-medium transition ${
            errors ? 'bg-red-50 text-red-700 hover:bg-red-100 dark:bg-red-950 dark:text-red-300' : warns ? 'bg-amber-50 text-amber-700 hover:bg-amber-100 dark:bg-amber-950 dark:text-amber-300' : 'text-emerald-600 hover:bg-slate-100 dark:text-emerald-400 dark:hover:bg-slate-800'
          }`}
        >
          {errors || warns ? <AlertTriangle size={13} /> : <CheckCircle2 size={13} />}
          {errors || warns ? `${errors + warns} structural concern${errors + warns === 1 ? '' : 's'}` : 'Structure OK'}
        </button>
      )}
      <div className="hidden md:block">
        {counts.w} walls · {counts.i} items · {counts.p} plants
      </div>
      <div className="flex items-center gap-1" title="Your plan is auto-saved in this browser">
        <CloudUpload size={13} className="text-emerald-500" />
        {saved ? `Saved ${new Date(saved).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Auto-save on'}
      </div>
    </footer>
  );
}
