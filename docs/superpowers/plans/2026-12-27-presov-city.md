# Prešov City Explorer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Explore a recognisable Hlavná ulica on foot and by bike, as a realistic character, in the browser.

**Architecture:** Offline tools turn OpenStreetMap, Rocketbox and texture sources into compact assets. Pure-JS modules (geometry, collision, movement) run in both Node tests and the browser. Thin PlayCanvas modules turn their output into entities.

**Tech Stack:** PlayCanvas 2.25 (ESM, self-hosted), Blender 5.3 (`bpy`) and Python for asset tools, Node `assert` tests, Playwright for visual checks.

**Spec:** `docs/superpowers/specs/2026-12-27-presov-city-design.md`

## Global Constraints

- Static files only, relative paths, no build step. Everything in `dist/city/`.
- Units: metres; X east, Y up, Z south; origin 48.9983 N, 21.2396 E.
- Initial download < 30 MB, no file > 25 MB.
- Every third-party asset is credited in `dist/city/CREDITS.txt`.

## Review Focus

- Player walks or rides into a concave building corner: slides or stops, never passes through or jitters.
- Tab hidden for minutes, then resumed: no huge time step, no teleport.
- Getting off the bike beside a wall: the player is placed in free space.
- Phone with a small GPU or no WebGL2: lower quality tier, or a readable message.
- Polygon data with holes, clockwise rings or repeated points: geometry stays finite and normals face outward.

### Task 1: City data
**Files:** `tools/city/extract.py`, `tools/city/facades.json` (photo-matched overrides by house number), `dist/city/data/city.json`; test `tests/city-data.cjs`.
**Produces:** `{buildings:[{id,ring:[[x,z]…],holes,street,nr,name,levels,h,roof,colour,style,shop}], areas:[{kind,ring,holes}], trees, benches, lamps, statues, shops, landmarks}`; rings counter-clockwise seen from above, no repeated closing point.
- [ ] Test: all coordinates finite; rings CCW with area > 1 m²; ≥ 100 buildings on Hlavná; cathedral, fountain, town hall and Rákóczi Palace present; cathedral is 45–65 m long.
- [ ] Extract, run the test, commit.

### Task 2: Geometry and collision
**Files:** `dist/city/src/geometry.js` (mesh builder, triangulation, roofs), `facade.js`, `collision.js`; test `tests/city-geometry.mjs`.
**Produces:** `class Mesh {quad,tri,box,…}` with `position/normal/uv/colour/index`; `buildCity(data) → {material: Mesh[]}`; `class World {resolve(x,z,r) → {x,z,hit}, free(x,z,r), nearestFree(x,z,r), ray(x,z,dx,dz,max)}`.
- [ ] Tests: no NaN; wall normals face outward for CW and CCW input; `resolve` never ends inside a building over 10 000 random walks, including concave corners; `nearestFree` works beside a wall.
- [ ] Implement, pass, commit.

### Task 3: Character
**Files:** `tools/city/character.py`, `dist/city/assets/player.glb`, pedestrians.
**Produces:** one GLB per person with clips `idle, idle2, look, walk, run` in place, feet at y=0, facing +Z, and `ground speed` per clip in `dist/city/data/clips.json`.
- [ ] Convert, render a check image, confirm clips loop, commit.

### Task 4: Movement
**Files:** `dist/city/src/player.js` (pure state), `bike.js` (pure state), `rig.js` (animation, foot and hand IK, blink, look); test `tests/city-movement.mjs`.
**Look and feel (user reference: "Human in Motion", r/threejs):** foot locking with pelvis adjustment and leg IK, mocap start/stop/turn transitions, lean and follow-through springs on spine, head, arms and jacket, subsurface skin, cloth fuzz.
**Produces:** `new Walker(world).step(dt,input) → {x,z,yaw,speed}`; `new Bike(world).step(dt,input) → {x,z,yaw,lean,steer,speed,phase}`; `dismount(world,bike) → {x,z}`.
- [ ] Tests: same distance at 30/60/144 Hz within 1 %; a 300 s frame gap moves < 1 m; bike never enters a building; dismount beside a wall lands in free space.
- [ ] Implement, pass, commit.

### Task 5: Scene and look
**Files:** `dist/city/index.html`, `src/main.js`, `render.js` (light, sky, post, quality tiers), `materials.js`, `landmarks.js`, `props.js`, `camera.js`, `ui.js`, `dist/city/lib/playcanvas.min.mjs`, textures.
- [ ] First view at the fountain; compare screenshots with reference photos; iterate on look.
- [ ] Extend along Hlavná, then pedestrians.
- [ ] Browser test `tests/city-browser.cjs`: loads with no errors, W moves the player, E mounts, touch stick moves, small viewport has no overlap; no WebGL2 shows a message.
- [ ] Measure size and frame cost, README, CREDITS, link from Motion Lab, commit, push, draft PR.
