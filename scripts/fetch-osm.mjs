// Downloads OpenStreetMap data around a point via the Overpass API and writes it to public/osm/<id>.json.
// Usage: node --experimental-strip-types scripts/fetch-osm.mjs [id] [lat] [lng] [radius_m] [label]
// Data © OpenStreetMap contributors, ODbL.
import { mkdirSync, writeFileSync } from 'node:fs';
import { convertOverpass, overpassQuery, OVERPASS_ENDPOINTS, summarize } from '../src/map/osmConvert.ts';

const [id = 'funadhoo', lat = '6.148274031287604', lng = '73.2899202314773', radius = '5000', label = 'Funadhoo area (5 km)'] = process.argv.slice(2);
const q = overpassQuery(+lat, +lng, +radius);

let json = null;
for (const url of OVERPASS_ENDPOINTS) {
  for (let attempt = 0; attempt < 2 && !json; attempt++) {
    try {
      const res = await fetch(url, { method: 'POST', body: new URLSearchParams({ data: q }), headers: { 'User-Agent': 'floor-plan-studio-build' } });
      if (!res.ok) throw new Error(`${res.status}`);
      json = await res.json();
      console.log(`Fetched from ${url}`);
    } catch (e) {
      console.warn(`${url} failed: ${e.message}`);
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
  if (json) break;
}
if (!json) {
  console.warn('Overpass unavailable; skipping bundled map data');
  process.exit(0);
}
const features = convertOverpass(json);
const out = { id, label, center: [+lat, +lng], radius: +radius, fetched: new Date().toISOString(), source: '© OpenStreetMap contributors (ODbL)', features };
mkdirSync('public/osm', { recursive: true });
writeFileSync(`public/osm/${id}.json`, JSON.stringify(out));
const s = summarize(features);
console.log(`Wrote public/osm/${id}.json: ${features.length} features, ${(JSON.stringify(out).length / 1024).toFixed(0)} KB`);
console.log('Counts:', JSON.stringify(s.counts));
console.log('Places:', s.places.join(', '));
const named = features.filter((f) => f.name && f.cls !== 'place').slice(0, 60).map((f) => `${f.cls}:${f.name}`);
console.log('Named features:', named.join(' | '));
