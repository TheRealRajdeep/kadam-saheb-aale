"""Bake a venue's static light and export it. Usage: bake.py dhaba|cafe [samples] [size]

Large surfaces get a lightmap (UV2). Dense small props get light per vertex. Both store irradiance / pi as
sqrt(value / RANGE), so the game decodes them the same way. Movable parts and evidence are never in this scene,
which is what stops a compliant case from keeping a clue's shadow."""
import math
import sys
import time

sys.path.insert(0, __file__.rsplit("bake.py", 1)[0])
from lib import *  # noqa: E402,F403

RANGE = 8.0
UNLIT = ("LED", "Opal lamp", "Rose lamp", "Fridge glow", "Tube glow")
GLASS = ("Glass", "Water", "Clear plastic", "CashRegister_01_glass")


def names(o):
    return [base(m.name) for m in o.data.materials if m]


def tri_count(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)


def classify(o):
    if any(n in UNLIT for n in names(o)):
        return "GLOW"
    if any(n in GLASS for n in names(o)):
        return "GLASS"
    area = sum(p.area for p in o.data.polygons)
    return "VC" if math.sqrt(area / max(1, tri_count(o))) < 0.028 else "LM"


def drop_hidden():
    """Faces nobody can ever see only waste lightmap space: undersides at floor level and the tops of the shell."""
    for o in [o for o in bpy.data.objects if o.type == "MESH"]:
        kill = []
        for p in o.data.polygons:
            c, n = p.center, p.normal
            if (n.z < -0.9 and c.z < 0.012) or (n.z > 0.9 and c.z > 3.45) or c.z < -0.05:
                kill.append(p.index)
            elif abs(n.x) > 0.9 and abs(c.x) > 3.25 and n.x * c.x > 0:
                kill.append(p.index)
            elif n.y > 0.9 and c.y > 5.92:
                kill.append(p.index)
        if kill:
            bm = bmesh.new()
            bm.from_mesh(o.data)
            bm.faces.ensure_lookup_table()
            bmesh.ops.delete(bm, geom=[bm.faces[i] for i in kill], context="FACES")
            bm.to_mesh(o.data)
            bm.free()


def join(objs, name):
    for o in objs:
        layers = o.data.uv_layers
        while len(layers) > 1:
            layers.remove(layers[-1])
        if not layers:
            layers.new(name="UVMap")
        layers[0].name = "UVMap"
        for a in list(o.data.color_attributes):
            o.data.color_attributes.remove(a)
    if len(objs) > 1:
        with bpy.context.temp_override(active_object=objs[0], object=objs[0], selected_objects=objs, selected_editable_objects=objs):
            bpy.ops.object.join()
    objs[0].name = name
    return objs[0]


def select(objs):
    for o in bpy.data.objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]


def prepare(venue):
    bpy.ops.wm.open_mainfile(filepath=str(WORK / f"{venue}.blend"))
    drop_hidden()
    sets = defaultdict(list)
    for o in [o for o in bpy.data.objects if o.type == "MESH"]:
        if not o.data.polygons:
            bpy.data.objects.remove(o)
            continue
        sets[(o["zone"], classify(o))].append(o)
    out = {f"{z}_{k}": join(objs, f"{z}_{k}") for (z, k), objs in sets.items()}
    for n, o in sorted(out.items()):
        print(f"  {n}: {tri_count(o)} tris, {len(o.data.materials)} materials", flush=True)
    lm = [o for n, o in out.items() if n.endswith("_LM")]
    for o in lm:
        o.data.uv_layers.new(name="Light")
        o.data.uv_layers.active = o.data.uv_layers["Light"]
    select(lm)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.0012, area_weight=0.0, correct_aspect=False, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    for n, o in out.items():
        if n.endswith("_VC"):
            a = o.data.color_attributes.new("Light", "FLOAT_COLOR", "CORNER")
            o.data.color_attributes.active_color = a
        if n.endswith("_LM"):
            o.data.uv_layers["UVMap"].active_render = True
    bpy.ops.wm.save_as_mainfile(filepath=str(WORK / f"{venue}-joined.blend"), compress=False)


def bake(venue, samples, size):
    bpy.ops.wm.open_mainfile(filepath=str(WORK / f"{venue}-joined.blend"))
    shrink_images(128)
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.samples, sc.cycles.max_bounces, sc.cycles.diffuse_bounces = samples, 6, 4
    sc.cycles.caustics_reflective = sc.cycles.caustics_refractive = False
    sc.cycles.sample_clamp_indirect = 4
    sc.render.threads_mode = "AUTO"
    img = bpy.data.images.new("lightmap", size, size, float_buffer=True, alpha=True)
    img.generated_color = (0, 0, 0, 0)
    for m in bpy.data.materials:
        if not m.use_nodes:
            continue
        nt = m.node_tree
        for b in (n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"):
            # Metals have no diffuse pass. Bake the light arriving at them as if they were matte.
            for link_ in list(b.inputs["Metallic"].links):
                nt.links.remove(link_)
            b.inputs["Metallic"].default_value = 0
            for link_ in list(b.inputs["Normal"].links):
                nt.links.remove(link_)
        n = nt.nodes.new("ShaderNodeTexImage")
        n.image = img
        nt.nodes.active = n
    for o in bpy.data.objects:
        if o.type == "MESH" and o.name.endswith(("_GLOW", "_GLASS")):
            o.visible_shadow = False
    common = dict(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"}, use_clear=False)
    lm = [o for o in bpy.data.objects if o.name.endswith("_LM")]
    for o in lm:
        o.data.uv_layers.active = o.data.uv_layers["Light"]
    t = time.time()
    select(lm)
    bpy.ops.object.bake(margin=6, target="IMAGE_TEXTURES", **common)
    print(f"  lightmap {time.time() - t:.0f}s", flush=True)
    px = np.empty(size * size * 4, np.float32)
    img.pixels.foreach_get(px)
    np.save(WORK / f"{venue}-lightmap.npy", px.reshape(size, size, 4)[..., :3].astype(np.float32))
    for o in [o for o in bpy.data.objects if o.name.endswith("_VC")]:
        t = time.time()
        select([o])
        bpy.ops.object.bake(target="VERTEX_COLORS", **common)
        c = np.empty(len(o.data.loops) * 4, np.float32)
        o.data.color_attributes["Light"].data.foreach_get("color", c)
        np.save(WORK / f"{venue}-{o.name}.npy", c.reshape(-1, 4)[:, :3])
        print(f"  {o.name} {time.time() - t:.0f}s", flush=True)


def smooth_vertices(o, light):
    """Average corner samples that share a position and normal, so export does not split every triangle."""
    me = o.data
    n = len(me.loops)
    vi = np.empty(n, np.int64)
    me.loops.foreach_get("vertex_index", vi)
    nr = np.empty(n * 3, np.float32)
    me.corner_normals.foreach_get("vector", nr)
    co = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get("co", co)
    key = np.hstack([np.round(co.reshape(-1, 3)[vi] * 2000), np.round(nr.reshape(-1, 3) * 6)]).astype(np.int64)
    _, inv = np.unique(key, axis=0, return_inverse=True)
    inv = inv.ravel()
    cnt = np.bincount(inv)
    return np.stack([np.bincount(inv, light[:, k]) / cnt for k in range(3)], 1)[inv]


def encode(x):
    return np.sqrt(np.clip(x / RANGE, 0, 1))


def export(venue):
    from scipy import ndimage
    lm = np.load(WORK / f"{venue}-lightmap.npy")
    covered = lm.sum(2) > 0
    # Remove fireflies, then a light edge-preserving pass over residual noise.
    med = np.stack([ndimage.median_filter(lm[..., k], 3) for k in range(3)], 2)
    lm = np.where((lm > med * 1.25 + 0.01) | (lm < med * 0.75 - 0.01), med, lm)
    log = np.log1p(lm * 8)
    acc, wsum = np.zeros_like(log), np.zeros(log.shape[:2] + (1,))
    for dy in range(-2, 3):
        for dx in range(-2, 3):
            s, c = np.roll(log, (dy, dx), (0, 1)), np.roll(covered, (dy, dx), (0, 1))
            w = np.exp(-(dx * dx + dy * dy) / 4.0 - ((s - log) ** 2).sum(2) / 0.012) * c
            acc += s * w[..., None]
            wsum += w[..., None]
    lm = np.where(wsum > 0, np.expm1(acc / np.maximum(wsum, 1e-6)) / 8, lm)
    idx = ndimage.distance_transform_edt(~covered, return_distances=False, return_indices=True)
    lm = lm[idx[0], idx[1]]
    print(f"  lightmap median {np.median(lm[covered]):.3f} p99 {np.percentile(lm[covered], 99):.2f} filled {covered.mean():.0%}")
    from PIL import Image
    Image.fromarray((np.flipud(encode(lm)) * 255 + 0.5).astype(np.uint8)).save(WORK / f"{venue}-lightmap.png")

    bpy.ops.wm.open_mainfile(filepath=str(WORK / f"{venue}-joined.blend"))
    for o in [o for o in bpy.data.objects if o.type == "MESH"]:
        if o.name.endswith("_VC"):
            c = smooth_vertices(o, np.load(WORK / f"{venue}-{o.name}.npy"))
            rgba = np.hstack([encode(c), np.ones((len(c), 1))]).astype(np.float32)
            o.data.color_attributes["Light"].data.foreach_set("color", rgba.ravel())
    for o in list(bpy.data.objects):
        if o.type != "MESH":
            bpy.data.objects.remove(o)
    bpy.ops.export_scene.gltf(filepath=str(WORK / f"{venue}.glb"), export_format="GLB", export_yup=True, export_apply=False, export_lights=False,
                              export_cameras=False, export_animations=False, export_vertex_color="ACTIVE", export_all_vertex_colors=False,
                              export_active_vertex_color_when_no_material=True, export_image_format="AUTO", export_texcoords=True, export_normals=True)
    print("  exported", (WORK / f"{venue}.glb").stat().st_size // 1024, "KB")


if __name__ == "__main__":
    venue = sys.argv[1]
    samples = int(sys.argv[2]) if len(sys.argv) > 2 else 96
    size = int(sys.argv[3]) if len(sys.argv) > 3 else 2048
    steps = sys.argv[4] if len(sys.argv) > 4 else "pbe"
    if "p" in steps:
        prepare(venue)
    if "b" in steps:
        bake(venue, samples, size)
    if "e" in steps:
        export(venue)
    print("done")
