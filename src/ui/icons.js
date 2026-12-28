const svg = (body, cls = '') => `<svg class="${cls}" viewBox="0 0 64 64" aria-hidden="true">${body}</svg>`;
const line = (d, w = 8) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;

function head(x, y, deg, size = 13) {
  return `<path transform="translate(${x} ${y}) rotate(${deg})" d="M0 ${-size}L${size} ${size * 0.6}H${-size}Z" fill="currentColor"/>`;
}

function bend(deg) {
  if (Math.abs(deg) < 5) return line('M32 58V20') + head(32, 17, 0);
  const a = (deg * Math.PI) / 180;
  const len = Math.abs(deg) > 100 ? 20 : 19;
  const x0 = 32 - Math.sign(deg) * 8, y0 = Math.abs(deg) > 100 ? 22 : 32;
  const x = x0 + Math.sin(a) * len, y = y0 - Math.cos(a) * len;
  return line(`M${x0} 58V${y0}L${x} ${y}`) + head(x + Math.sin(a) * 4, y - Math.cos(a) * 4, deg);
}

const uturn = (left) => `<g ${left ? '' : 'transform="matrix(-1 0 0 1 64 0)"'}>${line('M44 58V26a12 12 0 0 0-24 0V38')}${head(20, 43, 180)}</g>`;
const flag = '<path d="M16 6v54" stroke="currentColor" stroke-width="6" stroke-linecap="round"/><path d="M19 8h34v28H19z" fill="none" stroke="currentColor" stroke-width="3"/><path d="M19 8h11v9H19zM42 8h11v9H42zM30 17h12v10H30zM19 27h11v9H19zM42 27h11v9H42z" fill="currentColor"/>';

function roundabout(m) {
  const n = m.exitCount || '';
  return `<circle cx="32" cy="28" r="15" fill="none" stroke="currentColor" stroke-width="7"/>${line('M32 60V46', 7)}${head(52, 14, 45, 10)}
    <text x="32" y="35" text-anchor="middle" font-size="19" font-weight="700" fill="currentColor">${n}</text>`;
}

const ANGLE = { 9: 45, 10: 90, 11: 135, 14: -135, 15: -90, 16: -45, 18: 45, 19: -45, 20: 45, 21: -45, 23: 30, 24: -30, 37: 30, 38: -30 };

export function turnIcon(m) {
  if (m.type >= 4 && m.type <= 6) return svg(flag);
  if (m.type === 12 || m.type === 13) return svg(uturn(m.type === 13));
  if (m.type === 26) return svg(roundabout(m));
  return svg(bend(ANGLE[m.type] ?? 0));
}

// Valhalla lane directions are a bit mask.
const LANE = [[2, 0], [4, -135], [8, -90], [16, -45], [32, 45], [64, 90], [128, 135], [512, -30], [1024, 30]];
export function laneIcon(lane) {
  const use = lane.active || lane.valid;
  const shown = use || lane.directions;
  const body = LANE.filter(([bit]) => shown & bit).map(([, a]) => bend(a)).join('') ||
    (shown & 256 ? uturn(true) : bend(0));
  return svg(body, use ? 'lane on' : 'lane');
}

const G = {
  search: '<circle cx="27" cy="27" r="17" fill="none" stroke="currentColor" stroke-width="7"/><path d="M40 40l16 16" stroke="currentColor" stroke-width="9" stroke-linecap="round"/>',
  map: '<path d="M6 14l17-7 18 7 17-7v43l-17 7-18-7-17 7z" fill="none" stroke="currentColor" stroke-width="5" stroke-linejoin="round"/><path d="M23 8v42M41 14v42" stroke="currentColor" stroke-width="4"/>',
  gear: '<circle cx="32" cy="32" r="13" fill="none" stroke="currentColor" stroke-width="8"/><path d="M32 5v11M32 48v11M5 32h11M48 32h11M13 13l8 8M43 43l8 8M51 13l-8 8M21 43l-8 8" stroke="currentColor" stroke-width="7" stroke-linecap="round"/>',
  sound: '<path d="M8 24h12l16-13v42L20 40H8z" fill="currentColor"/><path d="M44 22q9 10 0 20M51 14q17 18 0 36" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>',
  mute: '<path d="M8 24h12l16-13v42L20 40H8z" fill="currentColor"/><path d="M44 25l14 14M58 25L44 39" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>',
  home: '<path d="M32 7L5 32h8v24h14V40h10v16h14V32h8z" fill="currentColor"/>',
  recent: '<circle cx="32" cy="32" r="24" fill="none" stroke="currentColor" stroke-width="6"/><path d="M32 17v16l11 8" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round"/>',
  star: '<path d="M32 5l8 18 20 2-15 13 5 20-18-11-18 11 5-20L4 25l20-2z" fill="currentColor"/>',
  fuel: '<path d="M10 8h28v48H10z" fill="currentColor"/><path d="M16 14h16v13H16z" fill="var(--tile)"/><path d="M42 16l10 9v23a5 5 0 0 1-10 0V36h-4" fill="none" stroke="currentColor" stroke-width="5"/>',
  food: '<path d="M14 6v16a7 7 0 0 0 14 0V6M21 6v52" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><path d="M48 58V6c-11 5-12 22-9 30h9" fill="currentColor" stroke="currentColor" stroke-width="5" stroke-linejoin="round"/>',
  coffee: '<path d="M8 22h36v20a14 14 0 0 1-14 14h-8A14 14 0 0 1 8 42z" fill="currentColor"/><path d="M44 27h6a7 7 0 0 1 0 15h-6M18 15V7M33 15V7" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>',
  bed: '<path d="M6 12v44M6 46h52v10M58 46V34a8 8 0 0 0-8-8H28v20" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round"/><circle cx="17" cy="32" r="6" fill="currentColor"/>',
  parking: '<path d="M20 57V9h16a14 14 0 0 1 0 29H20" fill="none" stroke="currentColor" stroke-width="10"/>',
  hospital: '<path d="M24 7h16v17h17v16H40v17H24V40H7V24h17z" fill="currentColor"/>',
  back: '<path d="M40 10L18 32l22 22" fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>',
  close: '<path d="M14 14l36 36M50 14L14 50" stroke="currentColor" stroke-width="9" stroke-linecap="round"/>',
  plus: '<path d="M32 12v40M12 32h40" stroke="currentColor" stroke-width="9" stroke-linecap="round"/>',
  minus: '<path d="M12 32h40" stroke="currentColor" stroke-width="9" stroke-linecap="round"/>',
  up: '<path d="M12 42l20-22 20 22" fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>',
  person: '<circle cx="32" cy="14" r="9" fill="currentColor"/><path d="M20 27h24v18h-5v15H25V45h-5z" fill="currentColor"/>',
  expand: '<path d="M10 24V10h14M40 10h14v14M54 40v14H40M24 54H10V40" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>',
  menu: '<path d="M10 16h44M10 32h44M10 48h44" stroke="currentColor" stroke-width="7" stroke-linecap="round"/>',
  center: '<path d="M32 6l20 50-20-11-20 11z" fill="currentColor"/>',
  play: '<path d="M16 8l38 24-38 24z" fill="currentColor"/>',
  pause: '<path d="M14 9h13v46H14zM37 9h13v46H37z" fill="currentColor"/>',
  dot: '<circle cx="32" cy="26" r="16" fill="none" stroke="currentColor" stroke-width="9"/><path d="M20 38l12 20 12-20z" fill="currentColor"/>',
};
export const icon = (name) => svg(G[name], 'ico');
export const compass = (deg) => `<svg class="dir" viewBox="0 0 64 64" aria-hidden="true"><g transform="rotate(${Math.round(deg)} 32 32)">${G.center}</g></svg>`;
