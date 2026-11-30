import { useState } from 'react';
import { Cable, Droplets, Network, Trash2, Wand2 } from 'lucide-react';
import { useProject, mutate, getProject } from '../../store/projectStore';
import { useSettings, useUI } from '../../store/uiStore';
import { useActiveLevelId } from '../../store/actions';
import type { MepKind } from '../../core/types';
import { CATALOG_BY_ID } from '../../core/catalog';
import { formatLength } from '../../core/units';
import { MEP_KINDS, MEP_ORDER, autoRoute, mepTakeoff, type MepGroup } from '../../mep/mep';
import { Section, Toggle } from '../common';
import { CatalogTile } from './FurnishPanel';

const ELEC_POINTS = ['elec-db', 'elec-outlet', 'light-downlight', 'light-pendant', 'fan-ceiling', 'ac-split-indoor'];
const NET_POINTS = ['net-fiber-box', 'net-rack', 'net-router', 'net-switch', 'net-patch-panel', 'net-socket', 'net-ap', 'net-cctv'];
const PLUMB_POINTS = ['plumb-inlet', 'plumb-heater', 'plumb-drain', 'b-toilet-bidet', 'b-vanity-single', 'k-sink'];

function KindButton({ kind }: { kind: MepKind }) {
  const tool = useUI((s) => s.tool);
  const cur = useUI((s) => s.mepKind);
  const active = tool === 'mep' && cur === kind;
  const k = MEP_KINDS[kind];
  return (
    <button
      onClick={() => useUI.getState().set({ tool: active ? 'select' : 'mep', mepKind: kind, selection: null })}
      className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left text-xs transition ${active ? 'border-cyan-500 bg-cyan-50 ring-1 ring-cyan-500 dark:bg-cyan-950' : 'border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800'}`}
      title={`Draw ${k.label.toLowerCase()} (${k.size})`}
    >
      <svg width="22" height="8" className="shrink-0">
        <line x1="1" y1="4" x2="21" y2="4" stroke={k.color} strokeWidth="2.5" strokeDasharray={k.dash?.join(' ')} />
      </svg>
      <span className="font-medium text-slate-700 dark:text-slate-200">{k.short}</span>
    </button>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-2 py-0.5 text-xs">
      <span className="text-slate-500">{label}</span>
      <span className="font-medium tabular-nums text-slate-800 dark:text-slate-100">{value}</span>
    </div>
  );
}

export default function ServicesPanel() {
  const project = useProject((s) => s.project);
  const levelId = useActiveLevelId();
  const units = useSettings((s) => s.units);
  const showElectrical = useSettings((s) => s.showElectrical);
  const showPlumbing = useSettings((s) => s.showPlumbing);
  const showNetwork = useSettings((s) => s.showNetwork);
  const update = useSettings((s) => s.update);
  const [confirmClear, setConfirmClear] = useState<null | MepGroup>(null);
  const t = mepTakeoff(project);
  const onLevel = project.mep.filter((r) => r.levelId === levelId);

  const auto = (group: MepGroup) => {
    const p = getProject();
    const { runs, missing } = autoRoute(p, levelId, group);
    if (missing.length) {
      useUI.getState().notify(`Add ${missing.join(', ')} on this level first`);
      if (!runs.length) return;
    }
    if (!runs.length) {
      useUI.getState().notify(group === 'electrical' ? 'No sockets, switches, lights or AC on this level yet' : group === 'network' ? 'No LAN sockets, access points, cameras or fibre box on this level yet' : 'No plumbing fixtures on this level yet');
      return;
    }
    mutate((d) => {
      d.mep = d.mep.filter((r) => r.levelId !== levelId || MEP_KINDS[r.kind].group !== group);
      d.mep.push(...runs);
    });
    update(group === 'electrical' ? { showElectrical: true } : group === 'network' ? { showNetwork: true } : { showPlumbing: true });
    if (!missing.length) useUI.getState().notify(`Drew ${runs.length} ${group} runs. Edit or redraw any of them.`);
  };

  const clear = (group: MepGroup) => {
    if (confirmClear !== group) {
      setConfirmClear(group);
      return;
    }
    mutate((d) => {
      d.mep = d.mep.filter((r) => r.levelId !== levelId || MEP_KINDS[r.kind].group !== group);
    });
    setConfirmClear(null);
  };

  const count = (g: MepGroup) => onLevel.filter((r) => MEP_KINDS[r.kind].group === g).length;

  return (
    <div>
      <Section title="Electrical plan" right={<Cable size={14} className="text-red-600" />}>
        <Toggle label="Show electrical layer" checked={showElectrical} onChange={(v) => update({ showElectrical: v })} />
        <div className="mt-1 grid grid-cols-2 gap-1.5">
          <KindButton kind="power" />
          <KindButton kind="lighting" />
        </div>
        <div className="mt-2 grid grid-cols-3 gap-1.5">
          {ELEC_POINTS.map((id) => CATALOG_BY_ID[id] && <CatalogTile key={id} entry={CATALOG_BY_ID[id]} />)}
        </div>
        <div className="mt-2 flex gap-1.5">
          <button onClick={() => auto('electrical')} className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-cyan-600 px-2 py-1.5 text-xs font-medium text-white hover:bg-cyan-700">
            <Wand2 size={13} /> Auto-wire from DB
          </button>
          {count('electrical') > 0 && (
            <button onClick={() => clear('electrical')} className="flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-1.5 text-xs hover:bg-red-50 hover:text-red-700 dark:border-slate-600" title="Remove electrical runs on this level">
              <Trash2 size={13} /> {confirmClear === 'electrical' ? 'Click again' : 'Clear'}
            </button>
          )}
        </div>
      </Section>

      <Section title="Plumbing plan" right={<Droplets size={14} className="text-blue-600" />}>
        <Toggle label="Show plumbing layer" checked={showPlumbing} onChange={(v) => update({ showPlumbing: v })} />
        <div className="mt-1 grid grid-cols-2 gap-1.5">
          <KindButton kind="cold" />
          <KindButton kind="hot" />
          <KindButton kind="drain" />
          <KindButton kind="vent" />
        </div>
        <div className="mt-2 grid grid-cols-3 gap-1.5">
          {PLUMB_POINTS.map((id) => CATALOG_BY_ID[id] && <CatalogTile key={id} entry={CATALOG_BY_ID[id]} />)}
        </div>
        <div className="mt-2 flex gap-1.5">
          <button onClick={() => auto('plumbing')} className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-cyan-600 px-2 py-1.5 text-xs font-medium text-white hover:bg-cyan-700">
            <Wand2 size={13} /> Auto-connect fixtures
          </button>
          {count('plumbing') > 0 && (
            <button onClick={() => clear('plumbing')} className="flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-1.5 text-xs hover:bg-red-50 hover:text-red-700 dark:border-slate-600" title="Remove plumbing runs on this level">
              <Trash2 size={13} /> {confirmClear === 'plumbing' ? 'Click again' : 'Clear'}
            </button>
          )}
        </div>
        <p className="mt-2 text-[11px] leading-snug text-slate-500">
          Green dots are connected fixtures and points. Dashed amber rings still need a line. Auto-connect routes cold water from the water main, hot water from the heater and drains to the nearest floor drain or gully.
        </p>
      </Section>

      <Section title="Network & data" right={<Network size={14} className="text-violet-600" />}>
        <Toggle label="Show network layer" checked={showNetwork} onChange={(v) => update({ showNetwork: v })} />
        <div className="mt-1 grid grid-cols-2 gap-1.5">
          <KindButton kind="data" />
          <KindButton kind="fiber" />
        </div>
        <div className="mt-2 grid grid-cols-3 gap-1.5">
          {NET_POINTS.map((id) => CATALOG_BY_ID[id] && <CatalogTile key={id} entry={CATALOG_BY_ID[id]} />)}
        </div>
        <div className="mt-2 flex gap-1.5">
          <button onClick={() => auto('network')} className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-cyan-600 px-2 py-1.5 text-xs font-medium text-white hover:bg-cyan-700">
            <Wand2 size={13} /> Auto-cable from rack
          </button>
          {count('network') > 0 && (
            <button onClick={() => clear('network')} className="flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-1.5 text-xs hover:bg-red-50 hover:text-red-700 dark:border-slate-600" title="Remove network runs on this level">
              <Trash2 size={13} /> {confirmClear === 'network' ? 'Click again' : 'Clear'}
            </button>
          )}
        </div>
        <p className="mt-2 text-[11px] leading-snug text-slate-500">
          Auto-cable runs a Cat6 home run from the rack (or the switch or router if there is no rack) to every LAN socket, access point and camera, and a fibre drop from the fibre wall box to the rack. A socket with two ports counts as two cables.
        </p>
        {t.network.switchPortsNeeded > 0 && t.network.switchPorts > 0 && t.network.switchPortsNeeded > t.network.switchPorts && (
          <p className="mt-1.5 rounded bg-amber-50 px-2 py-1 text-[11px] text-amber-800 dark:bg-amber-950 dark:text-amber-200">
            {t.network.switchPortsNeeded} cables need {t.network.switchPortsNeeded} switch ports, but the switches here have {t.network.switchPorts}. Use a bigger switch or add one.
          </p>
        )}
      </Section>

      <Section title="Takeoff (all levels)">
        {MEP_ORDER.map((k) => (
          <Row key={k} label={`${MEP_KINDS[k].short} · ${MEP_KINDS[k].size}`} value={formatLength(t.length[k], units)} />
        ))}
        <div className="my-1.5 border-t border-slate-200 dark:border-slate-700" />
        <Row label="Socket outlets" value={String(t.points.socket)} />
        <Row label="Switches" value={String(t.points.switch)} />
        <Row label="Light points" value={String(t.points.light)} />
        <Row label="AC points" value={String(t.points.ac)} />
        <Row label="Data / TV points" value={String(t.points.data)} />
        <Row label="Distribution boards" value={String(t.boards)} />
        <Row label="LAN ports (Cat6 runs)" value={`${t.network.lanPorts} on ${t.network.faceplates} plates`} />
        <Row label="Access points · cameras" value={`${t.network.aps} · ${t.network.cameras}`} />
        <Row label="Racks · patch panels · switches" value={`${t.network.racks} · ${t.network.patchPanels} · ${t.network.switches}`} />
        <Row label="Routers · fibre boxes" value={`${t.network.routers} · ${t.network.fiberBoxes}`} />
        <Row label="Suggested circuits" value={`${t.circuits.power} power · ${t.circuits.lighting} lighting`} />
        {t.fixtures.length > 0 && <div className="my-1.5 border-t border-slate-200 dark:border-slate-700" />}
        {t.fixtures.map((f) => (
          <Row key={f.label} label={f.label} value={String(f.count)} />
        ))}
        <p className="mt-2 text-[11px] text-slate-500">Lengths include drops from the ceiling to each point and fixture tails. Prices and labour are in the Estimate tab.</p>
      </Section>
    </div>
  );
}
