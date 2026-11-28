import { create } from 'zustand';

export const PRICE_SOURCE = 'https://price.mv/category/construction-materials';

export type PriceCategory = 'Cement & concrete' | 'Blocks & masonry' | 'Sand & aggregates' | 'Steel & roofing' | 'Tiles & finishes' | 'Paint' | 'Gypsum & boards' | 'Glass & timber';

export interface PriceItem {
  id: string;
  name: string;
  unit: string;
  /** MVR per unit */
  price: number;
  category: PriceCategory;
}

/**
 * Baseline MVR catalogue modelled on typical listings in price.mv's
 * "construction materials" category. Prices move, so every rate is editable,
 * persisted locally and importable/exportable as JSON.
 */
export const BASELINE_PRICES: PriceItem[] = [
  { id: 'cement', name: 'Portland cement (50 kg bag)', unit: 'bag', price: 108, category: 'Cement & concrete' },
  { id: 'ready-mix', name: 'Ready-mix concrete C25', unit: 'm³', price: 2350, category: 'Cement & concrete' },
  { id: 'block-6', name: 'Hollow cement block 6" (400×200×150)', unit: 'pc', price: 9.5, category: 'Blocks & masonry' },
  { id: 'block-4', name: 'Hollow cement block 4" (400×200×100)', unit: 'pc', price: 7.5, category: 'Blocks & masonry' },
  { id: 'brick', name: 'Clay brick', unit: 'pc', price: 4.75, category: 'Blocks & masonry' },
  { id: 'coral-stone', name: 'Coral stone cladding / feature masonry', unit: 'm²', price: 650, category: 'Blocks & masonry' },
  { id: 'river-sand', name: 'River sand', unit: 'm³', price: 1150, category: 'Sand & aggregates' },
  { id: 'aggregate', name: 'Aggregate 3/4" (20 mm)', unit: 'm³', price: 1350, category: 'Sand & aggregates' },
  { id: 'rebar', name: 'Steel rebar (deformed bar)', unit: 'kg', price: 17.5, category: 'Steel & roofing' },
  { id: 'binding-wire', name: 'Binding wire', unit: 'kg', price: 32, category: 'Steel & roofing' },
  { id: 'roof-sheet', name: 'Colour-coated roofing sheet 0.47 mm', unit: 'm²', price: 175, category: 'Steel & roofing' },
  { id: 'roof-truss', name: 'Light-gauge steel roof truss', unit: 'm²', price: 420, category: 'Steel & roofing' },
  { id: 'floor-tile', name: 'Porcelain floor tile 600×600', unit: 'm²', price: 195, category: 'Tiles & finishes' },
  { id: 'wall-tile', name: 'Ceramic wall tile 300×600', unit: 'm²', price: 165, category: 'Tiles & finishes' },
  { id: 'tile-adhesive', name: 'Tile adhesive (20 kg bag)', unit: 'bag', price: 135, category: 'Tiles & finishes' },
  { id: 'timber-floor', name: 'Laminate / engineered wood floor', unit: 'm²', price: 320, category: 'Tiles & finishes' },
  { id: 'paint-int', name: 'Interior emulsion paint', unit: 'L', price: 78, category: 'Paint' },
  { id: 'paint-ext', name: 'Exterior weatherproof paint', unit: 'L', price: 112, category: 'Paint' },
  { id: 'primer', name: 'Wall primer / sealer', unit: 'L', price: 62, category: 'Paint' },
  { id: 'gypsum-board', name: 'Gypsum board 12.5 mm (1.2×2.4 m)', unit: 'sheet', price: 168, category: 'Gypsum & boards' },
  { id: 'metal-stud', name: 'Metal stud & track (per m² of partition)', unit: 'm²', price: 95, category: 'Gypsum & boards' },
  { id: 'glass-10', name: 'Toughened glass 10 mm', unit: 'm²', price: 1150, category: 'Glass & timber' },
  { id: 'wood-panel', name: 'Wood wall paneling', unit: 'm²', price: 480, category: 'Glass & timber' },
];

const KEY = 'fps.prices.v1';

function load(): PriceItem[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const saved = JSON.parse(raw) as PriceItem[];
      const byId = new Map(saved.map((p) => [p.id, p]));
      // merge so new baseline rows appear while keeping user edits
      return [...BASELINE_PRICES.map((b) => ({ ...b, ...(byId.get(b.id) ?? {}) })), ...saved.filter((s) => !BASELINE_PRICES.some((b) => b.id === s.id))];
    }
  } catch {
    /* ignore */
  }
  return BASELINE_PRICES.map((p) => ({ ...p }));
}

interface PriceState {
  prices: PriceItem[];
  setPrice: (id: string, price: number) => void;
  replace: (list: PriceItem[]) => void;
  reset: () => void;
}

function persist(list: PriceItem[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
}

export const usePrices = create<PriceState>((set, get) => ({
  prices: load(),
  setPrice: (id, price) => {
    const prices = get().prices.map((p) => (p.id === id ? { ...p, price } : p));
    persist(prices);
    set({ prices });
  },
  replace: (list) => {
    persist(list);
    set({ prices: list });
  },
  reset: () => {
    localStorage.removeItem(KEY);
    set({ prices: BASELINE_PRICES.map((p) => ({ ...p })) });
  },
}));

export function validatePriceJson(data: unknown): PriceItem[] | null {
  if (!Array.isArray(data)) return null;
  const out: PriceItem[] = [];
  for (const d of data) {
    if (!d || typeof d !== 'object') return null;
    const r = d as Record<string, unknown>;
    if (typeof r.id !== 'string' || typeof r.price !== 'number') return null;
    const base = BASELINE_PRICES.find((b) => b.id === r.id);
    out.push({
      id: r.id,
      name: typeof r.name === 'string' ? r.name : base?.name ?? r.id,
      unit: typeof r.unit === 'string' ? r.unit : base?.unit ?? 'unit',
      price: r.price,
      category: (typeof r.category === 'string' ? r.category : base?.category ?? 'Cement & concrete') as PriceCategory,
    });
  }
  return out;
}
