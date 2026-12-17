"""Quita el borde de papel blanco que a veces deja el modelo alrededor de la acuarela (las portadas van a sangre en la
app) y rehace la miniatura. generar.py lo llama al guardar cada portada; a mano: python3 recortar.py [id ...]."""
import sys
from pathlib import Path

from PIL import Image, ImageOps

PORTADAS = Path(__file__).resolve().parent.parent.parent / 'public' / 'planes'
ANCHO, ANCHO_MINI = 1280, 320


def _papel(fila) -> bool:
    """Una fila o columna casi blanca y pareja es papel, no cielo pintado."""
    claros = sum(1 for v in fila if v > 228)
    return claros > len(fila) * 0.9


def recortar(src: Path):
    img = Image.open(src).convert('RGB')
    gris = img.convert('L')
    w, h = gris.size
    px = gris.load()
    filas = lambda y: [px[x, y] for x in range(0, w, 4)]
    cols = lambda x: [px[x, y] for y in range(0, h, 4)]
    lim = 0.12  # nunca se come más del 12 % de un lado
    top = next((y for y in range(int(h * lim)) if not _papel(filas(y))), 0)
    bot = next((y for y in range(h - 1, int(h * (1 - lim)), -1) if not _papel(filas(y))), h - 1)
    izq = next((x for x in range(int(w * lim)) if not _papel(cols(x))), 0)
    der = next((x for x in range(w - 1, int(w * (1 - lim)), -1) if not _papel(cols(x))), w - 1)
    # El borde del papel es irregular: se entra un 2 % más para que no quede ningún rastro
    m = int(min(w, h) * 0.02)
    if top or izq or bot < h - 1 or der < w - 1:
        caja = (izq + (m if izq else 0), top + (m if top else 0), der - (m if der < w - 1 else 0), bot - (m if bot < h - 1 else 0))
        img = img.crop(caja)
    img = ImageOps.fit(img, (ANCHO, round(ANCHO * 2 / 3)), Image.LANCZOS)
    img.save(src, 'WEBP', quality=80, method=6)
    (PORTADAS / 'mini').mkdir(exist_ok=True)
    mini = img.copy()
    mini.thumbnail((ANCHO_MINI, ANCHO_MINI), Image.LANCZOS)
    mini.save(PORTADAS / 'mini' / src.name, 'WEBP', quality=78, method=6)


if __name__ == '__main__':
    ids = sys.argv[1:]
    for f in sorted(PORTADAS.glob('*.webp')):
        if not ids or f.stem in ids:
            recortar(f)
