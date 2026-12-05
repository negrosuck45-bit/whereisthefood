import { useEffect, useRef } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { activityOf, type ActivityId, type Friend, type LngLat, type Place } from "@/lib/roamly-data";
import { daylightAmount, nightAmount, subsolarPoint, sunAltitude } from "@/lib/roamly-sun";

export type MapStyleMode = "satellite" | "streets";

type Props = {
  me: LngLat;
  myActivity: ActivityId | null;
  friends: Friend[];
  places: Place[];
  selectedPlace: string | null;
  focus: (LngLat & { zoom?: number; key: number }) | null;
  routeCoords: [number, number][] | null;
  styleMode: MapStyleMode;
  panelSnap: "peek" | "half" | "full";
  onFriend: (id: string) => void;
  onPlace: (id: string) => void;
};

const TILE_SIZE = 256;
const RAD = Math.PI / 180;
const BLACK_MARBLE = "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png";
const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
const isClutter = (id: string) => /poi|housenumber|transit|aeroway/.test(id);
const rgbaPixels = () => new Uint8ClampedArray(new ArrayBuffer(TILE_SIZE * TILE_SIZE * 4));

const daylightTiles = (kind: "shade" | "night", date: Date) => {
  const time = Math.floor(date.getTime() / 300_000) * 300_000;
  return [`daylight://${kind}/{z}/{x}/{y}?time=${time}`];
};

function solarSineField(z: number, x: number, y: number, time: number) {
  const sun = subsolarPoint(new Date(time));
  const sinLat = Math.sin(sun.lat * RAD);
  const cosLat = Math.cos(sun.lat * RAD);
  const scale = 2 ** z;
  const longitudeCosines = new Float32Array(TILE_SIZE);
  for (let px = 0; px < TILE_SIZE; px++) {
    const lng = (x + (px + 0.5) / TILE_SIZE) / scale * 360 - 180;
    longitudeCosines[px] = Math.cos((lng - sun.lng) * RAD);
  }
  const field = new Float32Array(TILE_SIZE * TILE_SIZE);
  for (let py = 0; py < TILE_SIZE; py++) {
    const lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + (py + 0.5) / TILE_SIZE) / scale)));
    const rowSin = Math.sin(lat) * sinLat;
    const rowCos = Math.cos(lat) * cosLat;
    for (let px = 0; px < TILE_SIZE; px++) field[py * TILE_SIZE + px] = rowSin + rowCos * (longitudeCosines[px] ?? 0);
  }
  return field;
}

function shadePixels(field: Float32Array) {
  const pixels = rgbaPixels();
  for (let i = 0; i < field.length; i++) pixels[i * 4 + 3] = 255 * (1 - daylightAmount((field[i] ?? 0)));
  return pixels;
}

const lightsCache = new Map<string, Promise<Uint8ClampedArray>>();

async function imagePixels(blob: Blob) {
  const bitmap = await createImageBitmap(blob);
  const canvas = new OffscreenCanvas(TILE_SIZE, TILE_SIZE);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Canvas unavailable");
  context.drawImage(bitmap, 0, 0, TILE_SIZE, TILE_SIZE);
  bitmap.close();
  return context.getImageData(0, 0, TILE_SIZE, TILE_SIZE).data;
}

function blackMarblePixels(z: number, x: number, y: number) {
  const key = `${z}/${x}/${y}`;
  let pending = lightsCache.get(key);
  if (!pending) {
    const url = BLACK_MARBLE.replace("{z}", String(z)).replace("{x}", String(x)).replace("{y}", String(y));
    pending = fetch(url).then(async (response) => {
      if (!response.ok) throw new Error(`City lights ${response.status}`);
      return imagePixels(await response.blob());
    });
    pending.catch(() => lightsCache.delete(key));
    lightsCache.set(key, pending);
    if (lightsCache.size > 64) { const oldest = lightsCache.keys().next().value; if (oldest) lightsCache.delete(oldest); }
  }
  return pending;
}

function cityLightPixels(field: Float32Array, lights: Uint8ClampedArray) {
  const pixels = rgbaPixels();
  for (let i = 0; i < field.length; i++) {
    const red = (lights[i * 4] ?? 0);
    const green = (lights[i * 4 + 1] ?? 0);
    const blue = (lights[i * 4 + 2] ?? 0);
    const brightness = 2.2 * (Math.max(red, green, blue) / 255) ** 0.55;
    pixels[i * 4] = red * brightness;
    pixels[i * 4 + 1] = green * brightness;
    pixels[i * 4 + 2] = blue * brightness;
    pixels[i * 4 + 3] = 255 * nightAmount((field[i] ?? 0));
  }
  return pixels;
}

let protocolRegistered = false;
function registerDaylightProtocol() {
  if (protocolRegistered) return;
  protocolRegistered = true;
  maplibregl.addProtocol("daylight", async (params) => {
    const match = /^daylight:\/\/(shade|night)\/(\d+)\/(\d+)\/(\d+)\?time=(\d+)$/.exec(params.url);
    if (!match) throw new Error("Invalid daylight tile");
    const kind = match[1];
    const z = Number(match[2]);
    const x = Number(match[3]);
    const y = Number(match[4]);
    const time = Number(match[5]);
    const field = solarSineField(z, x, y, time);
    let pixels: Uint8ClampedArray<ArrayBuffer>;
    if (kind === "night") {
      try {
        pixels = cityLightPixels(field, await blackMarblePixels(z, x, y));
      } catch {
        pixels = rgbaPixels();
      }
    } else {
      pixels = shadePixels(field);
    }
    const data = new ImageData(pixels, TILE_SIZE, TILE_SIZE);
    return { data: await createImageBitmap(data, { premultiplyAlpha: "premultiply" }) };
  });
}

function addWindowTexture(map: maplibregl.Map) {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const context = canvas.getContext("2d");
  if (!context) return;
  context.clearRect(0, 0, 64, 64);
  for (let y = 7; y < 60; y += 13) {
    for (let x = 6; x < 60; x += 12) {
      const lit = (x * 7 + y * 11) % 5 !== 0;
      if (lit) {
        context.fillStyle = "rgba(255, 211, 128, 0.78)";
        context.fillRect(x, y, 4, 5);
      }
    }
  }
  if (!map.hasImage("roamly-windows")) {
    map.addImage("roamly-windows", { width: 64, height: 64, data: context.getImageData(0, 0, 64, 64).data }, { pixelRatio: 1 });
  }
}

function setSolarAppearance(map: maplibregl.Map, mode: MapStyleMode) {
  if (!map.getLayer("roamly-3d")) return;
  const now = new Date();
  const altitude = sunAltitude(now, map.getCenter());
  const darkness = clamp01((5 - altitude) / 12);
  const sun = subsolarPoint(now);
  const sunLng = sun.lng * RAD;
  const sunLat = sun.lat * RAD;
  const x = -Math.cos(sunLat) * Math.sin(sunLng);
  const y = -Math.sin(sunLat);
  const z = -Math.cos(sunLat) * Math.cos(sunLng);
  map.setLight({ anchor: "map", position: [1.5, Math.atan2(y, x) / RAD - 90, Math.acos(z) / RAD], intensity: 0.18 });

  const night = altitude < -3;
  const dusk = altitude >= -3 && altitude < 7;
  map.getContainer().style.backgroundColor = night ? "#050b14" : dusk ? "#536374" : "#eef3ef";
  if (map.getLayer("background")) map.setPaintProperty("background", "background-color", night ? "#050b14" : dusk ? "#536374" : "#eef3ef");
  map.setSky({
    "sky-color": night ? "#07111f" : dusk ? "#72849b" : "#b7d6e8",
    "horizon-color": night ? "#101b28" : dusk ? "#e2aa82" : "#e6eee9",
    "fog-color": night ? "#101923" : dusk ? "#a68d7e" : "#e4ebe5",
    "sky-horizon-blend": 0.7,
    "horizon-fog-blend": 0.65,
    "fog-ground-blend": 0.55,
    "atmosphere-blend": 0.75,
  });
  map.setPaintProperty("roamly-3d", "fill-extrusion-color", night ? "#34403b" : mode === "satellite" ? "#d8ddd5" : "#e3e7df");
  map.setPaintProperty("roamly-3d", "fill-extrusion-opacity", mode === "satellite" ? 0 : 0.9);
  map.setPaintProperty("roamly-3d-lights", "fill-extrusion-opacity", mode === "satellite" ? 0 : darkness * 0.55);
}

function applyStyleMode(map: maplibregl.Map, mode: MapStyleMode, baseVisibility: Map<string, "visible" | "none">) {
  for (const [id, original] of baseVisibility) {
    if (!map.getLayer(id)) continue;
    const layer = map.getLayer(id);
    if (!layer) continue;
    const visible = mode === "satellite" ? (layer.type === "symbol" && /place|water_name/.test(id)) || layer.type === "background" : original === "visible";
    map.setLayoutProperty(id, "visibility", visible ? "visible" : "none");
  }
  map.setLayoutProperty("satellite", "visibility", mode === "satellite" ? "visible" : "none");
  setSolarAppearance(map, mode);
}

export default function RoamlyMap({ me, myActivity, friends, places, selectedPlace, focus, routeCoords, styleMode, panelSnap, onFriend, onPlace }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const meMarker = useRef<maplibregl.Marker | null>(null);
  const friendMarkers = useRef<maplibregl.Marker[]>([]);
  const placeMarkers = useRef<maplibregl.Marker[]>([]);
  const ready = useRef<Promise<void> | null>(null);
  const styleModeRef = useRef(styleMode);
  const initialPosition = useRef(me);
  const located = useRef(false);
  const latestMe = useRef(me);
  latestMe.current = me;
  const snapRef = useRef(panelSnap);
  snapRef.current = panelSnap;
  const cameraPadding = () => ({ top: 90, bottom: snapRef.current === "peek" ? 125 : Math.round(window.innerHeight * 0.40), left: 32, right: 32 });

  useEffect(() => {
    if (!el.current) return;
    registerDaylightProtocol();
    const initialTime = new Date();
    const m = new maplibregl.Map({
      container: el.current,
      style: "https://tiles.openfreemap.org/styles/positron",
      center: [me.lng, me.lat], zoom: 17, pitch: styleModeRef.current === "satellite" ? 0 : 50, attributionControl: { compact: true },
      maxPitch: 75,
    });
    map.current = m;
    ready.current = new Promise((resolve) => m.on("load", () => resolve()));
    const updateProjection = () => m.setProjection({ type: m.getZoom() < 6 ? "globe" : "mercator" });
    m.on("style.load", updateProjection);
    m.on("zoomend", updateProjection);
    m.on("load", () => {
      const baseVisibility = new Map<string, "visible" | "none">();
      const style = m.getStyle();
      for (const layer of style.layers) {
        baseVisibility.set(layer.id, layer.layout?.visibility === "none" ? "none" : "visible");
        if (isClutter(layer.id) || layer.id === "building") m.setLayoutProperty(layer.id, "visibility", "none");
      }
      const firstSymbol = style.layers.find((layer) => layer.type === "symbol")?.id;

      m.addSource("satellite", {
        type: "raster",
        tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"],
        tileSize: 256,
        maxzoom: 19,
        attribution: "Esri, Maxar, Earthstar Geographics, and the GIS User Community",
      });
      m.addLayer({ id: "satellite", type: "raster", source: "satellite", paint: { "raster-saturation": 0, "raster-contrast": 0, "raster-fade-duration": 180 } }, firstSymbol);
      m.addSource("daylight-shade", { type: "raster", tiles: daylightTiles("shade", initialTime), tileSize: TILE_SIZE, maxzoom: 10 });
      m.addLayer({
        id: "daylight-shade", type: "raster", source: "daylight-shade",
        paint: { "raster-opacity": ["interpolate", ["linear"], ["zoom"], 0, 0.95, 6, 0.82, 10, 0.35, 16, 0.18], "raster-fade-duration": 0 },
      }, firstSymbol);
      m.addSource("city-lights", {
        type: "raster", tiles: daylightTiles("night", initialTime), tileSize: TILE_SIZE, maxzoom: 8,
        attribution: "<a href=\"https://earthobservatory.nasa.gov/features/NightLights\" target=\"_blank\" rel=\"noreferrer\">NASA Black Marble</a>",
      });
      m.addLayer({
        id: "city-lights", type: "raster", source: "city-lights",
        paint: { "raster-opacity": ["interpolate", ["linear"], ["zoom"], 0, 1, 7, 0.9, 11, 0.4, 14, 0], "raster-fade-duration": 0 },
      }, firstSymbol);

      const height: maplibregl.ExpressionSpecification = ["interpolate", ["linear"], ["zoom"], 13.5, 0, 15, ["coalesce", ["get", "render_height"], 8]];
      m.addLayer({
        id: "roamly-3d", type: "fill-extrusion", source: "openmaptiles", "source-layer": "building", minzoom: 13.5,
        paint: {
          "fill-extrusion-color": "#e3e7df",
          "fill-extrusion-height": height,
          "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
          "fill-extrusion-opacity": 0.9,
          "fill-extrusion-vertical-gradient": true,
        },
      }, firstSymbol);
      addWindowTexture(m);
      m.addLayer({
        id: "roamly-3d-lights", type: "fill-extrusion", source: "openmaptiles", "source-layer": "building", minzoom: 14.5,
        paint: {
          "fill-extrusion-pattern": "roamly-windows",
          "fill-extrusion-height": height,
          "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
          "fill-extrusion-opacity": 0,
        },
      }, firstSymbol);
      m.addSource("route", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      m.addLayer({ id: "route-casing", type: "line", source: "route", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#ffffff", "line-width": 10 } }, firstSymbol);
      m.addLayer({ id: "route", type: "line", source: "route", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#3f7a5c", "line-width": 6 } }, firstSymbol);
      applyStyleMode(m, styleModeRef.current, baseVisibility);
      m.on("moveend", () => setSolarAppearance(m, styleModeRef.current));
      m.jumpTo({ center: [latestMe.current.lng, latestMe.current.lat], zoom: 16.5, pitch: styleModeRef.current === "satellite" ? 0 : 45, bearing: 0, padding: cameraPadding() });
    });

    const solarTimer = window.setInterval(() => {
      if (!m.isStyleLoaded()) return;
      setSolarAppearance(m, styleModeRef.current);
      const nextShade = daylightTiles("shade", new Date());
      const nextNight = daylightTiles("night", new Date());
      const shade = m.getSource("daylight-shade") as maplibregl.RasterTileSource | undefined;
      const lights = m.getSource("city-lights") as maplibregl.RasterTileSource | undefined;
      if (shade?.tiles[0] !== nextShade[0]) shade?.setTiles(nextShade);
      if (lights?.tiles[0] !== nextNight[0]) lights?.setTiles(nextNight);
    }, 60_000);

    const d = document.createElement("div");
    d.className = "roamly-me";
    meMarker.current = new maplibregl.Marker({ element: d }).setLngLat([me.lng, me.lat]).addTo(m);
    return () => { window.clearInterval(solarTimer); m.remove(); map.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    styleModeRef.current = styleMode;
    const m = map.current;
    if (!m || !ready.current) return;
    void ready.current.then(() => {
      const baseVisibility = new Map<string, "visible" | "none">();
      for (const layer of m.getStyle().layers) {
        if (["satellite", "daylight-shade", "city-lights", "roamly-3d", "roamly-3d-lights", "route", "route-casing"].includes(layer.id)) continue;
        baseVisibility.set(layer.id, isClutter(layer.id) || layer.id === "building" ? "none" : "visible");
      }
      applyStyleMode(m, styleMode, baseVisibility);
      m.easeTo({ pitch: styleMode === "satellite" ? 0 : 50, duration: 600 });
    });
  }, [styleMode]);

  useEffect(() => {
    meMarker.current?.setLngLat([me.lng, me.lat]);
    if (!located.current && (me.lng !== initialPosition.current.lng || me.lat !== initialPosition.current.lat)) {
      located.current = true;
      const m = map.current;
      void ready.current?.then(() => {
        m?.flyTo({ center: [me.lng, me.lat], zoom: 17, pitch: styleModeRef.current === "satellite" ? 0 : 50, duration: 1600, padding: cameraPadding() });
      });
    }
  }, [me]);

  useEffect(() => {
    const e = meMarker.current?.getElement();
    if (e) e.innerHTML = `<span class="roamly-pulse"></span><span class="roamly-me-dot">${myActivity ? activityOf(myActivity).emoji : "•"}</span>`;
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
    const visiblePlaces = places.filter((p, index) => index < 6 || p.id === selectedPlace);
    placeMarkers.current = visiblePlaces.map((p) => {
      const d = document.createElement("button");
      d.className = `roamly-place${selectedPlace === p.id ? " is-selected" : ""}`;
      d.innerHTML = `<span>${p.emoji}</span>`;
      d.setAttribute("aria-label", p.name);
      d.onclick = (e) => { e.stopPropagation(); onPlace(p.id); };
      return new maplibregl.Marker({ element: d, anchor: "bottom" }).setLngLat([p.lng, p.lat]).addTo(m);
    });
  }, [places, selectedPlace, onPlace]);

  useEffect(() => {
    const m = map.current;
    if (!focus || !m) return;
    void ready.current?.then(() => { m.flyTo({ center: [focus.lng, focus.lat], zoom: focus.zoom ?? 17, pitch: styleModeRef.current === "satellite" ? 0 : 45, duration: 1200, padding: cameraPadding() }); });
  }, [focus]);

  useEffect(() => {
    const m = map.current; if (!m || !ready.current) return;
    void ready.current.then(() => {
      const s = m.getSource("route") as maplibregl.GeoJSONSource | undefined;
      if (!s) return;
      if (!routeCoords || routeCoords.length < 2) { s.setData({ type: "FeatureCollection", features: [] }); return; }
      s.setData({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: routeCoords } });
      const first = routeCoords[0]; if (!first) return;
      const b = new maplibregl.LngLatBounds(first, first);
      routeCoords.forEach((c) => b.extend(c));
      m.fitBounds(b, { padding: cameraPadding(), pitch: styleModeRef.current === "satellite" ? 0 : 35, duration: 1200, maxZoom: 17 });
    });
  }, [routeCoords, panelSnap]);

  return <div className="absolute inset-0"><div ref={el} className="h-full w-full" /></div>;
}
