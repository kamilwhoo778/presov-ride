# Baked light

The sun in the game stands still, so the light that has already bounced around the town is worked out beforehand:
sky light with real occlusion and the glow that sunlit paving and walls throw on everything around them.

    node tools/light/export.mjs WORK          # triangles of the town and every wall plane, as the game builds them
    python tools/light/pack.py WORK           # gives each plane a place in one picture; writes dist/city/data/light.json
    g++ -O3 -march=native -std=c++17 $(node -e 'import("./dist/city/src/sun.js").then((m) => console.log("XYZ".split("").map((a, i) => `-DSUN${a}=${m.SUN[i]}f`).join(" ")))') tools/light/trace.cpp -lembree4 -lpthread -o WORK/trace
    WORK/trace WORK 192                       # paths per point
    python tools/light/pack.py WORK finish    # denoises and writes dist/city/assets/tex/light.webp

Run all of it again after changing geometry: planes that are not in the list fall back to the approximation in
`bounce.js`, so nothing breaks before that.
