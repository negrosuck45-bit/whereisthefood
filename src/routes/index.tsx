import { createFileRoute, ClientOnly } from "@tanstack/react-router";
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { BottomSheet, type Snap } from "@/components/roamly/BottomSheet";
import {
  ACTIVITIES, FRIENDS, ME, PLACES, activityOf, distanceKm, placeStatus,
  type ActivityId, type Category, type Place,
} from "@/lib/roamly-data";

const RoamlyMap = lazy(() => import("@/components/roamly/RoamlyMap"));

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
  { id: "coffee", label: "Coffee" }, { id: "food", label: "Food" },
  { id: "shops", label: "Shops" }, { id: "outdoors", label: "Outdoors" },
];

function Index() {
  const [snap, setSnap] = useState<Snap>("half");
  const [activity, setActivity] = useState<ActivityId>("walking");
  const [note, setNote] = useState("");
  const [picker, setPicker] = useState(false);
  const [cat, setCat] = useState<Category>("coffee");
  const [focus, setFocus] = useState<{ lng: number; lat: number; zoom?: number } | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [route, setRoute] = useState<Place | null>(null);
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const t = () => { const d = new Date(); setNow(d.getHours() * 60 + d.getMinutes()); };
    t(); const i = setInterval(t, 30000); return () => clearInterval(i);
  }, []);

  const places = useMemo(() => PLACES.filter((p) => p.category === cat), [cat]);
  const friend = FRIENDS.find((f) => f.id === selected);
  const me = activityOf(activity);

  const openFriend = useCallback((id: string) => {
    const f = FRIENDS.find((x) => x.id === id); if (!f) return;
    setSelected(id); setRoute(null); setFocus({ lng: f.lng, lat: f.lat, zoom: 16.5 }); setSnap("peek");
  }, []);
  const openPlace = useCallback((id: string) => {
    const p = PLACES.find((x) => x.id === id); if (!p) return;
    setSelected(null); setRoute(p); setSnap("peek");
  }, []);

  return (
    <main className="relative h-dvh w-full overflow-hidden bg-muted font-sans text-foreground">
      <ClientOnly fallback={<MapFallback />}>
        <Suspense fallback={<MapFallback />}>
          <RoamlyMap myAvatarEmoji={me.emoji} myActivity={activity} places={places} focus={focus} route={route} onFriend={openFriend} onPlace={openPlace} />
        </Suspense>
      </ClientOnly>

      {/* top bar */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-10 mx-auto flex max-w-xl items-center justify-between p-4">
        <div className="pointer-events-auto flex items-center gap-2 rounded-full bg-card/90 py-2 pr-4 pl-2 shadow-float backdrop-blur-md">
          <span className="grid size-8 place-items-center rounded-full bg-primary font-display text-sm font-extrabold text-primary-foreground">r</span>
          <span className="font-display text-base font-bold tracking-tight">roamly</span>
        </div>
        <button
          type="button"
          aria-label="Center on me"
          onClick={() => { setRoute(null); setSelected(null); setFocus({ ...ME, zoom: 15.5 }); }}
          className="pointer-events-auto grid size-11 place-items-center rounded-full bg-card/90 shadow-float backdrop-blur-md transition active:scale-95"
        >
          <svg viewBox="0 0 24 24" className="size-5 fill-none stroke-primary stroke-2"><circle cx="12" cy="12" r="7" /><circle cx="12" cy="12" r="2" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2" /></svg>
        </button>
      </header>

      {/* floating card for selection */}
      {(friend || route) && (
        <div className="absolute inset-x-0 z-10 mx-auto max-w-xl px-4 animate-in fade-in slide-in-from-bottom-2" style={{ bottom: snap === "peek" ? 148 : undefined, top: snap === "peek" ? undefined : 76 }}>
          <div className="flex items-center gap-3 rounded-3xl bg-card p-3 shadow-float">
            {friend ? (
              <>
                <img src={friend.avatar} alt="" className="size-12 shrink-0 rounded-full object-cover" />
                <div className="min-w-0 flex-1">
                  <p className="font-display font-bold">{friend.name} <span className="font-sans text-sm font-normal text-muted-foreground">· {friend.updated}</span></p>
                  <p className="truncate text-sm text-muted-foreground">{activityOf(friend.activity).emoji} {activityOf(friend.activity).label} → {friend.heading}</p>
                </div>
                <Battery pct={friend.battery} />
              </>
            ) : route && (
              <>
                <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-secondary text-xl">{route.emoji}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display font-bold">{route.name}</p>
                  <p className="text-sm text-muted-foreground">🚶 {Math.max(1, Math.round((distanceKm(ME, route) * 1.3) / 0.08))} min walk · {(distanceKm(ME, route) * 1000).toFixed(0)} m</p>
                </div>
              </>
            )}
            <button type="button" aria-label="Close" onClick={() => { setSelected(null); setRoute(null); }} className="grid size-9 shrink-0 place-items-center rounded-full bg-secondary text-muted-foreground">✕</button>
          </div>
        </div>
      )}

      <BottomSheet
        snap={snap}
        onSnap={setSnap}
        peekContent={
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => { setPicker(true); setSnap("full"); }} className="grid size-12 shrink-0 place-items-center rounded-full bg-secondary text-2xl transition active:scale-95" aria-label="Change your status">
              {me.emoji}
            </button>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">You're</p>
              <p className="truncate font-display text-lg font-bold">{note || me.label}</p>
            </div>
            <div className="flex -space-x-2">
              {FRIENDS.map((f) => (
                <button key={f.id} type="button" onClick={() => openFriend(f.id)} aria-label={`Show ${f.name}`}>
                  <img src={f.avatar} alt="" className="size-9 rounded-full border-2 border-card object-cover" />
                </button>
              ))}
            </div>
          </div>
        }
      >
        {/* status picker */}
        <section className="mt-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">Set your status</h2>
            <button type="button" onClick={() => setPicker((v) => !v)} className="text-sm font-semibold text-primary">{picker ? "Done" : "Edit"}</button>
          </div>
          {picker ? (
            <div className="mt-3 space-y-3 animate-in fade-in">
              <div className="grid grid-cols-5 gap-2">
                {ACTIVITIES.map((a) => (
                  <button
                    key={a.id} type="button" onClick={() => setActivity(a.id)} aria-pressed={activity === a.id}
                    className={`flex flex-col items-center gap-1 rounded-2xl py-2.5 text-[11px] font-semibold transition active:scale-95 ${activity === a.id ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground"}`}
                  >
                    <span className="text-xl">{a.emoji}</span>{a.label}
                  </button>
                ))}
              </div>
              <input
                value={note} onChange={(e) => setNote(e.target.value.slice(0, 40))}
                placeholder="Add a note (e.g. grabbing coffee)"
                className="w-full rounded-2xl border border-input bg-background px-4 py-3 text-sm outline-hidden focus:border-ring"
              />
            </div>
          ) : (
            <div className="mt-3 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
              {ACTIVITIES.slice(0, 6).map((a) => (
                <button key={a.id} type="button" onClick={() => setActivity(a.id)} aria-pressed={activity === a.id}
                  className={`shrink-0 rounded-full px-3.5 py-2 text-sm font-semibold transition ${activity === a.id ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground"}`}>
                  {a.emoji} {a.label}
                </button>
              ))}
            </div>
          )}
        </section>

        {/* friends */}
        <section className="mt-7">
          <h2 className="font-display text-lg font-bold">Your people</h2>
          <ul className="mt-2 divide-y divide-border">
            {FRIENDS.map((f) => {
              const a = activityOf(f.activity);
              return (
                <li key={f.id}>
                  <button type="button" onClick={() => openFriend(f.id)} className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 py-3 text-left">
                    <span className="relative">
                      <img src={f.avatar} alt="" className="size-12 rounded-full object-cover" />
                      <span className="absolute -right-1 -bottom-1 grid size-6 place-items-center rounded-full bg-card text-sm shadow-float">{a.emoji}</span>
                    </span>
                    <span className="min-w-0">
                      <span className="block font-semibold">{f.name}</span>
                      <span className="block truncate text-sm text-muted-foreground">{a.label} · {f.heading}</span>
                    </span>
                    <span className="text-right text-xs text-muted-foreground">
                      {distanceKm(ME, f).toFixed(1)} km<br />{f.updated}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        {/* nearby */}
        <section className="mt-6">
          <h2 className="font-display text-lg font-bold">What are you looking for?</h2>
          <div className="mt-3 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
            {CATS.map((c) => (
              <button key={c.id} type="button" onClick={() => setCat(c.id)} aria-pressed={cat === c.id}
                className={`shrink-0 rounded-full border px-4 py-2 text-sm font-semibold transition ${cat === c.id ? "border-foreground bg-foreground text-background" : "border-border bg-card text-foreground"}`}>
                {c.label}
              </button>
            ))}
          </div>
          <ul className="mt-3 space-y-2">
            {places.map((p) => {
              const st = now === null ? null : placeStatus(p, now);
              return (
                <li key={p.id}>
                  <button type="button" onClick={() => openPlace(p.id)} className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl bg-secondary/60 p-3 text-left transition active:scale-[0.99]">
                    <span className="grid size-11 place-items-center rounded-xl bg-card text-xl">{p.emoji}</span>
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{p.name}</span>
                      {st && (
                        <span className={`block text-sm font-medium ${st.kind === "open" ? "text-success" : st.kind === "closing" ? "text-warning" : "text-destructive"}`}>
                          {st.kind === "closing" && "⚠ "}{st.label}
                        </span>
                      )}
                    </span>
                    <span className="text-sm font-semibold text-primary">Go →</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="mt-4 text-center text-xs text-muted-foreground">Friends and opening hours are sample data.</p>
        </section>
      </BottomSheet>
    </main>
  );
}

function Battery({ pct }: { pct: number }) {
  return (
    <span className={`shrink-0 rounded-full px-2 py-1 text-xs font-bold ${pct < 25 ? "bg-destructive/10 text-destructive" : "bg-secondary text-muted-foreground"}`}>
      {pct}%
    </span>
  );
}

function MapFallback() {
  return <div className="absolute inset-0 animate-pulse bg-muted" />;
}
