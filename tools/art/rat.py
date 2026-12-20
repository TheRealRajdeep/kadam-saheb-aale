"""Rig the CC0 street rat: spine, head, five tail bones and four legs with analytic weights → .art/work/rat.glb
The game drives the bones so each stance foot stays fixed on the floor."""
import sys

sys.path.insert(0, __file__.rsplit("rat.py", 1)[0])
from lib import *  # noqa: E402,F403

SCALE = 2.5
reset()
rat = ph("street_rat", scale=SCALE)[0]
decimate([rat], 7200)
rat.name = "rat"
me = rat.data
me.shade_smooth()
co = np.array([v.co[:] for v in me.vertices]) / SCALE
X, Y, Z = co[:, 0], co[:, 2], -co[:, 1]  # game axes, nose toward +Z

# Locate the paws from the mesh itself.
feet = {}
for side, s in (("L", 1), ("R", -1)):
    for end, zr in (("F", (0.005, 0.034)), ("H", (-0.034, 0.002))):
        m = (Y < 0.004) & (X * s > 0.003) & (Z > zr[0]) & (Z < zr[1])
        feet[f"leg{end}{side}"] = (float(X[m].mean()), float(Z[m].mean()))
print("feet", {k: (round(a, 4), round(b, 4)) for k, (a, b) in feet.items()})


def smooth(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


W = {}
tail_z = np.linspace(-0.036, -0.107, 6)
rest = np.ones(len(co))
for name, (fx, fz) in feet.items():
    near = np.exp(-(((X - fx) / 0.0085) ** 2 + ((Z - fz + (0.002 if "H" in name else 0)) / 0.0125) ** 2) ** 2)
    w = near * (1 - smooth(0.006, 0.0165, Y)) * (np.sign(X) == np.sign(fx))
    W[name] = w
    rest -= w
rest = np.clip(rest, 0, 1)
head = smooth(0.012, 0.024, Z) * rest
tail = (1 - smooth(-0.044, -0.032, Z)) * rest
seg = np.clip((tail_z[0] - Z) / (tail_z[0] - tail_z[1]) - 0.5, 0, 4)
for i in range(5):
    W[f"tail{i + 1}"] = tail * np.clip(1 - np.abs(seg - i), 0, 1)
W["head"], W["body"] = head, np.clip(rest - head - tail, 0, 1)
total = sum(W.values())

arm = bpy.data.armatures.new("rig")
rig = bpy.data.objects.new("ratRig", arm)
bpy.context.scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode="EDIT")


def bone(name, a, b, parent=None):
    e = arm.edit_bones.new(name)
    e.head, e.tail = g2b([c * SCALE for c in a]), g2b([c * SCALE for c in b])
    e.parent = arm.edit_bones[parent] if parent else None


bone("body", (0, 0.018, -0.030), (0, 0.020, 0.014))
bone("head", (0, 0.020, 0.016), (0, 0.016, 0.040), "body")
for i in range(5):
    y0, y1 = 0.010 * (1 - i / 5) + 0.002, 0.010 * (1 - (i + 1) / 5) + 0.002
    bone(f"tail{i + 1}", (0, y0, tail_z[i]), (0, y1, tail_z[i + 1]), f"tail{i}" if i else "body")
for name, (fx, fz) in feet.items():
    bone(name, (fx * 0.8, 0.0155, fz), (fx, 0.001, fz), "body")
bpy.ops.object.mode_set(mode="OBJECT")
for name, w in W.items():
    vg = rat.vertex_groups.new(name=name)
    for i, v in enumerate(w / total):
        if v > 0.004:
            vg.add([i], float(v), "REPLACE")
rat.parent = rig
rat.modifiers.new("arm", "ARMATURE").object = rig
bpy.ops.export_scene.gltf(filepath=str(WORK / "rat.glb"), export_format="GLB", export_animations=False, export_skins=True, export_yup=True,
                          export_cameras=False, export_lights=False)
print("rat ok")
