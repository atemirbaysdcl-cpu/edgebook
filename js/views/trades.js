import { html, raw, uid, num, fixed, money, duration, longDate, NY, zonedToUtc, utcToLocalInput, nowInput, dateIn } from '../util.js';
import * as store from '../store.js';
import { compressImage } from '../blobs.js';
import { computeTrade, rootSymbol, INSTRUMENTS, GROUPS } from '../stats.js';
import { filtered, filterBar, tradesTable, noTrades, fmtV, metric, sumMetric, pnlCls, sideBadge, outcomeBadge, gradeBadge, bothTimes, summary } from '../ui.js';

const OVER = 'Over daily limit';

// ---- Trade log ----
export const log = {
  title: 'Trade log',
  render() {
    const list = filtered();
    if (!list.length) return html`${filterBar()}${noTrades()}`;
    const s = summary(list);
    return html`${filterBar()}
      <div class="mini-stats">
        <div class="card"><span class="muted small">Net P&L</span><b class="${pnlCls(s.net)}">${fmtV(sumMetric(s.trades))}</b></div>
        <div class="card"><span class="muted small">Trades</span><b>${list.length}</b></div>
        <div class="card"><span class="muted small">Win %</span><b>${s.winRate.toFixed(1)}%</b></div>
        <div class="card"><span class="muted small">Profit factor</span><b>${fixed(s.profitFactor)}</b></div>
      </div>
      <section class="card">${tradesTable(list)}</section>`;
  },
};

// ---- Screenshots, shared by the form and the trade page ----
async function addShots(t, files) {
  for (const file of files) {
    const path = `screenshots/${t.id}/${uid()}.jpg`;
    await store.addShot(path, await compressImage(file));
    t.screenshots = [...(t.screenshots || []), { path }];
  }
}
let pasteFn = null; // Ctrl+V of an image on desktop
function onPaste(fn) {
  pasteFn = e => {
    const files = [...(e.clipboardData?.files || [])].filter(f => f.type.startsWith('image/'));
    if (files.length) { e.preventDefault(); fn(files); }
  };
  document.addEventListener('paste', pasteFn);
}
const stopPaste = () => document.removeEventListener('paste', pasteFn);

// ---- Add / edit form ----
// Rectangle buttons. One button per group unless the group is "any".
const picks = (key, buttons, on, any = false) => html`<div class="picks" data-g="${key}" ${any ? raw('data-any') : ''}>
  ${buttons.map(b => html`<button type="button" class="pick ${on.includes(b) ? 'on' : ''}" data-v="${b}">${b}</button>`)}</div>`;
const valuesOf = (t, key) => [].concat(t?.[key] || []);

function fillRow(kind, f) {
  return html`<div class="fill" data-fill>
    <label>Type<select data-k="kind"><option value="entry" ${kind === 'entry' ? raw('selected') : ''}>Entry</option><option value="exit" ${kind === 'exit' ? raw('selected') : ''}>Exit</option></select></label>
    <label>Contracts<input data-k="qty" type="text" inputmode="decimal" min="0" step="any" value="${f?.qty ?? 1}"></label>
    <label>Price<input data-k="price" type="text" inputmode="decimal" step="any" value="${f?.price ?? ''}"></label>
    <label class="grow">Time<input data-k="time" type="datetime-local" value="${f?.time ? utcToLocalInput(f.time, NY) : ''}"></label>
    <button type="button" class="btn icon" data-del-fill aria-label="Remove">×</button>
  </div>`;
}

export const form = {
  title: 'Trade',
  render({ id }) {
    const t = id ? store.get('trades', id) : null;
    if (id && !t) return html`<div class="empty card"><h3>Trade not found</h3></div>`;
    // The first fill and one matching exit fill the boxes at the top; anything else is an extra fill.
    const ex = t ? [...t.executions].sort((a, b) => a.time.localeCompare(b.time)) : [];
    const first = ex[0], rest = ex.slice(1);
    const exit = rest.length === 1 && rest[0].qty === first.qty ? rest.shift() : null;
    const now = nowInput(NY), time = f => (f ? utcToLocalInput(f.time, NY) : now);
    const side = t ? [first.action === 'buy' ? 'Long' : 'Short'] : [];
    const mistakes = [...new Set([...store.settings().mistakes, ...valuesOf(t, 'mistakes')])];
    return html`<form class="card form" id="tf">
      <h3>${t ? 'Edit trade' : 'Add trade'}</h3>
      <p class="small muted" id="draft" hidden>Brought back the trade you didn't finish. <button type="button" class="link" data-discard>Start over</button></p>
      <div class="grid-2">
        <label>Instrument<input name="symbol" list="syms" required value="${t?.symbol || store.pref('lastSymbol')}" autocapitalize="characters">
          <datalist id="syms">${Object.keys(INSTRUMENTS).map(s => html`<option value="${s}"></option>`)}</datalist></label>
        <label>Contracts<input name="qty" type="text" inputmode="decimal" min="0" step="any" value="${first?.qty ?? store.pref('lastQty')}"></label>
      </div>
      <div class="side-pick">${picks('side', ['Long', 'Short'], side)}</div>
      <div class="grid-2">
        <label>Entry price<input name="entryPrice" type="text" inputmode="decimal" step="any" value="${first?.price ?? ''}"></label>
        <label>Exit price<input name="exitPrice" type="text" inputmode="decimal" step="any" value="${exit?.price ?? ''}" placeholder="Empty if still open"></label>
        <label class="time">Entry time (New York)<input name="entryTime" type="datetime-local" value="${time(first)}"></label>
        <label class="time">Exit time (New York)<input name="exitTime" type="datetime-local" value="${time(exit)}"></label>
      </div>
      ${GROUPS.map(g => html`<div data-group="${g.key}" ${g.when && !g.when(t || {}) ? raw('hidden') : ''}>
        <div class="lbl-h">${g.label}</div>
        ${g.pts && html`<input name="${g.pts}" class="pts" type="text" inputmode="decimal" min="0" step="any" placeholder="${g.label} in points" value="${t?.[g.pts] ?? ''}">`}
        ${picks(g.key, g.buttons, valuesOf(t, g.key), g.any)}</div>`)}
      <label>Note to future self<textarea name="note" rows="3">${t?.note || ''}</textarea></label>
      <div><div class="lbl-h">Mistakes</div>${picks('mistakes', mistakes, valuesOf(t, 'mistakes'), true)}</div>
      <label>What I did wrong<textarea name="wrong" rows="3">${t?.wrong || ''}</textarea></label>
      <div class="row"><label class="btn">Add screenshot<input type="file" accept="image/*" multiple hidden data-upload></label><span class="small muted" id="shot-n"></span></div>
      <div id="fills">${rest.map(f => fillRow(f.action === first.action ? 'entry' : 'exit', f))}</div>
      <button type="button" class="link small" data-add-fill>Add another fill</button>
      <p class="error" id="err" role="alert"></p>
      <div class="row"><button class="btn primary">Save trade</button>
        <a class="btn ghost" data-discard href="${t ? `#/trade/${t.id}` : '#/trades'}">Cancel</a></div>
    </form>`;
  },
  mount(root, { id }, redraw) {
    const f = root.querySelector('#tf');
    if (!f) return;
    const fills = root.querySelector('#fills');
    const read = () => Object.fromEntries([...f.querySelectorAll('[data-g]')].map(box => {
      const on = [...box.querySelectorAll('.on')].map(b => b.dataset.v);
      return [box.dataset.g, box.hasAttribute('data-any') ? on : on[0] || ''];
    }));
    const showGroups = () => { const v = read(); for (const g of GROUPS) if (g.when) f.querySelector(`[data-group="${g.key}"]`).hidden = !g.when(v); };

    // A draft of what is typed and pressed, so a phone reloading the page mid-entry loses nothing.
    // Extra fills and screenshots are not kept in it.
    const DRAFT = `edgebook.draft.${id || 'new'}`;
    const saveDraft = () => { try { localStorage.setItem(DRAFT, JSON.stringify({ fields: Object.fromEntries([...f.elements].filter(x => x.name).map(x => [x.name, x.value])), picks: read() })); } catch {} };
    const dropDraft = () => localStorage.removeItem(DRAFT);
    let draft = null;
    try { draft = JSON.parse(localStorage.getItem(DRAFT)); } catch {}
    if (draft) {
      for (const [k, v] of Object.entries(draft.fields)) if (f[k]) f[k].value = v;
      f.querySelectorAll('[data-g]').forEach(box => box.querySelectorAll('[data-v]').forEach(b => b.classList.toggle('on', [].concat(draft.picks[box.dataset.g] || []).includes(b.dataset.v))));
      showGroups();
      root.querySelector('#draft').hidden = false;
    }
    f.addEventListener('input', saveDraft);

    f.addEventListener('click', e => {
      if (e.target.closest('[data-discard]')) { dropDraft(); if (e.target.tagName === 'BUTTON') redraw(); return; }
      if (e.target.closest('[data-add-fill]')) fills.insertAdjacentHTML('beforeend', fillRow('exit', null).s);
      if (e.target.closest('[data-del-fill]')) e.target.closest('[data-fill]').remove();
      const b = e.target.closest('[data-v]');
      if (!b) return;
      const box = b.parentElement;
      if (!box.hasAttribute('data-any')) box.querySelectorAll('.on').forEach(x => x !== b && x.classList.remove('on'));
      b.classList.toggle('on');
      showGroups();
      saveDraft();
    });
    let shots = [];
    const addFiles = files => {
      shots = [...shots, ...files];
      root.querySelector('#shot-n').textContent = `${shots.length} screenshot${shots.length === 1 ? '' : 's'} added`;
    };
    root.querySelector('[data-upload]').addEventListener('change', e => addFiles([...e.target.files]));
    onPaste(addFiles);

    f.addEventListener('submit', async e => {
      e.preventDefault();
      const err = root.querySelector('#err');
      const fail = m => { err.textContent = m; err.scrollIntoView({ block: 'center' }); };
      const v = read();
      if (!v.side) return fail('Press Long or Short.');
      // A box with something in it that isn't a number would otherwise count as empty (an exit price would make the trade look open).
      const bad = [...f.querySelectorAll('[inputmode="decimal"]')].find(i => i.value.trim() && num(i.value) === null);
      if (bad) return fail(`"${bad.value}" isn't a number. Use digits and one , or . for decimals.`);
      // An unknown symbol would be priced at $1 a point, so the P&L would be wrong.
      if (!INSTRUMENTS[rootSymbol(f.symbol.value)]) return fail(`"${f.symbol.value}" isn't a known instrument. Use one of: ${Object.keys(INSTRUMENTS).join(', ')}.`);
      const entryAction = v.side === 'Long' ? 'buy' : 'sell', exitAction = v.side === 'Long' ? 'sell' : 'buy';
      const qty = num(f.qty.value);
      const rows = [
        { kind: 'entry', qty, price: num(f.entryPrice.value), time: f.entryTime.value },
        { kind: 'exit', qty, price: num(f.exitPrice.value), time: f.exitTime.value },
        ...[...fills.querySelectorAll('[data-fill]')].map(r => {
          const k = n => r.querySelector(`[data-k="${n}"]`).value;
          return { kind: k('kind'), qty: num(k('qty')), price: num(k('price')), time: k('time') };
        }),
      ].filter(r => r.price !== null);
      if (!rows.some(r => r.kind === 'entry')) return fail('Add an entry price.');
      if (rows.some(r => !r.time)) return fail('Every fill with a price needs a time.');
      if (rows.some(r => !(r.qty > 0))) return fail('Contracts must be more than 0.');
      const executions = rows.map(r => ({
        id: uid(), action: r.kind === 'entry' ? entryAction : exitAction, qty: r.qty, price: r.price, time: zonedToUtc(r.time, NY),
      }));
      const firstEntry = Math.min(...executions.filter(x => x.action === entryAction).map(x => Date.parse(x.time)));
      if (executions.some(x => x.action === exitAction && Date.parse(x.time) < firstEntry)) return fail('An exit is earlier than the first entry. Check the times.');

      const old = id ? store.get('trades', id) : {};
      const t = {
        ...old, id: old.id || uid(), accountId: old.accountId || store.account(), symbol: f.symbol.value.trim().toUpperCase(),
        executions, note: f.note.value, wrong: f.wrong.value,
      };
      for (const g of GROUPS) {
        t[g.key] = g.when && !g.when(v) ? '' : v[g.key];
        if (g.pts) t[g.pts] = num(f[g.pts].value);
      }
      const c = computeTrade(t);
      if (!c.valid) return fail('Exits add up to more contracts than the entries.');

      // Past the daily limit: count this account's trades entered earlier on the same New York day.
      const max = store.settings().maxTrades, day = dateIn(c.entryTime);
      const earlier = store.list('trades').filter(x => x.id !== t.id && store.isLive(x) === store.isLive(t)).map(computeTrade)
        .filter(x => x.entryTime && dateIn(x.entryTime) === day && x.entryTime < c.entryTime).length;
      t.mistakes = [...v.mistakes.filter(m => m !== OVER), ...(max && earlier >= max ? [OVER] : [])];

      try { await addShots(t, shots); } catch { return fail('A screenshot could not be added.'); }
      store.save('trades', t);
      dropDraft();
      if (!id) { store.setPref('lastSymbol', t.symbol); store.setPref('lastQty', qty); }
      location.hash = `#/trade/${t.id}`;
    });
  },
  unmount: stopPaste,
};

// ---- Trade page ----
const text = v => (v ? html`<p class="pre">${v}</p>` : html`<p class="muted small">—</p>`);
const pts = (p, price) => (p ? `${fixed(p, 1)} pts · ${fixed(price)}` : '—');

export const page = {
  title: 'Trade',
  render({ id }) {
    const t = store.get('trades', id);
    if (!t) return html`<div class="empty card"><h3>Trade not found</h3><a href="#/trades">Back to trade log</a></div>`;
    const c = computeTrade(t);
    const pressed = GROUPS.filter(g => valuesOf(t, g.key).length);
    return html`
    <div class="trade-head card">
      <div><div class="row"><h2>${c.symbol}</h2>${sideBadge(c.side)}${c.closed && outcomeBadge(c)}${gradeBadge(t)}</div>
        <div class="muted small">${longDate(c.date)} · ${store.isLive(t) ? 'Live' : 'Demo'}</div></div>
      <div class="trade-pnl ${pnlCls(c.closed ? c.net : 0)}">${c.closed ? fmtV(metric(c)) : 'Open'}</div>
      <div class="row"><a class="btn" href="#/trade/${id}/edit">Edit</a><button class="btn danger" data-del>Delete</button></div>
    </div>
    <div class="trade-grid">
      <aside class="card">
        <h3>Stats</h3>
        <dl class="kv">
          <dt>Net P&L</dt><dd class="${pnlCls(c.net)}">${c.closed ? money(c.net) : '—'}</dd>
          <dt>Contracts</dt><dd>${c.qty}</dd>
          <dt>Avg entry</dt><dd>${fixed(c.avgEntry)}</dd>
          <dt>Avg exit</dt><dd>${c.avgExit === null ? '—' : fixed(c.avgExit)}</dd>
          <dt>Points</dt><dd>${c.closed ? fixed(c.points) : '—'}</dd>
          <dt>Stop</dt><dd>${pts(c.stopPts, c.stop)}</dd>
          <dt>Target</dt><dd>${pts(c.targetPts, c.target)}</dd>
          <dt>Risk</dt><dd>${c.risk ? money(c.risk) : '—'}</dd>
          <dt>Planned R:R</dt><dd>${c.plannedRR ? '1:' + c.plannedRR.toFixed(2) : '—'}</dd>
          <dt>Result in R</dt><dd>${c.r === null ? '—' : c.r.toFixed(2) + 'R'}</dd>
          <dt>Held for</dt><dd>${duration(c.duration)}</dd>
          <dt>Session</dt><dd>${c.session}</dd>
        </dl>
        <h3>Fills</h3>
        <div class="fills-list">${[...t.executions].sort((a, b) => a.time.localeCompare(b.time)).map(f => html`
          <div class="fill-row"><b class="${f.action === 'buy' ? 'pos' : 'neg'}">${f.action === 'buy' ? 'Buy' : 'Sell'} ${f.qty}</b> @ ${fixed(f.price)}
            <div class="muted small">${dateIn(f.time)} ${bothTimes(f.time)}</div></div>`)}</div>
      </aside>
      <div class="stack">
        <section class="card read"><h3>Setup</h3>
          ${pressed.length ? pressed.map(g => html`<div class="lbl-h">${g.label}</div>${picks(g.key, valuesOf(t, g.key), valuesOf(t, g.key))}`)
            : html`<p class="muted small">No buttons pressed. <a href="#/trade/${id}/edit">Edit the trade</a> to add them.</p>`}
        </section>
        <section class="card"><h3>Note to future self</h3>${text(t.note)}</section>
        <section class="card read"><h3>Mistakes</h3>
          ${valuesOf(t, 'mistakes').length ? picks('mistakes', t.mistakes, t.mistakes) : ''}
          <div class="lbl-h">What I did wrong</div>${text(t.wrong)}
        </section>
        <section class="card">
          <div class="card-h"><h3>Screenshots</h3><label class="btn">Add<input type="file" accept="image/*" multiple hidden data-upload></label></div>
          <div class="shots" id="shots">${(t.screenshots || []).map(s => html`<button class="shot" data-shot="${s.path}"><img alt="Trade screenshot"><span data-rm-shot aria-label="Remove">×</span></button>`)}</div>
          <p class="small muted hide-s">You can also paste a screenshot here with Ctrl+V.</p>
          <p class="error" id="shot-err" role="alert"></p>
        </section>
      </div>
    </div>`;
  },
  mount(root, { id }, redraw) {
    const t = store.get('trades', id);
    if (!t) return;
    root.querySelector('[data-del]').addEventListener('click', async () => {
      if (!confirm('Delete this trade? This cannot be undone.')) return;
      for (const s of t.screenshots || []) await store.removeShot(s.path);
      store.remove('trades', id);
      location.hash = '#/trades';
    });

    const shots = root.querySelector('#shots');
    shots.querySelectorAll('[data-shot]').forEach(async b => {
      try { const blob = await store.shot(b.dataset.shot); if (blob) b.querySelector('img').src = URL.createObjectURL(blob); } catch { b.classList.add('failed'); }
    });
    const add = async files => {
      try { await addShots(t, files); } catch { root.querySelector('#shot-err').textContent = 'That image could not be added.'; }
      store.save('trades', t);
      redraw();
    };
    root.querySelector('[data-upload]').addEventListener('change', e => add([...e.target.files]));
    onPaste(add);
    shots.addEventListener('click', async e => {
      const b = e.target.closest('[data-shot]');
      if (!b) return;
      if (e.target.closest('[data-rm-shot]')) {
        if (!confirm('Remove this screenshot?')) return;
        await store.removeShot(b.dataset.shot);
        t.screenshots = t.screenshots.filter(s => s.path !== b.dataset.shot);
        store.save('trades', t);
        redraw();
      } else {
        const box = document.createElement('div');
        box.className = 'lightbox';
        const img = document.createElement('img');
        img.src = b.querySelector('img').src;
        box.append(img);
        box.addEventListener('click', () => box.remove());
        document.body.append(box);
      }
    });
  },
  unmount: stopPaste,
};
