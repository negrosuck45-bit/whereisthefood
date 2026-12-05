import { z } from "zod";
import { distanceKm } from "./roamly-data";
import type { GpsFix } from "./roamly-motion";

export const movementSampleSchema = z.object({
  elapsed: z.number().finite().min(0).max(120),
  kmh: z.number().finite().min(0).max(500),
  accuracy: z.number().finite().min(0).max(50),
  meters: z.number().finite().min(0).max(5000),
}).strict();
export type MovementSample = z.infer<typeof movementSampleSchema>;
export const movementInputSchema = z.object({ samples: z.array(movementSampleSchema).min(3).max(60) }).strict().refine(({ samples }) => {
  const first = samples[0]; const last = samples.at(-1);
  return first !== undefined && last !== undefined && last.elapsed - first.elapsed >= 6 && samples.every((s, i) => i === 0 || s.elapsed > (samples[i - 1]?.elapsed ?? Infinity));
}, "Collect at least six seconds of recent movement.");
export const movementResultSchema = z.object({
  activity: z.enum(["walking", "running", "cycling", "driving", "stationary", "uncertain"]),
  confidence: z.enum(["low", "medium", "high"]),
  reason: z.string().max(240),
}).strict();
export type MovementResult = z.infer<typeof movementResultSchema>;

export function aiActivityFor(result: MovementResult | null, paused: boolean) {
  if (paused || !result || result.confidence === "low" || result.activity === "uncertain") return null;
  return result.activity === "stationary" ? "chilling" : result.activity;
}

export function appendMovement(samples: MovementSample[], fix: GpsFix, previous: GpsFix | null, kmh: number | null): MovementSample[] {
  if (kmh === null || fix.accuracy > 50) return [];
  const dt = previous ? (fix.timestamp - previous.timestamp) / 1000 : 0;
  const existing = dt > 0 && dt <= 15 ? samples : [];
  const elapsed = (existing.at(-1)?.elapsed ?? 0) + Math.max(0, dt);
  const meters = previous && dt > 0 && dt <= 15 ? distanceKm(previous, fix) * 1000 : 0;
  const next = [...existing, { elapsed, kmh, accuracy: fix.accuracy, meters }].filter(s => elapsed - s.elapsed <= 60).slice(-60);
  const start = next[0]?.elapsed ?? 0;
  return next.map(s => ({ ...s, elapsed: s.elapsed - start }));
}