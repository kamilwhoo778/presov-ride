"""Convert Microsoft Rocketbox avatars (MIT) into compact GLBs with in-place clips.

Usage: python character.py <Microsoft-Rocketbox checkout> <dist/city> [avatar ...]
Needs bpy, numpy and pillow. Each avatar becomes assets/people/<name>.glb plus
WebP textures. Clip speeds go to data/clips.json.
"""
import json, math, os, sys
import bpy
import numpy as np
from mathutils import Matrix, Vector, Quaternion
from PIL import Image

SRC, OUT = sys.argv[1], sys.argv[2]
MALE = {
    "idle": ("static", "m_idle_neutral_01"), "breathe": ("static", "m_idle_breathe_01"),
    "look": ("static", "m_idle_look_around_01"), "talk": ("static", "m_gestic_talk_neutral_01"),
    "walk": ("xy", "m_walk_neutral_01"), "run": ("xy", "m_run_neutral_01"),
}
FEMALE = {
    "idle": ("static", "f_idle_neutral_01"), "talk": ("static", "f_gestic_talk_neutral_01"),
    "walk": ("xy", "f_walk_neutral_01"),
}
PLAYER = "Male_Adult_07"
PEOPLE = {
    PLAYER: ("player", MALE, 2048),
    "Male_Adult_02": ("m02", {k: MALE[k] for k in ("idle", "talk", "walk")}, 1024),
    "Male_Adult_08": ("m08", {k: MALE[k] for k in ("idle", "talk", "walk")}, 1024),
    "Female_Adult_01": ("f01", FEMALE, 1024),
    "Female_Adult_07": ("f07", FEMALE, 1024),
    "Female_Adult_14": ("f14", FEMALE, 1024),
}
SHAPES = {
    "AK_09_EyeBlinkLeft": "blinkL", "AK_10_EyeBlinkRight": "blinkR",
    "AK_44_MouthSmileLeft": "smileL", "AK_45_MouthSmileRight": "smileR",
    "AK_03_BrowInnerUp": "browUp", "AK_25_JawOpen": "jaw",
    "AK_19_EyeSquintLeft": "squintL", "AK_20_EyeSquintRight": "squintR",
}
FACE_BONES = ("Jaw", "Lip", "Mouth", "Masseter", "Caninus", "lip", "Cheek", "Eye", "Nose", "Tongue")
MAX_FRAMES = 300  # ten seconds of idle is plenty


def load(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=path)
    return [o for o in bpy.data.objects if o not in before]


def drop(objects):
    for o in objects:
        bpy.data.objects.remove(o, do_unlink=True)


def sample(path, scale):
    """World rotation of every bone relative to its rest pose, and pelvis position."""
    objects = load(path)
    arm = next(o for o in objects if o.type == "ARMATURE")
    a, b = (int(v) for v in arm.animation_data.action.frame_range)
    rest = {x.name: (arm.matrix_world.to_quaternion() if False else None, x.matrix_local.copy()) for x in arm.data.bones}
    # Rest pose in world space uses the armature's unanimated orientation, taken from the target later.
    rows = []
    for f in range(a, min(b, a + MAX_FRAMES) + 1):
        bpy.context.scene.frame_set(f)
        w = arm.matrix_world
        rows.append({p.name: ((w @ p.matrix).to_quaternion(), (w @ p.matrix).translation.copy()) for p in arm.pose.bones})
    drop(objects)
    return rows


def convert(avatar):
    name, clips, size = PEOPLE[avatar]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 30
    base = f"{SRC}/Assets/Avatars/Adults/{avatar}"
    objects = load(f"{base}/Export/{avatar}_facial.fbx")
    arm = next(o for o in objects if o.type == "ARMATURE")
    mesh = max((o for o in objects if o.type == "MESH"), key=lambda o: len(o.data.vertices))
    arm.animation_data_clear()
    for p in arm.pose.bones:
        p.matrix_basis = Matrix()
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action="DESELECT")
    for o in (arm, mesh):
        o.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    keys = mesh.data.shape_keys.key_blocks
    for k in list(keys)[1:]:
        if name == "player" and k.name in SHAPES:
            k.name = SHAPES[k.name]
        elif name != "player" and k.name in ("AK_09_EyeBlinkLeft", "AK_10_EyeBlinkRight"):
            k.name = SHAPES[k.name]
        else:
            mesh.shape_key_remove(k)
    # Blender's glTF exporter needs the armature modifier only.
    speeds = {}
    rest = {b.name: b.matrix_local.copy() for b in arm.data.bones}
    order = [b.name for b in arm.data.bones]
    parent = {b.name: b.parent.name if b.parent else None for b in arm.data.bones}
    arm.animation_data_create()
    for clip, (kind, file) in clips.items():
        rows = sample(f"{SRC}/Assets/Animations/all_animations_max_motextr_{kind}/{file}.max.fbx", 1)
        n = len(rows)
        pel = [r["Bip01 Pelvis"][1] for r in rows]
        travel = pel[-1] - pel[0]
        horizontal = Vector((travel.x, travel.y, 0))
        moving = clip in ("walk", "run")
        heading = Quaternion((0, 0, 1), -math.pi / 2 - math.atan2(horizontal.y, horizontal.x)) if moving else Quaternion()
        speeds[clip] = {"speed": round(horizontal.length / ((n - 1) / 30), 4) if moving else 0, "duration": round((n - 1) / 30, 4)}
        action = bpy.data.actions.new(clip)
        arm.animation_data.action = action
        mean = sum((heading @ p for p in pel), Vector()) / n
        for i, row in enumerate(rows):
            world = {}
            for b in order:
                par = parent[b]
                if b in row and not any(s in b for s in FACE_BONES):
                    q = heading @ row[b][0]
                    # Both skeletons import with identical bone axes, so world rotation transfers directly.
                    m = q.to_matrix().to_4x4()
                else:
                    m = (world[par] @ rest[par].inverted() @ rest[b]).to_quaternion().to_matrix().to_4x4()
                if par is None:
                    p = heading @ pel[i]
                    if moving:
                        t = i / (n - 1)
                        start, end = heading @ pel[0], heading @ pel[-1]
                        drift = start.lerp(end, t)
                        p = Vector((p.x - drift.x, p.y - drift.y, p.z))
                    else:
                        p = Vector((p.x - mean.x, p.y - mean.y, p.z))
                    m.translation = p
                else:
                    m.translation = (world[par] @ rest[par].inverted() @ rest[b]).translation
                world[b] = m
                pose = arm.pose.bones[b]
                local = rest[b].inverted() @ m if par is None else (rest[par].inverted() @ rest[b]).inverted() @ (world[par].inverted() @ m)
                q = local.to_quaternion()
                pose.rotation_mode = "QUATERNION"
                if i and pose.rotation_quaternion.dot(q) < 0:
                    q.negate()
                pose.rotation_quaternion = q
                pose.keyframe_insert("rotation_quaternion", frame=i)
                if par is None:
                    pose.location = local.translation
                    pose.keyframe_insert("location", frame=i)
        track = arm.animation_data.nla_tracks.new()
        track.name = clip
        track.strips.new(clip, 0, action)
        arm.animation_data.action = None
    for o in list(bpy.data.objects):
        if o not in (arm, mesh):
            bpy.data.objects.remove(o, do_unlink=True)
    # Predictable material slots, textures are bound by the game.
    for m in mesh.data.materials:
        part = m.name.split("_")[-1].split(".")[0]
        m.name = part
        m.use_nodes = False
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(
        filepath=f"{OUT}/assets/people/{name}.glb", export_format="GLB", use_selection=True,
        export_animations=True, export_animation_mode="NLA_TRACKS", export_force_sampling=True,
        export_optimize_animation_size=True, export_morph=True, export_morph_normal=False,
        export_morph_animation=False, export_yup=True, export_skins=True, export_materials="EXPORT",
        export_tangents=False, export_def_bones=False)
    textures(base, name, size)
    return name, speeds


def textures(base, name, size):
    folder = f"{base}/Textures"
    files = {f.split("_", 1)[1].rsplit(".", 1)[0]: f for f in os.listdir(folder)}
    for part in ("body", "head"):
        color = Image.open(f"{folder}/{files[part + '_color']}").convert("RGB")
        color.resize((size, size), Image.LANCZOS).save(f"{OUT}/assets/people/{name}_{part}.webp", quality=88, method=6)
        n = np.asarray(Image.open(f"{folder}/{files[part + '_normal']}").convert("RGB").resize((size // 2 if part == "body" and size < 2048 else size, ) * 2, Image.LANCZOS))
        Image.fromarray(n).save(f"{OUT}/assets/people/{name}_{part}_n.webp", quality=90, method=6)
        spec = np.asarray(Image.open(f"{folder}/{files[part + '_specular']}").convert("L").resize((size // 2,) * 2, Image.LANCZOS)).astype(float) / 255
        gloss = (0.22 + 0.5 * np.sqrt(spec)) if part == "head" else (0.12 + 0.55 * spec)
        Image.fromarray((np.clip(gloss, 0, 1) * 255).astype("uint8")).save(f"{OUT}/assets/people/{name}_{part}_g.webp", quality=80, method=6)
    Image.open(f"{folder}/{files['opacity_color']}").convert("RGBA").resize((size // 2,) * 2, Image.LANCZOS).save(
        f"{OUT}/assets/people/{name}_hair.webp", quality=88, method=6)


path = f"{OUT}/data/clips.json"
result = json.load(open(path)) if os.path.exists(path) else {}
for avatar in sys.argv[3:] or PEOPLE:
    name, speeds = convert(avatar)
    result[name] = speeds
    print("OK", name, speeds)
json.dump(result, open(path, "w"), indent=1)
