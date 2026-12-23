"""Sermones clásicos de dominio público (Spurgeon, Wesley, Whitefield, Edwards), enlazados al pasaje que predican.

Uso:
  python3 pipeline/build_sermones.py [carpeta_salida]   (por defecto public/sermones)

Fuente: los volúmenes en ThML de la Christian Classics Ethereal Library (dominio público en EE. UU.), copiados por
.github/workflows/sermones-fuentes.yml a la versión «sermones-fuentes-v1» de este repositorio porque ccel.org no se
abre desde el entorno de desarrollo. Cada sermón trae en <scripCom type="Sermon" osisRef="Bible:Exod.14.15"/> el
pasaje que predica: con eso se enlaza al lector sin adivinar nada.

Salida:
  indice.json         [{id, autor, n, titulo, es, fecha, lugar, libro, cap, v, cap2, v2, palabras}] ordenado por pasaje.
                      «es» es el título en español de pipeline/sermones/titulos_es.json (vacío si falta).
  t/<id>.json.gz      {cabecera: [...], bloques: [[tipo, texto], ...]} con tipo «p» (párrafo), «h» (título) o
                      «c» (cita), el texto en inglés. /api/comentario lo traduce por partes la primera vez que se abre.

Lo que no es del sermón se deja fuera: las exposiciones de Spurgeon que siguen al sermón y la lista de himnos.
"""

import gzip
import json
import re
import sys
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from books import BOOKS  # noqa: E402

ROOT = Path(__file__).resolve().parent
CACHE = ROOT / ".cache" / "sermones"
RELEASE = "https://github.com/mikews93/biblia-de-estudio/releases/download/sermones-fuentes-v1/"
TITULOS_ES = ROOT / "sermones" / "titulos_es.json"

# Código OSIS de CCEL → id interno del libro
OSIS = {b[3]: b[0] for b in BOOKS}
ORDEN = {b[0]: i for i, b in enumerate(BOOKS)}

MACLAREN = ("gen_num deut 2kings_eccl psalms expositorpsalms1 expositorpsalms2 expositorpsalms3 isa_jer ezek_matt1 matt2 mark "
            "luke john1 john2 acts rom_cor iicor_tim expositorcolphm").split()
FUENTES = [
    *[("spurgeon", f"spurgeon{i:02d}.xml") for i in range(1, 64)],
    ("wesley", "wesley.xml"),
    ("whitefield", "whitefield.xml"),
    ("edwards", "edwards.xml"),
    # Las «Expositions of Holy Scripture» de Maclaren son sermones predicados en Manchester; CCEL las marca como
    # comentario. Lo mismo las «Beatitudes» de Watson.
    *[("maclaren", f"maclaren-{v}.xml") for v in MACLAREN],
    ("luther", "luther-sermons.xml"),
    ("latimer", "latimer-sermons.xml"),
    ("owen", "owen-sermons.xml"),
    ("watson", "watson-beatitudes.xml"),
    # Ryle: cada capítulo de «Holiness» y «The Upper Room» es un sermón sobre el texto que cita primero.
    ("ryle", "ryle-holiness.xml"),
    ("ryle", "ryle-upper_room.xml"),
    # M'Cheyne: solo hay escaneos (Archive.org, edición de 1863); se corta con pipeline/sermones_ocr.py
    ("mcheyne", "mcheyne-1863.txt"),
    # D. L. Moody: «Great Joy» (1877), también escaneado; pasajes revisados a mano en pipeline/sermones/moody.json
    ("moody", "moody-greatjoy.txt"),
]
# Fuentes donde el pasaje viene como scripCom «Commentary» y no «Sermon»
COMENTARIO = {"maclaren", "watson"}

# Desde aquí ya no es el sermón (Spurgeon): exposición del capítulo leído antes y los himnos cantados.
FIN = re.compile(r"^(EXPOSITIONS? BY|EXPOSITION\.|HYMNS FROM|PORTIONS OF SCRIPTURE READ|.*Adapted from The C\. H\. Spurgeon Collection)", re.I)
MESES = {m: i + 1 for i, m in enumerate(
    "JANUARY FEBRUARY MARCH APRIL MAY JUNE JULY AUGUST SEPTEMBER OCTOBER NOVEMBER DECEMBER".split())}
FECHA = re.compile(r"(JANUARY|FEBRUARY|MARCH|APRIL|MAY|JUNE|JULY|AUGUST|SEPTEMBER|OCTOBER|NOVEMBER|DECEMBER)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s*(\d{4})", re.I)
LUGARES = [
    (re.compile(r"METROPOLITAN TABERNACLE", re.I), "Tabernáculo Metropolitano, Londres"),
    (re.compile(r"NEW PARK STREET", re.I), "Capilla de New Park Street, Londres"),
    (re.compile(r"EXETER HALL", re.I), "Exeter Hall, Londres"),
    (re.compile(r"SURREY GARDENS|MUSIC HALL", re.I), "Music Hall de Surrey Gardens, Londres"),
    (re.compile(r"CRYSTAL PALACE", re.I), "Palacio de Cristal, Londres"),
    (re.compile(r"ST\.? MARY", re.I), "Iglesia de Santa María, Oxford"),
    (re.compile(r"ENFIELD", re.I), "Enfield, Connecticut"),
    (re.compile(r"NORTHAMPTON", re.I), "Northampton, Massachusetts"),
    (re.compile(r"BOSTON", re.I), "Boston, Massachusetts"),
]
# Líneas de cabecera de Spurgeon: no son parte del sermón, se guardan aparte.
CABECERA = re.compile(
    r"^(\(No\.|NO\. ?\d|A SERMON|DELIVERED|BY THE REV|BY C\. ?H\. ?SPURGEON|AT THE |AT NEW PARK|AT EXETER|"
    r"ON LORD'S|ON THURSDAY|ON SUNDAY|PUBLISHED ON|INTENDED FOR READING|PREACHED)", re.I)


def fetch(name):
    path = CACHE / name
    if not path.exists():
        CACHE.mkdir(parents=True, exist_ok=True)
        print(f"Descargando {name}…")
        path.write_bytes(urllib.request.urlopen(RELEASE + name, timeout=300).read())
    return path


def clean(s):
    s = s.replace(" ", " ")
    s = re.sub(r"\s+", " ", s).strip()
    # «Him» y «Truths of God» con mayúscula son de la edición moderna; para traducir no importan.
    return s


def text_of(el):
    """El texto de un elemento sin notas al pie ni anclas."""
    parts = []

    def walk(e, top):
        tag = e.tag if isinstance(e.tag, str) else ""
        if tag in ("note", "pb", "scripCom"):
            if e.tail and not top:
                parts.append(e.tail)
            return
        if e.text:
            parts.append(e.text)
        for c in e:
            walk(c, False)
        if e.tail and not top:
            parts.append(e.tail)

    walk(el, True)
    return clean("".join(parts))


def bloques_de(div):
    """Los bloques de texto de un sermón en orden: títulos, párrafos y citas."""
    out = []

    def walk(e):
        tag = e.tag if isinstance(e.tag, str) else ""
        if re.fullmatch(r"div\d", tag):
            # Una subdivisión con su propio sermón (otro scripCom) no es parte de este
            if e.find("scripCom") is not None:
                return
            for c in e:
                walk(c)
        elif tag in ("h1", "h2", "h3", "h4", "h5"):
            t = text_of(e)
            if t:
                out.append(["h", t])
        elif tag == "blockquote":
            t = text_of(e)
            if t:
                out.append(["c", t])
        elif tag == "p":
            t = text_of(e)
            if t:
                out.append(["p", t])
        elif tag in ("ol", "ul", "li", "table", "tr", "td", "div"):
            # Una lista con párrafos adentro: cada párrafo va suelto
            if any(isinstance(c.tag, str) and c.tag in ("p", "li", "ol", "ul", "tr", "td", "blockquote") for c in e):
                for c in e:
                    walk(c)
            else:
                t = text_of(e)
                if t:
                    out.append(["p", t])

    for c in div:
        walk(c)
    return out


def pasaje(osis):
    """«Bible:Matt.17.19-Matt.17.21» → (libro, cap, v, cap2, v2) o None."""
    osis = re.sub(r"Bible\.[a-z]+:", "Bible:", osis or "")  # Owen: «Bible.kjv:Acts.16.9»
    m = re.match(r"Bible:([1-3]?[A-Za-z]+)\.(\d+)(?:\.(\d+))?(?:-(?:([1-3]?[A-Za-z]+)\.)?(\d+)(?:\.(\d+))?)?", osis or "")
    if not m or m.group(1) not in OSIS:
        return None
    libro, cap, v = OSIS[m.group(1)], int(m.group(2)), int(m.group(3) or 0)
    if m.group(5):
        if m.group(6):
            cap2, v2 = int(m.group(5)), int(m.group(6))
        elif m.group(3):  # «Ps.23.1-6» no pasa en OSIS, pero por si acaso: el mismo capítulo
            cap2, v2 = cap, int(m.group(5))
        else:
            cap2, v2 = int(m.group(5)), 0
    else:
        cap2, v2 = cap, v
    if m.group(4) and OSIS.get(m.group(4)) != libro:
        cap2, v2 = cap, v  # un pasaje que cruza libros: se queda con el primero
    return libro, cap, v, cap2, v2


def separar_cabecera(autor, bloques):
    """Quita del principio las líneas de cabecera (número, fecha, lugar) y el texto citado; devuelve (cabecera, resto)."""
    cabecera = []
    i = 0
    # El título va en el índice: el primer «h» se quita, y los «Sermon 1» de Wesley también
    while i < len(bloques) and i < 8:
        tipo, t = bloques[i]
        if tipo == "h" or CABECERA.match(t) or (len(t) < 90 and t.isupper()):
            cabecera.append(t)
            i += 1
            continue
        break
    return cabecera, bloques[i:]


def cortar_final(bloques):
    for i, (_, t) in enumerate(bloques):
        if FIN.match(t):
            return bloques[:i]
    return bloques


def fecha_de(textos):
    # La fecha en que se predicó va antes que la de publicación («A SERMON PUBLISHED ON…», «INTENDED FOR READING…»)
    textos = sorted(textos, key=lambda t: bool(re.search(r"PUBLISHED|INTENDED FOR READING", t, re.I)))
    for t in textos:
        m = FECHA.search(t)
        if m:
            return f"{int(m.group(3)):04d}-{MESES[m.group(1).upper()]:02d}-{int(m.group(2)):02d}"
        m = re.search(r"\b(1[67]\d\d|18\d\d)\b", t)
        if m and re.search(r"preached|delivered|on (june|july|may)", t, re.I):
            return m.group(1)
    return ""


def lugar_de(textos):
    for t in textos:
        for rx, nombre in LUGARES:
            if rx.search(t):
                return nombre
    return ""


def titulo_de(autor, div, bloques):
    t = clean(div.get("title", ""))
    if autor == "owen" and re.match(r"^Sermon\s+[IVXL]+\.", t):
        # «Sermon I. Acts xvi. 9.»: el título largo está en la parte que lo contiene
        padre = div.getparent()
        if padre is not None and re.match(r"^Sermon\s+[IVXL]+\.", padre.get("title", "")):
            t = clean(padre.get("title", ""))
        t = re.sub(r"\s*[1-3]?\s*[A-Z][a-z]+\.? [ivxlc]+\. [\d–\-, ]+\.?$", "", t)
    if autor == "ryle" and re.match(r"^Chapter\s+[IVXL]+$", t):
        hs = [x for tipo, x in bloques[:4] if tipo == "h" and not re.match(r"^(Chapter\s+)?[IVXL]+\.?$", x, re.I)]
        t = hs[0] if hs else t
    # «CHAPTER III Eccles. 12:12.SIMPLICITY IN PREACHING.» (Ryle, The Upper Room)
    if re.match(r"^CHAPTER\s*[IVXL]+", t):
        t = re.split(r"\d+\.?\s*(?=[\"“A-Z]{2})|^CHAPTER\s*[IVXL]+(?=[A-Z]{3})", t)[-1]
    t = re.sub(r"^(Sermon\s+(\d+[a-z]?|[IVXL]+)\.?|\d+\.|[IVXL]+\.)\s*", "", t, flags=re.I)
    if autor == "wesley":
        # «Sermon 1» va en el h2 y el título en el siguiente
        hs = [x for tipo, x in bloques[:4] if tipo == "h" and not re.match(r"^Sermon \d+", x, re.I) and len(x) > 3]
        if hs and (not t or re.match(r"^Sermon", t, re.I)):
            t = re.sub(r"\s*\d+$", "", hs[0])
    t = t.strip(" .:")
    if t.isupper():
        menores = {"of", "the", "and", "in", "on", "to", "a", "an", "for", "by", "with", "upon", "before", "at", "from", "into"}
        t = " ".join(w.lower() if w.lower() in menores else re.sub(r"[a-z]", lambda m: m.group(0).upper(), w.lower(), count=1)
                     for w in t.split())
        t = t[:1].upper() + t[1:]
    return t


def numero_de(autor, div, cabecera):
    m = re.match(r"Sermon\s+(\d+)", div.get("title", ""), re.I)
    if m:
        return int(m.group(1))
    for t in cabecera:
        m = re.match(r"Sermon\s+(\d+)$", t, re.I)
        if m:
            return int(m.group(1))
    m = re.match(r"(\d+)\.", div.get("title", ""))
    if m:
        return int(m.group(1))
    for t in cabecera:
        m = re.search(r"No\.\s*(\d+)", t)
        if m:
            return int(m.group(1))
    return 0


def _div(el):
    div = el.getparent()
    while div is not None and not re.fullmatch(r"div\d", div.tag if isinstance(div.tag, str) else ""):
        div = div.getparent()
    return div


def _lxml():
    """lxml lee el ThML de CCEL. La imagen de compilación de Vercel no lo trae:
    sin él solo salían M'Cheyne y Moody (texto plano) y faltaban los demás
    predicadores en producción. Se instala aquí la primera vez que hace falta."""
    try:
        from lxml import etree
    except ImportError:
        import subprocess
        import sys

        print("Instalando lxml para leer los sermones de CCEL…")
        for extra in ([], ["--user"], ["--user", "--break-system-packages"]):
            r = subprocess.run([sys.executable, "-m", "pip", "install", "-q", "lxml", *extra])
            if r.returncode == 0:
                break
        import importlib
        import site

        importlib.invalidate_caches()
        if site.getusersitepackages() not in sys.path:
            sys.path.append(site.getusersitepackages())
        from lxml import etree
    return etree


def sermones_de(autor, archivo):
    if archivo.endswith(".txt"):
        from sermones_ocr import sermones_mcheyne, sermones_moody

        texto = fetch(archivo).read_text(encoding="utf-8", errors="replace")
        yield from (sermones_moody if autor == "moody" else sermones_mcheyne)(texto)
        return
    etree = _lxml()

    parser = etree.XMLParser(recover=True, huge_tree=True, resolve_entities=False)
    body = etree.parse(str(fetch(archivo)), parser).find(".//ThML.body")
    marcas = [sc for sc in body.iter("scripCom") if sc.get("type") == ("Commentary" if autor in COMENTARIO else "Sermon")]
    if autor == "ryle":
        # Los capítulos («I. Sin», «Chapter IV»): el pasaje es la primera scripRef
        for d in body.iter("div1", "div2"):
            if re.match(r"(Chapter\s+)?[IVXL]+\.?(\s|$)", d.get("title", "")):
                ref = next(d.iter("scripRef"), None)
                if ref is not None:
                    marcas.append(ref)
    if autor == "whitefield":
        # Solo 15 de 59 traen scripCom: en los demás el pasaje es la primera scripRef del sermón
        con = {_div(sc).get("id") for sc in marcas}
        for d in body.iter("div1"):
            if re.match(r"\d+\.", d.get("title", "")) and d.get("id") not in con:
                ref = next(d.iter("scripRef"), None)
                if ref is not None:
                    marcas.append(ref)
    hechos = set()
    for sc in marcas:
        div = _div(sc)
        # Un sermón que cita dos pasajes trae dos scripCom: se queda con el primero
        if div is None or div.get("id") in hechos:
            continue
        hechos.add(div.get("id"))
        p = pasaje(sc.get("osisRef"))
        if not p:
            continue
        bloques = bloques_de(div)
        titulo = titulo_de(autor, div, bloques)
        cabecera, cuerpo = separar_cabecera(autor, bloques)
        cuerpo = cortar_final(cuerpo)
        # Lutero: la nota del editor de CCEL («The following sermon is taken from volume II…») no es del sermón
        while cuerpo and re.match(r"^The following (short )?sermon", cuerpo[0][1]):
            cabecera.append(cuerpo.pop(0)[1])
        # El texto citado («"Speak unto the children of Israel…" Exodus 14:15.») abre el cuerpo: va como cita
        if cuerpo and cuerpo[0][0] == "p" and len(cuerpo[0][1]) < 600 and (
            re.search(r"(\d+:\d+|[ivxlc]+\. \d+)\.?\s*$", cuerpo[0][1]) or (autor == "watson" and len(cuerpo[0][1]) < 120) or cuerpo[0][1][:1] in "\"“‘'"):
            cuerpo[0] = ["c", cuerpo[0][1]]
        palabras = sum(len(t.split()) for _, t in cuerpo)
        fecha = fecha_de(cabecera + [t for _, t in bloques[:6]])
        # Spurgeon predicó de 1850 a 1891: una fecha fuera de eso es la de publicación póstuma
        if autor == "spurgeon" and fecha and not 1850 <= int(fecha[:4]) <= 1892:
            fecha = ""
        if palabras < 300 or titulo.startswith("Extracts from"):
            continue
        yield {
            "autor": autor,
            "n": numero_de(autor, div, cabecera),
            "titulo": titulo,
            "fecha": fecha,
            "lugar": lugar_de(cabecera + [t for _, t in bloques[:6]]),
            "pasaje": p,
            "palabras": palabras,
            "cabecera": cabecera,
            "bloques": cuerpo,
        }


def main():
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT.parent / "public" / "sermones"
    (out / "t").mkdir(parents=True, exist_ok=True)
    titulos_es = json.loads(TITULOS_ES.read_text()) if TITULOS_ES.exists() else {}
    indice, vistos = [], set()
    for autor, archivo in FUENTES:
        try:
            lista = list(sermones_de(autor, archivo))
        except Exception as e:  # un volumen que no baja no detiene a los demás
            print(f"  {archivo}: {e}")
            continue
        for s in lista:
            base = f"{autor}-{s['n']}" if s["n"] else f"{autor}-{re.sub(r'[^a-z0-9]+', '-', s['titulo'].lower()).strip('-')[:40].strip('-')}"
            sid, k = base, 2
            while sid in vistos:
                sid, k = f"{base}-{k}", k + 1
            vistos.add(sid)
            libro, cap, v, cap2, v2 = s["pasaje"]
            indice.append({
                "id": sid, "autor": autor, "n": s["n"], "titulo": s["titulo"], "es": titulos_es.get(sid, ""),
                "fecha": s["fecha"], "lugar": s["lugar"], "libro": libro, "cap": cap, "v": v, "cap2": cap2, "v2": v2,
                "palabras": s["palabras"],
            })
            with gzip.open(out / "t" / f"{sid}.json.gz", "wt", encoding="utf-8", compresslevel=9) as f:
                json.dump({"cabecera": s["cabecera"], "bloques": s["bloques"]}, f, ensure_ascii=False, separators=(",", ":"))
    indice.sort(key=lambda s: (ORDEN[s["libro"]], s["cap"], s["v"], s["autor"], s["n"]))
    (out / "indice.json").write_text(json.dumps(indice, ensure_ascii=False, separators=(",", ":")))
    # «Una palabra de…» en Hoy: un sermón por día del año, rotando los predicadores, de lectura de 7 a 30 minutos.
    # Archivo aparte y pequeño para que Hoy no cargue el índice entero.
    autores = sorted({s["autor"] for s in indice}, key=lambda a: -sum(1 for s in indice if s["autor"] == a))
    pozos = {a: sorted((s for s in indice if s["autor"] == a and 1200 <= s["palabras"] <= 6000), key=lambda s: s["id"]) for a in autores}
    dia = []
    for d in range(366):
        a = autores[d % len(autores)]
        if pozos[a]:
            dia.append(pozos[a][(d * 7919) % len(pozos[a])])
    (out / "dia.json").write_text(json.dumps(dia, ensure_ascii=False, separators=(",", ":")))
    por_autor = {}
    for s in indice:
        por_autor[s["autor"]] = por_autor.get(s["autor"], 0) + 1
    sin_es = sum(1 for s in indice if not s["es"])
    print(f"sermones: {len(indice)} {por_autor}; sin título en español: {sin_es}")
    # Los más vistos, traducidos de antemano (pipeline/traducciones_sermones.py): /sermones/es/<id>.json.gz
    import traducciones_sermones
    traducciones_sermones.publicar(out)


if __name__ == "__main__":
    main()
