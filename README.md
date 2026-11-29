# Ink Worlds

Turn original ink drawings into small explorable 2.5D worlds, in the browser.

## Run it

```
npm install
npm run dev        # opens http://localhost:5173
```

Pick a world on the left. **WASD / arrows** move, **Shift** runs, **drag or Q/E** turns the camera,
**I** toggles the ink effect. Add `?orbit` to the URL (for example `/#pirate-ship?orbit`) for a free debug camera.

## Add a drawing

1. Put the scan in `art/raw/<id>.jpg` (white paper, even light).
2. Add an entry for `<id>` to `art/artwork.json`: rectangles to erase (signature) as fractions of the
   image, and `"fill": "silhouette"` if bare paper inside the subject should stay solid.
3. `npm run art` → writes `public/artwork/<id>.png` and `<id>.json`.
4. Add `src/data/worlds/<id>.ts` (copy an existing one) and list it in `src/data/worlds/index.ts`.
   Pick a preset (`coastal`, `mountain`, `jungle`), set the drawing's height, ground line and facing,
   and the player's spawn. Nothing else needs to change.

## How it's put together

- `src/core/` world loading (`World.tsx`), config types, terrain height function, seeded scatter.
- `src/artwork/` the drawing as a plane: ground line, facing, idle motion, shadow.
- `src/environments/presets.ts` the environment presets, all data.
- `src/world/` terrain mesh, water, props, sky, particles.
- `src/effects/` the ink pass: outlines, cross-hatching and paper grain over the whole frame,
  with the drawing masked out so it stays exactly as drawn.
- `src/player/` the hand-drawn player sprite, movement (walk, run, swim) and follow camera.
  Player and camera stay inside a front arc around the drawing, so its edge and back never show.

## Scripts

- `npm run art` turns the scans in `art/raw/` into transparent PNGs in `public/artwork/`.
- `node scripts/screenshot.mjs <url> <out.png> [waitMs] [keys]` takes a headless screenshot.
