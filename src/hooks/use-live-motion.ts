import { useEffect, useState } from "react";
import { confirmedActivity, gpsSpeed, motionEvidence, type ActivityEvidence, type GpsFix } from "@/lib/roamly-motion";
import type { ActivityId } from "@/lib/roamly-data";

type Motion = { fix: GpsFix | null; kmh: number | null; activity: ActivityId | null; error: string | null };
const EMPTY: Motion = { fix: null, kmh: null, activity: null, error: null };

export function useLiveMotion(enabled: boolean) {
  const [motion, setMotion] = useState<Motion>(EMPTY);
  useEffect(() => {
    if (!enabled) { setMotion(EMPTY); return; }
    if (!navigator.geolocation) { setMotion({ ...EMPTY, error: "Location is unavailable on this device." }); return; }
    let previous: GpsFix | null = null;
    let evidence: ActivityEvidence | null = null;
    let detected: ActivityId | null = null;
    let lastUpdate = 0;
    const watch = navigator.geolocation.watchPosition((p) => {
      const fix: GpsFix = { lng: p.coords.longitude, lat: p.coords.latitude, accuracy: p.coords.accuracy, speed: p.coords.speed, timestamp: p.timestamp };
      if (Date.now() - fix.timestamp > 15000 || (previous && fix.timestamp <= previous.timestamp)) return;
      const kmh = gpsSpeed(fix, previous);
      previous = fix;
      lastUpdate = Date.now();
      if (kmh !== null) {
        evidence = motionEvidence(evidence, kmh, fix.timestamp);
        detected = confirmedActivity(evidence, fix.timestamp) ?? detected;
      } else { evidence = null; detected = null; }
      setMotion({ fix, kmh, activity: detected, error: null });
    }, (error) => {
      previous = null; evidence = null; detected = null;
      setMotion((current) => ({ ...current, kmh: null, activity: null, error: error.code === 1 ? "Location permission denied." : "GPS signal unavailable. Retrying…" }));
    }, { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 });
    const timer = window.setInterval(() => {
      if (lastUpdate && Date.now() - lastUpdate > 15000) {
        previous = null; evidence = null; detected = null;
        setMotion((current) => ({ ...current, kmh: null, activity: null, error: "Waiting for a fresh GPS signal…" }));
      }
    }, 1000);
    return () => { navigator.geolocation.clearWatch(watch); window.clearInterval(timer); };
  }, [enabled]);
  return motion;
}