/** Parse a location from a Google Maps / Apple Maps / OSM URL, "lat, lng" text, or DMS text. */
export type ParsedLocation = { lat: number; lng: number } | { error: string; shortLink?: boolean };

const valid = (lat: number, lng: number) => Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;

const NUM = '(-?\\d{1,3}(?:\\.\\d+)?)';

function dms(text: string): { lat: number; lng: number } | null {
  // e.g. 6°08'57.2"N 73°17'25.8"E
  const re = /(\d{1,3})\s*°\s*(?:(\d{1,2}(?:\.\d+)?)\s*['′’]\s*)?(?:(\d{1,2}(?:\.\d+)?)\s*(?:["″”]|'')\s*)?([NSEW])/gi;
  const parts: { v: number; h: string }[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const v = parseFloat(m[1]) + (m[2] ? parseFloat(m[2]) / 60 : 0) + (m[3] ? parseFloat(m[3]) / 3600 : 0);
    parts.push({ v, h: m[4].toUpperCase() });
  }
  const la = parts.find((p) => p.h === 'N' || p.h === 'S');
  const lo = parts.find((p) => p.h === 'E' || p.h === 'W');
  if (!la || !lo) return null;
  const lat = la.h === 'S' ? -la.v : la.v;
  const lng = lo.h === 'W' ? -lo.v : lo.v;
  return valid(lat, lng) ? { lat, lng } : null;
}

export function parseLocation(input: string): ParsedLocation {
  let text = input.trim();
  if (!text) return { error: 'Paste a Google Maps link or coordinates' };
  try {
    text = decodeURIComponent(text.replace(/\+/g, ' '));
  } catch {
    /* keep raw */
  }
  const tries: RegExp[] = [
    // exact pin in Google "data=" blobs
    new RegExp(`!3d${NUM}!4d${NUM}`),
    // query parameters: q=, query=, ll=, center=, destination=
    new RegExp(`[?&](?:q|query|ll|sll|center|destination|daddr)=(?:loc:)?\\s*${NUM}\\s*,\\s*${NUM}`),
    // /search/lat,lng  /place/lat,lng  /dir//lat,lng
    new RegExp(`/(?:search|place|dir)/+(?:[^/]*?/)?\\s*${NUM}\\s*,\\s*${NUM}`),
    // viewport centre @lat,lng,zoom
    new RegExp(`@${NUM},${NUM}`),
    // OSM #map=zoom/lat/lng
    new RegExp(`map=\\d+(?:\\.\\d+)?/${NUM}/${NUM}`),
  ];
  for (const re of tries) {
    const m = re.exec(text);
    if (m) {
      const lat = parseFloat(m[1]);
      const lng = parseFloat(m[2]);
      if (valid(lat, lng)) return { lat, lng };
    }
  }
  const d = dms(text);
  if (d) return d;
  if (/^https?:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|g\.co\/kgs)/i.test(input.trim()))
    return {
      shortLink: true,
      error:
        'Short share links can’t be opened from inside the app (Google blocks it). Open the link in your browser, then copy the full address from the address bar, or long-press the pin and copy its coordinates, and paste that here.',
    };
  // plain "lat, lng" or "lat lng"
  const plain = new RegExp(`^\\s*${NUM}\\s*[,; ]\\s*${NUM}\\s*$`).exec(text);
  if (plain) {
    const lat = parseFloat(plain[1]);
    const lng = parseFloat(plain[2]);
    if (valid(lat, lng)) return { lat, lng };
  }
  return { error: 'Couldn’t find coordinates in that. Paste a full Google Maps link or “lat, lng”.' };
}
