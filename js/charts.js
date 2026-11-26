// Hand-drawn SVG charts. Each one is drawn at its real pixel width, so text stays readable on a phone.
import { html, raw, esc } from './util.js';

const registry = new Map();
let nextId = 0;

// Use inside a view: chart(height, width => svgString). Drawn after the page is in place.
export function chart(height, draw, cls = '') {
  const id = 'c' + ++nextId;
  registry.set(id, draw);
  return html`<div class="chart ${cls}" data-chart="${id}" style="height:${height}px"></div>`;
}

const observer = new ResizeObserver(entries => {
  for (const e of entries) paint(e.target);
});
function paint(el) {
  const draw = registry.get(el.dataset.chart);
  if (!draw) return;
  const w = Math.round(el.clientWidth), h = Math.round(el.clientHeight);
  if (w > 0 && el.dataset.w !== String(w)) { el.dataset.w = w; el.innerHTML = draw(w, h); }
}
export function mountCharts(root) {
  registry.forEach((_, id) => { if (!document.querySelector(`[data-chart="${id}"]`)) registry.delete(id); });
  root.querySelectorAll('[data-chart]').forEach(el => { paint(el); observer.observe(el); });
}

// Tooltips work for mouse and touch.
export function initTips() {
  const tip = document.createElement('div');
  tip.className = 'tip';
  document.body.append(tip);
  const show = e => {
    const t = e.target.closest?.('[data-tip]');
    if (!t) { tip.style.opacity = 0; return; }
    tip.textContent = t.dataset.tip;
    tip.style.opacity = 1;
    const x = Math.min(innerWidth - tip.offsetWidth - 8, Math.max(8, e.clientX - tip.offsetWidth / 2));
    tip.style.transform = `translate(${x}px,${e.clientY - tip.offsetHeight - 12}px)`;
  };
  document.addEventListener('pointermove', show);
  document.addEventListener('pointerdown', show);
}

function niceScale(min, max, ticks = 5) {
  if (min === max) { max += 1; min -= 1; }
  const step0 = (max - min) / ticks, mag = 10 ** Math.floor(Math.log10(step0));
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= step0);
  const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step;
  const out = [];
  for (let v = lo; v <= hi + step / 2; v += step) out.push(+v.toFixed(8));
  return out;
}

const PAD = { l: 58, r: 12, t: 12, b: 24 };

function axes(w, h, vals, fmt, labels) {
  const ys = niceScale(Math.min(0, ...vals), Math.max(0, ...vals));
  const lo = ys[0], hi = ys[ys.length - 1];
  const y = v => PAD.t + (h - PAD.t - PAD.b) * (1 - (v - lo) / (hi - lo));
  let s = '';
  for (const v of ys) {
    s += `<line x1="${PAD.l}" x2="${w - PAD.r}" y1="${y(v)}" y2="${y(v)}" class="${v === 0 ? 'axis0' : 'grid'}"/>`;
    s += `<text x="${PAD.l - 6}" y="${y(v) + 4}" text-anchor="end" class="lbl">${esc(fmt(v))}</text>`;
  }
  const n = labels.length, every = Math.max(1, Math.ceil(n / Math.floor((w - PAD.l) / 70)));
  labels.forEach((l, i) => {
    if (i % every) return;
    const x = PAD.l + (w - PAD.l - PAD.r) * (i + 0.5) / n;
    s += `<text x="${x}" y="${h - 6}" text-anchor="middle" class="lbl">${esc(l)}</text>`;
  });
  return { s, y };
}

export function bars(points, fmt) { // [{label, value, tip, cls}]
  return (w, h) => {
    if (!points.length) return '';
    const { s, y } = axes(w, h, points.map(p => p.value), fmt, points.map(p => p.label));
    const slot = (w - PAD.l - PAD.r) / points.length, bw = Math.max(2, Math.min(28, slot * 0.68));
    const body = points.map((p, i) => {
      const x = PAD.l + slot * (i + 0.5) - bw / 2, top = Math.min(y(p.value), y(0));
      const ht = Math.max(1, Math.abs(y(p.value) - y(0)));
      return `<rect x="${x}" y="${top}" width="${bw}" height="${ht}" rx="2" class="${p.cls || (p.value >= 0 ? 'fill-pos' : 'fill-neg')}" data-tip="${esc(p.tip || '')}"/>`;
    }).join('');
    return `<svg width="${w}" height="${h}">${s}${body}</svg>`;
  };
}

export function area(points, fmt) { // [{label, value, tip}]
  return (w, h) => {
    if (!points.length) return '';
    const { s, y } = axes(w, h, points.map(p => p.value), fmt, points.map(p => p.label));
    const x = i => PAD.l + (w - PAD.l - PAD.r) * (points.length > 1 ? i / (points.length - 1) : 0.5);
    const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.value).toFixed(1)}`).join('');
    const fill = `${line}L${x(points.length - 1)} ${y(0)}L${x(0)} ${y(0)}Z`;
    const up = points[points.length - 1].value >= 0;
    const dots = points.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.value)}" r="8" class="hit" data-tip="${esc(p.tip || '')}"/>`).join('');
    return `<svg width="${w}" height="${h}">${s}<path d="${fill}" class="${up ? 'area-pos' : 'area-neg'}"/><path d="${line}" class="${up ? 'line-pos' : 'line-neg'}"/>${dots}</svg>`;
  };
}

export function radar(parts) { // [{label, pts}] on a 0-100 scale
  return (w, h) => {
    const cx = w / 2, cy = h / 2, R = Math.min(w / 2 - 72, h / 2 - 24), n = parts.length;
    const pt = (i, v) => {
      const a = -Math.PI / 2 + i * 2 * Math.PI / n;
      return [cx + Math.cos(a) * R * v / 100, cy + Math.sin(a) * R * v / 100];
    };
    let s = '';
    for (const lvl of [25, 50, 75, 100]) {
      s += `<polygon class="web" points="${parts.map((_, i) => pt(i, lvl).join(',')).join(' ')}"/>`;
    }
    parts.forEach((p, i) => {
      const [x, y] = pt(i, 100), [lx, ly] = pt(i, 116);
      s += `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" class="web"/>`;
      const anchor = Math.abs(lx - cx) < 8 ? 'middle' : lx > cx ? 'start' : 'end';
      s += `<text x="${lx}" y="${ly + 4}" text-anchor="${anchor}" class="lbl">${esc(p.label)}</text>`;
    });
    s += `<polygon class="shape" points="${parts.map((p, i) => pt(i, Math.max(4, p.pts)).join(',')).join(' ')}"/>`;
    s += parts.map((p, i) => {
      const [x, y] = pt(i, Math.max(4, p.pts));
      return `<circle cx="${x}" cy="${y}" r="9" class="hit" data-tip="${esc(`${p.label}: ${p.pts.toFixed(0)}/100`)}"/><circle cx="${x}" cy="${y}" r="3.5" class="dot"/>`;
    }).join('');
    return `<svg width="${w}" height="${h}">${s}</svg>`;
  };
}

// Small semicircle gauge for stat cards, e.g. win rate.
export function gauge(segments) { // [{value, cls}]
  const total = segments.reduce((a, s) => a + s.value, 0) || 1;
  const R = 26, C = Math.PI * R;
  let off = 0, arcs = '';
  for (const s of segments) {
    const len = s.value / total * C;
    arcs += `<path d="M6 34 A${R} ${R} 0 0 1 58 34" class="${s.cls}" stroke-dasharray="${len} ${C}" stroke-dashoffset="${-off}"/>`;
    off += len;
  }
  return raw(`<svg class="gauge" width="64" height="38" viewBox="0 0 64 38"><path d="M6 34 A${R} ${R} 0 0 1 58 34" class="g-bg"/>${arcs}</svg>`);
}
