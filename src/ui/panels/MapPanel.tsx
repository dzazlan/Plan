import { useEffect, useState } from 'react';
import { Download, Layers, Link2, Map as MapIcon, Navigation, Trash2 } from 'lucide-react';
import { useOsm } from '../../map/osmData';
import { summarize } from '../../map/osmConvert';
import { parseLocation } from '../../map/parseLocation';
import { useProject, mutate } from '../../store/projectStore';
import { useSettings, useUI } from '../../store/uiStore';
import { Button, Field, LengthInput, NumberInput, Section, Segmented } from '../common';
import { dist, polygonArea, polygonPerimeter } from '../../core/geometry';
import { formatArea, formatLength } from '../../core/units';

export default function MapPanel() {
  const site = useProject((s) => s.project.site);
  const settings = useSettings();
  const ui = useUI();
  const upd = (fn: (s: typeof site) => void) =>
    mutate((p) => {
      fn(p.site);
    });
  const osm = useOsm();
  useEffect(() => {
    void osm.init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [radius, setRadius] = useState(2000);
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState('');
  const [linkMsg, setLinkMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const applyLink = (raw = link) => {
    const r = parseLocation(raw);
    if ('error' in r) return setLinkMsg({ ok: false, text: r.error });
    upd((s) => {
      s.lat = r.lat;
      s.lng = r.lng;
    });
    setLink('');
    setLinkMsg({ ok: true, text: `Site set to ${r.lat.toFixed(6)}, ${r.lng.toFixed(6)}` });
  };

  return (
    <div>
      <Section title="Satellite plot">
        <Button variant="primary" className="w-full" onClick={() => ui.set({ view: 'map' })}>
          <MapIcon size={15} /> Open map view
        </Button>
        <p className="mt-2 text-[11px] leading-snug text-slate-500">
          Trace your property boundary over high-resolution imagery. The plot, setback line and edge lengths are true to scale and sync to the 2D plan, 3D view and PDF.
        </p>
        <div className="mt-2">
          <Segmented
            value={settings.mapProvider}
            onChange={(v) => {
              if (v === 'google' && !settings.googleKey) {
                ui.set({ showSettings: true });
                ui.notify('Add your Google Maps API key in Settings to use Google imagery');
              }
              settings.update({ mapProvider: v });
            }}
            options={[
              { value: 'esri', label: 'Esri World Imagery' },
              { value: 'google', label: 'Google (API key)' },
            ]}
          />
        </div>
      </Section>

      <Section title="Site location (sun & map)">
        <label className="mb-1 block text-[11px] font-medium text-slate-500">Paste a Google Maps link or coordinates</label>
        <div className="mb-1 flex gap-1">
          <input
            className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-600 dark:bg-slate-800"
            placeholder="https://www.google.com/maps/… or 6.1492, 73.2905"
            value={link}
            onChange={(e) => (setLink(e.target.value), setLinkMsg(null))}
            onKeyDown={(e) => e.key === 'Enter' && applyLink()}
            onPaste={(e) => {
              const t = e.clipboardData.getData('text');
              if (t) {
                e.preventDefault();
                setLink(t);
                applyLink(t);
              }
            }}
          />
          <Button onClick={() => applyLink()} title="Set site from link">
            <Link2 size={14} />
          </Button>
        </div>
        {linkMsg ? (
          <p className={`mb-2 text-[11px] leading-snug ${linkMsg.ok ? 'text-emerald-600' : 'text-amber-600'}`}>{linkMsg.text}</p>
        ) : (
          <p className="mb-2 text-[11px] leading-snug text-slate-500">Works with full Google Maps, Apple Maps or OpenStreetMap links. Short maps.app.goo.gl links need opening in your browser first.</p>
        )}
        <div className="grid grid-cols-2 gap-2">
          <NumberInput label="Latitude" step={0.0001} value={site.lat} onChange={(v) => upd((s) => (s.lat = Math.max(-89, Math.min(89, v))))} />
          <NumberInput label="Longitude" step={0.0001} value={site.lng} onChange={(v) => upd((s) => (s.lng = ((v + 540) % 360) - 180))} />
        </div>
        <div className="mt-2 flex gap-2">
          <Button
            className="flex-1"
            onClick={() => {
              if (!navigator.geolocation) return ui.notify('Geolocation is not available');
              navigator.geolocation.getCurrentPosition(
                (pos) =>
                  upd((s) => {
                    s.lat = pos.coords.latitude;
                    s.lng = pos.coords.longitude;
                  }),
                () => ui.notify('Location permission denied'),
              );
            }}
          >
            <Navigation size={14} /> Use my location
          </Button>
          <Button
            className="flex-1"
            onClick={() =>
              upd((s) => {
                s.lat = 4.1755;
                s.lng = 73.5093;
              })
            }
          >
            Malé
          </Button>
        </div>
        <Field label={`Plan rotation from true north: ${site.northAngle.toFixed(0)}°`}>
          <input type="range" min={-180} max={180} step={1} value={site.northAngle} onChange={(e) => upd((s) => (s.northAngle = parseFloat(e.target.value)))} className="w-full accent-cyan-600" />
        </Field>
        <p className="text-[11px] text-slate-500">Rotating the plan turns the compass, the map overlay and the 3D sun direction together.</p>
      </Section>

      <Section title="Map data (OpenStreetMap)">
        <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
          <input type="checkbox" checked={osm.visible} onChange={(e) => osm.setVisible(e.target.checked)} className="accent-cyan-600" />
          <Layers size={13} /> Show buildings, roads, coastline and trees on the map
        </label>
        {osm.datasets.length > 0 ? (
          <div className="mt-2 space-y-1">
            {osm.datasets.map((d) => {
              const c = summarize(d.features).counts;
              return (
                <div key={d.id} className="rounded border border-slate-200 px-2 py-1 text-[11px] text-slate-600 dark:border-slate-700 dark:text-slate-300">
                  <div className="flex items-center justify-between gap-2">
                    <b className="truncate">{d.label}</b>
                    {d.id.startsWith('dl-') && (
                      <button className="text-slate-400 hover:text-red-600" title="Delete downloaded data" onClick={() => void osm.remove(d.id)}>
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                  <div className="text-slate-500">
                    {c.building ?? 0} buildings · {(c.road ?? 0) + (c.path ?? 0)} roads/paths · {(c.trees ?? 0) + (c.grass ?? 0)} green areas · {d.fetched.slice(0, 10)}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="mt-2 text-[11px] text-slate-500">{osm.loading ? 'Loading…' : 'No map data saved yet.'}</p>
        )}
        <div className="mt-2 flex gap-1">
          <select className="rounded-md border border-slate-300 bg-white px-1 text-xs dark:border-slate-600 dark:bg-slate-800" value={radius} onChange={(e) => setRadius(+e.target.value)}>
            <option value={500}>500 m</option>
            <option value={1000}>1 km</option>
            <option value={2000}>2 km</option>
            <option value={5000}>5 km</option>
          </select>
          <Button
            className="flex-1"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                const ds = await osm.download(site.lat, site.lng, radius);
                osm.setVisible(true);
                ui.notify(`Downloaded ${ds.features.length} map features around the site`);
              } catch (e) {
                ui.notify(`Map data download failed: ${(e as Error).message}`);
              } finally {
                setBusy(false);
              }
            }}
          >
            <Download size={14} /> {busy ? 'Downloading…' : 'Download around site'}
          </Button>
        </div>
        <p className="mt-1 text-[11px] leading-snug text-slate-500">
          Saved in this browser and works offline. While tracing, clicks snap to mapped corners; click an outline in the map to use it as your plot. Data © OpenStreetMap contributors. Satellite photos aren’t saved for offline use because Esri and Google don’t allow it.
        </p>
      </Section>

      <Section
        title="Plot boundary"
        right={
          site.plot.length > 0 && (
            <button
              className="text-slate-400 hover:text-red-600"
              title="Clear plot"
              onClick={() =>
                upd((s) => {
                  s.plot = [];
                })
              }
            >
              <Trash2 size={14} />
            </button>
          )
        }
      >
        {site.plot.length >= 3 ? (
          <div className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
            <div className="flex justify-between">
              <span>Area</span>
              <b>{formatArea(Math.abs(polygonArea(site.plot)), settings.units)}</b>
            </div>
            <div className="flex justify-between">
              <span>Perimeter</span>
              <b>{formatLength(polygonPerimeter(site.plot), settings.units)}</b>
            </div>
            <div className="mt-1 max-h-32 overflow-y-auto rounded border border-slate-200 dark:border-slate-700">
              {site.plot.map((p, i) => (
                <div key={i} className="flex justify-between border-b border-slate-100 px-2 py-0.5 last:border-0 dark:border-slate-800">
                  <span>Edge {i + 1}</span>
                  <span>{formatLength(dist(p, site.plot[(i + 1) % site.plot.length]), settings.units)}</span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <p className="text-[11px] text-slate-500">No plot yet. Open the map view and click “Trace plot boundary”.</p>
        )}
        <div className="mt-2">
          <LengthInput label="Building setback" value={site.setback} onChange={(v) => upd((s) => (s.setback = Math.max(0, v)))} />
        </div>
      </Section>
    </div>
  );
}
