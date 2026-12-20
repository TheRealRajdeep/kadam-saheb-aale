"""Evidence props in both states, field kits and first-person pieces → .art/work/props.blend
Each top-level empty is one attachable group in anchor space: origin on the surface, facing +Z."""
import math
import random
import sys

sys.path.insert(0, __file__.rsplit("props.py", 1)[0])
from props_base import *  # noqa: E402,F403
from venue import framed_sign, sign_mat  # noqa: E402

GROUPS = {}


def group(name, objs, **sub):
    """Register objects under an empty. `sub` maps a node name to (pivot, objects) that animate on their own."""
    root = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(root)
    GROUPS[name] = root
    for part, (pivot, members) in {"": ((0, 0, 0), objs), **sub}.items():
        parent = root
        if part:
            parent = bpy.data.objects.new(f"{name}:{part}", None)
            bpy.context.scene.collection.objects.link(parent)
            parent.parent = root
            parent.location = g2b(pivot)
        for o in members:
            o.data.transform(Matrix.Translation(-g2b(pivot)))
            o["part"] = f"{name}:{part}"
            o.parent = parent


# ---------------------------------------------------------------- pest

def sacks(spread):
    """The pack's two sacks, separated so the floor between them can be inspected."""
    left, right = [], []
    for o in pack("Kitchen/dry-store-sacks.glb", name="sacks"):
        c = copies([o])[0]
        cut(o, lambda lo, hi: (lo[0] + hi[0]) / 2 > 0.03)
        cut(c, lambda lo, hi: (lo[0] + hi[0]) / 2 <= 0.03)
        for obj, side in ((o, left), (c, right)):
            if obj.data.polygons:
                side.append(obj)
            else:
                bpy.data.objects.remove(obj)
    move(left, (-spread[0], 0, 0))
    move(right, (spread[1], 0, 0))
    return left, right


def cloth_of(objs):
    return next(o for o in objs if "Sacking" in o.name)


def station_pest(M):
    for state in ("clear", "violation"):
        left, right = sacks((0.08, 0.10))
        objs = left + right + [shadow(M, 0.62, 0.56, (-0.30, 0.002, 0)), shadow(M, 0.62, 0.56, (0.36, 0.003, 0))]
        if state == "violation":
            body = cloth_of(right)
            torn, hit = tear(M, body, (0.20, 0.17, 0.12), 0.042, body.data.materials[0])
            objs += torn + [flour_pile(M, (hit[0] - 0.045, 0.001, hit[2] + 0.05), 0.095, 0.034)]
            objs += droppings(M, [(0.01, 0.05, 13, 0.04), (-0.02, -0.07, 9, 0.03), (0.04, 0.17, 8, 0.04)]) + [decal("dust", (0.02, 0.0018, 0.05), (0.36, 0.42), M["dust"], 0.4)]
        group(f"pest/{state}", objs)

    for state in ("clear", "violation"):
        left, bag = sacks((0, 0))
        remove(left)
        place(bag, (0, 0, 0), scale=0.37)
        center(bag)
        move(bag, (0.34, 0, 0.02))
        objs = bag + [box("crate", (-0.50, 0.0, -0.14), (-0.26, 0.19, 0.12), M["cardboard"], 0.004, 0.4),
                      box("crate-tape", (-0.405, 0.005, -0.141), (-0.355, 0.1908, 0.1208), M["paper"], 0.001, 0.4),
                      shadow(M, 0.26, 0.26, (0.34, 0.002, 0.02)), shadow(M, 0.38, 0.40, (-0.38, 0.002, -0.01))]
        if state == "violation":
            body = cloth_of(bag)
            torn, hit = tear(M, body, (0.26, 0.08, 0.06), 0.022, body.data.materials[0])
            objs += torn + [flour_pile(M, (hit[0] - 0.03, 0.001, hit[2] + 0.03), 0.065, 0.02)]
            objs += droppings(M, [(0.02, 0.12, 13, 0.05), (-0.12, 0.05, 8, 0.035), (0.12, 0.22, 8, 0.04)], 6) + [decal("dust", (0.04, 0.0018, 0.12), (0.46, 0.36), M["dust"], 0.3)]
        group(f"pestRack/{state}", objs)


# ---------------------------------------------------------------- hands

def station_hands(M):
    x, y, z = -0.16, 1.06, -0.235
    w, h, d = 0.088, 0.17, 0.07
    for state in ("clear", "violation"):
        level = y + h * (0.80 if state == "clear" else 0.085)
        o = [box("soap-plate", (x - w / 2 - 0.006, y - 0.02, z), (x + w / 2 + 0.006, y + h + 0.012, z + 0.010), M["hdpe"], 0.004),
             box("soap-cap", (x - w / 2 - 0.003, y + h - 0.006, z + 0.008), (x + w / 2 + 0.003, y + h + 0.012, z + d + 0.006), M["hdpe"], 0.006),
             box("soap-base", (x - w / 2 - 0.003, y - 0.012, z + 0.008), (x + w / 2 + 0.003, y + 0.012, z + d + 0.006), M["hdpe"], 0.006),
             box("soap-tank", (x - w / 2, y + 0.008, z + 0.010), (x + w / 2, y + h - 0.002, z + d), M["clear"], 0.008),
             tube("soap-nozzle", [(x, y - 0.010, z + 0.052), (x, y - 0.030, z + 0.056)], 0.006, M["steel"], 10),
             box("soap-liquid", (x - w / 2 + 0.005, y + 0.013, z + 0.014), (x + w / 2 - 0.005, level, z + d - 0.006), M["soap"], 0.003)]
        lever = [box("lever", (x - 0.026, y - 0.016, z + d + 0.004), (x + 0.026, y + 0.030, z + d + 0.014), M["steel"], 0.004)]
        group(f"hands/{state}", o, soap_lever=((x, y + 0.03, z + d + 0.004), lever))


# ---------------------------------------------------------------- waste

def bin_parts():
    parts = ph("metal_trash_can", only={"metal_trash_can", "metal_trash_can_handle_left", "metal_trash_can_handle_right"}, name="bin")
    lid = ph("metal_trash_can", only={"metal_trash_can_lid"}, name="lid")
    lo, hi = bounds(parts)
    for objs in (parts, lid):
        move(objs, (-(lo[0] + hi[0]) / 2, -lo[1], -(lo[2] + hi[2]) / 2))
        place(objs, (0, 0, 0), scale=0.72)
    return parts, lid


def lay_lid_flat(lid, rim):
    """The scanned lid leans on the can. Find its plane and seat it on the rim, handle up."""
    me = lid.data
    pts = np.array([v.co[:] for v in me.vertices])
    c = pts.mean(0)
    axis = Vector(np.linalg.svd(pts - c)[2][2])
    me.transform(axis.rotation_difference(Vector((0, 0, 1))).to_matrix().to_4x4() @ Matrix.Translation(-Vector(c)))
    z = np.array([v.co.z for v in me.vertices])
    if z.max() < -z.min():
        me.transform(Matrix.Rotation(PI, 4, "X"))
        z = -z
    me.transform(Matrix.Translation((0, 0, rim - z.min() - 0.022)))


def station_waste(M):
    parts, lid = bin_parts()
    lay_lid_flat(lid[0], max(v.co.z for o in parts for v in o.data.vertices))
    group("waste/clear", parts + lid + [shadow(M, 0.66, 0.66)])

    parts, lid = bin_parts()
    objs = parts + place(lid, (-0.05, 0, 0.02)) + [shadow(M, 0.66, 0.66), shadow(M, 0.34, 0.5, (-0.36, 0.003, 0.02))]
    bag = center(ph("trashbag"))
    decimate(bag, 3000)
    objs += place(bag, (0.0, 0.34, 0.0), scale=0.66)
    rnd = random.Random(11)
    protos = []
    for slug, only, tris in (("bananas", {"bananas_a"}, 900), ("bananas", {"bananas_c"}, 900), ("lemon", None, 500), ("food_apple_01", None, 600),
                             ("croissant", None, 900), ("hamburger_buns", {"hamburger_buns_01"}, 600)):
        p = center(ph(slug, only=only))
        decimate(p, tris)
        protos.append(p)
    on_top = [(0, 0.10, 0.655, 0.06), (2, -0.09, 0.665, 0.08), (3, 0.02, 0.70, -0.05), (4, -0.02, 0.69, 0.11), (5, 0.12, 0.64, -0.07), (1, -0.10, 0.66, -0.04)]
    on_floor = [(1, 0.26, 0.0, 0.30), (2, 0.07, 0.0, 0.37), (4, -0.16, 0.0, 0.33), (3, 0.33, 0.0, 0.12), (5, 0.19, 0.0, 0.44), (0, -0.02, 0.0, 0.47)]
    for k, x, y, z in on_top + on_floor:
        objs += place(copies(protos[k]), (x, y, z), yaw=rnd.random() * 6, pitch=rnd.uniform(-0.3, 0.3) if y else 0)
    for p in protos:
        remove(p)
    for i, (x, y, z, r) in enumerate(((0.05, 0.66, 0.13, 0.035), (-0.13, 0.68, 0.02, 0.04), (0.30, 0.028, 0.22, 0.034), (-0.04, 0.026, 0.40, 0.03))):
        objs.append(crumple((x, y, z), r, M["paper"], i))
    for _ in range(26):
        a, r = rnd.uniform(-0.5, 2.4), rnd.uniform(0.24, 0.50)
        scrap = slice_disc(rnd.uniform(0.008, 0.016), 0.003, M[rnd.choice(("onion", "tomato", "cucumber"))], "scrap")
        objs += place([scrap], (r * math.cos(a), 0.003, r * math.sin(a)), yaw=rnd.random() * 6, pitch=rnd.uniform(-0.3, 0.3))
    objs.append(decal("spill", (0.12, 0.004, 0.32), (0.62, 0.46), M["spill"], 0.4))
    group("waste/violation", objs)


# ---------------------------------------------------------------- board

def prep_log(M, pos, yaw=0.0):
    b = center(ph("clipboard"))
    place(b, (0, 0, 0), scale=0.62)
    sheet = quad("log-sheet", (0, 0, 0), (0.122, 0.165), 0, M["board_log"])
    rotate([sheet], pitch=-PI / 2)
    place([sheet], (0, 0.0062, 0.012))
    objs = b + [sheet]
    rotate(objs, pitch=0.16)
    move(objs, (0, 0.017, 0))
    return place(objs, pos, yaw=yaw)


def knife(pos, yaw):
    k = ph("fish_knife")
    rotate(k, pitch=PI / 2)
    rotate(k, roll=PI / 2)
    center(k)
    return place(k, pos, yaw=yaw)


def station_board(M):
    o = []
    for m, x in ((M["red"], -0.24), (M["green"], 0.07)):
        o += [box("board", (x - 0.14, 0, -0.095), (x + 0.14, 0.014, 0.115), m, 0.004, 0.3), shadow(M, 0.36, 0.28, (x, 0.0015, 0.01))]
    o += place(chicken_pile(M, 4, 0.07, 3), (-0.24, 0.014, 0.0)) + place(salad(M, 14, 0.09, 0.06), (0.06, 0.014, 0.0))
    o += knife((-0.24, 0.016, 0.085), 0.1) + knife((0.07, 0.016, 0.092), -0.1) + prep_log(M, (0.31, 0, 0.0), -0.12)
    group("board/clear", o)

    wood = center(ph("wooden_cutting_board"))
    place(wood, (0.045, 0, 0.012), scale=0.80)
    decimate(wood, 1600)
    top = bounds(wood)[1][1]
    o = wood + [shadow(M, 0.48, 0.30, (0.04, 0.0015, 0.01)), shadow(M, 0.27, 0.24, (-0.29, 0.0015, 0)),
                decal("stain", (-0.06, top + 0.0008, 0.02), (0.17, 0.12), M["juice"], 0.5), decal("stain", (0.09, top + 0.0009, -0.03), (0.15, 0.11), M["juice"], 2.1)]
    o += place(salad(M, 15, 0.085, 0.055, 5), (0.075, top, 0.005)) + place([drumstick(M, 31, 0.5)], (-0.10, top, -0.035))
    o += place([tray(0.20, 0.17, 0.035, M["steel"])] + place(chicken_pile(M, 3, 0.05, 6), (0, 0.008, 0)), (-0.29, 0, 0.0))
    o += knife((-0.02, top + 0.002, 0.085), 0.2) + prep_log(M, (0.31, 0, 0.0), -0.12)
    group("board/violation", o)


# ---------------------------------------------------------------- storage

def sealed_tub(M, w, d, h):
    return [box("tub", (-w / 2, 0.001, -d / 2), (w / 2, h, d / 2), M["clear"], 0.014),
            box("tub-lid", (-w / 2 - 0.006, h - 0.012, -d / 2 - 0.006), (w / 2 + 0.006, h + 0.012, d / 2 + 0.006), M["lid"], 0.008)]


def open_bowl(M, r, h, food):
    return [bowl(r, h, M["steel"]), fill(r * 0.90, h * 0.8, M[food])]


def station_storage(M):
    for name, shelves, head, H, D in (("storage", (0.139, 0.526, 0.886, 1.246), 0.15, 1.75, 0.34), ("storageLow", (0.139, 0.326, 0.556), 0.11, 0.85, 0.33)):
        floor, low, high = shelves[:3]
        clear = place(sealed_tub(M, 0.30, 0.22, 0.10) + place(chicken_pile(M, 5, 0.085, 7), (0, 0.008, 0)), (-0.10, floor, 0.02))
        clear += place(dabba(0.095, head * 0.75, M["steel"]), (-0.17, low, -0.02)) + place(open_bowl(M, 0.10, head * 0.62, "curry"), (0.08, low, 0.02))
        clear += place(dabba(0.085, head, M["steel"]), (-0.12, high, -0.02)) + place(open_bowl(M, 0.085, 0.055, "chutney"), (0.13, high, 0.05))

        bad = place([tray(0.34, 0.24, 0.04, M["steel"])] + place(chicken_pile(M, 6, 0.11, 8), (0, 0.008, 0)), (-0.03, high, 0.04))
        bad += [decal("drip-pool", (-0.04, high + 0.0075, 0.04), (0.28, 0.19), M["juice"])]
        bad += place(open_bowl(M, 0.10, 0.06, "chutney"), (-0.02, low, 0.08)) + [decal("drip-in", (-0.005, low + 0.0555, 0.10), (0.075, 0.06), M["juice"], 1.0)]
        for x, z, L in ((-0.02, 0.163, 0.046), (0.02, 0.162, 0.066), (-0.07, 0.162, 0.034), (0.05, 0.163, 0.028)):
            bad.append(tube("streak", [(x, high + 0.012, z), (x + 0.002, high - L * 0.5, z + 0.001), (x, high - L, z)], 0.0013, M["droplet"], 8))
            bad += place([lathe("bead", [(0, -0.0052), (0.0036, -0.003), (0.0040, 0), (0.0024, 0.0044), (0, 0.0075)], M["droplet"], steps=12)], (x, high - L, z))
        bad += place(dabba(0.075, head * 0.8, M["steel"]), (0.19, low, -0.02))
        bad += place(dabba(0.10, head * 0.8, M["steel"]), (-0.14, floor, -0.02)) + place(open_bowl(M, 0.09, head * 0.6, "curry"), (0.12, floor, 0.02))

        for top in shelves[3:]:
            extra = place(dabba(0.09, 0.13, M["steel"]), (-0.14, top, -0.02)) + place(sealed_tub(M, 0.22, 0.18, 0.09) + place(salad(M, 12, 0.07, 0.05), (0, 0.01, 0)), (0.14, top, 0.0))
            clear += extra
            bad += copies(extra)
        group(f"{name}/clear", clear)
        group(f"{name}/violation", bad)

        z0 = D - 0.048
        tall = name == "storage"
        d = [box("door", (-0.35, 0.095, z0), (0.35, H, z0 + 0.052), M["enamel"] if tall else M["steel"], 0.012),
             box("door-liner", (-0.30, 0.15, z0 - 0.012), (0.30, H - 0.05, z0 + 0.004), M["liner"], 0.008)]
        for a, b in (((-0.335, 0.11), (-0.312, H - 0.015)), ((0.312, 0.11), (0.335, H - 0.015)), ((-0.335, 0.11), (0.335, 0.133)), ((-0.335, H - 0.038), (0.335, H - 0.015))):
            d.append(box("gasket", (*a, z0 - 0.012), (*b, z0 + 0.002), M["gasket"], 0.004))
        hy = 1.05 if tall else 0.58
        d.append(tube("door-handle", [(-0.29, hy - 0.13, z0 + 0.05), (-0.29, hy - 0.12, z0 + 0.088), (-0.29, hy + 0.12, z0 + 0.088), (-0.29, hy + 0.13, z0 + 0.05)], 0.010, M["steel"], 14))
        for y in (0.45, 0.95) if tall else (0.30,):
            d.append(box("door-bin", (-0.27, y, z0 - 0.085), (0.27, y + 0.008, z0 - 0.010), M["liner"], 0.003))
            d.append(tube("door-rail", [(-0.27, y + 0.004, z0 - 0.082), (-0.27, y + 0.06, z0 - 0.082), (0.27, y + 0.06, z0 - 0.082), (0.27, y + 0.004, z0 - 0.082)], 0.003, M["steel"], 8))
        bottles = pack("Kitchen/soda-bottles.glb", name="door-bottles")
        decimate(bottles, 400)
        d += place(bottles, (0.0, 0.458 if tall else 0.308, z0 - 0.045), scale=0.95)
        group(f"{name}/door", [], fridge_door=((0.35, 0, z0 + 0.026), d))


# ---------------------------------------------------------------- date, paneer

def station_date(M):
    w, d, h = 0.20, 0.15, 0.155
    o = [box("tub", (-w / 2, 0.001, -d / 2), (w / 2, h, d / 2), M["hdpe"], 0.016, 0.3),
         box("tub-band", (-w / 2 - 0.004, h - 0.016, -d / 2 - 0.004), (w / 2 + 0.004, h - 0.004, d / 2 + 0.004), M["hdpe"], 0.004),
         box("tub-lid", (-w / 2 - 0.007, h - 0.004, -d / 2 - 0.007), (w / 2 + 0.007, h + 0.010, d / 2 + 0.007), M["lid"], 0.006),
         quad("label", (0, h * 0.47, d / 2 + 0.0012), (0.152, 0.108), 0, M["date_label"]), shadow(M, 0.32, 0.27)]
    card = [box("card-block", (-0.035, 0, -0.012), (0.035, 0.014, 0.012), M["timber"], 0.003, 0.2),
            box("card-back", (-0.048, 0.013, -0.0012), (0.048, 0.091, 0.0012), M["paper"], 0), quad("shift", (0, 0.052, 0.002), (0.096, 0.076), 0, M["date_shift"])]
    group("date/base", o + place(card, (0.165, 0, 0.055), yaw=-0.22) + [shadow(M, 0.14, 0.08, (0.165, 0.0015, 0.05))])


def station_paneer(M):
    t = pack("Kitchen/paneer-thali.glb", name="thali")
    place(t, (0, 0, 0), scale=0.86)
    card = [box("card-block", (-0.03, 0, -0.01), (0.03, 0.012, 0.01), M["timber"], 0.002, 0.2), box("card-back", (-0.05, 0.011, -0.001), (0.05, 0.061, 0.001), M["paper"], 0),
            quad("pure", (0, 0.036, 0.0018), (0.098, 0.049), 0, sign_mat("purepaneer"))]
    group("paneer/base", t + place(card, (0.17, 0, -0.04), yaw=-0.2) + [shadow(M, 0.38, 0.38)])


# ---------------------------------------------------------------- kits

def sample_case(M):
    return place(pack("Field-kit/sample-case.glb", name="case"), (-0.36, 0, -0.07), yaw=0.22) + [shadow(M, 0.36, 0.34, (-0.36, 0.0015, -0.06))]


def kit_water(M):
    vx, vz, r, h = -0.205, 0.085, 0.0135, 0.100
    stand = [box("stand", (vx - 0.03, 0, vz - 0.022), (vx + 0.03, 0.012, vz + 0.022), M["black"], 0.003)]
    for s in (-1, 1):
        stand.append(tube("stand-arm", [(vx + s * 0.024, 0.01, vz), (vx + s * 0.024, 0.055, vz), (vx + s * 0.0145, 0.055, vz)], 0.002, M["steel"], 8))
    vial = [lathe("vial", [(0, 0.012), (r * 0.7, 0.013), (r, 0.020), (r, h), (r + 0.0015, h + 0.002), (r - 0.0012, h + 0.002), (r - 0.0014, 0.021), (0, 0.0145)], M["clear"], (vx, 0, vz), 24)]
    water = [lathe("vial-water", [(0, 0), (r - 0.002, 0.002), (r - 0.0016, 0.004), (r - 0.0016, 0.066), (0, 0.066)], M["water"], (vx, 0.0155, vz), 24)]
    cup = pack("Kitchen/steel-tumbler.glb", name="pour-cup")
    decimate(cup, 1500)
    place(cup, (0, 0, 0), scale=0.80)
    cx, cz = -0.085, 0.105
    cart = [box("cartridge", (cx - 0.045, 0, cz - 0.032), (cx + 0.045, 0.016, cz + 0.032), M["hdpe"], 0.005), box("cart-well", (cx - 0.039, 0.0152, cz - 0.026), (cx + 0.039, 0.0165, cz + 0.026), M["black"], 0.002)]
    cart.append(decal("screen", (cx, 0.0172, cz), (0.074, 0.048), M["cartridge_screen"]))
    group("kit/water", sample_case(M) + stand + vial + cart + [shadow(M, 0.14, 0.11, (cx, 0.0012, cz)), shadow(M, 0.10, 0.08, (vx, 0.0012, vz))],
          vial_water=((vx, 0.0155, vz), water), pour_cup=((0, 0, 0), cup))


def kit_paneer(M):
    dx, dz = -0.175, 0.095
    dish = place([bowl(0.040, 0.016, M["hdpe"], "dish")], (dx, 0, dz))
    crumb = box("crumb", (-0.017, 0, -0.015), (0.017, 0.018, 0.015), M["sample"], 0.004, 0.06, 3)
    displace(crumb, 0.003, 60, 3)
    place([crumb], (dx, 0.006, dz))
    pool = lathe("iodine-pool", [(0, 0.0016), (0.020, 0.0014), (0.027, 0.0)], M["iodine"], (dx, 0.0078, dz), 24)
    dropper = [lathe("dropper", [(0, 0), (0.0016, 0.0005), (0.0020, 0.018), (0.0048, 0.026), (0.0048, 0.062), (0.0052, 0.064)], M["clear"], steps=14),
               lathe("dropper-fill", [(0, 0.004), (0.0012, 0.005), (0.0034, 0.027), (0.0036, 0.044), (0, 0.044)], M["iodine"], steps=12),
               lathe("dropper-bulb", [(0.0062, 0.060), (0.0066, 0.070), (0.0080, 0.074), (0.0084, 0.090), (0.0060, 0.102), (0, 0.106)], M["gasket"], steps=18)]
    group("kit/paneer", sample_case(M) + dish + [shadow(M, 0.13, 0.13, (dx, 0.0012, dz))],
          paneer_sample=((dx, 0.006, dz), [crumb]), iodine_pool=((dx, 0.0078, dz), [pool]), dropper=((0, 0, 0), dropper))


# ---------------------------------------------------------------- chemicals

def station_chemicals(M):
    w, d, h, zb = 0.80, 0.40, 0.84, -0.225
    z1, sy = zb + d, 1.34
    P, Tm = M["paint"], M["timber"]
    cab = [box("cab-top", (-w / 2 - 0.015, h - 0.03, zb), (w / 2 + 0.015, h, z1 + 0.015), Tm, 0.006), box("cab-back", (-w / 2, 0.05, zb), (w / 2, h - 0.03, zb + 0.014), P, 0.002, 1.2),
           box("cab-l", (-w / 2, 0.0, zb), (-w / 2 + 0.02, h - 0.03, z1), P, 0.003, 1.2), box("cab-r", (w / 2 - 0.02, 0, zb), (w / 2, h - 0.03, z1), P, 0.003, 1.2),
           box("cab-mid", (-w / 2 + 0.02, 0.40, zb + 0.014), (w / 2 - 0.02, 0.416, z1 - 0.03), P, 0.002, 1.2), box("cab-floor", (-w / 2, 0.07, zb), (w / 2, 0.09, z1 - 0.01), P, 0.002, 1.2),
           box("cab-kick", (-w / 2 + 0.02, 0.0, z1 - 0.05), (w / 2 - 0.02, 0.072, z1 - 0.035), Tm, 0.002), shadow(M, 1.02, 0.60, (0, 0.002, zb + d / 2))]
    for s in (-1, 1):
        x0, x1 = (-w / 2 + 0.022, -0.003) if s < 0 else (0.003, w / 2 - 0.022)
        y0, y1, f = 0.095, h - 0.036, 0.052
        for a, b in (((x0, y0), (x0 + f, y1)), ((x1 - f, y0), (x1, y1)), ((x0 + f, y0), (x1 - f, y0 + f)), ((x0 + f, y1 - f), (x1 - f, y1))):
            cab.append(box("cab-frame", (*a, z1 - 0.008), (*b, z1 + 0.012), P, 0.003, 1.2))
        cab.append(box("cab-glass", (x0 + f - 0.004, y0 + f - 0.004, z1 + 0.0005), (x1 - f + 0.004, y1 - f + 0.004, z1 + 0.0035), M["clear"], 0))
        knob = lathe("cab-knob", [(0.006, 0), (0.005, 0.010), (0.011, 0.018), (0.010, 0.025), (0, 0.027)], M["brass"], steps=18)
        rotate([knob], pitch=PI / 2)
        cab += place([knob], (s * 0.030, 0.47, z1 + 0.012))
    cab += framed_sign("cleaning", (0, 1.02, zb + 0.014), (0.36, 0.18), 0, Tm)
    cab.append(box("wall-shelf", (-0.36, sy - 0.022, zb - 0.005), (0.36, sy, zb + 0.20), Tm, 0.005))
    for x in (-0.26, 0.26):
        cab += [box("bracket", (x - 0.01, sy - 0.16, zb), (x + 0.01, sy - 0.02, zb + 0.012), M["iron"], 0.002), tube("bracket-arm", [(x, sy - 0.15, zb + 0.01), (x, sy - 0.026, zb + 0.16)], 0.006, M["iron"], 8)]

    def bottles(spots):
        out = []
        for slug, x, y, z, yaw, tris in spots:
            b = center(ph(slug))
            decimate(b, tris)
            out += place(b, (x, y, z), yaw=yaw)
        return out
    z = zb + 0.17
    group("chemicals/clear", copies(cab) + bottles((
        ("all_purpose_cleaner", -0.26, 0.416, z, 0.1, 1800), ("bleach_bottle", -0.10, 0.416, z + 0.02, -0.2, 1500), ("multi_cleaner_bottle", 0.12, 0.416, z, 0.2, 1500),
        ("drain_cleaner", 0.27, 0.416, z, -0.1, 1500), ("multi_cleaner_5_litre", -0.2, 0.09, z, 0.1, 1500), ("cleaner_tin_01", 0.15, 0.09, z + 0.03, 0.4, 1200))))

    o = cab + bottles((("bleach_bottle", -0.14, 0.416, z, -0.2, 1500), ("multi_cleaner_5_litre", 0.18, 0.09, z, 0.1, 1500)))
    fallen = center(ph("multi_cleaner_bottle"))
    decimate(fallen, 2000)
    rotate(fallen, roll=PI / 2 + 0.05)
    center(fallen)
    place(fallen, (0.09, sy, zb + 0.13), yaw=-0.35)
    nx = bounds(fallen)[0][0] - 0.005
    o += fallen + [decal("leak", (nx, sy + 0.0015, zb + 0.14), (0.20, 0.13), M["leak"], 0.3)]
    for dx, L in ((0, 0.07), (0.018, 0.04), (-0.022, 0.028)):
        o.append(tube("leak-run", [(nx + dx, sy + 0.001, zb + 0.196), (nx + dx, sy - 0.004, zb + 0.2015), (nx + dx, sy - 0.024 - L * 0.1, zb + 0.2015)], 0.0026, M["leakdrop"], 8))
    rice = lathe("rice", [(0, 0.030), (0.04, 0.028), (0.08, 0.020), (0.105, 0.010), (0.115, 0.0)], M["rice"], steps=32, uv=0.16)
    displace(rice, 0.010, 22, 4)
    for v in rice.data.vertices:
        v.co.x *= 1.18
        v.co.y *= 0.84
    place([rice], (0, 0.010, 0))
    o += place([tray(0.30, 0.22, 0.05, M["steel"]), rice, decal("leak-in", (0, 0.042, 0.02), (0.13, 0.11), M["leak"], 0.7)], (nx, h, zb + 0.185))
    o.append(shadow(M, 0.40, 0.31, (nx, h + 0.0015, zb + 0.185)))
    group("chemicals/violation", o)
    GROUPS["chemicals/violation"]["drip_x"] = nx


# ---------------------------------------------------------------- display

def station_display(M):
    def pastries():
        out = [tray(0.40, 0.28, 0.022, M["steel"]), shadow(M, 0.52, 0.40)]
        c = center(ph("croissant"))
        decimate(c, 900)
        b = center(ph("hamburger_buns", only={"hamburger_buns_02"}))
        decimate(b, 700)
        for x, y, z, yaw in ((-0.09, 0.010, -0.07, 0.3), (0.09, 0.010, -0.06, -0.2), (-0.10, 0.010, 0.03, 0.1), (0.00, 0.050, 0.045, 0.5)):
            out += place(copies(c), (x, y, z), yaw=yaw, scale=0.82)
        for x, y, z in ((0.11, 0.010, 0.045), (0.02, 0.045, -0.005), (-0.005, 0.010, 0.09)):
            out += place(copies(b), (x, y, z), yaw=x * 30, scale=0.78)
        remove(c + b)
        return out

    at = (0.90, 0.922, 0.05)
    group("display/violation", place(pastries(), at))
    dome = [box("cover", (-0.205, 0.004, -0.145), (0.205, 0.185, 0.145), M["clear"], 0.022, segments=4),
            lathe("cover-knob", [(0.006, 0.184), (0.006, 0.196), (0.014, 0.206), (0.012, 0.216), (0, 0.219)], M["brass"], steps=20)]
    for z in (-0.145, 0.145):
        dome.append(tube("cover-edge", [(-0.2, 0.006, z), (0.2, 0.006, z)], 0.0035, M["brass"], 8))
    for x in (-0.205, 0.205):
        dome.append(tube("cover-edge", [(x, 0.006, -0.14), (x, 0.006, 0.14)], 0.0035, M["brass"], 8))
    group("display/clear", place(pastries() + dome, at))

    body = [lathe("fly", [(0, -0.0042), (0.0017, -0.0030), (0.0022, -0.0005), (0.0019, 0.0016), (0.0012, 0.0024), (0.0017, 0.0034), (0.0011, 0.0048), (0, 0.0052)], M["fly"], steps=10)]
    rotate(body, pitch=PI / 2)
    wings = []
    for s in (-1, 1):
        w = decal("wing", (0, 0, 0), (0.0026, 0.0068), M["wing"])
        wings += place([w], (s * 0.0024, 0.0016, -0.0032), yaw=s * 0.42)
    group("fly", place(body + wings, (0, 0.0022, 0), scale=1.35))


# ---------------------------------------------------------------- first person

def sculpt_hand(M):
    """Right hand gripping a vertical bar through the origin, thumb side up, sculpted from metaballs."""
    mb = bpy.data.metaballs.new("hand")
    mb.resolution, mb.threshold = 0.0042, 0.35
    ob = bpy.data.objects.new("hand", mb)
    bpy.context.scene.collection.objects.link(ob)

    def limb(pts, r0, r1):
        seg = [(Vector(a), Vector(b)) for a, b in zip(pts, pts[1:])]
        total, done = sum((b - a).length for a, b in seg), 0.0
        for a, b in seg:
            n = max(2, int((b - a).length / 0.0055))
            for i in range(n + 1):
                e = mb.elements.new()
                e.co = g2b(a.lerp(b, i / n))
                e.radius = (r0 + (r1 - r0) * (done + (b - a).length * i / n) / total) * 1.55
            done += (b - a).length

    for i, (y, s) in enumerate(((0.031, 1.0), (0.010, 1.05), (-0.011, 1.0), (-0.031, 0.86))):
        angles = (-2.75, -2.1, -1.35, -0.55, 0.30, 1.05, 1.62)[: 7 if i < 3 else 6]
        limb([((0.033 + 0.002 * math.cos(a)) * math.cos(a), y - 0.002 * i, -(0.033 + 0.002 * math.cos(a)) * math.sin(a)) for a in angles], 0.0098 * s, 0.0076 * s)
    for y in (-0.030, -0.010, 0.010, 0.030):
        limb([(-0.034, y, 0.010), (-0.037, y * 0.95, 0.034), (-0.034, y * 0.85, 0.058)], 0.013, 0.0145)
    limb([(-0.030, 0.026, 0.050), (-0.018, 0.044, 0.034), (0.004, 0.056, 0.022), (0.022, 0.058, 0.006)], 0.0140, 0.0088)
    limb([(-0.034, 0.0, 0.058), (-0.036, -0.004, 0.085), (-0.037, -0.006, 0.115)], 0.0195, 0.0185)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(ob)
    bm = bmesh.new()
    bm.from_mesh(me)
    for _ in range(3):
        bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=0.35, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.normal_update()
    cube_uv(bm, 0.12)
    hand = link("hand", bm, M["skin"])
    decimate([hand], 5200)
    return hand


def first_person(M):
    torch = pack("Field-kit/inspection-torch.glb", name="torch")
    decimate(torch, 2600)
    group("fp/torch", torch)
    group("fp/notes", pack("Field-kit/field-notes.glb", name="notes"))

    hand = sculpt_hand(M)
    # Forearm, rolled cuff and watch are built along +Y, then swung from the wrist toward the camera.
    fore = lathe("forearm", [(0.0215, 0.0), (0.0230, 0.02), (0.0262, 0.06), (0.0300, 0.11), (0.0335, 0.17)], M["skin"], steps=30, uv=0.12)
    cuff = lathe("cuff", [(0.0330, 0.118), (0.0392, 0.113), (0.0405, 0.118), (0.0402, 0.150), (0.0385, 0.154), (0.0400, 0.158), (0.0412, 0.164),
                          (0.0410, 0.196), (0.0400, 0.200), (0.0440, 0.215), (0.0470, 0.30)], M["cloth"], steps=36, uv=0.1)
    displace(cuff, 0.0032, 30, 5)
    strap = lathe("watch-strap", [(0.0236, 0.026), (0.0256, 0.0265), (0.0260, 0.036), (0.0258, 0.0445), (0.0240, 0.045)], M["watch"], steps=36, uv=0.1)
    face = [lathe("watch-case", [(0, 0), (0.0165, 0), (0.0182, 0.002), (0.0182, 0.0062), (0.0168, 0.0080), (0.0152, 0.0074), (0, 0.0074)], M["watch"], steps=36),
            box("watch-hand", (-0.0006, 0.0078, -0.010), (0.0006, 0.0082, 0.0), M["hdpe"], 0), box("watch-hand", (0.0, 0.0078, -0.0006), (0.0072, 0.0082, 0.0006), M["hdpe"], 0)]
    for i in range(12):
        face += place([box("tick", (-0.0004, 0.0076, -0.0138), (0.0004, 0.0079, -0.0118), M["hdpe"], 0)], (0, 0, 0), yaw=i / 12 * 2 * PI)
    rotate(face, roll=PI / 2)
    move(face, (-0.0235, 0.0355, 0))
    arm = [fore, cuff]
    swing = g2b(Vector((0.10, -0.16, 1.0)).normalized()).to_track_quat("Z", "X").to_matrix().to_4x4()
    for o in arm + [strap] + face:
        o.data.transform(Matrix.Translation(g2b((-0.037, -0.006, 0.105))) @ swing)
    # Vikram wears his watch on the left wrist, so only the mirrored hand carries it.
    left = copies([hand] + arm) + [strap] + face
    for o in left:
        o.data.transform(Matrix.Scale(-1, 4, Vector((1, 0, 0))))
        o.data.flip_normals()
    group("fp/hand", [hand] + arm)
    group("fp/handLeft", left)


def fan():
    f = ph("ceiling_fan", only={"ceiling_fan"})
    b = ph("ceiling_fan", only={"ceiling_fan_blades"}, name="blades")
    decimate(f, 3000)
    decimate(b, 2400)
    lo, hi = bounds(b)
    group("fan", f, fan_blades=(tuple((p + q) / 2 for p, q in zip(lo, hi)), b))


# ---------------------------------------------------------------- output

def join_parts():
    """One mesh per (part, material) keeps draw calls down."""
    buckets = defaultdict(list)
    for o in [o for o in bpy.data.objects if o.type == "MESH"]:
        if not o.get("part") or not o.data.polygons:
            bpy.data.objects.remove(o)
            continue
        layers = o.data.uv_layers
        while len(layers) > 1:
            layers.remove(layers[-1])
        if layers:
            layers[0].name = "UVMap"
        key = o.data.materials[0].name if len(o.data.materials) == 1 else o.name
        buckets[(o["part"], key)].append(o)
    for (part, key), objs in buckets.items():
        if len(objs) > 1:
            with bpy.context.temp_override(active_object=objs[0], object=objs[0], selected_objects=objs, selected_editable_objects=objs):
                bpy.ops.object.join()
        objs[0].name = f"{part}|{base(key)}"


STATIONS = (station_pest, station_hands, station_waste, station_board, station_storage, station_date, station_paneer, kit_water, kit_paneer,
            station_chemicals, station_display, first_person)


def build():
    reset()
    # Load the shared pack materials once so every prop refers to the same set.
    seed = pack("Furniture/dhaba-kitchen.glb", name="seed") + pack("Field-kit/sample-case.glb", name="seed")
    M = materials()
    M.update({k: mat(v) for k, v in dict(steel="Buffed steel", iron="Iron", timber="Seasoned timber", paint="Aged paint", brass="Polished brass", water="Water", black="Black anodised").items()})
    for f in STATIONS:
        f(M)
    fan()
    remove(seed)
    join_parts()
    for name in sorted(GROUPS):
        kids = [o for o in GROUPS[name].children_recursive if o.type == "MESH"]
        print(f"{name:22} meshes {len(kids):3} tris {sum(len(p.vertices) - 2 for o in kids for p in o.data.polygons):6}")


def contact_sheet(names):
    """Quick studio render of each group for review."""
    sky(ROOT / "On-the-Record/Lighting/warm_restaurant.hdr", 0.9)
    light("AREA", (0.6, 1.6, 1.2), 22, (1, 0.94, 0.86), 0.8, look=(0, 0.2, 0))
    ground = box("ground", (-4, -0.02, -4), (4, 0, 4), pbr("ground", (0.32, 0.29, 0.25), 0.8), 0)
    bpy.context.scene.view_settings.view_transform = "AgX"
    for n in names:
        for g, root in GROUPS.items():
            for o in root.children_recursive:
                o.hide_render = g != n
        kids = [o for o in GROUPS[n].children_recursive if o.type == "MESH"]
        bpy.context.view_layer.update()
        lo, hi = bounds(kids)
        c = [(a + b) / 2 for a, b in zip(lo, hi)]
        r = max(0.02, 0.5 * math.dist(lo, hi))
        ground.location.z = lo[1] if n.startswith(("fp", "fly", "fan")) else 0
        camera((c[0] + r * 0.35, c[1] + r * 1.25, c[2] + r * 2.1), c, 42, (520, 390))
        bpy.context.scene.camera.data.clip_start = 0.001
        render(WORK / f"prop-{n.replace('/', '-')}.png", 16)


if __name__ == "__main__":
    build()
    bpy.ops.wm.save_as_mainfile(filepath=str(WORK / "props.blend"), compress=False)
    if len(sys.argv) > 1:
        shrink_images(512)
        contact_sheet([n for n in GROUPS if sys.argv[1] == "all" or n.startswith(tuple(sys.argv[1].split(",")))])
    print("done")
