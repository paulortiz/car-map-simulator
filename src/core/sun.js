const rad = Math.PI / 180;

/** True when the sun is below the horizon (civil-ish accuracy). */
export function isNight(date, [lon, lat]) {
  const days = date.getTime() / 86400000 - 10957.5; // since J2000
  const g = (357.529 + 0.98560028 * days) * rad;
  const L = (280.459 + 0.98564736 * days + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad;
  const e = 23.44 * rad;
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const hour = (280.46062 + 360.98564737 * days + lon) * rad - ra;
  return Math.sin(lat * rad) * Math.sin(dec) + Math.cos(lat * rad) * Math.cos(dec) * Math.cos(hour) < -0.0145;
}
