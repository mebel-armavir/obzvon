"""Переводит рендеры в WebP для сайта.
- img/*.jpg (студийные кадры): полный размер + уменьшенная копия *_s.webp (для карточек).
- img/*.png и img/turn/*.png (прозрачный фон с тенью): WebP с альфой; тень плавно гаснет к краям кадра,
  чтобы не было видно границы ловушки тени. Для *_coll дополнительно *_s.webp.
Запуск: python3 styles/magazin/webp.py [папка]   (по умолчанию styles/magazin/sekunda/img). Исходники после перевода удаляются."""
import sys, os, glob
from PIL import Image, ImageChops

d = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), "sekunda", "img")

for f in sorted(glob.glob(os.path.join(d, "*.jpg"))):
    base = f[:-4]
    im = Image.open(f).convert("RGB")
    im.save(base + ".webp", "WEBP", quality=84, method=6)
    if not base.endswith(("_hero", "_herom")):
        w = 600
        im.resize((w, round(im.height * w / im.width)), Image.LANCZOS).save(base + "_s.webp", "WEBP", quality=82, method=6)
    os.remove(f)
    print("webp", os.path.basename(base))

_masks = {}
def falloff(size):
    """Маска: 255 в середине, плавно к 0 у краёв (эллипс). Действует только на полупрозрачную тень."""
    if size not in _masks:
        w, h = size
        sw, sh = 160, 200
        m = Image.new("L", (sw, sh))
        px = m.load()
        for y in range(sh):
            for x in range(sw):
                dx, dy = (x + .5) / sw - .5, (y + .5) / sh - .58
                r = ((dx / .46) ** 2 + (dy / .40) ** 2) ** .5
                t = min(1, max(0, (r - .62) / .38))
                px[x, y] = round(255 * (1 - t * t * (3 - 2 * t)))
        _masks[size] = m.resize(size, Image.BICUBIC)
    return _masks[size]

def png(f, quality, small):
    base = f[:-4]
    im = Image.open(f).convert("RGBA")
    a = im.getchannel("A")
    solid = a.point(lambda v: 255 if v >= 250 else 0)            # металл и стекло не трогаем
    faded = ImageChops.multiply(a, falloff(im.size))
    im.putalpha(ImageChops.lighter(faded, ImageChops.multiply(a, solid)))
    im.save(base + ".webp", "WEBP", quality=quality, alpha_quality=90, method=6)
    if small:
        w = 600
        im.resize((w, round(im.height * w / im.width)), Image.LANCZOS).save(base + "_s.webp", "WEBP", quality=quality, alpha_quality=85, method=6)
    os.remove(f)
    print("webp", os.path.relpath(base, d))

for f in sorted(glob.glob(os.path.join(d, "*.png"))):
    png(f, 86, f.endswith("_coll.png"))
for f in sorted(glob.glob(os.path.join(d, "turn", "*.png"))):
    png(f, 76, False)
