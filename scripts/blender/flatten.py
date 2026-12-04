"""Smooth away a small bump on a scene prop (Blender headless, bpy). Usage:
  python flatten.py -- in.glb out.glb X Y Z RADIUS [ITER=40]
X Y Z are Blender coordinates (Z up, metres) of the bump on a sceneprop.py output; every vertex within RADIUS is
Laplacian-smoothed ITER times, which melts a knob into the surface around it (the texture is untouched).
Used once, 4 Dec 2026: the knob on the sphinx's forehead (an unpainted royal-cobra shape) -> plain headband.
Export settings match sceneprop.py; run scripts/shrink-glb.mjs --scene afterwards."""
import bpy, bmesh, sys
from mathutils import Vector
a = sys.argv[sys.argv.index("--") + 1:]
src, dst = a[0], a[1]
c, r = Vector((float(a[2]), float(a[3]), float(a[4]))), float(a[5])
it = int(a[6]) if len(a) > 6 else 40
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
ob = [o for o in bpy.data.objects if o.type == "MESH"][0]
bm = bmesh.new(); bm.from_mesh(ob.data)
# weld UV-seam duplicates first (per-corner UVs survive), else the smoothed patch tears open along the seams
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0005)
mw = ob.matrix_world
sel = [v for v in bm.verts if (mw @ v.co - c).length < r and not v.is_boundary]
for _ in range(it):
    bmesh.ops.smooth_vert(bm, verts=sel, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
bm.to_mesh(ob.data); bm.free()
for o in bpy.context.scene.objects: o.select_set(o == ob)
bpy.ops.export_scene.gltf(filepath=dst, export_format="GLB", export_yup=True, export_image_format="JPEG",
    export_image_quality=80, use_selection=False, export_apply=True, export_normals=True, export_tangents=False,
    export_cameras=False, export_lights=False)
print(f"FLATTEN {src.split('/')[-1]} smoothed {len(sel)} vertices within {r} m of {tuple(c)}")
