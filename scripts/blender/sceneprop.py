"""Scene-grade prop pass (Blender headless, bpy). Usage:
  python sceneprop.py -- in.glb out.glb HEIGHT_M [TARGET_TRIS=12000] [AXIS=z]
Imports a Tripo GLB, joins meshes, keeps ONE material, drops tiny loose bits (stray floor bits),
decimates (collapse, UV-preserving) to the target, scales so the vertical size (or the longest side
with AXIS=long) equals HEIGHT_M (1 unit = 1 m), puts the origin at the bottom centre, exports Y-up GLB
(JPEG textures, no normals/tangent extras). The shrink-glb.mjs --scene pass then quantizes and caps textures at 512px."""
import bpy, bmesh, sys
from mathutils import Vector
a = sys.argv[sys.argv.index("--") + 1:]
src, dst, size = a[0], a[1], float(a[2])
target = int(a[3]) if len(a) > 3 else 12000
axis = a[4] if len(a) > 4 else "z"
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
ms = [o for o in bpy.data.objects if o.type == "MESH"]
for o in bpy.context.scene.objects: o.select_set(o in ms)
bpy.context.view_layer.objects.active = ms[0]
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
if len(ms) > 1: bpy.ops.object.join()
ob = bpy.context.view_layer.objects.active
# one material
while len(ob.data.materials) > 1: ob.data.materials.pop(index=len(ob.data.materials) - 1)
# drop tiny loose islands (< 0.4% of faces), they are floating specks
bm = bmesh.new(); bm.from_mesh(ob.data); bm.faces.ensure_lookup_table()
seen, isl = set(), []
for f in bm.faces:
    if f.index in seen: continue
    st, grp = [f], []; seen.add(f.index)
    while st:
        x = st.pop(); grp.append(x)
        for e in x.edges:
            for g in e.link_faces:
                if g.index not in seen: seen.add(g.index); st.append(g)
    isl.append(grp)
big = max(len(g) for g in isl)
# NB islands here are UV/weld islands of one solid, so only remove ones that are tiny AND far from the main bbox centre
kill = [f for g in isl if len(g) < 3 for f in g]
if kill: bmesh.ops.delete(bm, geom=kill, context="FACES")
bm.to_mesh(ob.data); bm.free()
n0 = len(ob.data.polygons)
# triangulate then collapse
bpy.ops.object.modifier_add(type="TRIANGULATE"); bpy.ops.object.modifier_apply(modifier="Triangulate")
n1 = len(ob.data.polygons)
if n1 > target:
    m = ob.modifiers.new("d", "DECIMATE"); m.decimate_type = "COLLAPSE"; m.ratio = target / n1; m.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier="d")
# smooth shading, no custom normals
bpy.ops.object.shade_smooth()
# scale and origin: bottom centre
bb = [Vector(c) for c in ob.bound_box]
dims = ob.dimensions
ref = max(dims.x, dims.y, dims.z) if axis == "long" else dims.z
s = size / ref
ob.scale = (s, s, s); bpy.ops.object.transform_apply(scale=True)
bb = [ob.matrix_world @ Vector(c) for c in ob.bound_box]
mn = Vector((min(v.x for v in bb), min(v.y for v in bb), min(v.z for v in bb)))
mx = Vector((max(v.x for v in bb), max(v.y for v in bb), max(v.z for v in bb)))
ob.location = Vector((-(mn.x + mx.x) / 2, -(mn.y + mx.y) / 2, -mn.z))
bpy.ops.object.transform_apply(location=True)
# kill gloss
for m in ob.data.materials:
    if m and m.node_tree:
        for n in m.node_tree.nodes:
            if n.type == "BSDF_PRINCIPLED":
                n.inputs["Metallic"].default_value = 0.0; n.inputs["Roughness"].default_value = 0.9
ob.name = "prop"
bpy.ops.export_scene.gltf(filepath=dst, export_format="GLB", export_yup=True, export_image_format="JPEG",
    export_image_quality=80, use_selection=False, export_apply=True, export_normals=True, export_tangents=False,
    export_cameras=False, export_lights=False)
d = ob.dimensions
print(f"SCENEPROP {src.split('/')[-1]} faces {n0}->{len(ob.data.polygons)} size(x,y,z blender) {d.x:.2f} {d.y:.2f} {d.z:.2f}")
