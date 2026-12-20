// GPS position formats on WGS84 (South Africa's Hartebeesthoek94 datum matches it to within centimetres).
// Reads decimal degrees, degrees + decimal minutes, degrees-minutes-seconds, ICAO flight-plan style,
// UTM and MGRS; writes all of them.

const a = 6378137, f = 1 / 298.257223563, e2 = f * (2 - f), ep2 = e2 / (1 - e2), k0 = 0.9996;
const BANDS = 'CDEFGHJKLMNPQRSTUVWX';
const COLS = ['ABCDEFGH', 'JKLMNPQR', 'STUVWXYZ'], ROWS = 'ABCDEFGHJKLMNPQRSTUV';
const rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;

export function toUTM(lat, lon) {
  const zone = Math.min(60, Math.floor((lon + 180) / 6) + 1), lon0 = rad((zone - 1) * 6 - 180 + 3);
  const p = rad(lat), N = a / Math.sqrt(1 - e2 * Math.sin(p) ** 2), T = Math.tan(p) ** 2, C = ep2 * Math.cos(p) ** 2, A = Math.cos(p) * (rad(lon) - lon0);
  const e4 = e2 * e2, e6 = e4 * e2;
  const M = a * ((1 - e2 / 4 - 3 * e4 / 64 - 5 * e6 / 256) * p - (3 * e2 / 8 + 3 * e4 / 32 + 45 * e6 / 1024) * Math.sin(2 * p) + (15 * e4 / 256 + 45 * e6 / 1024) * Math.sin(4 * p) - (35 * e6 / 3072) * Math.sin(6 * p));
  const E = k0 * N * (A + (1 - T + C) * A ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * ep2) * A ** 5 / 120) + 500000;
  let Nn = k0 * (M + N * Math.tan(p) * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * A ** 4 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * ep2) * A ** 6 / 720));
  if (lat < 0) Nn += 10000000;
  return { zone, band: BANDS[Math.max(0, Math.min(19, Math.floor((lat + 80) / 8)))], E, N: Nn };
}

export function fromUTM(zone, band, E, Nn) {
  const south = band ? band.toUpperCase() < 'N' : false, lon0 = rad((zone - 1) * 6 - 180 + 3);
  const x = E - 500000, y = south ? Nn - 10000000 : Nn, e4 = e2 * e2, e6 = e4 * e2;
  const mu = y / k0 / (a * (1 - e2 / 4 - 3 * e4 / 64 - 5 * e6 / 256)), e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));
  const p1 = mu + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * Math.sin(2 * mu) + (21 * e1 ** 2 / 16 - 55 * e1 ** 4 / 32) * Math.sin(4 * mu) + (151 * e1 ** 3 / 96) * Math.sin(6 * mu) + (1097 * e1 ** 4 / 512) * Math.sin(8 * mu);
  const N1 = a / Math.sqrt(1 - e2 * Math.sin(p1) ** 2), T1 = Math.tan(p1) ** 2, C1 = ep2 * Math.cos(p1) ** 2, R1 = a * (1 - e2) / (1 - e2 * Math.sin(p1) ** 2) ** 1.5, D = x / (N1 * k0);
  const lat = p1 - (N1 * Math.tan(p1) / R1) * (D * D / 2 - (5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * ep2) * D ** 4 / 24 + (61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * ep2 - 3 * C1 * C1) * D ** 6 / 720);
  const lon = lon0 + (D - (1 + 2 * T1 + C1) * D ** 3 / 6 + (5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * ep2 + 24 * T1 * T1) * D ** 5 / 120) / Math.cos(p1);
  return { lat: deg(lat), lon: deg(lon) };
}

export function toMGRS(lat, lon) {
  const u = toUTM(lat, lon), set = (u.zone - 1) % 3;
  const col = COLS[set][Math.floor(u.E / 100000) - 1], row = ROWS[(Math.floor(u.N / 100000) + (u.zone % 2 === 0 ? 5 : 0)) % 20];
  const pad = v => String(Math.floor(v % 100000)).padStart(5, '0');
  return { ...u, sq: col + row, e5: pad(u.E), n5: pad(u.N) };
}

function fromMGRS(zone, band, sq, digits) {
  const set = (zone - 1) % 3, ci = COLS[set].indexOf(sq[0]);
  let ri = ROWS.indexOf(sq[1]);
  if (ci < 0 || ri < 0 || digits.length % 2) return null;
  ri = (ri - (zone % 2 === 0 ? 5 : 0) + 20) % 20;
  const h = digits.length / 2, scale = 10 ** (5 - h);
  // a point given to fewer digits is the centre of its square
  const half = h < 5 ? scale / 2 : 0;
  const E = (ci + 1) * 100000 + Number(digits.slice(0, h) || 0) * scale + half;
  let N = ri * 100000 + Number(digits.slice(h) || 0) * scale + half;
  // 100 km row letters repeat every 2 000 km: move up until we're inside the latitude band
  const bi = BANDS.indexOf(band), bandBottom = -80 + bi * 8;
  const minN = toUTM(bandBottom, (zone - 1) * 6 - 180 + 3).N - 100000;
  while (N < minN) N += 2000000;
  return fromUTM(zone, band, E, N);
}

// ---------- reading what the user typed ----------
export function parsePosition(raw) {
  const s = String(raw).trim().toUpperCase();
  if (!s) return null;
  // MGRS: 35J PM 12345 67890 (spaces optional, 0-5 digit pairs)
  let m = s.replace(/\s+/g, '').match(/^(\d{1,2})([C-HJ-NP-X])([A-HJ-NP-Z]{2})(\d{0,10})$/);
  if (m) { const p = fromMGRS(Number(m[1]), m[2], m[3], m[4]); return p && { ...p, read: 'MGRS' }; }
  // UTM: 35J 612345 7150000 (or zone + S/N hemisphere, or E/N suffixes)
  // digit groups like "7 150 877" are joined first
  const sj = s.replace(/(\d)\s+(?=\d{3}(?:\D|$))/g, '$1');
  m = sj.match(/^(\d{1,2})\s*([C-HJ-NP-X])\s+(\d{5,7}(?:\.\d+)?)\s*(?:M?E)?[\s,]+(\d{6,8}(?:\.\d+)?)\s*(?:M?N)?$/);
  if (m) return { ...fromUTM(Number(m[1]), m[2], Number(m[3]), Number(m[4])), read: 'UTM' };
  // ICAO flight plan: 2545S02813E or 254518S0281330E
  m = /^\d{4,6}[NS]\s?\d{5,7}[EW]$/.test(s) && s.replace(/\s+/g, '').match(/^(\d{2})(\d{2})(\d{2})?([NS])(\d{3})(\d{2})(\d{2})?([EW])$/);
  if (m) {
    const lat = (Number(m[1]) + Number(m[2]) / 60 + Number(m[3] || 0) / 3600) * (m[4] === 'S' ? -1 : 1);
    const lon = (Number(m[5]) + Number(m[6]) / 60 + Number(m[7] || 0) / 3600) * (m[8] === 'W' ? -1 : 1);
    return { lat, lon, read: 'ICAO flight plan' };
  }
  // degrees in any mix: hemisphere before or after, ° ' " symbols or spaces
  const norm = s.replace(/[°º˚′'’″"”:]/g, ' ').replace(/,(?=\s*[-+NSEW\d])/g, ' ').replace(/(\d),(\d)/g, '$1.$2');
  const toks = norm.match(/[NSEW]|[-+]?\d+(?:\.\d+)?/g) || [];
  const nums = toks.filter(t => !/[NSEW]/.test(t)), letters = toks.filter(t => /[NSEW]/.test(t));
  let groups = [];
  if (letters.length === 2) {
    const prefix = /[NSEW]/.test(toks[0]); let cur = { n: [] };
    for (const t of toks) {
      if (/[NSEW]/.test(t)) {
        if (prefix) { if (cur.n.length || cur.h) groups.push(cur); cur = { n: [], h: t }; }
        else { cur.h = t; groups.push(cur); cur = { n: [] }; }
      } else cur.n.push(t);
    }
    if (prefix && (cur.n.length || cur.h)) groups.push(cur);
  } else if (!letters.length && [2, 4, 6].includes(nums.length)) {
    const k = nums.length / 2; groups = [{ n: nums.slice(0, k) }, { n: nums.slice(k) }];
  } else return null;
  if (groups.length !== 2 || groups.some(g => !g.n.length || g.n.length > 3)) return null;
  const val = g => { const [d, mi = 0, se = 0] = g.n.map(Number), neg = String(g.n[0]).startsWith('-') || g.h === 'S' || g.h === 'W'; return (Math.abs(d) + mi / 60 + se / 3600) * (neg ? -1 : 1); };
  let [g1, g2] = groups;
  if (g1.h === 'E' || g1.h === 'W' || g2.h === 'N' || g2.h === 'S') [g1, g2] = [g2, g1];
  const lat = val(g1), lon = val(g2), parts = Math.max(g1.n.length, g2.n.length);
  return { lat, lon, read: parts === 1 ? 'decimal degrees' : parts === 2 ? 'degrees and decimal minutes' : 'degrees, minutes and seconds' };
}

// ---------- writing every format ----------
const pad = (n, w) => String(n).padStart(w, '0');
function dm(v, isLat, dp = 3) {
  const h = isLat ? (v < 0 ? 'S' : 'N') : (v < 0 ? 'W' : 'E'), x = Math.abs(v);
  let d = Math.floor(x), m = Number(((x - d) * 60).toFixed(dp));
  if (m >= 60) { d += 1; m = 0; }
  return `${h}${pad(d, isLat ? 2 : 3)}°${m.toFixed(dp).padStart(dp + 3, '0')}′`;
}
function dms(v, isLat) {
  const h = isLat ? (v < 0 ? 'S' : 'N') : (v < 0 ? 'W' : 'E'), x = Math.abs(v);
  let tot = Math.round(x * 36000) / 10, d = Math.floor(tot / 3600), m = Math.floor((tot - d * 3600) / 60), s = tot - d * 3600 - m * 60;
  return `${d}°${pad(m, 2)}′${s.toFixed(1).padStart(4, '0')}″${h}`;
}
function icao(v, isLat, secs) {
  const h = isLat ? (v < 0 ? 'S' : 'N') : (v < 0 ? 'W' : 'E'), x = Math.abs(v), w = isLat ? 2 : 3;
  if (secs) { const t = Math.round(x * 3600), d = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60); return pad(d, w) + pad(m, 2) + pad(t % 60, 2) + h; }
  const t = Math.round(x * 60); return pad(Math.floor(t / 60), w) + pad(t % 60, 2) + h;
}
const grp = n => String(Math.floor(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

export function formats(lat, lon) {
  const u = toMGRS(lat, lon);
  return [
    ['Degrees & decimal minutes', `${dm(lat, true)} ${dm(lon, false)}`, 'GPS units, EFBs, SkyDemon, AIP'],
    ['Decimal degrees', `${lat.toFixed(6)}, ${lon.toFixed(6)}`, 'Google Maps, phones, spreadsheets'],
    ['Degrees, minutes, seconds', `${dms(lat, true)} ${dms(lon, false)}`, 'Charts, AIP aerodrome data'],
    ['ICAO flight plan', `${icao(lat, true)}${icao(lon, false)}`, `Item 15/18 points · to the second: ${icao(lat, true, true)}${icao(lon, false, true)}`],
    ['UTM', `${u.zone}${u.band} ${grp(u.E)} E  ${grp(u.N)} N`, 'Search & rescue, survey maps (metres)'],
    ['MGRS', `${u.zone}${u.band} ${u.sq} ${u.e5} ${u.n5}`, 'Military and SAR grid, to 1 m']
  ];
}
