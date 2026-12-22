"""Divide por secciones las obras de teología e historia de la Iglesia de dominio público que lee la IA del estudio.

Uso:
  python3 pipeline/build_teologia.py            genera pipeline/teologia/ desde las fuentes (pipeline/.cache/teologia/)
  python3 pipeline/build_teologia.py --publicar copia pipeline/teologia/ a public/teologia/ (lo que hace el despliegue)

Las fuentes son copias de CCEL, Internet Archive, Project Gutenberg y biblicalstudies.org.uk (lista en
pipeline/teologia_fuentes.txt) que .github/workflows/teologia-fuentes.yml deja en la versión «teologia-fuentes-v1»
del repositorio. Todas son de dominio público: autores muertos hace más de 70 años y ediciones anteriores a 1929.
El resultado va en el repositorio (pipeline/teologia/), así el despliegue no depende de esos sitios ni de pdftotext.

Salida:
  indice.json.gz   {"obras": [...], "secciones": [[obra, título, url, {palabra: peso}], ...]}
  textos/<k>.json.gz  {"<n.º de sección>": ["párrafo", ...]} con las secciones 40·k a 40·k+39
La app nunca muestra el inglés: api/_teologia.ts busca en el índice y la IA explica en español lo que lee.
"""

import difflib
import gzip
import html
import json
import math
import re
import shutil
import subprocess
import sys
import urllib.request
from collections import Counter
from pathlib import Path

import traducciones_apologetica


ROOT = Path(__file__).resolve().parent
CACHE = ROOT / ".cache" / "teologia"
OUT = ROOT / "teologia"
RELEASE = "https://github.com/mikews93/biblia-de-estudio/releases/download/teologia-fuentes-v1/"
LIBROS = "https://github.com/mikews93/biblia-de-estudio/releases/download/fuentes-libros-v1/"
# Catecismos en JSON de Creeds.json (NonlinearFruit, dominio público), fijados a una versión
CREEDS_JSON = "https://raw.githubusercontent.com/NonlinearFruit/Creeds.json/2ae21a4c5387ecc91f474c9d3d67c826d2a6b9d5/creeds/"

# Palabras por sección: lo que la IA lee como mucho de una vez. Las secciones más largas se parten.
SECTION_WORDS = 900
MIN_WORDS = 60
# Palabras del índice por sección
TERMS = 40
# Secciones por archivo de texto: la IA lee pocas secciones y así no se descarga una obra entera
SHARD = 40

# Las mismas reglas que terms() en api/_teologia.ts
STOP = set(
    "the of and to in a is that it be as for by with this which or are not from his he but on was they all we an at so "
    "have their them its there what our these were has who been one may if no can will also those any such than more "
    "into only would must upon do should then when how why does did".split()
)


def terms(text):
    words = re.findall(r"[a-z]{3,}", html.unescape(text).lower())
    out = []
    for w in words:
        if w in STOP:
            continue
        if len(w) > 4 and w.endswith("ies"):
            w = w[:-3] + "y"
        elif len(w) > 4 and w.endswith("s") and not w.endswith("ss"):
            w = w[:-1]
        out.append(w)
    return out


ENGLISH = set("the of and to in is that it be as for by with this which or are not from his he but on was they all we "
              "an at have their them shall unto god christ him".split())


def english(text):
    """Los credos de Schaff van en latín, griego o alemán junto al inglés: solo queda el inglés."""
    words = re.findall(r"[a-zA-Z]+", text.lower())
    return len(words) >= 4 and sum(w in ENGLISH for w in words) / len(words) > 0.18


def clean(text):
    text = re.sub(r"\s+", " ", text).strip()
    return text.replace(" ,", ",").replace(" .", ".").replace(" ;", ";")


def nice_title(t):
    t = clean(html.unescape(t)).rstrip(" .")
    t = re.sub(r"^CHAPTER (\d+)\.? ?- ?", r"Chapter \1. ", t)
    letters = [c for c in t if c.isalpha()]
    if letters and sum(c.isupper() for c in letters) / len(letters) > 0.8:
        t = t.lower()
        t = re.sub(r"\b(chapter|book) ([ivxlc]+|\d+)\b", lambda m: f"{m[1].capitalize()} {m[2].upper()}", t)
        t = t[0].upper() + t[1:]
        t = re.sub(r"([.:] )([a-z])", lambda m: m[1] + m[2].upper(), t)
        t = re.sub(r"\b(god|christ|jesus|lord|holy spirit|spirit|scripture|scriptures|church|adam)\b",
                   lambda m: m[0].title(), t)
    if len(t) > 120:
        t = t[:117].rsplit(" ", 1)[0] + "…"
    return t


# ------------------------------------------------------------------------------------------------- Las obras

# area: sistematicas | canon | credos | herejias | concilios | padres | filosofia | historia. Cada «parte» es un archivo de la caché.
OBRAS = [
    {"id": "hodge", "autor": "Charles Hodge", "titulo": "Systematic Theology", "corto": "Hodge, Teología sistemática",
     "año": 1872, "tradicion": "presbiteriana (Princeton)", "area": "sistematicas",
     "url": "https://ccel.org/ccel/hodge/theology1",
     "partes": [{"thml": "hodge1.xml", "ccel": "hodge/theology1", "vol": "I"},
                {"thml": "hodge2.xml", "ccel": "hodge/theology2", "vol": "II"},
                {"thml": "hodge3.xml", "ccel": "hodge/theology3", "vol": "III"}]},
    {"id": "strong", "autor": "Augustus H. Strong", "titulo": "Systematic Theology", "corto": "Strong, Teología sistemática",
     "año": 1907, "tradicion": "bautista", "area": "sistematicas",
     "url": "https://www.gutenberg.org/ebooks/44035",
     "partes": [{"gutenberg": "strong1.html", "ebook": 44035, "vol": "I"},
                {"gutenberg": "strong2.html", "ebook": 44555, "vol": "II"},
                {"gutenberg": "strong3.html", "ebook": 45283, "vol": "III"}]},
    {"id": "shedd", "autor": "William G. T. Shedd", "titulo": "Dogmatic Theology", "corto": "Shedd, Teología dogmática",
     "año": 1888, "tradicion": "presbiteriana", "area": "sistematicas",
     "url": "https://archive.org/details/dogmatictheology01sheduoft",
     "partes": [{"ocr": "shedd1.txt", "archive": "dogmatictheology01sheduoft", "vol": "I", "desde": "THE TRUE METHOD"},
                {"ocr": "shedd2.txt", "archive": "dogmatictheology02sheduoft", "vol": "II", "desde": "ANTHROPOLOGY", "segundo": True}]},
    {"id": "miley", "autor": "John Miley", "titulo": "Systematic Theology", "corto": "Miley, Teología sistemática",
     "año": 1892, "tradicion": "metodista (arminiana)", "area": "sistematicas",
     "url": "https://archive.org/details/systematictheolo01mile",
     "partes": [{"ocr": "miley1.txt", "archive": "systematictheolo01mile", "vol": "I", "desde": "INTRODUCTION", "segundo": True,
                 "faltan": {"Chapter I. Preliminary questions": "Proofs of theism",
                            "Chapter IV. Divine predicables not distinctively attributes": "God in Trinity",
                            "Chapter IX. God in creation": "God in providence",
                            "Chapter III. Question of primitive holiness": "The primitive probation",
                            "Chapter XI. Genetic law of native depravity": "Doctrine of native demerit",
                            "Chapter IX. Realistic mode of adamic sin": "Representative mode of Adamic guilt"}},
                {"ocr": "miley2.txt", "archive": "systematictheolo02mile", "vol": "II", "desde": "CHRISTOLOGY", "segundo": True,
                 "faltan": {"Chapter XI. Universality of the atonement": "Benefits of the atonement"}}]},
    {"id": "calvino", "autor": "Juan Calvino", "titulo": "Institutes of the Christian Religion (trad. Beveridge, 1845)",
     "corto": "Calvino, Institución", "año": 1559, "tradicion": "reformada", "area": "sistematicas",
     "url": "https://ccel.org/ccel/calvin/institutes",
     "partes": [{"thml": "calvino.xml", "ccel": "calvin/institutes", "roots": ["iii", "iv", "v", "vi"]}]},
    {"id": "credos", "autor": "Philip Schaff (ed.)", "titulo": "The Creeds of Christendom", "corto": "Credos y confesiones (Schaff)",
     "año": 1877, "tradicion": "credos de la Iglesia y de la Reforma", "area": "credos",
     "url": "https://ccel.org/ccel/schaff/creeds3",
     "partes": [{"thml": "credos2.xml", "ccel": "schaff/creeds2", "roots": ["iv.i"]},
                {"thml": "credos3.xml", "ccel": "schaff/creeds3",
                 "roots": ["iii.ii", "iv.vi", "iv.viii", "iv.xi", "iv.xvi", "iv.xvii", "iv.xviii", "v.ii", "v.vi", "v.ix"]}]},
    {"id": "eusebio", "autor": "Eusebio de Cesarea", "titulo": "Church History (trad. McGiffert, 1890)",
     "corto": "Eusebio, Historia eclesiástica", "año": 325, "tradicion": "historia de la Iglesia antigua", "area": "canon",
     "url": "https://ccel.org/ccel/schaff/npnf201",
     "partes": [{"thml": "eusebio.xml", "ccel": "schaff/npnf201", "roots": ["iii"], "skip": ["iii.i", "iii.ii"]}]},
    {"id": "atanasio", "autor": "Atanasio de Alejandría", "titulo": "Festal Letter XXXIX (año 367)",
     "corto": "Atanasio, Carta festal 39", "año": 367, "tradicion": "Padres de la Iglesia", "area": "canon",
     "url": "https://ccel.org/ccel/schaff/npnf204.xxv.iii.iii.xxv.html",
     "partes": [{"thml": "atanasio.xml", "ccel": "schaff/npnf204", "roots": ["xxv.iii.iii.xxv"],
                 "titulo": "Festal Letter XXXIX (367): the books accepted by the Church as canonical"}]},
    {"id": "muratori", "autor": "Anónimo (siglo II)", "titulo": "Muratorian Fragment (Canon Muratorianus)",
     "corto": "Fragmento de Muratori", "año": 170, "tradicion": "Padres de la Iglesia", "area": "canon",
     "url": "https://ccel.org/ccel/schaff/anf05.v.iii.iii.html",
     "partes": [{"thml": "anf05.xml", "ccel": "schaff/anf05", "roots": ["v.iii.iii"],
                 "titulo": "Canon Muratorianus: the Muratorian fragment on the canon of the New Testament"}]},
    {"id": "westcott", "autor": "B. F. Westcott", "titulo": "A General Survey of the History of the Canon of the New Testament",
     "corto": "Westcott, Historia del canon del NT", "año": 1875, "tradicion": "anglicana", "area": "canon",
     "url": "https://biblicalstudies.org.uk/book_canon-of-the-nt_westcott.html",
     "partes": [{"pdf": "westcott.pdf"}]},
    {"id": "catecismo-mayor", "autor": "Asamblea de Westminster", "titulo": "The Larger Catechism",
     "corto": "Catecismo Mayor de Westminster", "año": 1647, "tradicion": "reformada (presbiteriana)", "area": "credos",
     "url": "https://archive.org/details/humbleadviceofas200west/page/108/mode/2up",
     "partes": [{"catecismo": "westminster_larger_catechism.json"}]},
    # Herejías y concilios: qué se enseñó, quién lo refutó y cómo lo definieron los credos antiguos. Solo los capítulos
    # de controversias de doctrina; nada de las obras de la Iglesia romana (Trento, Vaticano) del volumen I de los credos.
    {"id": "schaff-historia", "autor": "Philip Schaff", "titulo": "History of the Christian Church",
     "corto": "Schaff, Historia de la Iglesia", "año": 1884, "tradicion": "reformada (historiador protestante)",
     "area": "herejias", "url": "https://ccel.org/ccel/schaff/hcc2",
     "partes": [{"thml": "hcc2.xml", "ccel": "schaff/hcc2", "vol": "II", "roots": ["v.xii", "v.xiii", "v.xiv"]},
                {"thml": "hcc3.xml", "ccel": "schaff/hcc3", "vol": "III", "roots": ["iii.ix", "iii.xii"]},
                {"thml": "hcc4.xml", "ccel": "schaff/hcc4", "vol": "IV", "roots": ["i.xi", "i.xii"]},
                # La Reforma: anabaptistas, antitrinitarios italianos, Socino y Servet
                {"thml": "hcc7.xml", "ccel": "schaff/hcc7", "vol": "VII", "roots": ["ii.vii.ii"]},
                {"thml": "hcc8.xml", "ccel": "schaff/hcc8", "vol": "VIII", "roots": ["iv.iii.xvii", "iv.xv", "iv.xvi"]}]},
    {"id": "schaff-credos-historia", "autor": "Philip Schaff", "titulo": "The Creeds of Christendom, vol. I: History of Creeds",
     "corto": "Schaff, Historia de los credos", "año": 1877, "tradicion": "reformada (historiador protestante)",
     "area": "herejias", "url": "https://ccel.org/ccel/schaff/creeds1",
     "partes": [{"thml": "credos1.xml", "ccel": "schaff/creeds1", "roots": ["iii", "iv", "v.i", "v.xi", "x.xviii", "x.xix"]}]},
    {"id": "ireneo", "autor": "Ireneo de Lyon", "titulo": "Against Heresies (trad. Roberts y Rambaut, 1885)",
     "corto": "Ireneo, Contra las herejías", "año": 180, "tradicion": "Padres de la Iglesia", "area": "herejias",
     "url": "https://ccel.org/ccel/schaff/anf01.ix.html",
     "partes": [{"thml": "anf01.xml", "ccel": "schaff/anf01", "roots": ["ix.ii", "ix.iii", "ix.iv", "ix.vi", "ix.vii"]}]},
    {"id": "tertuliano-praxeas", "autor": "Tertuliano", "titulo": "Against Praxeas (trad. Holmes, 1885)",
     "corto": "Tertuliano, Contra Práxeas", "año": 213, "tradicion": "Padres de la Iglesia", "area": "herejias",
     "url": "https://ccel.org/ccel/schaff/anf03.v.ix.html",
     "partes": [{"thml": "anf03.xml", "ccel": "schaff/anf03", "roots": ["v.ix"], "titulo": "Against Praxeas"}]},
    {"id": "hipolito-noeto", "autor": "Hipólito de Roma", "titulo": "Against the Heresy of One Noetus (trad. Salmond, 1886)",
     "corto": "Hipólito, Contra Noeto", "año": 220, "tradicion": "Padres de la Iglesia", "area": "herejias",
     "url": "https://ccel.org/ccel/schaff/anf05.iii.iv.ii.iv.html",
     "partes": [{"thml": "anf05.xml", "ccel": "schaff/anf05", "roots": ["iii.iv.ii.iv", "iii.iii.viii.xxiv"]}]},
    {"id": "atanasio-arrianos", "autor": "Atanasio de Alejandría", "titulo": "Four Discourses against the Arians; De Decretis (trad. Newman y Robertson, 1892)",
     "corto": "Atanasio, Contra los arrianos", "año": 358, "tradicion": "Padres de la Iglesia", "area": "herejias",
     "url": "https://ccel.org/ccel/schaff/npnf204.xxi.ii.html",
     "partes": [{"thml": "atanasio.xml", "ccel": "schaff/npnf204", "roots": ["xxi.ii", "xiv"]}]},
    # Padres de la Iglesia: sus obras de doctrina y de vida cristiana (ANF y NPNF de Schaff, 1885-1900). Lo que dijeron
    # sobre cada versículo va aparte, en el comentario «Padres» (pipeline/build_padres.py).
    {"id": "padres-apostolicos", "autor": "Clemente de Roma, Ignacio, Policarpo, Bernabé, Papías y la Didajé",
     "titulo": "The Apostolic Fathers (ANF I y VII)", "corto": "Padres apostólicos", "año": 100,
     "tradicion": "Padres de la Iglesia (generación de los apóstoles)", "area": "padres",
     "url": "https://ccel.org/ccel/schaff/anf01",
     "partes": [{"thml": "anf01.xml", "ccel": "schaff/anf01",
                 "roots": ["ii", "iii", "iv", "v.ii", "v.iii", "v.iv", "v.v", "v.vi", "v.vii", "v.viii", "vi", "vii"]},
                {"thml": "anf07.xml", "ccel": "schaff/anf07", "roots": ["viii.iii"], "titulo": "The Teaching of the Twelve Apostles (Didache)"}]},
    {"id": "justino", "autor": "Justino Mártir", "titulo": "First and Second Apology; Dialogue with Trypho",
     "corto": "Justino, Apologías y Diálogo con Trifón", "año": 155, "tradicion": "Padres de la Iglesia", "area": "padres",
     "url": "https://ccel.org/ccel/schaff/anf01.viii.html",
     "partes": [{"thml": "anf01.xml", "ccel": "schaff/anf01", "roots": ["viii.ii", "viii.iii", "viii.iv"]}]},
    {"id": "atanasio-encarnacion", "autor": "Atanasio de Alejandría", "titulo": "On the Incarnation of the Word",
     "corto": "Atanasio, La encarnación del Verbo", "año": 318, "tradicion": "Padres de la Iglesia", "area": "padres",
     "url": "https://ccel.org/ccel/schaff/npnf204.vii.html",
     "partes": [{"thml": "atanasio.xml", "ccel": "schaff/npnf204", "roots": ["vii.ii"], "titulo": "On the Incarnation of the Word"}]},
    {"id": "cirilo-catequesis", "autor": "Cirilo de Jerusalén", "titulo": "Catechetical Lectures",
     "corto": "Cirilo de Jerusalén, Catequesis", "año": 350, "tradicion": "Padres de la Iglesia", "area": "padres",
     "url": "https://ccel.org/ccel/schaff/npnf207.ii.html",
     "partes": [{"thml": "npnf207.xml", "ccel": "schaff/npnf207", "roots": ["ii"], "skip": ["ii.i", "ii.ii", "ii.iii"]}]},
    {"id": "nacianceno", "autor": "Gregorio Nacianceno", "titulo": "The Five Theological Orations",
     "corto": "Gregorio Nacianceno, Discursos teológicos", "año": 380, "tradicion": "Padres de la Iglesia", "area": "padres",
     "url": "https://ccel.org/ccel/schaff/npnf207.iii.html",
     "partes": [{"thml": "npnf207.xml", "ccel": "schaff/npnf207",
                 "roots": ["iii.xiii", "iii.xiv", "iii.xv", "iii.xvi", "iii.xvii", "iii.xxiii"]}]},
    {"id": "basilio-espiritu", "autor": "Basilio de Cesarea", "titulo": "On the Holy Spirit; Hexaemeron",
     "corto": "Basilio, El Espíritu Santo", "año": 375, "tradicion": "Padres de la Iglesia", "area": "padres",
     "url": "https://ccel.org/ccel/schaff/npnf208.vii.html",
     "partes": [{"thml": "npnf208.xml", "ccel": "schaff/npnf208", "roots": ["vii", "viii"], "skip": ["viii.i"]}]},
    {"id": "hilario-trinidad", "autor": "Hilario de Poitiers", "titulo": "On the Trinity",
     "corto": "Hilario, La Trinidad", "año": 360, "tradicion": "Padres de la Iglesia", "area": "padres",
     "url": "https://ccel.org/ccel/schaff/npnf209.ii.v.html",
     "partes": [{"thml": "npnf209.xml", "ccel": "schaff/npnf209", "roots": ["ii.v"]}]},
    {"id": "agustin-confesiones", "autor": "Agustín de Hipona", "titulo": "The Confessions",
     "corto": "Agustín, Confesiones", "año": 400, "tradicion": "Padres de la Iglesia", "area": "padres",
     "url": "https://ccel.org/ccel/schaff/npnf101.vi.html",
     "partes": [{"thml": "npnf101.xml", "ccel": "schaff/npnf101", "roots": ["vi"], "skip": ["vi.i", "vi.ii"]}]},
    {"id": "agustin-ciudad", "autor": "Agustín de Hipona", "titulo": "The City of God",
     "corto": "Agustín, La ciudad de Dios", "año": 426, "tradicion": "Padres de la Iglesia", "area": "padres",
     "url": "https://ccel.org/ccel/schaff/npnf102.iv.html",
     "partes": [{"thml": "npnf102.xml", "ccel": "schaff/npnf102", "roots": ["iv"]}]},
    {"id": "agustin-doctrina", "autor": "Agustín de Hipona",
     "titulo": "On the Holy Trinity; Enchiridion; On Christian Doctrine; On Faith and the Creed",
     "corto": "Agustín, La Trinidad y otros tratados", "año": 420, "tradicion": "Padres de la Iglesia", "area": "padres",
     "url": "https://ccel.org/ccel/schaff/npnf103.iv.html",
     "partes": [{"thml": "npnf103.xml", "ccel": "schaff/npnf103", "roots": ["iv.i", "iv.ii", "iv.iv"]},
                {"thml": "npnf102.xml", "ccel": "schaff/npnf102", "roots": ["v"]}]},
    {"id": "damasceno", "autor": "Juan Damasceno", "titulo": "An Exact Exposition of the Orthodox Faith",
     "corto": "Juan Damasceno, Exposición de la fe", "año": 743, "tradicion": "Padres de la Iglesia", "area": "padres",
     "url": "https://ccel.org/ccel/schaff/npnf209.iii.iv.html",
     "partes": [{"thml": "npnf209.xml", "ccel": "schaff/npnf209", "roots": ["iii.iv"]}]},
    # Los siete concilios ecuménicos: credos, definiciones, cánones y extractos de las actas, con las notas de Percival
    # (anglicano) y los cánones de los sínodos locales que los concilios aprobaron.
    {"id": "concilios", "autor": "Henry R. Percival (ed.)", "titulo": "The Seven Ecumenical Councils (NPNF II, vol. 14)",
     "corto": "Los siete concilios ecuménicos", "año": 1900, "tradicion": "concilios de la Iglesia antigua (325-787)",
     "area": "concilios", "url": "https://ccel.org/ccel/schaff/npnf214",
     "partes": [{"thml": "npnf214.xml", "ccel": "schaff/npnf214",
                 "roots": ["iii", "vii", "viii", "ix", "x", "xi", "xii", "xiii", "xiv", "xv", "xvi"]}]},
    # Tomás de Aquino (decisión de Mike, 2026-11-17): solo para filosofía y argumentos sobre Dios, no como padre de la
    # Iglesia ni en el comentario por versículo. De la Suma, Dios, la Trinidad, la creación y la ley.
    {"id": "aquino", "autor": "Tomás de Aquino", "titulo": "Summa Theologica (trad. Padres de la Provincia Dominica Inglesa, 1920)",
     "corto": "Tomás de Aquino, Suma teológica", "año": 1274, "tradicion": "teología medieval (católica)",
     "area": "filosofia", "url": "https://ccel.org/ccel/aquinas/summa",
     "partes": [{"thml": "aquino.xml", "ccel": "aquinas/summa", "roots": ["FP.i", "FP.ii", "FP.iii", "FP.iv", "FP.v", "FP.vi", "FS.vi"]}]},
    # Historia y costumbres del tiempo de la Biblia: Edersheim (judío convertido, anglicano) y Josefo, de la versión
    # «fuentes-libros-v1» (pipeline/fuentes_libros.txt).
    {"id": "edersheim-vida", "autor": "Alfred Edersheim", "titulo": "The Life and Times of Jesus the Messiah",
     "corto": "Edersheim, Vida y tiempos de Jesús el Mesías", "año": 1883, "tradicion": "anglicana (historia judía del siglo I)",
     "area": "historia", "url": "https://ccel.org/ccel/edersheim/lifetimes",
     "partes": [{"thml": "edersheim-vida.xml", "ccel": "edersheim/lifetimes", "base": "libros", "skip": ["iv", "v"]}]},
    {"id": "edersheim-templo", "autor": "Alfred Edersheim", "titulo": "The Temple: Its Ministry and Services",
     "corto": "Edersheim, El templo", "año": 1874, "tradicion": "anglicana (historia judía del siglo I)",
     "area": "historia", "url": "https://ccel.org/ccel/edersheim/temple",
     "partes": [{"thml": "edersheim-templo.xml", "ccel": "edersheim/temple", "base": "libros"}]},
    {"id": "edersheim-social", "autor": "Alfred Edersheim", "titulo": "Sketches of Jewish Social Life in the Days of Christ",
     "corto": "Edersheim, La vida social judía", "año": 1876, "tradicion": "anglicana (historia judía del siglo I)",
     "area": "historia", "url": "https://ccel.org/ccel/edersheim/sketches",
     "partes": [{"thml": "edersheim-social.xml", "ccel": "edersheim/sketches", "base": "libros"}]},
    {"id": "josefo", "autor": "Flavio Josefo", "titulo": "Antiquities, The Wars of the Jews, Against Apion, Life (trad. Whiston, 1737)",
     "corto": "Josefo, Antigüedades y Guerras de los judíos", "año": 94, "tradicion": "historiador judío del siglo I",
     "area": "historia", "url": "https://ccel.org/ccel/josephus/complete",
     "partes": [{"thml": "josefo.xml", "ccel": "josephus/complete", "base": "libros", "roots": ["i", "ii", "iii", "iv"]}]},
    # Apologética (pedido de Mike, 2026-11-30): clásicos de dominio público que defienden la fe. Además de la IA, se
    # leen enteros en /apologetica/<id>, traducidos por partes (apologetica.json). Van al final de la lista para no
    # mover los números de sección de las demás obras, y sus partes se guardan por su número dentro de la obra.
    {"id": "morison", "autor": "Frank Morison", "titulo": "Who Moved the Stone?", "corto": "Morison, ¿Quién movió la piedra?",
     "año": 1930, "tradicion": "anglicana (periodista inglés)", "area": "apologetica",
     "url": "https://archive.org/details/whomovedstone0000mori_z4f5",
     "partes": [{"ocr_caps": "morison-d.txt", "marca": r"^Chapter [IVXL]+\s*$", "desde": 160, "fin": r"^THE END\s*$",
                 "quitar": [r"^Who Moved the Stone\?\s*$"],
                 # El OCR no dejó leer el título de estos capítulos
                 "titulos": {11: "The Evidence of the Prisoner's Brother", 12: "The Evidence of the Man from Tarsus"}}]},
    {"id": "greenleaf", "autor": "Simon Greenleaf", "titulo": "An Examination of the Testimony of the Four Evangelists by the Rules of Evidence",
     "corto": "Greenleaf, El testimonio de los evangelistas", "año": 1846, "tradicion": "episcopal (jurista de Harvard)",
     "area": "apologetica", "url": "https://www.gutenberg.org/ebooks/34989",
     # Solo lo que escribió Greenleaf: la dedicatoria, el examen y la nota sobre la resurrección (no la armonía de
     # los evangelios, que es el texto bíblico, ni los escritos de otros sobre el juicio de Jesús).
     "partes": [{"gutenberg_h1": "greenleaf-a.html", "url": "https://www.gutenberg.org/ebooks/34989",
                 "capitulos": [[[2], "To the Members of the Legal Profession"],
                               [[5], "An Examination of the Testimony of the Evangelists"],
                               [[7], "Note on the Resurrection"]],
                 "partir": {"An Examination of the Testimony of the Evangelists": 2600}}]},
    {"id": "paley-natural", "autor": "William Paley", "titulo": "Natural Theology", "corto": "Paley, Teología natural",
     "año": 1802, "tradicion": "anglicana", "area": "apologetica",
     "url": "https://archive.org/details/naturaltheology01pale_0",
     "partes": [{"ocr_caps": "paley-natural.txt", "fin": r"^AMERICAN TR", "quitar": [r"NATURAL THEOLOGY", r"^\W*\d+\W*$"],
                 "lineas": [[341, "State of the Argument"], [581, "State of the Argument Continued"],
                            [892, "Application of the Argument"], [1990, "Of the Succession of Plants and Animals"],
                            [2214, "Application of the Argument Continued"], [2807, "The Argument Cumulative"],
                            [2883, "Of the Mechanical and Immechanical Parts and Functions of Animals and Vegetables"],
                            [3327, "Of Mechanical Arrangement in the Human Frame"], [4264, "Of the Muscles"],
                            [5045, "Of the Vessels of Animal Bodies"], [6178, "Of the Animal Structure Regarded as a Mass"],
                            [6990, "Comparative Anatomy"], [7933, "Peculiar Organizations"], [8267, "Prospective Contrivances"],
                            [8541, "Relations"], [8958, "Compensation"],
                            [9433, "The Relation of Animated Bodies to Inanimate Nature"], [9685, "Instincts"],
                            [10282, "Of Insects"], [11059, "Of Plants"], [11722, "The Elements"], [12042, "Astronomy"],
                            [12918, "Of the Personality of the Deity"], [13938, "The Natural Attributes of the Deity"],
                            [14159, "Of the Unity of the Deity"], [14337, "Of the Goodness of the Deity"],
                            [16808, "Conclusion"]]}]},
    {"id": "paley-evidencias", "autor": "William Paley", "titulo": "A View of the Evidences of Christianity",
     "corto": "Paley, Evidencias del cristianismo", "año": 1794, "tradicion": "anglicana", "area": "apologetica",
     "url": "https://www.gutenberg.org/ebooks/14780",
     "partes": [{"gutenberg_h1": "paley-evidencias-a.html", "url": "https://www.gutenberg.org/ebooks/14780",
                 "capitulos": [[[2], "Preparatory Considerations: the Credibility of Miracles"],
                               [[3, 4], "I.1 The Original Witnesses Suffered: What Was Likely to Happen"],
                               [[5], "I.2 The Testimony of the Early Christian Writers"],
                               [[6], "I.3 The Testimony of Heathen Writers"],
                               [[7], "I.4 The Testimony of the Scriptures"],
                               [[8], "I.5 Observations on This History"],
                               [[9], "I.6 It Could Not Have Been Otherwise"],
                               [[10], "I.7 They Suffered for Miracles"],
                               [[11], "I.8 The Story We Have Is the Story the Apostles Published"],
                               [[12], "I.9 Why Trust the Gospels"],
                               [[13], "I.9 Ancient Writers Quote the Gospels"],
                               [[14], "I.9 The Ancient Catalogues of Scripture"],
                               [[15], "I.9 The Apocryphal Books"],
                               [[16], "I.10 Recapitulation"],
                               [[17], "II.1 Prophecy: Isaiah 53"],
                               [[18], "II.2 The Morality of the Gospel"],
                               [[19], "II.3 The Candour of the Writers of the New Testament"],
                               [[20], "II.4 The Identity of Christ's Character"],
                               [[21], "II.5 Christ Did Not Follow the Ideas of His Time"],
                               [[22], "II.6 Undesigned Coincidences with History"],
                               [[23], "II.7 Paul's Letters and the Acts Agree"],
                               [[24], "II.8 The History of the Resurrection"],
                               [[25, 26, 27], "II.9 The Propagation of Christianity"],
                               [[28], "III.1 Discrepancies between the Gospels"],
                               [[29], "III.2 Errors Ascribed to the Scriptures"],
                               [[30], "III.3 The Connexion with the Old Testament"],
                               [[31], "III.4 The Rejection of Christianity"],
                               [[32], "III.5 Why the Early Writers Do Not Recite More Miracles"],
                               [[33], "III.6 Why the Evidence Is Not Irresistible"],
                               [[34], "III.7 The Effects of Christianity"],
                               [[35], "III.8 Conclusion"]]}]},
    {"id": "machen", "autor": "J. Gresham Machen", "titulo": "Christianity and Liberalism", "corto": "Machen, Cristianismo y liberalismo",
     "año": 1923, "tradicion": "presbiteriana (Princeton y Westminster)", "area": "apologetica",
     "url": "https://ccel.org/m/machen/liberalism/home.html",
     "partes": [{"ccel_html": f"machen-{n}.html", "url": f"https://ccel.org/m/machen/liberalism/chr_and_lib_{n}.html", "titulo": t}
                for n, t in enumerate(["Introduction", "Doctrine", "God and Man", "The Bible", "Christ", "Salvation", "The Church"], 1)]},
    {"id": "fundamentals", "autor": "R. A. Torrey, A. C. Dixon y otros (eds.)", "titulo": "The Fundamentals: A Testimony to the Truth",
     "corto": "The Fundamentals", "año": 1910, "tradicion": "evangélica (varias denominaciones)", "area": "apologetica",
     "url": "https://archive.org/details/fundamentalstest17chic",
     # Solo los ensayos que defienden la fe; nada de los que atacan a otras iglesias ni los testimonios personales.
     "partes": [{"ocr_caps": f, "marca": r"^\s*CHAPTER\s+[IVXL]+\.?\s*$", "archive": a, "autor_en_titulo": True,
                 "quitar": [r"^\s*The\s+Fundamentals\s*$", r"^\s*(Christianity,?\s+No\s+Fable|Is\s+There\s+a\s+God\??)\s*$"],
                 "elegir": e}
                for f, a, e in [
                    ("fundamentals17.txt", "fundamentalstest17chic",
                     [r"DEITY OF CHRIST", r"TESTIMONY OF THE MONUMENTS", r"TESTIMONY OF ARCH", r"MORAL GLORY",
                      r"CHRISTIAN EXPERIENCE", r"NO FABLE", r"SCIENCE AND CHRISTIAN", r"BOD.? ?ILY RESURRECTION",
                      r"CONVERSION AND APOSTLESHIP", r"IS THERE A GOD", r"THE GOD-MAN", r"ORGANIC UNITY"]),
                    ("fundamentals09.txt", "fundamentalstest09chic", [r"MODERN NEGATIONS"]),
                    ("fundamentals10.txt", "fundamentalstest10chic", [r"INTERNAL EVIDENCE OF THE FOURTH", r"APOLOGETIC VALUE"]),
                    ("fundamentals11.txt", "fundamentalstest11chic", [r"FULFILLED PROPHECY"]),
                ]]},
    {"id": "torrey", "autor": "R. A. Torrey", "titulo": "Difficulties and Alleged Errors and Contradictions in the Bible",
     "corto": "Torrey, Dificultades de la Biblia", "año": 1907, "tradicion": "evangélica (Instituto Bíblico Moody)",
     "area": "apologetica", "url": "https://archive.org/details/difficultiesalle0000torr",
     "partes": [{"ocr_caps": "torrey-b.txt", "archive": "difficultiesalle0000torr", "fin": r"^INDEX OF BIBLE TEXTS",
                 # Los encabezados de página («48 DIFFICULTIES IN THE BIBLE», «DAVID’S SIN 69»)
                 "quitar": [r"^[\d\W]*[A-Z][A-Z’'“”\" ,.?\-]{5,}[\d\W]*$"],
                 "lineas": [[351, "Introduction"], [378, "A General Statement of the Case"], [699, "Classes of Difficulties"], [1096, "How Shall We Deal with the Difficulties of the Bible?"], [1206, "Is the First Chapter of Genesis Historical and Scientific?"], [1390, "The Antiquity of Man According to the Bible and According to Science"], [1515, "Where Did Cain Get His Wife?"], [1611, "Jehovah's Command to Abraham to Offer Up Isaac"], [1712, "God Hardening Pharaoh's Heart"], [1853, "The Slaughter of the Canaanites by God's Command"], [2101, "Joshua Commanding the Sun to Stand Still"], [2246, "Deborah's Praise of Jael"], [2309, "The Sacrifice of Jephthah's Daughter"], [2357, "Impure Bible Stories"], [2570, "David's Sin"], [2740, "The Imprecatory Psalms"], [2848, "Does God Send Lying Spirits to Men?"], [2973, "Jonah and the Whale"], [3114, "Some Important Contradictions in the Bible"], [3659, "Mistakes in the Bible"], [3989, "The Two Genealogies of Jesus"], [4110, "Three Days and Three Nights in the Heart of the Earth"], [4366, "The Unrighteous Steward"], [4543, "Were Jesus and Paul Mistaken about His Return?"], [4822, "Did Jesus Preach to the Spirits in Prison?"]]}]},
    {"id": "pierson", "autor": "Arthur T. Pierson", "titulo": "Many Infallible Proofs: The Evidences of Christianity",
     "corto": "Pierson, Muchas pruebas indubitables", "año": 1886, "tradicion": "presbiteriana (evangélica)",
     "area": "apologetica", "url": "https://archive.org/details/manyinfalliblepr00pieruoft",
     "partes": [{"ocr_caps": "pierson-a.txt", "archive": "manyinfalliblepr00pieruoft", "marca": r"^CHAPTER\s+[IVXL]+\.\s*$",
                 "desde": 170, "fin": r"^(HOW\s+TO\s+OBTAIN|A\s+CLASSIFIED\s+LIST)",
                 "quitar": [r"^[\d\W]*[A-Z][A-Z’'“”\" ,.;:?\-]{5,}[\d\W]*$"]}]},
    {"id": "butler", "autor": "Joseph Butler", "titulo": "The Analogy of Religion, Natural and Revealed",
     "corto": "Butler, La analogía de la religión", "año": 1736, "tradicion": "anglicana", "area": "apologetica",
     "url": "https://ccel.org/ccel/butler/analogy",
     "partes": [{"thml": "butler-analogy.xml", "ccel": "butler/analogy", "roots": ["iii", "iv.i", "iv.ii"]}]},
    {"id": "orr", "autor": "James Orr", "titulo": "The Christian View of God and the World",
     "corto": "Orr, La visión cristiana de Dios y del mundo", "año": 1893, "tradicion": "presbiteriana (Escocia)",
     "area": "apologetica", "url": "https://ccel.org/ccel/orr/view",
     # Las nueve conferencias y sus apéndices; las notas eruditas del final no.
     "partes": [{"thml": "orr-vision.xml", "ccel": "orr/view",
                 "roots": ["vii", "viii", "ix", "x", "xi", "xii", "xiii", "xiv", "xv", "xvi", "xvii", "xviii", "xix", "xx", "xxi"]}]},
]


def fetch(name, base=RELEASE):
    path = CACHE / name
    if path.exists():
        return path
    CACHE.mkdir(parents=True, exist_ok=True)
    print(f"Descargando {name}…")
    data = urllib.request.urlopen(base + name, timeout=300).read()
    path.write_bytes(data)
    return path


# ------------------------------------------------------------------------------------------------- ThML (CCEL)

BLOCKS = {"p", "blockquote", "table", "ul", "ol", "li", "h4"}


def text_of(el):
    """El texto de un elemento sin sus notas al pie."""
    parts = []

    def walk(e):
        if e.tag in ("note", "pb") or (isinstance(e.tag, str) and e.tag.startswith("{")):
            if e.tail:
                parts.append(e.tail)
            return
        if e.text:
            parts.append(e.text)
        for c in e:
            walk(c)
        if e.tail and e is not el:
            parts.append(e.tail)

    walk(el)
    return clean("".join(parts))


def thml_sections(parte):
    from lxml import etree  # solo para generar: el despliegue solo copia

    parser = etree.XMLParser(recover=True, huge_tree=True, resolve_entities=False)
    tree = etree.parse(str(fetch(parte["thml"], LIBROS if parte.get("base") == "libros" else RELEASE)), parser)
    body = tree.find(".//ThML.body")
    divs = {d.get("id"): d for d in body.iter() if isinstance(d.tag, str) and re.fullmatch(r"div\d", d.tag)}
    roots = [divs[r] for r in parte["roots"]] if parte.get("roots") else [d for d in body if isinstance(d.tag, str)]
    skip = set(parte.get("skip", []))
    work = parte["ccel"].split("/")[1]
    skip_titles = re.compile(r"^(title|title page|indexes?|index of|prefatory|preface|fac-?simile|.*table of contents)", re.I)

    def emit(div, path):
        did = div.get("id")
        if did in skip or skip_titles.match(div.get("title", "")):
            return
        title = parte.get("titulo") if div in roots and parte.get("titulo") else \
            nice_title(div.get("shorttitle") if len(div.get("title", "")) > 160 and div.get("shorttitle") else div.get("title", ""))
        if re.fullmatch(r"chapter \d+", title, re.I):
            h = next((c for c in div if isinstance(c.tag, str) and re.fullmatch(r"h[1-4]", c.tag) and
                      not re.fullmatch(r"chapter \d+", text_of(c).strip(), re.I)), None)
            if h is not None:
                title = f"{title}. {nice_title(text_of(h))}"
        here = path + [title] if title else path
        paras = []
        for child in div:
            if not isinstance(child.tag, str) or re.fullmatch(r"div\d", child.tag):
                continue
            if child.tag in BLOCKS or child.tag == "div":
                t = text_of(child)
                if t and english(t) and not re.fullmatch(r"(chapter|§)?\s*[\divxlc]+\.?", t, re.I):
                    paras.append(t)
        if paras:
            yield here, f"https://ccel.org/ccel/{parte['ccel']}/{work}.{did}.html", paras
        for child in div:
            if isinstance(child.tag, str) and re.fullmatch(r"div\d", child.tag):
                yield from emit(child, here)

    prefix = [f"Vol. {parte['vol']}"] if parte.get("vol") else []
    for r in roots:
        yield from emit(r, prefix)


# ------------------------------------------------------------------------------------------------- Gutenberg (Strong)

def gutenberg_sections(parte):
    from lxml import etree

    raw = fetch(parte["gutenberg"]).read_text(encoding="utf-8", errors="replace")
    doc = etree.HTML(raw)
    body = doc.find(".//body")
    url = f"https://www.gutenberg.org/ebooks/{parte['ebook']}"
    heads = {"h1": 1, "h2": 2, "h3": 3, "h4": 4}
    path, paras = [], []
    started = False
    out = []

    def flush():
        if paras and path:
            out.append((["Vol. " + parte["vol"]] + [p for _, p in path], url, list(paras)))
        paras.clear()

    for el in body.iter():
        if not isinstance(el.tag, str):
            continue
        if el.get("id", "").startswith("pg-footer") or "END OF THE PROJECT GUTENBERG" in (el.text or ""):
            break
        if el.tag in heads:
            t = nice_title(text_of(el))
            if "PROJECT GUTENBERG" in t.upper() and started:
                break
            if not t or "PROJECT GUTENBERG" in t.upper() or t.lower() in ("contents", "preface"):
                flush()
                started = False
                continue
            started = True
            flush()
            lvl = heads[el.tag]
            path[:] = [(l, p) for l, p in path if l < lvl] + [(lvl, t)]
        elif started and el.tag in ("p", "blockquote") and el.getparent().tag not in ("blockquote",):
            if "footnote" in " ".join(filter(None, [el.get("class"), el.getparent().get("class")])):
                continue
            t = text_of(el)
            if t and len(t.split()) > 3:
                paras.append(t)
    flush()
    return out


# ------------------------------------------------------------------------------------------------- Texto escaneado (OCR)

ROMAN = r"[IVXLCYlnm1]+"
CHAPTER = re.compile(rf"^\s*CHAP[A-Z]{{2,3}}\s+{ROMAN}[.,]?\s*$")
HEADER = re.compile(r"^\s*(\d{1,4}\s+[A-Z][A-Z'., ]{3,}\.?|[A-Z][A-Z'., ]{3,}\.?\s+\d{1,4})\s*$")


def vocabulary(raw):
    """Las palabras en minúsculas de la obra, por longitud y de más a menos frecuentes, para corregir títulos."""
    by_len = {}
    for w, _ in Counter(re.findall(r"\b[a-z]{4,}\b", raw)).most_common():
        by_len.setdefault(len(w), []).append(w)
    return by_len


def fix_word(word, vocab):
    """Corrige una palabra de un título mal leído por el OCR («KEVELATION», «TIIE») con el vocabulario de la obra."""
    w = word.lower()
    cands = vocab.get(len(w), ())
    if len(w) < 4 or w in cands:
        return w
    best, score = w, 3 if len(w) > 6 else 2
    for cand in cands:
        d = sum(a != b for a, b in zip(w, cand))
        if d < score:
            best, score = cand, d
    return best


# Lo que el vocabulario no arregla en los títulos escaneados
WORD_FIXES = {"op": "of", "foe": "for", "oe": "or", "greet": "greek", "cebist": "christ", "chkist": "christ",
              "geistetic": "genetic", "beoenebation": "regeneration", "ftjtube": "future", "element": "clement",
              "yewjsh": "jewish", "ustin": "justin", "plcists": "apologists"}


def fix_title(text, vocab):
    parts = re.findall(r"[A-Za-z]+|[^A-Za-z]+", re.sub(r"\b([A-Z]) (?=[A-Z]{2})", r"\1", text))
    fixed = (WORD_FIXES.get(fix_word(w, vocab), fix_word(w, vocab)) if w.isalpha() else w for w in parts)
    return nice_title("".join(fixed).upper()).rstrip(",\"' ")


def similar(a, b):
    na, nb = (re.sub(r"[^a-z]", "", x.lower()) for x in (a, b))
    return difflib.SequenceMatcher(None, na, nb).ratio() > 0.8


def ocr_sections(parte):
    raw = fetch(parte["ocr"]).read_text(encoding="utf-8", errors="replace")
    lines = raw.split("\n")
    vocab = vocabulary(raw)
    # El texto empieza en la primera aparición de «desde» después del índice (en algunos tomos, la segunda).
    marks = [i for i, l in enumerate(lines) if re.sub(r"\s+", " ", l.strip()).startswith(parte["desde"])]
    start = marks[1] if parte.get("segundo") and len(marks) > 1 else marks[0]
    url = f"https://archive.org/details/{parte['archive']}"
    page = None
    chapter = None
    out = []
    buf = []

    def title_from(i):
        t = []
        j = i + 1
        while j < len(lines) and len(t) < 2:
            s = lines[j].strip()
            j += 1
            if not s:
                if t:
                    break
                continue
            if s.upper() == s and re.search(r"[A-Z]{3}", s):
                t.append(s)
            else:
                break
        return fix_title(" ".join(t), vocab), j

    def flush():
        text = clean(" ".join(buf))
        buf.clear()
        if not chapter or len(text.split()) < MIN_WORDS:
            return
        paras = paragraphs(text)
        out.append(([f"Vol. {parte['vol']}", chapter],
                    f"{url}/page/{chapter_page}" if chapter_page else url, paras))

    chapter_page = None
    i = start
    while i < len(lines):
        line = lines[i]
        s = line.strip()
        if CHAPTER.match(line):
            flush()
            num = re.sub(r"[^IVXLCYlnm1]", "", s.split(None, 1)[1])
            # Los capítulos no pasan de 40: una «L» es una «I» mal leída
            num = num.replace("Y", "V").replace("n", "II").replace("m", "III").replace("l", "I").replace("1", "I").replace("L", "I")
            title, i = title_from(i)
            # Títulos que el OCR no dejó leer, por el capítulo anterior
            title = title or parte.get("faltan", {}).get(chapter, "")
            chapter = f"Chapter {num}. {title}" if title else f"Chapter {num}"
            chapter_page = page + 1 if page else None
            continue
        m = HEADER.match(line)
        if m:
            n = re.search(r"\d+", s)
            page = int(n[0])
            i += 1
            continue
        if s:
            # Notas al margen y al pie: líneas muy cortas o que empiezan con signos de llamada
            if len(s) < 25 and not s.endswith((".", ",", ";")):
                i += 1
                continue
            if re.match(r"^[\^'\"*°§t]\s", s) or re.match(r"^\d\s+[A-Z]", s):
                i += 1
                continue
            if buf and buf[-1].endswith("-"):
                buf[-1] = buf[-1][:-1] + s
            else:
                buf.append(s)
        i += 1
    flush()
    # Partes largas: secciones de SECTION_WORDS
    return out


# ------------------------------------------------------------------------------------------------- Libros escaneados por capítulos (apologética)

def _mayusculas(line):
    letters = [c for c in line if c.isalpha()]
    return len(letters) >= 3 and sum(c.isupper() for c in letters) / len(letters) > 0.7


def ocr_parrafos(lines, quitar=()):
    """Las líneas de un capítulo escaneado en párrafos: las líneas en blanco separan párrafos, pero un párrafo que no
    termina en punto y sigue en minúscula es el mismo, cortado por el cambio de página."""
    quitar = [re.compile(q) for q in quitar]
    paras, cur = [], []
    for raw in lines + [""]:
        l = re.sub(r"\s+", " ", raw).strip()
        if l and (any(q.search(l) for q in quitar) or re.fullmatch(r"[\W\d]{0,8}", l) or len(re.findall(r"[a-zA-Z]", l)) < 3):
            continue
        if not l:
            if cur:
                paras.append(cur)
                cur = []
            continue
        if cur and cur[-1].endswith("-") and not cur[-1].endswith("--"):
            cur[-1] = cur[-1][:-1] + l
        else:
            cur.append(l)
    out = []
    for p in paras:
        t = clean(" ".join(p))
        if out and not re.search(r"[.?!:;\"”’')\]]$", out[-1]) and re.match(r"^[a-z(“\"'‘]", t):
            out[-1] = f"{out[-1]} {t}"
        else:
            out.append(t)
    # Avisos del editor de 1910-1915 («Copyrighted by…»): sus derechos vencieron y no son parte del texto.
    return [p for p in out if len(p.split()) >= 4 and not re.match(r"^\(?Copyrighted", p)]


def ocr_capitulos(parte):
    """Un libro escaneado (texto de Internet Archive) partido en capítulos, por una marca («Chapter IV») o por las líneas
    donde empieza cada uno. El título son las líneas en mayúsculas tras la marca (sin «BY …», el autor)."""
    lines = fetch(parte["ocr_caps"]).read_text(encoding="utf-8", errors="replace").split("\n")
    url = f"https://archive.org/details/{parte['archive']}" if parte.get("archive") else None
    if parte.get("lineas"):
        starts = [(n - 1, t) for n, t in parte["lineas"]]
    else:
        marca = re.compile(parte["marca"])
        starts = [(i, None) for i, l in enumerate(lines) if i >= parte.get("desde", 0) and marca.match(l)]
    fin = len(lines)
    if parte.get("fin"):
        last = starts[-1][0]
        fin = next((i for i in range(last + 1, len(lines)) if re.search(parte["fin"], lines[i])), fin)
    out = []
    for k, (i, titulo) in enumerate(starts):
        end = starts[k + 1][0] if k + 1 < len(starts) else fin
        j = i + 1
        head = []
        # El título: líneas en mayúsculas (y en blanco) justo después de la marca; «BY» empieza el autor.
        autor = False
        while j < end and j < i + 14:
            l = lines[j].strip()
            if not l:
                j += 1
                continue
            if not _mayusculas(l):
                break
            if re.match(r"^BY\b", l):
                autor = True
            if not autor:
                head.append(l)
            j += 1
        if titulo is None:
            titulo = parte.get("titulos", {}).get(k + 1) or nice_title(re.sub(r"\s+", " ", " ".join(head)).replace("- ", "")).rstrip("*").strip()
        if parte.get("elegir") and not any(re.search(e, re.sub(r"\s+", " ", " ".join(head)).replace("- ", "")) for e in parte["elegir"]):
            continue
        paras = ocr_parrafos(lines[j:end], parte.get("quitar", ()))
        if paras:
            out.append(([titulo], url or parte.get("url", ""), paras))
    return out


def gutenberg_capitulos(parte):
    """Un libro de Gutenberg en HTML por capítulos elegidos: cada capítulo son los párrafos bajo uno o varios <h1>
    (por su orden en el libro). «partir» corta un capítulo largo en varios de unas tantas palabras."""
    from lxml import etree

    doc = etree.HTML(fetch(parte["gutenberg_h1"]).read_bytes())
    body = doc.find(".//body")
    bloques, n = {}, -1
    for el in body.iter():
        if not isinstance(el.tag, str):
            continue
        if el.tag == "h1":
            n += 1
            continue
        if el.tag in ("p", "blockquote") and n >= 0 and el.getparent().tag != "blockquote":
            if "footnote" in " ".join(filter(None, [el.get("class"), el.getparent().get("class")])):
                continue
            t = re.sub(r"\[\d+\]|\[pg \w+\]|\*+(?=\s|$)", "", text_of(el)).strip()
            if t and len(t.split()) > 3 and not re.fullmatch(r"[_\W]+", t):
                bloques.setdefault(n, []).append(clean(t))
    out = []
    for h1s, titulo in parte["capitulos"]:
        paras = [p for h in h1s for p in bloques.get(h, [])]
        tope = parte.get("partir", {}).get(titulo)
        if not tope:
            out.append(([titulo], parte["url"], paras))
            continue
        grupos, cur, w = [], [], 0
        for p in paras:
            cur.append(p)
            w += len(p.split())
            if w >= tope:
                grupos.append(cur)
                cur, w = [], 0
        if cur:
            if grupos and w < tope / 3:
                grupos[-1] += cur
            else:
                grupos.append(cur)
        for k, g in enumerate(grupos, 1):
            out.append(([f"{titulo} ({k})"], parte["url"], g))
    return out


def ccel_html_capitulo(parte):
    """Un capítulo de las páginas HTML de CCEL (Machen): los párrafos del texto, sin notas al pie ni números de página."""
    from lxml import etree

    doc = etree.HTML(fetch(parte["ccel_html"]).read_bytes().decode("latin-1"))
    paras = []
    for p in doc.iter("p"):
        sizes = [f.get("size") for f in p.iter("font") if f.get("size")]
        t = text_of(p)
        # Notas al pie (letra 1), encabezados de página y el título del capítulo (letra 6)
        if not t or "1" in sizes and "3" not in sizes or "6" in sizes or re.search(r"CHRISTIANITY & LIBERALISM, page", t):
            continue
        t = re.sub(r"(?<=[a-z.,;])\d{1,2}(?=\s|$)", "", t)  # llamadas de nota pegadas a la palabra
        paras.append(t)
    out = []
    for t in paras:
        if out and not re.search(r"[.?!:;\"”’')\]]$", out[-1]) and re.match(r"^[a-z(“\"'‘]", t):
            out[-1] = f"{out[-1]} {t}"
        else:
            out.append(t)
    return [([parte["titulo"]], parte["url"], [p for p in out if len(p.split()) >= 4])]


# ------------------------------------------------------------------------------------------------- PDF (Westcott)

def paragraphs(text):
    """Texto escaneado sin párrafos fiables: trozos de unas 220 palabras cortados en un punto."""
    sentences = re.split(r"(?<=[.?!])\s+(?=[A-Z])", text)
    paras, cur = [], []
    for s in sentences:
        cur.append(s)
        if len(" ".join(cur).split()) > 220:
            paras.append(" ".join(cur))
            cur = []
    if cur:
        paras.append(" ".join(cur))
    return paras


CHAPTERS = re.compile(r"^(The age of|The early|The canon of the ack|The testimony|The disputed|The sixteenth|Introduction|"
                      r"Appendix|On the)", re.I)
NOT_TOPIC = re.compile(r"^(Chapter|Part|Index|During the first eight|.{0,3}$)", re.I)
# Títulos de Westcott que el OCR deja mal y el vocabulario no arregla
WESTCOTT_FIXES = [
    (r"centur v", "century"), (r"piocletian", "Diocletian"), (r"\bsible\b", "Bible"), (r"aura tory", "Muratori"),
    (r"ka non", "kanon"), (r"\bti[il]e\b|\btje\b", "the"), (r"lren\W*\w*", "Irenaeus"), (r"erojiie", "Jerome"),
    (r"yohn", "John"), (r"eutiialius", "Euthalius"), (r"mvratorian", "Muratorian"), (r"laodjcea", "Laodicea"),
    (r"la odicenes", "Laodiceans"), (r"ijasilides|basildes", "Basilides"), (r"isworus carpocrates", "Isidorus, Carpocrates"),
    (r"time lljj la tin|old latis", "old Latin"), (r"pesiiito|peshto", "Peshito"), (r"tertullia\.v", "Tertullian"),
    (r"methodivs", "Methodius"), (r"aleandria", "Alexandria"), (r"nic\.ea", "Nicaea"), (r"treat\.", "Trent"),
    (r"tyndale'shew testajiie\.nt", "Tyndale's New Testament"), (r"'he evangelista", "The evangelists"),
    (r"merito of sardis", "Melito of Sardis"), (r"the debated", "The debates"), (r"neo-caz,area", "Neo-Caesarea"),
    (r"acig\.vowledged|acknowle\.dge\.d ?books", "acknowledged books"), (r"\bce'ntary", "century"),
    (r"the 'donatists", "The Donatists"), (r"the\.' age", "The age"), (r"ii\.\. at the", "At the"),
    (r"\. part$", ""), (r"\bgreek\b", "Greek"), (r"\brome\b", "Rome"), (r"\bcanon\b", "Canon"),
    (r"\bnew testament\b", "New Testament"), (r"\bcorinth\b", "Corinth"), (r"\bantioch\b", "Antioch"),
]


def westcott_title(t):
    for a, b in WESTCOTT_FIXES:
        t = re.sub(a, b, t, flags=re.I)
    t = clean(t.replace(".", ". ")).rstrip(". ")
    return t[0].upper() + t[1:] if t else t
BOOK_TITLE = re.compile(r"HISTORY OF T.{1,3}E CANON|^OF THE NEW TESTAMENT")


def pdf_sections(parte):
    """Westcott: cada página lleva arriba el título del capítulo (páginas pares) o del tema (impares)."""
    path = fetch(parte["pdf"])
    text = subprocess.run(["pdftotext", str(path), "-"], capture_output=True, text=True, check=True).stdout
    vocab = vocabulary(text)
    url = OBRAS_BY_FILE[parte["pdf"]]["url"]
    out = []
    chapter = topic = None
    current, buf = None, []

    def flush():
        body = clean(" ".join(buf))
        buf.clear()
        if current and len(body.split()) >= MIN_WORDS:
            out.append((list(current), url, paragraphs(body)))

    started = seen_contents = False
    for pg in text.split("\f"):
        lines = [l.strip() for l in pg.split("\n")]
        head = [l for l in lines[:6] if l]
        caps = [l for l in head[:4] if len(l) > 8 and l.upper() == l and re.search(r"[A-Z]{4}", l)]
        title = next((c for c in caps if not BOOK_TITLE.search(c)), None)
        if title:
            t = westcott_title(fix_title(re.sub(r"^\W+|\d+$|[^A-Za-z. ,'-]", "", title).strip(" .,"), vocab))
            # Las páginas pares llevan el capítulo y las impares el tema, pero la paridad del PDF no es fiable
            if NOT_TOPIC.match(t) or chapter and similar(t, chapter) or topic and similar(t, topic):
                pass
            elif CHAPTERS.match(t):
                chapter, topic = t, None
            else:
                topic = t
        if not started:
            # El texto empieza después del índice
            if any("CONTENTS" in h for h in head[:3]):
                seen_contents = True
                continue
            if not seen_contents:
                continue
            started = True
            chapter, topic = "Introduction", None
        key = tuple(dict.fromkeys(x for x in (chapter, topic) if x))
        if key != current:
            flush()
            current = key
        for l in lines:
            if not l or l in head[:3] and (BOOK_TITLE.search(l) or l == title or re.fullmatch(r"[\d\[\]IVXl.]+", l)):
                continue
            # Notas al margen: líneas cortas sin puntuación final; referencias de capítulo
            if len(l) < 25 and not l.endswith((".", ",", ";", ":")) or re.match(r"^(Chap|\[PART)", l):
                continue
            if buf and buf[-1].endswith("-"):
                buf[-1] = buf[-1][:-1] + l
            else:
                buf.append(l)
    flush()
    return out


# ------------------------------------------------------------------------------------------------- Catecismos (Creeds.json)

def proof(ref):
    """«Rom.11.36» → «Rom. 11:36»; «Ps.73.24-Ps.73.28» → «Ps. 73:24-28»."""
    def one(r):
        m = re.match(r"^(\d?[A-Za-z]+)\.(\d+)(?:\.(\d+))?$", r)
        return (m.group(1), m.group(2), m.group(3)) if m else None
    a, _, b = ref.partition("-")
    s, e = one(a), one(b) if b else None
    if not s:
        return ref
    out = f"{s[0].rstrip('.')}. {s[1]}" + (f":{s[2]}" if s[2] else "")
    if e:
        out += f"-{e[2]}" if e[0] == s[0] and e[1] == s[1] and e[2] else f"-{e[1]}" + (f":{e[2]}" if e[2] else "")
    return out


def catecismo_sections(parte):
    """Preguntas y respuestas con sus textos de prueba, de unas 450 palabras por sección."""
    data = json.loads(fetch(parte["catecismo"], CREEDS_JSON).read_text())
    titulo = f"{data['Metadata']['Title']}. A.D. {data['Metadata']['Year']}"
    url = data["Metadata"]["SourceUrl"]
    grupo, palabras = [], 0

    def flush():
        desde, hasta = grupo[0][0], grupo[-1][0]
        preguntas = "; ".join(q for _, q, _ in grupo)
        return [titulo, f"Q. {desde}-{hasta}: {preguntas}"], url, [p for _, _, p in grupo]

    for item in data["Data"]:
        pruebas = "; ".join(proof(r) for pr in item.get("Proofs", []) for r in pr["References"])
        texto = f"Q. {item['Number']}. {item['Question']} A. {clean(item['Answer'])}" + (f" (Scripture: {pruebas})" if pruebas else "")
        grupo.append((item["Number"], item["Question"], texto))
        palabras += len(texto.split())
        if palabras >= 450:
            yield flush()
            grupo, palabras = [], 0
    if grupo:
        yield flush()


OBRAS_BY_FILE = {p.get("pdf"): o for o in OBRAS for p in o["partes"] if p.get("pdf")}


# ------------------------------------------------------------------------------------------------- Índice

def split(sections):
    """Parte las secciones largas en trozos de SECTION_WORDS palabras, por párrafos."""
    for path, url, paras in sections:
        chunks, cur, n = [], [], 0
        for p in paras:
            w = len(p.split())
            if cur and n + w > SECTION_WORDS:
                chunks.append(cur)
                cur, n = [], 0
            cur.append(p)
            n += w
        if cur:
            chunks.append(cur)
        for k, c in enumerate(chunks):
            if sum(len(p.split()) for p in c) < MIN_WORDS:
                continue
            title = " › ".join(path) + (f" ({k + 1}/{len(chunks)})" if len(chunks) > 1 else "")
            yield title, url, c, path


TITULOS_ES = ROOT / "apologetica_titulos.json"


def apologetica_obra(o, chunks):
    """Los capítulos de un clásico de apologética: título en español y sus secciones, por su número dentro de la obra
    (la llave de las traducciones guardadas; api/comentario.ts le suma el número de la primera sección de la obra)."""
    es = json.loads(TITULOS_ES.read_text()).get(o["id"], {}) if TITULOS_ES.exists() else {}
    capitulos = []
    for k, (_, _, paras, path) in enumerate(chunks):
        # Un título repetido en otra parte de la obra («Conclusion») se busca con el de su parte: «Parte › Conclusion».
        t = " › ".join(path[-2:]) if " › ".join(path[-2:]) in es else path[-1]
        if not capitulos or capitulos[-1]["path"] != path:
            if t not in es:
                print(f"  {o['id']}: falta el título en español de «{t}»")
            capitulos.append({"path": path, "t": es.get(t, t), "s": [], "w": 0})
        capitulos[-1]["s"].append(k)
        capitulos[-1]["w"] += sum(len(p.split()) for p in paras)
    return {"id": o["id"], "url": o["url"], "capitulos": [{k: c[k] for k in ("t", "s", "w")} for c in capitulos]}


def build():
    OUT.mkdir(exist_ok=True)
    obras, secciones, textos, leer = [], [], [], []
    for o in OBRAS:
        sections = []
        for parte in o["partes"]:
            try:
                if "thml" in parte:
                    sections += list(thml_sections(parte))
                elif "gutenberg" in parte:
                    sections += gutenberg_sections(parte)
                elif "ocr" in parte:
                    sections += ocr_sections(parte)
                elif "catecismo" in parte:
                    sections += catecismo_sections(parte)
                elif "ocr_caps" in parte:
                    sections += ocr_capitulos(parte)
                elif "gutenberg_h1" in parte:
                    sections += gutenberg_capitulos(parte)
                elif "ccel_html" in parte:
                    sections += ccel_html_capitulo(parte)
                else:
                    sections += pdf_sections(parte)
            except OSError as err:
                print(f"  {o['id']}: no se pudo leer {parte}: {err}")
        chunks = list(split(sections))
        if not chunks:
            print(f"  {o['id']}: sin secciones, se omite")
            continue
        oi = len(obras)
        obras.append({k: o[k] for k in ("id", "autor", "titulo", "corto", "año", "tradicion", "area", "url")})
        texto = {}
        if o["area"] == "apologetica":
            leer.append(apologetica_obra(o, chunks))
        for title, url, paras, _ in chunks:
            texto[str(len(secciones))] = paras
            # Los textos de prueba de los catecismos no cuentan para el índice: solo son siglas de libros.
            palabras = re.sub(r"\(Scripture: [^)]*\)", "", " ".join(paras))
            secciones.append([oi, title, url, Counter(terms(title + " " + palabras))])
        textos.append((o["id"], texto))
        print(f"  {o['id']}: {len(chunks)} secciones, {sum(len(p.split()) for _, _, ps, _ in chunks for p in ps)} palabras")

    # tf-idf: en cada sección las palabras que más la distinguen, con peso de 0 a 1
    df = Counter()
    for s in secciones:
        df.update(s[3].keys())
    N = len(secciones)
    for s in secciones:
        tf = s[3]
        length = sum(tf.values()) or 1
        scores = {w: (1 + math.log(n)) * math.log(N / df[w]) / math.log(10 + length / 50) for w, n in tf.items() if df[w] < N * 0.5}
        top = sorted(scores.items(), key=lambda kv: -kv[1])[:TERMS]
        mx = top[0][1] if top else 1
        s[3] = {w: round(v / mx, 2) for w, v in top}

    def write(name, data):
        raw = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode()
        # mtime fijo: el mismo contenido da el mismo archivo y git no ve cambios
        (OUT / name).write_bytes(gzip.compress(raw, 9, mtime=0))

    shutil.rmtree(OUT)
    (OUT / "textos").mkdir(parents=True)
    write("indice.json.gz", {"obras": obras, "secciones": secciones})
    # Los capítulos de los clásicos de apologética para leerlos (src/lib/apologeticaLeer.ts), sin comprimir: es pequeño.
    (OUT / "apologetica.json").write_text(json.dumps({"obras": leer}, ensure_ascii=False, separators=(",", ":")))
    shards = {}
    for _, texto in textos:
        for n, paras in texto.items():
            shards.setdefault(int(n) // SHARD, {})[n] = paras
    for k, texto in shards.items():
        write(f"textos/{k}.json.gz", texto)
    total = sum(f.stat().st_size for f in OUT.rglob("*.gz"))
    print(f"{len(secciones)} secciones de {len(obras)} obras en {OUT} ({total / 1e6:.1f} MB)")


def publicar():
    dest = ROOT.parent / "public" / "teologia"
    if dest.exists():
        shutil.rmtree(dest)
    shutil.copytree(OUT, dest)
    traducciones_apologetica.publicar(dest)
    print(f"Teología copiada a {dest}")


if __name__ == "__main__":
    if "--publicar" in sys.argv:
        publicar()
    else:
        build()
