import { lazy, Suspense, useEffect, useState } from 'react';
import Toolbar from './ui/Toolbar';
import Sidebar from './ui/Sidebar';
import StatusBar from './ui/StatusBar';
import Inspector from './ui/Inspector';
import Editor2D from './editor2d/Editor2D';
import { ExportModal, HelpModal, SettingsModal, TemplatesModal } from './ui/Modals';
import { useSettings, useUI, type Tool } from './store/uiStore';
import { useProject } from './store/projectStore';
import { deleteSelection, duplicateSelection, nudgeSelection, rotateSelection } from './store/actions';
import { saveProjectFile, readProjectFile } from './io/projectFile';
import { importModelFile } from './io/importModel';
import { formatOf } from './io/modelStore';
import { registry } from './core/registry';
import ErrorBoundary from './ui/ErrorBoundary';
import './structure/liveAnalysis';

const View3D = lazy(() => import('./view3d/View3D'));
const MapView = lazy(() => import('./map/MapView'));

const TOOL_KEYS: Record<string, Tool> = { v: 'select', w: 'wall', c: 'arc', r: 'rect', f: 'room', d: 'dimension', t: 'label', m: 'measure', h: 'pan', p: 'column' };

function useGlobalKeys() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      const ui = useUI.getState();
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (mod && k === 'z' && !e.shiftKey) {
        e.preventDefault();
        useProject.getState().undo();
        return;
      }
      if (mod && (k === 'y' || (k === 'z' && e.shiftKey))) {
        e.preventDefault();
        useProject.getState().redo();
        return;
      }
      if (mod && k === 's') {
        e.preventDefault();
        saveProjectFile(useProject.getState().project);
        return;
      }
      if (mod && k === 'd') {
        e.preventDefault();
        duplicateSelection();
        return;
      }
      if (mod) return;
      // in walk mode, WASD belongs to the camera
      const walking = ui.cameraMode === 'walk' && (ui.view === '3d' || ui.view === 'split');
      if (walking && ['w', 'a', 's', 'd', 'q', 'e', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) return;
      if (e.key === '?' || (e.shiftKey && k === '/')) {
        ui.set({ showHelp: !ui.showHelp });
        return;
      }
      if (e.key === 'Escape') {
        if (ui.tool !== 'select') ui.setTool('select');
        else ui.select(null);
        ui.set({ measure3d: false });
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (ui.selection) {
          e.preventDefault();
          deleteSelection();
        }
        return;
      }
      if (e.key.startsWith('Arrow') && ui.selection) {
        e.preventDefault();
        const step = (e.shiftKey ? 10 : 1) * useSettings.getState().gridSize;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        nudgeSelection(dx, dy);
        return;
      }
      if ((k === 'q' || k === 'e') && ui.selection) {
        rotateSelection(k === 'q' ? -15 : 15);
        return;
      }
      if (k === '1') return ui.set({ view: '2d' });
      if (k === '2') return ui.set({ view: 'split' });
      if (k === '3') return ui.set({ view: '3d' });
      if (k === '4') return ui.set({ view: 'map' });
      const tool = TOOL_KEYS[k];
      if (tool) {
        if (['wall', 'arc', 'rect', 'room', 'dimension', 'label', 'measure', 'column'].includes(tool) && ui.view === '3d') ui.set({ view: 'split' });
        ui.setTool(ui.tool === tool && tool !== 'select' ? 'select' : tool);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

function useTheme() {
  const theme = useSettings((s) => s.theme);
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);
}

function Toast() {
  const toast = useUI((s) => s.toast);
  if (!toast) return null;
  return <div className="pointer-events-none fixed bottom-12 left-1/2 z-[60] -translate-x-1/2 rounded-full bg-slate-900 px-4 py-2 text-sm text-white shadow-lg dark:bg-white dark:text-slate-900">{toast}</div>;
}

function Loading({ label }: { label: string }) {
  return <div className="grid h-full w-full place-items-center bg-slate-100 text-sm text-slate-500 dark:bg-slate-950">{label}</div>;
}

export default function App() {
  useGlobalKeys();
  useTheme();
  const view = useUI((s) => s.view);
  const ui = useUI();
  const [fileDrag, setFileDrag] = useState(false);

  // first visit: offer templates
  useEffect(() => {
    const p = useProject.getState().project;
    if (!p.walls.length && !p.items.length && !localStorage.getItem('fps.seenTemplates')) {
      localStorage.setItem('fps.seenTemplates', '1');
      useUI.getState().set({ showTemplates: true });
    }
  }, []);

  const onDrop = async (e: React.DragEvent) => {
    setFileDrag(false);
    if (!e.dataTransfer.files.length) return;
    e.preventDefault();
    for (const f of Array.from(e.dataTransfer.files)) {
      if (formatOf(f.name)) await importModelFile(f);
      else if (f.name.toLowerCase().endsWith('.json')) {
        try {
          const p = await readProjectFile(f);
          useProject.getState().load(p);
          useUI.getState().set({ selection: null, activeLevelId: p.levels[0].id });
          window.setTimeout(() => registry.fit2d?.(), 60);
        } catch (err) {
          useUI.getState().notify((err as Error).message);
        }
      } else useUI.getState().notify(`Can't open ${f.name}. Drop .glb/.gltf/.obj models or .json projects`);
    }
  };

  const show2d = view === '2d' || view === 'split';
  const show3d = view === '3d' || view === 'split';

  return (
    <div
      className="flex h-full flex-col bg-slate-100 text-slate-900 dark:bg-slate-950 dark:text-slate-100"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setFileDrag(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setFileDrag(false);
      }}
      onDrop={onDrop}
    >
      <Toolbar />
      <div className="flex min-h-0 flex-1">
        <Sidebar />
        <main className="relative flex min-w-0 flex-1">
          {view === 'map' ? (
            <div className="relative min-w-0 flex-1">
              <ErrorBoundary label="map">
                <Suspense fallback={<Loading label="Loading map…" />}>
                  <MapView />
                </Suspense>
              </ErrorBoundary>
            </div>
          ) : (
            <>
              {show2d && (
                <div className={`relative min-w-0 ${show3d ? 'w-1/2 border-r border-slate-200 dark:border-slate-800' : 'flex-1'}`}>
                  <Editor2D />
                </div>
              )}
              {show3d && (
                <div className="relative min-w-0 flex-1">
                  <ErrorBoundary label="3D view">
                    <Suspense fallback={<Loading label="Loading 3D engine…" />}>
                      <View3D />
                    </Suspense>
                  </ErrorBoundary>
                </div>
              )}
            </>
          )}
          {view !== 'map' && (
            <div className={`pointer-events-none absolute inset-y-0 right-0 ${show3d && show2d ? 'w-1/2' : 'w-full'}`}>
              <div className="relative h-full">
                <Inspector />
              </div>
            </div>
          )}
          {fileDrag && (
            <div className="pointer-events-none absolute inset-3 z-40 grid place-items-center rounded-2xl border-4 border-dashed border-cyan-500 bg-cyan-500/10 text-lg font-semibold text-cyan-700 dark:text-cyan-300">
              Drop a .glb / .gltf / .obj model or a .json project
            </div>
          )}
        </main>
      </div>
      <StatusBar />
      {ui.showHelp && <HelpModal />}
      {ui.showSettings && <SettingsModal />}
      {ui.showTemplates && <TemplatesModal />}
      {ui.showExport && <ExportModal />}
      <Toast />
    </div>
  );
}
