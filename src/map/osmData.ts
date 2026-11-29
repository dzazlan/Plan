import { create } from 'zustand';
import { convertOverpass, overpassQuery, OVERPASS_ENDPOINTS, type OsmDataset } from './osmConvert';

const DB = 'fps-osm';
const STORE = 'datasets';
const PREF_KEY = 'fps.osmLayer.v1';
const BUNDLED = ['funadhoo'];

function db(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
}
async function idb<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  return new Promise((res, rej) => {
    const r = fn(d.transaction(STORE, mode).objectStore(STORE));
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

function loadPrefs(): { visible: boolean } {
  try {
    return { visible: false, ...JSON.parse(localStorage.getItem(PREF_KEY) || '{}') };
  } catch {
    return { visible: false };
  }
}

interface OsmState {
  datasets: OsmDataset[];
  visible: boolean;
  loading: boolean;
  loaded: boolean;
  setVisible: (v: boolean) => void;
  init: () => Promise<void>;
  download: (lat: number, lng: number, radius: number) => Promise<OsmDataset>;
  remove: (id: string) => Promise<void>;
}

export const useOsm = create<OsmState>((set, get) => ({
  datasets: [],
  visible: loadPrefs().visible,
  loading: false,
  loaded: false,
  setVisible: (visible) => {
    set({ visible });
    try {
      localStorage.setItem(PREF_KEY, JSON.stringify({ visible }));
    } catch {
      /* ignore */
    }
  },
  init: async () => {
    if (get().loaded || get().loading) return;
    set({ loading: true });
    const out: OsmDataset[] = [];
    for (const id of BUNDLED) {
      try {
        const res = await fetch(`./osm/${id}.json`);
        if (res.ok) out.push((await res.json()) as OsmDataset);
      } catch {
        /* not bundled in this build */
      }
    }
    try {
      out.push(...(await idb<OsmDataset[]>('readonly', (s) => s.getAll() as IDBRequest<OsmDataset[]>)));
    } catch {
      /* IndexedDB unavailable */
    }
    set({ datasets: out, loading: false, loaded: true });
  },
  download: async (lat, lng, radius) => {
    const q = overpassQuery(lat, lng, radius);
    let lastErr = '';
    for (const url of OVERPASS_ENDPOINTS) {
      try {
        const res = await fetch(url, { method: 'POST', body: new URLSearchParams({ data: q }) });
        if (!res.ok) throw new Error(res.status === 429 ? 'server busy, try again in a minute' : `HTTP ${res.status}`);
        const features = convertOverpass(await res.json());
        const ds: OsmDataset = {
          id: `dl-${lat.toFixed(4)},${lng.toFixed(4)}-${radius}`,
          label: `${lat.toFixed(4)}, ${lng.toFixed(4)} (${radius >= 1000 ? `${radius / 1000} km` : `${radius} m`})`,
          center: [lat, lng],
          radius,
          fetched: new Date().toISOString(),
          source: '© OpenStreetMap contributors (ODbL)',
          features,
        };
        try {
          await idb('readwrite', (s) => s.put(ds));
        } catch {
          /* keep in memory only */
        }
        set({ datasets: [...get().datasets.filter((d) => d.id !== ds.id), ds] });
        return ds;
      } catch (e) {
        lastErr = (e as Error).message;
      }
    }
    throw new Error(lastErr || 'OpenStreetMap servers unreachable');
  },
  remove: async (id) => {
    try {
      await idb('readwrite', (s) => s.delete(id));
    } catch {
      /* ignore */
    }
    set({ datasets: get().datasets.filter((d) => d.id !== id) });
  },
}));
