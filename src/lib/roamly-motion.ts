import { distanceKm, type ActivityId, type LngLat } from "./roamly-data";

export type GpsFix = LngLat & { timestamp: number; accuracy: number; speed: number | null };

/** Speed-based estimates, not a claim to identify a vehicle or exercise. */
export function estimateActivity(kmh: number): ActivityId {
  if (kmh < 1.5) return "chilling";
  if (kmh < 7) return "walking";
  if (kmh < 14) return "running";
  if (kmh < 28) return "cycling";
  if (kmh < 180) return "driving";
  return "flying";
}

export function gpsSpeed(current: GpsFix, previous: GpsFix | null): number | null {
  if (!Number.isFinite(current.accuracy) || current.accuracy > 50) return null;
  if (current.speed !== null && Number.isFinite(current.speed) && current.speed >= 0) return current.speed * 3.6;
  if (!previous || previous.accuracy > 50) return null;
  const seconds = (current.timestamp - previous.timestamp) / 1000;
  if (seconds < 3 || seconds > 30) return null;
  const meters = distanceKm(previous, current) * 1000;
  // Never turn GPS drift into an apparent walk, or missing speed into zero.
  if (meters <= current.accuracy + previous.accuracy) return null;
  return meters / seconds * 3.6;
}

export type ActivityEvidence = { activity: ActivityId; count: number; since: number };
export function motionEvidence(previous: ActivityEvidence | null, kmh: number, timestamp: number): ActivityEvidence {
  const activity = estimateActivity(kmh);
  if (!previous || previous.activity !== activity) return { activity, count: 1, since: timestamp };
  return { ...previous, count: previous.count + 1 };
}

export function confirmedActivity(evidence: ActivityEvidence, timestamp: number): ActivityId | null {
  return evidence.count >= 2 && timestamp - evidence.since >= 6000 ? evidence.activity : null;
}