"""Retratos en acuarela de los personajes con «Lecciones de su vida» (Mike, 2026-12-16), con los mismos modelos de
Cloudflare AI Gateway que las ilustraciones del Espacio Niños (pipeline/ilustraciones/generar.py). Jesús va de
espaldas, sin rostro (Mike, 2026-12-17), con su indicación en «aparte».

Cada persona de retratos.json se describe con lo que dice la Biblia de su aspecto (si dice algo) y con su época y su
tierra. Con el modelo elegido (nano, el estilo de acuarela) los guarda en public/retratos/<id>.webp a 640 px; con
--probar deja candidatas de los dos modelos en candidatas/<id>-<modelo>.webp para comparar. No se vuelven a pedir los
que ya existen. Después, `npm run data` marca en las fichas cuáles tienen retrato.

Necesita CLOUDFLARE_ACCOUNT_ID y CLOUDFLARE_AI_API_TOKEN. Uso: python3 generar.py [--probar] [id ...]
"""
import json
import sys
from pathlib import Path

AQUI = Path(__file__).parent
sys.path.insert(0, str(AQUI.parent.parent / 'ilustraciones'))
import generar as ilus  # noqa: E402
import miniaturas  # noqa: E402

MODELOS = {
    'nano': ('google/nano-banana-2', {'aspect_ratio': '1:1'}),
    'flux': ('black-forest-labs/flux-2-pro-preview', {'width': 1024, 'height': 1024}),
}
ilus.ANCHO = 640
ELEGIDO = 'nano'
CANDIDATAS = AQUI / 'candidatas'
RETRATOS = AQUI.parent.parent.parent / 'public' / 'retratos'


def main():
    if not ilus.CUENTA or not ilus.TOKEN:
        sys.exit('Faltan CLOUDFLARE_ACCOUNT_ID y CLOUDFLARE_AI_API_TOKEN')
    cfg = json.loads((AQUI / 'retratos.json').read_text())
    args = sys.argv[1:]
    probar = '--probar' in args
    ids = [a for a in args if not a.startswith('--')] or [*cfg['personas'], *cfg.get('aparte', {})]
    modelos = MODELOS if probar else {ELEGIDO: MODELOS[ELEGIDO]}
    (CANDIDATAS if probar else RETRATOS).mkdir(exist_ok=True)
    fallos = 0
    for id_ in ids:
        # Jesús va aparte (Mike, 2026-12-17): de espaldas, sin rostro, con su propia indicación completa
        aparte = cfg.get('aparte', {}).get(id_)
        prompt = aparte or f'{cfg["estilo"]}\n\nPerson: {cfg["personas"][id_]}'
        for nombre, (modelo, encuadre) in modelos.items():
            destino = CANDIDATAS / f'{id_}-{nombre}.webp' if probar else RETRATOS / f'{id_}.webp'
            if destino.exists():
                continue
            try:
                ilus.webp(ilus.pedir(modelo, prompt, encuadre), destino)
                print(f'✓ {destino.name} ({destino.stat().st_size // 1024} KB)', flush=True)
            except Exception as err:
                fallos += 1
                print(f'::warning::{id_} con {nombre}: {err}', flush=True)
    if not probar:
        print(f'{miniaturas.hacer()} miniaturas hechas', flush=True)
    if fallos:
        print(f'{fallos} retratos no se generaron')


if __name__ == '__main__':
    main()
