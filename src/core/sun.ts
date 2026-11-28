// Approximate solar position (NOAA simplified), good to ~1° for visualisation.

const RAD = Math.PI / 180;

export function dayOfYear(month: number, day: number): number {
  const cum = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  return cum[Math.max(0, Math.min(11, month - 1))] + day;
}

export interface SunPosition {
  /** Elevation above the horizon, degrees. */
  elevation: number;
  /** Azimuth clockwise from true north, degrees. */
  azimuth: number;
}

/**
 * @param hour local clock time (decimal hours) in the site's standard time zone,
 *             estimated from longitude (e.g. Maldives ≈ UTC+5).
 */
export function sunPosition(lat: number, lng: number, month: number, day: number, hour: number): SunPosition {
  const N = dayOfYear(month, day);
  const decl = 23.44 * Math.sin(((2 * Math.PI) / 365) * (284 + N)) * RAD;
  const B = ((2 * Math.PI) / 364) * (N - 81);
  const eot = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B);
  const tz = Math.round(lng / 15);
  const solar = hour + (4 * (lng - 15 * tz) + eot) / 60;
  const H = (15 * (solar - 12)) * RAD;
  const phi = lat * RAD;
  const sinEl = Math.sin(phi) * Math.sin(decl) + Math.cos(phi) * Math.cos(decl) * Math.cos(H);
  const el = Math.asin(Math.max(-1, Math.min(1, sinEl)));
  const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(decl) * Math.cos(phi));
  return { elevation: el / RAD, azimuth: ((az / RAD + 180) % 360 + 360) % 360 };
}

/**
 * Unit vector toward the sun in world space (x = plan east, y = up, z = plan south),
 * accounting for the plan's rotation from true north.
 */
export function sunVector(pos: SunPosition, northAngle: number): [number, number, number] {
  const b = (pos.azimuth - northAngle) * RAD;
  const el = pos.elevation * RAD;
  return [Math.cos(el) * Math.sin(b), Math.sin(el), -Math.cos(el) * Math.cos(b)];
}

export function sunTimes(lat: number, lng: number, month: number, day: number): { sunrise: number; sunset: number } {
  let sunrise: number | null = null;
  let sunset = 18;
  for (let h = 0; h <= 24; h += 0.05) {
    const e = sunPosition(lat, lng, month, day, h).elevation;
    if (e > 0 && sunrise === null) sunrise = h;
    if (e > 0) sunset = h;
  }
  return { sunrise: sunrise ?? 6, sunset };
}

export function formatHour(h: number): string {
  const hh = Math.floor(h);
  const mm = Math.round((h - hh) * 60);
  const ampm = hh >= 12 ? 'PM' : 'AM';
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${h12}:${String(mm === 60 ? 0 : mm).padStart(2, '0')} ${ampm}`;
}
