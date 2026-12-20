"""Materials and small builders shared by props.py. Everything here is original and procedural."""
import math
import random
import sys

sys.path.insert(0, __file__.rsplit("props_base.py", 1)[0])
from lib import *  # noqa: E402,F403
from mathutils import noise as mnoise  # noqa: E402

PI = math.pi


def copies(objs):
    out = []
    for o in objs:
        c = o.copy()
        c.data = o.data.copy()
        bpy.context.scene.collection.objects.link(c)
        out.append(c)
    return out


def place(objs, pos, yaw=0.0, pitch=0.0, roll=0.0, scale=1.0):
    m = (Matrix.Translation(g2b(pos)) @ Matrix.Rotation(yaw, 4, "Z") @ Matrix.Rotation(pitch, 4, "X")
         @ Matrix.Rotation(-roll, 4, "Y") @ Matrix.Scale(scale, 4))
    for o in objs:
        o.data.transform(m)
    return objs


def center(objs, floor=True):
    lo, hi = bounds(objs)
    move(objs, (-(lo[0] + hi[0]) / 2, -lo[1] if floor else -(lo[1] + hi[1]) / 2, -(lo[2] + hi[2]) / 2))
    return objs


def displace(o, amount, freq, seed=0):
    off = Vector((seed * 7.3, seed * 3.1, seed))
    me = o.data
    me.update()
    ns = [v.normal.copy() for v in me.vertices]
    for v, n in zip(me.vertices, ns):
        v.co += n * amount * mnoise.fractal((v.co * freq) + off, 1.0, 2.0, 4)


def textures():
    n = 512
    yy, xx = np.mgrid[0:n, 0:n] / n
    a, b, c = noise(n, 5, 1), noise(n, 14, 2), noise(n, 48, 3, 3)
    full = lambda v: np.full((n, n), v)  # noqa: E731
    T = {}

    flesh = np.dstack([0.86 + 0.08 * a, 0.56 + 0.16 * a, 0.50 + 0.14 * a])
    fat = np.clip((b - 0.56) * 6, 0, 1)[..., None]
    vein = np.clip(1 - np.abs(noise(n, 7, 9, 5) - 0.5) * 34, 0, 1)[..., None] * 0.35
    flesh = flesh * (1 - fat * 0.55) + np.array([0.93, 0.80, 0.66]) * fat * 0.55
    flesh = flesh * (1 - vein) + np.array([0.70, 0.28, 0.27]) * vein
    T["chicken"] = image_from_array("chicken", (flesh - 0.06 * c[..., None]).clip(0, 1))
    T["chicken_n"] = image_from_array("chicken_n", normal_from_height(b * 0.6 + c * 0.5, 5), "Non-Color")

    ch = np.dstack([0.24 + 0.16 * c, 0.40 + 0.20 * b, 0.10 + 0.06 * c]) * (0.8 + 0.4 * a[..., None])
    T["chutney"] = image_from_array("chutney", ch.clip(0, 1))
    T["pulp_n"] = image_from_array("pulp_n", normal_from_height(c + b * 0.7, 9), "Non-Color")
    oil = np.clip((a - 0.55) * 8, 0, 1)[..., None]
    cu = np.dstack([0.62 + 0.14 * b, 0.25 + 0.12 * b, 0.06 + 0.03 * c])
    T["curry"] = image_from_array("curry", (cu * (1 - 0.4 * oil) + np.array([0.75, 0.30, 0.03]) * 0.4 * oil).clip(0, 1))
    T["flour"] = image_from_array("flour", np.dstack([0.90 - 0.05 * c, 0.85 - 0.06 * c, 0.74 - 0.08 * c]))

    r = np.hypot(xx - 0.5, yy - 0.5) * 2
    th = np.arctan2(yy - 0.5, xx - 0.5)
    seeds = np.clip(1 - np.abs(r - 0.42) / 0.13, 0, 1) * np.clip(np.sin(th * 27) * 2 - 0.6, 0, 1)
    cuc = np.dstack([0.80 - 0.10 * r, 0.88 - 0.06 * r, 0.58 - 0.14 * r]) - 0.04 * c[..., None]
    cuc = cuc * (1 - 0.35 * seeds[..., None]) + np.array([0.93, 0.94, 0.75]) * 0.35 * seeds[..., None]
    rim = np.clip((r - 0.90) / 0.04, 0, 1)[..., None]
    T["cucumber"] = image_from_array("cucumber", (cuc * (1 - rim) + np.array([0.11, 0.28, 0.07]) * rim).clip(0, 1))
    lob = np.clip(np.cos(th * 5) * 1.6 - 0.3, 0, 1) * np.clip(1 - np.abs(r - 0.52) / 0.30, 0, 1)
    tom = np.dstack([0.80 - 0.06 * c, 0.16 + 0.08 * b, 0.09 + 0.04 * b])
    tom = tom * (1 - 0.5 * lob[..., None]) + np.array([0.78, 0.38, 0.12]) * 0.5 * lob[..., None]
    T["tomato"] = image_from_array("tomato", tom.clip(0, 1))
    on = 0.5 + 0.5 * np.cos(r * 30)
    T["onion"] = image_from_array("onion", np.dstack([0.90 - 0.10 * on, 0.82 - 0.26 * on, 0.86 - 0.16 * on]))

    blob = r + 0.55 * (noise(n, 4, 21) - 0.5) + 0.25 * (noise(n, 11, 22) - 0.5)
    al = np.clip((0.72 - blob) / 0.10, 0, 1)
    T["spill"] = image_from_array("spill", np.dstack([full(0.30), full(0.15), full(0.05), al * 0.75]))
    T["juice"] = image_from_array("juice", np.dstack([full(0.62), full(0.20), full(0.17), al * 0.62]))
    T["leak"] = image_from_array("leak", np.dstack([full(0.22), full(0.50), full(0.74), al * 0.50]))
    grain = np.clip((noise(n, 40, 61, 3) - 0.34) * 4, 0, 1) * np.clip((0.95 - blob) / 0.5, 0, 1)
    T["dust"] = image_from_array("dust", np.dstack([full(0.93), full(0.90), full(0.82), grain * 0.88]))
    T["shadow"] = image_from_array("shadow", np.dstack([full(0), full(0), full(0), np.clip(1 - r, 0, 1) ** 1.6 * 0.8]))

    scratch = (noise(n, 60, 33, 2) > 0.62) * 0.3 + c * 0.2
    T["cuts_n"] = image_from_array("cuts_n", normal_from_height(scratch, 3), "Non-Color")
    T["rice_n"] = image_from_array("rice_n", normal_from_height(noise(n, 70, 41, 2), 14), "Non-Color")
    skin = np.dstack([0.78 + 0.06 * a, 0.52 + 0.05 * a, 0.35 + 0.04 * a]) - 0.03 * c[..., None]
    T["skin"] = image_from_array("skin", skin)
    T["skin_n"] = image_from_array("skin_n", normal_from_height(noise(n, 90, 51, 2), 2.0), "Non-Color")
    return T


def materials():
    T = textures()
    tex = lambda name, key, rough, nkey=None, k=1.0: pbr(  # noqa: E731
        name, rough=rough, color_img=T[key], normal_img=T[nkey] if nkey else None, normal_strength=k)
    M = {
        "chicken": tex("Raw chicken", "chicken", 0.24, "chicken_n", 0.5),
        "chutney": tex("Green chutney", "chutney", 0.36, "pulp_n", 0.8),
        "curry": tex("Cooked curry", "curry", 0.22, "pulp_n", 0.7),
        "flour": tex("Flour", "flour", 0.95, "pulp_n", 0.35),
        "cucumber": tex("Cucumber", "cucumber", 0.30),
        "tomato": tex("Tomato", "tomato", 0.22),
        "onion": tex("Onion slice", "onion", 0.34),
        "skin": tex("Officer skin", "skin", 0.52, "skin_n", 0.25),
        "rice": pbr("Cooked rice", (0.88, 0.84, 0.74), 0.5, normal_img=T["rice_n"]),
        "red": pbr("Red board", (0.62, 0.05, 0.04), 0.5, normal_img=T["cuts_n"], normal_strength=0.4),
        "green": pbr("Green board", (0.05, 0.36, 0.13), 0.5, normal_img=T["cuts_n"], normal_strength=0.4),
        "dropping": pbr("Dropping", (0.028, 0.018, 0.012), 0.6),
        "hdpe": pbr("White plastic", (0.84, 0.84, 0.80), 0.42),
        "lid": pbr("Blue lid", (0.07, 0.20, 0.42), 0.42),
        "soap": pbr("Soap", (0.10, 0.45, 0.26), 0.10),
        "enamel": pbr("Fridge enamel", (0.72, 0.76, 0.72), 0.32),
        "liner": pbr("Fridge liner", (0.86, 0.88, 0.88), 0.42),
        "gasket": pbr("Gasket", (0.10, 0.10, 0.11), 0.7),
        "paper": pbr("Paper sheet", (0.90, 0.88, 0.80), 0.85),
        "cloth": pbr("Officer shirt", (0.24, 0.28, 0.70), 0.85),
        "watch": pbr("Watch black", (0.012, 0.012, 0.014), 0.38),
        "fly": pbr("Fly body", (0.015, 0.017, 0.02), 0.3),
        "cardboard": pbr("Cardboard", (0.42, 0.28, 0.16), 0.9),
        "sample": pbr("Paneer sample", (0.90, 0.87, 0.78), 0.6),
        "iodine": pbr("Iodine", (0.42, 0.16, 0.02), 0.08),
        "clear": pbr("Clear plastic", (0.92, 0.96, 0.96), 0.08, alpha=0.22),
        "droplet": pbr("Droplet", (0.72, 0.25, 0.20), 0.05, alpha=0.8),
        "leakdrop": pbr("Cleaner drop", (0.06, 0.24, 0.52), 0.05, alpha=0.7),
        "wing": pbr("Fly wing", (0.6, 0.62, 0.6), 0.2, alpha=0.35),
    }
    for key, name, rough in (("spill", "Curry spill", 0.25), ("juice", "Meat juice", 0.08), ("leak", "Cleaner leak", 0.06), ("shadow", "Contact shadow", 1.0), ("dust", "Flour dust", 0.95)):
        m = M[key] = tex(name, key, rough)
        nt = m.node_tree
        img = next(x for x in nt.nodes if x.type == "TEX_IMAGE")
        bsdf = next(x for x in nt.nodes if x.type == "BSDF_PRINCIPLED")
        nt.links.new(img.outputs["Alpha"], bsdf.inputs["Alpha"])
        m.surface_render_method = "BLENDED"
    # The game paints these at runtime so printed dates and results stay crisp.
    for k in ("board_log", "date_label", "date_shift", "cartridge_screen"):
        M[k] = pbr(f"Canvas - {k}", (0.9, 0.88, 0.8), 0.7)
    return M


def drumstick(M, seed, scale=1.0):
    o = lathe("drum", [(0, 0), (0.016, 0.002), (0.030, 0.014), (0.036, 0.034), (0.032, 0.056), (0.021, 0.078), (0.012, 0.094),
                       (0.009, 0.108), (0.011, 0.116), (0.010, 0.122), (0, 0.124)], M["chicken"], steps=28, uv=0.16)
    displace(o, 0.007, 26, seed)
    rotate([o], pitch=PI / 2)
    rotate([o], yaw=seed * 1.7)
    place([o], (0, 0.030 * scale, 0), scale=scale)
    return o


def chicken_pile(M, n, spread, seed=1):
    rnd, out = random.Random(seed), []
    for i in range(n):
        a = i / n * 2 * PI + rnd.random()
        r = spread * (0.35 + 0.55 * rnd.random())
        out += place([drumstick(M, seed * 10 + i, 0.95)], (r * math.cos(a), 0.014 * (i % 3), r * 0.62 * math.sin(a)))
    return out


def tray(w, d, h, material):
    """Open rectangular pan with a rolled rim and filleted base."""
    bm = bmesh.new()

    def ring(hw, hd, y, rad):
        pts = []
        for sx, sz, a0 in ((1, 1, 0), (-1, 1, PI / 2), (-1, -1, PI), (1, -1, 1.5 * PI)):
            for k in range(5):
                a = a0 + k / 4 * PI / 2
                pts.append(bm.verts.new((sx * (hw - rad) + rad * math.cos(a), sz * (hd - rad) + rad * math.sin(a), y)))
        return pts
    hw, hd = w / 2, d / 2
    rings = [ring(hw * 0.90, hd * 0.88, 0, 0.018), ring(hw * 0.94, hd * 0.93, 0.004, 0.02), ring(hw - 0.006, hd - 0.006, h - 0.004, 0.024),
             ring(hw + 0.004, hd + 0.004, h, 0.028), ring(hw + 0.004, hd + 0.004, h + 0.003, 0.028), ring(hw - 0.008, hd - 0.008, h + 0.002, 0.024),
             ring(hw * 0.93, hd * 0.92, 0.008, 0.02), ring(hw * 0.89, hd * 0.87, 0.005, 0.018)]
    for a, b in zip(rings, rings[1:]):
        for i in range(len(a)):
            j = (i + 1) % len(a)
            bm.faces.new((a[i], a[j], b[j], b[i]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.normal_update()
    cube_uv(bm, 0.4)
    return link("tray", bm, material)


def bowl(r, h, material, name="bowl"):
    return lathe(name, [(0, 0.0), (r * 0.5, 0.0), (r * 0.55, 0.004), (r * 0.80, h * 0.35), (r * 0.96, h * 0.8), (r, h), (r * 0.975, h + 0.002),
                        (r * 0.93, h * 0.8), (r * 0.76, h * 0.36), (r * 0.5, 0.008), (0, 0.007)], material, steps=40, uv=0.3)


def fill(r, y, material, lump=0.004, seed=3):
    o = lathe("fill", [(0, 0.004), (r * 0.3, 0.004), (r * 0.6, 0.003), (r * 0.85, 0.001), (r, -0.004)], material, steps=36, uv=0.14)
    displace(o, lump, 40, seed)
    return place([o], (0, y, 0))[0]


def dabba(r, h, steel):
    """Lidded steel container."""
    return [lathe("dabba", [(0, 0), (r - 0.006, 0), (r, 0.006), (r, h * 0.48), (r + 0.003, h * 0.5), (r, h * 0.52), (r, h)], steel, steps=40, uv=0.35),
            lathe("dabba-lid", [(r + 0.004, h - 0.018), (r + 0.004, h + 0.002), (r - 0.006, h + 0.009), (0.02, h + 0.011), (0.012, h + 0.013),
                                (0.011, h + 0.022), (0.016, h + 0.028), (0.0, h + 0.030)], steel, steps=40, uv=0.35)]


def slice_disc(r, t, material, name):
    """Vegetable slice. The cut face maps the whole round texture."""
    o = lathe(name, [(0, 0), (r, 0), (r, t), (0, t)], material, steps=26)
    me = o.data
    uv = me.uv_layers.active.data
    for p in me.polygons:
        for li in p.loop_indices:
            c = me.vertices[me.loops[li].vertex_index].co
            uv[li].uv = (0.5 + c.x / r / 2, 0.5 + c.y / r / 2)
    return o


def salad(M, n=13, w=0.12, d=0.07, seed=2):
    rnd, out = random.Random(seed), []
    for i in range(n):
        k = ("cucumber", "tomato", "onion")[i % 3]
        r = {"cucumber": 0.021, "tomato": 0.027, "onion": 0.024}[k] * rnd.uniform(0.9, 1.1)
        out += place([slice_disc(r, 0.004, M[k], k)], (rnd.uniform(-w, w), 0.002 + 0.0035 * (i // 3), rnd.uniform(-d, d)),
                     yaw=rnd.random() * 6, pitch=rnd.uniform(-0.16, 0.16), roll=rnd.uniform(-0.16, 0.16))
    return out


def decal(name, pos, size, material, yaw=0.0):
    o = quad(name, (0, 0, 0), size, 0, material)
    rotate([o], pitch=-PI / 2)
    return place([o], pos, yaw=yaw)[0]


def shadow(M, w, d, pos=(0, 0.002, 0)):
    return decal("contact-shadow", pos, (w, d), M["shadow"])


def droppings(M, spots, seed=4):
    rnd, out = random.Random(seed), []
    for x, z, n, s in spots:
        for _ in range(n):
            L, r = rnd.uniform(0.0075, 0.0105), rnd.uniform(0.0030, 0.0040)
            o = lathe("dropping", [(0, -L), (r * 0.6, -L * 0.82), (r, -L * 0.3), (r * 1.05, L * 0.3), (r * 0.55, L * 0.85), (0, L)], M["dropping"], steps=8)
            rotate([o], pitch=PI / 2)
            out += place([o], (x + rnd.gauss(0, s), r * 0.95, z + rnd.gauss(0, s)), yaw=rnd.random() * 6)
    return out


def tear(M, sack, at, radius, sack_mat, seed=5):
    """Cut a ragged hole in a sack, show flour behind it and leave loose threads."""
    rnd = random.Random(seed)
    c = g2b(at)
    bm = bmesh.new()
    bm.from_mesh(sack.data)
    near = min(bm.verts, key=lambda v: (v.co - c).length)
    hit, normal = near.co.copy(), near.normal.copy()
    kill = [f for f in bm.faces if (f.calc_center_median() - hit).length < radius * rnd.uniform(0.75, 1.15)]
    bmesh.ops.delete(bm, geom=kill, context="FACES")
    bm.to_mesh(sack.data)
    bm.free()
    inner = lathe("tear-flour", [(0, 0.012), (radius * 0.5, 0.010), (radius, 0.0), (radius * 1.35, -0.018)], M["flour"], steps=24, uv=0.2)
    displace(inner, 0.008, 34, 2)
    inner.data.transform(Matrix.Translation(hit - normal * 0.020) @ normal.to_track_quat("Z", "Y").to_matrix().to_4x4())
    out = [inner]
    side = normal.cross(Vector((0, 0, 1))).normalized()
    up = side.cross(normal)
    for i in range(16):
        a = i / 16 * 2 * PI + rnd.random() * 0.3
        ray = side * math.cos(a) + up * math.sin(a)
        rim = hit + ray * radius * 0.98
        tip = rim - ray * radius * rnd.uniform(0.1, 0.5) + normal * rnd.uniform(0.004, 0.016) - Vector((0, 0, rnd.uniform(0, 0.02)))
        mid = (rim + tip) / 2 + normal * 0.006
        out.append(tube("thread", [(p.x, p.z, -p.y) for p in (rim, mid, tip)], 0.0011, sack_mat, 4))
    return out, (hit.x, hit.z, -hit.y)


def flour_pile(M, pos, r, h):
    # Slumped cone: steep near the top, feathering out to nothing at the edge.
    prof = [(r * 1.05 * t, h * (1 - t) ** 1.7 * (1 + 0.5 * t) - 0.0012 * t) for t in (i / 18 for i in range(19))]
    o = lathe("flour-pile", prof, M["flour"], steps=56, uv=0.25)
    displace(o, h * 0.16, 1.9 / r, 8)
    displace(o, h * 0.05, 7 / r, 9)
    for v in o.data.vertices:
        v.co.z = max(v.co.z, -0.001)
    return place([o], pos)[0]


def crumple(pos, r, material, seed):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=3, radius=r)
    bm.normal_update()
    cube_uv(bm, 0.2)
    o = link("paper-ball", bm, material)
    displace(o, r * 0.75, 0.77 / r, seed)
    o.data.set_sharp_from_angle(angle=0.35)
    return place([o], pos)[0]
