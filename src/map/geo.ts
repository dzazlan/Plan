import type { Site, Vec2 } from '../core/types';

const M_PER_DEG_LAT = 110574;
const M_PER_DEG_LNG_EQ = 111320;

/** Plan metres (x right, y down, rotated by site.northAngle) → lat/lng. */
export function planToLatLng(p: Vec2, site: Pick<Site, 'lat' | 'lng' | 'northAngle'>): [number, number] {
  const t = (site.northAngle * Math.PI) / 180;
  const u = -p.y;
  const E = p.x * Math.cos(t) + u * Math.sin(t);
  const N = -p.x * Math.sin(t) + u * Math.cos(t);
  return [site.lat + N / M_PER_DEG_LAT, site.lng + E / (M_PER_DEG_LNG_EQ * Math.cos((site.lat * Math.PI) / 180))];
}

export function latLngToPlan(lat: number, lng: number, site: Pick<Site, 'lat' | 'lng' | 'northAngle'>): Vec2 {
  const t = (site.northAngle * Math.PI) / 180;
  const N = (lat - site.lat) * M_PER_DEG_LAT;
  const E = (lng - site.lng) * M_PER_DEG_LNG_EQ * Math.cos((site.lat * Math.PI) / 180);
  const x = E * Math.cos(t) - N * Math.sin(t);
  const u = E * Math.sin(t) + N * Math.cos(t);
  return { x, y: -u };
}
