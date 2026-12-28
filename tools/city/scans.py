# 2K scans -> game textures. New surfaces are made neutral so that the colours in the code stay what they say.
import sys,os
from concurrent.futures import ProcessPoolExecutor
from PIL import Image
import numpy as np
Image.MAX_IMAGE_PIXELS=None
src,dst=sys.argv[1:3]; NEW={'travertine','oak','parquet','concrete'}
def one(a):
    n,k=a; i=Image.open(f'{src}/{n}_{"nor_gl" if k=="nor" else k}.jpg').convert('RGB'); w,h=i.size
    if n=='travertine' and k=='arm': i=i.resize((w//4,h//4),Image.LANCZOS)
    elif k=='arm': i=i.resize((1024 if n!='slate' else 512,)*2,Image.LANCZOS)
    if k=='diff' and n in NEW:
        x=np.asarray(i,float); m=x.mean((0,1)); hue=.75; x=x*(153/(m*hue+m.mean()*(1-hue))); i=Image.fromarray(np.clip(x,0,255).astype('uint8'))
    if k=='diff' and n not in NEW:  # keep the brightness the old file had
        o=Image.open(f'{dst}/{n}_diff.webp').convert('RGB'); a=np.asarray(o,float).mean((0,1)); x=np.asarray(i,float); x=x*(a/x.mean((0,1))); i=Image.fromarray(np.clip(x,0,255).astype('uint8'))
    q={'diff':78,'nor':80,'arm':78}[k]; f=f'{dst}/{n}_{k}.webp'; i.save(f,quality=q,method=5); return f'{n}_{k} {i.size} {os.path.getsize(f)//1024}k'
if __name__=='__main__':
    names=sorted({f.split('_')[0] for f in os.listdir(src)})
    with ProcessPoolExecutor(4) as p:
        for r in p.map(one,[(n,k) for n in names for k in('diff','nor','arm')]): print(r)
