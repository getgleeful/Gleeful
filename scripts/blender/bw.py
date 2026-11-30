# shared helpers for the Blender pass (run with the venv python: ./venv/bin/python -I scripts/x.py -- args)
import bpy, sys, math, mathutils
def args(): return sys.argv[sys.argv.index('--')+1:]
def load(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    for o in list(bpy.data.objects):
        if o.name.startswith('Icosphere'): bpy.data.objects.remove(o)
    return body()
def body():
    return [o for o in bpy.data.objects if o.type=='MESH'][0]
def setup_render(w=700,h=700,samples=32):
    sc=bpy.context.scene
    sc.render.engine='CYCLES'; sc.cycles.samples=samples; sc.cycles.device='CPU'; sc.cycles.use_denoising=False
    sc.render.resolution_x=w; sc.render.resolution_y=h
    sc.view_settings.view_transform='Standard'
    wd=bpy.data.worlds.new('w'); wd.use_nodes=True; wd.node_tree.nodes['Background'].inputs[1].default_value=1.0
    wd.node_tree.nodes['Background'].inputs[0].default_value=(0.75,0.75,0.75,1)
    sc.world=wd
    # soft key light so the result is not flat
    ld=bpy.data.lights.new('sun','SUN'); ld.energy=2.5
    lo=bpy.data.objects.new('sun',ld); lo.rotation_euler=(math.radians(50),0,math.radians(-25)); sc.collection.objects.link(lo)
    return sc
def shoot(png, loc, target, lens=85):
    sc=bpy.context.scene
    cd=bpy.data.cameras.new('cam'); cd.lens=lens
    cam=bpy.data.objects.new('cam',cd); sc.collection.objects.link(cam); sc.camera=cam
    cam.location=loc
    d=mathutils.Vector(target)-mathutils.Vector(loc)
    cam.rotation_euler=d.to_track_quat('-Z','Y').to_euler()
    bpy.ops.render.render(write_still=False)
    bpy.data.images['Render Result'].save_render(png)
def bone_pos(name):
    arm=[o for o in bpy.data.objects if o.type=='ARMATURE'][0]
    b=arm.data.bones[name]
    return arm.matrix_world @ b.head_local
