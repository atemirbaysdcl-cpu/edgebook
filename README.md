# Edgebook

A personal trading journal that runs as a website on computer and phone. It costs nothing to run and has no build step: the files here are the site.

## How it works

- **The site** is hosted by GitHub Pages.
- **Your data** lives in `data.json` and a `screenshots/` folder in a separate private repository. The app reads and writes them with a secret key stored only on your device.
- **Every device** keeps its own copy, so the app works offline and syncs when it's back online. If two devices change things, each record keeps its newest version.

## Setup

1. Create a public repository for this code, and a private one named `edgebook-data`.
2. Push this code, then turn on Settings → Pages → Deploy from a branch → `main` / `(root)`.
3. Create a fine-grained token at GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens:
   - Repository access: only `edgebook-data`
   - Permissions: Contents → Read and write
4. Open the site, go to Settings, and enter your username, `edgebook-data` and the token. Do this once on each device.

To install it on a phone, open the site and choose "Add to Home Screen".

## Good to know

- Pick **Demo** or **Live** at the top of any page. Every number on screen is for that account only, and a new trade is saved into it.
- Adding a trade is mostly tapping: setup, macro, manipulation, SMT, entry, stop and target (typed in points), confluences, management, then a note to your future self and your mistakes. The buttons are defined once in `GROUPS` in `js/stats.js`; the grade (A+, Valid, Semi-valid, Not valid) is `grade()` in the same file.
- Reports → By setup shows how the trades with each button did. It is the reason the buttons exist.
- Set Demo and Live starting balances in Settings. Drawdown % is measured against them.
- Max trades per day (Settings): a trade saved past it gets the mistake "Over daily limit".
- Times are typed in New York time and shown in New York and Almaty. Dark mode follows the phone.
- The token is stored in the browser. If a device is lost, delete the token on GitHub and make a new one.
- Settings → Download backup saves everything except screenshots. Restore backup adds the file to what is already there, so trades logged since the backup are kept, and trades deleted since come back.

## Working on it

- Preview: `powershell -ExecutionPolicy Bypass -File tools/serve.ps1`, then open http://localhost:8123
- Tests: open http://localhost:8123/test/index.html (they set that browser's journal aside and put it back when they finish; they only run on localhost)
- Adding a file to `js/`? Add it to the `FILES` list in `sw.js` too, and raise the version in `CACHE`.

## Not built yet

Chart on each trade, best exit analysis, trade and day replay, backtesting, AI features, prop firm tracker, TradingView CSV import.
