import OpeningHours from "opening_hours";
import { CATEGORY_EMOJI, type Category, type LngLat, type Place } from "./roamly-data";

const OVERPASS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
];

const FILTERS: Record<Category, string[]> = {
  food: ['["amenity"~"^(restaurant|fast_food)$"]'],
  coffee: ['["amenity"="cafe"]'],
  bars: ['["amenity"~"^(bar|pub)$"]'],
  shops: ['["shop"~"^(clothes|books|gift|supermarket|convenience|bakery|department_store)$"]'],
  outdoors: ['["leisure"~"^(park|garden)$"]'],
};

export async function fetchNearby(c: LngLat, cat: Category, signal?: AbortSignal): Promise<Place[]> {
  const body = FILTERS[cat]
    .map((f) => `nwr(around:900,${c.lat},${c.lng})${f}["name"];`)
    .join("");
  const q = `[out:json][timeout:20];(${body});out center 60;`;
  let lastErr: unknown;
  for (const url of OVERPASS) {
    try {
      const t = AbortSignal.timeout(9000);
      const r = await fetch(url, { method: "POST", body: new URLSearchParams({ data: q }), signal: signal ? AbortSignal.any([signal, t]) : t });
      if (!r.ok) throw new Error(String(r.status));
      const j = (await r.json()) as { elements: { id: number; type: string; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> }[] };
      const out: Place[] = [];
      for (const e of j.elements) {
        const lat = e.lat ?? e.center?.lat, lng = e.lon ?? e.center?.lon, t = e.tags ?? {};
        const name = t["name"];
        if (lat === undefined || lng === undefined || !name) continue;
        const p: Place = { id: `${e.type}${e.id}`, name, category: cat, lat, lng, emoji: CATEGORY_EMOJI[cat] };
        const h = t["opening_hours"], cu = t["cuisine"];
        if (h) p.hours = h;
        if (cu) p.cuisine = cu.split(";")[0]!.replace(/_/g, " ");
        out.push(p);
      }
      return out;
    } catch (e) {
      if (signal?.aborted) throw e;
      lastErr = e;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("Nearby places unavailable");
}

export type PlaceStatus = { kind: "open" | "closing" | "closed" | "unknown"; label: string };

const hhmm = (d: Date) => d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

export function placeStatus(hours: string | undefined, now: Date): PlaceStatus {
  if (!hours) return { kind: "unknown", label: "Hours not listed" };
  try {
    const oh = new OpeningHours(hours, null, { mode: 0 } as never);
    const open = oh.getState(now);
    const next = oh.getNextChange(now);
    if (open) {
      if (!next) return { kind: "open", label: "Open 24 hours" };
      const mins = Math.round((next.getTime() - now.getTime()) / 60000);
      if (mins <= 45) return { kind: "closing", label: `Closes in ${mins} min` };
      return { kind: "open", label: `Open · closes ${hhmm(next)}` };
    }
    if (!next) return { kind: "closed", label: "Closed" };
    const mins = Math.round((next.getTime() - now.getTime()) / 60000);
    if (mins <= 60) return { kind: "closed", label: `Closed · opens in ${mins} min` };
    const sameDay = next.toDateString() === now.toDateString();
    return { kind: "closed", label: `Closed · opens ${sameDay ? "" : next.toLocaleDateString([], { weekday: "short" }) + " "}${hhmm(next)}` };
  } catch {
    return { kind: "unknown", label: "Hours not listed" };
  }
}

export type TravelMode = "foot" | "bike" | "car";
export type RouteResult = { coords: [number, number][]; meters: number; seconds: number };

const ROUTERS: Record<TravelMode, string> = {
  foot: "https://routing.openstreetmap.de/routed-foot/route/v1/foot",
  bike: "https://routing.openstreetmap.de/routed-bike/route/v1/bike",
  car: "https://routing.openstreetmap.de/routed-car/route/v1/driving",
};

export async function fetchRoute(a: LngLat, b: LngLat, mode: TravelMode, signal?: AbortSignal): Promise<RouteResult> {
  const r = await fetch(`${ROUTERS[mode]}/${a.lng},${a.lat};${b.lng},${b.lat}?overview=full&geometries=geojson`, { signal: signal ?? null });
  if (!r.ok) throw new Error(`Route failed (${r.status})`);
  const j = (await r.json()) as { code: string; routes?: { distance: number; duration: number; geometry: { coordinates: [number, number][] } }[] };
  const route = j.routes?.[0];
  if (j.code !== "Ok" || !route) throw new Error("No route found");
  return { coords: route.geometry.coordinates, meters: route.distance, seconds: route.duration };
}

/** Shown only when live place data can't be reached. */
export function samplePlaces(c: LngLat, cat: Category): Place[] {
  const names: Record<Category, string[]> = {
    food: ["Corner Kitchen", "Noodle House", "Little Trattoria", "Taco Stand"],
    coffee: ["Morning Roast", "Slow Pour", "Bean & Leaf"],
    bars: ["The Local", "Night Owl"],
    shops: ["Market Hall", "Paper & Co", "Daily Grocer"],
    outdoors: ["Town Square", "Riverside Garden"],
  };
  const hours = ["Mo-Su 08:00-22:00", "Mo-Su 11:00-23:30", "Mo-Sa 09:00-18:00", "24/7"];
  return names[cat].map((n, i) => ({
    id: `s-${cat}-${i}`, name: n, category: cat, emoji: CATEGORY_EMOJI[cat], sample: true,
    lat: c.lat + Math.sin(i * 2.1) * 0.003, lng: c.lng + Math.cos(i * 2.1) * 0.004, hours: hours[i % hours.length]!,
  }));
}
