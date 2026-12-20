"""props.blend → props.glb"""
import sys
sys.path.insert(0, __file__.rsplit("export_props.py", 1)[0])
from lib import *  # noqa: E402,F403

bpy.ops.wm.open_mainfile(filepath=str(WORK / "props.blend"))
for o in list(bpy.data.objects):
    if o.type not in ("MESH", "EMPTY"):
        bpy.data.objects.remove(o)
    else:
        o.hide_render = False
bpy.ops.export_scene.gltf(filepath=str(WORK / "props.glb"), export_format="GLB", export_yup=True, export_animations=False, export_cameras=False,
                          export_lights=False, export_vertex_color="NONE", export_extras=True)
print("props.glb", (WORK / "props.glb").stat().st_size // 1024, "KB")
