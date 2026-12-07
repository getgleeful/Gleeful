# bpy: select eye/mouth triangles that lie on the skin shell. usage: tsregions.py -- in.glb out.npz leo|mia
import sys; sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from bw import *
from glbmesh import read_mesh
import numpy as np, mathutils
from mathutils.bvhtree import BVHTree
src,outf,who=args()[:3]
# Landmarks in metres (Blender world: x right of the picture, z up, the face looks toward -y), measured from orthographic front renders with a grid.
# eyes: centres of the two painted eyes; erx/erz: half width/height of the painted eye incl. its dark outline; mouth: (x, z of the lip seam); mrx: half width of the lips.
# msel_off / msel_rz: where the mouth selection ellipse sits below the seam and how tall it is (the open mouth hangs below the seam). Defaults are the v1 values.
P={'leo':dict(eyes=[(-0.0287,0.8841),(0.0279,0.8841)],erx=0.0150,erz=0.0100,mouth=(-0.0004,0.831),mrx=0.022,mrz=0.0110,msel_off=0.010,msel_rz=0.018),
   'mia':dict(eyes=[(-0.0393,0.8733),(0.0330,0.8743)],erx=0.0190,erz=0.0135,mouth=(0.0008,0.8225),mrx=0.021,mrz=0.0110,msel_off=0.010,msel_rz=0.019),
   # the second Leo and Mia (mitten hands, 5 Dec 2026 afternoon), kept for reference
   'leo_v2':dict(eyes=[(-0.0272,0.8900),(0.0274,0.8900)],erx=0.0175,erz=0.0110,mouth=(0.002,0.843),mrx=0.028,mrz=0.0120,msel_off=0.011,msel_rz=0.020),
   'mia_v2':dict(eyes=[(-0.0339,0.8765),(0.0338,0.8770)],erx=0.0185,erz=0.0145,mouth=(0.0027,0.827),mrx=0.0215,mrz=0.0110,msel_off=0.010,msel_rz=0.019),
   # the first Leo and Mia (shipped until 2026-12-05), kept for reference
   'leo_v1':dict(eyes=[(-0.032,0.8565),(0.034,0.8565)],erx=0.024,erz=0.0185,mouth=(0.002,0.797),mrx=0.026,mrz=0.0150),
   'mia_v1':dict(eyes=[(-0.035,0.845),(0.042,0.845)],erx=0.021,erz=0.0175,mouth=(0.001,0.795),mrx=0.024,mrz=0.0140)}[who]
P.setdefault('msel_off',0.013); P.setdefault('msel_rz',0.024)
ob=load(src); me=ob.data; M=ob.matrix_world
wco=np.array([(M@v.co)[:] for v in me.vertices])
m=read_mesh(src); tri=m['idx'].reshape(-1,3)
bvh=BVHTree.FromPolygons([tuple(c) for c in wco],[tuple(p.vertices) for p in me.polygons])
def surf_y(x,z):
    h=bvh.ray_cast(mathutils.Vector((x,-0.02,z)),mathutils.Vector((0,-1,0)),0.3); return h[0].y if h[0] else None
cen=wco[tri].mean(1)
import io
from PIL import Image
j=m['j'];bb=m['b'];bv=j['bufferViews'][j['images'][0]['bufferView']]
page=np.array(Image.open(io.BytesIO(bytes(bb[bv['byteOffset']:bv['byteOffset']+bv['byteLength']]))).convert('RGB')).astype(float)
PS=page.shape[1]; UVp=m['uv'].astype(float)/65535*PS
def tricol(i):
    u=UVp[tri[i]].mean(0); return page[int(min(u[1],PS-1)),int(min(u[0],PS-1))]
def okcol(c):
    mx_,mn_=c.max(),c.min(); sat=(mx_-mn_)/max(mx_,1); lum=0.299*c[0]+0.587*c[1]+0.114*c[2]
    skin=c[0]>c[1]>c[2] and (c[0]-c[2])/max(c[0],1)>0.28
    white=lum>195 and sat<0.25
    return skin or white
reg=np.zeros(len(tri),np.int8)   # 1 eyeL, 2 eyeR, 3 mouth
def inside(c,cx,cz,rx,rz,s): return ((c[0]-cx)/(rx*s))**2+((c[2]-cz)/(rz*s))**2<1
for i,c in enumerate(cen):
    if c[1]>-0.04: continue
    for k,(ex,ez) in enumerate(P['eyes']):
        if inside(c,ex,ez,P['erx'],P['erz'],1.35): reg[i]=1+k
    if inside(c,P['mouth'][0],P['mouth'][1]-P['msel_off'],P['mrx'],P['msel_rz'],1.25): reg[i]=3
    if reg[i]:
        sy=surf_y(c[0],c[2])
        dev=abs(c[1]-sy) if sy is not None else 1
        core=any(math.hypot((c[0]-ex_)/P['erx'],(c[2]-ez_)/P['erz'])<0.95 for ex_,ez_ in P['eyes'])
        if (dev>0.0045 and not (core and dev<0.012)) or (dev>0.0012 and not core and not okcol(tricol(i))): reg[i]=0
print('tris',len(tri),'eyeL',int((reg==1).sum()),'eyeR',int((reg==2).sum()),'mouth',int((reg==3).sum()))
np.savez(outf,wco=wco,reg=reg,cen=cen,P=np.array([*P['eyes'][0],*P['eyes'][1],P['erx'],P['erz'],*P['mouth'],P['mrx'],P['mrz'],P['msel_off'],P['msel_rz']]))
