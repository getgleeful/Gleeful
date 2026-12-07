# Texture-swap face: repack eye+mouth UV islands into a strip under the atlas, paint extra states (eyes half/closed, mouth small/wide) in it.
# usage: facetex.py in.glb ts.npz out.glb [eye_state mouth_state]    (states 0..2; default 0 0 = what ships; others are for renders)
import sys, io, math
sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__)))
import numpy as np
from PIL import Image
from glbtool import read_glb, write_glb
from glbmesh import read_mesh
inp,tsf,outf=sys.argv[1:4]; EST=int(sys.argv[4]) if len(sys.argv)>4 else 0; MST=int(sys.argv[5]) if len(sys.argv)>5 else 0
JQ=int(__import__('os').environ.get('JQ','64'))
m=read_mesh(inp); j=m['j']; b=m['b']; Z=np.load(tsf); wco=Z['wco']; reg=Z['reg']
PP=[float(v) for v in Z['P']]
ex0,ez0,ex1,ez1,erx,erz,mx,mz,mrx,mrz=PP[:10]
MOFF=PP[10] if len(PP)>10 else 0.013; MSEL=PP[11] if len(PP)>11 else 0.024   # mouth selection: ellipse centre below the lip seam, half height
ES=erx/0.0225; MS=mrx/0.025   # the stroke widths and mouth sizes below were tuned in metres on the first (bigger) heads; they scale with the eye width and lip width
tri=m['idx'].reshape(-1,3).astype(int); N0=len(m['pos'])
bv=j['bufferViews'][j['images'][0]['bufferView']]
page=np.array(Image.open(io.BytesIO(bytes(b[bv['byteOffset']:bv['byteOffset']+bv['byteLength']]))).convert('RGB')).astype(float)
S=page.shape[1]; assert page.shape[:2]==(S,S) and S in (1024,2048)   # square atlas, 1024 (5 Dec models) or 2048 (7 Dec full-detail models)
UV=m['uv'].astype(float)/65535.0*S      # page px, v from top
PAD=6*S//1024; TW=S//2
# ---------- islands and packing
def islands(tids):
    par={}
    def f(x):
        while par.setdefault(x,x)!=x: par[x]=par[par[x]]; x=par[x]
        return x
    for t in tids:
        for v in tri[t][1:]: par[f(v)]=f(tri[t][0])
    d={}
    for t in tids: d.setdefault(f(tri[t][0]),[]).append(t)
    return list(d.values())
groups={'eye':np.nonzero((reg==1)|(reg==2))[0],'mouth':np.nonzero(reg==3)[0]}
isl=[]   # dict(tris, rect, dst, group)
for gi,(gname,tids) in enumerate(groups.items()):
    for tl in islands(tids):
        vs=np.unique(tri[tl].ravel()); p=UV[vs]
        x0=int(max(0,math.floor(p[:,0].min())-PAD)); y0=int(max(0,math.floor(p[:,1].min())-PAD)); x1=int(min(S,math.ceil(p[:,0].max())+PAD)); y1=int(min(S,math.ceil(p[:,1].max())+PAD))
        isl.append(dict(tris=tl,rect=(x0,y0,x1,y1),g=gi,gname=gname))
rowH=[0,0]
for gi in range(2):
    xs=0; ys=0; sh=0
    for it in sorted([i for i in isl if i['g']==gi],key=lambda i:-(i['rect'][3]-i['rect'][1])):
        w=it['rect'][2]-it['rect'][0]; h=it['rect'][3]-it['rect'][1]
        if xs+w>TW: xs=0; ys+=sh; sh=0
        it['pos']=(gi*TW+xs,ys); xs+=w; sh=max(sh,h)
    rowH[gi]=ys+sh
BAND0=S+8; TH=max(rowH)+8; HN=BAND0+3*TH
print('tile row height',TH,'atlas',S,'x',HN,'islands',len(isl))
for it in isl:
    x0,y0,x1,y1=it['rect']; it['d']=(it['pos'][0]-x0, BAND0+it['pos'][1]-y0)   # translation, state 0
# ---------- texel positions
def texels(it):
    rows=[]
    for t in it['tris']:
        v=tri[t]; P=UV[v]; W=wco[v]
        x0=int(math.floor(P[:,0].min()))-1; x1=int(math.ceil(P[:,0].max()))+1; y0=int(math.floor(P[:,1].min()))-1; y1=int(math.ceil(P[:,1].max()))+1
        # always cover the centroid and vertex texels (sliver triangles can miss every texel centre)
        ex=[]
        for (pp,ww) in [(P.mean(0),W.mean(0))]+[(P[q],W[q]) for q in range(3)]:
            px_,py_=int(min(max(pp[0],0),S-1)),int(min(max(pp[1],0),S-1)); ex.append([px_,py_,ww[0],ww[2]])
        rows.append(np.array(ex))
        xs,ys=np.meshgrid(np.arange(x0,x1),np.arange(y0,y1)); cx=xs+0.5; cy=ys+0.5
        d=(P[1,1]-P[2,1])*(P[0,0]-P[2,0])+(P[2,0]-P[1,0])*(P[0,1]-P[2,1])
        if abs(d)<1e-9: continue
        l0=((P[1,1]-P[2,1])*(cx-P[2,0])+(P[2,0]-P[1,0])*(cy-P[2,1]))/d
        l1=((P[2,1]-P[0,1])*(cx-P[2,0])+(P[0,0]-P[2,0])*(cy-P[2,1]))/d
        l2=1-l0-l1; ok=(l0>-0.2)&(l1>-0.2)&(l2>-0.2)&(xs>=0)&(xs<S)&(ys>=0)&(ys<S)
        w=l0[ok,None]*W[0]+l1[ok,None]*W[1]+l2[ok,None]*W[2]
        rows.append(np.c_[xs[ok],ys[ok],w[:,0],w[:,2]])
    return np.vstack(rows)
for it in isl: it['tx']=texels(it)
# ---------- colour helpers
sm=lambda e0,e1,x: np.clip((x-e0)/(e1-e0),0,1)**2*(3-2*np.clip((x-e0)/(e1-e0),0,1))
lum=lambda c:c@np.array([.299,.587,.114])
def skinlike(c): return (c[:,0]>c[:,1])&(c[:,1]>c[:,2])&((c[:,0]-c[:,2])/np.maximum(c[:,0],1)>0.28)&(lum(c)>55)
def fill_from(q,S,C,sigma):
    out=np.zeros((len(q),3)); 
    for s in range(0,len(q),2000):
        d2=((q[s:s+2000,None,:]-S[None])**2).sum(2); w=np.exp(-d2/(2*sigma**2))+1e-9
        out[s:s+2000]=(w[:,:,None]*C[None]).sum(1)/w.sum(1)[:,None]
    return out
def seg_d(px,pz,a,bb):
    ax,az=a; bx,bz=bb; vx,vz=bx-ax,bz-az; L=vx*vx+vz*vz+1e-12
    t=np.clip(((px-ax)*vx+(pz-az)*vz)/L,0,1); return np.hypot(px-(ax+t*vx),pz-(az+t*vz))
LASH=np.array([38,21,18.])
# ---------- painters: take dict of texel arrays (x,z,base) -> colour per state
def paint_eye(x,z,base,ex,ez,state,fillc,side):
    u=np.clip((x-ex)/erx,-1.2,1.2); v=(z-ez)/erz; r=np.hypot(u,v)
    cover=1-sm(0.97,1.12,r)
    if state==0: return base
    out=base.copy()
    if state==2:
        out=base*(1-cover[:,None])+fillc*cover[:,None]
        uc=np.clip(u,-1,1); zl=ez-0.30*erz*(1-uc**2)
        dl=np.abs(z-zl); outer=np.clip(u*side,0,1)
        th=ES*0.0011*(1+0.7*outer); a=sm(th+ES*0.0007,th-ES*0.0003,dl)*sm(1.08,0.88,np.abs(u))
        for k in (0.5,0.75,0.98):
            uk=k*side; p0=(ex+uk*erx, ez-0.30*erz*(1-uk**2)); p1=(p0[0]+side*ES*0.0032*(0.6+0.4*k), p0[1]-ES*0.0030)
            a=np.maximum(a,sm(ES*0.0010,ES*0.0004,seg_d(x,z,p0,p1))*0.95)
        cr=np.abs(z-(zl+ES*0.0068*(1-uc**2)+ES*0.0012)); ca=sm(ES*0.0009,ES*0.0003,cr)*0.22*sm(1.0,0.8,np.abs(u))*cover
        out=out*(1-ca[:,None])+(fillc*0.78)*ca[:,None]
        out=out*(1-a[:,None])+LASH*a[:,None]
        return out
    # state 1: half lid
    uc=np.clip(u,-1,1); zl=ez+0.05*erz*(1-uc**2)-ES*0.0004
    above=sm(zl-ES*0.0006,zl+ES*0.0006,z)*cover
    out=base*(1-above[:,None])+fillc*above[:,None]
    dl=np.abs(z-zl); a=sm(ES*0.0013,ES*0.0005,dl)*sm(1.06,0.9,np.abs(u))*cover
    out=out*(1-a[:,None])+LASH*a[:,None]
    return out
def paint_mouth(x,z,base,state,fillc,lipc):
    if state==0: return base
    a_,b_=(0.62*mrx,MS*0.0058) if state==1 else (0.80*mrx,MS*0.0122)
    cz=mz-MS*0.002+MS*0.0035-b_*1.0
    uu=(x-mx)/a_; vv=(z-cz)/b_; ro=np.hypot(uu,vv)
    out=base.copy()
    # old teeth strip outside the opening becomes skin
    white=(lum(base)>150)&((base.max(1)-base.min(1))/np.maximum(base.max(1),1)<0.32)
    out[white&(ro>1.0)]=fillc[white&(ro>1.0)]
    d=(ro-1)*math.sqrt(a_*b_)       # approx metres from the opening edge
    ring=sm(MS*0.0042,MS*0.0024,d)*sm(-MS*0.0004,MS*0.0003,d)
    inside=1-sm(-MS*0.0004,MS*0.0003,d)
    interior=np.tile(np.array([112,40,48.]),(len(x),1))
    tongue=sm(-0.15*b_,-0.55*b_,z-cz)*(sm(0.95,0.5,ro))
    interior=interior*(1-tongue[:,None]*0.9)+np.array([214,104,112.])*tongue[:,None]*0.9
    tz=cz+b_*(0.62-0.25*np.minimum(uu**2,1))
    teeth=sm(tz-MS*0.0005,tz+MS*0.0005,z)
    interior=interior*(1-teeth[:,None])+np.array([244,238,230.])*teeth[:,None]
    out=out*(1-ring[:,None])+lipc*ring[:,None]
    out=out*(1-inside[:,None])+interior*inside[:,None]
    return out
# per-group skin fill + lip colour
def collect(gname):
    its=[i for i in isl if i['gname']==gname]; T=np.vstack([i['tx'] for i in its])
    base=page[T[:,1].astype(int),T[:,0].astype(int)]; return T,base
Te,Be=collect('eye'); Tm,Bm=collect('mouth')
def ring_fill(T,B,cx,cz,rx,rz,r0,r1,sigma,q):
    r=np.hypot((T[:,2]-cx)/rx,(T[:,3]-cz)/rz); ok=(r>r0)&(r<r1)&skinlike(B)
    if ok.sum()<8: ok=skinlike(B)
    return fill_from(q,T[ok][:,2:4],B[ok],sigma)
# ---------- canvas
canvas=np.zeros((HN,S,3)); canvas[:S]=page
state_pix=[]   # (it, xy_dst, color) later
covered=np.zeros((HN,S),bool)
for it in isl:
    x0,y0,x1,y1=it['rect']; dx,dy=it['d']
    for s in range(3): canvas[y0+dy+s*TH:y1+dy+s*TH, x0+dx:x1+dx]=page[y0:y1,x0:x1]
for gname in('eye','mouth'):
    its=[i for i in isl if i['gname']==gname]
    T=np.vstack([i['tx'] for i in its]); idx=np.concatenate([np.full(len(i['tx']),k) for k,i in enumerate(its)])
    B=page[T[:,1].astype(int),T[:,0].astype(int)]; X=T[:,2]; Zc=T[:,3]
    if gname=='eye':
        res={}
        for s in (1,2):
            out=B.copy()
            for (ex,ez) in ((ex0,ez0),(ex1,ez1)):
                near=((X-ex)/erx)**2+((Zc-ez)/erz)**2<1.35**2
                q=np.c_[X[near],Zc[near]]
                fc=ring_fill(T,B,ex,ez,erx,erz,1.12,1.36,0.007,q)
                side=-1.0 if ex<0.003 else 1.0
                out[near]=paint_eye(X[near],Zc[near],B[near],ex,ez,s,fc,side)
            res[s]=out
    else:
        MCZ=mz-MOFF; MRZ=MSEL
        near=((X-mx)/(mrx*1.25))**2+((Zc-MCZ)/MRZ)**2<1
        q=np.c_[X[near],Zc[near]]
        rr=np.hypot((T[:,2]-mx)/(mrx*1.25),(T[:,3]-MCZ)/MRZ); ok=(rr>0.8)&skinlike(B)
        if ok.sum()<8: ok=skinlike(B)
        fc=fill_from(q,T[ok][:,2:4],B[ok],0.008)
        # lip colour from this character's own texture: the pinkest quarter of the texels in the lip band, a little darker for the rim
        pink=B[:,0]-0.5*(B[:,1]+B[:,2]); band=(np.abs(X-mx)<0.55*mrx)&(np.abs(Zc-mz)<0.009)
        if band.sum()>40:
            cut=np.quantile(pink[band],0.75); lipbase=B[band&(pink>=cut)].mean(0)*0.86
        else: lipbase=np.array([150,60,60.])
        lip=fc*0.30+lipbase*0.70
        res={}
        for s in (1,2):
            out=B.copy(); out[near]=paint_mouth(X[near],Zc[near],B[near],s,fc,lip); res[s]=out
    for k,it in enumerate(its):
        sel=idx==k; dx,dy=it['d']; xs=T[sel,0].astype(int)+dx; ys=T[sel,1].astype(int)+dy
        covered[ys,xs]=True
        canvas[ys,xs]=B[sel]
        for s in (1,2): canvas[ys+s*TH,xs]=res[s][sel]
# pad dilation: propagate covered texels outward inside each island rect (all states)
for it in isl:
    x0,y0,x1,y1=it['rect']; dx,dy=it['d']; ys0,ys1,xs0,xs1=y0+dy,y1+dy,x0+dx,x1+dx
    cov=covered[ys0:ys1,xs0:xs1].copy()
    for s in range(3):
        sub=canvas[ys0+s*TH:ys1+s*TH,xs0:xs1]; c=cov.copy()
        for _ in range(PAD):
            acc=np.zeros_like(sub); cnt=np.zeros(c.shape)
            for (dy_,dx_) in((1,0),(-1,0),(0,1),(0,-1)):
                sh=np.roll(sub,(dy_,dx_),(0,1)); sc=np.roll(c,(dy_,dx_),(0,1)); acc+=sh*sc[...,None]; cnt+=sc
            new=(~c)&(cnt>0); sub[new]=acc[new]/cnt[new][:,None]; c=c|new
        canvas[ys0+s*TH:ys1+s*TH,xs0:xs1]=sub
img=Image.fromarray(np.clip(canvas,0,255).astype(np.uint8))
buf=io.BytesIO(); img.save(buf,'JPEG',quality=JQ,subsampling=2); jpg=buf.getvalue()
img.save(outf.replace('.glb','_atlas.png'))
# ---------- mesh: duplicate region vertices with new UVs
bvs=j['bufferViews']; order=sorted(range(len(bvs)),key=lambda i:bvs[i]['byteOffset'])
data={i:bytes(b[bvs[i]['byteOffset']:bvs[i]['byteOffset']+bvs[i]['byteLength']]) for i in range(len(bvs))}
prim=j['meshes'][0]['primitives'][0]; at=prim['attributes']
iv=j['accessors'][at['POSITION']]['bufferView']; xv=j['accessors'][prim['indices']]['bufferView']
ST=bvs[iv].get('byteStride',24); UO=j['accessors'][at['TEXCOORD_0']].get('byteOffset',0); assert j['accessors'][at['TEXCOORD_0']]['bufferView']==iv
rows=np.frombuffer(data[iv],np.uint8).reshape(-1,ST).copy()
uvall=rows[:,UO:UO+4].copy().view(np.uint16).reshape(-1,2).astype(float)
old=uvall.copy(); old[:,1]=np.round(old[:,1]*S/HN); rows[:,UO:UO+4]=old.astype(np.uint16).view(np.uint8).reshape(-1,4)
idxa=m['idx'].astype(np.uint16).copy().reshape(-1,3)
newrows=[]; vmap={}
for it in isl:
    dx,dy=it['d']; sh=(EST if it['gname']=='eye' else MST)*TH
    for t in it['tris']:
        for k in range(3):
            v=tri[t][k]
            if v not in vmap:
                r=rows[v].copy(); u=(UV[v,0]+dx)/S; vv=(UV[v,1]+dy+sh)/HN
                r[UO:UO+4]=np.array([round(u*65535),round(vv*65535)],np.uint16).view(np.uint8)
                vmap[v]=N0+len(newrows); newrows.append(r)
            idxa[t,k]=vmap[v]
rows=np.vstack([rows]+[r[None] for r in newrows]); Ntot=len(rows); assert Ntot<65535
data[iv]=rows.tobytes(); data[xv]=idxa.ravel().tobytes(); data[j['images'][0]['bufferView']]=jpg
acc=j['accessors']
for k in('JOINTS_0','POSITION','NORMAL','TEXCOORD_0','WEIGHTS_0'): acc[at[k]]['count']=Ntot
j['meshes'][0]['extras']={'gleefulFace':{'version':1,'bandStart':(S+4)/HN,'rowH':TH/HN,'states':3,'eyeTileMaxU':0.5}}
nb=bytearray()
for i in order:
    while len(nb)%4: nb.append(0)
    bvs[i]['byteOffset']=len(nb); bvs[i]['byteLength']=len(data[i]); nb+=data[i]
j['buffers'][0]['byteLength']=len(nb); write_glb(outf,j,nb)
import os
print('wrote',outf,os.path.getsize(outf),'verts',N0,'->',Ntot,'jpeg',len(jpg),'atlas',HN)
if __import__('os').environ.get('DBG'):
    s2=canvas[BAND0+2*TH:BAND0+3*TH,:S//2]; white=(s2.sum(2)>560)&((s2.max(2)-s2.min(2))<60)
    for it in isl:
        if it['g']!=0: continue
        x0,y0,x1,y1=it['rect']; dx,dy=it['d']
        sub=white[y0+dy-BAND0:y1+dy-BAND0, x0+dx:x1+dx]
        if sub.sum()>0: print('island with white left in closed state:',int(sub.sum()),'tris cen',np.round(Z['cen'][it['tris']].mean(0),4),'ntris',len(it['tris']))
