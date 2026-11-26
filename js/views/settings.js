import { html, num } from '../util.js';
import * as store from '../store.js';

function githubCard() {
  const c = store.connection();
  if (c) {
    return html`<section class="card"><h3>GitHub sync</h3>
      <p>Connected to <b>${c.owner}/${c.repo}</b>. Your journal stays in that private repository.</p>
      <div class="row"><button class="btn" data-sync>Sync now</button><button class="btn" data-disconnect>Disconnect this device</button></div>
      <p class="small muted">Disconnecting only removes the key from this device. Your data stays in GitHub.</p>
    </section>`;
  }
  return html`<section class="card"><h3>GitHub sync</h3>
    <p class="muted">Right now your journal is only on this device. Connect a private GitHub repository to use it on your computer and phone.</p>
    <form id="conn" class="grid-3">
      <label>GitHub username<input name="owner" required autocapitalize="off" autocomplete="off" spellcheck="false"></label>
      <label>Private repository name<input name="repo" required value="edgebook-data" autocapitalize="off" autocomplete="off" spellcheck="false"></label>
      <label>Secret key<input name="token" type="password" required autocomplete="off"></label>
      <div class="row span-3"><button class="btn primary">Connect</button></div>
    </form>
    <p class="error" id="conn-err" role="alert"></p>
    <p class="small muted">The key is stored only on this device. Treat it like a password.</p>
  </section>`;
}

export default {
  title: 'Settings',
  render() {
    const s = store.settings();
    return html`<div class="stack">
      ${githubCard()}
      <section class="card"><h3>Trading</h3>
        <div class="grid-3">
          <label>Demo starting balance ($)<input data-n="demoBalance" type="number" inputmode="decimal" min="0" step="any" value="${s.demoBalance}"></label>
          <label>Live starting balance ($)<input data-n="liveBalance" type="number" inputmode="decimal" min="0" step="any" value="${s.liveBalance}"></label>
          <label>Max trades per day<input data-n="maxTrades" type="number" inputmode="numeric" min="0" step="1" value="${s.maxTrades || ''}" placeholder="No limit"></label>
        </div>
        <p class="small muted">Drawdown % is measured against the starting balance. A trade past the daily limit gets the mistake "Over daily limit".</p>
      </section>
      <section class="card"><h3>Mistakes</h3><p class="small muted">One per line. These are the mistake buttons on each trade.</p>
        <textarea data-mistakes rows="9">${s.mistakes.join('\n')}</textarea>
      </section>
      <section class="card"><h3>Backup</h3><p class="small muted">Downloads everything except screenshots as one file.</p>
        <div class="row"><button class="btn" data-export>Download backup</button>
          <label class="btn">Restore backup<input type="file" accept=".json" hidden data-import></label></div>
        <p class="error" id="bk-err" role="alert"></p>
      </section>
    </div>`;
  },
  mount(root, _p, redraw) {
    const f = root.querySelector('#conn');
    f?.addEventListener('submit', async e => {
      e.preventDefault();
      const err = root.querySelector('#conn-err');
      err.textContent = '';
      const btn = f.querySelector('button');
      btn.disabled = true; btn.textContent = 'Connecting…';
      try {
        await store.connect({ owner: f.owner.value.trim(), repo: f.repo.value.trim(), token: f.token.value.trim() });
        redraw();
      } catch (ex) {
        err.textContent = ex.status === 401 ? 'GitHub rejected that key.'
          : ex.status === 404 ? 'Repository not found. Check the names, and that the key has access to it.'
            : ex.message;
        btn.disabled = false; btn.textContent = 'Connect';
      }
    });
    root.querySelector('[data-sync]')?.addEventListener('click', () => store.sync());
    root.querySelector('[data-disconnect]')?.addEventListener('click', () => {
      if (confirm('Disconnect this device from GitHub?')) { store.disconnect(); redraw(); }
    });

    root.querySelectorAll('[data-n]').forEach(i => i.addEventListener('change', () => store.saveSettings({ [i.dataset.n]: Math.max(0, num(i.value) || 0) })));
    root.querySelector('[data-mistakes]').addEventListener('change', e => {
      store.saveSettings({ mistakes: [...new Set(e.target.value.split('\n').map(x => x.trim()).filter(Boolean))] });
    });
    root.querySelector('[data-export]').addEventListener('click', () => {
      const url = URL.createObjectURL(new Blob([JSON.stringify(store.snapshot(), null, 2)], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url; a.download = `edgebook-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    });
    root.querySelector('[data-import]').addEventListener('change', async e => {
      try {
        const data = JSON.parse(await e.target.files[0].text());
        if (!Array.isArray(data.trades)) throw new Error();
        const n = data.trades.filter(t => !t.deleted).length;
        if (confirm(`Restore ${n} trades? Trades here now are kept, and any you deleted come back.`)) { store.restore(data); redraw(); }
      } catch { root.querySelector('#bk-err').textContent = 'That file is not an Edgebook backup.'; }
    });
  },
};
