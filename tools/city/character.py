"""Convert Microsoft Rocketbox avatars and motion capture (MIT) for the browser.

Usage: python character.py <Microsoft-Rocketbox checkout> <dist/city> [clips] [avatar ...]
Sitting down and getting up come from the CMU motion capture database (free to use), trials 13_04 and 13_06
as BVH, expected in <Microsoft-Rocketbox checkout>/../cmu/.
Needs bpy, numpy and pillow.
Avatars become assets/people/<name>.glb (skin and face shapes, no animation) plus WebP textures.
"clips" writes data/clips.bin and data/clips.json: local joint rotations shared by every avatar.
"""
import json, math, os, sys
import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector
from PIL import Image

SRC, OUT, WANT = sys.argv[1], sys.argv[2], sys.argv[3:]
PEOPLE = {
    "Male_Adult_07": ("player", 2048), "Male_Adult_02": ("m02", 1024), "Male_Adult_08": ("m08", 1024),
    "Male_Adult_14": ("m14", 1024), "Male_Adult_17": ("m17", 1024), "Female_Adult_13": ("f13", 1024), "Female_Adult_15": ("f15", 1024),
    "Female_Adult_01": ("f01", 1024), "Female_Adult_07": ("f07", 1024), "Female_Adult_14": ("f14", 1024),
    "Male_Adult_03": ("m03", 1024), "Male_Adult_05": ("m05", 1024), "Male_Adult_13": ("m13", 1024), "Male_Adult_16": ("m16", 1024),
    "Female_Adult_04": ("f04", 1024), "Female_Adult_09": ("f09", 1024), "Female_Adult_17": ("f17", 1024),
}
# name: (folder, file, kind). loop: cyclic gait. idle: long loop. once: one-shot with root motion.
CLIPS = {
    "idle": ("static", "m_idle_neutral_01", "idle"), "idle2": ("static", "m_idle_neutral_02", "idle"),
    "look": ("static", "m_idle_look_around_01", "idle"), "wait": ("static", "m_idle_waiting_01", "idle"),
    "talk": ("static", "m_gestic_talk_neutral_01", "idle"), "sit": ("static", "m_sit_chair_idle_neutral_01", "idle"),
    "stroll": ("xy", "m_walk_stroll_01", "loop"), "walk": ("xy", "m_walk_neutral_02", "loop"),
    "stride": ("xy", "m_walk_fast_01", "loop"), "jog": ("xy", "m_run_slow_01", "loop"), "run": ("xy", "m_run_neutral_02", "loop"),
    "start": ("xy", "m_walk_start", "once"), "stop": ("xy", "m_walk_stop", "once"),
    "runstop": ("xy", "m_run_stop", "once"),
    "turnL": ("xyz", "m_turn_left_90", "once"), "turnR": ("xyz", "m_turn_right_90", "once"),
    "turnL2": ("xyz", "m_turn_left_180", "once"), "turnR2": ("xyz", "m_turn_right_180", "once"),
    "fidle": ("static", "f_idle_neutral_01", "idle"), "fwalk": ("xy", "f_walk_neutral_01", "loop"),
    "ftalk": ("static", "f_gestic_talk_neutral_01", "idle"),
    "talk2": ("static", "m_gestic_talk_relaxed_01", "idle"), "ftalk2": ("static", "f_gestic_talk_excited_01", "idle"),
    "listen": ("static", "m_gestic_listen_accept_01", "idle"), "flisten": ("static", "f_gestic_listen_accept_01", "idle"),
    "laugh": ("static", "m_gestic_laugh_low", "idle"), "flaugh": ("static", "f_gestic_laugh_low", "idle"),
    "phone": ("static", "m_cell_phone_talk_01", "idle"), "text": ("static", "m_cell_phone_textmessage", "idle"), "ftext": ("static", "f_cell_phone_textmessage", "idle"),
    "shrug": ("static", "m_gestic_shrug_01", "act"), "fshrug": ("static", "f_gestic_shrug_01", "act"),
    "wave": ("static", "m_wave_01", "act"), "fwave": ("static", "f_wave_01", "act"),
    "sprint": ("xy", "m_run_fast_01", "loop"), "fjog": ("xy", "f_run_slow_01", "loop"), "frun": ("xy", "f_run_neutral_01", "loop"),
    "fstroll": ("xy", "f_walk_stroll_01", "loop"),
    "sitdown": ("cmu", "13_06", "sit", 412, 482), "standup": ("cmu", "13_04", "sit", 1132, 1190),
    "seat": ("static", "m_sit_chair_idle_relaxed_01", "seat"), "seatlook": ("static", "m_sit_chair_idle_look_around", "seat"),
    "fseat": ("static", "f_sit_chair_idle_neutral_01", "seat"), "fseatlook": ("static", "f_sit_chair_idle_look_around", "seat"),
}
SHAPES = {
    "AK_09_EyeBlinkLeft": "blinkL", "AK_10_EyeBlinkRight": "blinkR", "AK_44_MouthSmileLeft": "smileL",
    "AK_45_MouthSmileRight": "smileR", "AK_03_BrowInnerUp": "browUp", "AK_25_JawOpen": "jaw",
    "AK_29_MouthFunnel": "funnel", "AK_38_MouthPucker": "pucker",
    "AK_19_EyeSquintLeft": "squintL", "AK_20_EyeSquintRight": "squintR",
}
FACE = ("Jaw", "Lip", "Mouth", "Masseter", "Caninus", "lip", "Cheek", "Eye", "Nose", "Tongue")
UP = Quaternion((1, 0, 0), -math.pi / 2)  # Blender Z-up to glTF Y-up


def load(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=path)
    return [o for o in bpy.data.objects if o not in before]


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 30


def open_avatar(avatar):
    objects = load(f"{SRC}/Assets/Avatars/Adults/{avatar}/Export/{avatar}_facial.fbx")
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
    for o in list(bpy.data.objects):
        if o not in (arm, mesh):
            bpy.data.objects.remove(o, do_unlink=True)
    return arm, mesh


def convert(avatar):
    name, size = PEOPLE[avatar]
    reset()
    arm, mesh = open_avatar(avatar)
    for k in list(mesh.data.shape_keys.key_blocks)[1:]:
        if k.name in SHAPES:
            k.name = SHAPES[k.name]
        else:
            mesh.shape_key_remove(k)
    for m in mesh.data.materials:
        m.name = m.name.split("_")[-1].split(".")[0]
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(
        filepath=f"{OUT}/assets/people/{name}.glb", export_format="GLB", use_selection=True, export_animations=False,
        export_morph=True, export_morph_normal=False, export_yup=True, export_skins=True, export_tangents=False)
    textures(f"{SRC}/Assets/Avatars/Adults/{avatar}/Textures", name, size)
    print("OK", name)


def textures(folder, name, size):
    files = {f.split("_", 1)[1].rsplit(".", 1)[0]: f"{folder}/{f}" for f in os.listdir(folder) if "_" in f}
    out = f"{OUT}/assets/people/{name}_"
    for part in ("body", "head"):
        Image.open(files[part + "_color"]).convert("RGB").resize((size,) * 2, Image.LANCZOS).save(f"{out}{part}.webp", quality=88, method=6)
        half = size if name == "player" else size // 2
        Image.open(files[part + "_normal"]).convert("RGB").resize((half,) * 2, Image.LANCZOS).save(f"{out}{part}_n.webp", quality=88, method=6)
        spec = np.asarray(Image.open(files[part + "_specular"]).convert("L").resize((size // 2,) * 2, Image.LANCZOS)).astype(float) / 255
        gloss = (0.3 + 0.42 * np.sqrt(spec)) if part == "head" else (0.1 + 0.5 * spec)
        Image.fromarray((np.clip(gloss, 0, 1) * 255).astype("uint8")).save(f"{out}{part}_g.webp", quality=80, method=6)
    if "opacity_color" in files:
        Image.open(files["opacity_color"]).convert("RGBA").resize((size // 2,) * 2, Image.LANCZOS).save(f"{out}hair.webp", quality=88, method=6)


# CMU skeleton joint for every Biped bone, and the pair of joints that gives a limb its rest direction.
CMU = {"Bip01 Pelvis": "Hips", "Bip01 Spine": "LowerBack", "Bip01 Spine1": "Spine", "Bip01 Spine2": "Spine1", "Bip01 Neck": "Neck", "Bip01 Head": "Head"}
LIMB = {}
for side, full in (("L", "Left"), ("R", "Right")):
    CMU |= {f"Bip01 {side} {a}": full + b for a, b in (("Clavicle", "Shoulder"), ("UpperArm", "Arm"), ("Forearm", "ForeArm"), ("Hand", "Hand"), ("Thigh", "UpLeg"), ("Calf", "Leg"), ("Foot", "Foot"), ("Toe0", "ToeBase"))}
    LIMB |= {f"Bip01 {side} UpperArm": f"Bip01 {side} Forearm", f"Bip01 {side} Forearm": f"Bip01 {side} Hand", f"Bip01 {side} Thigh": f"Bip01 {side} Calf", f"Bip01 {side} Calf": f"Bip01 {side} Foot"}


def cmu_rows(file, first, last, bones, parent, rest, hip_height):
    """World rotations of our bones for a CMU trial, by carrying over each joint's change from its rest pose."""
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import bvh
    names, _, off, _, W, P = bvh.solve(f"{SRC}/../cmu/{file}.bvh", 4)
    C = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], float)  # Y-up to Blender's Z-up, both facing the viewer
    at = names.index
    fix = {}
    for bone, joint in CMU.items():
        m = rest[bone].to_quaternion()
        if bone in LIMB:
            a = (rest[LIMB[bone]].translation - rest[bone].translation).normalized()
            b = Vector(C @ off[at(CMU[LIMB[bone]])]).normalized()
            m = a.rotation_difference(b) @ m
        fix[bone] = m
    hands = {b: rest[parent[b]].to_quaternion().inverted() @ rest[b].to_quaternion() for b in bones if b not in CMU}
    leg = np.linalg.norm(off[at("LeftLeg")]) + np.linalg.norm(off[at("LeftFoot")])
    ours = (rest["Bip01 L Calf"].translation - rest["Bip01 L Thigh"].translation).length + (rest["Bip01 L Foot"].translation - rest["Bip01 L Calf"].translation).length
    k = ours / leg
    stand = np.median(P[10:30, at("Hips"), 1])
    rows, pel = [], []
    for f in range(first, last + 1):
        row = {}
        for bone in bones:
            if bone in CMU:
                row[bone] = Matrix((C @ W[f, at(CMU[bone])] @ C.T).tolist()).to_quaternion() @ fix[bone]
            else:
                row[bone] = row[parent[bone]] @ hands[bone]
        # The stool in the recording is lower than a park bench: take away a third of the forward bend.
        v = C @ (P[f, at("Neck")] - P[f, at("Hips")])
        across = Vector((0, 0, 1)).cross(Vector(v))
        if across.length > 1e-3:
            angle = Vector((0, 0, 1)).angle(Vector(v))
            for bone in bones:
                if not any(w in bone for w in ("Thigh", "Calf", "Foot", "Toe")):
                    share = 0.18 if bone == "Bip01 Pelvis" else 0.5 if "Head" in bone else 0.36
                    row[bone] = Quaternion(across.normalized(), -angle * share) @ row[bone]
        p = C @ P[f, at("Hips")] * k
        p[2] = hip_height + (P[f, at("Hips"), 1] - stand) * k
        rows.append(row)
        pel.append(Vector(p))
    return rows, pel


def heading(q):
    """Yaw of the body from the pelvis side axis: in Biped rigs local Z points to the character's left."""
    s = q @ Vector((0, 0, 1))
    return math.atan2(s.y, s.x)


def capture():
    reset()
    arm, _ = open_avatar("Male_Adult_07")
    bones = [b.name for b in arm.data.bones if not any(s in b.name for s in FACE)]
    parent = {b.name: b.parent.name if b.parent else None for b in arm.data.bones}
    rest = {b.name: b.matrix_local.copy() for b in arm.data.bones}
    offset = {b: (rest[parent[b]].inverted() @ rest[b]).translation if parent[b] else None for b in rest}
    hip_height = rest["Bip01 Pelvis"].translation.z
    info, blob = {"bones": bones, "fps": 30, "hip": hip_height, "clips": {}}, []
    cursor = 0
    for clip, (folder, file, kind, *cut) in CLIPS.items():
        if folder == "cmu":
            rows, pel = cmu_rows(file, *cut, bones, parent, rest, hip_height)
            src_hip = hip_height
        else:
            objects = load(f"{SRC}/Assets/Animations/all_animations_max_motextr_{folder}/{file}.max.fbx")
            src = next(o for o in objects if o.type == "ARMATURE")
            a, b = (int(v) for v in src.animation_data.action.frame_range)
            b = min(b, a + (330 if clip in ("idle", "idle2", "wait", "talk", "sit", "fidle", "ftalk") else 260))
            rows, pel = [], []
            for f in range(a, b + 1):
                bpy.context.scene.frame_set(f)
                w = src.matrix_world
                rows.append({n: (w @ src.pose.bones[n].matrix).to_quaternion() for n in bones})
                pel.append((w @ src.pose.bones["Bip01 Pelvis"].matrix).translation.copy())
            src_hip = hip_height if kind == "seat" else max(p.z for p in pel)
            for o in objects:
                bpy.data.objects.remove(o, do_unlink=True)
        n, P = len(rows), np.array([tuple(p) for p in pel])
        yaw = np.unwrap([heading(r["Bip01 Pelvis"]) for r in rows])
        if kind == "loop":
            d = P[-1] - P[0]
            face = math.atan2(d[1], d[0]) + math.pi / 2  # rotate travel onto -Y (forward)
        else:
            face = yaw[-3:].mean() if clip == "standup" else yaw[: 3].mean()  # facing -Y has the left side along +X
        turn = np.zeros(n)
        if clip.startswith("turn"):
            raw = yaw - yaw[0]
            k = np.exp(-np.linspace(-2, 2, 9) ** 2)
            turn = np.convolve(np.pad(raw, 4, mode="edge"), k / k.sum(), mode="valid")
        spin = [Quaternion((0, 0, 1), -face - t) for t in turn]
        c, s = math.cos(-face), math.sin(-face)
        rel = (P - P[0]) @ np.array([[c, s, 0], [-s, c, 0], [0, 0, 1]])
        travel = -rel[:, 1] if kind != "idle" else np.zeros(n)
        if kind == "loop":
            line = np.linspace(0, 1, n)
            rel[:, 0] -= line * rel[-1, 0]
            rel[:, 1] -= line * rel[-1, 1]
            rel[:, :2] -= rel[:-1, :2].mean(0)
        elif kind in ("idle", "seat"):
            rel[:, :2] -= rel[:, :2].mean(0)
        elif kind == "act":
            pass
        elif kind == "sit":  # measured from where the person stands
            rel[:, :2] -= rel[-1 if clip == "standup" else 0, :2]
        else:
            rel[:, 1] = 0
            rel[:, 0] *= 0.3
        scale = hip_height / src_hip
        local, pos = np.zeros((n, len(bones), 4)), np.zeros((n, 3))
        feet = np.zeros((n, 4, 3))
        for i, row in enumerate(rows):
            world, where = {}, {}
            for j, bone in enumerate(bones):
                q = spin[i] @ row[bone]
                p = parent[bone]
                world[bone] = q
                if p is None:
                    v = UP @ q
                    at = Vector((rel[i, 0] * scale, rel[i, 1] * scale, P[i, 2] * scale))
                    where[bone] = at
                    pos[i] = tuple(UP @ at)
                else:
                    v = world[p].inverted() @ q
                    where[bone] = where[p] + world[p] @ offset[bone]
                local[i, j] = (v.x, v.y, v.z, v.w)
            for k, bone in enumerate(("Bip01 L Foot", "Bip01 L Toe0", "Bip01 R Foot", "Bip01 R Toe0")):
                feet[i, k] = where[bone]
        m = n
        if kind == "loop":
            # Last frame repeats the first. Start every gait at left heel strike.
            m = n - 1
            shift = int(np.argmin(feet[:m, 0, 1]))
            order = (np.arange(m) + shift) % m
            local, pos, feet = local[order], pos[order], feet[order]
        elif kind in ("idle", "seat"):
            tail = min(20, n // 4)
            m = n - tail
            for i in range(tail):  # blend the tail into the head so the loop has no jump
                w = i / tail
                a, bq = local[i], local[m + i]
                sign = np.sign((a * bq).sum(1, keepdims=True))
                q = a * w + bq * sign * (1 - w)
                local[i] = q / np.linalg.norm(q, axis=1, keepdims=True)
                pos[i] = pos[i] * w + pos[m + i] * (1 - w)
            local, pos, feet = local[:m], pos[:m], feet[:m]
        for i in range(1, m):
            flip = (local[i] * local[i - 1]).sum(1) < 0
            local[i][flip] *= -1
        # Ground speed is how fast the supporting foot moves back under the body.
        speed = 0
        if kind == "loop":
            v = np.diff(np.vstack([feet, feet[:1]]), axis=0)[:, :, 1] * 30
            low = np.minimum(feet[:, 1, 2], feet[:, 0, 2] - 0.07), np.minimum(feet[:, 3, 2], feet[:, 2, 2] - 0.07)
            stance = [np.where(l < l.min() + 0.02)[0] for l in low]
            speed = float(np.median(np.concatenate([v[stance[0], 1], v[stance[1], 3]])))
        entry = {"start": cursor, "frames": m, "kind": {"seat": "idle", "act": "once", "sit": "once"}.get(kind, kind), "speed": round(speed, 3), "low": round(float(feet[:, :, 2].min()), 4)}
        if kind in ("sit", "seat"):
            entry["hips"] = [[round(float(v), 3) for v in pos[i]] for i in (0, m - 1)]
        if kind == "once":
            entry["travel"] = [round(float(t) * scale, 3) for t in travel]
            entry["turn"] = [round(float(t), 4) for t in turn]
        info["clips"][clip] = entry
        data = np.concatenate([local.reshape(m, -1), pos / 2], axis=1)
        blob.append(np.clip(np.round(data * 32767), -32767, 32767).astype("<i2"))
        cursor += m
        print("CLIP", clip, {k: v for k, v in entry.items() if k not in ("travel", "turn")}, entry.get("travel", [0])[-1], entry.get("turn", [0])[-1])
    np.concatenate(blob).tofile(f"{OUT}/data/clips.bin")
    json.dump(info, open(f"{OUT}/data/clips.json", "w"), separators=(",", ":"))


if not WANT or "clips" in WANT:
    capture()
for avatar in [w for w in WANT if w != "clips"] or (PEOPLE if not WANT else []):
    convert(avatar)
