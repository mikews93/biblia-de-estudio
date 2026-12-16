"""Miniaturas de los retratos (public/retratos/mini/<id>.webp, 240 px) para las listas y el árbol familiar.

El retrato de 640 px ocupa 1,6 MB de memoria al pintarse; con cientos en la lista de /personajes la app de Android se
ponía lenta (2026-12-16). Las listas usan estas miniaturas (unos 8 KB, 230 KB en memoria). Se hacen solas al final de
generar.py; a mano: python3 miniaturas.py [--todas]. Sin --todas solo hace las que faltan o están viejas.
"""
import sys
from pathlib import Path

from PIL import Image

RETRATOS = Path(__file__).resolve().parent.parent.parent.parent / 'public' / 'retratos'
MINI = RETRATOS / 'mini'
LADO = 240


def hacer(todas=False):
    MINI.mkdir(exist_ok=True)
    hechas = 0
    for src in sorted(RETRATOS.glob('*.webp')):
        dst = MINI / src.name
        if not todas and dst.exists() and dst.stat().st_mtime >= src.stat().st_mtime:
            continue
        img = Image.open(src).convert('RGB')
        img.thumbnail((LADO, LADO), Image.LANCZOS)
        img.save(dst, 'WEBP', quality=78, method=6)
        hechas += 1
    # Sin miniaturas huérfanas de retratos que se quitaron
    for dst in MINI.glob('*.webp'):
        if not (RETRATOS / dst.name).exists():
            dst.unlink()
    return hechas


if __name__ == '__main__':
    print(f'{hacer("--todas" in sys.argv)} miniaturas hechas')
