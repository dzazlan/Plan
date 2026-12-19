import type { PartFinish } from '../furniture/types';

// Core data model. All lengths are stored in metres, angles in radians.
// Plan coordinates: +x to the east (right), +y to the south (down on screen).
// In 3D, plan (x, y) maps to world (x, -, y) and height is +Y.

export interface Vec2 {
  x: number;
  y: number;
}

export type WallMaterialId =
  | 'concrete'
  | 'brick'
  | 'coral'
  | 'drywall'
  | 'glass'
  | 'wood'
  | 'tile'
  | 'plaster'
  | 'boundary';

export type FloorMaterialId =
  | 'tile-white'
  | 'tile-terrazzo'
  | 'wood-oak'
  | 'wood-dark'
  | 'concrete'
  | 'marble'
  | 'carpet'
  | 'vinyl'
  | 'deck';

export interface Wall {
  id: string;
  levelId: string;
  a: Vec2;
  b: Vec2;
  /** Sagitta of a circular arc between a and b (0 = straight). Positive bulges to the left of a→b. */
  bulge: number;
  thickness: number;
  height: number;
  /** Height at end b; when different from `height` the wall top slopes. */
  heightEnd: number;
  material: WallMaterialId;
  color: string;
}

export type OpeningKind =
  | 'door-single'
  | 'door-double'
  | 'door-sliding'
  | 'door-glass'
  | 'window'
  | 'window-wide'
  | 'window-fixed'
  | 'opening';

export interface Opening {
  id: string;
  wallId: string;
  kind: OpeningKind;
  /** Position of the opening centre along the wall, 0..1 of its length. */
  t: number;
  width: number;
  height: number;
  sill: number;
  /** Mirror the swing side of doors. */
  flip: boolean;
}

export type CeilingFinish = 'gypsum' | 'pvc' | 'plywood';
/** Nominal sawn pine sections (inches). */
export type TimberSize = '2x2' | '2x3' | '2x4';

/** Timber-grid ceiling: pine joists and battens at ceiling height with a board or panel finish. */
export interface CeilingSpec {
  /** Ceiling height above the floor; 0 = at the top of the walls. */
  height: number;
  finish: CeilingFinish;
  /** Main joists (runners). */
  joist: TimberSize;
  /** Cross battens between the joists, and the perimeter batten on the walls. */
  batten: TimberSize;
  joistSpacing: number;
  battenSpacing: number;
  /** Direction the main joists run: 'auto' spans the short way across the room. */
  direction: 'auto' | 'x' | 'y';
  /** Joists hung from the roof structure or slab above (otherwise they span wall to wall). */
  hangers: boolean;
  hangerSpacing: number;
}

export interface Room {
  id: string;
  levelId: string;
  name: string;
  points: Vec2[];
  floor: FloorMaterialId;
  floorColor: string;
  ceilingColor: string;
  showCeiling: boolean;
  /** This room's own ceiling settings; anything left out comes from the floor's settings. */
  ceiling?: Partial<CeilingSpec>;
}

export interface Item {
  id: string;
  levelId: string;
  catalogId: string;
  x: number;
  y: number;
  rotation: number;
  width: number;
  depth: number;
  height: number;
  elevation: number;
  color: string;
  /** For catalogId 'custom-model', the id of the stored model blob. */
  modelId?: string;
  name?: string;
  /** Parametric options for generated furniture (seat count, screen size, door count…). */
  customParams?: Record<string, number | string | boolean>;
  /** Per-part finish and colour overrides, keyed by part name. */
  partMaterials?: Record<string, PartFinish>;
  /** Mirrored left-to-right. */
  flipped?: boolean;
  /** Items sharing a group id move, duplicate and delete together. */
  groupId?: string;
  /** Snap the back of the item to the nearest wall while moving. */
  wallSnap?: boolean;
  /** Keep width, depth and height proportional when resizing. */
  lockAspect?: boolean;
  /** Unit price override (MVR) for the furniture estimate. */
  price?: number;
}

export type PlantSpecies =
  | 'coconut'
  | 'pandanus'
  | 'breadfruit'
  | 'banana'
  | 'papaya'
  | 'bougainvillea'
  | 'hibiscus'
  | 'mango'
  | 'lime'
  | 'guava'
  | 'areca'
  | 'fern'
  | 'aloe'
  | 'calathea'
  | 'ixora'
  | 'periwinkle'
  | 'marigold'
  | 'frangipani'
  | 'sea-almond'
  | 'coastal-shrub';

export interface Plant {
  id: string;
  species: PlantSpecies;
  x: number;
  y: number;
  scale: number;
  rotation: number;
}

export type TerrainKind = 'grass' | 'sand' | 'paver' | 'soil' | 'water' | 'gravel';

export interface TerrainStroke {
  id: string;
  kind: TerrainKind;
  radius: number;
  points: Vec2[];
}

export interface Dimension {
  id: string;
  levelId: string;
  a: Vec2;
  b: Vec2;
  offset: number;
}

export interface Label {
  id: string;
  levelId: string;
  x: number;
  y: number;
  text: string;
  size: number;
  color: string;
}

export interface Level {
  id: string;
  name: string;
  elevation: number;
  height: number;
  visible: boolean;
  /** Ceiling settings for every room on this floor (rooms can override them). */
  ceiling?: Partial<CeilingSpec>;
}

export interface Site {
  lat: number;
  lng: number;
  /** Clockwise rotation (degrees) of the plan's "up" direction from true north. */
  northAngle: number;
  plot: Vec2[];
  setback: number;
  ground: TerrainKind;
}

/** Service line kinds: two electrical circuits, four plumbing lines and two network cables. */
export type MepKind = 'power' | 'lighting' | 'cold' | 'hot' | 'drain' | 'vent' | 'data' | 'fiber';

/** A drawn electrical cable or plumbing pipe run (plan polyline on a level). */
export interface MepRun {
  id: string;
  levelId: string;
  kind: MepKind;
  points: Vec2[];
}

export type LabourTrade = 'mason' | 'tiler' | 'carpenter' | 'electrician' | 'plumber' | 'painter' | 'helper' | 'custom';

/** A labour line: a crew of one trade, paid per day or per hour. */
export interface LabourRow {
  id: string;
  trade: LabourTrade;
  name: string;
  workers: number;
  rate: number;
  per: 'day' | 'hour';
  hoursPerDay: number;
  /** Crew days; null means "estimate from the drawing". */
  days: number | null;
}

/** A structural pillar (RC column) on a level, spanning the level's storey height. */
export interface Column {
  id: string;
  levelId: string;
  x: number;
  y: number;
  /** Size along the column's local x (rotated by `rotation`). */
  width: number;
  depth: number;
  rotation: number;
  /** Placed by auto-placement (re-running auto-place replaces these). */
  auto?: boolean;
  /** Pad footing side length; ground-level columns only. Set by auto-sizing unless `footingCustom`. */
  footing?: number;
  footingThickness?: number;
  /** The user set this pillar's section by hand, so auto-sizing leaves it alone. */
  sizeCustom?: boolean;
  /** The user set this footing by hand, so auto-sizing leaves it alone. */
  footingCustom?: boolean;
}

export type RoofType = 'flat' | 'shed' | 'gable' | 'hip';
export type RoofCovering = 'sheet' | 'tile' | 'concrete';

export interface Roof {
  id: string;
  levelId: string;
  type: RoofType;
  /** Footprint at the outer face of the walls. The eave line is this outline pushed out by `overhang`. */
  points: Vec2[];
  /** Pitch in degrees (ignored for flat). */
  pitch: number;
  overhang: number;
  /** Gable ends: 'auto' picks the short ends of each wing; 'x' / 'y' sets the ridge direction. */
  ridge: 'auto' | 'x' | 'y';
  /** Mono-pitch: which side the roof slopes down to (plan directions). */
  slope: 'down' | 'up' | 'left' | 'right';
  thickness: number;
  /** Extra height above the wall tops. */
  raise: number;
  /** Flat roofs: parapet height (0 = none). */
  parapet: number;
  covering: RoofCovering;
  color: string;
}

/** Project-wide structural settings (foundation, beams, frames, design loads). */
export interface StructureSpec {
  /** Bottom of the footings below ground level. */
  foundationDepth: number;
  footingSize: number;
  footingThickness: number;
  stripWidth: number;
  stripThickness: number;
  /** Blockwork between strip footing and plinth beam. */
  foundationWall: boolean;
  plinthWidth: number;
  plinthDepth: number;
  /** Plinth beam top relative to the ground floor level (usually 0). */
  plinthTop: number;
  columnWidth: number;
  columnDepth: number;
  /** Maximum clear spacing between pillars along a wall for auto-placement. */
  columnSpacing: number;
  ringBeamDepth: number;
  lintelDepth: number;
  lintelBearing: number;
  frameWidth: number;
  slabThickness: number;
  /** Allowable soil bearing pressure, kPa. */
  soilBearing: number;
  /** Concrete cube strength, MPa. */
  concreteGrade: number;
  /** Floor live load, kPa. */
  liveLoad: number;
  /** Keep RC pillars at corners, junctions and intervals in step with the walls. */
  autoPillars: boolean;
  /** Size footings, strip footings and automatic pillars from the loads (the sizes above act as minimums). */
  autoSize: boolean;
  /** Strip footing width worked out by auto-sizing (0 = none yet). */
  autoStripWidth: number;
  /** Spots where the user deleted an automatic pillar, so it is not put back. */
  pillarExclusions: { levelId: string; x: number; y: number }[];
}

export interface Project {
  energy?: import("./solar").Energy;
  version: 1;
  name: string;
  levels: Level[];
  walls: Wall[];
  openings: Opening[];
  rooms: Room[];
  items: Item[];
  plants: Plant[];
  terrain: TerrainStroke[];
  dimensions: Dimension[];
  labels: Label[];
  mep: MepRun[];
  /** Labour lines for the estimate. Missing in older projects; defaults are used then. */
  labour?: LabourRow[];
  columns: Column[];
  roofs: Roof[];
  structure: StructureSpec;
  site: Site;
}

export type UnitSystem = 'hybrid' | 'metric' | 'imperial';
export type Currency = 'MVR' | 'USD';

export type SelectionKind = 'wall' | 'opening' | 'room' | 'item' | 'plant' | 'dimension' | 'label' | 'terrain' | 'mep' | 'column' | 'roof';

export interface Selection {
  kind: SelectionKind;
  id: string;
}
