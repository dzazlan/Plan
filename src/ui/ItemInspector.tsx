import {preset,routers,applyRouter} from '../core/routers';
import {radio,reference,signalAt,weakRooms} from '../core/wifi';
import { useState,useMemo } from 'react';
import { FlipHorizontal, Group as GroupIcon, Heart, Lock, Magnet, RotateCw, Ungroup, Unlock } from 'lucide-react';
import { mutate } from '../store/projectStore';
import { useSettings, useUI } from '../store/uiStore';
import { duplicateSelection,deleteSelection,rotateSelection,groupItems, setItemParam, swapItemType, ungroupItem } from '../store/actions';
import { useFavorites } from '../store/favorites';
import type { Item, Project } from '../core/types';
import { CATALOG, catalogEntry } from '../core/catalog';
import { COLOR_SWATCHES } from '../core/materials';
import { generatorFor, paramReader, partFinish } from '../furniture/registry';
import { FINISHES, finishOptions } from '../furniture/finishes';
import type { FinishId, ParamDef } from '../furniture/types';
import { wallSnapOn, wallSnapPose } from '../furniture/placement';
import { defaultItemPrice } from '../estimate/furniturePrices';
import { formatMoney } from '../core/units';
import { ColorInput, Field, LengthInput, NumberInput, Select, Toggle } from './common';

const btn = 'flex items-center justify-center gap-1 rounded-md border border-slate-300 px-2 py-1 text-xs hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-800';
const btnOn = 'border-cyan-500 bg-cyan-50 text-cyan-700 dark:bg-cyan-950 dark:text-cyan-300';

function Heading({ children }: { children: React.ReactNode }) {
  return <div className="pt-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">{children}</div>;
}

function MiniSwatches({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <div className="grid grid-cols-12 gap-1">
      {COLOR_SWATCHES.map((c) => (
        <button key={c} onClick={() => onChange(c)} title={c} className={`h-4 w-4 rounded-sm border ${value === c ? 'ring-2 ring-cyan-500' : 'border-black/10'}`} style={{ background: c }} />
      ))}
    </div>
  );
}

function ParamControl({ def, item }: { def: ParamDef; item: Item }) {
  const g = generatorFor(item.catalogId)!;
  const r = paramReader(g, item.customParams);
  const set = (v: number | string | boolean) => setItemParam(item.id, def.key, v);
  switch (def.kind) {
    case 'bool':
      return <Toggle label={def.label} checked={r.b(def.key)} onChange={set} />;
    case 'select':
      return <Select label={def.label} value={r.s(def.key)} options={def.options} onChange={set} />;
    case 'int':
      return (
        <Field label={`${def.label}: ${r.n(def.key)}`}>
          <input type="range" min={def.min} max={def.max} step={1} value={r.n(def.key)} onChange={(e) => set(parseInt(e.target.value, 10))} className="w-full accent-cyan-600" />
        </Field>
      );
    case 'range': {
      const v = r.n(def.key);
      const shown = def.step >= 1 ? Math.round(v) : v.toFixed(2);
      return (
        <Field label={`${def.label}: ${shown}${def.suffix ?? ''}`}>
          <input type="range" min={def.min} max={def.max} step={def.step} value={v} onChange={(e) => set(parseFloat(e.target.value))} className="w-full accent-cyan-600" />
        </Field>
      );
    }
    case 'length': {
      const v = def.get ? def.get(item, r) : r.n(def.key);
      return <LengthInput label={def.label} hint={def.max <= 0.6 ? 'small' : 'large'} value={v} onChange={(m) => set(Math.min(def.max, Math.max(def.min, m)))} />;
    }
  }
}

function PartsEditor({ item, upd }: { item: Item; upd: (fn: (x: Item) => void) => void }) {
  const g = generatorFor(item.catalogId)!;
  const [open, setOpen] = useState<string | null>(g.parts[0]?.key ?? null);
  return (
    <div className="space-y-1">
      {g.parts.map((part, i) => {
        const f = partFinish(g, item, part.key);
        const setPart = (finish: FinishId, color: string) =>
          upd((x) => {
            x.partMaterials = { ...(x.partMaterials ?? {}), [part.key]: { finish, color } };
            if (i === 0) x.color = color;
          });
        const isOpen = open === part.key;
        return (
          <div key={part.key} className="rounded-lg border border-slate-200 dark:border-slate-700">
            <button onClick={() => setOpen(isOpen ? null : part.key)} className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-xs">
              <span className="h-4 w-4 shrink-0 rounded border border-black/10" style={{ background: f.color }} />
              <span className="flex-1 font-medium text-slate-700 dark:text-slate-200">{part.label}</span>
              <span className="text-slate-500">{FINISHES[f.finish]?.label}</span>
            </button>
            {isOpen && (
              <div className="space-y-1.5 border-t border-slate-200 p-2 dark:border-slate-700">
                <Select<FinishId>
                  label="Finish"
                  value={f.finish}
                  options={finishOptions(part.finish, part.finishes).map((id) => ({ value: id, label: FINISHES[id].label }))}
                  onChange={(id) => setPart(id, f.finish === id ? f.color : FINISHES[id].color)}
                />
                <ColorInput label="Colour" value={f.color} onChange={(c) => setPart(f.finish, c)} />
                <MiniSwatches value={f.color} onChange={(c) => setPart(f.finish, c)} />
              </div>
            )}
          </div>
        );
      })}
      {item.partMaterials && Object.keys(item.partMaterials).length > 0 && (
        <button
          className="text-[11px] text-cyan-700 hover:underline dark:text-cyan-400"
          onClick={() =>
            upd((x) => {
              delete x.partMaterials;
              x.color = catalogEntry(x.catalogId).color;
            })
          }
        >
          Reset finishes to default
        </button>
      )}
    </div>
  );
}

function swapOptions(item: Item) {
  const c = catalogEntry(item.catalogId);
  const same = CATALOG.filter((e) => !e.hidden && (c.furnCategory ? e.furnCategory === c.furnCategory : e.category === c.category && e.group === c.group));
  const list = same.some((e) => e.id === c.id) ? same : [c, ...same];
  return list.map((e) => ({ value: e.id, label: e.name }));
}

function snapNow(p: Project, it: Item) {
  return wallSnapPose(p.walls.filter((w) => w.levelId === it.levelId), it, it, 1.5);
}

export function ItemInspector({ item: it, project }: { item: Item; project: Project }) {
  const units = useSettings((s) => s.units);
  const currency = useSettings((s) => s.currency);
  const usdRate = useSettings((s) => s.usdRate);
  const requested = useUI((s) => s.wifiBand);
  const mode = useUI((s) => s.wifiMode);
  const model = preset(it);
  const band = mode === 'single' && model?.single ? '2.4' : requested;
  const ref = reference(it, band);
  const weak = useMemo(() => {
    if (!radio(it.catalogId) || mode === 'off') return [];
    const sources =
      mode === 'single' ? [it] : project.items.filter((i) => i.levelId === it.levelId && radio(i.catalogId));
    return weakRooms(
      project.rooms.filter((r) => r.levelId === it.levelId),
      signalAt(
        sources,
        project.walls.filter((w) => w.levelId === it.levelId),
        band,
      ),
    );
  }, [it, project, mode, band]);
  const multi = useUI((s) => s.multi);
  const addFav = useFavorites((s) => s.add);
  const g = generatorFor(it.catalogId);
  const [favName, setFavName] = useState<string | null>(null);
  void units;
  const upd = (fn: (x: Item) => void) =>
    mutate((p) => {
      const x = p.items.find((y) => y.id === it.id);
      if (x) fn(x);
    });
  const setDim = (key: 'width' | 'depth' | 'height', v: number) =>
    upd((x) => {
      const nv = Math.max(key === 'height' ? 0.01 : 0.02, v);
      if (x.lockAspect && x[key] > 0) {
        const k = nv / x[key];
        x.width *= k;
        x.depth *= k;
        x.height *= k;
      } else x[key] = nv;
    });
  const groupCount = it.groupId ? project.items.filter((i) => i.groupId === it.groupId).length : 1;
  const snapping = wallSnapOn(it);
  const pose = snapNow(project, it);
  const def = defaultItemPrice(it);

  return (
    <>
      {multi.length > 0 && (
        <div className="space-y-2">
          <Heading>{multi.length + 1} selected</Heading>
          <div className="grid grid-cols-2 gap-1">
            <button className={btn} onClick={() => groupItems([it.id, ...multi])}>
              <GroupIcon size={13} />
              Group
            </button>
            <button className={btn} onClick={duplicateSelection}>
              Duplicate
            </button>
            <button className={btn} onClick={() => rotateSelection(90)}>
              Rotate 90°
            </button>
            <button className={btn} onClick={deleteSelection}>
              Delete set
            </button>
          </div>
          <p className="text-xs">Drag a selected item to move the set. Fields below edit the primary item.</p>
        </div>
      )}
      {radio(it.catalogId) && !multi.length && (
        <div className="space-y-2 text-xs">
          {it.catalogId === 'net-router' && (
            <>
              <Select
                label="Brand & model"
                value={String(it.customParams?.routerModel ?? 'custom')}
                options={[
                  { value: 'custom', label: 'Custom router' },
                  ...Object.entries(routers).map(([value, m]) => ({ value, label: m.label })),
                ]}
                onChange={(v) => upd((item) => applyRouter(item, v))}
              />
              {model && (
                <p>
                  {model.standard} · {model.single ? '2.4 GHz only' : 'Dual band'} · Approximate case size.
                  Coverage uses editable example values.
                </p>
              )}
            </>
          )}
          <Heading>Wi-Fi coverage · 2D</Heading>
          <div className="flex gap-1">
            {(['single', 'all', 'off'] as const).map((m, i) => (
              <button
                key={m}
                className={btn + ' ' + (mode === m ? btnOn : '')}
                onClick={() => useUI.getState().set({ wifiMode: m })}
              >
                {['This unit', 'All on floor', 'Hide'][i]}
              </button>
            ))}
          </div>
          <div className="flex gap-1">
            {(['2.4', '5'] as const)
              .filter((b) => b === '2.4' || !model?.single || mode !== 'single')
              .map((b) => (
                <button
                  key={b}
                  className={btn + ' ' + (band === b ? btnOn : '')}
                  onClick={() => useUI.getState().set({ wifiBand: b })}
                >
                  {b} GHz
                </button>
              ))}
          </div>
          <p>
            <span className="text-emerald-600">●</span> Good　<span className="text-amber-500">●</span> Fair　
            <span className="text-rose-500">●</span> Weak
          </p>
          {mode !== 'off' && (
            <>
              {model?.single && band === '5' ? (
                <p>This unit cannot transmit on 5 GHz.</p>
              ) : (
                <>
                  <NumberInput
                    key={ref.key}
                    label={band + ' GHz at 1 m · ' + (ref.measured ? 'your value' : 'example')}
                    value={ref.db}
                    min={-90}
                    max={-10}
                    suffix="dBm"
                    onChange={(v) => {
                      if (v !== ref.db) setItemParam(it.id, ref.key, v);
                    }}
                  />
                  <p>
                    Enter a signal reading taken 1 m away with clear line of sight. Defaults are illustrative, not
                    measured product performance.
                  </p>
                  {ref.measured && (
                    <button
                      className={btn}
                      onClick={() =>
                        upd((x) => {
                          if (x.customParams) delete x.customParams[ref.key];
                        })
                      }
                    >
                      Reset example
                    </button>
                  )}
                </>
              )}
              <b className="block">Estimated weak area</b>
              {weak.length ? (
                weak.map(({ room, percent }) => (
                  <div key={room.id}>
                    {room.name} · {percent}%
                  </div>
                ))
              ) : (
                <p>
                  {project.rooms.some((r) => r.levelId === it.levelId)
                    ? 'No weak samples detected.'
                    : 'Draw rooms to compare weak areas.'}
                </p>
              )}
            </>
          )}
          <p>
            Estimated from distance and wall materials. Red below −75 dBm. Try moving the router or adding an
            access point. Openings and interference excluded. Verify on site.
          </p>
        </div>
      )}
      <Select
        label="Type"
        value={it.catalogId}
        options={swapOptions(it)}
        onChange={(id) => swapItemType(it.id, id)}
      />

      <Heading>Size & position</Heading>
      <div className="grid grid-cols-3 gap-2">
        <LengthInput label="Width" value={it.width} onChange={(v) => setDim('width', v)} />
        <LengthInput label="Depth" value={it.depth} onChange={(v) => setDim('depth', v)} />
        <LengthInput label="Height" value={it.height} onChange={(v) => setDim('height', v)} />
        <LengthInput
          label="Elevation"
          min={-50}
          value={it.elevation}
          onChange={(v) => upd((x) => (x.elevation = v))}
        />
        <NumberInput
          label="Rotation"
          suffix="°"
          value={Math.round(((((it.rotation * 180) / Math.PI) % 360) + 360) % 360)}
          onChange={(v) => upd((x) => (x.rotation = (v * Math.PI) / 180))}
        />
        <div className="flex items-end">
          <button
            onClick={() => upd((x) => (x.rotation += Math.PI / 2))}
            className={`${btn} w-full`}
            title="Rotate 90°"
          >
            <RotateCw size={13} /> 90°
          </button>
        </div>
        <LengthInput label="X" min={-1e6} value={it.x} onChange={(v) => upd((x) => (x.x = v))} />
        <LengthInput label="Y" min={-1e6} value={it.y} onChange={(v) => upd((x) => (x.y = v))} />
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        <button
          className={`${btn} ${it.lockAspect ? btnOn : ''}`}
          onClick={() => upd((x) => (x.lockAspect = !x.lockAspect))}
          title="Keep proportions when resizing"
        >
          {it.lockAspect ? <Lock size={13} /> : <Unlock size={13} />} Ratio
        </button>
        <button
          className={`${btn} ${it.flipped ? btnOn : ''}`}
          onClick={() => upd((x) => (x.flipped = !x.flipped))}
          title="Mirror left to right"
        >
          <FlipHorizontal size={13} /> Flip
        </button>
        <button
          className={`${btn} ${snapping ? btnOn : ''}`}
          onClick={() => upd((x) => (x.wallSnap = !snapping))}
          title="Snap the back to the nearest wall while moving (hold Alt to move freely)"
        >
          <Magnet size={13} /> Wall snap
        </button>
      </div>
      {snapping && pose && (
        <button className={`${btn} w-full`} onClick={() => upd((x) => Object.assign(x, pose))}>
          Attach to nearest wall now
        </button>
      )}

      {!model && g?.params && g.params.length > 0 && (
        <>
          <Heading>Options</Heading>
          {g.params.map((d) => (
            <ParamControl key={d.key} def={d} item={it} />
          ))}
        </>
      )}

      <Heading>Materials & finishes</Heading>
      {g ? (
        <PartsEditor item={it} upd={upd} />
      ) : (
        <>
          <ColorInput label="Colour / material" value={it.color} onChange={(col) => upd((x) => (x.color = col))} />
          <MiniSwatches value={it.color} onChange={(col) => upd((x) => (x.color = col))} />
        </>
      )}

      <Heading>Price</Heading>
      <div className="grid grid-cols-2 gap-2">
        <NumberInput
          label="Unit price (MVR)"
          min={0}
          step={50}
          value={it.price ?? def}
          onChange={(v) => upd((x) => (x.price = Math.max(0, v)))}
        />
        <Field label="In estimate">
          <div className="py-1 text-sm text-slate-700 dark:text-slate-200">
            {formatMoney(it.price ?? def, currency, usdRate)}
          </div>
        </Field>
      </div>
      {it.price !== undefined && (
        <button
          className="text-[11px] text-cyan-700 hover:underline dark:text-cyan-400"
          onClick={() => upd((x) => delete x.price)}
        >
          Use typical price ({formatMoney(def, currency, usdRate)})
        </button>
      )}

      <Select
        label="Level"
        value={it.levelId}
        options={project.levels.map((l) => ({ value: l.id, label: l.name }))}
        onChange={(v) => upd((x) => (x.levelId = v))}
      />

      <div className="grid grid-cols-2 gap-1.5 pt-1">
        <button
          className={`${btn} ${favName !== null ? btnOn : ''}`}
          onClick={() => setFavName(favName === null ? (it.name ?? catalogEntry(it.catalogId).name) : null)}
        >
          <Heart size={13} /> Save favourite
        </button>
        {it.groupId && !multi.length && (
          <button className={btn} onClick={() => ungroupItem(it.id)}>
            <Ungroup size={13} /> Ungroup ({groupCount})
          </button>
        )}
      </div>
      {favName !== null && (
        <form
          className="flex gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (!favName.trim()) return;
            addFav(it, favName.trim());
            setFavName(null);
            useUI.getState().notify('Saved to My Favorites');
          }}
        >
          <input
            autoFocus
            value={favName}
            onChange={(e) => setFavName(e.target.value)}
            onKeyDown={(e) => e.stopPropagation()}
            className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-sm dark:border-slate-600 dark:bg-slate-800"
            aria-label="Favourite name"
          />
          <button type="submit" className={btn}>
            Save
          </button>
        </form>
      )}
      {!it.groupId && !multi.length && (
        <p className="text-[11px] text-slate-500">
          Shift-click other items in the plan to group them with this one.
        </p>
      )}
    </>
  );
}
