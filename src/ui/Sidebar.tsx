import HomeGuide from "./panels/HomeGuide";
import {House} from "lucide-react";
import SolarPanel from "./panels/SolarPanel";
import {Sun} from "lucide-react";
import { lazy, Suspense } from 'react';
import { Calculator, Cable, Landmark, ChevronsLeft, ChevronsRight, Hammer, Map as MapIcon, ScanLine, Sofa, TreePalm } from 'lucide-react';
import { useUI, type SidebarTab } from '../store/uiStore';
import BuildPanel from './panels/BuildPanel';
import FurnishPanel from './panels/FurnishPanel';
import GardenPanel from './panels/GardenPanel';
import MapPanel from './panels/MapPanel';
import EstimatePanel from './panels/EstimatePanel';
import ServicesPanel from './panels/ServicesPanel';
import StructurePanel from './panels/StructurePanel';

const ScanPanel = lazy(() => import('./panels/ScanPanel'));

const TABS: { id: SidebarTab; label: string; icon: React.ReactNode }[] = [
  { id: "guide", label: "Guide", icon: <House size={18}/> },
  { id: 'build', label: 'Build', icon: <Hammer size={18} /> },
  { id: 'structure', label: 'Structure', icon: <Landmark size={18} /> },
  { id: 'furnish', label: 'Furnish', icon: <Sofa size={18} /> },
  { id: "solar", label: "Solar", icon: <Sun size={19}/> },
  { id: 'services', label: 'MEP', icon: <Cable size={18} /> },
  { id: 'garden', label: 'Garden', icon: <TreePalm size={18} /> },
  { id: 'map', label: 'Map', icon: <MapIcon size={18} /> },
  { id: 'scan', label: 'Scan', icon: <ScanLine size={18} /> },
  { id: 'estimate', label: 'Estimate', icon: <Calculator size={18} /> },
];

export default function Sidebar() {
  const tab = useUI((s) => s.sidebarTab);
  const open = useUI((s) => s.sidebarOpen);
  const set = useUI((s) => s.set);
  return (
    <aside className="relative max-md:z-40 flex h-full shrink-0 border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <nav className="studio-nav overflow-y-auto flex w-16 flex-col items-center gap-1 border-r border-slate-200 py-2 dark:border-slate-800">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => set({ sidebarTab: t.id, sidebarOpen: tab === t.id ? !open : true })}
            className={`flex w-14 flex-col items-center gap-0.5 rounded-lg py-1.5 text-[10px] font-medium transition ${
              tab === t.id && open ? 'bg-cyan-50 text-cyan-700 dark:bg-cyan-950 dark:text-cyan-300' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
            }`}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
        <div className="flex-1" />
        <button onClick={() => set({ sidebarOpen: !open })} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800" title={open ? 'Collapse panel' : 'Expand panel'}>
          {open ? <ChevronsLeft size={18} /> : <ChevronsRight size={18} />}
        </button>
      </nav>
      {open && (
        <div className="max-md:absolute max-md:left-16 max-md:inset-y-0 max-md:bg-white dark:max-md:bg-slate-900 w-80 max-w-[calc(100vw-4rem)] overflow-y-auto overscroll-contain">
          <Suspense fallback={<div className="p-4 text-sm text-slate-500">Loading…</div>}>
            {tab === "guide" && <HomeGuide/>}
            {tab === "solar" && <SolarPanel />}
            {tab === 'build' && <BuildPanel />}
            {tab === 'structure' && <StructurePanel />}
            {tab === 'furnish' && <FurnishPanel />}
            {tab === 'services' && <ServicesPanel />}
            {tab === 'garden' && <GardenPanel />}
            {tab === 'map' && <MapPanel />}
            {tab === 'scan' && <ScanPanel />}
            {tab === 'estimate' && <EstimatePanel />}
          </Suspense>
        </div>
      )}
    </aside>
  );
}
