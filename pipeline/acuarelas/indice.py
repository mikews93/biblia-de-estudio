"""Las acuarelas ya pintadas (public/acuarelas/<id>.webp), para la app y la IA de los estudios.

Lo llama build_data.py al final. Escribe en public/data:
  acuarelas/indice.json             {id: [nombre, descripción, tipo, crédito de la imagen de partida o null, licencia o
                                    null, adónde lleva al tocarla o null, nota al pie o null]}
  acuarelas/cap/<libro>/<c>.json    [[id, [versículos]]]: las que salen en ese capítulo (las palabras de los manuales
                                    de UBS y los versículos de su imagen), las de menos versículos primero
"""
import json
from collections import defaultdict
from pathlib import Path

AQUI = Path(__file__).resolve().parent
ACUARELAS = AQUI.parent.parent / 'public' / 'acuarelas'


def write(out, rel, data):
    path = out / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')


def main(out: Path):
    catalogo = json.loads((AQUI / 'catalogo.json').read_text(encoding='utf-8'))
    pintadas = {p.stem for p in ACUARELAS.glob('*.webp')} if ACUARELAS.is_dir() else set()
    indice = {}
    por_cap = defaultdict(lambda: defaultdict(set))
    for oid, e in catalogo.items():
        if oid not in pintadas:
            continue
        f = e.get('fuente') or {}
        href = f'/ficha/{e["ficha"]}' if e.get('ficha') else f'/objeto/{oid}' if oid.split('-')[0] in ('flora', 'fauna', 'realia') else None
        indice[oid] = [e['es'], e.get('desc') or '', e['tipo'], f.get('credito'), f.get('licencia'), href, e.get('nota')]
        for r in e.get('refs', []):
            b, c, v = r.split('.')
            por_cap[(b, int(c))][oid].add(int(v))
    write(out, 'acuarelas/indice.json', indice)
    for (b, c), ids in por_cap.items():
        filas = sorted(([oid, sorted(vs)] for oid, vs in ids.items()), key=lambda f: (len(catalogo[f[0]]['refs']), f[1][0]))
        write(out, f'acuarelas/cap/{b}/{c}.json', filas)
    print(f'Acuarelas: {len(indice)} pintadas de {len(catalogo)}, en {len(por_cap)} capítulos')


if __name__ == '__main__':
    import sys
    main(Path(sys.argv[1]) if len(sys.argv) > 1 else AQUI.parent.parent / 'public' / 'data')
