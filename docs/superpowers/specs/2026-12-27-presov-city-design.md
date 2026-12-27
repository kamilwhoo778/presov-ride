# Prešov city explorer: design

Approved in conversation on 2026-12-27 (option A, details left to the builder; "graphics should be really pretty").

## Intent

A browser game in which a believable person explores the real centre of Prešov. Someone from Prešov should recognise where they are standing.

## Goals

- Third-person exploration of Hlavná and its squares on foot and by bicycle, with keyboard, mouse and touch.
- Buildings, streets, trees, benches, statues and shop names at their real positions (OpenStreetMap).
- Landmarks modelled individually from photos: St. Nicholas' Co-Cathedral, Neptune's Fountain, Rákóczi Palace, town hall. The rest of Hlavná uses the real footprint, with storeys, colour, roof and windows matched where a photo exists.
- A realistic clothed character: motion-captured idle, walk and run, blinking, breathing, planted feet.
- Late-afternoon light, image-based lighting, soft shadows, ambient occlusion and filmic colour.
- Runs in a phone browser.

## Non-goals (first version)

Interiors, cars driving, missions, multiplayer, the whole city, survey-accurate façades.

## Constraints

- PlayCanvas engine, self-hosted. No build step, no keys: static files under `dist/`, relative paths.
- Motion Lab stays at `dist/`. The city lives in `dist/city/`.
- Only assets with a licence that allows redistribution, all credited in `dist/city/CREDITS.txt`.
- Initial download under 30 MB; no single file over 25 MB (Cloudflare Pages limit).

## Approaches considered

- **A. Hlavná in detail (chosen).** Recognisable, and good-looking up close. Side streets are simpler.
- B. The whole centre with generated façades. More area, less likeness.
- C. Photogrammetry tiles (Google 3D Tiles). Needs a paid key, looks melted at eye level and cannot be self-hosted.

City geometry is generated in the browser from compact data (`city.json`), not shipped as a large model. It keeps the download small, and façades can be corrected by editing one line of data.

## Calls made by the builder

- Player: Microsoft Rocketbox adult avatar (MIT) with Rocketbox motion capture.
- The bike keeps the existing scanned model. The Motion Lab solver is written around its straight 160 m test road, so the city uses a new, smaller free-roam bike controller with the same units and turning limits.
- Ground is flat. Surrounding hills come from real elevation data.
- Heights: storey count from map or photo; 3.6 m ground floor and 3.3 m upper floors unless overridden.
