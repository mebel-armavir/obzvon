"""Переводит рендеры img/*.jpg в WebP для сайта: полный размер + уменьшенная копия *_s.webp (для карточек).
Запуск: python3 styles/magazin/webp.py [папка]   (по умолчанию styles/magazin/sekunda/img). JPEG после перевода удаляются."""
import sys, os, glob
from PIL import Image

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
