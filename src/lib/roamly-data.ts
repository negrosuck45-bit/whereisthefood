import maya from "@/assets/avatar-maya.webp.asset.json";
import noor from "@/assets/avatar-noor.webp.asset.json";
import jules from "@/assets/avatar-jules.webp.asset.json";

export type ActivityId =
  | "walking" | "running" | "driving" | "cycling" | "flying"
  | "sunbathing" | "chilling" | "working" | "eating" | "sleeping";

export const ACTIVITIES: { id: ActivityId; label: string; emoji: string }[] = [
  { id: "walking", label: "Walking", emoji: "🚶" },
  { id: "running", label: "Running", emoji: "🏃" },
  { id: "driving", label: "Driving", emoji: "🚗" },
  { id: "cycling", label: "Cycling", emoji: "🚴" },
  { id: "flying", label: "Flying", emoji: "✈️" },
  { id: "sunbathing", label: "Sunbathing", emoji: "☀️" },
  { id: "chilling", label: "Chilling", emoji: "🛋️" },
  { id: "working", label: "Working", emoji: "💻" },
  { id: "eating", label: "Eating", emoji: "🍜" },
  { id: "sleeping", label: "Sleeping", emoji: "😴" },
];

export const activityOf = (id: ActivityId) => ACTIVITIES.find((a) => a.id === id) ?? ACTIVITIES[0]!;

export type Friend = {
  id: string; name: string; avatar: string;
  lng: number; lat: number; activity: ActivityId;
  heading: string; battery: number; updated: string;
};

export const ME = { lng: -0.1337, lat: 51.5136 };

export const FRIENDS: Friend[] = [
  { id: "maya", name: "Maya", avatar: maya.url, lng: -0.1415, lat: 51.5154, activity: "walking", heading: "Liberty, Regent St", battery: 82, updated: "now" },
  { id: "noor", name: "Noor", avatar: noor.url, lng: -0.1262, lat: 51.5117, activity: "cycling", heading: "Covent Garden", battery: 47, updated: "2m" },
  { id: "jules", name: "Jules", avatar: jules.url, lng: -0.1376, lat: 51.5094, activity: "sunbathing", heading: "Green Park", battery: 19, updated: "5m" },
];

export type Category = "coffee" | "food" | "shops" | "outdoors";
export type Place = { id: string; name: string; category: Category; lng: number; lat: number; opens: number; closes: number; emoji: string };

// opens/closes in minutes from midnight; closes > 1440 means after midnight
export const PLACES: Place[] = [
  { id: "p1", name: "Bar Italia", category: "coffee", lng: -0.1316, lat: 51.5136, opens: 420, closes: 1620, emoji: "☕" },
  { id: "p2", name: "Monmouth Coffee", category: "coffee", lng: -0.1269, lat: 51.5143, opens: 480, closes: 1110, emoji: "☕" },
  { id: "p3", name: "Kiss the Hippo", category: "coffee", lng: -0.1372, lat: 51.5127, opens: 450, closes: 1080, emoji: "☕" },
  { id: "p4", name: "Bao Soho", category: "food", lng: -0.1341, lat: 51.5132, opens: 720, closes: 1320, emoji: "🥟" },
  { id: "p5", name: "Dishoom", category: "food", lng: -0.1271, lat: 51.5124, opens: 480, closes: 1380, emoji: "🍛" },
  { id: "p6", name: "Flat Iron", category: "food", lng: -0.1355, lat: 51.5147, opens: 720, closes: 1350, emoji: "🥩" },
  { id: "p7", name: "Liberty", category: "shops", lng: -0.1405, lat: 51.5139, opens: 600, closes: 1200, emoji: "🛍️" },
  { id: "p8", name: "Foyles", category: "shops", lng: -0.1302, lat: 51.5150, opens: 570, closes: 1260, emoji: "📚" },
  { id: "p9", name: "Golden Square", category: "outdoors", lng: -0.1372, lat: 51.5118, opens: 0, closes: 1440, emoji: "🌳" },
  { id: "p10", name: "Soho Square", category: "outdoors", lng: -0.1323, lat: 51.5154, opens: 450, closes: 1230, emoji: "🌿" },
];

export type PlaceStatus = { kind: "open" | "closing" | "closed"; label: string };

export function placeStatus(p: Place, nowMin: number): PlaceStatus {
  if (p.opens === 0 && p.closes >= 1440) return { kind: "open", label: "Open 24h" };
  const t = nowMin < p.opens && p.closes > 1440 ? nowMin + 1440 : nowMin;
  const fmt = (m: number) => {
    const h = Math.floor((m % 1440) / 60), mm = m % 60;
    return `${h.toString().padStart(2, "0")}:${mm.toString().padStart(2, "0")}`;
  };
  if (t >= p.opens && t < p.closes) {
    const left = p.closes - t;
    if (left <= 30) return { kind: "closing", label: `Closes in ${left} min` };
    return { kind: "open", label: `Open · until ${fmt(p.closes)}` };
  }
  return { kind: "closed", label: `Closed · opens ${fmt(p.opens)}` };
}

export function distanceKm(a: { lng: number; lat: number }, b: { lng: number; lat: number }) {
  const R = 6371, r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
