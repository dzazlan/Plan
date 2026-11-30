import { create } from 'zustand';

export const PRICE_SOURCE = 'https://price.mv/category/construction-materials';

export type PriceCategory = 'Cement & concrete' | 'Blocks & masonry' | 'Structure & frames' | 'Sand & aggregates' | 'Steel & roofing' | 'Tiles & finishes' | 'Paint' | 'Gypsum & boards' | 'Ceiling & timber' | 'Glass & timber' | 'Electrical' | 'Network & data' | 'Plumbing';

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
  { id: 'excavation', name: 'Excavation & backfill', unit: 'm³', price: 120, category: 'Structure & frames' },
  { id: 'formwork', name: 'Formwork / shuttering (plywood, reused)', unit: 'm²', price: 85, category: 'Structure & frames' },
  { id: 'door-frame', name: 'Timber door frame (set)', unit: 'pc', price: 1250, category: 'Structure & frames' },
  { id: 'window-frame', name: 'Window frame (aluminium / timber)', unit: 'pc', price: 850, category: 'Structure & frames' },
  { id: 'roof-tile', name: 'Clay roof tiles (laid)', unit: 'm²', price: 260, category: 'Steel & roofing' },
  { id: 'waterproofing', name: 'Roof waterproofing membrane', unit: 'm²', price: 95, category: 'Steel & roofing' },
  { id: 'floor-tile', name: 'Porcelain floor tile 600×600', unit: 'm²', price: 195, category: 'Tiles & finishes' },
  { id: 'wall-tile', name: 'Ceramic wall tile 300×600', unit: 'm²', price: 165, category: 'Tiles & finishes' },
  { id: 'tile-adhesive', name: 'Tile adhesive (20 kg bag)', unit: 'bag', price: 135, category: 'Tiles & finishes' },
  { id: 'timber-floor', name: 'Laminate / engineered wood floor', unit: 'm²', price: 320, category: 'Tiles & finishes' },
  { id: 'paint-int', name: 'Interior emulsion paint', unit: 'L', price: 78, category: 'Paint' },
  { id: 'paint-ext', name: 'Exterior weatherproof paint', unit: 'L', price: 112, category: 'Paint' },
  { id: 'primer', name: 'Wall primer / sealer', unit: 'L', price: 62, category: 'Paint' },
  { id: 'gypsum-board', name: 'Gypsum board 12.5 mm (1.2×2.4 m)', unit: 'sheet', price: 168, category: 'Gypsum & boards' },
  { id: 'metal-stud', name: 'Metal stud & track (per m² of partition)', unit: 'm²', price: 95, category: 'Gypsum & boards' },
  { id: 'pine-2x2', name: 'Pine timber 2″ × 2″ (12 ft length)', unit: 'pc', price: 42, category: 'Ceiling & timber' },
  { id: 'pine-2x3', name: 'Pine timber 2″ × 3″ (12 ft length)', unit: 'pc', price: 65, category: 'Ceiling & timber' },
  { id: 'pine-2x4', name: 'Pine timber 2″ × 4″ (12 ft length)', unit: 'pc', price: 88, category: 'Ceiling & timber' },
  { id: 'timber-treatment', name: 'Anti-termite timber treatment', unit: 'L', price: 95, category: 'Ceiling & timber' },
  { id: 'ceiling-hanger', name: 'Ceiling hanger (GI strap / rod with fixings)', unit: 'pc', price: 8, category: 'Ceiling & timber' },
  { id: 'ceiling-fixings', name: 'Ceiling nails & screws', unit: 'm²', price: 6, category: 'Ceiling & timber' },
  { id: 'pvc-panel', name: 'PVC ceiling panel (tongue & groove)', unit: 'm²', price: 115, category: 'Ceiling & timber' },
  { id: 'pvc-trim', name: 'PVC ceiling edge trim / cornice', unit: 'm', price: 22, category: 'Ceiling & timber' },
  { id: 'plywood-ceiling', name: 'Plywood 6 mm (4×8 ft sheet)', unit: 'sheet', price: 260, category: 'Ceiling & timber' },
  { id: 'timber-beading', name: 'Timber beading / cornice', unit: 'm', price: 18, category: 'Ceiling & timber' },
  { id: 'joint-compound', name: 'Gypsum jointing compound (20 kg bag)', unit: 'bag', price: 185, category: 'Gypsum & boards' },
  { id: 'joint-tape', name: 'Joint tape (75 m roll)', unit: 'pc', price: 45, category: 'Gypsum & boards' },
  { id: 'drywall-screw', name: 'Drywall screws (box of 1000)', unit: 'pc', price: 160, category: 'Gypsum & boards' },
  { id: 'gypsum-cornice', name: 'Gypsum cornice', unit: 'm', price: 35, category: 'Gypsum & boards' },
  { id: 'glass-10', name: 'Toughened glass 10 mm', unit: 'm²', price: 1150, category: 'Glass & timber' },
  { id: 'wood-panel', name: 'Wood wall paneling', unit: 'm²', price: 480, category: 'Glass & timber' },
  { id: 'cable-2.5', name: 'Cable 2.5 mm² twin + earth (power)', unit: 'm', price: 14, category: 'Electrical' },
  { id: 'cable-1.5', name: 'Cable 1.5 mm² twin + earth (lighting)', unit: 'm', price: 10, category: 'Electrical' },
  { id: 'conduit-20', name: 'PVC conduit 20 mm', unit: 'm', price: 9, category: 'Electrical' },
  { id: 'socket-13a', name: '13 A socket outlet (per socket)', unit: 'pc', price: 85, category: 'Electrical' },
  { id: 'switch-plate', name: 'Light switch', unit: 'pc', price: 55, category: 'Electrical' },
  { id: 'light-point', name: 'Light point (box, rose, terminals)', unit: 'pc', price: 45, category: 'Electrical' },
  { id: 'ac-isolator', name: 'AC isolator 20 A', unit: 'pc', price: 180, category: 'Electrical' },
  { id: 'data-point', name: 'Data / TV outlet', unit: 'pc', price: 120, category: 'Electrical' },
  { id: 'mcb', name: 'MCB circuit breaker', unit: 'pc', price: 95, category: 'Electrical' },
  { id: 'db-board', name: 'Distribution board with RCD', unit: 'pc', price: 1650, category: 'Electrical' },
  { id: 'cable-cat6', name: 'Cat6 UTP network cable', unit: 'm', price: 11, category: 'Network & data' },
  { id: 'cable-fiber-drop', name: 'FTTH fibre drop cable', unit: 'm', price: 9, category: 'Network & data' },
  { id: 'rj45-keystone', name: 'Cat6 RJ45 keystone jack', unit: 'pc', price: 65, category: 'Network & data' },
  { id: 'lan-faceplate', name: 'LAN faceplate + back box', unit: 'pc', price: 45, category: 'Network & data' },
  { id: 'patch-cord', name: 'Cat6 patch cord (1 m)', unit: 'pc', price: 35, category: 'Network & data' },
  { id: 'rj45-plug', name: 'RJ45 plug + boot (AP / camera ends)', unit: 'pc', price: 8, category: 'Network & data' },
  { id: 'fiber-connector', name: 'SC/APC fast connector', unit: 'pc', price: 60, category: 'Network & data' },
  { id: 'pipe-ppr-20', name: 'PPR pipe 20 mm (cold)', unit: 'm', price: 28, category: 'Plumbing' },
  { id: 'pipe-ppr-20-hot', name: 'PPR pipe 20 mm PN20 (hot)', unit: 'm', price: 38, category: 'Plumbing' },
  { id: 'pipe-upvc-110', name: 'uPVC drain pipe 50–110 mm', unit: 'm', price: 75, category: 'Plumbing' },
  { id: 'pipe-upvc-50', name: 'uPVC vent pipe 50 mm', unit: 'm', price: 55, category: 'Plumbing' },
  { id: 'pipe-fittings', name: 'Pipe fittings (elbows, tees, adaptors)', unit: 'pc', price: 14, category: 'Plumbing' },
  { id: 'angle-valve', name: 'Angle / stop valve', unit: 'pc', price: 95, category: 'Plumbing' },
  { id: 'floor-drain', name: 'Floor drain / gully trap', unit: 'pc', price: 180, category: 'Plumbing' },
  { id: 'main-valve', name: 'Main stop valve set + meter tail', unit: 'pc', price: 450, category: 'Plumbing' },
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
