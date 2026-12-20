"""Assemble a venue's static set. Usage: venue.py dhaba|cafe  → .art/work/<venue>.blend + previews"""
import math
import sys

sys.path.insert(0, __file__.rsplit("venue.py", 1)[0])
from lib import *  # noqa: E402,F403

PI = math.pi
SIGNS = WORK / "signs"


def sign_mat(name):
    img = bpy.data.images.load(str(SIGNS / f"{name}.png"))
    img.pack()
    return pbr(f"Sign - {name}", rough=0.55, color_img=img)


def framed_sign(name, center, size, yaw, trim, pitch=0.0):
    """Printed board with a thin frame, mounted a few millimetres proud of the wall."""
    w, h = size
    objs = [box("sign-frame", (-w / 2 - 0.02, -h / 2 - 0.02, -0.02), (w / 2 + 0.02, h / 2 + 0.02, 0.004), trim, 0.004)]
    objs.append(quad("sign", (0, 0, 0.006), size, 0, sign_mat(name)))
    rotate(objs, yaw=yaw, pitch=pitch)
    move(objs, center)
    return objs


def rack(center, yaw, width, steel, iron, levels=(0.28, 0.75, 1.18, 1.62), depth=0.42, height=1.8):
    """Welded steel shelf with a rolled front lip, open at floor level."""
    w, d = width / 2, depth / 2
    objs = []
    for x in (-w, w - 0.035):
        for z in (-d, d - 0.035):
            objs.append(box("rack-post", (x, 0.004, z), (x + 0.035, height, z + 0.035), iron, 0.003))
            objs.append(box("rack-foot", (x - 0.006, 0, z - 0.006), (x + 0.041, 0.012, z + 0.041), iron, 0.002))
    for y in levels:
        objs.append(box("rack-shelf", (-w + 0.004, y - 0.008, -d + 0.004), (w - 0.004, y, d - 0.004), steel, 0.002))
        for z in (-d + 0.002, d - 0.006):
            objs.append(box("rack-lip", (-w + 0.03, y - 0.034, z), (w - 0.03, y + 0.006, z + 0.004), steel, 0.001))
    rotate(objs, yaw=yaw)
    move(objs, center)
    return objs


def table(x0, x1, z0, z1, top, slab, leg, apron=None, shelf=None):
    """Steel-topped work table against a wall, with visible legs and an optional undershelf."""
    objs = [box("table-top", (x0, top - 0.045, z0), (x1, top, z1), slab, 0.006)]
    for x in (x0 + 0.04, x1 - 0.085):
        for z in (z0 + 0.04, z1 - 0.085):
            objs.append(box("table-leg", (x, 0, z), (x + 0.045, top - 0.04, z + 0.045), leg, 0.004))
    for z in (z0 + 0.05, z1 - 0.07):
        objs.append(box("table-rail", (x0 + 0.05, top - 0.12, z), (x1 - 0.05, top - 0.045, z + 0.02), apron or leg, 0.003))
    if shelf:
        objs.append(box("table-shelf", (x0 + 0.05, shelf - 0.02, z0 + 0.05), (x1 - 0.05, shelf, z1 - 0.06), slab, 0.003))
    return objs


def flour_tin(pos, label, steel, lid, r=0.135, h=0.34, yaw=0.0):
    """Ribbed storage tin with a rolled rim, pressed lid and printed label."""
    p = [(0, 0.004), (r - 0.012, 0.004), (r - 0.002, 0.0), (r, 0.01)]
    for y in (0.06, h * 0.5, h - 0.06):
        p += [(r, y - 0.012), (r + 0.004, y - 0.004), (r + 0.004, y + 0.004), (r, y + 0.012)]
    p += [(r, h - 0.012), (r + 0.003, h - 0.006), (r, h)]
    objs = [lathe("tin", p, steel, steps=36, uv=0.4)]
    objs.append(lathe("tin-lid", [(r + 0.004, h - 0.02), (r + 0.006, h + 0.004), (r - 0.004, h + 0.012), (r * 0.6, h + 0.010), (0, h + 0.012)], lid, steps=36))
    bm = bmesh.new()
    uv = bm.loops.layers.uv.verify()
    n, span, hh = 12, 1.05, 0.075
    rows = [[bm.verts.new(((r + 0.0015) * math.sin(a), -(r + 0.0015) * math.cos(a), h * 0.5 + s * hh)) for a in
             (span * (i / n - 0.5) for i in range(n + 1))] for s in (-1, 1)]
    for i in range(n):
        f = bm.faces.new((rows[0][i], rows[0][i + 1], rows[1][i + 1], rows[1][i]))
        for l, t in zip(f.loops, ((i / n, 0), ((i + 1) / n, 0), ((i + 1) / n, 1), (i / n, 1))):
            l[uv].uv = t
    objs.append(link("tin-label", bm, label))
    rotate(objs, yaw=yaw)
    move(objs, pos)
    return objs


def fridge_body(center, yaw, w, h, d, shelves, shell, liner, rubber, steel, glow):
    """Hollow cabinet with liner, wire shelves and strip light. The door is an animated prop."""
    t, hw, hd = 0.045, w / 2, d / 2
    y0 = 0.09
    o = [
        box("fridge-back", (-hw, y0, -hd), (hw, h, -hd + t), shell, 0.008),
        box("fridge-l", (-hw, y0, -hd + 0.01), (-hw + t, h, hd - 0.05), shell, 0.008),
        box("fridge-r", (hw - t, y0, -hd + 0.01), (hw, h, hd - 0.05), shell, 0.008),
        box("fridge-top", (-hw, h - t, -hd), (hw, h, hd - 0.05), shell, 0.008),
        box("fridge-floor", (-hw, y0, -hd), (hw, y0 + t, hd - 0.05), shell, 0.008),
        box("liner-back", (-hw + t - 0.002, y0 + t - 0.002, -hd + t - 0.004), (hw - t + 0.002, h - t + 0.002, -hd + t + 0.004), liner, 0.002),
        box("liner-l", (-hw + t - 0.004, y0 + t, -hd + t), (-hw + t + 0.004, h - t, hd - 0.052), liner, 0.002),
        box("liner-r", (hw - t - 0.004, y0 + t, -hd + t), (hw - t + 0.004, h - t, hd - 0.052), liner, 0.002),
        box("liner-top", (-hw + t, h - t - 0.004, -hd + t), (hw - t, h - t + 0.004, hd - 0.052), liner, 0.002),
        box("liner-floor", (-hw + t, y0 + t - 0.004, -hd + t), (hw - t, y0 + t + 0.004, hd - 0.052), liner, 0.002),
        box("fridge-plinth", (-hw + 0.03, 0.012, -hd + 0.03), (hw - 0.03, y0 + 0.004, hd - 0.1), rubber, 0.004),
        box("fridge-lamp", (-hw * 0.5, h - t - 0.022, -hd + t + 0.03), (hw * 0.5, h - t - 0.004, -hd + t + 0.055), glow, 0.004),
    ]
    for x in (-hw + 0.06, hw - 0.1):
        o.append(box("fridge-foot", (x, 0, hd - 0.13), (x + 0.04, 0.014, hd - 0.09), rubber, 0.003))
    for y in shelves:
        z0, z1 = -hd + t + 0.02, hd - 0.085
        for z in (z0, z1):
            o.append(tube("shelf-rail", [(-hw + t, y, z), (hw - t, y, z)], 0.004, steel, 8))
        k = int((z1 - z0) / 0.032)
        for i in range(1, k):
            z = z0 + (z1 - z0) * i / k
            o.append(tube("shelf-wire", [(-hw + t, y + 0.003, z), (hw - t, y + 0.003, z)], 0.0018, steel, 4))
    rotate(o, yaw=yaw)
    move(o, center)
    return o


def tube_light(center, length, yaw, housing, glow):
    o = [box("tube-housing", (-length / 2, 0.02, -0.03), (length / 2, 0.06, 0.03), housing, 0.006)]
    o.append(tube("tube-glow", [(-length / 2 + 0.04, 0.004, 0), (length / 2 - 0.04, 0.004, 0)], 0.013, glow, 12))
    for s in (-1, 1):
        o.append(box("tube-cap", (s * (length / 2 - 0.02) - 0.02, -0.014, -0.018), (s * (length / 2 - 0.02) + 0.02, 0.03, 0.018), housing, 0.004))
    rotate(o, yaw=yaw)
    move(o, center)
    return o


def shell(v, wall, dado, rail, trim, floor, ceiling, upper, uvs, wall_scale):
    """Replace the single back wall with one pierced by a doorway, and add the kitchen behind it."""
    d0, d1 = v["doorway"]
    (bx0, bx1), (bz0, bz1), bh = v["boh"]["x"], v["boh"]["z"], v["boh"]["height"]
    top, zf, zb = 2.12, -2.52, -2.68
    front = []
    for a, b in ((-3.55, d0), (d1, 3.55)):
        front.append(box("back-wall", (a, 0, zb), (b, 3.52, zf), wall, 0.004, wall_scale))
        front.append(box("dado", (max(a, -3.2), 0, zf - 0.01), (min(b, 3.2), 1.40, zf + 0.06), dado, 0.004, uvs))
        for y0, y1, m in ((0.06, 0.13, trim), (1.36, 1.44, rail), (1.43, 1.51, trim)):
            front.append(box("rail", (max(a, -3.2), y0, zf + 0.05), (min(b, 3.2), y1, zf + 0.14), m, 0.008))
    front.append(box("lintel", (d0, top, zb), (d1, 3.52, zf), wall, 0.004, wall_scale))
    for x0, x1 in ((d0 - 0.09, d0 + 0.012), (d1 - 0.012, d1 + 0.09)):
        front.append(box("door-jamb", (x0, 0, zb - 0.035), (x1, top + 0.075, zf + 0.15), rail, 0.008))
    front.append(box("door-head", (d0 - 0.09, top - 0.012, zb - 0.035), (d1 + 0.09, top + 0.09, zf + 0.15), rail, 0.008))

    back = [
        box("boh-floor", (bx0 - 0.1, -0.1, bz0 - 0.1), (bx1 + 0.1, 0, zb + 0.18), floor, 0, uvs),
        box("boh-ceiling", (bx0 - 0.1, bh, bz0 - 0.1), (bx1 + 0.1, bh + 0.08, zb + 0.02), ceiling, 0, 1.6),
    ]
    for n, lo, hi in (("l", (bx0 - 0.12, 0, bz0 - 0.1), (bx0, bh, zb)), ("r", (bx1, 0, bz0 - 0.1), (bx1 + 0.12, bh, zb)),
                      ("f", (bx0 - 0.1, 0, bz0 - 0.12), (bx1 + 0.1, bh, bz0))):
        back.append(box(f"boh-wall-{n}", lo, hi, upper, 0.0, 1.6))
    for a, b in ((bx0, d0), (d1, bx1)):
        if b - a > 0.05:
            back.append(box("boh-wall-near", (a, 0, zb - 0.02), (b, bh, zb + 0.005), upper, 0, 1.6))
    back.append(box("boh-near-lintel", (max(bx0, d0), top, zb - 0.02), (min(bx1, d1), bh, zb + 0.005), upper, 0, 1.6))
    return front, back


def dado_boh(v, material, uv, rail, height=1.42, t=0.03):
    (bx0, bx1), (bz0, _), _h = v["boh"]["x"], v["boh"]["z"], 0
    d0, d1 = v["doorway"]
    zb = -2.70
    o = [box("boh-dado", (bx0, 0, bz0), (bx0 + t, height, zb), material, 0.003, uv),
         box("boh-dado", (bx1 - t, 0, bz0), (bx1, height, zb), material, 0.003, uv),
         box("boh-dado", (bx0, 0, bz0), (bx1, height, bz0 + t), material, 0.003, uv)]
    for a, b in ((bx0, d0 - 0.09), (d1 + 0.09, bx1)):
        if b - a > 0.05:
            o.append(box("boh-dado", (a, 0, zb - t), (b, height, zb), material, 0.003, uv))
            o.append(box("boh-cap", (a, height, zb - t - 0.012), (b, height + 0.045, zb), rail, 0.006))
    o += [box("boh-cap", (bx0, height, bz0), (bx0 + t + 0.012, height + 0.045, zb), rail, 0.006),
          box("boh-cap", (bx1 - t - 0.012, height, bz0), (bx1, height + 0.045, zb), rail, 0.006),
          box("boh-cap", (bx0, height, bz0), (bx1, height + 0.045, bz0 + t + 0.012), rail, 0.006)]
    return o


def exit_door(x0, x1, z, leaf, frame, brass, h=2.06):
    o = [box("exit-leaf", (x0, 0.012, z), (x1, h, z + 0.045), leaf, 0.004, 1.2)]
    for a, b in ((x0 - 0.08, x0), (x1, x1 + 0.08)):
        o.append(box("exit-jamb", (a, 0, z - 0.02), (b, h + 0.08, z + 0.07), frame, 0.008))
    o.append(box("exit-head", (x0 - 0.08, h, z - 0.02), (x1 + 0.08, h + 0.09, z + 0.07), frame, 0.008))
    for y in (0.35, 1.0, 1.7):
        o.append(box("exit-brace", (x0 + 0.04, y, z + 0.044), (x1 - 0.04, y + 0.09, z + 0.066), frame, 0.005))
    o.append(tube("exit-pull", [(x0 + 0.1, 0.92, z + 0.05), (x0 + 0.1, 0.92, z + 0.11), (x0 + 0.1, 1.16, z + 0.11), (x0 + 0.1, 1.16, z + 0.05)], 0.009, brass, 12))
    return o


def store_shelf(center, yaw, width, M, depth=0.56):
    """Timber shelf on iron brackets, hung at waist height above the sacks. Origin is the sack anchor."""
    w, back = width / 2, -0.27
    o = [box("store-shelf", (-w, -0.03, back), (w, 0, back + depth), M["Seasoned timber"], 0.006), box("store-lip", (-w, -0.07, back + depth - 0.02), (w, -0.028, back + depth), M["Seasoned timber"], 0.004)]
    for x in (-w + 0.12, w - 0.12):
        o.append(tube("store-bracket", [(x, -0.34, back + 0.02), (x, -0.035, back + depth - 0.1)], 0.009, M["Iron"], 8))
    rotate(o, yaw=yaw)
    move(o, center)
    return o


def import_scene(file):
    """Import a dressed set, tagging meshes with their Prop_ parent, then bake transforms."""
    bpy.ops.import_scene.gltf(filepath=str(PACK / "Scenes" / file))
    bpy.context.view_layer.update()
    objs = [o for o in bpy.data.objects if o.type == "MESH"]
    worlds = {o: o.matrix_world.copy() for o in objs}
    for o in objs:
        tag = o.parent.name if o.parent else "Shell"
        o["tag"] = tag
    for o in objs:
        o.parent = None
        o.data = o.data.copy() if o.data.users > 1 else o.data
        o.matrix_world = worlds[o]
    apply(objs)
    for o in list(bpy.data.objects):
        if o.type != "MESH":
            bpy.data.objects.remove(o)
        else:
            o.name = f'{o["tag"]}:{base(o.name)}'
    dedupe_materials()


def tagged(prefix):
    return [o for o in bpy.data.objects if o.name.startswith(prefix)]


def cut_all(pred, objs=None):
    return sum(cut(o, pred) for o in (objs or [o for o in bpy.data.objects if o.type == "MESH"]))


def drop_dispenser(objs):
    """The soap dispenser is evidence, so the game adds its own with a visible fill level."""
    lo, hi = bounds(objs)
    cx, cz = (lo[0] + hi[0]) / 2, (lo[2] + hi[2]) / 2
    for o in objs:
        if any(base(m.name) in ("Enamel", "Jade tile") for m in o.data.materials):
            cut(o, lambda a, b: True)
        else:  # its nozzle and bracket are merged into the rubber and iron parts
            cut(o, lambda a, b: a[1] > 0.93 and b[1] < 1.3 and abs((a[0] + b[0]) / 2 - cx) < 0.09 and abs((a[2] + b[2]) / 2 - cz) < 0.35 and max(b[0] - a[0], b[2] - a[2]) < 0.16)


def zone(objs, name):
    for o in objs:
        o["zone"] = name


def build_dhaba(v):
    import_scene("mile-47-dhaba.glb")
    M = {n: mat(n) for n in ("Plaster", "Aged paint", "Iron", "Seasoned timber", "Roof", "Old floor", "Buffed steel",
                             "Polished brass", "Rubber", "Enamel", "Print - tin4", "Print - tin5", "Old red", "Black anodised")}
    # Open the back wall and clear the shelves where the kitchen door goes.
    remove(tagged("Shell:Plaster"))
    cut_all(inside(x=(-3.6, 3.6), y=(-0.1, 1.55), z=(-2.6, -2.3)), tagged("Shell:Aged paint") + tagged("Shell:Iron"))
    cut_all(inside(x=(-3.1, -1.5), y=(1.3, 2.3), z=(-2.5, -2.1)), [o for o in bpy.data.objects if o.name.startswith("Shell:")])
    remove(tagged("Prop_soda-bottles:") + tagged("Prop_spice-tins:"))
    # Evidence gets its own animated props, so clear the board, paneer and loose ware they replace.
    remove(tagged("Prop_prep-board") + tagged("Prop_dry-store-sacks"))
    k = tagged("Prop_dhaba-kitchen")
    remove([o for o in k if any(s in o.name for s in ("ginger", "lime", "mesh", "Paneer", "Plane", "Water", "tin"))])
    cut_all(inside(x=(-0.66, 0.62), y=(0.905, 1.3), z=(-0.76, 0.03)), tagged("Prop_dhaba-kitchen"))
    cut_all(inside(x=(-0.78, 0.62), y=(0.915, 1.3), z=(-0.76, 0.03)), tagged("Prop_dhaba-kitchen:Seasoned timber"))
    for o in tagged("Prop_soda-bottles.002"):
        o.data.transform(Matrix.Translation(g2b((-0.1, 0, 0.0))))
    drop_dispenser(tagged("Prop_wash-station"))
    front, back = shell(v, M["Plaster"], M["Aged paint"], M["Iron"], M["Iron"], M["Old floor"], M["Roof"], M["Plaster"], 1.35, 3.0)
    front += framed_sign("kitchen", (-2.475, 2.42, -2.43), (0.72, 0.24), 0, M["Seasoned timber"])
    front += framed_sign("handwash", (2.29, 1.435, -2.365), (0.26, 0.13), 0, M["Seasoned timber"])
    jug = pack("Kitchen/steel-jug.glb", (2.34, 0.922, -0.4), 0.5, name="jug")
    cups = pack("Kitchen/steel-tumbler.glb", (2.56, 0.922, -0.33), name="cup") + pack("Kitchen/steel-tumbler.glb", (2.5, 0.922, -0.56), name="cup")
    front += jug + cups

    back += dado_boh(v, M["Aged paint"], 1.35, M["Iron"])
    back += table(-1.4, 0.5, -5.86, -5.17, 0.9, M["Buffed steel"], M["Iron"], shelf=0.28)
    back += table(0.64, 1.265, -4.62, -3.84, 0.9, M["Buffed steel"], M["Iron"], shelf=0.28)
    back += rack((-0.72, 0, -2.95), PI, 1.1, M["Buffed steel"], M["Iron"])
    back += fridge_body((0.92, 0, -3.3), -PI / 2, 0.7, 1.75, 0.68, (0.52, 0.88, 1.24), FR["shell"](), FR["liner"](), M["Rubber"], M["Buffed steel"], GLOW((1, .96, .88), 4, "Fridge glow"))
    back += exit_door(-2.95, -2.12, -5.885, M["Roof"], M["Seasoned timber"], M["Polished brass"])
    back += framed_sign("exit", (-2.535, 2.32, -5.86), (0.4, 0.16), 0, M["Seasoned timber"])
    back += framed_sign("drystore", (-3.12, 1.72, -4.65), (0.46, 0.23), PI / 2, M["Seasoned timber"])
    back += tube_light((-0.95, 2.76, -4.25), 1.2, 0, M["Enamel"], GLOW((1, .93, .8), 14, "Tube glow"))
    tins = [(-1.12, 4), (-0.80, 5), (-0.40, 4)]
    for x, n in tins:
        back += flour_tin((x, 0.28, -2.96), M[f"Print - tin{n}"], M["Buffed steel"], M["Old red"] if n == 4 else M["Polished brass"], yaw=PI)
    back += pack("Kitchen/spice-tins.glb", (-0.87, 0.75, -2.95), PI, name="rack-tins")
    back += pack("Kitchen/spice-tins.glb", (-0.57, 1.62, -2.95), PI, name="rack-tins")
    back += pack("Kitchen/soda-bottles.glb", (-0.95, 1.62, -2.9), PI, name="rack-bottles")
    back += ph("small_lpg_tank", (-2.96, 0, -3.5), 0.6, 0.95)
    # Deep low shelves keep the floor behind the sacks dark enough to need the torch.
    back += store_shelf((-2.88, 0.98, -4.65), PI / 2, 1.12, M) + store_shelf((0.98, 0.98, -5.36), -PI / 2, 0.94, M)
    back += pack("Kitchen/spice-tins.glb", (-2.96, 0.98, -4.5), PI / 2, 1.1, name="store-tins")
    back += flour_tin((1.02, 0.98, -5.55), M["Print - tin5"], M["Buffed steel"], M["Old red"], 0.11, 0.26, yaw=-PI / 2)
    back += ph("plastic_crate_01", (-0.05, 0.28, -5.5), PI / 2)
    zone(front, "FOH")
    zone(back, "BOH")
    # light
    sky(ROOT / ".art/ph_hdri/small_rural_road_02.hdr", 0.16, 0.4)
    warm, tubec = (1.0, 0.70, 0.42), (1.0, 0.86, 0.68)
    for x in (-1.56, 1.56):
        light("POINT", (x, 2.40, 0.03), 120, warm, 0.05)
    light("AREA", (-0.3, 3.3, -1.2), 150, (1.0, 0.80, 0.56), 2.6, size_y=0.12)
    for i in range(12):
        light("POINT", (-3.0 + i * 0.545, 2.58, 0.80), 2.2, warm if i % 3 else (1.0, 0.45, 0.38), 0.03)
    light("AREA", (-0.95, 2.74, -4.25), 165, tubec, 1.1, size_y=0.05)
    light("AREA", (0.2, 3.1, 6.5), 40, (0.55, 0.68, 1.0), 5, look=(0, 1, 0))


def build_cafe(v):
    import_scene("station-road-cafe.glb")
    M = {n: mat(n) for n in ("Plaster", "Joinery", "Iron", "Seasoned timber", "Mosaic", "Buffed steel", "Polished brass", "Rubber",
                             "Enamel", "Print - tin4", "Print - tin5", "Old red", "Marble slab", "Veneer", "Aged paint", "Black anodised")}
    cut_all(inside(x=(-3.6, 3.6), y=(-0.1, 3.6), z=(-2.7, -2.5)), tagged("Shell:Plaster"))
    cut_all(inside(x=(-3.6, 3.6), y=(-0.1, 1.55), z=(-2.6, -2.3)), tagged("Shell:Joinery") + tagged("Shell:Seasoned timber") + tagged("Shell:Iron"))
    cut_all(inside(x=(1.5, 3.1), y=(1.3, 2.3), z=(-2.5, -2.1)), [o for o in bpy.data.objects if o.name.startswith("Shell:")])
    remove(tagged("Prop_soda-bottles:") + tagged("Prop_spice-tins:") + tagged("Prop_wash-station") + tagged("Prop_dry-store-sacks"))
    k = tagged("Prop_dhaba-kitchen")
    remove([o for o in k if any(s in o.name for s in ("ginger", "lime", "mesh", "Paneer", "Plane", "Water", "tin"))])
    cut_all(inside(x=(-0.40, 0.95), y=(0.905, 1.3), z=(-2.42, -1.6)), tagged("Prop_dhaba-kitchen"))
    cut_all(inside(x=(-0.52, 0.95), y=(0.915, 1.3), z=(-2.42, -1.6)), tagged("Prop_dhaba-kitchen:Seasoned timber"))
    cut_all(inside(x=(-0.3, 0.3), y=(2.3, 3.6), z=(-1.3, -0.5)), tagged("Shell:"))
    for o in tagged("Prop_dhaba-kitchen"):
        for i, m in enumerate(o.data.materials):
            if base(m.name) == "Aged paint":
                o.data.materials[i] = M["Joinery"]
    # Cups on the pastry counter make room for the tray the display check uses.
    for o in tagged("Prop_bakery-display"):
        cut(o, inside(x=(1.0, 1.7), y=(0.915, 1.1), z=(-0.7, 0.3)))
    for p in ("Prop_cafe-table", "Prop_cafe-chair"):
        move(tagged(p), (0, 0, 0.25))
    remove(tagged("Prop_irani-chai"))
    fan = [o for o in tagged("Shell:Enamel")]
    remove(fan)
    front, back = shell(v, M["Plaster"], M["Joinery"], M["Seasoned timber"], M["Seasoned timber"], M["Mosaic"], M["Plaster"], M["Plaster"], 1.2, 3.0)
    front += framed_sign("kitchen", (2.425, 2.42, -2.43), (0.72, 0.24), 0, M["Seasoned timber"])
    front += ph("CashRegister_01", (-1.22, 0.912, -0.36), 0, 0.62)
    front += pack("Kitchen/steel-jug.glb", (-1.72, 0.912, -0.16), 0.4, name="jug") + pack("Kitchen/steel-tumbler.glb", (-1.52, 0.912, -0.04), name="cup")
    front += pack("Kitchen/irani-chai.glb", (1.35, 0.922, -0.52), 0.5, name="chai")
    fan_rod = tube("fan-rod", [(0, 3.5, -0.92), (0, 3.12, -0.92)], 0.012, M["Iron"], 10)
    front.append(fan_rod)

    tile_imgs = [bpy.data.images.load(str(SIGNS / f"tile_{n}.png")) for n in ("color", "rough", "normal")]
    tile_imgs[1].colorspace_settings.name = tile_imgs[2].colorspace_settings.name = "Non-Color"
    for i in tile_imgs:
        i.pack()
    tile = pbr("Glazed tile", color_img=tile_imgs[0], rough_img=tile_imgs[1], normal_img=tile_imgs[2], normal_strength=0.6)
    back += dado_boh(v, tile, 0.6, M["Seasoned timber"], height=1.86)
    wash = pack("Kitchen/wash-station.glb", (2.81, 0, -4.15), -PI / 2, name="wash")
    drop_dispenser(wash)
    back += [o for o in wash if o.data.polygons]
    back += framed_sign("handwash", (3.12, 1.62, -4.15), (0.4, 0.2), -PI / 2, M["Seasoned timber"])
    back += [box("prep-top", (-1.02, 0.86, -5.87), (1.94, 0.9, -5.15), M["Marble slab"], 0.006, 0.9)]
    back += [box("prep-back", (-1.02, 0.9, -5.87), (1.94, 1.0, -5.845), M["Marble slab"], 0.004, 0.9)]
    for x0, x1 in ((-0.2, 0.5), (0.5, 1.2), (1.2, 1.9)):
        back.append(box("prep-door", (x0 + 0.02, 0.12, -5.225), (x1 - 0.02, 0.83, -5.2), M["Joinery"], 0.006, 1.0))
        back.append(tube("prep-pull", [(x0 + 0.08, 0.7, -5.2), (x0 + 0.08, 0.7, -5.17), (x0 + 0.08, 0.6, -5.17), (x0 + 0.08, 0.6, -5.2)], 0.005, M["Polished brass"], 8))
    back.append(box("prep-carcass", (-0.22, 0.07, -5.85), (1.92, 0.86, -5.225), M["Seasoned timber"], 0.004))
    back.append(box("prep-plinth", (-0.2, 0, -5.8), (1.9, 0.08, -5.29), M["Iron"], 0.003))
    back += fridge_body((-0.62, 0, -5.53), 0, 0.7, 0.85, 0.66, (0.32, 0.55), FR["steel"](M), FR["liner"](), M["Rubber"], M["Buffed steel"], GLOW((.95, .98, 1), 4, "Fridge glow"))
    for c, y in (((-1.04, 0, -4.1), PI / 2), ((-0.55, 0, -2.95), PI)):
        back += rack(c, y, 1.1, M["Buffed steel"], M["Iron"])
        s, co = math.sin(y), math.cos(y)
        for i, (u, n) in enumerate(((-0.36, 4), (-0.04, 5), (0.34, 4))):
            back += flour_tin((c[0] + u * co, 0.28, c[2] - u * s), M[f"Print - tin{n}"], M["Buffed steel"], M["Polished brass"] if i % 2 else M["Old red"], yaw=y)
        back += pack("Kitchen/spice-tins.glb", (c[0], 0.75, c[2]), y, name="rack-tins")
        back += pack("Kitchen/soda-bottles.glb", (c[0], 1.62, c[2]), y, name="rack-bottles")
    back += tube_light((0.95, 2.86, -4.2), 1.2, 0, M["Enamel"], GLOW((.93, .97, 1), 14, "Tube glow"))
    zone(front, "FOH")
    zone(back, "BOH")
    sky(ROOT / ".art/ph_hdri/palermo_sidewalk.hdr", 0.75, 0.6)
    for x in (-1.56, 1.56):
        light("POINT", (x, 2.30, 0.03), 34, (1.0, 0.82, 0.6), 0.05)
    light("AREA", (0, 3.2, -1.3), 100, (1.0, 0.92, 0.8), 2.4, size_y=0.2)
    light("AREA", (0.95, 2.84, -4.2), 140, (0.90, 0.96, 1.0), 1.1, size_y=0.05)
    light("AREA", (0.5, 3.4, 6.0), 200, (0.80, 0.90, 1.0), 5, look=(0, 0.8, -1))


FR = {
    "shell": lambda: pbr("Fridge enamel", (0.72, 0.76, 0.72), 0.32),
    "liner": lambda: pbr("Fridge liner", (0.86, 0.88, 0.88), 0.42),
    "steel": lambda M: M["Buffed steel"],
}


def GLOW(color, strength, name):
    return pbr(name, color, 0.4, emit=color, emit_strength=strength)


TRI_BUDGET = {"food_lime": 900, "food_ginger": 1400, "yellow_onion": 900, "brass_pot": 1800, "plastic_monobloc": 1900, "dining_chair_02": 5200,
              "small_lpg": 3200, "plastic_crate": 5000, "plastic_broom": 4200, "strawberry": 9000, "carrot_cake": 6000, "CashRegister": 7000}


def slim():
    """Trim dense meshes the camera never sees closer than about a metre."""
    for o in [o for o in bpy.data.objects if o.type == "MESH"]:
        tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
        names = " ".join(m.name for m in o.data.materials if m)
        for k, n in TRI_BUDGET.items():
            if k in names and tris > n * 1.15:
                decimate([o], n)
                break
        else:
            if any(s in names for s in ("Buffed steel", "Enamel", "Jade tile", "Old red")) and tris > 6000 and len(o.data.polygons):
                decimate([o], int(tris * 0.55))


VIEWS = {
    "dhaba": {"entry": ((0.35, 1.6, 3.7), (0, 1.35, -1)), "counter": ((0.2, 1.6, -1.5), (0.1, 0.9, 0)), "kitchen": ((-2.3, 1.6, -3.1), (-0.2, 0.9, -5.2)),
              "nook": ((-1.2, 1.5, -5.0), (0.9, 0.9, -3.6)), "store": ((-1.4, 0.95, -3.9), (-2.9, 0.4, -4.7)), "sink": ((1.4, 1.6, -1.1), (2.4, 0.9, -2.2)), "out": ((-0.6, 1.6, -1.4), (0.3, 1.5, 4))},
    "cafe": {"entry": ((0.0, 1.6, 3.7), (0, 1.35, -1)), "counter": ((1.9, 1.6, -0.9), (-0.5, 0.95, -1.9)), "kitchen": ((2.4, 1.6, -3.0), (0.3, 0.8, -5.3)),
             "wash": ((0.7, 1.6, -4.0), (3.0, 0.9, -4.6)), "rack": ((0.3, 0.95, -4.0), (-1.1, 0.5, -4.1)), "out": ((-0.6, 1.6, -1.2), (0.3, 1.5, 4))},
}

if __name__ == "__main__":
    venue = sys.argv[1]
    views = sys.argv[2].split(",") if len(sys.argv) > 2 else list(VIEWS[venue])
    reset()
    {"dhaba": build_dhaba, "cafe": build_cafe}[venue](layout(venue))
    for o in bpy.data.objects:
        if o.type == "MESH" and "zone" not in o:
            o["zone"] = "FOH"
    for o in [o for o in bpy.data.objects if o.type == "MESH" and not o.data.polygons]:
        bpy.data.objects.remove(o)
    slim()
    tris = sum(len(p.vertices) - 2 for o in bpy.data.objects if o.type == "MESH" for p in o.data.polygons)
    print("objects", len(bpy.data.objects), "tris", tris, "mats", len(bpy.data.materials))
    bpy.ops.wm.save_as_mainfile(filepath=str(WORK / f"{venue}.blend"), compress=False)
    if views != ["none"]:
        shrink_images(512)
        bpy.context.scene.view_settings.view_transform = "AgX"
        bpy.context.scene.view_settings.look = "AgX - Medium High Contrast"
        for n in views:
            camera(*VIEWS[venue][n], 60, (800, 450))
            render(WORK / f"{venue}-{n}.png", 20)
    print("done")
