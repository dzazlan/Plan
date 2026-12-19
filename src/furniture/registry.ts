import {COASTAL} from './gen/coastal';
import {ISLAND} from './gen/island';
import type { Item } from '../core/types';
import type { Generator, FurnCategory, ParamDef, ParamReader, Params, PartFinish, PlanCtx } from './types';
import { SOFAS } from './gen/sofas';
import { STAIRS } from './gen/stairs';
import { MEDIA } from './gen/media';
import { BEDS } from './gen/beds';
import { TABLES } from './gen/tables';
import { CHAIRS } from './gen/chairs';
import { STORAGE } from './gen/storage';
import { KITCHEN } from './gen/kitchen';
import { BATHROOM } from './gen/bathroom';
import { FITTINGS } from './gen/fittings';
import { JOALI } from './gen/joali';
import { SERVICES } from './gen/services';
import { NETWORK } from './gen/network';

export const FURN_CATEGORIES: FurnCategory[] = [
  'Maldivian Joali & Outdoor Seating',
  'Island living & decor',
  'Sofas',
  'Chairs & Seating',
  'Tables',
  'Beds',
  'Wardrobes & Storage',
  'TVs & Media',
  'Kitchen & Appliances',
  'Bathroom',
  'Fittings & Lighting',
  'Network & Data',
  'Stairs',
];

export const GENERATORS: Generator[] = [...JOALI, ...ISLAND, ...COASTAL, ...SOFAS, ...CHAIRS, ...TABLES, ...BEDS, ...STORAGE, ...MEDIA, ...KITCHEN, ...BATHROOM, ...FITTINGS, ...SERVICES, ...NETWORK, ...STAIRS];

export const GEN_BY_ID: Record<string, Generator> = Object.fromEntries(GENERATORS.map((g) => [g.id, g]));

export function generatorFor(catalogId: string): Generator | undefined {
  return GEN_BY_ID[catalogId];
}

export function defaultParams(g: Generator): Params {
  const out: Params = {};
  for (const p of g.params ?? []) out[p.key] = p.def;
  return out;
}

function coerce(def: ParamDef, v: unknown): number | string | boolean {
  switch (def.kind) {
    case 'bool':
      return typeof v === 'boolean' ? v : def.def;
    case 'select':
      return typeof v === 'string' && def.options.some((o) => o.value === v) ? v : def.def;
    case 'int':
      return typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.min(def.max, Math.max(def.min, v))) : def.def;
    default:
      return typeof v === 'number' && Number.isFinite(v) ? Math.min(def.max, Math.max(def.min, v)) : def.def;
  }
}

/** Parameter reader with defaults and range clamping, safe for old or hand-edited projects. */
export function paramReader(g: Generator, custom?: Params): ParamReader {
  const defs = new Map((g.params ?? []).map((p) => [p.key, p]));
  const get = (k: string) => {
    const d = defs.get(k);
    if (!d) return custom?.[k];
    return coerce(d, custom?.[k]);
  };
  return {
    n: (k) => Number(get(k) ?? 0),
    s: (k) => String(get(k) ?? ''),
    b: (k) => Boolean(get(k)),
  };
}

export function planCtx(g: Generator, w: number, d: number, h: number, custom?: Params): PlanCtx {
  return { w, d, h, ...paramReader(g, custom) };
}

/** Resolved finish for a part: explicit override, else the item colour for the primary part, else the default. */
export function partFinish(g: Generator, item: Pick<Item, 'color' | 'partMaterials'>, key: string): PartFinish {
  const o = item.partMaterials?.[key];
  const def = g.parts.find((p) => p.key === key);
  if (o && typeof o.color === 'string' && typeof o.finish === 'string') return o;
  if (def && g.parts[0] === def) return { finish: def.finish, color: item.color || def.color };
  if (def) return { finish: def.finish, color: def.color };
  return { finish: 'painted', color: '#cccccc' };
}
