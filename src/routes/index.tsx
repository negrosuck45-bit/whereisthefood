import { createFileRoute, ClientOnly } from "@tanstack/react-router";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BottomSheet, type Snap } from "@/components/roamly/BottomSheet";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Settings2, Users, MapPin, Navigation, Layers, LocateFixed, X } from "lucide-react";
import { useLiveMotion } from "@/hooks/use-live-motion";
import {
  ACTIVITIES, DEFAULT_CENTER, activityOf, distanceKm, friendsAround,
  type ActivityId, type Category, type LngLat, type Place,
} from "@/lib/roamly-data";
import { fetchNearby, fetchRoute, placeStatus, samplePlaces, type RouteResult, type TravelMode } from "@/lib/roamly-live";

const RoamlyMap = lazy(() => import("@/components/roamly/RoamlyMap"));
type MapStyleMode = "satellite" | "streets";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Roamly — Find your people" },
      { name: "description", content: "See where your friends are, what they're up to, and the good places nearby." },
      { property: "og:title", content: "Roamly — Find your people" },
      { property: "og:description", content: "See where your friends are, what they're up to, and the good places nearby." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const CATS: { id: Category; label: string }[] = [
  { id: "food", label: "Restaurants" }, { id: "coffee", label: "Coffee" },
  { id: "bars", label: "Bars" }, { id: "shops", label: "Shops" }, { id: "outdoors", label: "Parks" },
];
const MODES: { id: TravelMode; label: string; emoji: string }[] = [
  { id: "foot", label: "Walk", emoji: "🚶" }, { id: "bike", label: "Bike", emoji: "🚴" }, { id: "car", label: "Drive", emoji: "🚗" },
];

const fmtDur = (s: number) => { const m = Math.max(1, Math.round(s / 60)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
const fmtDist = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`);

type LocState = "ask" | "locating" | "live" | "demo";

function Index() {
  const [snap, setSnap] = useState<Snap>("half");
  const [loc, setLoc] = useState<LocState>("ask");
  const [me, setMe] = useState<LngLat>(DEFAULT_CENTER);
  const [activity, setActivity] = useState<ActivityId>("walking");
  const [automatic, setAutomatic] = useState(true);
  const motion = useLiveMotion(loc === "locating" || loc === "live");
  const displayedActivity = automatic ? motion.activity : activity;
  const [nearbyCenter, setNearbyCenter] = useState<LngLat>(DEFAULT_CENTER);
  const [routeCenter, setRouteCenter] = useState<LngLat>(DEFAULT_CENTER);
  const [note, setNote] = useState("");
  const [picker, setPicker] = useState(false);
  const [panelView, setPanelView] = useState<"people" | "nearby">("people");
  const [cat, setCat] = useState<Category>("food");
  const [focus, setFocus] = useState<(LngLat & { zoom?: number; key: number }) | null>(null);
  const [friendId, setFriendId] = useState<string | null>(null);
  const [placeId, setPlaceId] = useState<string | null>(null);
  const [mode, setMode] = useState<TravelMode>("foot");
  const [styleMode, setStyleMode] = useState<MapStyleMode>("satellite");
  const [route, setRoute] = useState<RouteResult | null>(null);
  const [routeState, setRouteState] = useState<"idle" | "loading" | "error">("idle");
  const [places, setPlaces] = useState<Place[]>([]);
  const [placesState, setPlacesState] = useState<"loading" | "live" | "sample">("loading");
  const [now, setNow] = useState<Date | null>(null);
  const focusKey = useRef(0);

  useEffect(() => { setNow(new Date()); const i = setInterval(() => setNow(new Date()), 30000); return () => clearInterval(i); }, []);

  const askLocation = () => {
    if (!("geolocation" in navigator)) { setLoc("demo"); return; }
    setLoc("locating");
  };

  useEffect(() => {
    const fix = motion.fix;
    if (!fix) return;
    setLoc("live");
    setMe({ lng: fix.lng, lat: fix.lat });
    setNearbyCenter((old) => distanceKm(old, fix) > 0.25 ? { lng: fix.lng, lat: fix.lat } : old);
    setRouteCenter((old) => distanceKm(old, fix) > 0.05 ? { lng: fix.lng, lat: fix.lat } : old);
  }, [motion.fix]);

  useEffect(() => {
    if (motion.error === "Location permission denied." || (loc === "locating" && motion.error)) setLoc("demo");
  }, [motion.error, loc]);

  // nearby places
  useEffect(() => {
    if (loc === "ask" || loc === "locating") return;
    const ac = new AbortController();
    setPlacesState("loading");
    fetchNearby(nearbyCenter, cat, ac.signal)
      .then((ps) => { setPlaces(ps); setPlacesState("live"); })
      .catch(() => { if (!ac.signal.aborted) { setPlaces(samplePlaces(nearbyCenter, cat)); setPlacesState("sample"); } });
    return () => ac.abort();
  }, [nearbyCenter, cat, loc]);

  const friends = useMemo(() => friendsAround(me), [me]);
  const sorted = useMemo(() => [...places].sort((a, b) => distanceKm(me, a) - distanceKm(me, b)).slice(0, 25), [places, me]);
  const place = places.find((p) => p.id === placeId) ?? null;
  const friend = friends.find((f) => f.id === friendId);
  const myAct = activityOf(displayedActivity ?? "chilling");
  const activityLabel = automatic ? (loc !== "live" ? "Location off" : !motion.activity ? "Updating activity…" : motion.activity === "chilling" ? "Stationary" : myAct.label) : myAct.label;

  // real street route
  useEffect(() => {
    if (!place) { setRoute(null); setRouteState("idle"); return; }
    const ac = new AbortController();
    setRouteState("loading");
    fetchRoute(routeCenter, place, mode, ac.signal)
      .then((r) => { setRoute(r); setRouteState("idle"); })
      .catch(() => { if (!ac.signal.aborted) { setRoute(null); setRouteState("error"); } });
    return () => ac.abort();
  }, [place, mode, routeCenter]);

  const flyTo = (p: LngLat, zoom?: number) => { focusKey.current += 1; setFocus({ ...p, ...(zoom ? { zoom } : {}), key: focusKey.current }); };

  const openFriend = useCallback((id: string) => {
    const f = friendsAround(me).find((x) => x.id === id); if (!f) return;
    setPlaceId(null); setFriendId(id); flyTo(f, 17); setSnap("peek");
  }, [me]);
  const openPlace = useCallback((id: string) => { setFriendId(null); setPlaceId(id); setSnap("peek"); }, []);
  const clear = () => { setFriendId(null); setPlaceId(null); };

  return (
    <main className="relative h-dvh w-full overflow-hidden bg-muted font-sans text-foreground">
      <ClientOnly fallback={<MapFallback />}>
        <Suspense fallback={<MapFallback />}>
          <RoamlyMap me={me} myActivity={displayedActivity} friends={friends} places={panelView === "nearby" ? sorted : sorted.filter((p) => p.id === placeId)} selectedPlace={placeId} focus={focus} routeCoords={route?.coords ?? null} styleMode={styleMode} onFriend={openFriend} onPlace={openPlace} />
        </Suspense>
      </ClientOnly>

      <header className="pointer-events-none absolute inset-x-0 top-0 z-10 mx-auto flex max-w-xl items-center justify-between p-4">
        <div className="pointer-events-auto flex items-center gap-2 rounded-full bg-card/90 py-2 pr-4 pl-2 shadow-float backdrop-blur-md">
          <span className="grid size-8 place-items-center rounded-full bg-primary font-display text-sm font-extrabold text-primary-foreground">r</span>
          <span className="font-display text-base font-bold">roamly</span>
          {loc === "live" && !motion.error && <span className="ml-1 flex items-center gap-1 text-xs font-semibold text-success"><span className="size-1.5 rounded-full bg-success" />Live</span>}
        </div>
        <div className="pointer-events-auto flex items-center gap-2">
          <Button variant="ghost" size="icon" aria-label="Activity settings" title="Activity settings" onClick={() => { setPicker((v) => !v); setSnap("full"); }} className="size-11 rounded-full bg-card/95 shadow-float"><Settings2 /></Button>
          <Button variant="ghost" size="icon" type="button" aria-label={styleMode === "satellite" ? "Switch to street map" : "Switch to satellite view"} aria-pressed={styleMode === "satellite"} title={styleMode === "satellite" ? "Street map" : "Satellite view"}
            onClick={() => { clear(); setStyleMode((value) => value === "satellite" ? "streets" : "satellite"); }}
            className="grid size-11 place-items-center rounded-full bg-card/90 shadow-float backdrop-blur-md transition active:scale-95">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-5 text-primary"><path d="m12 3 9 5-9 5-9-5 9-5Z" /><path d="m3 12 9 5 9-5M3 16l9 5 9-5" /></svg>
          </Button>
          <Button variant="ghost" size="icon" type="button" aria-label="Center on me"
            onClick={() => { clear(); if (loc === "demo") askLocation(); else flyTo(me, 17); }}
            className="grid size-11 place-items-center rounded-full bg-card/90 shadow-float backdrop-blur-md transition active:scale-95">
            <svg viewBox="0 0 24 24" className="size-5 fill-primary"><path d="M21 3 3 10.5l7.5 2.9L13.4 21 21 3Z" /></svg>
          </Button>
        </div>
      </header>

      {/* location permission */}
      {(loc === "ask" || loc === "locating") && (
        <div className="absolute inset-0 z-30 flex items-end justify-center bg-foreground/20 p-4 backdrop-blur-[2px] animate-in fade-in sm:items-center">
          <div className="w-full max-w-sm rounded-[28px] bg-card p-6 text-center shadow-sheet animate-in slide-in-from-bottom-4">
            <div className="mx-auto grid size-16 place-items-center rounded-full bg-accent">
              <svg viewBox="0 0 24 24" className="size-7 fill-primary"><path d="M21 3 3 10.5l7.5 2.9L13.4 21 21 3Z" /></svg>
            </div>
            <h1 className="mt-4 font-display text-2xl font-extrabold tracking-tight">Share your location</h1>
            <p className="mt-2 text-sm text-muted-foreground">So we can show places around you, what's open right now, and real routes to get there.</p>
            <Button type="button" onClick={askLocation} disabled={loc === "locating"}
              className="mt-6 h-auto w-full rounded-2xl py-3.5 font-semibold transition active:scale-[0.98] disabled:opacity-70">
              {loc === "locating" ? "Finding you…" : "Allow location"}
            </Button>
            <Button variant="ghost" type="button" onClick={() => setLoc("demo")} className="mt-2 w-full py-2.5 text-sm font-semibold text-muted-foreground">Not now · explore London</Button>
          </div>
        </div>
      )}

      {/* selection card */}
      {(friend || place) && (
        <div className="absolute inset-x-0 z-10 mx-auto max-w-xl px-4 animate-in fade-in slide-in-from-bottom-2" style={{ bottom: snap === "peek" ? 120 : "calc(38% + 16px)" }}>
          <div className="rounded-3xl bg-card p-3 shadow-float">
            <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
              {friend ? (
                <>
                  <img src={friend.avatar} alt="" className="size-12 rounded-full object-cover" />
                  <div className="min-w-0">
                    <p className="font-display font-bold">{friend.name} <span className="font-sans text-sm font-normal text-muted-foreground">· {friend.updated}</span></p>
                    <p className="truncate text-sm text-muted-foreground">{activityOf(friend.activity).emoji} {activityOf(friend.activity).label} → {friend.heading} · {friend.battery}%</p>
                  </div>
                </>
              ) : place && (
                <>
                  <span className="grid size-12 place-items-center rounded-2xl bg-secondary text-xl">{place.emoji}</span>
                  <div className="min-w-0">
                    <p className="truncate font-display font-bold">{place.name}</p>
                    {now && <StatusText hours={place.hours} now={now} />}
                  </div>
                </>
              )}
              <Button variant="ghost" type="button" aria-label="Close" onClick={clear} className="grid size-9 place-items-center rounded-full bg-secondary text-muted-foreground">✕</Button>
            </div>
            {place && (
              <div className="mt-3 flex items-center gap-2">
                <div className="flex rounded-full bg-secondary p-1">
                  {MODES.map((m) => (
                    <Button variant="ghost" key={m.id} type="button" onClick={() => setMode(m.id)} aria-pressed={mode === m.id}
                      className={`rounded-full px-3 py-1.5 text-sm font-semibold transition ${mode === m.id ? "bg-card shadow-float" : "text-muted-foreground"}`}>
                      {m.emoji}<span className="sr-only"> {m.label}</span>
                    </Button>
                  ))}
                </div>
                <div className="min-w-0 flex-1 text-right">
                  {routeState === "loading" && <span className="text-sm text-muted-foreground">Finding route…</span>}
                  {routeState === "error" && <span className="text-sm text-destructive">No route found</span>}
                  {routeState === "idle" && route && (
                    <p className="leading-tight"><span className="font-display text-lg font-extrabold text-primary">{fmtDur(route.seconds)}</span><br /><span className="text-xs text-muted-foreground">{fmtDist(route.meters)}</span></p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <BottomSheet
        snap={snap}
        onSnap={setSnap}
        peekContent={
          <div className="flex items-center gap-3">
            <Button data-sheet-action variant="ghost" size="icon" type="button" onClick={() => { setPicker(true); setSnap("full"); }} className="grid size-11 shrink-0 place-items-center rounded-full bg-accent text-xl" aria-label="Change your status">{displayedActivity ? (displayedActivity === "chilling" && automatic ? <LocateFixed /> : myAct.emoji) : <Navigation />}</Button>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-muted-foreground">{automatic ? "You · automatic" : "You · manual"}</p>
              <p className="truncate font-display text-lg font-bold">{automatic ? activityLabel : note || activityLabel}</p>
            </div>
            <div className="w-20 shrink-0 text-right" aria-label="Your speed" aria-live="polite">
              <p className="font-display text-xl font-bold tabular-nums">{motion.kmh === null ? "—" : motion.kmh.toFixed(1)}</p>
              <p className="text-[11px] text-muted-foreground">km/h</p>
            </div>
          </div>
        }
      >
        {picker ? (
          <section className="mt-2">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold">Activity settings</h2>
              <Button variant="ghost" size="icon" aria-label="Close activity settings" onClick={() => { setPicker(false); setSnap("half"); }}><X /></Button>
            </div>
            <div className="mt-3 flex items-center justify-between border-b border-border pb-4">
              <div><label htmlFor="automatic-activity" className="text-sm font-semibold">Automatic activity</label><p className="mt-1 text-xs text-muted-foreground">Estimated from GPS speed</p></div>
              <Switch id="automatic-activity" checked={automatic} onCheckedChange={setAutomatic} />
            </div>
            {motion.error && <p role="status" className="mt-3 text-xs text-muted-foreground">{motion.error}</p>}
            {loc === "demo" && <Button variant="link" className="mt-2 px-0" onClick={askLocation}>Enable location</Button>}
            <h3 className="mt-5 text-xs font-semibold text-muted-foreground">Manual status</h3>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {ACTIVITIES.map((a) => (
                <Button variant={!automatic && activity === a.id ? "default" : "secondary"} key={a.id} onClick={() => { setActivity(a.id); setAutomatic(false); }} aria-pressed={!automatic && activity === a.id} className="h-16 flex-col gap-1 rounded-lg px-1 text-xs"><span className="text-xl">{a.emoji}</span>{a.label}</Button>
              ))}
            </div>
            {!automatic && <input value={note} onChange={(e) => setNote(e.target.value.slice(0, 40))} placeholder="Add a note" className="mt-4 w-full rounded-lg border border-input bg-background px-3 py-3 text-sm" />}
          </section>
        ) : (
          <>
          <div className="mt-1 grid grid-cols-2 border-b border-border" role="tablist" aria-label="Map panel">
            <Button variant="ghost" role="tab" aria-selected={panelView === "people"} onClick={() => setPanelView("people")} className={`h-11 rounded-none border-b-2 ${panelView === "people" ? "border-primary text-primary" : "border-transparent text-muted-foreground"}`}><Users />People</Button>
            <Button variant="ghost" role="tab" aria-selected={panelView === "nearby"} onClick={() => setPanelView("nearby")} className={`h-11 rounded-none border-b-2 ${panelView === "nearby" ? "border-primary text-primary" : "border-transparent text-muted-foreground"}`}><MapPin />Nearby</Button>
          </div>
        {panelView === "nearby" && <section className="mt-4">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display text-lg font-bold">Nearby</h2>
            <span className="text-xs text-muted-foreground">{placesState === "live" ? `${sorted.length} places · live` : placesState === "sample" ? "Sample places" : ""}</span>
          </div>
          <div className="mt-3 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
            {CATS.map((c) => (
              <Button variant="ghost" key={c.id} type="button" onClick={() => { setCat(c.id); setPlaceId(null); }} aria-pressed={cat === c.id}
                className={`shrink-0 rounded-full border px-4 py-2 text-sm font-semibold transition ${cat === c.id ? "border-foreground bg-foreground text-background" : "border-border bg-card text-foreground"}`}>
                {c.label}
              </Button>
            ))}
          </div>
          <ul className="mt-3 space-y-2">
            {placesState === "loading" && [0, 1, 2, 3].map((i) => <li key={i} className="h-[68px] animate-pulse rounded-2xl bg-secondary" />)}
            {placesState !== "loading" && sorted.length === 0 && <li className="py-6 text-center text-sm text-muted-foreground">Nothing found close by.</li>}
            {placesState !== "loading" && sorted.map((p) => (
              <li key={p.id}>
                <Button variant="ghost" type="button" onClick={() => openPlace(p.id)}
                  className={`grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-lg p-3 text-left transition active:scale-[0.99] ${placeId === p.id ? "bg-accent ring-1 ring-primary/30" : "bg-secondary/60"}`}>
                  <span className="grid size-11 place-items-center rounded-xl bg-card text-xl">{p.emoji}</span>
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{p.name}</span>
                    {now && <StatusText hours={p.hours} now={now} extra={p.cuisine} />}
                  </span>
                  <span className="text-right text-xs font-semibold text-muted-foreground">{fmtDist(distanceKm(me, p) * 1000)}</span>
                </Button>
              </li>
            ))}
          </ul>
        </section>}

        {panelView === "people" && <section className="mt-4">
          <div className="flex items-center justify-between"><h2 className="font-display text-base font-bold">Your people</h2><span className="text-xs text-muted-foreground">Sample people</span></div>
          <ul className="mt-2 divide-y divide-border">
            {friends.map((f) => {
              const a = activityOf(f.activity);
              return (
                <li key={f.id}>
                  <Button variant="ghost" type="button" onClick={() => openFriend(f.id)} className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 py-3 text-left">
                    <span className="relative">
                      <img src={f.avatar} alt="" className="size-12 rounded-full object-cover" />
                      <span className="absolute -right-1 -bottom-1 grid size-6 place-items-center rounded-full bg-card text-sm shadow-float">{a.emoji}</span>
                    </span>
                    <span className="min-w-0">
                      <span className="block font-semibold">{f.name}</span>
                      <span className="block truncate text-sm text-muted-foreground">{a.label} · {f.heading}</span>
                    </span>
                    <span className="text-right text-xs text-muted-foreground">{fmtDist(distanceKm(me, f) * 1000)}<br />{f.updated}</span>
                  </Button>
                </li>
              );
            })}
          </ul>
        </section>}
        </>)}
      </BottomSheet>
    </main>
  );
}

function StatusText({ hours, now, extra }: { hours: string | undefined; now: Date; extra?: string | undefined }) {
  const st = placeStatus(hours, now);
  const color = st.kind === "open" ? "text-success" : st.kind === "closing" ? "text-warning" : st.kind === "closed" ? "text-destructive" : "text-muted-foreground";
  return (
    <span className="block truncate text-sm">
      <span className={`font-medium ${color}`}>{st.kind === "closing" && "⚠ "}{st.label}</span>
      {extra && <span className="text-muted-foreground capitalize"> · {extra}</span>}
    </span>
  );
}

function MapFallback() {
  return <div className="absolute inset-0 animate-pulse bg-muted" />;
}
