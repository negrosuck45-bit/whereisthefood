import { describe, expect, it } from "vitest";
import { daylightAmount, nightAmount, subsolarPoint, sunAltitude } from "@/lib/roamly-sun";

describe("live day and night", () => {
  it("puts the sun close to overhead at Greenwich at the March equinox noon", () => {
    const date = new Date("2026-03-20T12:00:00Z");
    expect(sunAltitude(date, { lng: 0, lat: 0 })).toBeGreaterThan(85);
  });

  it("makes the opposite side of Earth dark at the same moment", () => {
    const date = new Date("2026-03-20T12:00:00Z");
    expect(sunAltitude(date, { lng: 180, lat: 0 })).toBeLessThan(-85);
  });

  it("moves the subsolar point west as Earth rotates", () => {
    const noon = subsolarPoint(new Date("2026-03-20T12:00:00Z"));
    const later = subsolarPoint(new Date("2026-03-20T15:00:00Z"));
    expect(later.lng).toBeLessThan(noon.lng);
    expect(Math.abs(noon.lng - later.lng)).toBeGreaterThan(40);
  });

  it("fully lights cities only after civil twilight", () => {
    expect(nightAmount(0)).toBe(0);
    expect(nightAmount(Math.sin(-12 * Math.PI / 180))).toBe(1);
    expect(daylightAmount(Math.sin(-12 * Math.PI / 180))).toBe(0);
  });
});
