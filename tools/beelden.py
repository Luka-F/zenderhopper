"""Hulpje van tools/beelden.js (niet los nodig): GIF's en samengestelde beelden maken met Pillow.

  python tools/beelden.py gif   <map met beelden> <uit.gif> <fps> <ms voor> <ms na> <breedte> <kleuren> <ja|nee: dithering>
      De map heeft beelden <nr>_<tijd in ms>.png en een meta.json met 'mid' (het middelpunt in ms). Op een vast tempo
      (fps) wordt telkens het laatste beeld van dat moment genomen; één gedeeld palet voor alle beelden, zodat er niets
      flikkert. Zonder dithering is het bestand veel kleiner, maar zie je ringen in kleurverlopen.
  python tools/beelden.py jpg   <in.png> <uit.jpg> <links> <boven> <rechts> <onder> [breedte]
  python tools/beelden.py naast <uit.jpg> <hoogte> <achtergrond #rrggbb> <in1.png> <in2.png> ...
      Beelden naast elkaar, allemaal even hoog, met ruimte ertussen.
  python tools/beelden.py onder <uit.jpg> <breedte> <achtergrond #rrggbb> <in1.png> <in2.png> ...
      Beelden onder elkaar, allemaal even breed.
  Eindigt <uit> bij gif op .webp, dan wordt het een bewegende WebP in alle kleuren (kleuren en dithering tellen dan niet).
"""
import glob
import json
import os
import sys

from PIL import Image


def gif(src, out, fps, before, after, width, ncol, dith):
    meta = json.load(open(os.path.join(src, 'meta.json')))
    fr = sorted((float(os.path.basename(f).split('_')[1][:-4]), f) for f in glob.glob(os.path.join(src, '*_*.png')))
    mid, step, t, pick = meta['mid'], 1000.0 / fps, meta['mid'] - before, []
    while t <= mid + after:
        cand = [x for x in fr if x[0] <= t]
        pick.append((cand[-1] if cand else fr[0])[1])
        t += step
    imgs = []
    for f in pick:
        im = Image.open(f).convert('RGB')
        if im.width != width:
            im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
        imgs.append(im)
    if out.endswith('.webp'):
        # bewegende WebP: alle kleuren (geen ringen in kleurverlopen zoals de wazige hoes) en veel kleiner dan een GIF;
        # GitHub toont WebP sinds augustus 2025. Kleuren en dithering tellen hier niet.
        imgs[0].save(out, save_all=True, append_images=imgs[1:], duration=round(step), loop=0, quality=80, method=6)
        print(f'{os.path.basename(out)}: {len(imgs)} beelden, {width}x{imgs[0].height}, {os.path.getsize(out) / 1024 / 1024:.2f} MB')
        return
    sample = imgs[::max(1, len(imgs) // 8)][:8]
    strip = Image.new('RGB', (width, sum(i.height for i in sample)))
    y = 0
    for i in sample:
        strip.paste(i, (0, y))
        y += i.height
    pal = strip.quantize(colors=ncol, method=Image.Quantize.MEDIANCUT)
    d = Image.Dither.FLOYDSTEINBERG if dith == 'ja' else Image.Dither.NONE
    q = [i.quantize(palette=pal, dither=d) for i in imgs]
    q[0].save(out, save_all=True, append_images=q[1:], duration=round(step), loop=0, optimize=True, disposal=1)
    print(f'{os.path.basename(out)}: {len(q)} beelden, {width}x{imgs[0].height}, {os.path.getsize(out) / 1024 / 1024:.2f} MB')


def jpg(src, out, l, t, r, b, width=0):
    im = Image.open(src).convert('RGB').crop((l, t, r, b))
    if width and im.width != width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    im.save(out, quality=90, optimize=True, progressive=True)
    print(f'{os.path.basename(out)}: {im.width}x{im.height}, {os.path.getsize(out) / 1024:.0f} KB')


def onder(out, w, bg, files):
    ims = [Image.open(f).convert('RGB') for f in files]
    ims = [i.resize((w, round(i.height * w / i.width)), Image.LANCZOS) for i in ims]
    gap = round(w * 0.012)
    c = Image.new('RGB', (w, sum(i.height for i in ims) + gap * (len(ims) - 1)), bg)
    y = 0
    for i in ims:
        c.paste(i, (0, y))
        y += i.height + gap
    c.save(out, quality=90, optimize=True, progressive=True)
    print(f'{os.path.basename(out)}: {c.width}x{c.height}, {os.path.getsize(out) / 1024:.0f} KB')


def naast(out, h, bg, files):
    ims = [Image.open(f).convert('RGB') for f in files]
    ims = [i.resize((round(i.width * h / i.height), h), Image.LANCZOS) for i in ims]
    gap = round(h * 0.04)
    c = Image.new('RGB', (sum(i.width for i in ims) + gap * (len(ims) - 1), h), bg)
    x = 0
    for i in ims:
        c.paste(i, (x, 0))
        x += i.width + gap
    c.save(out, quality=90, optimize=True, progressive=True)
    print(f'{os.path.basename(out)}: {c.width}x{c.height}, {os.path.getsize(out) / 1024:.0f} KB')


if __name__ == '__main__':
    a = sys.argv[1:]
    if a[0] == 'gif':
        gif(a[1], a[2], float(a[3]), float(a[4]), float(a[5]), int(a[6]), int(a[7]), a[8])
    elif a[0] == 'jpg':
        jpg(a[1], a[2], *[int(x) for x in a[3:7]], int(a[7]) if len(a) > 7 else 0)
    elif a[0] == 'naast':
        naast(a[1], int(a[2]), a[3], a[4:])
    elif a[0] == 'onder':
        onder(a[1], int(a[2]), a[3], a[4:])
