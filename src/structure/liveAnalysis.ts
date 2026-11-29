import { create } from 'zustand';
import { getProject, mutate, useProject } from '../store/projectStore';
import { useUI } from '../store/uiStore';
import { analyzeStructure, applyAutoSizing, type Analysis } from './analysis';

/**
 * Runs the structural check shortly after every edit, shares the result with the UI, and — when
 * auto-sizing is on — writes load-based footing and pillar sizes back into the plan (without an undo step).
 */
export const useAnalysis = create<{ a: Analysis | null }>(() => ({ a: null }));

let timer: number | undefined;

function run() {
  if (useUI.getState().dragging) {
    schedule();
    return;
  }
  const p = getProject();
  let a = analyzeStructure(p);
  if (p.structure.autoSize) {
    const probe = structuredClone(p);
    if (applyAutoSizing(probe, a)) {
      mutate((d) => {
        applyAutoSizing(d, a);
      }, { record: false });
      a = analyzeStructure(getProject());
    }
  }
  useAnalysis.setState({ a });
}

function schedule(delay = 350) {
  window.clearTimeout(timer);
  timer = window.setTimeout(run, delay);
}

useProject.subscribe((s, prev) => {
  if (s.project !== prev.project) schedule();
});
schedule(50);
