import { describe, expect, it } from "vitest";
import { confirmedActivity, estimateActivity, gpsSpeed, motionEvidence, type GpsFix } from "@/lib/roamly-motion";

const fix: GpsFix = { lng: 0, lat: 0, timestamp: 1000, accuracy: 5, speed: null };

describe("GPS speed and activity estimates", () => {
  it.each([[0, "chilling"], [5, "walking"], [10, "running"], [20, "cycling"], [60, "driving"], [240, "flying"]] as const)("estimates %s km/h as %s", (speed, activity) => {
    expect(estimateActivity(speed)).toBe(activity);
  });
  it("converts measured GPS speed to km/h", () => {
    expect(gpsSpeed({ ...fix, speed: 10 }, null)).toBe(36);
  });
  it("keeps genuine stationary speed at zero", () => {
    expect(gpsSpeed({ ...fix, speed: 0 }, null)).toBe(0);
  });
  it("never displays missing speed as zero", () => {
    expect(gpsSpeed(fix, null)).toBeNull();
  });
  it("rejects inaccurate fixes and GPS drift", () => {
    expect(gpsSpeed({ ...fix, accuracy: 100, speed: 10 }, null)).toBeNull();
    expect(gpsSpeed({ ...fix, lng: 0.00001, timestamp: 11000 }, fix)).toBeNull();
  });
  it("derives speed from meaningful displacement when native speed is missing", () => {
    expect(gpsSpeed({ ...fix, lng: 0.001, timestamp: 11000 }, fix)).toBeCloseTo(40.03, 1);
  });
  it("does not derive speed across stale samples", () => {
    expect(gpsSpeed({ ...fix, lng: 0.001, timestamp: 61000 }, fix)).toBeNull();
  });
  it("requires sustained readings over six seconds before switching activity", () => {
    const first = motionEvidence(null, 5, 1000);
    const second = motionEvidence(first, 5, 4000);
    expect(confirmedActivity(second, 4000)).toBeNull();
    const third = motionEvidence(second, 5, 7000);
    expect(confirmedActivity(third, 7000)).toBe("walking");
    const spike = motionEvidence(third, 240, 10000);
    expect(confirmedActivity(spike, 10000)).toBeNull();
  });
  it("detects walking at the screenshot's 3.2 km/h without retaining a stationary label", () => {
    const stationary = motionEvidence(null, 0.4, 1000);
    const moving = motionEvidence(stationary, 3.2, 8000);
    expect(confirmedActivity(moving, 8000)).toBeNull();
    const confirmed = motionEvidence(moving, 3.2, 15000);
    expect(confirmedActivity(confirmed, 15000)).toBe("walking");
  });
});