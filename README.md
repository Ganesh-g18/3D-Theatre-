# 3D Theatre — 100 Seats

An interactive 3D cutaway model of a theatre with exactly 100 seats:

- **First Class:** 84 seats in five rows across three blocks. Rows get wider toward the rear.
- **Box:** 16 seats in two raised groups of 2 × 4 at the rear.
- **Stage:** violet stage at the front, with curtain, proscenium, steps and footlights.

Built with plain HTML, CSS and JavaScript, using [Three.js](https://threejs.org/)
for the 3D scene. No database, sign-in, payments or external models and images.

## Features

- **Three views:** Three-quarter, Stage and Top. Top shows the stage at the bottom and the Boxes at the top.
- **Camera controls:** drag to orbit, scroll or pinch to zoom, right-drag or two-finger drag to pan.
- **See-through walls:** when the camera moves behind the curtain, stage wall, side walls or rear wall, they fade so the seats stay visible.
- **Seat selection:** click or tap a seat to highlight it and see its section, row and number.
- **Multiple seats:** turn on **Multi-select** in the panel, or hold Shift and click, to add and remove seats. The panel lists each chosen seat and clears them all at once.
- **One seat list:** all counts and labels come from `src/seating.js`, which fails loudly if the total is not 100.

## Run locally

```sh
bun install
bun run dev
```

## Build

```sh
bun run build
bun run preview
```

The build produces `dist/`. `deploy.json` and `worker/index.js` let Freebuff Sites serve that folder; any static host can serve `dist/` directly.

## GitHub Pages

GitHub Pages serves this repo from the `main` branch root, so the root
`index.html` and `assets/` are the built site. Do not edit them by hand.
The source page is `src/index.html`. On each push to `main`, the
`.github/workflows/publish-site.yml` workflow runs `bun run build` and commits
the new `index.html` and `assets/` to the root. GitHub Pages then deploys
them.

To publish from your machine instead, run `bun run build`, copy
`dist/index.html` to `index.html`, copy `dist/assets` to `assets`, and push.

## Files

- `src/index.html` — page structure: masthead, 3D viewer, view switch, legend and seat panel.
- `index.html`, `assets/` — built site served by GitHub Pages (generated, do not edit).
- `src/seating.js` — seat rows, layouts, the `SEATS` list and derived counts.
- `src/scene.js` — Three.js scene, model, lighting, wall fade, camera views, input and seat picking.
- `src/main.js` — panel text, view buttons, Multi-select switch and Clear.
- `src/style.css` — layout, visual design and responsive rules.
