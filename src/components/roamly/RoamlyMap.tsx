import { useEffect, useRef } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { activityOf, type ActivityId, type Friend, type LngLat, type Place } from "@/lib/roamly-data";

type Props = {
  me: LngLat;
  myActivity: ActivityId;
  friends: Friend[];
  places: Place[];
  selectedPlace: string | null;
  focus: (LngLat & { zoom?: number; key: number }) | null;
  routeCoords: [number, number][] | null;
  onFriend: (id: string) => void;
  onPlace: (id: string) => void;
};

const pad = (bottom: number) => ({ top: 90, bottom: Math.round(window.innerHeight * bottom), left: 40, right: 40 });

export default function RoamlyMap({ me, myActivity, friends, places, selectedPlace, focus, routeCoords, onFriend, onPlace }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const meMarker = useRef<maplibregl.Marker | null>(null);
  const friendMarkers = useRef<maplibregl.Marker[]>([]);
  const placeMarkers = useRef<maplibregl.Marker[]>([]);
  const ready = useRef<Promise<void> | null>(null);

  useEffect(() => {
    if (!el.current) return;
    const m = new maplibregl.Map({
      container: el.current,
      style: "https://tiles.openfreemap.org/styles/positron",
      center: [me.lng, me.lat], zoom: 1.6, attributionControl: { compact: true },
    });
    map.current = m;
    ready.current = new Promise((res) => m.on("load", () => res()));
    m.on("style.load", () => {
      m.setProjection({ type: "globe" });
      m.setSky({ "sky-color": "#eef3ef", "horizon-color": "#f6f8f5", "fog-color": "#f6f8f5", "sky-horizon-blend": 0.6, "horizon-fog-blend": 0.6, "fog-ground-blend": 0.5, "atmosphere-blend": 0.8 });
    });
    m.on("load", () => {
      m.setLight({ anchor: "viewport", color: "#ffffff", intensity: 0.12, position: [1.5, 200, 40] });
      const style = m.getStyle();
      // calm the base: hide clutter layers
      for (const l of style.layers) {
        if (/poi|housenumber|transit|aeroway/.test(l.id)) m.setLayoutProperty(l.id, "visibility", "none");
        if (l.id === "building") m.setLayoutProperty(l.id, "visibility", "none");
      }
      m.addLayer({
        id: "roamly-3d", type: "fill-extrusion", source: "openmaptiles", "source-layer": "building", minzoom: 13.5,
        paint: {
          "fill-extrusion-color": ["interpolate", ["linear"], ["coalesce", ["get", "render_height"], 8], 0, "#eceee9", 60, "#dfe3dc", 200, "#d3d8cf"],
          "fill-extrusion-height": ["interpolate", ["linear"], ["zoom"], 13.5, 0, 15, ["coalesce", ["get", "render_height"], 8]],
          "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
          "fill-extrusion-opacity": 0.92,
          "fill-extrusion-vertical-gradient": true,
        },
      });
      m.addSource("route", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      m.addLayer({ id: "route-casing", type: "line", source: "route", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#ffffff", "line-width": 10 } });
      m.addLayer({ id: "route", type: "line", source: "route", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#3f7a5c", "line-width": 6 } });
      m.flyTo({ center: [me.lng, me.lat], zoom: 16, pitch: 55, bearing: -20, duration: 3500, essential: true, padding: pad(0.42) });
    });

    const d = document.createElement("div");
    d.className = "roamly-me";
    meMarker.current = new maplibregl.Marker({ element: d }).setLngLat([me.lng, me.lat]).addTo(m);
    return () => m.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    meMarker.current?.setLngLat([me.lng, me.lat]);
    map.current?.flyTo({ center: [me.lng, me.lat], zoom: 16, pitch: 55, duration: 2000, essential: true, padding: pad(0.42) });
  }, [me]);

  useEffect(() => {
    const e = meMarker.current?.getElement();
    if (e) e.innerHTML = `<span class="roamly-pulse"></span><span class="roamly-me-dot">${activityOf(myActivity).emoji}</span>`;
  }, [myActivity]);

  useEffect(() => {
    const m = map.current; if (!m) return;
    friendMarkers.current.forEach((x) => x.remove());
    friendMarkers.current = friends.map((f) => {
      const d = document.createElement("button");
      d.className = "roamly-friend";
      d.setAttribute("aria-label", f.name);
      d.innerHTML = `<img src="${f.avatar}" alt=""/><span class="roamly-badge">${activityOf(f.activity).emoji}</span>`;
      d.onclick = (e) => { e.stopPropagation(); onFriend(f.id); };
      return new maplibregl.Marker({ element: d, anchor: "bottom" }).setLngLat([f.lng, f.lat]).addTo(m);
    });
  }, [friends, onFriend]);

  useEffect(() => {
    const m = map.current; if (!m) return;
    placeMarkers.current.forEach((p) => p.remove());
    placeMarkers.current = places.map((p) => {
      const d = document.createElement("button");
      d.className = `roamly-place${selectedPlace === p.id ? " is-selected" : ""}`;
      d.innerHTML = `<span>${p.emoji}</span>`;
      d.setAttribute("aria-label", p.name);
      d.onclick = (e) => { e.stopPropagation(); onPlace(p.id); };
      return new maplibregl.Marker({ element: d, anchor: "bottom" }).setLngLat([p.lng, p.lat]).addTo(m);
    });
  }, [places, selectedPlace, onPlace]);

  useEffect(() => {
    if (focus && map.current) map.current.flyTo({ center: [focus.lng, focus.lat], zoom: focus.zoom ?? 16.5, pitch: 55, duration: 1200, essential: true, padding: pad(0.3) });
  }, [focus]);

  useEffect(() => {
    const m = map.current; if (!m || !ready.current) return;
    void ready.current.then(() => {
      const s = m.getSource("route") as maplibregl.GeoJSONSource | undefined;
      if (!s) return;
      if (!routeCoords || routeCoords.length < 2) { s.setData({ type: "FeatureCollection", features: [] }); return; }
      s.setData({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: routeCoords } });
      const b = new maplibregl.LngLatBounds(routeCoords[0]!, routeCoords[0]!);
      routeCoords.forEach((c) => b.extend(c));
      m.fitBounds(b, { padding: { top: 110, bottom: 300, left: 50, right: 50 }, pitch: 40, duration: 1200, maxZoom: 17 });
    });
  }, [routeCoords]);

  return <div className="absolute inset-0"><div ref={el} className="h-full w-full" /></div>;
}
