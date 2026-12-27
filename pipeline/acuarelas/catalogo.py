"""Catálogo de las acuarelas de plantas, animales, objetos, monedas y el templo (Mike, 2026-12-27).

Como los retratos de los personajes: una acuarela cálida por cada cosa de la Biblia que se puede ver, para enseñarla
en los estudios como una cita. Si ya existe una imagen libre se pinta en acuarela a partir de ella (obra derivada,
así que solo se usan las que lo permiten: dominio público, CC0, CC BY o CC BY-SA, con su crédito); si no, se pinta
desde lo que dice el texto.

De dónde sale cada cosa:
- Las entradas de los manuales Flora, Fauna and Realia de las Sociedades Bíblicas Unidas (CC BY-SA 4.0), las mismas
  de /objeto/<id> (pipeline/build_fuentes_abiertas.py), con las imágenes de su colección (images/ubs-release.xml,
  CC BY-SA 4.0 salvo que el crédito de la imagen diga otra licencia). Cada imagen trae el título y la descripción en
  español y los versículos donde sale.
- Los lugares de las fichas (public/data/fichas, de `npm run data`) que tienen foto libre de Wikimedia Commons
  (OpenBible.info): se pintan como pudo verse en tiempos de la Biblia, sin lo moderno. Ids lugar-<id de la ficha>.
- extras.json: lo que los manuales no ilustran (monedas, utensilios del templo…), con una foto libre de Wikimedia
  Commons cuando la hay y siempre con su descripción para pintarla desde el texto.

Salida: catalogo.json, {id: {tipo, en, es, desc, fuente, refs, texto}}; generar.py lo pinta.
Uso: python3 pipeline/acuarelas/catalogo.py   (después de `npm run data`, para los lugares)
"""
import html
import json
import re
import sys
import urllib.request
from pathlib import Path

AQUI = Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI.parent))
from books import BOOKS  # noqa: E402

COMMIT = 'a15a96cfaa4ca18a6c0339016645ba1e534db3c8'
RAW = f'https://raw.githubusercontent.com/ubsicap/ubs-open-license/{COMMIT}/'
CACHE = AQUI.parent / '.cache' / 'fuentes-abiertas'
IMAGENES = 'https://d18g7qbkwqqlmo.cloudfront.net/0x0/'
IDS = [b[0] for b in BOOKS]

# Colecciones con fotos o dibujos de lo real; las de OPEN-AI (ilustraciones de ChatGPT) solo si no hay otra.
REALES = ('WEB', 'PRITZ', 'BOOT', 'UBS', 'FAUNA')
# Las variantes con rótulos en otro idioma (diagramas): la acuarela no lleva letras, así que se pinta la española o
# una sin rótulos.
ROTULOS = re.compile(r'_(en|hans|hant|prt|fr|ru|sw|id|ar|pt)$')
# Créditos que no dicen de quién es o qué licencia tiene, o que no dejan hacer obras derivadas.
SIN_PERMISO = re.compile(r'^\s*$|source unknown|©\s*unknown|\bnd\b|-nd\b|\bnc\b|-nc\b|all rights reserved', re.I)


def bajar(nombre, url):
    path = CACHE / nombre
    if not path.exists():
        CACHE.mkdir(parents=True, exist_ok=True)
        print(f'Descargando {nombre}…')
        path.write_bytes(urllib.request.urlopen(url, timeout=300).read())
    return path.read_text(encoding='utf-8')


def ref(code):
    b, c, v = int(code[:3]), int(code[3:6]), int(code[6:9])
    return f'{IDS[b - 1]}.{c}.{v}' if 1 <= b <= 66 and c and v else None


def limpio(t):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', '', t or ''))).strip()


def licencia(credito):
    """La licencia que dice el crédito; las de la colección de UBS sin otra, CC BY-SA 4.0."""
    c = credito.lower()
    for pat, nombre in ((r'cc0', 'CC0'), (r'public domain|dominio público|\bpd\b', 'Dominio público'),
                        (r'cc[ -]by[ -]sa[ -]?(\d\.\d)?', 'CC BY-SA'), (r'cc[ -]by[ -]?(\d\.\d)?', 'CC BY')):
        m = re.search(pat, c)
        if m:
            return nombre + (f' {m.group(1)}' if m.lastindex and m.group(1) else '')
    return 'CC BY-SA 4.0'


def imagenes_ubs():
    xml = bajar('ubs-release.xml', RAW + 'images/ubs-release.xml')
    out = []
    for b in re.findall(r'<BibleImage .*?</BibleImage>', xml, flags=re.S):
        def g(p):
            m = re.search(p, b, flags=re.S)
            return limpio(m.group(1)) if m else ''
        iid = g(r'Id="([^"]+)"')
        coleccion = g(r'<Collection>(.*?)</Collection>')
        credito = g(r'<Copyright>(.*?)</Copyright>')
        temas = re.findall(r'<ThematicLink>(\w+):([\d.]+)</ThematicLink>', b)
        if not temas or SIN_PERMISO.search(credito) or (ROTULOS.search(iid) and not iid.endswith('_sp')):
            continue
        es = re.search(r'LanguageCode="es">(.*?)</Definition>', b, flags=re.S)
        es = es.group(1) if es else ''
        out.append({
            'id': iid, 'coleccion': coleccion,
            'url': IMAGENES + coleccion + '/' + g(r'<FileName>(.*?)</FileName>'),
            'credito': credito.removeprefix('© ').strip(), 'licencia': licencia(credito),
            'es': limpio((re.search(r'<Title>(.*?)</Title>', es, flags=re.S) or [None, ''])[1]),
            'desc': limpio((re.search(r'<Description>(.*?)</Description>', es, flags=re.S) or [None, ''])[1]),
            'temas': [f'{t.lower()}-{k}' for t, k in temas],
            'refs': [r for r in (ref(c) for c in re.findall(r'<Reference>(\d{14})</Reference>', b)) if r],
        })
    return out


def entradas_ffr():
    """{id: {tipo, en, texto, refs}} de las entradas con palabras de la Biblia (como build_objetos)."""
    out = {}
    for tipo in ('FLORA', 'FAUNA', 'REALIA'):
        raw = bajar(f'ffr-{tipo.lower()}.xml', RAW + f'flora-fauna-realia/XML/{tipo}_1.1_en.xml')
        for m in re.finditer(r'<ThemLex_Entry Key="([\d.]+)">(.*?)</ThemLex_Entry>', raw, flags=re.S):
            key, body = m.groups()
            if '<Lemma>' not in body:
                continue
            parrafos = [limpio(re.sub(r'<s>\d+</s>|<Image[^>]*/>', '', p)) for p in re.findall(r'<Paragraph>(.*?)</Paragraph>', body, flags=re.S)]
            refs = []
            for code in re.findall(r'<Reference>(\d{14})</Reference>', body):
                r = ref(code)
                if r and r not in refs:
                    refs.append(r)
            out[f'{tipo.lower()}-{key}'] = {
                'tipo': tipo.lower(), 'en': limpio(re.search(r'<Title>(.*?)</Title>', body, flags=re.S).group(1)),
                # Lo primero que dice el manual: basta para pintarla sin foto.
                'texto': ' '.join(p for p in parrafos if p)[:900], 'refs': refs,
            }
    return out


def elegir(imgs, en, oid):
    """La mejor imagen de partida: la que es de esta entrada (no de otra que la comparte: el burro traía la foto de un
    perro), la que no trae otras entradas, y una foto o un dibujo de lo real antes que una ilustración de IA."""
    palabras = {w for w in re.findall(r'[a-z]{3,}', en.lower())} | {w.rstrip('s') for w in re.findall(r'[a-z]{4,}', en.lower())}
    def nombra(i):
        return any(w in i['id'].lower() for w in palabras)
    return sorted(imgs, key=lambda i: (not nombra(i), len(i['temas']) > 1 and i['temas'][0] != oid, i['coleccion'] not in REALES))[0]


def lugares():
    """Los lugares de las fichas con foto libre: {lugar-<id>: entrada}."""
    out = {}
    carpeta = AQUI.parent.parent / 'public' / 'data' / 'fichas' / 'f'
    if not carpeta.is_dir():
        print('Aviso: sin public/data/fichas (corre antes npm run data): el catálogo queda sin lugares')
        return out
    for f in sorted(carpeta.glob('*.json')):
        d = json.loads(f.read_text(encoding='utf-8'))
        foto = d.get('foto')
        if d.get('tipo') != 'l' or not foto or SIN_PERMISO.search(foto.get('license', '')):
            continue
        refs = [f'{b}.{c}.{v}' for b, caps in d.get('citas', []) for c, vs in caps for v in vs]
        nombre = d['nombre'].split(' (')[0]
        out[f'lugar-{d["id"]}'] = {
            'tipo': 'lugar', 'en': d.get('en', '').split('.')[0][:80] or nombre, 'es': nombre, 'desc': '',
            'texto': (d.get('en') or '')[:600], 'refs': refs, 'ficha': d['id'],
            'fuente': {'id': foto['page'].rsplit('/', 1)[-1], 'url': foto['img'], 'pagina': foto['page'],
                       'credito': f'{foto.get("author") or "Wikimedia Commons"}, vía Wikimedia Commons',
                       'licencia': foto['license'].replace('PD', 'Dominio público')},
        }
    return out


def main():
    ffr = entradas_ffr()
    imgs = imagenes_ubs()
    # Los nombres en español (nombres.json, como los llama la RV1909 cuando se puede): el título de la imagen de UBS a
    # veces es de otra cosa (el denario traía «Tiberio»).
    nombres = json.loads((AQUI / 'nombres.json').read_text(encoding='utf-8'))
    catalogo = {}
    for oid, e in ffr.items():
        suyas = [i for i in imgs if oid in i['temas']]
        if not suyas:
            continue  # sin imagen en los manuales: entra por extras.json si hace falta
        i = elegir(suyas, e['en'], oid)
        refs = list(dict.fromkeys(e['refs'] + [r for s in suyas for r in s['refs']]))
        catalogo[oid] = {
            'tipo': e['tipo'], 'en': e['en'], 'es': nombres.get(oid) or i['es'], 'desc': i['desc'], 'texto': e['texto'], 'refs': refs,
            'fuente': {k: i[k] for k in ('id', 'url', 'credito', 'licencia')},
        }
    catalogo.update(lugares())
    extras = json.loads((AQUI / 'extras.json').read_text(encoding='utf-8'))
    for oid, e in extras.items():
        catalogo[oid] = {**e, 'es': nombres.get(oid) or e['es'], 'fuente': e.get('fuente')}
    # Construcciones, utensilios del culto, vestiduras, el arca de Noé y monedas: al pie de la letra (medidas.json).
    # Se pintan desde el texto (las fotos de los manuales son a menudo maquetas modernas) salvo las monedas.
    medidas = json.loads((AQUI / 'medidas.json').read_text(encoding='utf-8'))
    for oid, m in medidas.items():
        if oid.startswith('_') or oid not in catalogo:
            continue
        e = catalogo[oid]
        catalogo[oid] = {
            **e, 'desc': m['desc'], 'texto': m['texto'], 'refs': list(dict.fromkeys(m['refs'] + e['refs'])),
            'fuente': m.get('fuente') or (e['fuente'] if m.get('foto') else None), 'precisa': True, 'revisar': m['revisar'],
        }
        if m.get('guia'):
            catalogo[oid]['guia'] = m['guia']
        for campo in ('nota', 'estilo'):
            if m.get(campo):
                catalogo[oid][campo] = m[campo]
    # Lo que se corrigió al revisar las láminas una por una (correcciones.json): el prompt extra, las fotos descartadas
    # y los nombres o textos que estaban mal (el bisonte americano que era el uro).
    correcciones = json.loads((AQUI / 'correcciones.json').read_text(encoding='utf-8'))
    for oid, c in correcciones.items():
        if oid.startswith('_') or oid not in catalogo:
            continue
        e = {**catalogo[oid], **{k: v for k, v in c.items() if k != 'sin_foto'}}
        if c.get('sin_foto') and e.get('fuente'):
            e['fuente_descartada'] = e['fuente']
            e['fuente'] = None
        catalogo[oid] = e
    faltan = [k for k in catalogo if k not in nombres and not k.startswith('lugar-')]
    if faltan:
        print(f'Aviso: sin nombre en español en nombres.json: {", ".join(faltan)}')
    (AQUI / 'catalogo.json').write_text(json.dumps(catalogo, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    por_tipo = {}
    for e in catalogo.values():
        por_tipo[e['tipo']] = por_tipo.get(e['tipo'], 0) + 1
    print(f'{len(catalogo)} acuarelas en el catálogo: {por_tipo}')


if __name__ == '__main__':
    main()
