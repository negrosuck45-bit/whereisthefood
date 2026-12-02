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


export const FRIENDS: Friend[] = [
  { id: "maya", name: "Maya", avatar: maya.url, lng: -0.1415, lat: 51.5154, activity: "walking", heading: "Liberty, Regent St", battery: 82, updated: "now" },
  { id: "noor", name: "Noor", avatar: noor.url, lng: -0.1262, lat: 51.5117, activity: "cycling", heading: "Covent Garden", battery: 47, updated: "2m" },
  { id: "jules", name: "Jules", avatar: jules.url, lng: -0.1376, lat: 51.5094, activity: "sunbathing", heading: "Green Park", battery: 19, updated: "5m" },
];

export type Category = "food" | "coffee" | "bars" | "shops" | "outdoors";

export type Place = {
  id: string; name: string; category: Category; lng: number; lat: number;
  hours?: string; emoji: string; cuisine?: string; sample?: boolean;
};

export const CATEGORY_EMOJI: Record<Category, string> = { food: "🍽️", coffee: "☕", bars: "🍸", shops: "🛍️", outdoors: "🌳" };

export function distanceKm(a: { lng: number; lat: number }, b: { lng: number; lat: number }) {
  const R = 6371, r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export type LngLat = { lng: number; lat: number };
export const DEFAULT_CENTER: LngLat = { lng: -0.1337, lat: 51.5136 };

/** Sample friends placed around wherever the user is. */
export function friendsAround(me: LngLat): Friend[] {
  return FRIENDS.map((f) => ({ ...f, lng: me.lng + (f.lng - DEFAULT_CENTER.lng), lat: me.lat + (f.lat - DEFAULT_CENTER.lat) }));
}
