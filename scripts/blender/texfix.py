# Phase 1: recolour hand + bare forearm skin to the face skin tone, albedo only.
# usage: texfix.py -- in.glb out_texture.png character(leo|mia)  [k]
import sys; sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from bw import *
from regions import *
from PIL import Image, ImageDraw, ImageFilter
import numpy as np
src,outpng,who=args()[:3]
K=float(args()[3]) if len(args())>3 else 0.5
PCT=float(args()[4]) if len(args())>4 else 75
SKIN_S={'leo':1.05,'mia':0.65}[who]
ob=load(src); a=tex(ob); me=ob.data; uv=me.uv_layers[0].data; H,W,_=a.shape
img=(a*255).astype(np.float32)          # blender origin bottom-left: row 0 = v 0
regs=face_regions(ob)
arm=[o for o in bpy.data.objects if o.type=='ARMATURE'][0]
axes={}
for side in('Left','Right'):
    p0=bone_pos(f'mixamorig:{side}ForeArm'); p1=bone_pos(f'mixamorig:{side}Hand'); ax=p1-p0; L=ax.length; ax.normalize(); axes[side]=(p0,ax,L)
n=len(me.polygons)
def tri_pts(p): return [(uv[l].uv[0]*W,(uv[l].uv[1])*H) for l in p.loop_indices]   # y up (bottom-left)
# label maps in array orientation (row 0 = v 0): draw with y as is
lab=Image.new('I',(W,H),0); d=ImageDraw.Draw(lab)
isskin=np.zeros(n,bool)
for i,(p,r) in enumerate(zip(me.polygons,regs)):
    c=ob.matrix_world@p.center
    if r=='hand': isskin[i]=True
    elif r=='forearm':
        side='Left' if c.x>0 else 'Right'; p0,ax,L=axes[side]
        if (c-p0).dot(ax)/L>=SKIN_S: isskin[i]=True
    d.polygon(tri_pts(p),fill=i+1)
labarr=np.array(lab)
mask=np.isin(labarr,np.nonzero(isskin)[0]+1)
other=(labarr>0)&~mask
mi=Image.fromarray((mask*255).astype(np.uint8)).filter(ImageFilter.MaxFilter(7))
mask_d=(np.array(mi)>0)&~other
print('skin faces',int(isskin.sum()),'mask px',int(mask.sum()),'dilated',int(mask_d.sum()))
lum=lambda x:0.299*x[...,0]+0.587*x[...,1]+0.114*x[...,2]
L=lum(img)
# per-triangle mean luminance
cnt=np.bincount(labarr.ravel(),minlength=n+1).astype(np.float64); sm=np.bincount(labarr.ravel(),weights=L.ravel(),minlength=n+1)
tri_mean=np.where(cnt>0,sm/np.maximum(cnt,1),0)
base=tri_mean[labarr]
# dilated pixels with no label: use blurred local base
def box(x,r=4):
    k=2*r+1
    for ax in (0,1):
        c=np.cumsum(np.pad(x,[(r+1,r) if i==ax else (0,0) for i in range(2)],mode='edge'),axis=ax)
        x=(np.take(c,range(k,c.shape[ax]),axis=ax)-np.take(c,range(0,c.shape[ax]-k),axis=ax))/k
    return x
Lb=box(np.where(mask,L,0).astype(np.float64)); wb=box(mask.astype(np.float64))
local=np.where(labarr>0,base,Lb/np.maximum(wb,1e-3))
# target: face skin
cheek=[]
for i,(p,r) in enumerate(zip(me.polygons,regs)):
    if r!='head': continue
    c=ob.matrix_world@p.center
    cheek.append((i,c))
ys=np.array([c.y for _,c in cheek]); zs=np.array([c.z for _,c in cheek]); xs=np.array([c.x for _,c in cheek])
ymin=ys.min()
sel=[i for (i,c) in cheek if c.y<ymin+0.045 and abs(c.x)<0.075 and 0.80<c.z<0.90]
cols=np.array([[ (img[...,k][labarr==i+1]).mean() if (labarr==i+1).any() else np.nan for k in range(3)] for i in sel])
cols=cols[~np.isnan(cols).any(1)]
ok=(cols[:,0]>cols[:,1])&(cols[:,1]>cols[:,2])&((cols[:,0]-cols[:,2])/np.maximum(cols[:,0],1)>0.30)&(cols[:,0]>70)
cs=cols[ok]; cl=lum(cs); tgt=cs[cl>=np.percentile(cl,PCT)].mean(0); print('face faces',len(sel),'skin-like',int(ok.sum()),'target',np.round(tgt))
import os
if os.environ.get('TGT_'+who.upper()): tgt=np.array([float(x) for x in os.environ['TGT_'+who.upper()].split(',')]); print('override target',tgt)
tgt_l=lum(tgt)
ratio=box(np.clip((L/np.maximum(local,1.0)),0.6,1.5),1)**K
new=tgt[None,None,:]*ratio[...,None]
out=img.copy(); out[mask_d]=np.clip(new[mask_d],0,255)
# report
for nm,m in(('before',img),('after',out)):
    print(nm,'hand-mask mean',np.round(m[mask].mean(0)))
Image.fromarray(out.astype(np.uint8)).transpose(Image.FLIP_TOP_BOTTOM).save(outpng)
Image.fromarray((mask_d*255).astype(np.uint8)).transpose(Image.FLIP_TOP_BOTTOM).save(outpng.replace('.png','_mask.png'))
