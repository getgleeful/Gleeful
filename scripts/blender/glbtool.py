# Minimal pure-python GLB read/write helpers (no node needed).
import struct, json, io
def read_glb(path):
    d=open(path,'rb').read()
    assert d[:4]==b'glTF'
    jl=struct.unpack('<I',d[12:16])[0]; j=json.loads(d[20:20+jl])
    bo=20+jl; bl=struct.unpack('<I',d[bo:bo+4])[0]; b=bytearray(d[bo+8:bo+8+bl])
    return j,b
def write_glb(path,j,b):
    while len(b)%4: b.append(0)
    js=json.dumps(j,separators=(',',':')).encode()
    while len(js)%4: js+=b' '
    out=struct.pack('<4sII','glTF'.encode(),2,12+8+len(js)+8+len(b))
    out+=struct.pack('<I4s',len(js),b'JSON')+js+struct.pack('<I4s',len(b),b'BIN\0')+bytes(b)
    open(path,'wb').write(out)
def replace_bufferview(j,b,bv_index,newbytes):
    """replace bytes of one bufferView, shifting all later ones (4-byte aligned)."""
    bvs=j['bufferViews']; order=sorted(range(len(bvs)),key=lambda i:bvs[i].get('byteOffset',0))
    chunks=[]; 
    for i in order:
        o=bvs[i].get('byteOffset',0); l=bvs[i]['byteLength']
        chunks.append((i,newbytes if i==bv_index else bytes(b[o:o+l])))
    nb=bytearray()
    for i,c in chunks:
        while len(nb)%4: nb.append(0)
        bvs[i]['byteOffset']=len(nb); bvs[i]['byteLength']=len(c); nb+=c
    j['buffers'][0]['byteLength']=len(nb)
    return nb
def swap_texture(inp,img_bytes,out,mime='image/jpeg',image_index=0):
    j,b=read_glb(inp)
    im=j['images'][image_index]; im['mimeType']=mime
    nb=replace_bufferview(j,b,im['bufferView'],img_bytes)
    write_glb(out,j,nb)
if __name__=='__main__':
    import sys
    from PIL import Image
    inp,png,out=sys.argv[1:4]; q=int(sys.argv[4]) if len(sys.argv)>4 else 82
    im=Image.open(png).convert('RGB'); buf=io.BytesIO(); im.save(buf,'JPEG',quality=q,subsampling=0)
    swap_texture(inp,buf.getvalue(),out); print('wrote',out,len(buf.getvalue()))
