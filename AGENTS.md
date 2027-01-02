# Repository guide

Instructions for coding agents and contributors. The site is plain HTML, CSS and JavaScript, with no build step and no library.

## Commands

```bash
python3 -m http.server 4173 --bind 127.0.0.1   # open http://127.0.0.1:4173
cd tests && npm ci && npm test                 # desktop and phone sizes
```

## Rules

- A merge to `main` is live within minutes, so merge only after the checks pass.
- Facts about the work are written in `index.html`. The game reads its panels from there. `meme.html` repeats them by hand, so change both.
- Every part of the work can be read on the plain page, without playing and without JavaScript.
- The plain page (`?mode=page`) loads `assets/page.js` only. Scripts for the game go in the `GAME` list in the head of `index.html`.
- No analytics, and no requests to other sites apart from Google Fonts.
- Movement is skipped or kept small under `prefers-reduced-motion`.
- Drawings are our own, made in code.

## Structure

- `assets/voyage.js` is the game's engine and the sea. It calls `gym.js` (the gym), `growth.js` (skills and muscle), `shore.js` (walking on an island) and `repair.js` (damage and the repair ship), which all load before it.
- `assets/picker3d.js` draws the 3D mode picker in WebGL2. `assets/page.js` is the plain page. `assets/meme.js` and `meme.css` belong to `meme.html`.
- `tests/site.spec.js` holds the browser tests.
