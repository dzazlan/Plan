import { useEffect, useState } from 'react';
import { BoxSelect, Columns2, Download, FilePlus2, FolderOpen, Hand, HelpCircle, Map as MapIcon, Moon, MousePointer2, Redo2, Save, Settings, Square, Sun, Undo2, Box, Circle } from 'lucide-react';
import { useProject } from '../store/projectStore';
import { useSettings, useUI, type ViewMode } from '../store/uiStore';
import { IconButton, Segmented } from './common';
import { saveProjectFile, readProjectFile } from '../io/projectFile';
import { pickFile } from '../io/download';
import { stopRecording } from '../io/exporters';
import { registry } from '../core/registry';

export default function Toolbar() {
  const { undo, redo, past, future, project, load, mutate } = useProject();
  const settings = useSettings();
  const ui = useUI();
  const [name, setName] = useState(project.name);
  useEffect(() => setName(project.name), [project.name]);

  const open = async () => {
    const f = await pickFile('.json,application/json');
    if (!f) return;
    try {
      const p = await readProjectFile(f);
      load(p);
      ui.set({ selection: null, activeLevelId: p.levels[0].id });
      window.setTimeout(() => registry.fit2d?.(), 60);
      ui.notify(`Opened “${p.name}”`);
    } catch (e) {
      ui.notify((e as Error).message);
    }
  };

  const views: { value: ViewMode; label: React.ReactNode; title: string }[] = [
    { value: '2d', label: <><Square size={13} /> 2D</>, title: '2D only (1)' },
    { value: 'split', label: <><Columns2 size={13} /> Split</>, title: '2D + live 3D (2)' },
    { value: '3d', label: <><Box size={13} /> 3D</>, title: '3D only (3)' },
    { value: 'map', label: <><MapIcon size={13} /> Map</>, title: 'Satellite map (4)' },
  ];

  return (
    <header className="flex h-12 shrink-0 items-center gap-1 border-b border-slate-200 bg-white px-2 dark:border-slate-800 dark:bg-slate-900">
      <IconButton title={settings.theme === 'dark' ? 'Light theme' : 'Dark theme'} onClick={() => settings.update({ theme: settings.theme === 'dark' ? 'light' : 'dark' })}>
        {settings.theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
      </IconButton>
      <IconButton title="Settings" onClick={() => ui.set({ showSettings: true })}>
        <Settings size={18} />
      </IconButton>
      <select aria-label="Editor view" className="sm:hidden bg-transparent text-sm" value={ui.view} onChange={e=>ui.set({view:e.target.value as ViewMode})}>{views.map(v=><option key={v.value} value={v.value}>{v.value.toUpperCase()}</option>)}</select>
      <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto py-1">
      <div className="mr-1 flex items-center gap-2 pl-1">
        <svg viewBox="0 0 64 64" className="h-7 w-7 shrink-0">
          <rect width="64" height="64" rx="14" fill="#10776e" />
          <path d="M14 46V22l18-10 18 10v24H38V32H26v14z" fill="none" stroke="#fff" strokeWidth="4" strokeLinejoin="round" />
        </svg>
        <strong className="hidden xl:block tracking-tight text-lg">Plan</strong>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => name !== project.name && mutate((p) => void (p.name = name || 'Untitled plan'))}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
          }}
          className="hidden w-44 truncate rounded-md bg-transparent px-1.5 py-1 text-sm font-semibold text-slate-800 outline-none hover:bg-slate-100 focus:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800 dark:focus:bg-slate-800 min-[1100px]:block"
          title="Project name"
        />
      </div>
      <IconButton title="New / templates" onClick={() => ui.set({ showTemplates: true })}>
        <FilePlus2 size={18} />
      </IconButton>
      <IconButton title="Open project file" onClick={open}>
        <FolderOpen size={18} />
      </IconButton>
      <IconButton title="Save project file" shortcut="Ctrl+S" onClick={() => saveProjectFile(project)}>
        <Save size={18} />
      </IconButton>
      <IconButton title="Export PDF / PNG / SVG / 3D / video" onClick={() => ui.set({ showExport: true })}>
        <Download size={18} />
      </IconButton>
      <div className="mx-1 h-6 w-px bg-slate-200 dark:bg-slate-700" />
      <IconButton title="Undo" shortcut="Ctrl+Z" onClick={undo} disabled={!past.length}>
        <Undo2 size={18} />
      </IconButton>
      <IconButton title="Redo" shortcut="Ctrl+Y" onClick={redo} disabled={!future.length}>
        <Redo2 size={18} />
      </IconButton>
      <div className="mx-1 h-6 w-px bg-slate-200 dark:bg-slate-700" />
      <IconButton title="Select" shortcut="V" active={ui.tool === 'select'} onClick={() => ui.setTool('select')}>
        <MousePointer2 size={18} />
      </IconButton>
      <IconButton title="Box select furniture" active={ui.tool==='marquee'} onClick={()=>{
        ui.setTool(ui.tool==='marquee'?'select':'marquee');
        ui.set({view:ui.view==='split'?'split':'2d',sidebarOpen:window.innerWidth>=768 && ui.sidebarOpen});
      }}><BoxSelect size={18}/></IconButton>
      <IconButton title="Pan"  shortcut="H" active={ui.tool === 'pan'} onClick={() => ui.setTool('pan')}>
        <Hand size={18} />
      </IconButton>

      <div className="flex-1" />
      {ui.recording && (
        <button onClick={stopRecording} className="mr-2 flex items-center gap-1.5 rounded-full bg-rose-600 px-3 py-1 text-xs font-semibold text-white shadow">
          <Circle size={10} className="animate-pulse fill-white" /> Stop recording
        </button>
      )}
      <div className="hidden sm:block">
        <Segmented value={ui.view} onChange={(v) => ui.set({ view: v })} options={views} />
      </div>
      <div className="flex-1" />

      <div className="hidden xl:block">
        <Segmented
          small
          value={settings.units}
          onChange={(v) => settings.update({ units: v })}
          options={[
            { value: 'hybrid', label: 'ft.in + cm', title: 'Smart hybrid: ≥ 1 ft in feet/inches, smaller in cm' },
            { value: 'metric', label: 'm', title: 'Metric' },
            { value: 'imperial', label: 'ft', title: 'Imperial' },
          ]}
        />
      </div>
      <div className="ml-1 hidden xl:block">
        <Segmented small value={settings.currency} onChange={(v) => settings.update({ currency: v })} options={[{ value: 'MVR', label: 'MVR' }, { value: 'USD', label: 'USD' }]} />
      </div>
      <IconButton title="Shortcuts & help" shortcut="?" onClick={() => ui.set({ showHelp: true })}>
        <HelpCircle size={18} />
      </IconButton>
      </div>
    </header>
  );
}
