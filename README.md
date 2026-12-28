# Prešov Ride · Motion Lab

A browser prototype for bicycle and inline-skate motion. The straight test road repeats after 160 m. The city itself is in `dist/city/`, see below.

## Run locally

Run `python3 -m http.server 8080 --directory dist` and open http://localhost:8080. No npm install or build step is needed. Run `node tests/physics.cjs` for the deterministic simulation tests.

## Prešov on foot and by bike

Open http://localhost:8080/city/. You start on Hlavná ulica in front of the co-cathedral and can walk, run or ride through the centre. It runs on PlayCanvas and needs no build step.

- Ground plan, street widths, tree and lamp positions and house outlines come from OpenStreetMap and aerial imagery at 1:1 scale. Fronts on Hlavná were set by hand from photographs. Side streets are simpler.
- The Co-Cathedral of St Nicholas and the shopping centre Novum can be entered. Novum has two floors, moving stairs, a food court and 113 shops where OpenStreetMap has them; shops whose floor is not mapped were placed by judgement and the basement is left out. The south has the Jonáš Záborský Theatre and its square.
- About sixty people walk, sit, jog, cycle, chat and wait for the trolleybus. Press E next to somebody and pick a reply, type any Slovak sentence or use the microphone (speech recognition is a service of the browser, where it has one). Answers come from a fixed set of recorded lines, there is no language model behind them. What people remember about you stays in the browser.
- Articulated trolleybuses and buses of the city transport company run along Hlavná in their own lanes and stop at Na Hlavnej and Trojica. You can get on when the doors are open.
- Controls: WASD, mouse, Shift to run, E for everything within reach (bike, bench, people, trolleybus), 1 to 4 and T in a conversation, B to wave or ring, V for the view, H to hide the display, M for sound, R if you get stuck. Touch controls appear on phones.
- `python3 tools/city/extract.py <osm.json> tools/city/facades.json dist/city/data/city.json` rebuilds the city data. House overrides live in `tools/city/facades.json`.
- `tools/city/shops.py` reads the shops of Novum from the map, `scans.py` prepares surface scans, `lite.py` makes the small copies for phones.
- `python tools/city/voices.py tools/city/voices.json dist/city` speaks new or changed lines (Supertonic 3, runs offline).
- Tests: `node tests/city-data.cjs`, `node tests/city-talk.mjs`, `node tests/city-drive.mjs`, `node tests/city-geometry.mjs`, `node tests/city-movement.mjs`, `node tests/city-rooms.mjs`, `node tests/city-phone.cjs` and `node tests/city-browser.cjs` (need Playwright).
- Sources and licences: `dist/city/CREDITS.txt`.

## Deploy on Cloudflare Pages

Connect the GitHub repository, select branch `main`, choose no framework, set the build command to `exit 0` and the output directory to `dist`. The app uses relative paths and self-hosted scripts, workers, textures and WASM. Serve over HTTPS. No environment variables or API keys are needed.

## Ride

Hold W or up to accelerate, S or down to brake, A/D or left/right to steer. R resets. C cycles cameras. Space pauses. Touch controls support steering and acceleration together. Drag to orbit and pinch to zoom. The sliders icon opens live tuning. The right lane includes two low bumps and a ramp at 43 m. The left lane bypasses them. Ray trace freezes the current pose for inspection.

## Audit and implementation

The initial renderer used a fixed 36° perspective view, fixed pixel ratio cap, a studio PMREM, a single 2048² directional shadow, one repeating diffuse/bump road texture, and an HDR temporal pass. The original integrator stepped at 120 Hz but displayed the last step. Both wheels used total distance and a rigid frame. The rider used weighted deformation and a two-link joint solver.

- `dynamics.js` advances the simulation at 120 Hz with interpolation, five vertical ground samples per wheel, load-limited friction, suspension, pitch, roll, slip, air control, and damped rider and cable responses. Inputs and constants use SI units. `window.bikePhysics` contains the solver settings. The `ridecontact` window event carries surface, speed, slip, brake, ground, wetness and impact values for sound and particle integrations.
- `lab.js`, `linkage.js` and `detail.js` apply interpolated state to the vehicle hierarchy, pedals, hands, dynamic cables and MakeHuman mesh. `batching.js` builds the road and combines static parts.
- `pipeline.js` exposes `window.rideConfig` and generates a half-float equirectangular sky for PMREM. The sun uses one fitted soft PCF map. Shadow distances select three coverage spans according to camera distance. Only one span renders at once.
- `terrain.js` loads KTX2 textures with PNG fallback, using sRGB albedo and linear normals, packed occlusion/roughness/metalness and macro masks. Wet planar reflections are optional. Distant trees use simplified instanced geometry.
- `temporal.js` and `effects.js` resolve HDR history, meter exposure, isolate luminous and metallic highlights, blur bloom, soften particles against scene depth and apply ACES output. The FOV changes with speed. The HUD shows actual rendered FPS. Test on hardware before treating 60 FPS as achieved.
- `inspect.js` and `rays.js` implement an independent CPU triangle tracer for paused close-ups. The inspection ground is a local flat approximation. It excludes distant scenery, transient particles and the HDR post effects. Without WebGL, the interactive software preview also simplifies lighting and terrain.
- `disposeLab()` stops animation, terminates inspection, releases GPU targets and textures, and resets the solver. Reload the page to restart after disposal.

## Limitations

This is a custom reduced-order simulation. The tyre model, skate push, head and hand poses, suspension, and grass are approximations. It does not simulate full-body collisions, falls or deformation of individual tyres. The browser athlete uses MakeHuman data. No MetaHuman assets are included. See dist/CREDITS.txt, dist/LICENSE and dist/basis/LICENSE for third-party credits.

## Touch and character update

The left thumb controls steering with a progressive response curve. The right thumb controls thrust and braking. AUTO holds thrust until braking or cancelling it. Tap the portrait icon for a close view, then orbit and pinch. Enable rig and playback controls in settings. Run `node tests/touch.cjs` to check simultaneous steering, drive and cancellation.

The original rider had a weighted body, an unarticulated face and solid colour materials. The current model uses the original MakeHuman UVs and a 2048² skin texture. The WebGL path uses pre-integrated skin diffusion, two specular lobes, procedural fine detail and expression-dependent creases. The custom facial weights approximate action units and muscle responses. The groom uses seeded ribbon groups with wind response, with detail reduced outside the close-up. The pocket flap uses fixed-step constrained motion. Tune `window.characterConfig` through the Rider sliders. The software renderer and still-frame tracer use simpler shading.

The rig is not ARKit calibrated. The optical materials approximate refraction. Facial expressions and speech are procedural controls, with no lip sync. The helmet, gloves, mouth and eyes are simplified game meshes. Apparel simulation only covers selected elements. The hardware frame rate depends on device, viewport and thermal state.

### Local scans (experimental)

In settings, choose **Import local rider**. Pick a skinned humanoid FBX with its matching diffuse PNG/JPEG, or a ZIP containing both. The optional loader reads files on this device. Nothing is uploaded or saved in browser storage. Reload to clear the imported rider. No Renderpeople scan is distributed with the project.

The importer targets one full-body mesh in A/T pose. It chooses the first FBX and largest skinned mesh and maps common bone names. Multiple outfits, unusual orientations, missing bone names, facial animation and model-specific accessories need individual adaptation. Original rider settings apply to the stock athlete. Verify rights before distributing any model.
