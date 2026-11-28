import * as THREE from 'three';
import type { Item } from '../core/types';
import { Kit } from './kit';
import { finishMaterial } from './finishes';
import { paramReader, partFinish, planCtx } from './registry';
import type { Generator, LightSpec } from './types';

/** Builds a generated item in item-local space (base at y = 0, front facing +z). */
export function buildGenerated(item: Item, g: Generator): THREE.Group {
  const k = new Kit();
  const p = paramReader(g, item.customParams);
  g.build({
    ...p,
    w: item.width,
    d: item.depth,
    h: item.height,
    k,
    item,
    mat: (part) => {
      const f = partFinish(g, item, part);
      return finishMaterial(f.finish, f.color);
    },
    color: (part) => partFinish(g, item, part).color,
  });
  return k.g;
}

export function generatedLight(item: Item, g: Generator): LightSpec | null {
  if (!g.light) return null;
  return g.light({ ...planCtx(g, item.width, item.depth, item.height, item.customParams), item });
}
