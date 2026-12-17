"""Portadas en acuarela de los planes de lectura (Mike, 2026-12-17), con los mismos modelos de Cloudflare AI Gateway
que los retratos de personajes y las ilustraciones del Espacio Niños (pipeline/ilustraciones/generar.py).

Cada plan de portadas.json es una escena sin personas (paisaje o naturaleza muerta de su tierra y su época). Con el
estilo elegido las guarda en public/planes/<id>.webp a 1280 px (3:2) y una miniatura de 320 px en public/planes/mini/.
Con --probar deja candidatas de cada estilo en candidatas/<id>-<estilo>.webp para comparar. No se vuelven a pedir las
que ya existen.

Necesita CLOUDFLARE_ACCOUNT_ID y CLOUDFLARE_AI_API_TOKEN. Uso: python3 generar.py [--probar] [id ...]
"""
import json
import sys
from pathlib import Path

from PIL import Image

AQUI = Path(__file__).parent
sys.path.insert(0, str(AQUI.parent / 'ilustraciones'))
import generar as ilus  # noqa: E402

MODELO = ('google/nano-banana-2', {'aspect_ratio': '3:2'})
ilus.ANCHO = 1280
ELEGIDO = 'calida'
CANDIDATAS = AQUI / 'candidatas'
PORTADAS = AQUI.parent.parent / 'public' / 'planes'
MINI = PORTADAS / 'mini'
ANCHO_MINI = 320


def miniatura(src: Path):
    MINI.mkdir(parents=True, exist_ok=True)
    img = Image.open(src).convert('RGB')
    img.thumbnail((ANCHO_MINI, ANCHO_MINI), Image.LANCZOS)
    img.save(MINI / src.name, 'WEBP', quality=78, method=6)


def main():
    if not ilus.CUENTA or not ilus.TOKEN:
        sys.exit('Faltan CLOUDFLARE_ACCOUNT_ID y CLOUDFLARE_AI_API_TOKEN')
    cfg = json.loads((AQUI / 'portadas.json').read_text())
    args = sys.argv[1:]
    probar = '--probar' in args
    ids = [a for a in args if not a.startswith('--')] or list(cfg['planes'])
    estilos = cfg['estilos'] if probar else {ELEGIDO: cfg['estilos'][ELEGIDO]}
    (CANDIDATAS if probar else PORTADAS).mkdir(parents=True, exist_ok=True)
    fallos = 0
    for id_ in ids:
        for nombre, estilo in estilos.items():
            destino = CANDIDATAS / f'{id_}-{nombre}.webp' if probar else PORTADAS / f'{id_}.webp'
            if destino.exists():
                continue
            try:
                ilus.webp(ilus.pedir(*MODELO[:1], f'{estilo}\n\nScene: {cfg["planes"][id_]}', MODELO[1]), destino)
                if not probar:
                    miniatura(destino)
                print(f'✓ {destino.name} ({destino.stat().st_size // 1024} KB)', flush=True)
            except Exception as err:
                fallos += 1
                print(f'::warning::{id_} con {nombre}: {err}', flush=True)
    if fallos:
        print(f'{fallos} portadas no se generaron')


if __name__ == '__main__':
    main()
