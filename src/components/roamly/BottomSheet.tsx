import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

export type Snap = "peek" | "half" | "full";

export function BottomSheet({ snap, onSnap, children, peekContent }: { snap: Snap; onSnap: (s: Snap) => void; children: ReactNode; peekContent: ReactNode }) {
  const [vh, setVh] = useState(800);
  const [drag, setDrag] = useState<number | null>(null);
  const start = useRef<{ y: number; top: number; t: number } | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const dragged = useRef(false);

  useEffect(() => { const u = () => setVh(window.innerHeight); u(); window.addEventListener("resize", u); return () => window.removeEventListener("resize", u); }, []);

  const tops: Record<Snap, number> = { full: 80, half: Math.round(vh * 0.62), peek: vh - 104 };
  const top = drag ?? tops[snap];

  const down = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('[data-sheet-action]')) return;
    dragged.current = false;
    start.current = { y: e.clientY, top: tops[snap], t: Date.now() };
  };
  const move = (e: React.PointerEvent) => {
    if (!start.current) return;
    const dy = e.clientY - start.current.y;
    if (drag === null && Math.abs(dy) < 6) return;
    dragged.current = true;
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
    if (Math.abs(v) > 0.5) { const i = order.indexOf(snap); next = order[Math.max(0, Math.min(2, i + (v > 0 ? 1 : -1)))] ?? "peek"; }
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
      <Button variant="ghost"
        type="button"
        aria-label={snap === "peek" ? "Show panel" : "Hide panel"}
        onClick={() => { if (!dragged.current) onSnap(snap === "peek" ? "half" : "peek"); dragged.current = false; }}
        className="flex h-7 w-full shrink-0 justify-center rounded-none p-0 hover:bg-transparent"
      >
        <span className="h-1.5 w-10 rounded-full bg-border" />
      </Button>
      <div className="px-5 pb-3">{peekContent}</div>
      </div>
      <div ref={scroller} hidden={snap === "peek" && drag === null} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-10">
        {children}
      </div>
    </section>
  );
}
