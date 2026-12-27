"""Páginas estáticas por capítulo para que Google pueda leer la Biblia sin ejecutar JavaScript.

Uso (después de `expo export`): python3 pipeline/seo_pages.py [dist] [https://zarzabiblia.com]

Escribe dist/<libro>/<capítulo>/index.html con el texto de la RV1909 dentro de #root (la app lo
reemplaza al cargar), título, descripción, URL canónica y enlaces al capítulo anterior y siguiente.
Añade sitemap.xml y robots.txt, y guarda la app vacía en app.html para las demás rutas. También escribe
precache.json: el código y las imágenes de la app, que src/lib/descargas.ts guarda para abrirla sin conexión.
Cada estudio de los reels (src/lib/estudiosReel.json) tiene también su página, con datos estructurados para
buscadores y asistentes de IA, y llms.txt resume el sitio para esos asistentes.
"""

import html
import json
import re
import sys
import unicodedata
from pathlib import Path

from books import BOOKS

STYLE = """<style id="seo">
.seo{max-width:680px;margin:0 auto;padding:24px;font-family:Georgia,serif;color:#1F1B16;background:#FBF8F3;line-height:1.7}
.seo h1{font-size:28px;font-weight:normal}.seo sup{color:#8A4B2A;font-weight:700;font-size:.6em;margin-right:2px}
.seo nav a{color:#8A4B2A;margin-right:16px}.seo small{color:#6B6358}
</style>"""


def slug(name):
    n = unicodedata.normalize("NFD", name.lower())
    n = "".join(c for c in n if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]+", "-", n).strip("-")


def ficha_ruta(fid, nombre):
    """/ficha/h1732-david: la dirección canónica de una ficha, la misma regla que src/lib/fichaRuta.ts."""
    s = slug(nombre.split(" (")[0])
    return f"/ficha/{fid}-{s}" if s else f"/ficha/{fid}"


def page(shell, *, title, description, url, body, extra=""):
    head = (
        f"<title>{html.escape(title)}</title>\n"
        f'    <meta name="description" content="{html.escape(description)}" />\n'
        f'    <link rel="canonical" href="{url}" />\n'
        f'    <meta property="og:title" content="{html.escape(title)}" />\n'
        f'    <meta property="og:description" content="{html.escape(description)}" />\n'
        f'    <meta property="og:url" content="{url}" />\n'
        f'    <meta property="og:type" content="article" />\n'
        f'    <meta property="og:locale" content="es_ES" />\n    {extra}{STYLE}'
    )
    out = re.sub(r"<title>.*?</title>", lambda _: head, shell, count=1, flags=re.S)
    return out.replace('<div id="root"></div>', f'<div id="root"><main class="seo">{body}</main></div>', 1)


ESTUDIOS = Path(__file__).resolve().parent.parent / "src" / "lib" / "estudiosReel.json"


def ref_url(ref, names):
    """'luk.2.7' o 'luk.2.7-luk.2.8' → ('/lucas/2/7', 'Lucas 2:7-8')."""
    a, _, b = ref.partition("-")
    bid, ch, v = a.split(".")
    label = f"{names[bid]} {ch}:{v}"
    if b:
        b_bid, b_ch, b_v = b.split(".")
        label += f"-{b_v}" if (b_bid, b_ch) == (bid, ch) else f"–{b_ch}:{b_v}"
    return f"/{slug(names[bid])}/{ch}/{v}", label


def ref_text(ref, data):
    a, _, b = ref.partition("-")
    bid, ch, v = a.split(".")
    hasta = int(v) if not b else int(b.split(".")[2]) if b.split(".")[1] == ch else 999
    verses = json.loads((data / "text" / "rv1909" / bid / f"{ch}.json").read_text(encoding="utf-8"))
    return " ".join(t for n, t, *_ in verses if int(v) <= n <= hasta).strip()


def estudio_pages(shell, dist, site, data, names):
    """dist/estudio/<palabra>/index.html: el estudio completo en HTML, con los versículos y las fuentes enlazadas."""
    estudios = json.loads(ESTUDIOS.read_text(encoding="utf-8"))
    urls = []
    for key, e in estudios.items():
        url = f"{site}/estudio/{key}"
        e_ = html.escape

        def citas(refs):
            out = ""
            for r in refs or []:
                href, label = ref_url(r, names)
                out += f'<blockquote>«{e_(ref_text(r, data))}» <a href="{href}">{label}</a> <small>RV1909</small></blockquote>'
            return out

        body = f"<p><small>{e_(e['serie'])} · Estudio</small></p><h1>{e_(e['titulo'])}</h1><p>{e_(e['intro'])}</p>"
        citadas = []
        for b in e["bloques"]:
            citadas += b.get("refs", []) + [r for p in b.get("posturas", []) for r in p.get("refs", [])]
            if b["tipo"] == "palabra":
                body += (
                    f"<h2>{e_(b['kicker'])}: {e_(b['palabra'])} ({e_(b['translit'])}, {b['strong']})</h2>"
                    f"<p><strong>{e_(b['significa'])}</strong> {e_(b['cuerpo'])}</p>{citas(b.get('refs'))}"
                )
            elif b["tipo"] == "posturas":
                body += f"<h2>{e_(b['kicker'])}</h2>" + "".join(
                    f"<h3>{e_(p['titulo'])}</h3><p>{e_(p['cuerpo'])}</p>{citas(p.get('refs'))}" for p in b["posturas"]
                )
            elif b["tipo"] == "preguntas":
                body += f"<h2>{e_(b['kicker'])}</h2><ul>" + "".join(f"<li>{e_(q)}</li>" for q in b["items"]) + "</ul>"
            else:
                body += f"<h2>{e_(b['titulo'])}</h2><p>{e_(b['cuerpo'])}</p>{citas(b.get('refs'))}"
        fuentes = ""
        for f in e.get("fuentes", []):
            href = f["ruta"] if f.get("ruta") else ref_url(f["ref"], names)[0] if f.get("ref") else None
            titulo = f'<a href="{e_(href)}">{e_(f["titulo"])}</a>' if href else e_(f["titulo"])
            fuentes += f"<li>{titulo}: {e_(f['detalle'])}</li>"
        body += f"<h2>Fuentes</h2><ul>{fuentes}</ul>"
        body += f"<p>{e_(e['zarza']['texto'])} <a href=\"/play\">Descarga Zarza gratis</a>.</p>"

        ld = {
            "@context": "https://schema.org",
            "@type": "Article",
            "headline": e["titulo"],
            "description": e["intro"],
            "inLanguage": "es",
            "url": url,
            "isPartOf": {"@type": "CreativeWorkSeries", "name": e["serie"]},
            "publisher": {"@type": "Organization", "name": "Zarza · Biblia de estudio", "url": site, "logo": f"{site}/logo512.png"},
            "about": [ref_url(r, names)[1] for r in dict.fromkeys(citadas)],
            "citation": [f["titulo"] for f in e.get("fuentes", [])],
        }
        extra = (
            f'<meta property="og:image" content="{site}/logo512.png" />\n    '
            '<meta property="og:site_name" content="Zarza" />\n    '
            f'<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>\n    '
        )
        out = dist / "estudio" / key / "index.html"
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(
            page(shell, title=f"{e['titulo']} · Zarza", description=e["intro"], url=url, body=body, extra=extra),
            encoding="utf-8",
        )
        urls.append((url, e["titulo"]))
    return urls


def personajes_page(shell, dist, site, data):
    """dist/personajes/index.html: los personajes de la Biblia; primero los que tienen «Lecciones de su vida».

    Devuelve [(url de la ficha, nombre)] de los que tienen lecciones, para llms.txt.
    """
    archivo = data / "fichas" / "personajes.json"
    if not archivo.exists():
        return []
    filas = json.loads(archivo.read_text(encoding="utf-8"))
    con = [r for r in filas if r[5]]
    resto = [r for r in filas if not r[5]]

    def item(r, preguntar):
        nombre = r[1].split(" (")[0]
        texto = f"¿Quién fue {nombre}?" if preguntar else nombre
        return f'<li><a href="{ficha_ruta(r[0], r[1])}">{html.escape(texto)}</a> {html.escape(r[3])}</li>'

    body = (
        "<h1>Personajes de la Biblia: quién fue quién</h1>"
        "<p>Quién fue cada persona de la Biblia, su familia, dónde vivió y en qué versículos aparece. En los principales, "
        "también sus virtudes, sus caídas y lo que enseña su vida, cada cosa con su versículo de la Reina-Valera 1909.</p>"
        "<h2>Con lecciones de su vida</h2><ul>" + "".join(item(r, True) for r in con) + "</ul>"
        "<h2>Más personajes</h2><ul>" + "".join(item(r, False) for r in resto) + "</ul>"
        "<p><small>Datos de STEPBible TIPNR (CC BY 4.0); lecciones escritas por Zarza.</small></p>"
    )
    url = f"{site}/personajes"
    ld = [
        {
            "@context": "https://schema.org", "@type": "CollectionPage", "name": "Personajes de la Biblia", "url": url,
            "inLanguage": "es",
            "mainEntity": {
                "@type": "ItemList",
                "itemListElement": [
                    {"@type": "ListItem", "position": i + 1, "url": site + ficha_ruta(r[0], r[1]), "name": r[1]}
                    for i, r in enumerate(con)
                ],
            },
        },
    ]
    extra = (
        f'<meta property="og:image" content="{site}/logo512.png" />\n    '
        '<meta property="og:site_name" content="Zarza" />\n    '
        f'<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>\n    '
    )
    out = dist / "personajes" / "index.html"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(
        page(shell, title="Personajes de la Biblia: quién fue quién · Zarza",
             description="Quién fue cada persona de la Biblia: Abraham, Rut, David, Ester, Pedro y más de 260. Sus "
             "virtudes, sus caídas y lo que enseña su vida, con versículos.",
             url=url, body=body, extra=extra),
        encoding="utf-8",
    )
    return [(site + ficha_ruta(r[0], r[1]), r[1].split(" (")[0]) for r in con]


def sitemaps(dist, site, data, books, names, principales):
    """sitemap.xml es un índice; cada parte, en /sitemaps/, tiene menos de 50.000 direcciones.

    Las páginas de versículos, palabras, fichas, diccionario y mapas las arma api/pagina.ts al pedirlas: aquí solo se
    listan las que existen en los datos, para que Google no pida direcciones vacías.
    """
    carpeta = dist / "sitemaps"
    carpeta.mkdir(exist_ok=True)
    grupos = {"principal": principales}
    for testamento, nombre in (("AT", "versiculos-at"), ("NT", "versiculos-nt")):
        grupos[nombre] = [
            f"{site}/{slug(names[b['id']])}/{c}/{v[0]}"
            for b in books
            if b["testament"] == testamento
            for c in range(1, b["chapters"] + 1)
            for v in json.loads((data / "text" / "rv1909" / b["id"] / f"{c}.json").read_text(encoding="utf-8"))
        ]
    grupos["palabras"] = [
        f"{site}/concordancia/{f.stem}"
        for f in sorted((data / "concordance").glob("*.json"))
        if json.loads(f.read_text(encoding="utf-8")).get("uses")
    ]
    grupos["fichas"] = [
        site + ficha_ruta(f.stem, json.loads(f.read_text(encoding="utf-8"))["nombre"])
        for f in sorted((data / "fichas" / "f").glob("*.json"))
    ]
    indice = data / "diccionario-es" / "indice.json"
    grupos["diccionario"] = (
        [f"{site}/diccionario/{a[0]}" for a in json.loads(indice.read_text(encoding="utf-8"))] if indice.exists() else []
    )
    grupos["mapas"] = [
        f"{site}/mapa/{slug(names[b['id']])}/{c}"
        for b in books
        for c in range(1, b["chapters"] + 1)
        if (data / "places" / b["id"] / f"{c}.json").exists()
    ]
    index = ""
    for nombre, lista in grupos.items():
        if not lista:
            continue
        cuerpo = "".join(f"<url><loc>{html.escape(u)}</loc></url>" for u in lista)
        (carpeta / f"{nombre}.xml").write_text(
            f'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{cuerpo}</urlset>',
            encoding="utf-8",
        )
        index += f"<sitemap><loc>{site}/sitemaps/{nombre}.xml</loc></sitemap>"
    (dist / "sitemap.xml").write_text(
        f'<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{index}</sitemapindex>',
        encoding="utf-8",
    )
    return {k: len(v) for k, v in grupos.items()}


def main():
    dist = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / "dist"
    site = (sys.argv[2] if len(sys.argv) > 2 else "https://zarzabiblia.com").rstrip("/")
    shell = (dist / "index.html").read_text(encoding="utf-8")
    # La app sin contenido queda en app.html: vercel.json manda allí las rutas que no tienen página propia
    (dist / "app.html").write_text(shell, encoding="utf-8")
    data = dist / "data"
    books = json.loads((data / "books.json").read_text(encoding="utf-8"))
    order = [(b["id"], ch) for b in books for ch in range(1, b["chapters"] + 1)]
    names = {b[0]: b[1] for b in BOOKS}
    urls = [f"{site}/"]

    for i, (bid, ch) in enumerate(order):
        verses = json.loads((data / "text" / "rv1909" / bid / f"{ch}.json").read_text(encoding="utf-8"))
        name = names[bid]
        path = f"/{slug(name)}/{ch}"
        url = site + path
        urls.append(url)
        # Cada número lleva a la página del versículo (api/pagina.ts), así Google encuentra las 31.102
        text = " ".join(f'<a href="{path}/{n}"><sup>{n}</sup></a>{html.escape(t)}' for n, t, *_ in verses)
        first = verses[0][1] if verses else ""
        links = []
        if i > 0:
            pb, pc = order[i - 1]
            links.append(f'<a href="/{slug(names[pb])}/{pc}">‹ {names[pb]} {pc}</a>')
        if i < len(order) - 1:
            nb, nc = order[i + 1]
            links.append(f'<a href="/{slug(names[nb])}/{nc}">{names[nb]} {nc} ›</a>')
        body = (
            f"<h1>{name} {ch}</h1><p>{text}</p><nav>{''.join(links)}</nav>"
            "<p><small>Reina-Valera 1909 · dominio público. Con griego, referencias cruzadas y estudio con IA en "
            "Zarza · Biblia de estudio.</small></p>"
        )
        description = f"{name} {ch} (Reina-Valera 1909): {first[:130]}… Lee con griego, referencias y estudio."
        out = dist / path.lstrip("/") / "index.html"
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(
            page(shell, title=f"{name} {ch} · Zarza", description=description, url=url, body=body),
            encoding="utf-8",
        )

    root = page(
        shell,
        title="Zarza · Biblia de estudio con griego, hebreo y IA",
        description="Lee y estudia la Biblia en español: texto, griego del Nuevo Testamento, referencias cruzadas "
        "y un estudio con IA que cita sus fuentes. Gratis.",
        url=f"{site}/",
        body="<h1>Zarza · Biblia de estudio</h1><nav>"
        + "".join(f'<a href="/{slug(b[1])}/1">{b[1]}</a> ' for b in BOOKS)
        + "</nav>",
    )
    (dist / "index.html").write_text(root, encoding="utf-8")

    # La invitación a Zarza (/i/CODIGO, src/app/i/[codigo].tsx): vercel.json la sirve con esta página para que
    # WhatsApp y las demás apps muestren una tarjeta de invitación y no la de la portada. No va al sitemap.
    invitar = "https://zarzabiblia.com"
    (dist / "invitar.html").write_text(
        page(
            shell,
            title="Te invitan a leer la Biblia en Zarza",
            description="Una Biblia de estudio gratis, en español: griego y hebreo, audio, planes y lectura en compañía. "
            "Únete con este enlace y quedan como amigos.",
            url=f"{invitar}/",
            body="<h1>Te invitan a leer la Biblia en Zarza</h1><p>Una Biblia de estudio gratis, en español.</p>",
            extra=f'<meta name="robots" content="noindex" />\n    <meta property="og:image" content="{invitar}/logo512.png" />\n    '
            '<meta property="og:site_name" content="Zarza" />\n    ',
        ),
        encoding="utf-8",
    )

    estudios = estudio_pages(shell, dist, site, data, names)
    urls += [u for u, _ in estudios]
    personajes = personajes_page(shell, dist, site, data)
    if personajes:
        urls.append(f"{site}/personajes")
    # llms.txt (llmstxt.org): lo que es Zarza y dónde está cada cosa, para los asistentes de IA que buscan en la web
    (dist / "llms.txt").write_text(
        "# Zarza · Biblia de estudio\n\n"
        "> Biblia de estudio gratis en español: texto Reina-Valera 1909 (dominio público), griego y hebreo con números "
        "de Strong, referencias cruzadas, comentarios clásicos y un estudio con IA que cita sus fuentes. Lectura "
        "evangélica, sin fuentes de sectas.\n\n"
        f"- Capítulos: {site}/<libro>/<capítulo> (por ejemplo {site}/juan/3), con el texto en HTML\n"
        f"- Versículos: {site}/<libro>/<capítulo>/<versículo> (por ejemplo {site}/juan/3/16): seis versiones libres en español "
        "(y otras en inglés, portugués, francés, alemán e italiano en la app), griego o hebreo palabra por palabra, referencias cruzadas y comentarios clásicos en español\n"
        f"- Palabras griegas y hebreas: {site}/concordancia/<Strong> (por ejemplo {site}/concordancia/G0026, ἀγάπη): "
        "significado, cómo se traduce y todos los versículos\n"
        f"- Personajes de la Biblia, quién fue quién: {site}/personajes\n"
        f"- Personas y lugares de la Biblia: {site}/ficha/<id>-<nombre> (por ejemplo {site}/ficha/h1732-david): quién fue, su "
        "familia, dónde aparece y, en los principales, sus virtudes, sus caídas y qué enseña su vida con versículos\n"
        f"- Diccionario bíblico en español: {site}/diccionario/<id>\n"
        f"- Lugares de cada capítulo con coordenadas: {site}/mapa/<libro>/<capítulo> (por ejemplo {site}/mapa/hechos/13)\n"
        f"- App para Android: {site}/play\n\n"
        "## Estudios\n\n" + "".join(f"- [{t}]({u})\n" for u, t in estudios)
        + ("\n## Personajes\n\n" + "".join(f"- [¿Quién fue {n} en la Biblia?]({u})\n" for u, n in personajes) if personajes else ""),
        encoding="utf-8",
    )

    partes = sitemaps(dist, site, data, books, names, urls)
    (dist / "robots.txt").write_text(f"User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: {site}/sitemap.xml\n", encoding="utf-8")
    shell_files = sorted("/" + p.relative_to(dist).as_posix() for d in ("_expo", "assets", "ninos") for p in (dist / d).rglob("*") if p.is_file())
    (dist / "precache.json").write_text(json.dumps(shell_files), encoding="utf-8")
    print(f"{len(order)} capítulos y {len(estudios)} estudios con página propia en {dist}; sitemaps: {partes}")


if __name__ == "__main__":
    main()
