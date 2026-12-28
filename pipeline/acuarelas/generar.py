"""Pinta en acuarela lo de catalogo.json, con el mismo modelo y la misma mano que los retratos de los personajes.

Con imagen de partida (una foto o un dibujo libre), el modelo la recibe y la vuelve a pintar en acuarela, fiel a la
forma del objeto, la planta o el animal; sin ella, la pinta desde lo que dice el texto. Guarda public/acuarelas/<id>.webp
(720 px de ancho, 4:3) y su miniatura en mini/ (320 px). No vuelve a pedir las que ya existen.

Necesita CLOUDFLARE_ACCOUNT_ID y CLOUDFLARE_AI_API_TOKEN (corre en el Mac de Mike: la VM no llega a Cloudflare).
Las «precisas» (medidas.json: construcciones, utensilios del culto, vestiduras, monedas) se pintan al pie de la letra
del pasaje y siempre van primero a candidatas/: solo pasan a public/ cuando alguien revisa la lámina contra su lista
«revisar» y la aprueba con --aprobar.

Uso: python3 generar.py [--probar] [id ...]   (--probar deja las muestras en candidatas/ en vez de public/)
     python3 generar.py --precisas             (pinta en candidatas/ las precisas que faltan)
     python3 generar.py --aprobar id ...       (pasa esas candidatas revisadas a public/acuarelas)
"""
import json
import sys
from pathlib import Path

from PIL import Image

AQUI = Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI.parent / 'ilustraciones'))
import generar as ilus  # noqa: E402

MODELO = 'google/nano-banana-2'
ilus.ANCHO = 720
ACUARELAS = AQUI.parent.parent / 'public' / 'acuarelas'
CANDIDATAS = AQUI / 'candidatas'
MINI = 320

ESTILO = (
    'Illustration for a Bible study app, the same hand as a set of watercolor portraits of Bible people: soft '
    'watercolor and gouache on textured paper, delicate loose outlines, warm muted palette (ochre, amber, sienna, soft '
    'olive and dusty blue). Painterly and hand-made, clearly an illustration, not a photo and not 3D. True to the land '
    'and the time of the Bible (no anachronisms). No text, no letters, no labels, no numbers, no border, no frame, no '
    'paper edge: the painting fills the whole canvas, with a soft abstract background.'
)
DESDE_FOTO = (
    'Repaint the reference image as a watercolor painting in this style. Keep the subject faithful to the reference: '
    'the same shape, proportions, parts, colors and details, so it can be recognised. Leave out anything modern or not '
    'part of the subject (museum labels, rulers, glass cases, signs, watermarks, people in modern clothes, captions, '
    'arrows, coins, collars, modern hardware such as door handles or knobs, modern breeds). Subject: {nombre}.'
)
# Un lugar: la foto es de hoy; se pinta el paisaje como pudo verse en tiempos de la Biblia.
DESDE_LUGAR = (
    'Repaint the reference photo of this place as a watercolor landscape in this style, as it may have looked in Bible '
    'times: keep the land, hills, water, ruins and the view of the photo, but leave out everything modern (buildings, '
    'roads, cars, power lines, signs, fences, tourists, modern people) and any text. No people in the foreground. '
    'Place: {nombre}.'
)
DESDE_TEXTO = 'Paint this subject from its description, faithfully: {nombre}. {texto}'
# Lo que la Biblia describe con medidas: cada número, material y pieza cuenta (Mike: «muchas veces llevan mensajes en su
# construcción y en sus medidas»).
PRECISO = (
    'This is an object described in the Bible with exact measurements. Paint it EXACTLY as the description says: keep '
    'every stated proportion, count, material and color; draw the stated number of each part so it can be counted; add '
    'nothing the description does not mention and no decoration from later traditions or other cultures. Show it alone, '
    'with no people, in the view named in the description. Subject: {nombre}. {texto}'
)


# Un esquema propio y exacto (guias/) que el modelo repinta sin cambiar el número ni la forma de las piezas.
GUIA = (
    'The reference image is an exact schematic drawing of the subject. Keep EXACTLY the number, arrangement, shapes and '
    'proportions of every part shown in it (count them: do not add or remove any); turn it into a natural, '
    'three-dimensional watercolor painting in this style, with depth, light and texture.'
)
ESTILO_FIGURAS = (
    'The second reference image is one of our own approved paintings: copy from it ONLY how the figures look '
    '(their faces, bodies, robes, the feathers of their wings, the gold and the painting style). Take NOTHING else from '
    'it: the number, position, pose and wing span of every figure come from the schematic drawing and the description.'
)
# Los esquemas se sirven desde GitHub (el repositorio es público) para pasarlos como URL al modelo.
GUIAS_URL = 'https://raw.githubusercontent.com/mikews93/biblia-de-estudio/{rama}/pipeline/acuarelas/{ruta}'


def prompt(e):
    base = _prompt(e)
    return f"{base}\n\n{e['corregir']}" if e.get('corregir') else base


def _prompt(e):
    nombre = e['en']
    if e.get('tipo') == 'lugar':
        return f'{ESTILO}\n\n{DESDE_LUGAR.format(nombre=e["es"])}'
    if e.get('precisa'):
        extra = f'\n\n{GUIA}' + (f'\n\n{ESTILO_FIGURAS}' if e.get('estilo') else '') if e.get('guia') else f'\n\n{DESDE_FOTO.format(nombre=nombre)}' if e.get('fuente') else ''
        return f'{ESTILO}{extra}\n\n{PRECISO.format(nombre=nombre, texto=e["texto"])}'
    if e.get('fuente'):
        return f'{ESTILO}\n\n{DESDE_FOTO.format(nombre=nombre)}'
    return f'{ESTILO}\n\n{DESDE_TEXTO.format(nombre=nombre, texto=e["texto"])}'


def imagen(url):
    # La bajamos aquí y va como data URI: Wikimedia responde 403 a Cloudflare, el banco de fotos le da 413 con las
    # imágenes grandes y a veces 502. Reducida a 1280 px en JPEG cabe siempre.
    import base64
    import io
    import time
    import urllib.request
    from PIL import Image
    # El banco de fotos sirve el original en /0x0/ y da 413 o 502 con las grandes; /1200x1200/ es su versión reducida.
    url = url.replace('cloudfront.net/0x0/', 'cloudfront.net/1200x1200/')
    pedido = urllib.request.Request(url, headers={'User-Agent': 'biblia-de-estudio-acuarelas/1.0'})
    for intento in range(3):
        try:
            with urllib.request.urlopen(pedido, timeout=60) as r:
                crudo = r.read()
            break
        except OSError:
            if intento == 2:
                raise
            time.sleep(5 * (intento + 1))
    foto = Image.open(io.BytesIO(crudo))
    if foto.mode in ('RGBA', 'LA', 'P'):
        fondo = Image.new('RGB', foto.size, 'white')
        foto = foto.convert('RGBA')
        fondo.paste(foto, mask=foto.split()[-1])
        foto = fondo
    foto = foto.convert('RGB')
    foto.thumbnail((1280, 1280))
    salida = io.BytesIO()
    foto.save(salida, 'JPEG', quality=88)
    return f'data:image/jpeg;base64,{base64.b64encode(salida.getvalue()).decode()}'


def local(ruta: Path):
    import base64
    import io
    foto = Image.open(ruta).convert('RGB')
    salida = io.BytesIO()
    foto.save(salida, 'JPEG', quality=90)
    return f'data:image/jpeg;base64,{base64.b64encode(salida.getvalue()).decode()}'


def pedir(e):
    entrada = {'aspect_ratio': '4:3'}
    if e.get('guia'):
        import os
        entrada['image_input'] = [GUIAS_URL.format(rama=os.environ.get('GUIAS_RAMA', 'dev'), ruta=e['guia'])]
        if e.get('estilo'):
            entrada['image_input'].append(local(Path(__file__).resolve().parents[2] / e['estilo']))
    elif e.get('fuente'):
        entrada['image_input'] = [imagen(e['fuente']['url'])]
    return ilus.pedir(MODELO, prompt(e), entrada)


def mini(src: Path):
    (src.parent / 'mini').mkdir(exist_ok=True)
    img = Image.open(src).convert('RGB')
    img.thumbnail((MINI, MINI), Image.LANCZOS)
    img.save(src.parent / 'mini' / src.name, 'WEBP', quality=78, method=6)


def aprobar(ids):
    ACUARELAS.mkdir(parents=True, exist_ok=True)
    for id_ in ids:
        src = CANDIDATAS / f'{id_}.webp'
        if not src.exists():
            sys.exit(f'No hay candidata para {id_}')
        destino = ACUARELAS / f'{id_}.webp'
        destino.write_bytes(src.read_bytes())
        mini(destino)
        print(f'✓ aprobada {id_}')


def main():
    args = sys.argv[1:]
    if '--aprobar' in args:
        return aprobar([a for a in args if not a.startswith('--')])
    if not ilus.CUENTA or not ilus.TOKEN:
        sys.exit('Faltan CLOUDFLARE_ACCOUNT_ID y CLOUDFLARE_AI_API_TOKEN')
    catalogo = json.loads((AQUI / 'catalogo.json').read_text(encoding='utf-8'))
    probar = '--probar' in args
    ids = [a for a in args if not a.startswith('--')] or list(catalogo)
    if '--precisas' in args:
        ids = [i for i in ids if catalogo[i].get('precisa')]
    CANDIDATAS.mkdir(parents=True, exist_ok=True)
    ACUARELAS.mkdir(parents=True, exist_ok=True)
    fallos = 0
    for id_ in ids:
        # Las precisas nunca van directo a public/: esperan su revisión en candidatas/.
        carpeta = CANDIDATAS if probar or catalogo[id_].get('precisa') else ACUARELAS
        destino = carpeta / f'{id_}.webp'
        if destino.exists() or (ACUARELAS / f'{id_}.webp').exists():
            continue
        try:
            ilus.webp(pedir(catalogo[id_]), destino)
            mini(destino)
            print(f'✓ {destino.name} ({destino.stat().st_size // 1024} KB)', flush=True)
        except Exception as err:
            fallos += 1
            print(f'::warning::{id_}: {err}', flush=True)
    if fallos:
        print(f'{fallos} acuarelas no se pintaron')


if __name__ == '__main__':
    main()
