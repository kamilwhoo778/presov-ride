# Prešov Ride

A walkable and rideable 3D model of the centre of Prešov in the browser.

## Run locally

Run `python3 -m http.server 8080 --directory dist` and open http://localhost:8080. No npm install or build step is needed.

## The city

You start on Hlavná ulica in front of the co-cathedral and can walk, run or ride through the centre. It runs on PlayCanvas and needs no build step.

- Ground plan, street widths, tree and lamp positions and house outlines come from OpenStreetMap and aerial imagery at 1:1 scale. 77 fronts on Hlavná and nearby streets were drawn from photographs (`tools/city/fronts.json`), the others are estimated.
- The Co-Cathedral of St Nicholas and the shopping centre Novum can be entered. Novum has two floors, moving stairs, a food court and 113 shops where OpenStreetMap has them; shops whose floor is not mapped were placed by judgement and the basement is left out. The south has the Jonáš Záborský Theatre and its square.
- About sixty people walk, sit, jog, cycle, chat and wait for the trolleybus. Press E next to somebody and pick one of three or four replies (1 to 4, or tap). People answer from a fixed set of lines that fit who they are, where you stand, the time of day and what you asked them before, and the next choices follow from their answer. There is no language model behind them. What people remember about you stays in the browser. Quests can add their own choices with `dialogue.addChoices` from `mind.js` (see `API.md`).
- Articulated trolleybuses and buses of the city transport company run along Hlavná in their own lanes and stop at Na Hlavnej and Trojica. You can get on when the doors are open (E, or the door button on touch), walk along the aisle with W and S, and get off at any stop. With you aboard a vehicle halts once more before the edge of the map and lets you off onto the pavement. How the rider moves with the vehicle is in `dist/city/src/ride.js`.
- Controls: WASD, mouse, Shift to run, E for everything within reach (bike, bench, people, trolleybus), 1 to 4 in a conversation, B to wave or ring, V for the view, H to hide the display, M for sound, R if you get stuck. Touch controls appear on phones.
- `python3 tools/city/extract.py <osm.json> tools/city/facades.json dist/city/data/city.json` rebuilds the city data. House overrides live in `tools/city/facades.json`; run `tools/city/fronts.py <osm.json>` afterwards for the photographed fronts.
- `tools/city/shops.py` reads the shops of Novum from the map, `scans.py` prepares surface scans, `lite.py` makes the small copies for phones.
- `python tools/city/voices.py tools/city/voices.json dist/city` speaks new or changed lines (Supertonic 3, runs offline). Add `--text` to only rebuild `voices.json`: lines not yet spoken are then shown as subtitles.
- Tests: `node tests/city-data.cjs`, `node tests/city-talk.mjs`, `node tests/city-drive.mjs`, `node tests/city-ride.mjs`, `node tests/city-geometry.mjs`, `node tests/city-movement.mjs`, `node tests/city-rooms.mjs`, `node tests/city-phone.cjs` and `node tests/city-browser.cjs` (need Playwright).
- Sources and licences: `dist/city/CREDITS.txt`.

## Touch controls

Drag the joystick to walk and push to the outer ring to sprint. Tap **Beh** to toggle running or hold it for a temporary sprint. **Pohľad** turns the view on foot and switches between bicycle cameras when riding. **Zvonec** rings the bell. The bench button follows the current interaction. The narrow phone layout staggers the buttons in two rows.

Adjust the sizing and arc offsets in the touch section of `dist/city/city.css`. The `STICK` settings in `dist/city/src/ui.js` control the deadzone, sprint thresholds, thumb travel and tap duration. Run `node tests/city-touch.cjs` with Playwright to check layout and multi-touch.

## Checking rendering changes

Open `/city/?fps` and start playing to see FPS and the 95th percentile frame interval every two seconds. At 60 Hz aim for 16.7 ms. Check the square, cathedral approach and Novum entrance on the target device. Automatic quality steps down after three slow 36-frame windows at minimum render scale. Selecting a preset locks that tier while still allowing adaptive resolution.

Run `node tests/city-perf.cjs` (Playwright, set `CHROMIUM_PATH`) for frame times: lab mode at `q=medium`, `q=high` and `q=low&lite=1`, four fixed views and a 30 s walk, uncapped frame rate, median/P95/P99 and CPU time per frame. `--tiers medium` runs one tier, `--out file.md` saves the table, `--profile dir` adds CPU profiles. Run it before and after a change on the same machine.

Run `node tests/city-resolution.mjs` for render scale and projected wire width. Run `node tests/city-materials.cjs` with Playwright for mip filtering, roughness conversion, normal filtering, surface wear and foliage coverage. Set `CHROMIUM_PATH` to use a local Chromium executable.

For a repeatable camera check, open `/city/?lab&q=medium&lite=1` at 960 × 540. Run `lab.freeze(); lab.run(0.2)` at the square. For the trolley wires and sidewalk, run `lab.look(71, 1.77, 34, 52, 2.1, -16)`. At each location, take a reference frame and then rotate by `lab.view.camera.rotateLocal(0, 0.085, 0); lab.view.shoot(1/60)` twice, capturing each step. Look for changes in the paving joints, foliage gaps, spoke highlights and cable continuity. Keep the viewport, quality and asset tier fixed between runs.

## Deploy on Cloudflare Pages

Connect the GitHub repository, select branch `main`, choose no framework, set the build command to `exit 0` and the output directory to `dist`. The app uses relative paths and self-hosted scripts, workers, textures and WASM. Serve over HTTPS. No environment variables or API keys are needed.
