"""Готовит файлы сайта из рендеров: значки, медаль, кадры вращения, оборот монет"""
import sys, glob
from PIL import Image, ImageFilter
R = sys.argv[1].rstrip('/') + '/'; O = 'out/'; L = Image.LANCZOS; import os
def png(im, s, f, colors=256):
    q = im.convert('RGB').resize((s, s), L)
    if s <= 64: q = q.filter(ImageFilter.UnsharpMask(.6, 70, 0))
    q = q.quantize(colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG) if s > 64 else q; q.save(R + 'icons/' + f, optimize=True)
a = Image.open(O + 'icon_any.png'); m = Image.open(O + 'icon_mask.png')
for s, f in ((512, 'heron-512.png'), (192, 'heron-192.png'), (180, 'heron-180.png'), (48, 'heron-48.png')): png(a, s, f)
png(m, 512, 'heron-maskable-512.png')
md = Image.open(O + 'medal.png').convert('RGBA'); md.resize((264, 192), L).save(R + 'icons/heron.webp', quality=88, method=6); md.resize((880, 640), L).save(R + 'icons/heron-big.webp', quality=84, method=6)
p = Image.open(O + 'pahonia.png').convert('RGBA'); p = p.crop(p.getbbox()); p.resize((320, 320), L).save(R + 'logos/pahonia.webp', quality=86, method=6)
F = sorted(glob.glob(O + 'spin/f_*.png'))
if len(F) == 36:
    s = Image.new('RGBA', (176 * 36, 128))
    for i, f in enumerate(F): s.paste(Image.open(f).convert('RGBA').resize((176, 128), L), (176 * i, 0))
    s.save(R + 'icons/heron-turn.webp', quality=72, method=6)
F = sorted(glob.glob(O + 'big/f_*.png'))
if len(F) == 36:
    s = Image.new('RGBA', (440 * 6, 320 * 6))
    for i, f in enumerate(F): s.paste(Image.open(f).convert('RGBA').resize((440, 320), L), (440 * (i % 6), 320 * (i // 6)))
    s.save(R + 'icons/heron-round.webp', quality=72, method=6)
for f in sorted(glob.glob(R + 'icons/*') + [R + 'logos/pahonia.webp']): print(os.path.getsize(f) // 1024, 'КБ', os.path.basename(f))
