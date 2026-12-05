import { describe, expect, it } from "vitest";
import { aiActivityFor, appendMovement, movementInputSchema, movementResultSchema } from "@/lib/movement-sharing";
import type { GpsFix } from "@/lib/roamly-motion";

const fix: GpsFix = { lng: 1, lat: 2, timestamp: 1000, speed: 2, accuracy: 5 };
describe("AI movement sharing", () => {
  it("pauses automatic AI activity regardless of the result", () => {
    const result = movementResultSchema.parse({ activity: "driving", confidence: "high", reason: "Sustained speed" });
    expect(aiActivityFor(result, true)).toBeNull();
    expect(aiActivityFor(result, false)).toBe("driving");
  });
  it("does not turn an uncertain result into a confident activity", () => {
    expect(aiActivityFor({ activity: "uncertain", confidence: "low", reason: "GPS drift" }, false)).toBeNull();
  });
  it.each(["walking", "running", "cycling", "driving"])("accepts AI classification %s", activity => {
    expect(movementResultSchema.parse({ activity, confidence: "medium", reason: "Sustained movement" }).activity).toBe(activity);
  });
  it("shares speed and displacement without GPS coordinates", () => {
    const samples = appendMovement([], fix, null, 7.2);
    expect(samples[0]).toEqual({ elapsed: 0, kmh: 7.2, accuracy: 5, meters: 0 });
    expect(movementInputSchema.safeParse({ samples: [{ ...samples[0], lat: 2 }] }).success).toBe(false);
  });
  it("requires a recent movement pattern, not a single speed", () => {
    const sample = { elapsed: 0, kmh: 5, accuracy: 5, meters: 0 };
    expect(movementInputSchema.safeParse({ samples: [sample] }).success).toBe(false);
    expect(movementInputSchema.safeParse({ samples: [sample, { ...sample, elapsed: 3 }, { ...sample, elapsed: 6 }] }).success).toBe(true);
  });
  it("discards samples when the GPS signal is inaccurate or missing", () => {
    const samples = appendMovement([], fix, null, 7.2);
    expect(appendMovement(samples, { ...fix, accuracy: 100 }, fix, 7.2)).toEqual([]);
    expect(appendMovement(samples, fix, fix, null)).toEqual([]);
  });
  it("keeps only the recent sixty seconds", () => {
    let samples = appendMovement([], fix, null, 7.2);
    for (let i = 1; i < 30; i++) samples = appendMovement(samples, { ...fix, timestamp: 1000 + i * 5000 }, { ...fix, timestamp: 1000 + (i - 1) * 5000 }, 7.2);
    expect(samples.length).toBe(13);
    expect(samples[0]?.elapsed).toBe(0);
    expect(samples.at(-1)?.elapsed).toBe(60);
  });
});