import type { PlantSpecies } from './types';
import { GENERATORS } from '../furniture/registry';
import type { FurnCategory } from '../furniture/types';

export type CatalogGroup = 'home' | 'office' | 'outdoor' | 'build' | 'lighting';

export interface CatalogEntry {
  id: string;
  name: string;
  group: CatalogGroup;
  category: string;
  width: number;
  depth: number;
  height: number;
  elevation?: number;
  color: string;
  tags?: string;
  light?: { color: string; intensity: number; distance: number; spot?: boolean };
  /** Superseded by a parametric generator: still builds for old projects, hidden from the catalog. */
  hidden?: boolean;
  /** Built by a parametric generator (src/furniture). */
  generated?: boolean;
  furnCategory?: FurnCategory;
  wallMount?: boolean;
  ceilingMount?: boolean;
}

const e = (
  id: string,
  name: string,
  group: CatalogGroup,
  category: string,
  width: number,
  depth: number,
  height: number,
  color: string,
  extra: Partial<CatalogEntry> = {},
): CatalogEntry => ({ id, name, group, category, width, depth, height, color, ...extra });

export const CATALOG: CatalogEntry[] = [
  // Home — living room
  e('sofa-3', '3-seat sofa', 'home', 'Living room', 2.1, 0.9, 0.85, '#7c8b99'),
  e('sofa-l', 'L-shaped sofa', 'home', 'Living room', 2.6, 1.8, 0.85, '#8d8170'),
  e('armchair', 'Armchair', 'home', 'Living room', 0.85, 0.85, 0.85, '#b07d54'),
  e('coffee-table', 'Coffee table', 'home', 'Living room', 1.2, 0.6, 0.42, '#8a5a35'),
  e('side-table', 'Side table', 'home', 'Living room', 0.5, 0.5, 0.55, '#8a5a35'),
  e('tv-unit', 'TV unit + TV', 'home', 'Living room', 1.8, 0.45, 1.25, '#3b3b3b'),
  e('bookshelf', 'Bookshelf', 'home', 'Living room', 1.0, 0.35, 1.9, '#9b6b43'),
  e('rug', 'Area rug', 'home', 'Living room', 2.4, 1.7, 0.02, '#b55d4c'),
  e('joali', 'Joali chair (rope seat)', 'home', 'Living room', 0.7, 1.0, 0.9, '#c8a26a', { tags: 'maldives outdoor rope' }),

  // Home — bedroom
  e('bed-double', 'Double bed', 'home', 'Bedroom', 1.6, 2.1, 0.95, '#e8e2d6'),
  e('bed-king', 'King bed', 'home', 'Bedroom', 1.95, 2.15, 1.0, '#dcd2c2'),
  e('bed-single', 'Single bed', 'home', 'Bedroom', 1.0, 2.0, 0.9, '#d9e3ea'),
  e('wardrobe', 'Wardrobe', 'home', 'Bedroom', 1.8, 0.6, 2.2, '#c9b8a0'),
  e('nightstand', 'Nightstand', 'home', 'Bedroom', 0.5, 0.42, 0.55, '#a07650'),
  e('dresser', 'Dresser', 'home', 'Bedroom', 1.2, 0.5, 0.85, '#a07650'),
  e('desk-home', 'Study desk', 'home', 'Bedroom', 1.2, 0.6, 0.75, '#d2b48c'),

  // Home — kitchen
  e('kitchen-counter', 'Base cabinet + counter', 'home', 'Kitchen', 2.4, 0.62, 0.9, '#f1f1ef'),
  e('upper-cabinet', 'Wall cabinet', 'home', 'Kitchen', 1.2, 0.35, 0.7, '#f1f1ef', { elevation: 1.45 }),
  e('kitchen-island', 'Kitchen island', 'home', 'Kitchen', 1.8, 0.9, 0.92, '#40505e'),
  e('fridge', 'Refrigerator', 'home', 'Kitchen', 0.8, 0.72, 1.85, '#d6d9dc'),
  e('stove', 'Cooktop + oven', 'home', 'Kitchen', 0.6, 0.62, 0.9, '#2d2f33'),
  e('sink-cabinet', 'Kitchen sink', 'home', 'Kitchen', 0.9, 0.62, 0.9, '#f1f1ef'),

  // Home — bathroom
  e('toilet', 'Toilet', 'home', 'Bathroom', 0.4, 0.68, 0.78, '#fafafa'),
  e('vanity', 'Vanity + basin', 'home', 'Bathroom', 0.9, 0.5, 0.85, '#efe9e0'),
  e('shower', 'Shower enclosure', 'home', 'Bathroom', 0.9, 0.9, 2.0, '#bfe3ef'),
  e('bathtub', 'Bathtub', 'home', 'Bathroom', 1.7, 0.75, 0.58, '#fafafa'),
  e('washing-machine', 'Washing machine', 'home', 'Bathroom', 0.6, 0.6, 0.85, '#f4f4f4'),

  // Home — dining
  e('dining-table-6', 'Dining table (6 seats)', 'home', 'Dining', 1.8, 0.9, 0.75, '#8a5a35'),
  e('dining-table-4', 'Round table (4 seats)', 'home', 'Dining', 1.1, 1.1, 0.75, '#b88b5a'),
  e('dining-chair', 'Dining chair', 'home', 'Dining', 0.45, 0.5, 0.9, '#6f4e37'),
  e('bar-stool', 'Bar stool', 'home', 'Dining', 0.4, 0.4, 0.75, '#2f2f2f'),

  // Office
  e('workstation', 'Workstation desk', 'office', 'Workstations', 1.4, 0.7, 0.75, '#e9e6df'),
  e('workstation-pod', '4-person workstation pod', 'office', 'Workstations', 2.8, 1.5, 1.2, '#e9e6df'),
  e('standing-desk', 'Standing desk', 'office', 'Workstations', 1.4, 0.7, 1.05, '#d9d4c9'),
  e('ergo-chair', 'Ergonomic chair', 'office', 'Seating', 0.65, 0.65, 1.15, '#2b2f36'),
  e('office-sofa', 'Lounge sofa', 'office', 'Seating', 1.8, 0.8, 0.75, '#4f6b6e'),
  e('conference-table', 'Conference table (8–10)', 'office', 'Meeting', 3.6, 1.2, 0.75, '#5b4636'),
  e('meeting-table', 'Meeting table (4)', 'office', 'Meeting', 1.2, 1.2, 0.75, '#e9e6df'),
  e('whiteboard', 'Whiteboard', 'office', 'Meeting', 1.8, 0.08, 1.2, '#ffffff', { elevation: 0.9 }),
  e('reception-desk', 'Reception desk', 'office', 'Reception', 2.6, 1.6, 1.1, '#e8e3da'),
  e('filing-cabinet', 'Filing cabinet', 'office', 'Storage', 0.5, 0.62, 1.32, '#6b7280'),
  e('storage-cabinet', 'Storage cupboard', 'office', 'Storage', 0.9, 0.45, 1.9, '#d1d5db'),
  e('glass-partition', 'Glass partition', 'office', 'Partitions', 2.0, 0.08, 2.4, '#a5d8e6'),
  e('acoustic-partition', 'Acoustic screen', 'office', 'Partitions', 1.6, 0.06, 1.5, '#4d6a8a'),
  e('printer', 'Printer / copier', 'office', 'Storage', 0.6, 0.6, 1.1, '#e5e7eb'),
  e('planter', 'Indoor planter', 'office', 'Decor', 0.5, 0.5, 1.4, '#4b7a3a'),

  // Outdoor furniture
  e('sun-lounger', 'Sun lounger', 'outdoor', 'Outdoor', 0.7, 1.95, 0.45, '#efe7da'),
  e('parasol', 'Beach parasol', 'outdoor', 'Outdoor', 2.4, 2.4, 2.4, '#f4f1e8'),
  e('outdoor-table', 'Outdoor table set', 'outdoor', 'Outdoor', 1.6, 1.6, 0.75, '#9c7a54'),
  e('hammock', 'Hammock', 'outdoor', 'Outdoor', 3.2, 1.0, 1.4, '#e1c99a'),
  e('pool', 'Swimming pool', 'outdoor', 'Outdoor', 6, 3, 0.1, '#33a9d1'),

  // Build
  e('stair-straight', 'Straight staircase', 'build', 'Stairs', 1.0, 3.6, 3.0, '#bfb6a8'),
  e('stair-l', 'L-shaped staircase', 'build', 'Stairs', 2.2, 2.6, 3.0, '#bfb6a8'),
  e('stair-spiral', 'Spiral staircase', 'build', 'Stairs', 1.8, 1.8, 3.0, '#7d8288'),
  e('column-square', 'Square column', 'build', 'Structure', 0.3, 0.3, 3.0, '#d6d3cc'),
  e('column-round', 'Round column', 'build', 'Structure', 0.35, 0.35, 3.0, '#d6d3cc'),
  e('slab', 'Floor / roof slab', 'build', 'Structure', 4, 4, 0.15, '#c8c4bb'),

  // Lighting
  e('ceiling-light', 'Ceiling light', 'lighting', 'Lighting', 0.4, 0.4, 0.08, '#ffffff', { elevation: 2.62, light: { color: '#fff1d6', intensity: 6, distance: 7 } }),
  e('pendant-light', 'Pendant light', 'lighting', 'Lighting', 0.35, 0.35, 0.6, '#222222', { elevation: 2.1, light: { color: '#ffd9a0', intensity: 5, distance: 6 } }),
  e('spot-light', 'Spot light', 'lighting', 'Lighting', 0.12, 0.12, 0.1, '#e5e5e5', { elevation: 2.6, light: { color: '#fff6e6', intensity: 8, distance: 6, spot: true } }),
  e('floor-lamp', 'Floor lamp', 'lighting', 'Lighting', 0.4, 0.4, 1.6, '#c9b28a', { light: { color: '#ffd8a8', intensity: 3, distance: 5 } }),
  e('garden-light', 'Garden bollard light', 'lighting', 'Lighting', 0.15, 0.15, 0.7, '#333333', { light: { color: '#ffe2b0', intensity: 2, distance: 5 } }),
];

const SUPERSEDED = new Set([
  'sofa-3', 'sofa-l', 'armchair', 'coffee-table', 'tv-unit', 'bookshelf', 'joali',
  'bed-double', 'bed-king', 'bed-single', 'wardrobe', 'dresser', 'desk-home',
  'kitchen-counter', 'upper-cabinet', 'kitchen-island', 'fridge', 'stove', 'sink-cabinet',
  'toilet', 'vanity', 'shower', 'bathtub', 'dining-table-6', 'dining-table-4', 'dining-chair', 'bar-stool',
  'ergo-chair', 'stair-straight', 'stair-l', 'stair-spiral', 'ceiling-light', 'pendant-light', 'spot-light', 'floor-lamp',
]);
for (const c of CATALOG) if (SUPERSEDED.has(c.id)) c.hidden = true;

const groupOf = (cat: FurnCategory): CatalogGroup => (cat === 'Stairs' ? 'build' : cat === 'Fittings & Lighting' || cat === 'Network & Data' ? 'lighting' : cat === 'Maldivian Joali & Outdoor Seating' ? 'outdoor' : 'home');

for (const g of GENERATORS) {
  CATALOG.push({
    id: g.id,
    name: g.name,
    group: groupOf(g.category),
    category: g.category,
    furnCategory: g.category,
    width: g.size[0],
    depth: g.size[1],
    height: g.size[2],
    elevation: g.elevation,
    color: g.parts[0]?.color ?? '#cccccc',
    tags: g.tags,
    generated: true,
    wallMount: g.wallMount,
    ceilingMount: g.ceilingMount,
  });
}

export const CUSTOM_MODEL_ID = 'custom-model';

export const CATALOG_BY_ID: Record<string, CatalogEntry> = Object.fromEntries(CATALOG.map((c) => [c.id, c]));

export function catalogEntry(id: string): CatalogEntry {
  return (
    CATALOG_BY_ID[id] ?? {
      id,
      name: 'Imported model',
      group: 'home',
      category: 'Imported',
      width: 1,
      depth: 1,
      height: 1,
      color: '#cccccc',
    }
  );
}

export interface PlantDef {
  id: PlantSpecies;
  name: string;
  local: string;
  height: number;
  canopy: number;
  color: string;
}

export const PLANTS: PlantDef[] = [
  { id: 'coconut', name: 'Coconut palm', local: 'Ruh', height: 9, canopy: 3.2, color: '#3f8f3a' },
  { id: 'pandanus', name: 'Screw pine (pandanus)', local: 'Kashikeyo', height: 4.5, canopy: 2.4, color: '#5a9a47' },
  { id: 'breadfruit', name: 'Breadfruit tree', local: 'Bambukeyo', height: 8, canopy: 3.8, color: '#2f7a34' },
  { id: 'banana', name: 'Banana plant', local: 'Dhonkeyo', height: 3.6, canopy: 1.8, color: '#6fae3d' },
  { id: 'papaya', name: 'Papaya tree', local: 'Falhoa', height: 4, canopy: 1.5, color: '#4f9a3a' },
  { id: 'bougainvillea', name: 'Bougainvillea', local: 'Bougainvillea', height: 2, canopy: 1.5, color: '#d9348a' },
  { id: 'hibiscus', name: 'Hibiscus', local: 'Fiyaathoshi', height: 1.8, canopy: 1.2, color: '#d7263d' },
  { id: 'mango', name: 'Mango tree', local: 'Fruit tree', height: 6, canopy: 5, color: '#427632' },
  { id: 'lime', name: 'Lime tree', local: 'Fruit tree', height: 2.6, canopy: 2.2, color: '#6f9f30' },
  { id: 'guava', name: 'Guava tree', local: 'Fruit tree', height: 3.6, canopy: 3, color: '#3b8237' },
  { id: 'areca', name: 'Areca palm', local: 'Foliage', height: 4, canopy: 2.8, color: '#619937' },
  { id: 'fern', name: 'Bird’s nest fern', local: 'Foliage', height: 0.6, canopy: 1.2, color: '#78ab4d' },
  { id: 'aloe', name: 'Aloe vera', local: 'Foliage', height: 0.5, canopy: 0.9, color: '#66978a' },
  { id: 'calathea', name: 'Calathea', local: 'Foliage', height: 0.94, canopy: 1.6, color: '#30824d' },
  { id: 'ixora', name: 'Scarlet ixora', local: 'Flowering', height: 1.1, canopy: 1.25, color: '#ff5337' },
  { id: 'periwinkle', name: 'Pink periwinkle', local: 'Flowering', height: 0.35, canopy: 0.42, color: '#eb92dc' },
  { id: 'marigold', name: 'Golden marigold', local: 'Flowering', height: 0.48, canopy: 0.55, color: '#ffae12' },
  { id: 'frangipani', name: 'Frangipani', local: 'Gulhabu', height: 4, canopy: 2.6, color: '#f3e9d2' },
  { id: 'sea-almond', name: 'Sea almond (Indian almond)', local: 'Midhili', height: 10, canopy: 5, color: '#3a7d2e' },
  { id: 'coastal-shrub', name: 'Coastal shrub (beach naupaka)', local: 'Magoo', height: 1.2, canopy: 1.4, color: '#4b8f45' },
];

export const PLANTS_BY_ID = Object.fromEntries(PLANTS.map((p) => [p.id, p])) as Record<PlantSpecies, PlantDef>;
