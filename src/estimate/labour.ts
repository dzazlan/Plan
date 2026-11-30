import type { LabourRow, LabourTrade, Project } from '../core/types';
import type { Takeoff } from './estimate';
import { catalogEntry } from '../core/catalog';

export const TRADE_NAMES: Record<LabourTrade, string> = {
  mason: 'Mason',
  tiler: 'Tiler',
  carpenter: 'Carpenter',
  electrician: 'Electrician',
  plumber: 'Plumber',
  painter: 'Painter',
  helper: 'Helper / labourer',
  custom: 'Other',
};

// Typical Malé day rates in MVR (2026). Editable per project.
const DEFAULT_RATE: Record<LabourTrade, number> = { mason: 650, tiler: 600, carpenter: 600, electrician: 700, plumber: 700, painter: 500, helper: 350, custom: 500 };
const DEFAULT_CREW: Record<LabourTrade, number> = { mason: 3, tiler: 2, carpenter: 2, electrician: 2, plumber: 1, painter: 2, helper: 2, custom: 1 };

export function defaultLabour(): LabourRow[] {
  return (['mason', 'helper', 'tiler', 'carpenter', 'electrician', 'plumber', 'painter'] as LabourTrade[]).map((t) => ({
    id: `lab-${t}`,
    trade: t,
    name: TRADE_NAMES[t],
    workers: DEFAULT_CREW[t],
    rate: DEFAULT_RATE[t],
    per: 'day',
    hoursPerDay: 8,
    days: null,
  }));
}

export const labourRows = (p: Project): LabourRow[] => p.labour ?? defaultLabour();

/** Worker-days of effort per trade, from site productivity rules of thumb. */
export function workerDays(p: Project, t: Takeoff): Record<LabourTrade, number> {
  const w = t.work;
  const m = t.mep;
  const mason = w.blockM2 / 10 + w.plasterM2 / 15 + w.concreteM3 / 2;
  let builtIn = 0;
  let loose = 0;
  for (const it of p.items) {
    const c = catalogEntry(it.catalogId);
    if (c.group === 'build') continue;
    if (c.furnCategory === 'Kitchen & Appliances' || c.furnCategory === 'Wardrobes & Storage' || c.furnCategory === 'Bathroom') builtIn += Math.max(0.3, it.width) * 0.5;
    else loose += 0.1;
  }
  const points = m.points.socket + m.points.switch + m.points.light + m.points.ac + m.points.data;
  const fixtures = m.fixtures.reduce((s, f) => s + f.count, 0);
  return {
    mason,
    helper: mason * 0.6,
    tiler: w.tileM2 / 8,
    carpenter: w.ceilingM2 / 12 + w.openings * 0.5 + builtIn + loose,
    electrician: points * 0.25 + m.boards * 1 + (m.length.power + m.length.lighting) / 60 + (m.network.lanPorts + m.network.poeDevices) * 0.2 + m.network.racks * 1 + (m.length.data + m.length.fiber) / 80,
    plumber: fixtures * 0.75 + (m.length.cold + m.length.hot + m.length.drain + m.length.vent) / 25,
    painter: w.paintM2 / 40,
    custom: 0,
  };
}

export interface LabourLine extends LabourRow {
  autoDays: number;
  effDays: number;
  total: number;
}

export function labourLines(p: Project, t: Takeoff): LabourLine[] {
  const wd = workerDays(p, t);
  return labourRows(p).map((r) => {
    const autoDays = Math.ceil(((wd[r.trade] ?? 0) / Math.max(1, r.workers)) * 2) / 2;
    const effDays = r.days ?? autoDays;
    const perDay = r.per === 'hour' ? r.rate * r.hoursPerDay : r.rate;
    return { ...r, autoDays, effDays, total: r.workers * perDay * effDays };
  });
}
