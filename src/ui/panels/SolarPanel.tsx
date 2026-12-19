import { useUI } from '../../store/uiStore';
import { useState } from 'react';
import {
  defaults,
  storageAndSavings,
  roomEstimate,
  layout,
  sizeSolar,
  type Energy,
} from '../../core/solar';
import { roofFromWalls, useActiveLevelId } from '../../store/actions';
import { polygonArea, boundsOf, pointInPolygon, wallPointAt } from '../../core/geometry';
import { mutate, useProject } from '../../store/projectStore';

import { CATALOG } from '../../core/catalog';
import { CatalogTile } from './FurnishPanel';

export default function SolarPanel() {
  const p = useProject((s) => s.project);
  const active = useActiveLevelId();
  const [page, show] = useState('Solar');
  const e = { ...defaults };
  for (const k of Object.keys(e) as (keyof Energy)[]) {
    const value = p.energy?.[k];
    if (typeof value === typeof e[k]) Object.assign(e, { [k]: value });
  }
  function change(patch: Partial<Energy>) {
    mutate((d) => {
      d.energy = { ...e, ...patch };
    });
  }
  function field(
    key: Exclude<keyof Energy, 'roofId' | 'inverterId' | 'boardId'>,
    label: string,
    min: number,
    max: number,
    step = 1,
  ) {
    const n = Number(e[key]);
    e[key] = Number.isFinite(n) ? Math.max(min, Math.min(n, max)) : Number(defaults[key]);
    return (
      <label>
        {label}
        <input
          type="number"
          min={min}
          max={max}
          step={step}
          key={String(e[key])}
          defaultValue={e[key]}
          onKeyDown={(a) => {
            if (a.key === 'Enter') a.currentTarget.blur();
          }}
          onBlur={(a) => {
            const el = a.currentTarget;
            if (el.value && el.validity.valid && el.valueAsNumber !== n)
              change({ [key]: el.valueAsNumber });
            else el.value = String(e[key]);
          }}
        />
      </label>
    );
  }
  const base = (
    <>
      {field('monthly', 'Monthly bill usage · kWh', 1, 1000000)}
      {field('target', 'Cover this share · %', 1, 100)}
    </>
  );
  const settings = (
    <>
      {field('watts', 'Panel rating · W', 100, 1000)}
      {field('width', 'Panel width · m', 0.5, 4, 0.01)}
      {field('length', 'Panel length · m', 0.5, 4, 0.01)}
      {field('margin', 'Edge reserve · m', 0, 10, 0.05)}
      {field('sun', 'Peak sun hours / day', 0.1, 12, 0.1)}
      {field('losses', 'System losses · %', 0, 90)}
      {field('extraKW', 'Extra AC average · kW', 0, 500, 0.01)}
      {field('hours', 'AC hours / day', 0, 24, 0.5)}
    </>
  );
  const storage = (
    <>
      {field('essential', 'Essential loads · kW', 0, 100, 0.05)}
      {field('backup', 'Backup hours', 0, 168, 0.5)}
      {field('usable', 'Usable battery · %', 10, 100)}
      {field('efficiency', 'Discharge efficiency · %', 10, 100)}
      {field('tariff', 'Flat rate · MVR/kWh', 0, 100, 0.01)}
      {field('selfUse', 'Solar used on site · %', 0, 100)}
      {field('cost', 'Installed cost · MVR', 0, 100000000)}
    </>
  );
  const climate = (
    <>
      {field('rain', 'Storm depth · mm', 0, 2000)}
      {field('capture', 'Collection efficiency · %', 0, 100)}
      {field('cooling', 'Cooling allowance · W/m²', 20, 500)}
      {field('ach', 'Wet room air changes/h', 1, 60)}
    </>
  );
  const roof = p.roofs.find((r) => r.id === e.roofId) ?? p.roofs[0];
  const cells = roof?.type === 'flat' ? layout(roof.points, e) : undefined;
  const s = sizeSolar(e, cells?.length);
  const savings = storageAndSavings(e, s.output, s.demand);
  const level = (id: string) => p.levels.find((l) => l.id === id)?.name;
  const equipment = (key: 'boardId' | 'inverterId', catalog: string, title: string) => {
    const list = p.items.filter((i) => i.catalogId === catalog);
    const item = list.find((i) => i.id === e[key]) ?? list[0];
    return {
      item,
      control: list.length ? (
        <label>
          {title}
          <select value={item.id} onChange={(a) => change({ [key]: a.target.value })}>
            {list.map((i, n) => (
              <option key={i.id} value={i.id}>
                {level(i.levelId)} · {n + 1}
              </option>
            ))}
          </select>
        </label>
      ) : null,
    };
  };
  const inv = equipment('inverterId', 'pv-inverter', 'Inverter'),
    db = equipment('boardId', 'elec-db', 'Board');
  const start = cells?.[0];
  const route = [
    start && { x: start.x + start.w / 2, y: start.y + start.h / 2 },
    inv.item,
    db.item,
  ].filter((i) => !!i);
  const outline = roof?.points ?? [];
  const b = boundsOf([...outline, ...route]);
  const view = [b.minX - 1, b.minY - 1, b.maxX - b.minX + 2, b.maxY - b.minY + 2].join(' ');
  const wind = e.season;
  const exposed = p.openings.filter((o) => {
    const w = p.walls.find((w) => w.id === o.wallId);
    if (!w) return false;
    const theta = ((wind - p.site.northAngle) * Math.PI) / 180;
    const center = wallPointAt(w, o.t);
    const inside = (sign: number) =>
      p.rooms.some(
        (r) =>
          r.levelId === w.levelId &&
          pointInPolygon(
            {
              x: center.x + sign * Math.sin(theta) * (w.thickness + 0.4),
              y: center.y - sign * Math.cos(theta) * (w.thickness + 0.4),
            },
            r.points,
          ),
      );
    return !inside(1) && inside(-1);
  });
  return (
    <div className="energy">
      <div className="lagoon">
        <small>ISLAND STUDIO</small>
        <h2>Sun & breeze</h2>
        <p>Plan for power, shade and rain.</p>
      </div>
      <div className="switches">
        {['Solar', 'Wiring', 'Climate'].map((t) => (
          <button key={t} aria-pressed={page === t} onClick={() => show(t)}>
            {t}
          </button>
        ))}
      </div>
      {page === 'Solar' && (
        <>
          <h3>Start with your electricity bill</h3>
          {base}
          <details>
            <summary>Panel size, sunlight & new AC</summary>
            {settings}
            <p>
              Use measured site yield inputs when available. Only add AC consumption missing from your
              bill.
            </p>
          </details>
          <article>
            <strong>{s.count} panels</strong> · {s.kWp.toFixed(2)} kWp
            <p>
              About {s.output.toFixed(0)} kWh per 30 days against {s.demand.toFixed(0)} kWh demand.
            </p>
            {s.need > s.count && (
              <b>
                Target needs {s.need}. Short by {s.need - s.count} panels on this roof.
              </b>
            )}
          </article>
          <details>
            <summary>Battery & savings calculator</summary>
            {storage}
            <article>
              {savings.kWh.toFixed(1)} kWh nominal storage for the selected loads.
              <p>
                {e.tariff > 0
                  ? 'Estimated avoided purchases · MVR ' + savings.saved.toFixed(0) + ' / month'
                  : 'Enter your electricity rate to estimate savings.'}
              </p>
              {savings.years !== null && <p>Simple payback · {savings.years.toFixed(1)} years</p>}
            </article>
            <p>
              Flat tariff and assumed self-consumption. Excludes export credits, battery replacement,
              degradation and financing. Verify surge power and charging capacity.
            </p>
          </details>
          <p>
            Editable example assumptions · {e.sun} peak sun hours daily, {e.losses}% losses. Actual
            seasonal output and bill savings vary.
          </p>
        </>
      )}
      {page !== 'Climate' && (
        <>
          <h3>Roof layout</h3>
          {cells && <label>Show proposed panels in 3D<input type="checkbox" checked={e.showArray===1} onChange={a=>change({showArray:a.target.checked?1:0})}/></label>}
          {roof ? (
            <select
              aria-label="Roof"
              value={roof.id}
              onChange={(a) => change({ roofId: a.target.value })}
            >
              {p.roofs.map((r, i) => (
                <option value={r.id} key={r.id}>
                  {level(r.levelId)} · {r.type} {i + 1}
                </option>
              ))}
            </select>
          ) : (
            <button className="primary" onClick={() => roofFromWalls(active, 'flat')}>
              Generate flat roof from current walls →
            </button>
          )}
          {cells ? (
            <>
              <svg
                role="img"
                aria-label="Roof and proposed solar layout"
                viewBox={view}
                width="100%"
                height="180"
                className="rounded-xl bg-slate-100"
              >
                <polygon
                  points={outline.map((i) => i.x + ',' + i.y).join(' ')}
                  fill="white"
                  stroke="#849997"
                  strokeWidth=".06"
                />
                {cells.map(({ x, y, w, h }, i) => (
                  <rect
                    key={i}
                    x={x}
                    y={y}
                    width={w}
                    height={h}
                    rx=".06"
                    fill={i < s.count ? '#155175' : '#dde8ec'}
                    stroke="white"
                    strokeWidth=".04"
                  />
                ))}
                {page === 'Wiring' && start && inv.item && (
                  <>
                    <polyline
                      points={route.map((i) => i.x + ',' + i.y).join(' ')}
                      fill="none"
                      stroke="#f68521"
                      strokeWidth=".12"
                      strokeDasharray=".25 .09"
                    />
                    {route.slice(1).map((i, n) => (
                      <text
                        key={n}
                        x={i.x}
                        y={i.y}
                        fontSize=".65"
                        fontWeight="bold"
                        fill="#102d38"
                        stroke="white"
                        strokeWidth=".08"
                        paintOrder="stroke"
                      >
                        {n ? 'DB' : 'I'}
                      </text>
                    ))}
                  </>
                )}
              </svg>
              <p>
                Blue = proposed · {cells.length} possible grid positions. Check shade, access, tanks,
                uplift and roof strength on site. Flat footprint only.
              </p>
            </>
          ) : (
            <p>
              Demand estimate only. Layout requires a simple flat roof up to 5,000 m². Check pitched
              faces separately.
            </p>
          )}
        </>
      )}
      {page === 'Wiring' && (
        <>
          <h3>Place equipment on the plan</h3>
          <div className="grid grid-cols-3 gap-1">
            {CATALOG.filter((c) => ['pv-inverter', 'elec-db', 'pv-battery'].includes(c.id)).map((c) => (
              <CatalogTile key={c.id} entry={c} />
            ))}
          </div>
          {inv.control}
          {db.control}
          <article>
            Array → DC protection → inverter (I) → AC protection → distribution board (DB) → approved
            meter / grid interface
          </article>
          <p>
            Choose a shaded, ventilated service position near the board, protected from salt spray and
            flooding. Reserve a weather-sealed riser. Orange shows a conceptual connection across levels,
            ignoring walls and vertical runs.
          </p>
          <p>
            Optional storage needs compatible equipment. Have a licensed installer confirm strings, cable
            routes and sizes, isolation, earthing, surge protection and utility approval before work.
          </p>
        </>
      )}
      {page === 'Climate' && (
        <>
          <h3>Seasonal rain screening</h3>
          <select
            aria-label="Monsoon"
            value={wind}
            onChange={(a) => change({ season: +a.target.value })}
          >
            <option value="225">Hulhangu · from SW</option>
            <option value="45">Iruvai · from NE</option>
          </select>
          <article>
            <strong>{exposed.length}</strong> potentially windward openings
            <div
              style={{ transform: 'rotate(' + (wind - p.site.northAngle + 180) + 'deg)' }}
              className="text-center text-3xl"
            >
              ↑
            </div>
            Wind travel relative to plan
          </article>
          <p>
            Check the windward side for exposed doors and windows. Try a recessed entrance or canopy and
            review gutter overflow paths. Screening uses room outlines on either side of openings. Draw
            closed rooms first. Nearby shelter and rain intensity are excluded.
          </p>
          {exposed.map((o, i) => (
            <button
              key={o.id}
              className="primary"
              onClick={() =>
                useUI.getState().set({
                  activeLevelId: p.walls.find((w) => w.id === o.wallId)!.levelId,
                  view: '2d',
                  selection: { kind: 'opening', id: o.id },
                })
              }
            >
              Locate {o.kind} · {i + 1}
            </button>
          ))}
          <details>
            <summary>Storm and room assumptions</summary>
            {climate}
          </details>
          {roof && (
            <article>
              {Math.round(
                (Math.abs(polygonArea(roof.points)) * e.rain * e.capture) / 100,
              ).toLocaleString()}{' '}
              L potential collection from the selected roof footprint during {e.rain} mm of rain.
              Excludes overhangs.
            </article>
          )}
          <h3>Cooling & fresh air</h3>
          <p>
            Early allowances only · {e.cooling} W/m² cooling or {e.ach} air changes per hour for wet
            rooms. Adjust assumptions above. Confirm solar gain, moisture, occupancy, equipment and duct
            losses with a specialist.
          </p>
          {!p.rooms.length && <p>Draw a room to see an estimate.</p>}
          {p.rooms.map((r) => {
            const area = Math.abs(polygonArea(r.points));
            const est = roomEstimate(area, p.levels.find((l) => l.id === r.levelId)?.height ?? 3, e);
            const wet = /bath|toilet|laundry|wc/i.test(r.name);
            return (
              <article key={r.id}>
                <b>
                  {r.name} · {area.toFixed(1)} m²
                </b>
                <p>
                  {wet
                    ? 'Exhaust target ≈ ' + Math.round(est.flow) + ' m³/h'
                    : Math.round(est.btu).toLocaleString() + ' BTU/h allowance'}
                </p>
                {!wet && (
                  <p>
                    {/office|meeting/i.test(r.name) || !est.split
                      ? 'Compare zoned VRF and cassettes with a fresh-air system.'
                      : 'Compare ' + est.split.toLocaleString() + ' BTU/h equipment.'}
                  </p>
                )}
              </article>
            );
          })}

          <p>
            For bedrooms, compare inverter splits and keep airflow off beds. For offices, compare
            cassettes and zoned VRF with dedicated fresh air. Confirm heat and humidity loads before
            sizing.
          </p>
          <p>
            Use shaded openings on different sides for natural airflow. Duct kitchen and bathroom exhaust
            outdoors with rain protection and replacement air.
          </p>
        </>
      )}
    </div>
  );
}
