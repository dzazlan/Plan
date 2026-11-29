import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Check, Crosshair, Layers, LocateFixed, PencilRuler, Undo2, X } from 'lucide-react';
import { useOsm } from './osmData';
import type { OsmClass, OsmFeature } from './osmConvert';
import { useProject, mutate } from '../store/projectStore';
import { useSettings, useUI } from '../store/uiStore';
import { planToLatLng, latLngToPlan } from './geo';
import { dist, polygonArea, offsetPolygon, wallPolyline } from '../core/geometry';
import { formatArea, formatLength } from '../core/units';
import type { Vec2 } from '../core/types';

const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const ESRI_LABELS = 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}';

const ESRI_TILEMAP = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tilemap';
const ESRI_ATTR = 'Imagery © Esri, Maxar, Earthstar Geographics';

function tileXY(lat: number, lng: number, z: number) {
  const n = 2 ** z;
  const r = (lat * Math.PI) / 180;
  return { x: Math.floor(((lng + 180) / 360) * n), y: Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n) };
}

const zoomCache = new Map<string, Promise<number>>();
/**
 * Highest zoom level at which Esri actually has imagery at this spot. Past that level Esri serves a grey
 * "Map data not yet available" tile, so we stop requesting native tiles there and stretch the last real ones.
 */
export function esriMaxZoomAt(lat: number, lng: number): Promise<number> {
  const key = `${lat.toFixed(2)},${lng.toFixed(2)}`;
  const hit = zoomCache.get(key);
  if (hit) return hit;
  const levels = [19, 18, 17, 16, 15, 14, 13];
  const probe = Promise.all(
    levels.map(async (z) => {
      const { x, y } = tileXY(lat, lng, z);
      try {
        const res = await fetch(`${ESRI_TILEMAP}/${z}/${y}/${x}/1/1`);
        if (!res.ok) return null;
        const j = (await res.json()) as { data?: number[] };
        return j.data?.[0] === 1;
      } catch {
        return null;
      }
    }),
  ).then((ok) => {
    if (ok.every((v) => v === null)) throw new Error('tilemap unreachable');
    const i = ok.findIndex((v) => v === true);
    return i < 0 ? 13 : levels[i];
  });
  probe.catch(() => zoomCache.delete(key));
  zoomCache.set(key, probe);
  return probe;
}

const esriLayer = (nativeZoom: number) => L.tileLayer(ESRI, { maxZoom: 21, maxNativeZoom: nativeZoom, attribution: ESRI_ATTR });

const OSM_STYLE: Record<OsmClass, L.PathOptions> = {
  building: { color: '#fb923c', weight: 1.5, fillColor: '#fb923c', fillOpacity: 0.25 },
  plot: { color: '#facc15', weight: 1.5, dashArray: '4 3', fillOpacity: 0.05 },
  road: { color: '#f8fafc', weight: 3, opacity: 0.9 },
  path: { color: '#e2e8f0', weight: 1.5, dashArray: '3 3', opacity: 0.9 },
  coastline: { color: '#22d3ee', weight: 2 },
  water: { color: '#38bdf8', weight: 1, fillColor: '#38bdf8', fillOpacity: 0.3 },
  reef: { color: '#67e8f9', weight: 1, dashArray: '2 4', fillOpacity: 0.08 },
  beach: { color: '#fde68a', weight: 1, fillColor: '#fde68a', fillOpacity: 0.25 },
  trees: { color: '#4ade80', weight: 1, fillColor: '#22c55e', fillOpacity: 0.25 },
  grass: { color: '#a3e635', weight: 1, fillColor: '#a3e635', fillOpacity: 0.2 },
  landuse: { color: '#c4b5fd', weight: 1, fillOpacity: 0.06 },
  barrier: { color: '#f472b6', weight: 1.5 },
  poi: { color: '#f43f5e', weight: 2 },
  place: { color: '#ffffff', weight: 1 },
  other: { color: '#94a3b8', weight: 1 },
};

function featureLabel(f: OsmFeature) {
  return `<b>${f.name ? f.name.replace(/</g, '&lt;') : f.cls}</b>${f.info ? `<br><span style="color:#64748b">${f.info.replace(/</g, '&lt;')}</span>` : ''}`;
}

async function googleSession(key: string): Promise<string> {
  const res = await fetch(`https://tile.googleapis.com/v1/createSession?key=${encodeURIComponent(key)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mapType: 'satellite', language: 'en-US', region: 'US' }),
  });
  if (!res.ok) throw new Error(`Google Map Tiles API: ${res.status}`);
  const j = (await res.json()) as { session: string };
  return j.session;
}

export default function MapView() {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const base = useRef<L.TileLayer | null>(null);
  const overlay = useRef<L.LayerGroup | null>(null);
  const draftLayer = useRef<L.LayerGroup | null>(null);
  const osmLayer = useRef<L.LayerGroup | null>(null);
  const osmRenderer = useRef<L.Canvas | null>(null);
  const snapPoints = useRef<[number, number][]>([]);
  const osm = useOsm();
  const project = useProject((s) => s.project);
  const settings = useSettings();
  const notify = useUI((s) => s.notify);
  const [drawing, setDrawing] = useState(false);
  const [draft, setDraft] = useState<Vec2[]>([]);
  const drawingRef = useRef(false);
  drawingRef.current = drawing;
  const siteRef = useRef(project.site);
  siteRef.current = project.site;

  // init
  useEffect(() => {
    if (!el.current || map.current) return;
    const m = L.map(el.current, { zoomControl: true, maxZoom: 21, attributionControl: true }).setView([project.site.lat, project.site.lng], 19);
    map.current = m;
    overlay.current = L.layerGroup().addTo(m);
    draftLayer.current = L.layerGroup().addTo(m);
    osmRenderer.current = L.canvas({ padding: 0.5 });
    osmLayer.current = L.layerGroup().addTo(m);
    L.tileLayer(ESRI_LABELS, { maxZoom: 21, maxNativeZoom: 19, opacity: 0.85 }).addTo(m).setZIndex(5);
    m.on('click', (e: L.LeafletMouseEvent) => {
      if (!drawingRef.current) return;
      let ll: [number, number] = [e.latlng.lat, e.latlng.lng];
      // snap to the nearest mapped corner within 12 px
      const cp = m.latLngToContainerPoint(e.latlng);
      let best = 144;
      for (const p of snapPoints.current) {
        const q = m.latLngToContainerPoint(p);
        const d2 = (q.x - cp.x) ** 2 + (q.y - cp.y) ** 2;
        if (d2 < best) {
          best = d2;
          ll = p;
        }
      }
      setDraft((d) => [...d, latLngToPlan(ll[0], ll[1], siteRef.current)]);
    });
    const ro = new ResizeObserver(() => m.invalidateSize());
    ro.observe(el.current);
    return () => {
      ro.disconnect();
      m.remove();
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // base imagery
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    let cancelled = false;
    let esriZoom = -1;
    const apply = (layer: L.TileLayer) => {
      if (cancelled) return;
      base.current?.remove();
      base.current = layer.addTo(m);
      layer.setZIndex(1);
    };
    const useEsri = () => {
      const c = m.getCenter();
      esriMaxZoomAt(c.lat, c.lng)
        .catch(() => 19)
        .then((z) => {
          if (cancelled || z === esriZoom) return;
          esriZoom = z;
          apply(esriLayer(z));
        });
    };
    let onMove: (() => void) | null = null;
    if (settings.mapProvider === 'google' && settings.googleKey) {
      googleSession(settings.googleKey)
        .then((session) =>
          apply(
            L.tileLayer(`https://tile.googleapis.com/v1/2dtiles/{z}/{x}/{y}?session=${session}&key=${encodeURIComponent(settings.googleKey)}`, {
              maxZoom: 22,
              maxNativeZoom: 21,
              attribution: 'Map data © Google',
            }),
          ),
        )
        .catch((e) => {
          notify(`Google tiles unavailable (${(e as Error).message}); using Esri imagery`);
          useEsri();
          onMove = useEsri;
          m.on('moveend', onMove);
        });
    } else {
      useEsri();
      onMove = useEsri;
      m.on('moveend', onMove);
    }
    return () => {
      cancelled = true;
      if (onMove) m.off('moveend', onMove);
    };
  }, [settings.mapProvider, settings.googleKey, notify]);

  // follow big jumps of the site location (e.g. a pasted map link)
  const lastCentre = useRef<[number, number]>([project.site.lat, project.site.lng]);
  useEffect(() => {
    const m = map.current;
    const [la, lo] = lastCentre.current;
    lastCentre.current = [project.site.lat, project.site.lng];
    if (!m) return;
    const far = Math.abs(project.site.lat - la) > 0.005 || Math.abs(project.site.lng - lo) > 0.005;
    if (far) m.setView([project.site.lat, project.site.lng], Math.max(m.getZoom(), 18));
  }, [project.site.lat, project.site.lng]);

  // plan overlay
  useEffect(() => {
    const g = overlay.current;
    if (!g) return;
    g.clearLayers();
    const site = project.site;
    const ground = [...project.levels].sort((a, b) => a.elevation - b.elevation)[0];
    for (const w of project.walls.filter((x) => x.levelId === ground.id)) {
      L.polyline(
        wallPolyline(w).map((p) => planToLatLng(p, site)),
        { color: w.material === 'boundary' ? '#fde68a' : '#ffffff', weight: 3, opacity: 0.95 },
      ).addTo(g);
    }
    for (const r of project.rooms.filter((x) => x.levelId === ground.id)) {
      L.polygon(
        r.points.map((p) => planToLatLng(p, site)),
        { color: '#22d3ee', weight: 1, fillOpacity: 0.18 },
      )
        .bindTooltip(r.name, { direction: 'center', className: 'fps-map-label' })
        .addTo(g);
    }
    if (site.plot.length >= 2) {
      const ll = site.plot.map((p) => planToLatLng(p, site));
      L.polygon(ll, { color: '#22c55e', weight: 3, dashArray: '8 6', fillOpacity: 0.08 }).addTo(g);
      if (site.plot.length >= 3 && site.setback > 0)
        L.polygon(
          offsetPolygon(site.plot, site.setback).map((p) => planToLatLng(p, site)),
          { color: '#f59e0b', weight: 2, dashArray: '4 4', fill: false },
        ).addTo(g);
      site.plot.forEach((p, i) => {
        const q = site.plot[(i + 1) % site.plot.length];
        if (site.plot.length < 3 && i === site.plot.length - 1) return;
        const mid = planToLatLng({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, site);
        L.marker(mid, { icon: L.divIcon({ className: 'fps-map-dim', html: `<span>${formatLength(dist(p, q), settings.units)}</span>`, iconSize: [0, 0] }), interactive: false }).addTo(g);
        const vm = L.marker(planToLatLng(p, site), { draggable: true, icon: L.divIcon({ className: 'fps-map-vertex', iconSize: [12, 12] }) }).addTo(g);
        vm.on('dragend', () => {
          const ll2 = vm.getLatLng();
          const np = latLngToPlan(ll2.lat, ll2.lng, siteRef.current);
          mutate((d) => {
            d.site.plot[i] = np;
          });
        });
      });
    }
    // site origin marker (plan 0,0)
    const origin = L.marker([site.lat, site.lng], { draggable: true, icon: L.divIcon({ className: 'fps-map-origin', html: '<span>⌖</span>', iconSize: [24, 24] }), title: 'Plan origin — drag to move the building' }).addTo(g);
    origin.on('dragend', () => {
      const ll2 = origin.getLatLng();
      mutate((d) => {
        d.site.lat = ll2.lat;
        d.site.lng = ll2.lng;
      });
    });
  }, [project.walls, project.rooms, project.site, project.levels, settings.units]);

  // OpenStreetMap data layer
  useEffect(() => {
    void osm.init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const g = osmLayer.current;
    const m = map.current;
    if (!g || !m) return;
    g.clearLayers();
    snapPoints.current = [];
    const OSM_ATTR = 'Map data © <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a> contributors';
    m.attributionControl.removeAttribution(OSM_ATTR);
    if (!osm.visible) return;
    m.attributionControl.addAttribution(OSM_ATTR);
    const seen = new Set<string>();
    const renderer = osmRenderer.current ?? undefined;
    const snaps: [number, number][] = [];
    for (const ds of osm.datasets)
      for (const f of ds.features) {
        if (seen.has(f.id)) continue;
        seen.add(f.id);
        const style = { ...OSM_STYLE[f.cls], renderer };
        if (f.g.length === 1) {
          if (f.cls === 'place' && f.name)
            L.marker(f.g[0], { icon: L.divIcon({ className: 'fps-map-dim', html: `<span>${f.name.replace(/</g, '&lt;')}</span>`, iconSize: [0, 0] }), interactive: false }).addTo(g);
          else if (f.cls !== 'place') L.circleMarker(f.g[0], { ...style, radius: f.cls === 'trees' ? 2 : 3, fillOpacity: 0.8 }).bindTooltip(featureLabel(f)).addTo(g);
          continue;
        }
        if (f.cls === 'building' || f.cls === 'plot' || f.cls === 'barrier' || f.cls === 'landuse') for (const p of f.g) snaps.push(p);
        if (f.area) {
          const poly = L.polygon(f.g, style).addTo(g);
          poly.on('click', (e: L.LeafletMouseEvent) => {
            if (drawingRef.current) return;
            L.DomEvent.stopPropagation(e);
            const box = document.createElement('div');
            box.innerHTML = featureLabel(f);
            const btn = document.createElement('button');
            btn.textContent = 'Use as plot boundary';
            btn.style.cssText = 'display:block;margin-top:6px;padding:3px 8px;border-radius:6px;background:#059669;color:#fff;font-weight:600';
            btn.onclick = () => {
              const pts = f.g.slice(0, -1).map((p) => latLngToPlan(p[0], p[1], siteRef.current));
              mutate((d) => {
                d.site.plot = pts;
              });
              m.closePopup();
              notify('Plot boundary set from the mapped outline. Drag its corners to adjust.');
            };
            box.appendChild(btn);
            L.popup().setLatLng(e.latlng).setContent(box).openOn(m);
          });
        } else L.polyline(f.g, { ...style, interactive: false }).addTo(g);
      }
    snapPoints.current = snaps;
  }, [osm.visible, osm.datasets, notify]);

  // draft plot
  useEffect(() => {
    const g = draftLayer.current;
    if (!g) return;
    g.clearLayers();
    if (!draft.length) return;
    const ll = draft.map((p) => planToLatLng(p, project.site));
    L.polyline(draft.length > 2 ? [...ll, ll[0]] : ll, { color: '#f43f5e', weight: 3, dashArray: '6 4' }).addTo(g);
    ll.forEach((p) => L.circleMarker(p, { radius: 5, color: '#fff', fillColor: '#f43f5e', fillOpacity: 1, weight: 2 }).addTo(g));
  }, [draft, project.site]);

  const finish = () => {
    if (draft.length < 3) {
      notify('Click at least 3 corners of the plot');
      return;
    }
    mutate((d) => {
      d.site.plot = draft;
    });
    setDraft([]);
    setDrawing(false);
    notify('Plot boundary saved — it appears in 2D, 3D and the PDF blueprint');
  };

  const area = project.site.plot.length >= 3 ? Math.abs(polygonArea(project.site.plot)) : 0;

  return (
    <div className="relative h-full w-full">
      <div ref={el} className="h-full w-full" style={{ cursor: drawing ? 'crosshair' : undefined }} />
      <div className="absolute left-14 top-3 z-[500] flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-white/95 p-1 text-sm shadow dark:border-slate-700 dark:bg-slate-800/95">
        {!drawing ? (
          <button className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-700" onClick={() => (setDrawing(true), setDraft([]))}>
            <PencilRuler size={15} /> Trace plot boundary
          </button>
        ) : (
          <>
            <span className="px-2 text-xs text-slate-500">Click the plot corners on the imagery</span>
            <button className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-700" onClick={() => setDraft((d) => d.slice(0, -1))} title="Undo last corner">
              <Undo2 size={15} />
            </button>
            <button className="flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 font-medium text-white hover:bg-emerald-700" onClick={finish}>
              <Check size={15} /> Done
            </button>
            <button className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-700" onClick={() => (setDrawing(false), setDraft([]))} title="Cancel">
              <X size={15} />
            </button>
          </>
        )}
        <div className="mx-1 h-5 w-px bg-slate-200 dark:bg-slate-700" />
        <button
          className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-700"
          title="Centre on the site"
          onClick={() => map.current?.setView([project.site.lat, project.site.lng], 19)}
        >
          <Crosshair size={15} />
        </button>
        <button
          className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-700"
          title="Move the site to the map centre"
          onClick={() => {
            const c = map.current?.getCenter();
            if (c)
              mutate((d) => {
                d.site.lat = c.lat;
                d.site.lng = c.lng;
              });
          }}
        >
          <LocateFixed size={15} />
        </button>
        <button
          className={`flex items-center gap-1 rounded-lg px-2 py-1.5 ${osm.visible ? 'bg-cyan-600 text-white hover:bg-cyan-700' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-700'}`}
          title="Show OpenStreetMap buildings, roads, coastline and trees. Corners snap while tracing; click an outline to use it as the plot."
          onClick={() => {
            osm.setVisible(!osm.visible);
            if (!osm.visible && osm.loaded && !osm.datasets.length) notify('No map data for this area yet. Download it from the Map panel.');
          }}
        >
          <Layers size={15} /> Map data
        </button>
      </div>
      {area > 0 && (
        <div className="absolute bottom-6 left-3 z-[500] rounded-lg bg-white/95 px-3 py-1.5 text-xs shadow dark:bg-slate-800/95">
          Plot area <b>{formatArea(area, settings.units)}</b> · setback {formatLength(project.site.setback, settings.units)}
        </div>
      )}
    </div>
  );
}
