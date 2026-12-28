# Patina exports -> game textures: python to_game.py EXPORTS dist/city/assets/tex
# Colours are scaled to the average the game already expects, so tints in materials.js keep their meaning.
import sys, os
from PIL import Image
import numpy as np
src, dst = sys.argv[1:3]
for name, game in (('setts', 'cobble'), ('slabs', 'setts')):
    o = lambda k: Image.open(f'{src}/{name}/{name}_{k}.png')
    f = f'{dst}/{game}_diff.webp'; old = np.asarray(Image.open(f).convert('RGB'), float); aim = old.mean((0, 1))
    x = np.asarray(o('albedo').convert('RGB'), float); x = np.clip(x * (aim.mean() / x.mean()) * (0.5 + 0.5 * (aim / aim.mean()) / (x.mean((0, 1)) / x.mean())), 0, 255)
    size = 2048; x = np.clip(aim + (x - x.mean((0, 1))) * 1.55 + (x.mean((0, 1)) - aim), 0, 255)
    Image.fromarray(x.astype('uint8')).resize((size, size), Image.LANCZOS).save(f, quality=80, method=5)
    o('normal').convert('RGB').resize((size, size), Image.LANCZOS).save(f'{dst}/{game}_nor.webp', quality=82, method=5)
    ao, ro = (o(k).convert('L').resize((1024, 1024), Image.LANCZOS) for k in ('ao', 'roughness'))
    Image.merge('RGB', (ao, ro, Image.new('L', ao.size))).save(f'{dst}/{game}_arm.webp', quality=78, method=5)
    print(game, 'was', old.shape, aim.round(), 'std', old.std().round(1), '->', x.mean((0, 1)).round(), x.std().round(1), [os.path.getsize(f'{dst}/{game}_{k}.webp') // 1024 for k in ('diff', 'nor', 'arm')])
