# Apex FM 2D — Mobile Football Manager

A zero-backend, mobile-first (`360px–430px` portrait) 2D Football Manager web game built with **Vite + React** and a decoupled **60fps HTML5 Canvas** match simulation engine, ready for static hosting on **GitHub Pages**.

## Features

- **Live 60fps 2D Pitch Engine (`src/engine/matchEngine.js` & `src/engine/pitchRenderer.js`)**:
  - High-contrast dark-mode stadium theme, mowed turf stripes, protruding goals, ball ground shadow & motion trails, and circular shirt-numbered tokens with stamina arcs and yellow card badges.
  - Formation-driven positional AI (`4-3-3`, `4-4-2`, `4-2-3-1`), anti-clumping separation vectors, lane-checked passing, penalty-box shooting, goalkeeper catches & diving parries, stamina-scaled sprint speed, goal celebration flashes, yellow cards, and live touchline substitutions.
- **Mobile-First 4-Tab Career Mode**:
  - **Match**: Live scoreboard, `0'–90'` clock, `Pause / 1x / 2x / 4x` speed controls, live commentary ticker, Mentality & Tempo tactical toggles, and Touchline Subs drawer.
  - **Squad**: Formation selector (`4-3-3`, `4-4-2`, `4-2-3-1`), interactive mini tactical map, tap-to-swap XI/bench lineup editor, and Attack / Defense / Pace / Stamina / Overall attribute bars.
  - **League**: 10-team double round-robin Premier League standings (`18` matchdays) with AI-simulated results and goalscorers for all rival fixtures.
  - **Club**: Club finances, scouted Transfer Market (buy/sell generated players), and Reset Career control.
- **Automatic `localStorage` Persistence (`apex_fm_save_v1`)**: Saves automatically after every matchday, tactical change, lineup edit, and transfer.

## Local Development

```bash
npm install
npm run dev
```

## Production Build & GitHub Pages Deployment

`vite.config.js` is configured with `base: './'` for relative asset resolution on any GitHub Pages repository path, and `.github/workflows/deploy.yml` builds and deploys `./dist` automatically on push to `main`.

```bash
npm run build
npm run preview
```
