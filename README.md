# Kadam Saheb Aale!

A first-person food safety inspection game for desktop Chrome and Edge. You are Officer Vikram Kadam: three minutes to inspect each of two Maharashtra restaurants, thirty seconds to sign the report, and an owner who would rather one finding stayed out of it.

The design is in [spec.md](spec.md). Build progress is in [checklist.md](checklist.md).

## Run it

```
npm install
npm run dev        # http://localhost:5173
npm test           # rules engine
npm run build      # static site in dist/, works from any subdirectory
```

Everything needed to build and deploy is committed. `?seed=ABC123` fixes the case used by **New Shift**. `?debug` exposes `window.__game` for the acceptance scripts.

## Acceptance scripts

They drive real Edge against the dev server.

```
node tests/acceptance/guided.mjs    # plays the full Guided Shift and checks the spec's numbers
node tests/acceptance/edge.mjs      # bribe, pause, cancelled checks, timeout
node tests/acceptance/sweep.mjs     # every evidence position in both states
node tests/acceptance/perf.mjs      # frame timing on a fixed route
```

## Layout

| Path | Holds |
| --- | --- |
| `src/contracts` | Shared types and fixtures |
| `src/rules` | Cases, clock, scoring, offers and audit. No rendering code |
| `src/world` | Renderer, movement, interaction, torch, sound |
| `src/props` | Evidence stations, rat, printed labels |
| `src/venues` | Generated layouts: anchors, colliders, sound emitters |
| `src/ui` | Screens, HUD and script |
| `tools` | Layout, Blender, audio and packing scripts |
| `On-the-Record` | Source asset pack. Never deployed |

## Rebuilding art

Only needed if you change the sets or props. It requires Python 3.13 with `bpy` and downloads CC0 models into the ignored `.art` folder. The order is `make_layouts.mjs`, `art/signs.mjs`, `art/tile.py`, `art/props.py`, `art/export_props.py`, `art/rat.py`, `art/venue.py`, `art/bake.py`, `pack.mjs`, `credits.mjs`.

Credits and licences: [public/credits.txt](public/credits.txt).
