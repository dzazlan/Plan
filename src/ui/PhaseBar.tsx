import { useUI } from '../store/uiStore';
import { PHASES } from '../structure/elements';

/** Construction-phase stepper: Foundation → Pillars → Walls → Roof → Ceiling → Finished. */
export default function PhaseBar({ className = '' }: { className?: string }) {
  const phase = useUI((s) => s.phase);
  const set = useUI((s) => s.set);
  return (
    <div className={`flex items-center gap-0.5 rounded-xl border border-slate-200 bg-white/90 p-1 text-[11px] shadow-sm backdrop-blur dark:border-slate-700 dark:bg-slate-800/90 ${className}`}>
      {PHASES.map((p) => (
        <button
          key={p.id}
          title={`${p.name}: ${p.hint}`}
          onClick={() => set({ phase: p.id })}
          className={`whitespace-nowrap rounded-lg px-2 py-1 font-medium transition ${phase === p.id ? 'bg-amber-500 text-white' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700'}`}
        >
          {p.short}
        </button>
      ))}
    </div>
  );
}
