"""Blender helpers. All public coordinates are game space: metres, Y up, front faces +Z."""
import json, logging, math, pathlib, re
from collections import defaultdict

import bpy  # must come first: it registers bmesh and mathutils
import bmesh
import numpy as np
from mathutils import Matrix, Vector

logging.disable(logging.INFO)
ROOT = pathlib.Path(__file__).resolve().parents[2]
PACK = ROOT / "On-the-Record"
PH = ROOT / ".art" / "ph"
WORK = ROOT / ".art" / "work"
WORK.mkdir(parents=True, exist_ok=True)


def g2b(p):
    return Vector((p[0], -p[2], p[1]))


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def layout(venue):
    return json.loads((ROOT / "src/venues" / venue / "layout.json").read_text(encoding="utf-8"))


def base(name):
    return re.sub(r"\.\d{3}$", "", name)


def dedupe_materials():
    first = {}
    for m in sorted(bpy.data.materials, key=lambda m: m.name):
        first.setdefault(base(m.name), m)
    for me in bpy.data.meshes:
        for i, m in enumerate(me.materials):
            if m and first[base(m.name)] is not m:
                me.materials[i] = first[base(m.name)]
    for m in list(bpy.data.materials):
        if m.users == 0:
            bpy.data.materials.remove(m)
    bpy.data.orphans_purge(do_recursive=True)


def mat(name):
    for m in bpy.data.materials:
        if base(m.name) == name:
            return m
    raise KeyError(name)


def load(path, pos=(0, 0, 0), yaw=0.0, scale=1.0, name=None, only=None):
    """Import a glTF. Returns mesh objects with transforms baked into game placement."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    new = [o for o in bpy.data.objects if o not in before]
    bpy.context.view_layer.update()
    m = Matrix.Translation(g2b(pos)) @ Matrix.Rotation(yaw, 4, "Z") @ Matrix.Scale(scale, 4)
    meshes = []
    for o in new:
        if o.type == "MESH" and (only is None or base(o.name) in only):
            w = o.matrix_world.copy()
            o.parent = None
            if o.data.users > 1:
                o.data = o.data.copy()
            o.matrix_world = m @ w
            meshes.append(o)
    for o in new:
        if o not in meshes:
            bpy.data.objects.remove(o)
    apply(meshes)
    if name:
        for o in meshes:
            o.name = f"{name}:{base(o.name)}"
    dedupe_materials()
    return meshes


def ph(slug, pos=(0, 0, 0), yaw=0.0, scale=1.0, only=None, name=None):
    return load(PH / slug / f"{slug}.gltf", pos, yaw, scale, name or slug, only)


def pack(rel, pos=(0, 0, 0), yaw=0.0, scale=1.0, name=None):
    return load(PACK / rel, pos, yaw, scale, name)


def apply(objs):
    for o in objs:
        flip = o.matrix_world.determinant() < 0
        o.data.transform(o.matrix_world)
        if flip:
            o.data.flip_normals()
        o.matrix_world = Matrix()


def move(objs, offset):
    for o in objs:
        o.data.transform(Matrix.Translation(g2b(offset)))


def islands(me):
    """Connected pieces after welding split glTF vertices. Yields (lo, hi, vertex ids) in game space."""
    n = len(me.vertices)
    co = np.empty(n * 3, dtype=np.float32)
    me.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3)
    parent = list(range(n))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    seen = {}
    for i, k in enumerate(map(tuple, np.round(co, 4))):
        if k in seen:
            parent[find(i)] = find(seen[k])
        else:
            seen[k] = i
    for e in me.edges:
        parent[find(e.vertices[0])] = find(e.vertices[1])
    groups = defaultdict(list)
    for i in range(n):
        groups[find(i)].append(i)
    for ids in groups.values():
        p = co[ids]
        lo, hi = p.min(0), p.max(0)
        yield (lo[0], lo[2], -hi[1]), (hi[0], hi[2], -lo[1]), ids


def cut(obj, pred):
    """Delete every connected piece whose bounds satisfy pred(lo, hi)."""
    kill = set()
    for lo, hi, ids in islands(obj.data):
        if pred(lo, hi):
            kill.update(ids)
    if not kill:
        return 0
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.verts[i] for i in kill], context="VERTS")
    bm.to_mesh(obj.data)
    bm.free()
    return len(kill)


def inside(x=(-99, 99), y=(-99, 99), z=(-99, 99)):
    """Predicate: the piece lies completely inside this box."""
    return lambda lo, hi: all(r[0] <= lo[i] and hi[i] <= r[1] for i, r in enumerate((x, y, z)))


def bounds(objs):
    """Read vertices directly: Object.bound_box stays stale until the next depsgraph update."""
    parts = []
    for o in objs:
        co = np.empty(len(o.data.vertices) * 3, np.float32)
        o.data.vertices.foreach_get("co", co)
        parts.append(co.reshape(-1, 3))
    p = np.vstack(parts)
    lo, hi = p.min(0), p.max(0)
    return (float(lo[0]), float(lo[2]), float(-hi[1])), (float(hi[0]), float(hi[2]), float(-lo[1]))


def remove(objs):
    for o in list(objs):
        bpy.data.objects.remove(o)


def link(name, bm, material, smooth=True):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for m in material if isinstance(material, (list, tuple)) else [material]:
        me.materials.append(m)
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    if smooth:
        me.shade_smooth()
        me.set_sharp_from_angle(angle=math.radians(40))
    return o


def cube_uv(bm, scale):
    """World-size box projection: `scale` metres per texture repeat."""
    uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        n = f.normal
        a = max(range(3), key=lambda i: abs(n[i]))
        for l in f.loops:
            c = l.vert.co
            u, v = ((c.y, c.z), (c.x, c.z), (c.x, c.y))[a]
            l[uv].uv = (u / scale, v / scale)


def box(name, lo, hi, material, bevel=0.006, uv=1.0, segments=2):
    """Bevelled box from game-space corners."""
    a, b = g2b(lo), g2b(hi)
    lo_, hi_ = Vector(map(min, a, b)), Vector(map(max, a, b))
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co = Vector((lo_[i] + (v.co[i] + 0.5) * (hi_[i] - lo_[i]) for i in range(3)))
    if bevel:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(bevel, 0.45 * min(hi_ - lo_)), segments=segments,
                        profile=0.5, affect="EDGES")
    bm.normal_update()
    cube_uv(bm, uv)
    return link(name, bm, material)


def lathe(name, profile, material, pos=(0, 0, 0), steps=40, uv=0.5, cap=False):
    """Revolve [(radius, height), ...] about the vertical axis."""
    bm = bmesh.new()
    rings = []
    for r, h in profile:
        if r <= 1e-6:
            rings.append([bm.verts.new((0, 0, h))])
        else:
            rings.append([bm.verts.new((r * math.cos(2 * math.pi * i / steps), r * math.sin(2 * math.pi * i / steps), h)) for i in range(steps)])
    layer = bm.loops.layers.uv.verify()
    dist = [0.0]
    for (r0, h0), (r1, h1) in zip(profile, profile[1:]):
        dist.append(dist[-1] + math.hypot(r1 - r0, h1 - h0))
    rmax = max(r for r, _ in profile)
    for k in range(len(rings) - 1):
        a, b = rings[k], rings[k + 1]
        for i in range(steps):
            j = (i + 1) % steps
            quad = [a[i % len(a)], a[j % len(a)], b[j % len(b)], b[i % len(b)]]
            verts = list(dict.fromkeys(quad))
            if len(verts) < 3:
                continue
            f = bm.faces.new(verts)
            us = {0: i, 1: i + 1, 2: i + 1, 3: i}
            for l in f.loops:
                q = quad.index(l.vert)
                l[layer].uv = (us[q] / steps * 2 * math.pi * rmax / uv, dist[k if q < 2 else k + 1] / uv)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = link(name, bm, material)
    o.data.transform(Matrix.Translation(g2b(pos)))
    return o


def tube(name, points, radius, material, steps=12, uv=0.2):
    """Round bar through game-space points."""
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions, cu.bevel_depth, cu.bevel_resolution, cu.use_fill_caps = "3D", radius, max(1, steps // 4), True
    sp = cu.splines.new("POLY")
    sp.points.add(len(points) - 1)
    for p, q in zip(sp.points, points):
        p.co = (*g2b(q), 1)
    tmp = bpy.data.objects.new(name, cu)
    bpy.context.scene.collection.objects.link(tmp)
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(tmp)
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.normal_update()
    cube_uv(bm, uv)
    return link(name, bm, material)


def quad(name, center, size, yaw, material, pitch=0.0):
    """Single textured rectangle facing +Z at yaw 0. UV fills the image."""
    w, h = size[0] / 2, size[1] / 2
    bm = bmesh.new()
    vs = [bm.verts.new(c) for c in ((-w, 0, -h), (w, 0, -h), (w, 0, h), (-w, 0, h))]
    f = bm.faces.new(vs)
    layer = bm.loops.layers.uv.verify()
    for l, t in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
        l[layer].uv = t
    o = link(name, bm, material, smooth=False)
    o.data.transform(Matrix.Translation(g2b(center)) @ Matrix.Rotation(yaw, 4, "Z") @ Matrix.Rotation(pitch, 4, "X"))
    return o


def rotate(objs, yaw=0.0, pitch=0.0, roll=0.0, pivot=(0, 0, 0)):
    """yaw about Y, pitch about X, roll about Z, in game axes."""
    p = g2b(pivot)
    m = (Matrix.Translation(p) @ Matrix.Rotation(yaw, 4, "Z") @ Matrix.Rotation(pitch, 4, "X")
         @ Matrix.Rotation(-roll, 4, "Y") @ Matrix.Translation(-p))
    for o in objs:
        o.data.transform(m)


def decimate(objs, target):
    """Collapse each mesh toward `target` triangles."""
    for o in objs:
        tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
        if tris <= target * 1.15:
            continue
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        bm.to_mesh(o.data)
        bm.free()
        mod = o.modifiers.new("d", "DECIMATE")
        mod.ratio = target / tris
        bake_modifiers(o)


def bake_modifiers(o):
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()), preserve_all_data_layers=True,
                                         depsgraph=bpy.context.evaluated_depsgraph_get())
    o.modifiers.clear()
    o.data = me


def image_from_array(name, rgba, colorspace="sRGB"):
    """rgba: HxWx3/4 float in 0..1, row 0 at the top."""
    h, w = rgba.shape[:2]
    if rgba.shape[2] == 3:
        rgba = np.dstack([rgba, np.ones((h, w))])
    img = bpy.data.images.new(name, w, h, alpha=True)
    img.colorspace_settings.name = colorspace
    img.pixels.foreach_set(np.flipud(rgba).astype(np.float32).ravel())
    img.file_format = "PNG"
    img.pack()
    return img


def pbr(name, color=(0.8, 0.8, 0.8), rough=0.5, metal=0.0, color_img=None, rough_img=None, normal_img=None,
        normal_strength=1.0, emit=None, emit_strength=0.0, alpha=1.0):
    m = bpy.data.materials.new(name)
    m.use_fake_user = True  # survives dedupe_materials() until something uses it
    m.use_nodes = True
    nt = m.node_tree
    b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Alpha"].default_value = alpha
    if alpha < 1:
        m.surface_render_method = "BLENDED"
    if emit:
        b.inputs["Emission Color"].default_value = (*emit, 1)
        b.inputs["Emission Strength"].default_value = emit_strength
    if color_img:
        n = nt.nodes.new("ShaderNodeTexImage")
        n.image = color_img
        nt.links.new(n.outputs["Color"], b.inputs["Base Color"])
    if rough_img:
        n = nt.nodes.new("ShaderNodeTexImage")
        n.image = rough_img
        s = nt.nodes.new("ShaderNodeSeparateColor")
        nt.links.new(n.outputs["Color"], s.inputs["Color"])
        nt.links.new(s.outputs["Green"], b.inputs["Roughness"])
    if normal_img:
        n = nt.nodes.new("ShaderNodeTexImage")
        n.image = normal_img
        k = nt.nodes.new("ShaderNodeNormalMap")
        k.inputs["Strength"].default_value = normal_strength
        nt.links.new(n.outputs["Color"], k.inputs["Color"])
        nt.links.new(k.outputs["Normal"], b.inputs["Normal"])
    return m


def noise(n, cells, seed=0, octaves=4, gain=0.5):
    """Tileable value noise in 0..1."""
    rng = np.random.default_rng(seed)
    out, amp, total = np.zeros((n, n)), 1.0, 0.0
    for _ in range(octaves):
        if cells > n:
            break
        g = rng.random((cells, cells))
        t = np.arange(n) * cells / n
        i = t.astype(int)
        f = t - i
        f = f * f * (3 - 2 * f)
        j = (i + 1) % cells
        a = g[np.ix_(i, i)] * (1 - f) + g[np.ix_(i, j)] * f
        b = g[np.ix_(j, i)] * (1 - f) + g[np.ix_(j, j)] * f
        out += amp * (a * (1 - f[:, None]) + b * f[:, None])
        total += amp
        amp *= gain
        cells *= 2
    return out / total


def normal_from_height(h, strength):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength
    v = np.dstack([-dx, dy, np.ones_like(h)])
    v /= np.linalg.norm(v, axis=2, keepdims=True)
    return v * 0.5 + 0.5


def camera(pos, look, fov=55, res=(960, 540)):
    sc = bpy.context.scene
    cam = sc.camera or bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    if not sc.camera:
        sc.collection.objects.link(cam)
        sc.camera = cam
    p, q = g2b(pos), g2b(look)
    cam.matrix_world = Matrix.Translation(p) @ (q - p).to_track_quat("-Z", "Y").to_matrix().to_4x4()
    cam.data.sensor_fit, cam.data.angle = "VERTICAL", math.radians(fov)
    cam.data.clip_start = 0.02
    sc.render.resolution_x, sc.render.resolution_y = res


def render(path, samples=24):
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.samples, sc.cycles.use_denoising = samples, True
    sc.cycles.max_bounces = 5
    sc.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)


def shrink_images(limit):
    for i in bpy.data.images:
        if i.size[0] > limit:
            i.scale(limit, max(1, int(i.size[1] * limit / i.size[0])))


def sky(hdr, strength, yaw=0.0):
    w = bpy.data.worlds.new("w")
    bpy.context.scene.world = w
    w.use_nodes = True
    nt = w.node_tree
    bg = next(n for n in nt.nodes if n.type == "BACKGROUND")
    env, mp, tc = (nt.nodes.new(t) for t in ("ShaderNodeTexEnvironment", "ShaderNodeMapping", "ShaderNodeTexCoord"))
    env.image = bpy.data.images.load(str(hdr))
    mp.inputs["Rotation"].default_value[2] = yaw
    nt.links.new(tc.outputs["Generated"], mp.inputs["Vector"])
    nt.links.new(mp.outputs["Vector"], env.inputs["Vector"])
    nt.links.new(env.outputs["Color"], bg.inputs["Color"])
    bg.inputs["Strength"].default_value = strength


def light(kind, pos, power, color, size=0.1, look=None, size_y=None):
    d = bpy.data.lights.new("L", kind)
    d.energy, d.color = power, color
    if kind == "POINT":
        d.shadow_soft_size = size
    if kind == "AREA":
        d.shape, d.size, d.size_y = "RECTANGLE", size, size_y or size
    o = bpy.data.objects.new("L", d)
    bpy.context.scene.collection.objects.link(o)
    p = g2b(pos)
    q = g2b(look) if look else p + Vector((0, 0, -1))
    o.matrix_world = Matrix.Translation(p) @ (q - p).to_track_quat("-Z", "Y").to_matrix().to_4x4()
    return o
