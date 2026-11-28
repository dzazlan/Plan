import { create } from 'zustand';
import type { Item } from '../core/types';
import { uid } from '../core/geometry';

/** A saved, customised item ("My Favorites"), stored in this browser. */
export interface Favorite {
  id: string;
  name: string;
  item: Pick<Item, 'catalogId' | 'width' | 'depth' | 'height' | 'elevation' | 'color' | 'customParams' | 'partMaterials' | 'flipped' | 'price' | 'name'>;
}

const KEY = 'fps.favorites.v1';

function load(): Favorite[] {
  try {
    const raw = localStorage.getItem(KEY);
    const v = raw ? JSON.parse(raw) : [];
    return Array.isArray(v) ? v.filter((f) => f && typeof f.id === 'string' && f.item && typeof f.item.catalogId === 'string') : [];
  } catch {
    return [];
  }
}

function save(list: Favorite[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* storage full or blocked: favourites stay for this session */
  }
}

interface FavState {
  list: Favorite[];
  add: (it: Item, name: string) => void;
  remove: (id: string) => void;
}

export const useFavorites = create<FavState>((set, get) => ({
  list: load(),
  add: (it, name) => {
    const { catalogId, width, depth, height, elevation, color, customParams, partMaterials, flipped, price } = it;
    const fav: Favorite = { id: uid('fav'), name, item: { catalogId, width, depth, height, elevation, color, customParams, partMaterials, flipped, price, name: it.name } };
    const list = [fav, ...get().list];
    set({ list });
    save(list);
  },
  remove: (id) => {
    const list = get().list.filter((f) => f.id !== id);
    set({ list });
    save(list);
  },
}));

export function favoriteById(id: string): Favorite | undefined {
  return useFavorites.getState().list.find((f) => f.id === id);
}
