# Half-size copies of every texture for phones, next to the originals in lite/.
import os,sys,glob,io,json,struct
from concurrent.futures import ProcessPoolExecutor
from PIL import Image
R=sys.argv[1]+'/dist/city/assets/'
def one(f):
    d,n=os.path.split(f); i=Image.open(f); w,h=i.size; hero='player' in n
    if d.endswith('tex'): k=1024 if n in('cobble_diff.webp','setts_diff.webp') else 256 if '_arm' in n else 2048 if n in('sky.webp','leaf.webp') else 512
    else: k=(1024 if not n.endswith('_g.webp') else 512) if hero else (512 if n.count('_')==1 else 256)
    if hero and 'hair' in n: k=512
    s=min(1,k/max(w,h)); o=d+'/lite/'+n; os.makedirs(d+'/lite',exist_ok=True)
    if n=='leaf.webp':  # weight the colour by the cut-out so no dark rims appear
        i=i.convert('RGBa').resize((round(w*s),round(h*s)),Image.LANCZOS).convert('RGBA')
    elif s<1: i=i.resize((round(w*s),round(h*s)),Image.LANCZOS)
    i.save(o,quality=88,method=5,exact=True); return i.size[0]*i.size[1]*4*4/3
def glb(f,o,k):
    b=open(f,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n]); bin=b[28+n:]; views=j['bufferViews']; im={x['bufferView']:x for x in j.get('images',[]) if 'bufferView' in x}; out=b''
    for q,v in enumerate(views):
        s=bin[v.get('byteOffset',0):v.get('byteOffset',0)+v['byteLength']]
        if q in im:
            i=Image.open(io.BytesIO(s)); F=i.format; a=max(i.size)
            if a>256: i=i.resize([max(1,round(x*min(k/a,1))) for x in i.size],Image.LANCZOS)
            t=io.BytesIO(); i.save(t,F,**({'quality':88} if F!='PNG' else {'optimize':True})); s=t.getvalue()
        out+=b'\0'*(-len(out)%4); v['byteOffset']=len(out); v['byteLength']=len(s); out+=s
    out+=b'\0'*(-len(out)%4); j['buffers'][0]['byteLength']=len(out); h=json.dumps(j,separators=(',',':')).encode(); h+=b' '*(-len(h)%4)
    open(o,'wb').write(struct.pack('<4sII',b'glTF',2,28+len(h)+len(out))+struct.pack('<I4s',len(h),b'JSON')+h+struct.pack('<I4s',len(out),b'BIN\0')+out); print(len(b),os.path.getsize(o))
if __name__=='__main__':
    fs=[] if len(sys.argv)>2 else glob.glob(R+'tex/*.webp')+glob.glob(R+'people/*.webp')
    with ProcessPoolExecutor(4) as p: r=list(p.map(one,fs))
    print(len(fs),sum(r)/1048576); glb(R+'bike.glb',R+'bike-lite.glb',512)
