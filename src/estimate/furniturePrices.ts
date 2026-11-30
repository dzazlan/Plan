import type { Item } from '../core/types';
import { catalogEntry } from '../core/catalog';

// Typical Malé retail prices in MVR (2026), used until the user enters their own per item.
const BY_ID: Record<string, number> = {
  'joali-aframe': 6500,
  'joali-swing-1': 2400,
  'joali-swing-2': 3600,
  'sofa-loveseat': 7500, 'sofa-classic-3': 11000, 'sofa-sectional-l': 18500, 'sofa-u-modular': 26000, 'sofa-chesterfield': 21000,
  'sofa-sleeper': 13500, 'sofa-curved': 19000, 'sofa-recliner': 16000, 'sofa-chaise': 9000, 'sofa-majlis': 14000,
  'tv-wall': 9500, 'tv-niche': 11000, 'tv-credenza': 13500, 'tv-arm': 10500, 'tv-easel': 12000, 'tv-curved': 7800,
  'tv-frame-art': 17000, 'projector-screen': 14500, 'media-wall': 32000, 'desk-dual-monitor': 9800,
  'bed-single-std': 4200, 'bed-double-std': 6800, 'bed-queen-platform': 9500, 'bed-king-upholstered': 15500, 'bed-storage': 12500,
  'bed-bunk': 7800, 'bed-loft-desk': 9200, 'bed-four-poster': 18500, 'bed-daybed-trundle': 8900, 'bed-crib': 3800,
  'k-fridge': 14000, 'k-oven-stove': 9500, 'k-hood': 3500, 'k-dishwasher': 8800, 'k-microwave': 2200,
  'ac-split-indoor': 9500, 'ac-condenser': 0, 'fan-ceiling': 1800, 'light-downlight': 180, 'light-pendant': 950, 'light-chandelier': 6500,
  'light-sconce': 650, 'light-floor-lamp': 1400, 'window-curtains': 2200,
  // priced in the electrical / plumbing sections instead
  'elec-outlet': 0, 'elec-db': 0, 'plumb-inlet': 0, 'plumb-drain': 0, 'plumb-heater': 3200,
  // network equipment (cabling, keystones and faceplates are in the network section)
  'net-socket': 0, 'net-fiber-box': 450, 'net-router': 1400, 'net-ap': 1900, 'net-cctv': 1200,
  'b-toilet-bidet': 3800, 'b-toilet-wallhung': 6500, 'b-vanity-single': 5500, 'b-vanity-double': 9800, 'b-shower-walkin': 7500,
  'b-shower-corner': 6200, 'b-tub-freestanding': 16500, 'b-tub-alcove': 7800, 'b-mirror-led': 2600, 'b-towel-warmer': 2400,
};

const BY_CATEGORY: Record<string, number> = {
  'Maldivian Joali & Outdoor Seating': 950, // per seat for standing joali
  'Chairs & Seating': 1600,
  Tables: 4500,
  'Wardrobes & Storage': 5200,
  'Kitchen & Appliances': 3800, // per running metre of cabinets
  Stairs: 28000,
};

/** Network gear whose price follows its size options. */
function networkPrice(it: Pick<Item, 'catalogId' | 'customParams'>): number | null {
  const q = it.customParams ?? {};
  const s = (k: string, d: string) => String(q[k] ?? d);
  const b = (k: string) => q[k] === undefined || q[k] === true;
  switch (it.catalogId) {
    case 'net-rack': {
      const u = Number(s('u', '9'));
      return 1200 + u * 130 + (b('patch') ? 650 : 0) + (b('switch') ? 3800 : 0) + (b('router') ? 250 : 0) + (b('pdu') ? 450 : 0);
    }
    case 'net-switch': {
      const base = { '5': 350, '8': 600, '16': 1600, '24': 2600 }[s('ports', '8')] ?? 600;
      return Math.round(base * (b('poe') ? 1.9 : 1));
    }
    case 'net-patch-panel':
      return { '12': 450, '24': 650, '48': 1200 }[s('ports', '24')] ?? 650;
    case 'net-router':
      return s('style', 'antenna') === 'mesh' ? 1800 : 1400;
  }
  return null;
}

/** Default unit price (MVR) for an item, before any user override. */
export function defaultItemPrice(it: Pick<Item, 'catalogId' | 'width' | 'customParams'>): number {
  const np = networkPrice(it);
  if (np !== null) return np;
  if (BY_ID[it.catalogId] !== undefined) return BY_ID[it.catalogId];
  const c = catalogEntry(it.catalogId);
  const cat = c.furnCategory ?? '';
  if (/^joali-\d$/.test(it.catalogId)) return Math.round((Number(it.customParams?.seats) || Number(it.catalogId.slice(6)) || 1) * BY_CATEGORY[cat]);
  if (cat === 'Kitchen & Appliances') return Math.round(Math.max(0.3, it.width) * BY_CATEGORY[cat]);
  if (cat === 'Wardrobes & Storage') return Math.round(Math.max(0.5, it.width) * BY_CATEGORY[cat]);
  if (cat in BY_CATEGORY) return BY_CATEGORY[cat];
  if (c.group === 'build') return 0;
  return 2500;
}

export const itemPrice = (it: Item) => (typeof it.price === 'number' && it.price >= 0 ? it.price : defaultItemPrice(it));
