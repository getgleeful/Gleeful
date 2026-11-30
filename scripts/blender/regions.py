import sys; sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from bw import *
import numpy as np
def face_regions(ob):
    me=ob.data; names={g.index:g.name.replace('mixamorig:','') for g in ob.vertex_groups}
    nv=len(me.vertices); dom=[None]*nv
    for v in me.vertices:
        best=max(v.groups,key=lambda g:g.weight) if v.groups else None
        dom[v.index]=names[best.group] if best else 'none'
    def reg(n):
        if 'Hand' in n and 'ForeArm' not in n: return 'hand'
        if 'ForeArm' in n: return 'forearm'
        if n in('Head','Neck'): return 'head'
        return 'other'
    out=[]
    for p in me.polygons:
        rs=[reg(dom[v]) for v in p.vertices]
        out.append(max(set(rs),key=rs.count))
    return out
def tex(ob):
    im=ob.material_slots[0].material.node_tree.nodes.get('Image Texture') or [n for n in ob.material_slots[0].material.node_tree.nodes if n.type=='TEX_IMAGE'][0]
    im=[n for n in ob.material_slots[0].material.node_tree.nodes if n.type=='TEX_IMAGE'][0].image
    w,h=im.size; a=np.array(im.pixels[:],dtype=np.float32).reshape(h,w,4)[:,:,:3]
    return a
def face_samples(ob,a,regs,want):
    me=ob.data; uv=me.uv_layers[0].data; h,w,_=a.shape; out=[]
    for p,r in zip(me.polygons,regs):
        if r not in want: continue
        us=np.array([uv[l].uv for l in p.loop_indices]); c=us.mean(0)
        x=int(np.clip(c[0]*w,0,w-1)); y=int(np.clip(c[1]*h,0,h-1))
        out.append(a[y,x])
    return np.array(out)
if __name__=='__main__':
    ob=load(args()[0]); a=tex(ob); regs=face_regions(ob)
    from collections import Counter; print(Counter(regs))
    def lin2srgb(x): return np.where(x<=0.0031308,x*12.92,1.055*np.power(np.maximum(x,0),1/2.4)-0.055)
    for r in ['head','hand','forearm']:
        s=face_samples(ob,a,regs,[r])
        skin=s[(s[:,0]>s[:,1])&(s[:,1]>s[:,2])&(s.sum(1)>0.25)]  # orange-ish
        print(r,len(s),"skinlike",len(skin),"median sRGB",(np.round(np.median(skin,0)*255) if len(skin) else None))
