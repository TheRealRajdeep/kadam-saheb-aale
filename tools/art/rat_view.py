import sys
sys.path.insert(0, __file__.rsplit("rat_view.py", 1)[0])
from lib import *
reset()
r = ph("street_rat")[0]
decimate([r], 9000)
lo, hi = bounds([r]); print(lo, hi, [b for b in r.vertex_groups], len(list(islands(r.data))))
for a, b, ids in islands(r.data): print(np.round(a, 3), np.round(b, 3), len(ids))
sky(ROOT / "On-the-Record/Lighting/warm_restaurant.hdr", 1.2)
box("g", (-1, -0.02, -1), (1, 0, 1), pbr("g", (.4, .37, .33), .8), 0)
c = [(p + q) / 2 for p, q in zip(lo, hi)]
for n, d in (("side", (0.3, 0.03, 0)), ("top", (0.001, 0.3, 0)), ("front", (0.08, 0.06, 0.2)), ("under", (0.2, 0.02, 0.16))):
    camera([c[i] + d[i] for i in range(3)], c, 32, (640, 400)); bpy.context.scene.camera.data.clip_start = 0.001
    render(WORK / f"rat-{n}.png", 12)
