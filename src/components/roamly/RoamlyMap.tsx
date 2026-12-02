import { useEffect, useRef } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { FRIENDS, ME, activityOf, type ActivityId, type Place } from "@/lib/roamly-data";

type Props = {
  myAvatarEmoji: string;
  myActivity: ActivityId;
  places: Place[];
  focus: { lng: number; lat: number; zoom?: number } | null;
  route: Place | null;
  onFriend: (id: string) => void;
  onPlace: (id: string) => void;
};

export default function RoamlyMap({ myActivity, places, focus, route, onFriend, onPlace }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const placeMarkers = useRef<maplibregl.Marker[]>([]);
  const meEl = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!el.current) return;
    const m = new maplibregl.Map({
      container: el.current,
      style: "https://tiles.openfreemap.org/styles/positron",
      center: [ME.lng, ME.lat], zoom: 2, pitch: 0, attributionControl: { compact: true },
    });
    map.current = m;
    m.on("style.load", () => {
      m.setProjection({ type: "globe" });
      m.flyTo({ center: [ME.lng, ME.lat], zoom: 15.3, pitch: 50, bearing: -15, duration: 3200, essential: true, padding: { top: 60, bottom: Math.round(window.innerHeight * 0.45), left: 0, right: 0 } });
    });
    m.on("load", () => {
      if (!m.getLayer("roamly-3d")) {
        const src = Object.keys(m.getStyle().sources).find((s) => s === "openmaptiles");
        if (src) m.addLayer({ id: "roamly-3d", type: "fill-extrusion", source: src, "source-layer": "building", minzoom: 14,
          paint: { "fill-extrusion-color": "#e7e9e3", "fill-extrusion-height": ["coalesce", ["get", "render_height"], 10], "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0], "fill-extrusion-opacity": 0.8 } });
      }
      m.addSource("route", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      m.addLayer({ id: "route", type: "line", source: "route", layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#3f6b55", "line-width": 5, "line-dasharray": [0.1, 2] } });
    });

    // me
    const me = document.createElement("div");
    me.className = "roamly-me";
    meEl.current = me;
    new maplibregl.Marker({ element: me }).setLngLat([ME.lng, ME.lat]).addTo(m);

    FRIENDS.forEach((f) => {
      const d = document.createElement("button");
      d.className = "roamly-friend";
      d.setAttribute("aria-label", f.name);
      d.innerHTML = `<img src="${f.avatar}" alt=""/><span class="roamly-badge">${activityOf(f.activity).emoji}</span>`;
      d.onclick = (e) => { e.stopPropagation(); onFriend(f.id); };
      new maplibregl.Marker({ element: d, anchor: "bottom" }).setLngLat([f.lng, f.lat]).addTo(m);
    });
    return () => m.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (meEl.current) meEl.current.innerHTML = `<span class="roamly-pulse"></span><span class="roamly-me-dot">${activityOf(myActivity).emoji}</span>`;
  }, [myActivity]);

  useEffect(() => {
    const m = map.current; if (!m) return;
    placeMarkers.current.forEach((p) => p.remove());
    placeMarkers.current = places.map((p) => {
      const d = document.createElement("button");
      d.className = "roamly-place"; d.textContent = p.emoji; d.setAttribute("aria-label", p.name);
      d.onclick = (e) => { e.stopPropagation(); onPlace(p.id); };
      return new maplibregl.Marker({ element: d }).setLngLat([p.lng, p.lat]).addTo(m);
    });
  }, [places, onPlace]);

  useEffect(() => {
    if (focus && map.current) map.current.flyTo({ center: [focus.lng, focus.lat], zoom: focus.zoom ?? 16, duration: 1200, essential: true, padding: { top: 60, bottom: Math.round(window.innerHeight * 0.3), left: 0, right: 0 } });
  }, [focus]);

  useEffect(() => {
    const m = map.current; if (!m) return;
    const apply = () => {
      const s = m.getSource("route") as maplibregl.GeoJSONSource | undefined;
      if (!s) return;
      if (!route) { s.setData({ type: "FeatureCollection", features: [] }); return; }
      const mid: [number, number] = [route.lng, ME.lat];
      s.setData({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: [[ME.lng, ME.lat], mid, [route.lng, route.lat]] } });
      m.fitBounds([[Math.min(ME.lng, route.lng), Math.min(ME.lat, route.lat)], [Math.max(ME.lng, route.lng), Math.max(ME.lat, route.lat)]], { padding: { top: 120, bottom: 380, left: 60, right: 60 }, duration: 1000, maxZoom: 17 });
    };
    if (m.isStyleLoaded() && m.getSource("route")) apply(); else m.once("idle", apply);
  }, [route]);

  return <div className="absolute inset-0"><div ref={el} className="h-full w-full" /></div>;
}
