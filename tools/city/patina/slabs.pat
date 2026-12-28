# Paving of the main street, 3 m across: sawn granite flags 60 x 30 cm in running bond, flamed faces, narrow sanded joints, gum, drips and tyre dust
b     = masonry(count=(5, 10), style="coursed", wear=0.2, mortar=0.3, uneven=0.12, gap=0.0034, rounding=0.0012, course_var=0, length_var=0.05, height_var=0.22, seed=5)
stone = b.units
own   = tile_random(b.id, seed=2)
grain = fbm(freq=230, octaves=3, gain=0.8, seed=4)
flame = fbm(freq=60, octaves=6, gain=0.6, seed=6)
stain = fbm(freq=5, octaves=9, gain=0.62, seed=21).levels(0.35, 0.8)
drip  = fbm(freq=15, octaves=7, gain=0.55, seed=33).smoothstep(0.66, 0.76)
face  = ramp(own, [(0, "#85807b"), (0.3, "#96918b"), (0.7, "#a39d95"), (1, "#b1aaa0")])
face  = face * (0.72 + 0.56 * grain) * (0.88 + 0.24 * flame)
joint = mix("#3d3830", "#5e574c", grain)
top   = mix(joint, face, stone) * mix("#ffffff", "#c2bab0", 0.5 * stain) * mix("#ffffff", "#b8b0a8", 0.6 * drip)
material(relief=0.012 / 3, tile_size=3, base=surface(albedo=top, metallic=0, roughness=mix(0.94, 0.7, stone) + 0.12 * flame - 0.12 * stain, height=b.height + 0.1 * flame * stone + 0.05 * grain))
