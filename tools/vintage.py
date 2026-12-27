"""Pack VladNeko's Vintage Bicycle GLB for Prešov Ride. Requires numpy, ImageMagick."""
import json
import struct
import subprocess
import zlib
import sys
from pathlib import Path
import numpy as np

source = Path(sys.argv[1]).read_bytes()
length, = struct.unpack_from('<I', source, 12)
g = json.loads(source[20:20+length])
buf = memoryview(source)[28+length:]
assert g['asset']['extras']['title'] == 'Vintage Bicycle'
mat = np.array(g['nodes'][3]['matrix']).reshape(4,4).T
def view(k):
    item = g['bufferViews'][k]
    off = item.get('byteOffset', 0)
    return buf[off:off+item['byteLength']]

def acc(k):
    item = g['accessors'][k]
    data = np.frombuffer(view(item['bufferView']), count=item['count']*{'VEC3':3,'VEC2':2,'SCALAR':1}[item['type']], offset=item.get('byteOffset', 0),
                         dtype={5126:'<f4',5125:'<u4',5123:'<u2'}[item['componentType']])
    return data.reshape(item['count'], -1)

# Weld across UV seams only to identify components. Keep original UVs and hard edges.
def parts(i):
 p=acc(i*5); faces=acc(i*5+4).reshape(-1,3)
 ix=np.unique(np.round(p,5),axis=0,return_inverse=True)[1].ravel()
 par=list(range(len(p)))
 def root(a):
  while a!=par[a]:
   par[a]=par[par[a]]
   a=par[a]
  return a
 for a,b,c in ix[faces]:
  r=root(a);par[root(b)]=r;par[root(c)]=r
 idx=np.array([root(t) for t in ix[faces[:,0]]])
 return p,faces,sorted([faces[idx==id] for id in np.unique(idx)],key=len,reverse=True)
def world(p):return (p@mat[:3,:3].T+mat[:3,3])*.001

# Positions in metres relative to crank station. Parent-space offsets are emitted below.
pivots = dict(frame=[0,0,0], fork=[.49,.695,.0005], front=[.6619,.34029,.0005],
              rear=[-.45489,.34029,.0005], crank=[.0019,.329,.002],
              left=[-.138,.419,-.112], right=[.143,.238,.118],
              sprocket=[-.454,.340,.057], housing=[0,0,0])
parents = dict(front='fork',left='crank',right='crank')
names = list(pivots)
layout = {}
def split(i,j,x,y,z):
    if i == 6:
        return 'front' if x > .1 else 'rear'
    if i == 1:
        for name in ['left','right']:
            a,b,c = pivots[name]
            if abs(z) > .052 and np.hypot(x-a,y-b)<.05:
                return name
        if j in [71,72,73,74]: return 'crank'
        if y > .89 or x > .45 and y < .73: return 'fork'
    if i == 0 and j in [2,4,7,15,16,19]: return 'fork'
    if i == 2 and x > .15: return 'fork'
    if i == 3:
        if j in [0,1,2,3,8,9]: return 'crank'
        if j == 5: return 'sprocket'
    if i == 5:
        if j in [2,4,5]: return 'fork'
        if j == 0: return 'housing'
    return 'frame'

webp='EXT_texture_webp'
out = dict(asset=dict(version='2.0', generator='Prešov Ride', extras=g['asset']['extras']),
           extensionsRequired=[webp], extensionsUsed=[webp], scene=0, scenes=[dict(nodes=[0])],
           nodes=[], meshes=[], materials=[], textures=[], images=[], accessors=[], bufferViews=[])
binary = bytearray()
def store(data, **options):
    offset=len(binary)
    binary.extend(data)
    binary.extend(b'\0'*(-len(binary)%4))
    out['bufferViews'].append(dict(buffer=0,byteOffset=offset,byteLength=len(data),**options))
    return len(out['bufferViews'])-1

def attribute(data, kind, **opts):
    indices = kind == 'SCALAR'
    dtype = '<u2' if indices or kind=='VEC2' else '<f4'
    key = store(data.astype(dtype).tobytes(),target=34963 if indices else 34962)
    out['accessors'].append(dict(bufferView=key, count=len(data), type=kind,
                                 componentType=5123 if dtype=='<u2' else 5126, **opts))
    return len(out['accessors'])-1

for name,pivot in pivots.items():
    parent = parents.get(name,'frame')
    delta = np.subtract(pivot,pivots[parent]) if name!='frame' else [-.103505,-.00029,-.0005]
    children = [names.index(n) for n in names[1:] if parents.get(n,'frame')==name]
    node = dict(name=name, mesh=names.index(name), translation=list(map(float,delta)))
    if children: node['children']=children
    out['nodes'].append(node)
    out['meshes'].append(dict(name=name,primitives=[]))

for i in range(7):
    points,faces,components=parts(i)
    xyz = (world(points)+[.331,-.091,.007])*2
    normal = acc(i*5+1) @ (mat[:3,:3]/100).T
    uv = acc(i*5+3)
    groups={}
    for j,tris in enumerate(components):
        idx = np.unique(tris)
        pts=xyz[idx]
        center=(pts.min(0)+pts.max(0))/2
        name=split(i,j,*center)
        if i==4 or i==1 and center[1]>.768 and center[0]<0:
            xyz[idx]+=[-.024,.073,0]
        if i==0 and j==0:
            weight=np.clip((pts[:,1]-.752)/.035,0,1)*(pts[:,0]<-.10)
            xyz[idx]+=weight[:,None]*[-.024,.073,0]
        if i==6 and j<2:
            radii=np.linalg.norm((xyz[tris]-pivots[name])[:,:,:2],axis=2)
            tire=radii.mean(1)>.295
            groups.setdefault((name,7),[]).append(tris[tire])
            tris=tris[~tire]
        groups.setdefault((name,i),[]).append(tris)
    for (name,material), arrays in groups.items():
        vertices,indices=np.unique(np.concatenate(arrays).ravel(),return_inverse=True)
        pos=(xyz[vertices]-pivots[name]).astype('<f4')
        n=normal[vertices]
        if name in ['left','right']:
            # Neutralise the scan's unequal pedal rotations about each spindle.
            a=0.94 if name=='left' else -0.18
            r=np.array([[np.cos(a),np.sin(a)],[-np.sin(a),np.cos(a)]])
            for ar in [pos,n]: ar[:,:2]=ar[:,:2]@r
        attrs=dict(POSITION=attribute(pos,'VEC3',min=pos.min(0).tolist(),max=pos.max(0).tolist()),
                   NORMAL=attribute(n,'VEC3'),
                   TEXCOORD_0=attribute(np.rint(uv[vertices]*65535),'VEC2',normalized=True))
        out['meshes'][names.index(name)]['primitives'].append(
            dict(attributes=attrs,indices=attribute(indices.ravel(),'SCALAR'),material=material))

def recover_normal(src):
    # The provided GLB ends 153560 bytes early, inside the last wheel normal PNG.
    # Preserve complete scanlines and fill only the missing rows with tangent +Z.
    assert src[24:26] == bytes([8,2])
    w,h = struct.unpack_from('>2I',src,16)
    payload = bytearray()
    off = 8
    while off+8 < len(src):
        n,tag=struct.unpack_from('>I4s',src,off)
        if tag==b'IDAT': payload.extend(src[off+8:off+8+n])
        off+=n+12
    raw=zlib.decompressobj().decompress(payload)
    stride=w*3+1
    rows=len(raw)//stride
    assert h*.8 < rows <= h
    print('Recovered',rows,'of',h,'wheel normal rows')
    data=raw[:rows*stride]+(bytes([0])+bytes([128,128,255])*w)*(h-rows)
    def chunk(tag,content):
        return struct.pack('>I',len(content))+tag+content+struct.pack('>I',zlib.crc32(tag+content))
    return bytes(src[:33])+chunk(b'IDAT',zlib.compress(data))+chunk(b'IEND',b'')

for i,side in enumerate([1024,512,1024,512,512,512,512,512,512,512,512,512,1024,512]):
    src = view(g['images'][g['textures'][i]['source']]['bufferView'])
    if i == 13 and src[-8:-4]!=b'IEND': src=recover_normal(src)
    converted = subprocess.run(['convert','png:-','-resize',str(side)+'x'+str(side),
                                 '-strip','-quality','88' if i%2==0 else '91','webp:-'],
                                 input=src,stdout=subprocess.PIPE,check=True)
    out['images'].append(dict(bufferView=store(converted.stdout),mimeType='image/webp'))
    out['textures'].append(dict(extensions={webp:dict(source=i)}))
for i,(name,metal,rough) in enumerate([
    ('Enamel',.30,.36),('Hardware',.57,.38),('Brakes',.74,.35),('Steel',.82,.33),
    ('Leather',.02,.58),('Mudguards',.46,.46),('Alloy',.81,.32),('Tyres',.01,.83)]):
    k=min(i,6)*2
    out['materials'].append(dict(name=name,doubleSided=True,normalTexture=dict(index=k+1,scale=.65),
        pbrMetallicRoughness=dict(baseColorTexture=dict(index=k),metallicFactor=metal,roughnessFactor=rough)))
out['buffers']=[dict(byteLength=len(binary))]
header=json.dumps(out,separators=(',',':')).encode()
header+=b' '*(-len(header)%4)
result=struct.pack('<4sIIII',b'glTF',2,28+len(header)+len(binary),len(header),0x4e4f534a)+header+struct.pack('<II',len(binary),0x004e4942)+binary
Path(sys.argv[2]).write_bytes(result)
print(len(result),'bytes')
