# read the shipped quantized skinned mesh into numpy
import sys; sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from glbtool import *
import numpy as np
def read_mesh(path):
    j,b=read_glb(path); prim=j['meshes'][0]['primitives'][0]
    def acc(i):
        a=j['accessors'][i]; bv=j['bufferViews'][a['bufferView']]
        return a,bv
    def view(i,dtype,ncomp):
        a,bv=acc(i); off=bv.get('byteOffset',0)+a.get('byteOffset',0); stride=bv.get('byteStride',ncomp*np.dtype(dtype).itemsize)
        n=a['count']; isz=np.dtype(dtype).itemsize
        raw=np.frombuffer(b,dtype=np.uint8)
        out=np.empty((n,ncomp),dtype=dtype)
        for c in range(ncomp):
            idx=off+np.arange(n)*stride+c*isz
            out[:,c]=np.frombuffer(b'' .join([bytes(raw[k:k+isz]) for k in idx]),dtype=dtype) if False else np.ndarray((n,),dtype=dtype,buffer=raw,offset=off+c*isz,strides=(stride,))
        return out
    at=prim['attributes']
    return dict(j=j,b=b,joints=view(at['JOINTS_0'],np.uint8,4),pos=view(at['POSITION'],np.int16,3),nor=view(at['NORMAL'],{5120:np.int8,5122:np.int16,5126:np.float32}[j['accessors'][at['NORMAL']]['componentType']],3),
                uv=view(at['TEXCOORD_0'],np.uint16,2),w=view(at['WEIGHTS_0'],np.uint8,4),idx=view(prim['indices'],np.uint16,1)[:,0])
