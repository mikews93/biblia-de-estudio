"""Pinta en acuarela lo de catalogo.json, con el mismo modelo y la misma mano que los retratos de los personajes.

Con imagen de partida (una foto o un dibujo libre), el modelo la recibe y la vuelve a pintar en acuarela, fiel a la
forma del objeto, la planta o el animal; sin ella, la pinta desde lo que dice el texto. Guarda public/acuarelas/<id>.webp
(720 px de ancho, 4:3) y su miniatura en mini/ (320 px). No vuelve a pedir las que ya existen.

Necesita CLOUDFLARE_ACCOUNT_ID y CLOUDFLARE_AI_API_TOKEN (corre en el Mac de Mike: la VM no llega a Cloudflare).
Uso: python3 generar.py [--probar] [id ...]   (--probar deja las muestras en candidatas/ en vez de public/)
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
    'arrows). Subject: {nombre}.'
)
# Un lugar: la foto es de hoy; se pinta el paisaje como pudo verse en tiempos de la Biblia.
DESDE_LUGAR = (
    'Repaint the reference photo of this place as a watercolor landscape in this style, as it may have looked in Bible '
    'times: keep the land, hills, water, ruins and the view of the photo, but leave out everything modern (buildings, '
    'roads, cars, power lines, signs, fences, tourists, modern people) and any text. No people in the foreground. '
    'Place: {nombre}.'
)
DESDE_TEXTO = 'Paint this subject from its description, faithfully: {nombre}. {texto}'


def prompt(e):
    nombre = e['en']
    if e.get('tipo') == 'lugar':
        return f'{ESTILO}\n\n{DESDE_LUGAR.format(nombre=e["es"])}'
    if e.get('fuente'):
        return f'{ESTILO}\n\n{DESDE_FOTO.format(nombre=nombre)}'
    return f'{ESTILO}\n\n{DESDE_TEXTO.format(nombre=nombre, texto=e["texto"])}'


def pedir(e):
    entrada = {'aspect_ratio': '4:3'}
    if e.get('fuente'):
        entrada['image_input'] = [e['fuente']['url']]
    return ilus.pedir(MODELO, prompt(e), entrada)


def mini(src: Path):
    (src.parent / 'mini').mkdir(exist_ok=True)
    img = Image.open(src).convert('RGB')
    img.thumbnail((MINI, MINI), Image.LANCZOS)
    img.save(src.parent / 'mini' / src.name, 'WEBP', quality=78, method=6)


def main():
    if not ilus.CUENTA or not ilus.TOKEN:
        sys.exit('Faltan CLOUDFLARE_ACCOUNT_ID y CLOUDFLARE_AI_API_TOKEN')
    catalogo = json.loads((AQUI / 'catalogo.json').read_text(encoding='utf-8'))
    args = sys.argv[1:]
    probar = '--probar' in args
    ids = [a for a in args if not a.startswith('--')] or list(catalogo)
    carpeta = CANDIDATAS if probar else ACUARELAS
    carpeta.mkdir(parents=True, exist_ok=True)
    fallos = 0
    for id_ in ids:
        destino = carpeta / f'{id_}.webp'
        if destino.exists():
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
