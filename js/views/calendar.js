import { html, MONTHS, today, weekdayOf, addDays } from '../util.js';
import * as store from '../store.js';
import { summary, fmtV, sumMetric, pnlCls } from '../ui.js';

let month = today().slice(0, 7);

function dayCell(date, day, inMonth) {
  const note = store.get('days', date);
  const hasNote = note && (note.plan || note.review);
  const n = date.slice(8) * 1;
  if (!inMonth) return html`<div class="cal-day out"></div>`;
  if (!day) {
    return html`<a class="cal-day ${weekdayOf(date) % 6 === 0 ? 'off' : ''}" href="#/journal/${date}">
      <span class="cal-n">${n}</span>${hasNote && html`<span class="cal-note" title="Journal entry"></span>`}</a>`;
  }
  const cls = day.net > 0 ? 'win' : day.net < 0 ? 'loss' : 'flat';
  return html`<a class="cal-day ${cls}" href="#/journal/${date}">
    <span class="cal-n">${n}</span>${hasNote && html`<span class="cal-note" title="Journal entry"></span>`}
    <b class="cal-pnl">${fmtV(sumMetric(day.list), true)}</b>
    <span class="cal-sub">${day.trades} trade${day.trades === 1 ? '' : 's'}</span>
    <span class="cal-sub hide-s">${(day.wins / day.trades * 100).toFixed(0)}%</span>
  </a>`;
}

export function calendarCard(list) {
  const [y, m] = month.split('-').map(Number);
  const first = `${month}-01`;
  const start = addDays(first, -weekdayOf(first));
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const s = summary(list);
  const days = new Map(s.days.map(d => [d.date, d]));
  const monthDays = s.days.filter(d => d.date.startsWith(month));
  const weeks = [];
  for (let w = 0, cur = start; w < 6; w++) {
    const dates = Array.from({ length: 7 }, (_, i) => addDays(cur, i));
    if (w > 3 && dates[0] > `${month}-${String(lastDay).padStart(2, '0')}`) break;
    weeks.push(dates);
    cur = addDays(cur, 7);
  }
  const monthList = monthDays.flatMap(d => d.list);
  return html`
  <section class="card cal">
    <div class="cal-head">
      <div class="row">
        <button class="btn icon" data-cal="-1" aria-label="Previous month">‹</button>
        <b class="cal-title">${MONTHS[m - 1]} ${y}</b>
        <button class="btn icon" data-cal="1" aria-label="Next month">›</button>
        <button class="btn" data-cal="0">This month</button>
      </div>
      <div class="row small"><span class="muted">Month:</span>
        <span class="pill ${pnlCls(sumMetric(monthList))}">${fmtV(sumMetric(monthList), true)}</span>
        <span class="pill">${monthDays.length} day${monthDays.length === 1 ? '' : 's'}</span></div>
    </div>
    <div class="cal-body">
      <div class="cal-grid">
        ${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => html`<div class="cal-dow">${d}</div>`)}
        ${weeks.flat().map(d => dayCell(d, days.get(d), d.startsWith(month)))}
      </div>
      <div class="cal-weeks">
        ${weeks.map((dates, i) => {
          const wk = dates.map(d => days.get(d)).filter(d => d && d.date.startsWith(month));
          const lst = wk.flatMap(d => d.list);
          return html`<div class="cal-week"><span class="muted small">Week ${i + 1}</span>
            <b class="${pnlCls(sumMetric(lst))}">${fmtV(sumMetric(lst), true)}</b>
            <span class="pill small">${wk.length} day${wk.length === 1 ? '' : 's'}</span></div>`;
        })}
      </div>
    </div>
  </section>`;
}

export function bindCalendar(root, redraw) {
  root.querySelectorAll('[data-cal]').forEach(b => b.addEventListener('click', () => {
    const d = +b.dataset.cal;
    if (!d) month = today().slice(0, 7);
    else {
      const [y, m] = month.split('-').map(Number);
      const dt = new Date(Date.UTC(y, m - 1 + d, 1));
      month = dt.toISOString().slice(0, 7);
    }
    redraw();
  }));
}
