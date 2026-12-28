const MI = 1609.344;

export const speedValue = (mps, units) => Math.round(units === 'miles' ? mps * 2.236936 : mps * 3.6);
export const speedUnit = (units) => (units === 'miles' ? 'mph' : 'km/h');

export function formatDistance(m, units) {
  if (units === 'miles') {
    const mi = m / MI;
    if (mi < 0.1) return [String(Math.max(0, Math.round((m * 3.28084) / 10) * 10)), 'ft'];
    return [mi < 100 ? mi.toFixed(1) : String(Math.round(mi)), 'mi'];
  }
  if (m < 995) return [String(Math.round(m / 10) * 10), 'm'];
  const km = m / 1000;
  return [km < 100 ? km.toFixed(1) : String(Math.round(km)), 'km'];
}

export function spokenDistance(m, units) {
  if (units === 'miles') {
    const mi = m / MI;
    if (mi >= 0.9) {
      const n = Math.round(mi * 2) / 2;
      return n === 1 ? '1 mile' : `${n} miles`;
    }
    if (mi >= 0.65) return 'three quarters of a mile';
    if (mi >= 0.4) return 'a half mile';
    if (mi >= 0.2) return 'a quarter mile';
    return `${Math.max(50, Math.round((m * 3.28084) / 100) * 100)} feet`;
  }
  if (m >= 950) {
    const n = Math.round(m / 500) / 2;
    return n === 1 ? '1 kilometer' : `${n} kilometers`;
  }
  return `${Math.max(50, Math.round(m / 100) * 100)} meters`;
}

export function formatDuration(sec) {
  const min = Math.max(0, Math.round(sec / 60));
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`;
}

export const formatClock = (date) => date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
