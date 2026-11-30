// Small shared helpers. Everything user-typed goes through html``, which escapes by default.

export class Raw { constructor(s) { this.s = s; } }
export const raw = s => new Raw(String(s));

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = s => String(s).replace(/[&<>"']/g, c => ESC[c]);

function piece(v) {
  if (v === null || v === undefined || v === false || v === true) return '';
  if (v instanceof Raw) return v.s;
  if (Array.isArray(v)) return v.map(piece).join('');
  return esc(v);
}
export function html(strings, ...vals) {
  let out = '';
  strings.forEach((s, i) => { out += s; if (i < vals.length) out += piece(vals[i]); });
  return new Raw(out);
}

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
// Accepts a comma as the decimal sign, which is what a phone set to Kazakhstan or Russia shows.
export const num = v => { const s = String(v ?? '').trim().replace(',', '.'); const n = s === '' ? NaN : Number(s); return Number.isFinite(n) ? n : null; };

// ---- Time zones ----
export const NY = 'America/New_York';
export const ALMATY = 'Asia/Almaty';

const fmtCache = {};
function wall(date, tz) {
  const f = fmtCache[tz] || (fmtCache[tz] = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  }));
  const p = {};
  for (const { type, value } of f.formatToParts(date)) p[type] = value;
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour, mi: +p.minute, s: +p.second };
}

// "2026-10-30T09:30" read as wall-clock time in tz, returned as a UTC ISO string.
export function zonedToUtc(local, tz) {
  const [d, t = '00:00'] = local.split('T');
  const [y, m, day] = d.split('-').map(Number);
  const [h, mi, s = 0] = t.split(':').map(Number);
  const target = Date.UTC(y, m - 1, day, h, mi, s);
  let guess = target;
  for (let i = 0; i < 2; i++) { // twice so daylight-saving edges settle
    const w = wall(new Date(guess), tz);
    guess += target - Date.UTC(w.y, w.m - 1, w.d, w.h, w.mi, w.s);
  }
  return new Date(guess).toISOString();
}

const pad = n => String(n).padStart(2, '0');
export function utcToLocalInput(iso, tz) {
  const w = wall(new Date(iso), tz);
  return `${w.y}-${pad(w.m)}-${pad(w.d)}T${pad(w.h)}:${pad(w.mi)}`;
}
export const dateIn = (iso, tz = NY) => utcToLocalInput(iso, tz).slice(0, 10);
export const timeIn = (iso, tz = NY) => utcToLocalInput(iso, tz).slice(11);
export const hourIn = (iso, tz = NY) => { const w = wall(new Date(iso), tz); return w.h + w.mi / 60; };
export const today = () => dateIn(new Date().toISOString());
export const nowInput = tz => utcToLocalInput(new Date().toISOString(), tz);

// Calendar dates are plain strings; noon UTC keeps weekday maths away from zone edges.
export const weekdayOf = d => new Date(d + 'T12:00:00Z').getUTCDay();
export const addDays = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const longDate = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });

// ---- Number formats ----
export function money(v, dp = 2) {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  const s = Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp });
  return (v < 0 ? '-$' : '$') + s;
}
export function moneyShort(v) {
  const a = Math.abs(v);
  if (a >= 1e6) return (v < 0 ? '-$' : '$') + (a / 1e6).toFixed(2) + 'M';
  if (a >= 1e3) return (v < 0 ? '-$' : '$') + (a / 1e3).toFixed(2) + 'K';
  return money(v, a % 1 ? 2 : 0);
}
export const fixed = (v, dp = 2) => (v === null || v === undefined || !Number.isFinite(v)) ? (v === Infinity ? '∞' : '—') : v.toFixed(dp);
export const pct = (v, dp = 1) => (v === null || v === undefined || !Number.isFinite(v)) ? '—' : v.toFixed(dp) + '%';
export function duration(sec) {
  if (sec === null || sec === undefined || !Number.isFinite(sec)) return '—';
  if (sec < 60) return Math.round(sec) + 's';
  if (sec < 3600) return Math.floor(sec / 60) + 'm ' + Math.round(sec % 60) + 's';
  return Math.floor(sec / 3600) + 'h ' + Math.round((sec % 3600) / 60) + 'm';
}
