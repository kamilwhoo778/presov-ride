# Architecture

A map of the game as it is on `main`. Paths are relative to the repo root. Read [AGENTS.md](../AGENTS.md) for the rules.

## Layout

```
dist/                    deployed as-is by Cloudflare Pages
  index.html             redirects to city/ and keeps the query string
  _headers               preload hints and cache rules
  city/
    index.html           page shell: canvas, start screen, HUD, menu; loads src/main.js
    city.css menu.css quest.css   styles (quest.css is added by src/quest.js at run time)
    CREDITS.txt          sources and licences, shown in the menu
    package.json         {"type":"module"} so Node tests can import src/*.js
    src/                 game code, plain ES modules
    lib/                 vendored PlayCanvas and earcut
    data/                city data, dialogue, quests, animation and mesh buffers
    assets/              textures, models, sounds, music, voices
tools/city/              offline Python/Node tools that produce data/ and assets/
tests/                   Node and Playwright test scripts
docs/                    this file and the original spec and plan
```

## Modules in `dist/city/src`

`pc` means `../lib/playcanvas.min.mjs`. Modules without `pc` and without DOM access at the top level can be imported by Node tests.

### Entry and engine

| Module | Job | Imports |
|---|---|---|
| `main.js` | Entry point. Loads data and assets, builds the city, creates hero, crowd, transit and UI, runs the frame loop, exposes `window.game` and `window.lab`. | pc, buildings, collision, geometry, materials, render, props, trees, rig, player, bike, moves, terrain, avatar, people, transit, camera, ui, audio, device, sight, bounce, sun, inside, south, stops, quest, menu |
| `render.js` | Engine set-up: graphics device, camera, sun, sky, post-processing, quality `LEVELS`, adaptive resolution (`View.pace`), mesh upload helpers (`toMesh`, `addCollector`, `addInstances`, `Forest`). | pc, film, sight, materials, device |
| `materials.js` | All materials, texture loading, atmosphere and shader chunk overrides. | pc, device, sun, bounce |
| `film.js` | Colour grading and grain (`Film`), edge resolve pass. | pc |
| `sight.js` | Culling: drops what stands behind houses, far small things, and shadow casters too small to matter. | pc |
| `bounce.js` | Indirect light: a top-down map of sky openness and ground bounce. Pure arrays. | sun, passages |
| `sun.js` | Sun direction constant `SUN`. | none |
| `device.js` | Phone handling: `LITE`, `fit()` swaps to `lite/` files, load queue, memory watchdog. | none |

### City geometry (engine-free)

| Module | Job | Imports |
|---|---|---|
| `geometry.js` | Mesh builder (`Mesh`, `Collector`), triangulation, polygon helpers, seeded `random`, `raise`. | `../lib/earcut.js` |
| `buildings.js` | `buildCity`: walls, roofs and ground from `city.json`, then landmarks, park, south square, Novum shell, passages, Floriánova. | geometry, facade, landmarks, terrain, park, south, novum, passages, florian |
| `facade.js` | Burgher-house fronts: openings, frames, sills, pediments, shopfronts, cornices. | geometry, passages |
| `landmarks.js` | Buildings modelled one by one from photographs. | geometry, facade |
| `florian.js` | Route from Hlavná through the town hall to St Florian's gate: town hall, gate, prison, corner, street. | facade, geometry, passages |
| `passages.js` | Vaulted passages through houses, wells, lanterns. | rooms, terrain, facade, florian, geometry |
| `terrain.js` | Raised pavements, banks, steps, ramps, fountain park outline, paths, fence, hedges. | none |
| `park.js` | Neptune's fountain, park paths and lawns, the bank. | geometry, terrain |
| `south.js` | Jonáš Záborský Theatre and its square; lettering atlas. | facade, geometry |
| `novum.js` | Novum shopping centre: two floors, shops from `novum.json`, escalators. | rooms, facade, geometry |
| `church.js` | Interior of the Co-Cathedral of St Nicholas. | rooms, facade |
| `rooms.js` | Walkable rooms: floors, edges, interior lighting (`Room`, `LitCollector`). | geometry |
| `props.js` | Street furniture, wires, markings, monuments, sign atlas. Pure geometry. | geometry, terrain, park |
| `trees.js` | Procedural trees and shrubs. | geometry |
| `stops.js` | Bus and trolleybus stops: sign, board, bench, bin, shelter. | facade |
| `coach.js` | Trolleybus (Škoda 27 Tr) and bus (Solaris Urbino 12) bodies. Pure geometry. | geometry |

### Interiors

| Module | Job | Imports |
|---|---|---|
| `inside.js` | `Interiors`: builds a room when the player comes near, shows it, tells light, sound and people where the player is. | pc, church, novum, render; starts `interior-worker.js` |
| `interior-worker.js` | Web Worker: bakes window light and shop geometry off the main thread, returns packed buffers. | church, novum |

### Movement and characters

| Module | Job | Imports |
|---|---|---|
| `collision.js` | `World`: 2D collision against outlines and round obstacles, heights, floors, stairs. | rooms, geometry, terrain, passages |
| `player.js` | `Walker`: walking controller at a fixed 120 Hz step. | rig |
| `bike.js` | Free-roam bicycle physics. | rig, player |
| `moves.js` | Scripted moves: approach, sit on a bench, mount and dismount the bike. | rig |
| `rig.js` | Animation: mocap playback, gait blending, foot locking, leg IK, springs, quaternion helpers. Engine-free. | none |
| `avatar.js` | `Cast`/`Avatar`: skinned person model, face, and `BikeModel`. | pc, device, rig |
| `camera.js` | `Eye`: third-person and handlebar camera. | rig |
| `drive.js` | `Lane`/`Drive`: how an articulated vehicle moves and stops. Engine-free. | coach, rig |
| `transit.js` | `Transit`: trolleybuses and buses on real lines and stops; boarding. | pc, coach, render, rig, drive |

### People, talk and quests

| Module | Job | Imports |
|---|---|---|
| `people.js` | `Crowd` and `Talk`: the people of the street, their activities, benches (`SEATS`), conversations. | pc, terrain, florian, rig, player, bike, avatar, moves, geometry, mind |
| `mind.js` | Dialogue rules: replies, follow-ups, memory, directions, `dialogue.addChoices` (see `API.md`). Engine-free. | none |
| `quest.js` | `Quests` rules (engine-free), `QuestLine` on screen, `Journal` (menu page "Denník"), loads `data/quests.json`. | mind |

### Interface and sound

| Module | Job | Imports |
|---|---|---|
| `ui.js` | `UI` (map, speed, place names, prompts, subtitles, touch controls) and `Input` (keyboard, mouse, touch, `STICK`). | geometry |
| `menu.js` | Main and pause menu pages and the settings form. | render, settings |
| `settings.js` | Settings defaults, validation, storage (`presov-settings`), applying them to the game. | none |
| `audio.js` | `Sound`: spatial loops, footsteps, bike, music, spoken lines with subtitles. | none |

## Data files in `dist/city/data`

Coordinates are city metres `(x, z)` around `origin`. Most JSON here is generated; see the Source column.

| File | Shape | Source | Read by |
|---|---|---|---|
| `city.json` (~850 KB) | `{ source, origin: [lat, lon], buildings: [{ id, nr, r: [[x,z]...], h, f }], ground: { road, grass, gravel, plaza, yard, rest: [{ r, h }] }, roads: [{ p, w, wire, lanes }], crossings: [[x,z,yaw,width]], transit: { north-west\|north-east\|south-west\|south-east: { p, stops } }, bounds, axis, trees: [[x,z,needleleaved 0/1]], benches: [[x,z,yaw,backless 0/1]], statues: [{ p, name, kind, material }], bins, bollards: [[x,z]], platforms: [{ name, x, z, yaw, shelter, bench, bin, lines }] }` | `tools/city/extract.py` from an OSM export + `tools/city/facades.json`, then `fronts.py` | `main.js` |
| `quests.json` | `{ note, day, quests: [{ id, title, giver, ask, pitch, yes, thanks, was?, steps: [{ go: room\|place\|ride\|bike\|talk, ..., goal, options? }], done, journal, after, news? }] }`. Text is a string, `[vy, ty]` or `{ if, then, else }`. See `docs/quests/QUESTS.md`. | hand-written | `quest.js` |
| `novum.json` | `{ source, shops: [[name, kind, x, z, level or null]] }` | `tools/city/shops.py` (OSM) | `main.js` → `inside.js`, `novum.js` |
| `brands.json` | `{ shop name: "#rrggbb" }` sign colour | hand-written | `props.signAtlas` |
| `voices.json` (~145 KB) | `{ people: { id: { model, voice, name, greet, bye, mind, bike, job, ... } }, names, manner, say }` | built by `tools/city/voices.py` from `tools/city/voices.json` | `main.js` → `people.js`, `mind.js` |
| `clips.json` + `clips.bin` | `{ bones: [52 names], fps, hip, clips: { name: { start, frames, kind, speed, low, ... } } }` + packed frames | `tools/city/character.py clips` | `rig.Clips` |
| `neptune.bin` | packed mesh of the fountain sculpture | `tools/city/sculpt.mjs` | `buildCity` (`sculpture`) |
| `bust.bin` | packed mesh of a bust monument | `tools/city/sculpt.mjs` (`node tools/city/sculpt.mjs neptune.bin bust.bin`) | `props` via `furnish` in `main.js` |

`tools/city/voices.json` is the source for dialogue lines; `dist/city/data/voices.json` is the built copy the game loads.

## Assets today

| Kind | Where | Format | Phone copy |
|---|---|---|---|
| Surface textures (diffuse `_diff`, `_nor`, `_arm`) | `dist/city/assets/tex/` | `.webp` | `assets/tex/lite/` |
| Sky and environment light | `dist/city/assets/tex/sky.webp`, `env.hdr` | `.webp`, `.hdr` | `sky` in `lite/` |
| People models and skins | `dist/city/assets/people/` (`f01.glb`, `f01_body.webp`, ...) | `.glb`, `.webp` | textures in `assets/people/lite/` |
| Bicycle | `dist/city/assets/bike.glb` | `.glb` | `assets/bike-lite.glb` |
| Start screen picture | `dist/city/assets/cover.webp` | `.webp` | none |
| Ambient sounds and effects | `dist/city/assets/sounds/` | `.mp3` | none |
| Music | `dist/city/assets/music/` | `.mp3` | none |
| Spoken lines (~1900 files, hashed names) | `dist/city/assets/voices/` | `.mp3` | none |
| Animation and sculpture buffers | `dist/city/data/*.bin` | binary | none |
| Engine and libraries | `dist/city/lib/` | `.mjs`, `.js` | none |

`device.js` `fit()` rewrites `assets/tex/x.webp` and `assets/people/x.webp` to their `lite/` copy and `bike.glb` to `bike-lite.glb` on phones.
`tools/city/lite.py` makes the lite copies.

**Planned:** a later PR will move each asset type into its own folder. This document describes the layout before that move.
Update the table above and `device.js`/`_headers` paths in that PR.

## Build and deploy

There is no build step. The files in `dist/` are served as they are.

1. Offline, when data changes: `tools/city/extract.py` → `data/city.json`; `fronts.py`, `shops.py`, `voices.py`, `lite.py` etc. as in `README.md`.
2. A PR to `main` is reviewed and merged.
3. Cloudflare Pages builds `main` with build command `exit 0` and output directory `dist`.
4. `dist/_headers` adds `modulepreload` and `preload` hints for `/city/` and cache rules for `/city/lib/*` and `/city/assets/*`.
   `tests/city-headers.cjs` checks it against `src/main.js`.

## Start-up (`main.js` `main()`)

1. Check WebGL 2, pick the quality level (`?q`, saved setting, watchdog safe mode, or `guessLevel()`).
2. `createApp`, `View`, `Materials`.
3. In parallel: `novum.json`, `city.json`, `brands.json`, `voices.json`, `clips.json`, `clips.bin`, `neptune.bin`, `bust.bin`, textures (`mats.load`) and sky (`view.loadSky`). The load bar counts steps.
4. `World(city)`, `Clips`, `Cast`; sign atlas and lettering; `buildCity` → `addCollector`; `Sight`; `bounce` light map; `furnish` (props, trees, benches, sound spots).
5. Load the bike and the people models (fewer on `safe`/`low`/lite).
6. `Interiors`; build the cathedral under the loading screen because it is next to the spawn.
7. Create hero, avatar, `Eye`, `Input`, `UI`, `Sound`, `Crowd`, `Transit`.
8. Wire the start button, menu, keys and context-loss handling; `app.on("update", frame)`; `app.start()`; `initMenu`; `window.ready = true`.

## Frame loop (`frame(dt)` in `main.js`)

Runs on PlayCanvas `update`; skipped while the pause menu is open or `lab.freeze()` is on. `dt` is capped at 0.1 s. PlayCanvas renders after it.

1. Shader time `uTime`; camera look and zoom from input.
2. Hotkeys: E (`offer()`), V, H, R (`rescue`), B (bell or wave), 1–4 in a talk, M, N.
3. Talk: `talk.step`, subtitles, end the talk when too far or moving.
4. Hero body, one of: boarding the bike, riding (`Bike.step`, `BikeModel`), sitting (`Sitting.step`), aboard a vehicle (`ridden`), or walking (`Walker.step`, camera-relative).
5. Hero position, floor level (`world.track`), escalators (`world.stairs`).
6. `inner.update` (interiors) → `avatar.update` → footstep sounds from foot locks.
7. `transit.update` → `crowd.update` → `quests.update`.
8. Listener transform from the camera → `sound.update`.
9. `eye.update` (camera) → `forest.update` (tree detail) → `sight.update` (culling).
10. `view.adapt` (exposure) → `view.shoot` (focus, post) → `view.pace` (automatic step-down from high/medium).
11. `ui.update`, action prompt, `input.flush()`.
