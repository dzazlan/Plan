import { useMemo, useState } from 'react';
import { PIECE_LENGTH, TIMBER, TIMBER_SIZES, FINISHES } from '../../ceiling/ceiling';
import type { CeilingFinish } from '../../core/types';
import { Download, ExternalLink, Pencil, RotateCcw, Upload } from 'lucide-react';
import { useProject, mutate } from '../../store/projectStore';
import { useSettings, useUI } from '../../store/uiStore';
import { computeTakeoff, costLines } from '../../estimate/estimate';
import { PRICE_SOURCE, usePrices, validatePriceJson, type PriceCategory } from '../../estimate/prices';
import { formatArea, formatLength, formatMoney, formatQty } from '../../core/units';
import { Button, Section, Segmented } from '../common';
import { downloadBlob, pickFile } from '../../io/download';
import { catalogEntry } from '../../core/catalog';
import { itemPrice } from '../../estimate/furniturePrices';
import { defaultLabour, labourLines, labourRows, TRADE_NAMES } from '../../estimate/labour';
import type { LabourRow, LabourTrade } from '../../core/types';
import { uid } from '../../core/geometry';
import { Plus, Trash2 } from 'lucide-react';

export default function EstimatePanel() {
  const project = useProject((s) => s.project);
  const settings = useSettings();
  const notify = useUI((s) => s.notify);
  const { prices, setPrice, replace, reset } = usePrices();
  const [editing, setEditing] = useState(false);
  const takeoff = useMemo(() => computeTakeoff(project), [project]);
  const lines = useMemo(() => costLines(takeoff, prices), [takeoff, prices]);
  const subtotal = lines.reduce((s, l) => s + l.total, 0);
  const contingency = (subtotal * settings.contingency) / 100;
  const money = (v: number) => formatMoney(v, settings.currency, settings.usdRate);
  const furniture = useMemo(() => {
    const m = new Map<string, { name: string; qty: number; unit: number; total: number; custom: boolean }>();
    for (const it of project.items) {
      const c = catalogEntry(it.catalogId);
      if (c.id === 'custom-model' && !it.price) continue;
      const unit = itemPrice(it);
      if (unit <= 0) continue;
      const name = it.name ?? c.name;
      const key = `${name}|${unit}`;
      const row = m.get(key) ?? { name, qty: 0, unit, total: 0, custom: it.price !== undefined };
      row.qty += 1;
      row.total += unit;
      m.set(key, row);
    }
    return [...m.values()].sort((a, b) => b.total - a.total);
  }, [project.items]);
  const furnitureTotal = furniture.reduce((s, f) => s + f.total, 0);
  const labour = useMemo(() => labourLines(project, takeoff), [project, takeoff]);
  const labourTotal = labour.reduce((s, l) => s + l.total, 0);
  const setLabour = (fn: (rows: LabourRow[]) => LabourRow[]) =>
    mutate((p) => {
      p.labour = fn(labourRows(p).map((r) => ({ ...r })));
    });
  const updRow = (id: string, patch: Partial<LabourRow>) => setLabour((rows) => rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const byCat = useMemo(() => {
    const m = new Map<PriceCategory, typeof lines>();
    for (const l of lines) m.set(l.item.category, [...(m.get(l.item.category) ?? []), l]);
    return [...m.entries()];
  }, [lines]);
  const priceCats = useMemo(() => {
    const m = new Map<PriceCategory, typeof prices>();
    for (const p of prices) m.set(p.category, [...(m.get(p.category) ?? []), p]);
    return [...m.entries()];
  }, [prices]);

  const importJson = async () => {
    const f = await pickFile('.json,application/json');
    if (!f) return;
    try {
      const list = validatePriceJson(JSON.parse(await f.text()));
      if (!list) throw new Error('invalid');
      replace(list);
      notify(`Imported ${list.length} prices`);
    } catch {
      notify('That file is not a valid price list (expected an array of {id, name, unit, price, category})');
    }
  };

  const Link = ({ cat }: { cat: string }) => (
    <a href={PRICE_SOURCE} target="_blank" rel="noreferrer" title={`Check latest ${cat} prices on price.mv`} className="inline-flex items-center gap-0.5 text-[10px] font-medium normal-case tracking-normal text-cyan-700 hover:underline dark:text-cyan-400">
      price.mv <ExternalLink size={10} />
    </a>
  );

  return (
    <div>
      <Section title="Live takeoff">
        <div className="grid grid-cols-2 gap-1.5 text-xs">
          <Stat label="Floor area" value={formatArea(takeoff.floorArea, settings.units)} />
          <Stat label="Wall surface (both faces)" value={formatArea(takeoff.wallFaceArea, settings.units)} />
          <Stat label="Wall length" value={formatLength(takeoff.wallLength, settings.units)} />
          <Stat label="Openings" value={formatArea(takeoff.openingsArea, settings.units)} />
          <Stat label="Ceilings" value={formatArea(takeoff.ceilingArea, settings.units)} />
          <Stat label="Roof" value={formatArea(takeoff.roofArea, settings.units)} />
        </div>
        {takeoff.roomAreas.length > 0 && (
          <details className="mt-2 text-xs">
            <summary className="cursor-pointer text-slate-500">Room areas ({takeoff.roomAreas.length})</summary>
            <div className="mt-1 space-y-0.5">
              {takeoff.roomAreas.map((r, i) => (
                <div key={i} className="flex justify-between gap-2 text-slate-600 dark:text-slate-300">
                  <span className="truncate">
                    {r.name} <span className="text-slate-400">· {r.level}</span>
                  </span>
                  <span className="shrink-0">{formatArea(r.area, settings.units)}</span>
                </div>
              ))}
            </div>
          </details>
        )}
      </Section>

      {(takeoff.structure.rows.length > 0 || takeoff.structure.doorFrames + takeoff.structure.windowFrames > 0) && (
        <Section title="Structure" right={<span className="text-[10px] text-slate-400">priced in materials below</span>}>
          <div className="space-y-0.5 text-xs">
            <div className="flex justify-between border-b border-slate-200 pb-0.5 text-[10.5px] font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-700">
              <span>Element</span>
              <span>Concrete · steel</span>
            </div>
            {takeoff.structure.rows.map((r) => (
              <div key={r.kind} className="flex justify-between gap-2 text-slate-600 dark:text-slate-300">
                <span className="truncate">
                  {r.name}
                  <span className="text-slate-400"> · {r.kind === 'pad' || r.kind === 'column' ? `${r.count} no.` : r.kind === 'roof-slab' ? '' : formatLength(r.length, settings.units)}</span>
                </span>
                <span className="shrink-0">{r.kind === 'fwall' ? 'blockwork' : `${formatQty(r.concrete, 2)} m³ · ${Math.round(r.steel)} kg`}</span>
              </div>
            ))}
            <div className="flex justify-between border-t border-slate-200 pt-0.5 font-semibold text-slate-800 dark:border-slate-700 dark:text-slate-100">
              <span>Total RC</span>
              <span>
                {formatQty(takeoff.structure.concrete, 2)} m³ · {Math.round(takeoff.structure.steel)} kg
              </span>
            </div>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-1.5 text-xs">
            <Stat label="Excavation" value={`${formatQty(takeoff.structure.excavation, 1)} m³`} />
            <Stat label="Formwork" value={`${formatQty(takeoff.structure.formwork, 1)} m²`} />
            <Stat label="Door / window frames" value={`${takeoff.structure.doorFrames} / ${takeoff.structure.windowFrames}`} />
            <Stat label="Roof surface" value={takeoff.structure.roofSurface ? formatArea(takeoff.structure.roofSurface, settings.units) : 'add a roof'} />
          </div>
          <p className="mt-1 text-[10.5px] leading-snug text-slate-500">Taken from the Structure tab: footings, plinth beam, pillars, ring beams, lintels and roofs. Steel uses typical bar ratios for each element.</p>
        </Section>
      )}

      {takeoff.ceiling.rooms > 0 && (
        <Section title="Ceilings" right={<span className="text-[10px] text-slate-400">priced in materials below</span>}>
          <div className="space-y-0.5 text-xs">
            {TIMBER_SIZES.filter((s) => takeoff.ceiling.timber[s] > 0).map((s) => (
              <div key={s} className="flex justify-between gap-2 text-slate-600 dark:text-slate-300">
                <span>{TIMBER[s].name}</span>
                <span className="shrink-0">
                  {formatLength(takeoff.ceiling.timber[s], settings.units)} · {Math.ceil((takeoff.ceiling.timber[s] * 1.1) / PIECE_LENGTH)} × 12 ft
                </span>
              </div>
            ))}
            {(Object.keys(FINISHES) as CeilingFinish[])
              .filter((f) => takeoff.ceiling.areaByFinish[f] > 0)
              .map((f) => (
                <div key={f} className="flex justify-between gap-2 text-slate-600 dark:text-slate-300">
                  <span>{FINISHES[f].short}</span>
                  <span className="shrink-0">{formatArea(takeoff.ceiling.areaByFinish[f], settings.units)}</span>
                </div>
              ))}
            {takeoff.ceiling.hangers > 0 && (
              <div className="flex justify-between gap-2 text-slate-600 dark:text-slate-300">
                <span>Hangers</span>
                <span className="shrink-0">{takeoff.ceiling.hangers} no.</span>
              </div>
            )}
          </div>
          <p className="mt-1 text-[10.5px] leading-snug text-slate-500">
            From each room's ceiling grid in the Structure tab ({takeoff.ceiling.rooms} room{takeoff.ceiling.rooms === 1 ? '' : 's'}): main joists, cross battens and the batten round the walls, bought in 12 ft lengths with 10% for offcuts.
          </p>
        </Section>
      )}

      <Section title="Materials (incl. electrical & plumbing)" right={<Segmented small value={settings.currency} onChange={(v) => settings.update({ currency: v })} options={[{ value: 'MVR', label: 'MVR' }, { value: 'USD', label: 'USD' }]} />}>
        {lines.length === 0 ? (
          <p className="text-xs text-slate-500">Draw walls and rooms to see quantities and costs.</p>
        ) : (
          <div className="space-y-3">
            {byCat.map(([cat, ls]) => (
              <div key={cat}>
                <div className="mb-1 flex items-center justify-between text-[10.5px] font-semibold uppercase tracking-wide text-slate-500">
                  {cat} <Link cat={cat} />
                </div>
                {ls.map((l) => (
                  <div key={l.priceId} className="flex items-start justify-between gap-2 border-b border-slate-100 py-1 text-xs last:border-0 dark:border-slate-800" title={l.note}>
                    <div className="min-w-0">
                      <div className="truncate text-slate-800 dark:text-slate-100">{l.item.name}</div>
                      <div className="text-[10.5px] text-slate-500">
                        {formatQty(l.qty, 2)} {l.item.unit} × {money(l.item.price)}
                      </div>
                    </div>
                    <div className="shrink-0 font-medium text-slate-800 dark:text-slate-100">{money(l.total)}</div>
                  </div>
                ))}
              </div>
            ))}
            <div className="space-y-1 rounded-lg bg-slate-50 p-2 text-xs dark:bg-slate-800">
              <Row label="Materials subtotal" value={money(subtotal)} />
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                <span className="flex items-center gap-1">
                  Contingency
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={settings.contingency}
                    onChange={(e) => settings.update({ contingency: Math.max(0, Math.min(50, parseFloat(e.target.value) || 0)) })}
                    onKeyDown={(e) => e.stopPropagation()}
                    className="w-12 rounded border border-slate-300 bg-white px-1 text-right dark:border-slate-600 dark:bg-slate-900"
                  />
                  %
                </span>
                <span>{money(contingency)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-1 font-semibold text-slate-900 dark:border-slate-700 dark:text-white">
                <span>Materials total</span>
                <span>{money(subtotal + contingency)}</span>
              </div>
              {settings.currency === 'USD' && <div className="text-[10px] text-slate-500">Converted at 1 USD = MVR {settings.usdRate.toFixed(2)} (change in Settings)</div>}
            </div>
            <p className="text-[10.5px] leading-snug text-slate-500">
              Quantities use standard rules of thumb incl. ~7% waste (10% on cable and pipe). Draw lines in the MEP tab to price wiring and plumbing. Rates are a baseline modelled on{' '}
              <a href={PRICE_SOURCE} target="_blank" rel="noreferrer" className="text-cyan-700 underline dark:text-cyan-400">
                price.mv construction materials
              </a>{' '}
              — check and edit them below.
            </p>
          </div>
        )}
      </Section>

      <Section title="Furniture, fittings & appliances" right={<span className="text-[10px] text-slate-400">{project.items.length} items</span>}>
        {furniture.length === 0 ? (
          <p className="text-xs text-slate-500">Place furniture to see it priced here.</p>
        ) : (
          <>
            {furniture.map((f) => (
              <div key={`${f.name}|${f.unit}`} className="flex items-start justify-between gap-2 border-b border-slate-100 py-1 text-xs last:border-0 dark:border-slate-800">
                <div className="min-w-0">
                  <div className="truncate text-slate-800 dark:text-slate-100">{f.name}</div>
                  <div className="text-[10.5px] text-slate-500">
                    {f.qty} × {money(f.unit)}
                    {f.custom ? ' · your price' : ' · typical price'}
                  </div>
                </div>
                <div className="shrink-0 font-medium text-slate-800 dark:text-slate-100">{money(f.total)}</div>
              </div>
            ))}
            <div className="mt-1 flex justify-between rounded-lg bg-slate-50 p-2 text-xs font-semibold text-slate-900 dark:bg-slate-800 dark:text-white">
              <span>Furniture total</span>
              <span>{money(furnitureTotal)}</span>
            </div>
            <p className="mt-1 text-[10.5px] text-slate-500">Select any item and set its unit price in the inspector to override the typical price.</p>
          </>
        )}
      </Section>

      <Section
        title="Labour"
        right={
          <button className="flex items-center gap-1 text-[11px] text-cyan-700 hover:underline dark:text-cyan-400" onClick={() => setLabour(() => defaultLabour())} title="Restore default trades and rates">
            <RotateCcw size={11} /> Defaults
          </button>
        }
      >
        <div className="space-y-2">
          {labour.map((l) => (
            <div key={l.id} className="rounded-lg border border-slate-200 p-2 text-xs dark:border-slate-700">
              <div className="mb-1.5 flex items-center gap-1.5">
                <select
                  value={l.trade}
                  onChange={(e) => {
                    const t = e.target.value as LabourTrade;
                    updRow(l.id, { trade: t, name: TRADE_NAMES[t] });
                  }}
                  className="min-w-0 flex-1 rounded border border-slate-300 bg-white px-1 py-0.5 font-medium dark:border-slate-600 dark:bg-slate-900"
                  aria-label="Trade"
                >
                  {(Object.keys(TRADE_NAMES) as LabourTrade[]).map((t) => (
                    <option key={t} value={t}>
                      {TRADE_NAMES[t]}
                    </option>
                  ))}
                </select>
                <span className="font-semibold text-slate-800 dark:text-slate-100">{money(l.total)}</span>
                <button onClick={() => setLabour((rows) => rows.filter((r) => r.id !== l.id))} className="rounded p-0.5 text-slate-400 hover:text-red-600" title="Remove this trade">
                  <Trash2 size={12} />
                </button>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                <LabNum label="Workers" value={l.workers} step={1} onChange={(v) => updRow(l.id, { workers: Math.max(0, Math.round(v)) })} />
                <LabNum label={`Rate/${l.per}`} value={l.rate} step={10} onChange={(v) => updRow(l.id, { rate: Math.max(0, v) })} />
                <label className="flex flex-col text-[10px] text-slate-500">
                  Paid per
                  <select value={l.per} onChange={(e) => updRow(l.id, { per: e.target.value as 'day' | 'hour' })} className="rounded border border-slate-300 bg-white px-1 py-0.5 text-xs text-slate-800 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100">
                    <option value="day">Day</option>
                    <option value="hour">Hour</option>
                  </select>
                </label>
                {l.per === 'hour' ? <LabNum label="Hrs/day" value={l.hoursPerDay} step={0.5} onChange={(v) => updRow(l.id, { hoursPerDay: Math.max(0.5, Math.min(24, v)) })} /> : <div />}
              </div>
              <div className="mt-1.5 flex items-end gap-1.5">
                <LabNum label="Days" value={l.effDays} step={0.5} onChange={(v) => updRow(l.id, { days: Math.max(0, v) })} />
                <div className="pb-1 text-[10.5px] text-slate-500">
                  {l.days === null ? (
                    <>estimated from the drawing</>
                  ) : (
                    <>
                      estimate {l.autoDays} d ·{' '}
                      <button className="text-cyan-700 hover:underline dark:text-cyan-400" onClick={() => updRow(l.id, { days: null })}>
                        use estimate
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
          <button
            onClick={() => setLabour((rows) => [...rows, { id: uid('lab'), trade: 'custom', name: 'Other', workers: 1, rate: 500, per: 'day', hoursPerDay: 8, days: 1 }])}
            className="flex w-full items-center justify-center gap-1 rounded-lg border border-dashed border-slate-300 py-1.5 text-xs text-slate-600 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <Plus size={13} /> Add a trade
          </button>
          <div className="flex justify-between rounded-lg bg-slate-50 p-2 text-xs font-semibold text-slate-900 dark:bg-slate-800 dark:text-white">
            <span>Labour total ({labour.reduce((s, l) => s + l.workers * l.effDays, 0)} worker-days)</span>
            <span>{money(labourTotal)}</span>
          </div>
          <p className="text-[10.5px] leading-snug text-slate-500">Total = workers × rate × days (hourly rates × hours per day). Days are estimated from wall, tile, paint, ceiling, wiring and plumbing quantities until you type your own.</p>
        </div>
      </Section>

      <Section title="Project total">
        <div className="space-y-1 rounded-lg bg-cyan-50 p-2 text-xs dark:bg-cyan-950">
          <Row label="Materials + contingency" value={money(subtotal + contingency)} />
          <Row label="Furniture & fittings" value={money(furnitureTotal)} />
          <Row label="Labour" value={money(labourTotal)} />
          <div className="flex justify-between border-t border-cyan-200 pt-1 text-sm font-semibold text-slate-900 dark:border-cyan-800 dark:text-white">
            <span>Estimated total</span>
            <span>{money(subtotal + contingency + furnitureTotal + labourTotal)}</span>
          </div>
        </div>
      </Section>

      <Section
        title="Price list (MVR)"
        right={
          <button className="flex items-center gap-1 text-[11px] text-cyan-700 hover:underline dark:text-cyan-400" onClick={() => setEditing((v) => !v)}>
            <Pencil size={11} /> {editing ? 'Done' : 'Edit rates'}
          </button>
        }
      >
        {editing && (
          <div className="mb-2 space-y-3">
            {priceCats.map(([cat, ps]) => (
              <div key={cat}>
                <div className="mb-1 flex items-center justify-between text-[10.5px] font-semibold uppercase tracking-wide text-slate-500">
                  {cat} <Link cat={cat} />
                </div>
                {ps.map((p) => (
                  <div key={p.id} className="flex items-center gap-2 py-0.5 text-xs">
                    <span className="min-w-0 flex-1 truncate text-slate-700 dark:text-slate-200" title={p.name}>
                      {p.name}
                    </span>
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      defaultValue={p.price}
                      key={`${p.id}-${p.price}`}
                      onBlur={(e) => {
                        const v = parseFloat(e.target.value);
                        if (!isNaN(v) && v >= 0 && v !== p.price) setPrice(p.id, v);
                      }}
                      onKeyDown={(e) => {
                        e.stopPropagation();
                        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                      }}
                      className="w-20 rounded border border-slate-300 bg-white px-1 py-0.5 text-right dark:border-slate-600 dark:bg-slate-900"
                    />
                    <span className="w-9 text-[10px] text-slate-400">/{p.unit}</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
        <div className="grid grid-cols-3 gap-1.5">
          <Button className="!px-1 text-xs" onClick={() => downloadBlob(new Blob([JSON.stringify(prices, null, 2)], { type: 'application/json' }), 'mvr-material-prices.json')}>
            <Download size={13} /> Export
          </Button>
          <Button className="!px-1 text-xs" onClick={importJson}>
            <Upload size={13} /> Import
          </Button>
          <Button className="!px-1 text-xs" onClick={() => (reset(), notify('Prices reset to the baseline'))}>
            <RotateCcw size={13} /> Reset
          </Button>
        </div>
        <p className="mt-2 text-[10.5px] text-slate-500">Rates are saved in this browser. Share the JSON to keep a team on the same prices.</p>
      </Section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-slate-200 px-2 py-1.5 dark:border-slate-700">
      <div className="text-[10px] text-slate-500">{label}</div>
      <div className="text-[12.5px] font-semibold text-slate-800 dark:text-slate-100">{value}</div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-slate-600 dark:text-slate-300">
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}

function LabNum({ label, value, onChange, step }: { label: string; value: number; onChange: (v: number) => void; step: number }) {
  return (
    <label className="flex flex-col text-[10px] text-slate-500">
      {label}
      <input
        type="number"
        min={0}
        step={step}
        defaultValue={value}
        key={value}
        onBlur={(e) => {
          const v = parseFloat(e.target.value);
          if (!isNaN(v) && v !== value) onChange(v);
        }}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        }}
        className="w-full rounded border border-slate-300 bg-white px-1 py-0.5 text-right text-xs text-slate-800 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
      />
    </label>
  );
}
