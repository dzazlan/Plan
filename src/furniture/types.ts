import type * as THREE from 'three';
import type { Item } from '../core/types';
import type { Sym } from '../editor2d/symbols';
import type { Kit } from './kit';

/** Surface finishes a part can use. Each has its own look; the colour tints it. */
export type FinishId =
  | 'fabric'
  | 'boucle'
  | 'velvet'
  | 'leather'
  | 'wood-oak'
  | 'wood-walnut'
  | 'wood-teak'
  | 'wood-white'
  | 'painted'
  | 'lacquer'
  | 'matte-black'
  | 'chrome'
  | 'brushed-steel'
  | 'brass'
  | 'copper'
  | 'painted-steel'
  | 'glass-clear'
  | 'glass-tinted'
  | 'glass-frosted'
  | 'mirror'
  | 'marble'
  | 'granite'
  | 'concrete'
  | 'ceramic'
  | 'plastic'
  | 'rubber'
  | 'rope-nylon'
  | 'rope-coir'
  | 'rope-striped';

export interface PartFinish {
  finish: FinishId;
  color: string;
}

export interface PartDef {
  key: string;
  label: string;
  finish: FinishId;
  color: string;
  /** Finishes offered for this part. Defaults to the finish family of `finish`. */
  finishes?: FinishId[];
}

export type ParamValue = number | string | boolean;

export type ParamDef =
  | { key: string; label: string; kind: 'int'; min: number; max: number; def: number }
  | { key: string; label: string; kind: 'range'; min: number; max: number; step: number; def: number; suffix?: string }
  | { key: string; label: string; kind: 'length'; min: number; max: number; def: number; get?: (item: Item, p: ParamReader) => number }
  | { key: string; label: string; kind: 'select'; options: { value: string; label: string }[]; def: string }
  | { key: string; label: string; kind: 'bool'; def: boolean };

export type FurnCategory =
  | 'Sofas'
  | 'Island living & decor'
  | 'Stairs'
  | 'TVs & Media'
  | 'Beds'
  | 'Tables'
  | 'Chairs & Seating'
  | 'Wardrobes & Storage'
  | 'Kitchen & Appliances'
  | 'Bathroom'
  | 'Fittings & Lighting'
  | 'Network & Data'
  | 'Maldivian Joali & Outdoor Seating';

export type Params = Record<string, ParamValue>;

export interface ParamReader {
  n(key: string): number;
  s(key: string): string;
  b(key: string): boolean;
}

export interface GenCtx extends ParamReader {
  w: number;
  d: number;
  h: number;
  k: Kit;
  mat(part: string): THREE.Material;
  color(part: string): string;
  item: Item;
}

export interface PlanCtx extends ParamReader {
  w: number;
  d: number;
  h: number;
}

export interface LightSpec {
  color: string;
  intensity: number;
  distance: number;
  /** Height of the light above the item's base (item-local). */
  y: number;
  spot?: boolean;
  /** Extra point lights spread along x (e.g. a vanity strip), in item-local metres. */
  xs?: number[];
}

export interface Generator {
  id: string;
  name: string;
  category: FurnCategory;
  tags?: string;
  /** Default width, depth, height in metres. */
  size: [number, number, number];
  elevation?: number;
  parts: PartDef[];
  params?: ParamDef[];
  /** Hangs on a wall: wall snap is on by default and the back faces the wall. */
  wallMount?: boolean;
  /** Mounted to the ceiling: placed at ceiling height by default. */
  ceilingMount?: boolean;
  light?: (c: PlanCtx & { item: Item }) => LightSpec | null;
  /** Called after a parameter changes so dependent sizes can follow (e.g. seat count → width). */
  onParam?: (item: Item, key: string, p: ParamReader) => void;
  build(c: GenCtx): void;
  plan(c: PlanCtx): Sym[];
}
