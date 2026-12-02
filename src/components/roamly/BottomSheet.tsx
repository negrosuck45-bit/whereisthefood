import { useEffect, useRef, useState, type ReactNode } from "react";

export type Snap = "peek" | "half" | "full";

export function BottomSheet({ snap, onSnap, children, peekContent }: { snap: Snap; onSnap: (s: Snap) => void; children: ReactNode; peekContent: ReactNode }) {
  const [vh, setVh] = useState(800);
  const [drag, setDrag] = useState<number | null>(null);
  const start = useRef<{ y: number; top: number; t: number } | null>(null);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => { const u = () => setVh(window.innerHeight); u(); window.addEventListener("resize", u); return () => window.removeEventListener("resize", u); }, []);

  const tops: Record<Snap, number> = { full: 64, half: Math.round(vh * 0.48), peek: vh - 132 };
  const top = drag ?? tops[snap];

  const down = (e: React.PointerEvent) => {
    start.current = { y: e.clientY, top: tops[snap], t: Date.now() };
  };
  const move = (e: React.PointerEvent) => {
    if (!start.current) return;
    const dy = e.clientY - start.current.y;
    if (drag === null && Math.abs(dy) < 6) return;
    if (drag === null) (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDrag(Math.max(tops.full - 20, Math.min(vh - 90, start.current.top + dy)));
  };
  const up = (e: React.PointerEvent) => {
    if (!start.current) return;
    const s = start.current; start.current = null;
    if (drag === null) return;
    const v = (e.clientY - s.y) / Math.max(1, Date.now() - s.t);
    const order: Snap[] = ["full", "half", "peek"];
    let next: Snap;
    if (Math.abs(v) > 0.5) { const i = order.indexOf(snap); next = order[Math.max(0, Math.min(2, i + (v > 0 ? 1 : -1)))]!; }
    else next = order.reduce((b, k) => (Math.abs(tops[k] - drag) < Math.abs(tops[b] - drag) ? k : b), "half" as Snap);
    setDrag(null); onSnap(next);
  };

  return (
    <section
      aria-label="Your people and places"
      className="absolute inset-x-0 bottom-0 z-20 mx-auto flex max-w-xl flex-col rounded-t-[28px] bg-card shadow-sheet"
      style={{ top, transition: drag === null ? "top 420ms cubic-bezier(.2,.9,.25,1)" : "none" }}
    >
      <div className="shrink-0 cursor-grab touch-none select-none" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <button
        type="button"
        aria-label={snap === "peek" ? "Show panel" : "Hide panel"}
        onClick={() => onSnap(snap === "peek" ? "half" : "peek")}
        className="flex w-full shrink-0 justify-center pt-3 pb-2"
      >
        <span className="h-1.5 w-10 rounded-full bg-border" />
      </button>
      <div className="px-5 pb-3">{peekContent}</div>
      </div>
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-10">
        {children}
      </div>
    </section>
  );
}
