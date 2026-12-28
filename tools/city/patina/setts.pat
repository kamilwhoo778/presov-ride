# Granite setts of Floriánova, 2.4 m across: hewn 11 cm cubes laid in arcs 1.2 m wide, rounded by feet and tyres, sand and a little moss in the joints
rise  = 0.075                                     # how far the arcs rise, as a share of the width
moss  = 0.35                                      # green in the joints
b     = masonry(count=(19, 21), style="coursed", wear=0.5, mortar=0.3, uneven=0.5, gap=0.0036, rounding=0.008, course_var=0.12, length_var=0.24, height_var=0.45, seed=11)
stone = b.units
own   = tile_random(b.id, seed=2)
warm  = tile_random(b.id, seed=9)
u     = b.uv
dome  = 1 - 0.5 * (abs(2 * u.x - 1) ** 3 + abs(2 * u.y - 1) ** 3)
grain = fbm(freq=190, octaves=4, gain=0.75, seed=4)
hewn  = fbm(freq=40, octaves=6, gain=0.55, seed=6)
dirt  = fbm(freq=4, octaves=8, gain=0.6, seed=21).levels(0.35, 0.75)
face  = ramp(own, [(0, "#5f6163"), (0.2, "#74777a"), (0.55, "#888b8d"), (0.85, "#9a9b9a"), (1, "#a8a69f")])
face  = mix(face, "#a08c78", 0.4 * warm.smoothstep(0.7, 1))
face  = face * (0.7 + 0.6 * grain) * (0.84 + 0.32 * hewn) * (0.8 + 0.4 * b.tone)
face  = mix(face, "#cbc6bc", 0.25 * dome * hewn)
joint = mix("#4a4338", "#746957", grain)
joint = mix(joint, "#4c5530", moss * fbm(freq=9, octaves=6, seed=31).smoothstep(0.5, 0.66))
top   = mix(joint, face, stone) * mix("#ffffff", "#c6bdb0", 0.6 * dirt)
high  = b.height + 0.16 * dome * stone + 0.07 * hewn * stone + 0.02 * grain
side  = 2 * tiles(count=(2, 1), align="edge").uv.x - 1
arc   = 1 - side * side                          # two arcs across the picture
by    = vec2(0 * arc, arc)
def bend(f):
    return f.warp(by, rise)
rough = mix(0.95, 0.62, stone * (0.4 + 0.6 * dome)) + 0.1 * grain
material(relief=0.016 / 2.4, tile_size=2.4, base=surface(albedo=bend(top), metallic=0, roughness=bend(rough), height=bend(high)))
