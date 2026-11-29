// Converts Overpass API JSON (`out geom`) into the app's compact map-data format.
// Kept free of imports and TS-only syntax so scripts/fetch-osm.mjs can run it with Node's type stripping.

export type OsmClass =
  | 'building'
  | 'road'
  | 'path'
  | 'coastline'
  | 'water'
  | 'reef'
  | 'beach'
  | 'trees'
  | 'grass'
  | 'landuse'
  | 'plot'
  | 'barrier'
  | 'poi'
  | 'place'
  | 'other';

export interface OsmFeature {
  id: string;
  cls: OsmClass;
  name?: string;
  /** Short human summary of the main tags, e.g. "building=house". */
  info?: string;
  /** [lat, lng] pairs. A single pair for point features. */
  g: [number, number][];
  /** Closed ring (area). */
  area?: boolean;
}

export interface OsmDataset {
  id: string;
  label: string;
  center: [number, number];
  radius: number;
  fetched: string;
  source: string;
  features: OsmFeature[];
}

interface OverpassEl {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  tags?: Record<string, string>;
  geometry?: { lat: number; lon: number }[];
  members?: { type: string; role: string; geometry?: { lat: number; lon: number }[] }[];
}

const AREA_KEYS = ['building', 'landuse', 'leisure', 'amenity', 'natural', 'place', 'man_made', 'boundary', 'area'];

export function classify(t: Record<string, string>): OsmClass | null {
  if (t.building || t['building:part']) return 'building';
  if (t.natural === 'coastline') return 'coastline';
  if (t.natural === 'reef' || t.natural === 'shoal') return 'reef';
  if (t.natural === 'water' || t.waterway || t.landuse === 'reservoir' || t.landuse === 'basin' || t.leisure === 'swimming_pool') return 'water';
  if (t.natural === 'beach' || t.natural === 'sand') return 'beach';
  if (t.natural === 'wood' || t.landuse === 'forest' || t.natural === 'tree_row' || t.natural === 'tree' || t.natural === 'scrub' || t.landuse === 'orchard') return 'trees';
  if (t.landuse === 'grass' || t.natural === 'grassland' || t.leisure === 'park' || t.leisure === 'pitch' || t.landuse === 'meadow' || t.leisure === 'garden') return 'grass';
  if (t.highway) return ['footway', 'path', 'pedestrian', 'steps', 'cycleway', 'track'].includes(t.highway) ? 'path' : 'road';
  if (t.barrier) return 'barrier';
  if (t['addr:housename'] || t['addr:housenumber'] || t.place === 'plot') return 'plot';
  if (t.landuse) return 'landuse';
  if (t.place) return 'place';
  if (t.amenity || t.shop || t.tourism || t.leisure || t.man_made || t.office || t.harbour || t.seamark_type || t['seamark:type']) return 'poi';
  return null;
}

function summary(t: Record<string, string>) {
  const keys = ['building', 'highway', 'natural', 'landuse', 'leisure', 'amenity', 'shop', 'tourism', 'barrier', 'man_made', 'place', 'surface'];
  const parts = keys.filter((k) => t[k]).map((k) => `${k}=${t[k]}`);
  if (t['addr:housename']) parts.push(`house: ${t['addr:housename']}`);
  if (t['building:levels']) parts.push(`${t['building:levels']} levels`);
  return parts.join(' · ') || undefined;
}

const r6 = (v: number) => Math.round(v * 1e6) / 1e6;
const pt = (p: { lat: number; lon: number }): [number, number] => [r6(p.lat), r6(p.lon)];

/** Join member ways end-to-end into rings/lines. */
function joinWays(ways: [number, number][][]): [number, number][][] {
  const out: [number, number][][] = [];
  const left = ways.map((w) => w.slice());
  const same = (a: [number, number], b: [number, number]) => a[0] === b[0] && a[1] === b[1];
  while (left.length) {
    let cur = left.shift()!;
    let grew = true;
    while (grew && !same(cur[0], cur[cur.length - 1])) {
      grew = false;
      for (let i = 0; i < left.length; i++) {
        const w = left[i];
        const end = cur[cur.length - 1];
        if (same(w[0], end)) cur = cur.concat(w.slice(1));
        else if (same(w[w.length - 1], end)) cur = cur.concat(w.slice(0, -1).reverse());
        else if (same(w[w.length - 1], cur[0])) cur = w.concat(cur.slice(1));
        else if (same(w[0], cur[0])) cur = w.slice().reverse().concat(cur.slice(1));
        else continue;
        left.splice(i, 1);
        grew = true;
        break;
      }
    }
    out.push(cur);
  }
  return out;
}

export function convertOverpass(json: { elements: OverpassEl[] }): OsmFeature[] {
  const feats: OsmFeature[] = [];
  for (const el of json.elements) {
    const t = el.tags;
    if (!t) continue;
    const cls = classify(t);
    if (!cls) continue;
    const base = { cls, name: t.name || t['name:en'] || t['addr:housename'] || undefined, info: summary(t) };
    if (el.type === 'node' && el.lat != null && el.lon != null) {
      feats.push({ id: `n${el.id}`, ...base, g: [[r6(el.lat), r6(el.lon)]] });
    } else if (el.type === 'way' && el.geometry && el.geometry.length >= 2) {
      const g = el.geometry.map(pt);
      const closed = g.length >= 4 && g[0][0] === g[g.length - 1][0] && g[0][1] === g[g.length - 1][1];
      const isLine = cls === 'road' || cls === 'path' || cls === 'coastline' || cls === 'barrier' || t.area === 'no' || (t.waterway != null && !t.area);
      const area = closed && !isLine && (AREA_KEYS.some((k) => t[k] != null) || cls === 'plot');
      feats.push({ id: `w${el.id}`, ...base, g, area: area || undefined });
    } else if (el.type === 'relation' && el.members) {
      const outer = el.members.filter((m) => m.type === 'way' && m.role !== 'inner' && m.geometry && m.geometry.length >= 2).map((m) => m.geometry!.map(pt));
      joinWays(outer).forEach((g, i) => {
        const closed = g.length >= 4 && g[0][0] === g[g.length - 1][0] && g[0][1] === g[g.length - 1][1];
        feats.push({ id: `r${el.id}.${i}`, ...base, g, area: closed || undefined });
      });
    }
  }
  return feats;
}

export function overpassQuery(lat: number, lng: number, radius: number) {
  const a = `around:${Math.round(radius)},${lat},${lng}`;
  return `[out:json][timeout:180];(way(${a});relation(${a})["type"="multipolygon"];node(${a})[~"^(place|amenity|shop|tourism|leisure|natural|man_made|office|harbour)$"~"."];);out geom qt;`;
}

export const OVERPASS_ENDPOINTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];

export function summarize(features: OsmFeature[]) {
  const counts: Record<string, number> = {};
  for (const f of features) counts[f.cls] = (counts[f.cls] ?? 0) + 1;
  const names = [...new Set(features.filter((f) => f.cls === 'place' && f.name).map((f) => f.name!))];
  return { counts, places: names };
}
