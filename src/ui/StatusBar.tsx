import { useEffect, useState } from 'react';
import { CloudUpload, Layers } from 'lucide-react';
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
