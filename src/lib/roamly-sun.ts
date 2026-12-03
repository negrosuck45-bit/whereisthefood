export type SunPosition = { lng: number; lat: number };

const RAD = Math.PI / 180;
const J2000 = Date.UTC(2000, 0, 1, 12);
const DAY_MS = 86_400_000;

const wrapLongitude = (lng: number) => ((lng + 180) % 360 + 360) % 360 - 180;

/** The point on Earth where the sun is directly overhead. */
export function subsolarPoint(date: Date): SunPosition {
  const days = (date.getTime() - J2000) / DAY_MS;
  const meanAnomaly = (357.529 + 0.98560028 * days) * RAD;
  const eclipticLongitude = (280.459 + 0.98564736 * days + 1.915 * Math.sin(meanAnomaly) + 0.02 * Math.sin(2 * meanAnomaly)) * RAD;
  const obliquity = (23.439 - 0.00000036 * days) * RAD;
  const rightAscension = Math.atan2(Math.cos(obliquity) * Math.sin(eclipticLongitude), Math.cos(eclipticLongitude));
  const declination = Math.asin(Math.sin(obliquity) * Math.sin(eclipticLongitude));
  const siderealDegrees = 280.46061837 + 360.98564736629 * days;
  return { lng: wrapLongitude(rightAscension / RAD - siderealDegrees), lat: declination / RAD };
}

/** Solar altitude in degrees: positive is day, negative is night. */
export function sunAltitude(date: Date, point: { lng: number; lat: number }): number {
  const sun = subsolarPoint(date);
  const cosine = Math.sin(point.lat * RAD) * Math.sin(sun.lat * RAD)
    + Math.cos(point.lat * RAD) * Math.cos(sun.lat * RAD) * Math.cos((point.lng - sun.lng) * RAD);
  return 90 - Math.acos(Math.max(-1, Math.min(1, cosine))) / RAD;
}

/** Smooth daylight amount used by the map's day/night tile renderer. */
export function daylightAmount(sineAltitude: number): number {
  const smoothstep = (from: number, to: number, value: number) => {
    const t = Math.max(0, Math.min(1, (value - from) / (to - from)));
    return t * t * (3 - 2 * t);
  };
  return sineAltitude > 0
    ? 0.1 + 0.9 * Math.sqrt(sineAltitude)
    : 0.1 * smoothstep(Math.sin(-6 * RAD), 0, sineAltitude);
}

export function nightAmount(sineAltitude: number): number {
  const t = Math.max(0, Math.min(1, (Math.sin(-2 * RAD) - sineAltitude) / (Math.sin(-2 * RAD) - Math.sin(-9 * RAD))));
  return t * t * (3 - 2 * t);
}
