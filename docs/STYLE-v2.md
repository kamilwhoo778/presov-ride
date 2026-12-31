# Style v2: painted Prešov

The single style source for the game. Every 3D, render, shader, texture and map change follows this page.
Mood reference: Firewatch and The Long Dark (flat painted colour, strong grade, layered haze). We use our own art only:
no assets, textures, palettes sampled from screenshots, or shaders copied from those games.

## 1. Rules

1. **Flat paint.** A surface is one colour per kind, taken from the vertex colour (each house keeps its real colour family) times the kind tint below. No photo textures, no normal, roughness or AO maps. Allowed maps: palette or gradient textures, alpha cut-outs (leaves, letters, signs), lookup canvases (signs, boards, map).
2. **Soft wash.** One world-space noise gives a broad, low (±6 %) watercolour variation. Paving shows its joints only near the eye (procedural, faded by pixel size), nothing far away.
3. **Two-band light.** Diffuse is wrapped and stepped: shade band, half band, full band, with soft edges (`getLightDiffuse` in `materials.js`). No specular highlights, no reflections, no sheen, no fresnel. Glass, water, lamps and lit shops glow by emission only.
4. **Warm key, cool shade.** The sun carries the warm key colour. Everything not in sun gets the cool shade colour from the sky above and a warm bounce from the ground below, darkened in narrow streets by the town openness map.
5. **One crisp shadow.** PCF3, no blocker search. 45 m on phones, 80 m medium, 110 m high; 1, 2, 2 cascades. Small things cast only near.
6. **Layered haze.** Fog in bands by distance: clear near, a warm band, a cool band, then the horizon colour of the sky at the far clip. Thicker near the ground. The far clip always ends inside the last band.
7. **Painted sky.** Gradient from zenith to horizon, a soft sun glow, and flat painted cloud bands in two tones (lit, shade). No photo sky, no HDR environment.
8. **Bold silhouettes.** Simple shapes, low detail far away: trees drop to cards, trim and props end at their reach.
9. **Grade.** One gradient-ramp grade after tone mapping: shadows lean to the shade colour, highlights to the key colour, mid tones keep the house colours. Light vignette, no grain, no bloom.
10. **Same look on every tier.** Phones get fewer cascades and lower resolution, never another look.
11. **Few materials.** City meshes merge into three shared materials per 64 m cell: `@solid` (walls, roofs, trim that casts shadows), `@trim` (small detail, near shadow only), `@ground` (no shadow). Kind tint and paving pattern are baked into the vertex colour and alpha.
12. **Safari.** WebGL 2 only, GLSL ES 3.0 features only, no float render targets beyond what PlayCanvas picks, no new textures larger than 1024 px, iOS memory budget as in `device.js`.

## 2. Palettes per time of day

`?tod=morning|day|evening` picks one; `day` is the default. Values are sRGB hex.

| role | morning | day | evening |
|---|---|---|---|
| key (sun) | `#FFE6D0` | `#FFEBCC` | `#FFC489` |
| shade (sky fill) | `#7F93B8` | `#7189AE` | `#5E5E92` |
| bounce (ground) | `#C9A586` | `#C29A70` | `#B9805E` |
| sky zenith | `#6E93C4` | `#4F86BE` | `#3F4C88` |
| sky horizon | `#F4D2BE` | `#EFDDBA` | `#F5A56C` |
| sun glow | `#FFE6C8` | `#FFF0C8` | `#FFC27A` |
| cloud lit | `#FFF3E6` | `#FFF6E4` | `#FFD2A0` |
| cloud shade | `#C7B9C2` | `#C6C3C6` | `#A9809A` |
| haze warm band | `#EBCDB6` | `#E9D2AE` | `#EFA57E` |
| haze cool band | `#AEB8D0` | `#AEBBCB` | `#8B7FA8` |
| grade shadows | `#3B4660` | `#3A4A5E` | `#3A3458` |
| grade highlights | `#FFF1DE` | `#FFF4DC` | `#FFE0B8` |

## 3. Kind tints (multiplied with the vertex colour)

| old material | becomes | tint | pattern |
|---|---|---|---|
| plaster / sculpt | `@solid` | `#FFF7EC` / `#F3EAD8` | wash |
| window | `@solid` | vertex colour | painted window (frame, four panes) |
| stone, masonry, slabbed, concrete | `@solid` | `#F0E4D2` / `#E2D8C8` / `#F4ECDC` / `#D8D4CC` | wash |
| tiles (roofs) | `@solid` | `#D0623E` terracotta | wash |
| slate | `@solid` | `#C9D0D4` | wash |
| sheet, copper | `@solid` | `#FFFFFF` (vertex colour) | wash |
| wood / timber | `@solid` | `#FFFFFF` / `#E0A878` | wash |
| paint, metal, cloth, gold, bronze | `@trim` | `#FFFFFF` (vertex colour) | none |
| asphalt | `@ground` | `#6E6C72` | none |
| cobble, setts | `@ground` | `#9C9186` / `#958B82` | stones |
| slabs | `@ground` | `#BDB09C` | joints |
| grass | `@ground` | `#A3B866` | wash |
| gravel | `@ground` | `#C4B190` | wash |
| leaves, trees | own material | `#7A9446` times the tree tint, two tones from the card | card alpha |
| bark | own material | `#6B5444` | wash |
| glass (shops, rooms) | own | interior shader, emission only | |
| water | own | `#3F7F86`, painted ripples `#CFE6DF` | |
| people | own | skin and clothes from their texture at a coarse mip (flat colour blocks), rim of key light | |
| interiors | own | room patterns, flat colour, no photo maps | |

## 4. Engine rules

- Shared GLSL lives in `materials.js`: `AIR` (sky and haze colours), `FOG`, `INDIRECT` (shade and bounce), `BANDS` (sun), `COMBINE` (no specular), `PAINT` (flat albedo). New materials use `Materials.flat()` or `plain()`; do not add specular, normal maps or photo textures.
- New city geometry names its old kind (`plaster`, `tiles`, ...); `addCollector` merges it. A new kind gets a row in `PAINT_KINDS` and in the table above.
- People: colour map at a coarse level, shared light, warm rim. No normal or gloss maps.
- Budget: about 3 draws per 64 m cell, one entity for the whole city.

## 5. The map

Painted paper: ground `#E9DFC8`, yards `#DCCFB4`, grass `#B6C28D`, roads `#F7F0DF` with a brown ink edge `#8C6E52`,
houses `#C9B79A` with ink outline `#7B5E46`, landmarks `#C9603E`, trees as dabs `#8FA35F`, water `#7FAFB3`.
Streets and footpaths keep the exact OSM geometry; the "hand-drawn" feel comes from line colour and width only, never from moved lines.
Player arrow `#B5452E` with paper-white edge, bike `#2F6B5E`.

## 6. Tokens for the UI chat

Paper `#F3EBDA`, ink `#3A3026`, accent `#C9603E`, cool `#4F86BE`, muted `#8C7F72`, positive `#6E8F3F`.
Panels: paper at 92 % over the scene, 1 px ink line at 25 %, no blur, no glow.
