"""Descarga las fuentes libres y genera los archivos JSON que lee la app.

Uso: python3 pipeline/build_data.py [carpeta_salida]   (por defecto: public/data)

Fuentes (se descargan, no se guardan en el repositorio):
- Reina-Valera 1909 (dominio público), vía scrollmapper/bible_databases
- Referencias cruzadas de OpenBible.info (CC BY), vía scrollmapper/bible_databases; también los arcos de /conexiones
- TAGNT de STEPBible / Tyndale House (CC BY 4.0): griego del NT con morfología y glosas
- TAHOT de STEPBible / Tyndale House (CC BY 4.0): hebreo y arameo del AT con morfología y glosas inglesas;
  las glosas españolas son propias y están en pipeline/hebreo/glosas.tsv.gz
- Español Sencillo y Palabra de Dios para ti, ya descargadas en pipeline/versions/ (ver fetch_versions.py)
- Lugares bíblicos de OpenBible.info Bible Geocoding Data (CC BY 4.0), con el mapa de fondo de pipeline/geo/basemap.json
- Medidas antiguas (pipeline/medidas.py) e imágenes libres de Wikimedia Commons (pipeline/imagenes.py)
- Genealogías de Theographic (pipeline/genealogias.py) y fichas de personas y lugares de STEPBible TIPNR
  (pipeline/fichas.py), que se generan al final
"""

import difflib
import gzip
import json
import re
import shutil
import unicodedata
import sys
import urllib.request
from collections import defaultdict
from pathlib import Path

from books import BOOKS
from imagenes import THUMB, chapter_objects, resolve as resolve_images, standard_thumb
from medidas import chapter_measures

ROOT = Path(__file__).resolve().parent
CACHE = ROOT / ".cache"
STEP = "https://raw.githubusercontent.com/STEPBible/STEPBible-Data/master/Translators%20Amalgamated%20OT%2BNT/"
SOURCES = {
    "rv1909.json": "https://raw.githubusercontent.com/scrollmapper/bible_databases/master/formats/json/SpaRV.json",
    "xref.txt": "https://raw.githubusercontent.com/scrollmapper/bible_databases/master/sources/extras/cross_references.txt",
    "tagnt1.txt": STEP + "TAGNT%20Mat-Jhn%20-%20Translators%20Amalgamated%20Greek%20NT%20-%20STEPBible.org%20CC-BY.txt",
    "tagnt2.txt": STEP + "TAGNT%20Act-Rev%20-%20Translators%20Amalgamated%20Greek%20NT%20-%20STEPBible.org%20CC-BY.txt",
    **{f"tahot{i}.txt": STEP + f"TAHOT%20{part}%20-%20Translators%20Amalgamated%20Hebrew%20OT%20-%20STEPBible.org%20CC%20BY.txt"
       for i, part in enumerate(["Gen-Deu", "Jos-Est", "Job-Sng", "Isa-Mal"], 1)},
    # Léxicos breves de STEPBible (CC BY 4.0): la definición de cada palabra de «La historia de una palabra»
    "tbesh.txt": "https://raw.githubusercontent.com/STEPBible/STEPBible-Data/master/Lexicons/"
                 "TBESH%20-%20Translators%20Brief%20lexicon%20of%20Extended%20Strongs%20for%20Hebrew%20-%20STEPBible.org%20CC%20BY.txt",
    "tbesg.txt": "https://raw.githubusercontent.com/STEPBible/STEPBible-Data/master/Lexicons/"
                 "TBESG%20-%20Translators%20Brief%20lexicon%20of%20Extended%20Strongs%20for%20Greek%20-%20STEPBible.org%20CC%20BY.txt",
    "ancient.jsonl": "https://raw.githubusercontent.com/openbibleinfo/Bible-Geocoding-Data/"
                     "7eb18a5ee62f27b9b93bd6689ea272d76dd23b8f/data/ancient.jsonl",
    "image.jsonl": "https://raw.githubusercontent.com/openbibleinfo/Bible-Geocoding-Data/"
                   "7eb18a5ee62f27b9b93bd6689ea272d76dd23b8f/data/image.jsonl",
}
MAX_XREFS = 12
MAX_PLACE_PHOTOS = 8

# Las glosas españolas de TAGNT usan términos propios de la Traducción del Nuevo Mundo (Testigos de Jehová).
# Se sustituyen por los de la tradición cristiana histórica, que son también los de la RV1909.
CRUCIFICAR = {"ado": "ado", "ados": "ados", "ando": "ando", "ar": "ar", "a": "a", "aron": "aron",
              "arán": "arán", "aré": "aré", "en": "quen"}
GLOSS_FIXES = [
    (re.compile(r"fij(\w+) e[nm] maderos? de ejecución"),
     lambda m: "crucific" + CRUCIFICAR.get(m.group(1), m.group(1)) if m.group(1) != "en" else "crucifiquen"),
    (re.compile(r"maderos de ejecución"), "cruces"),
    (re.compile(r"madero de ejecución"), "cruz"),
    (re.compile(r" (?:por|en|como) bondad inmerecida"), ""),
    (re.compile(r"bondad inmerecida"), "gracia"),
]
STRONG_GLOSS = {"G3952": ("presencia", "venida")}  # παρουσία: la RV1909 traduce «venida»


def fix_gloss(gloss, strong):
    capital = gloss[:1].isupper()
    gloss = gloss[:1].lower() + gloss[1:]
    for pattern, repl in GLOSS_FIXES:
        gloss = pattern.sub(repl, gloss)
    if strong in STRONG_GLOSS:
        gloss = gloss.replace(*STRONG_GLOSS[strong])
    return gloss[:1].upper() + gloss[1:] if capital else gloss

XREF_TO_ID = {b[3]: b[0] for b in BOOKS}
STEP_TO_ID = {b[4]: b[0] for b in BOOKS}
OT = {b[0] for b in BOOKS[:39]}
# "Mat.1.1#01=NKO" o "1Jn.2.14[2.13]#03=NKO"; los corchetes dan la versificación de la KJV, que sigue la RV1909
TAGNT_REF = re.compile(r"^(\w+)\.(\d+)\.(\d+)(?:\[(\d+)\.(\d+)\])?\S*#\d+=(\S+)$")


def fetch(name):
    path = CACHE / name
    if not path.exists():
        CACHE.mkdir(exist_ok=True)
        print(f"Descargando {name}…")
        urllib.request.urlretrieve(SOURCES[name], path)
    return path


def write(out, rel, data):
    path = out / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


# Puntuación pegada a la palabra en TAGNT/TAHOT («ἀγάπῃ.»): no forma parte de la palabra en la concordancia
FORM_PUNCT = re.compile(r"[.,;:·!?'\"“”‘’()\[\]־׃]+$")


def write_concordance(out, concordance, meta, prefix):
    """Una concordancia por número de Strong: lema, significado, transliteración, acepciones hermanas del mismo
    número (H2617A y H2617B) y cada aparición como [referencia, forma original, glosa española]."""
    keys = [k for k in concordance if re.fullmatch(prefix + r"\d+[A-Za-z]?", k)]
    family = defaultdict(list)
    for k in keys:
        family[re.sub(r"[A-Za-z]$", "", k)].append(k)
    for k in keys:
        lemma, meaning, translit = meta.get(k, ("", "", ""))
        related = [r for r in sorted(family[re.sub(r"[A-Za-z]$", "", k)]) if r != k]
        write(out, f"concordance/{k}.json", {
            "lemma": lemma, "meaning": meaning, "translit": translit, "related": related,
            "uses": [[ref, FORM_PUNCT.sub("", form) or form, gloss] for ref, form, gloss in concordance[k]],
        })
    write_raras(out, concordance, meta, keys)


def write_raras(out, concordance, meta, keys, por_capitulo=3):
    """«Lo que casi nadie nota» al final del capítulo: palabras del original que salen solo 2 o 3 veces en toda la
    Biblia y en más de un capítulo (como ἀνθρακιά, el fuego de brasas de Juan 18:18 y 21:9). Sin nombres propios.
    raras/<libro>/<capítulo>.json = [{s: Strong, l: lema, g: glosa aquí, v: versículo, otros: [refs]}], las mejores
    primero: las de 2 apariciones y glosas cortas."""
    por_cap = defaultdict(list)
    for k in keys:
        usos = concordance[k]
        refs = sorted({ref for ref, _, _ in usos})
        if not 2 <= len(refs) <= 3 or len({r.rsplit(".", 1)[0] for r in refs}) < 2:
            continue
        meaning = meta.get(k, ("", "", ""))[1] or ""
        if any(g[:1].isupper() for _, _, g in usos) or meaning[:1].isupper():
            continue
        for ref in refs:
            bid, ch, v = ref.split(".")
            # «y vanidad», «e hizo»: la conjunción pegada del hebreo no es parte de la palabra
            gloss = re.sub(r"^[ye] ", "", next((g for r, _, g in usos if r == ref and g), ""))
            if not gloss or "(" in gloss:
                continue
            por_cap[(bid, int(ch))].append({
                "s": k, "l": meta.get(k, ("", "", ""))[0] or FORM_PUNCT.sub("", usos[0][1]),
                "g": gloss, "v": int(v), "otros": [r for r in refs if r != ref],
            })
    for (bid, ch), items in por_cap.items():
        items.sort(key=lambda x: (len(x["otros"]), len(x["g"].split()) > 3, x["v"], x["s"]))
        vistos, elegidas = set(), []
        for x in items:
            if x["s"] not in vistos:
                vistos.add(x["s"])
                elegidas.append(x)
        write(out, f"raras/{bid}/{ch}.json", elegidas[:por_capitulo])


def build_text(out):
    src = json.loads(fetch("rv1909.json").read_text(encoding="utf-8"))
    assert len(src["books"]) == len(BOOKS)
    chapters, words = {}, {}
    text = {}
    for meta, book in zip(BOOKS, src["books"]):
        bid = meta[0]
        chapters[bid] = len(book["chapters"])
        words[bid] = []
        for ch in book["chapters"]:
            verses = [[v["verse"], v["text"].strip()] for v in ch["verses"]]
            write(out, f"text/rv1909/{bid}/{ch['chapter']}.json", verses)
            words[bid].append(sum(len(t.split()) for _, t in verses))
            for n, t in verses:
                text[(bid, ch["chapter"], n)] = t
    # Palabras por capítulo: los planes de lectura calculan con esto cuántos minutos lleva cada día
    write(out, "words.json", words)
    return chapters, text


def convert_ref(ref):
    """'Prov.8.22-Prov.8.30' -> 'pro.8.22-pro.8.30'"""
    parts = []
    for p in ref.split("-"):
        book, ch, v = p.split(".")
        parts.append(f"{XREF_TO_ID[book]}.{ch}.{v}")
    return "-".join(parts)


def build_xrefs(out):
    by_verse = defaultdict(list)
    with fetch("xref.txt").open(encoding="utf-8") as f:
        next(f)
        for line in f:
            src, dst, votes = line.rstrip("\n").split("\t")
            votes = int(votes)
            if votes <= 0:
                continue
            by_verse[convert_ref(src)].append((votes, convert_ref(dst)))
    by_chapter = defaultdict(dict)
    for key, refs in by_verse.items():
        bid, ch, v = key.split(".")
        refs.sort(reverse=True)
        by_chapter[(bid, ch)][v] = [[r, n] for n, r in refs[:MAX_XREFS]]
    for (bid, ch), verses in by_chapter.items():
        write(out, f"xrefs/{bid}/{ch}.json", verses)


def build_arcos(out, chapters):
    """Todas las referencias cruzadas como arcos entre capítulos, para /conexiones (src/lib/conexiones.ts).

    Cada par de versículos cuenta una vez, aunque OpenBible lo tenga en los dos sentidos; los de un mismo capítulo no
    se dibujan. arcos/resumen.json: totales, conexiones de cada capítulo (en orden de Génesis 1 a Apocalipsis 22) y de
    cada par de libros. arcos/{libro}.json: por capítulo, [índice del otro capítulo, conexiones, …] de más a menos.
    """
    index, start = {}, 0
    for b in BOOKS:
        for ch in range(1, chapters[b[0]] + 1):
            index[(b[0], ch)] = start + ch - 1
        start += chapters[b[0]]
    book_of = [i for i, b in enumerate(BOOKS) for _ in range(chapters[b[0]])]
    verse_pairs = set()
    with fetch("xref.txt").open(encoding="utf-8") as f:
        next(f)
        for line in f:
            src, dst, votes = line.rstrip("\n").split("\t")
            if int(votes) <= 0:
                continue
            a = convert_ref(src).split(".")
            b = convert_ref(dst.split("-")[0]).split(".")
            va = (index[(a[0], int(a[1]))], int(a[2]))
            vb = (index[(b[0], int(b[1]))], int(b[2]))
            if va[0] != vb[0]:
                verse_pairs.add((min(va, vb), max(va, vb)))
    pairs = defaultdict(int)
    for va, vb in verse_pairs:
        pairs[(va[0], vb[0])] += 1
    per_chapter = defaultdict(list)
    totals = [0] * start
    books = [[0] * len(BOOKS) for _ in BOOKS]
    for (a, b), n in pairs.items():
        per_chapter[a].append((n, b))
        per_chapter[b].append((n, a))
        totals[a] += n
        totals[b] += n
        books[book_of[a]][book_of[b]] += n
        books[book_of[b]][book_of[a]] += n
    for b in BOOKS:
        first = index[(b[0], 1)]
        rows = []
        for i in range(first, first + chapters[b[0]]):
            row = []
            for n, other in sorted(per_chapter[i], key=lambda t: (-t[0], t[1])):
                row += [other, n]
            rows.append(row)
        write(out, f"arcos/{b[0]}.json", rows)
    write(out, "arcos/resumen.json", {"versiculos": len(verse_pairs), "pares": len(pairs), "capitulos": totals,
                                      "libros": books})
    print(f"Arcos: {len(verse_pairs)} conexiones entre {len(pairs)} pares de capítulos")


def remember_lemma(meta, strong, lemma, meaning, form, translit):
    """Lema y significado de cada Strong; la transliteración, de una aparición escrita igual que el lema."""
    known = meta.get(strong)
    if not known:
        meta[strong] = known = (lemma, meaning, "")
    if not known[2] and translit and FORM_PUNCT.sub("", form) == lemma:
        meta[strong] = (known[0] or lemma, known[1] or meaning, translit)


def build_interlinear(out):
    by_chapter = defaultdict(lambda: defaultdict(list))
    paragraph_ends = defaultdict(set)
    concordance = defaultdict(list)
    meta = {}
    variants = defaultdict(dict)
    for name in ("tagnt1.txt", "tagnt2.txt"):
        with fetch(name).open(encoding="utf-8-sig") as f:
            for line in f:
                cols = line.rstrip("\n").split("\t")
                m = TAGNT_REF.match(cols[0])
                if not m:
                    continue
                book, ch, v, kch, kv, kind = m.groups()
                if kch:
                    ch, v = kch, kv
                greek, _, translit = cols[1].partition(" (")
                # Solo palabras del texto tradicional (K/k): la RV1909 se tradujo del Textus Receptus. Las que solo
                # tiene el texto crítico (N mayúscula, sin K: cambian la traducción) se guardan aparte como variantes.
                if "K" not in kind.upper():
                    if "N" in kind:
                        verse = variants[(STEP_TO_ID[book], ch)].setdefault(v, {"tr": [], "na": []})
                        after = len(by_chapter[(STEP_TO_ID[book], ch)][v]) - 1
                        gloss = fix_gloss(cols[8].strip(), cols[3].partition("=")[0].strip())
                        verse["na"].append([greek.replace("¶", "").strip(), translit.rstrip(")").strip(), gloss, after])
                    continue
                if "K" in kind and "N" not in kind.upper():
                    # Palabra del texto tradicional que el texto crítico (Nestle-Aland) no tiene
                    verse = variants[(STEP_TO_ID[book], ch)].setdefault(v, {"tr": [], "na": []})
                    verse["tr"].append(len(by_chapter[(STEP_TO_ID[book], ch)][v]))
                # ¶ marca el final de un párrafo en el griego: lo usamos para dividir el texto en párrafos
                if "¶" in greek:
                    paragraph_ends[(STEP_TO_ID[book], ch)].add(int(v))
                    greek = greek.replace("¶", "")
                strong, _, morph = cols[3].partition("=")
                lemma, _, lemma_gloss = cols[4].partition("=")
                gloss = fix_gloss(cols[8].strip(), strong.strip())
                concordance[strong.strip()].append([f"{STEP_TO_ID[book]}.{ch}.{v}", greek.strip(), gloss])
                remember_lemma(meta, strong.strip(), lemma.strip(), lemma_gloss.strip(), greek.strip(), translit.rstrip(")").strip())
                by_chapter[(STEP_TO_ID[book], ch)][v].append([
                    greek.strip(),
                    translit.rstrip(")").strip(),
                    gloss,
                    cols[2].strip(),
                    lemma.strip(),
                    lemma_gloss.strip(),
                    strong.strip(),
                    morph.strip(),
                ])
    for (bid, ch), verses in by_chapter.items():
        write(out, f"interlinear/{bid}/{ch}.json", verses)
    for (bid, ch), ends in paragraph_ends.items():
        write(out, f"paragraphs/{bid}/{ch}.json", sorted(ends))
    # La concordancia la usan la pantalla /concordancia y «¿Por qué esta palabra?»
    write_concordance(out, concordance, meta, "G")
    # Diferencias entre manuscritos, para «¿Por qué difieren las versiones?» (src/lib/diferencias.ts):
    # {versículo: {"tr": [posiciones en el interlineal solo del texto tradicional],
    #              "na": [[griego, transliteración, glosa, posición tras la que va], …] solo del texto crítico}}
    for (bid, ch), verses in variants.items():
        write(out, f"variantes/{bid}/{ch}.json", verses)


# "Gen.1.1#01=L" o "Psa.3.1(3.2)#01=Q(K)": referencia de las Biblias españolas e inglesas (la de la RV1909),
# con la hebrea entre paréntesis cuando es distinta. Los títulos de los salmos son el versículo 0.
TAHOT_REF = re.compile(r"^(\w+)\.(\d+)\.(\d+)(?:\(\d+\.\d+\))?#\d+=(\S+)$")
# Acentos de cantilación y signos de lectura: se quitan para que el hebreo se lea limpio (quedan consonantes y vocales)
CANTILLATION = re.compile("[\u0591-\u05AF\u05BD\u05C0\u05C3\u05C6]")
ROOT_TAG = re.compile(r"\{(H\d+[A-Za-z]?)=([^=]*)=([^}]*)\}")


def hebrew_word(s):
    return CANTILLATION.sub("", s.replace("/", "").replace("\\", "")).replace(" ", "").strip()


def lemma_meaning(gloss):
    """'=: country;_planet»land:2_country;_planet' -> 'country; planet'; 'God»LORD@Gen.1.1-Heb' -> 'God'."""
    gloss = gloss.split("»")[0].split("@")[0].lstrip(": ").replace("_", " ")
    return gloss.strip()


def spanish_glosses():
    with gzip.open(ROOT / "hebreo" / "glosas.tsv.gz", "rt", encoding="utf-8") as f:
        return dict(line.rstrip("\n").split("\t", 1) for line in f if "\t" in line)


def hebrew_gloss(english, glosses):
    """La glosa española de la palabra; cada «and/» inicial (la conjunción וְ) se vuelve «y»."""
    english = english.strip()
    ands = 0
    while english.startswith("and/ "):
        english, ands = english[5:], ands + 1
    return ("y " * ands + glosses.get(english, "")).strip()


def build_hebrew(out):
    """Interlineal del AT a partir del TAHOT: texto masorético (Leningrado, con el qeré), como la RV1909."""
    glosses = spanish_glosses()
    by_chapter = defaultdict(lambda: defaultdict(list))
    paragraph_ends = defaultdict(set)
    concordance = defaultdict(list)
    meta = {}
    missing = set()
    for i in range(1, 5):
        with fetch(f"tahot{i}.txt").open(encoding="utf-8-sig") as f:
            for line in f:
                cols = line.rstrip("\n").split("\t")
                m = TAHOT_REF.match(cols[0])
                if not m:
                    continue
                book, ch, v, kind = m.groups()
                # L: Leningrado; Q: el qeré, que siguen la RV1909 y la KJV; R: texto restaurado (Jos 21:36-37).
                # Se omiten K (el ketiv, ya sustituido por el qeré) y X (palabras de la Septuaginta).
                if kind[0] not in "LQR":
                    continue
                bid = STEP_TO_ID[book]
                v = int(v) or 1  # La RV1909 incluye el título del salmo en el versículo 1
                if re.search(r"H901[78]", cols[4]):
                    paragraph_ends[(bid, ch)].add(v)  # פ y ס (H9017, H9018): fin de párrafo abierto o cerrado
                hebrew = hebrew_word(cols[1].split("\\ ")[0])
                if not hebrew:
                    continue
                root = ROOT_TAG.search(cols[11]) if len(cols) > 11 else None
                strong = root.group(1) if root else re.sub(r"[{}]", "", cols[4].split("/")[0]).split("\\")[0]
                lemma = CANTILLATION.sub("", root.group(2)) if root else ""
                meaning = lemma_meaning(root.group(3)) if root else ""
                english = cols[3].strip()
                gloss = hebrew_gloss(english, glosses)
                if not gloss:
                    missing.add(english)
                translit = cols[2].replace("/", "").replace(".", "").replace("\\", "").lower()
                concordance[strong].append([f"{bid}.{ch}.{v}", hebrew, gloss])
                remember_lemma(meta, strong, lemma, meaning, hebrew, translit)
                by_chapter[(bid, ch)][str(v)].append([
                    hebrew, translit, gloss, english.replace("/ ", " ").replace("/", ""),
                    lemma, meaning, strong, cols[5].strip(),
                ])
    if missing:
        print(f"Aviso: {len(missing)} glosas hebreas sin traducir, p. ej. {sorted(missing)[:5]}")
    for (bid, ch), verses in by_chapter.items():
        write(out, f"interlinear/{bid}/{ch}.json", verses)
    for (bid, ch), ends in paragraph_ends.items():
        write(out, f"paragraphs/{bid}/{ch}.json", sorted(ends))
    write_concordance(out, concordance, meta, "H")


# Palabras de «La historia de una palabra»: el catálogo es el de la app (src/lib/palabras.ts)
PALABRAS = ROOT.parent / "src" / "lib" / "palabras.json"
LEXICON_CHARS = 1800
HTML_TAG = re.compile(r"<[^>]+>")


def lexicon_text(raw):
    """La definición del léxico sin HTML: <br> y <BR /> son saltos de línea; las referencias quedan como texto."""
    text = re.sub(r"<br\s*/?>", "\n", raw, flags=re.I).replace("__", "")
    text = HTML_TAG.sub("", text)
    lines = [re.sub(r"\s+", " ", l).strip() for l in text.split("\n")]
    text = "\n".join(l for l in lines if l).strip(": \n")
    if len(text) > LEXICON_CHARS:
        text = text[:LEXICON_CHARS].rsplit(" ", 1)[0] + "…"
    return text


def canon(s):
    """La clave de una transliteración; la misma que canon() de src/lib/originales.ts (no cambiar una sin la otra)."""
    s = re.sub("[\u0300-\u036f]", "", unicodedata.normalize("NFD", s.lower()))
    s = re.sub("[^a-z]", "", s)
    for a, b in (("ch", "j"), ("kh", "j"), ("ph", "f"), ("sh", "s"), ("tz", "ts"), ("qu", "k"), ("c", "k"),
                 ("gg", "ng"), ("gk", "nk"), ("y", "u"), ("w", "v"), ("v", "b"), ("h", "")):
        s = s.replace(a, b)
    return re.sub(r"(.)\1+", r"\1", s)


def build_originales(out):
    """Índice de respaldo para tocar una palabra griega o hebrea escrita en un texto («*jésed*», «*járis*») cuando no
    está en los versículos que el texto cita: clave de la transliteración → los Strong más frecuentes con esa forma.
    Partido por la primera letra (originales/<letra>.json) para que el teléfono pida solo un trozo."""
    counts = defaultdict(lambda: defaultdict(int))
    for f in (out / "interlinear").glob("*/*.json"):
        for words in json.loads(f.read_text(encoding="utf-8")).values():
            for w in words:
                k = canon(w[1])
                if len(k) >= 3:
                    counts[k][w[6]] += 1
    shards = defaultdict(dict)
    for k, by in counts.items():
        shards[k[0]][k] = [s for s, _ in sorted(by.items(), key=lambda x: -x[1])[:2]]
    for letter, data in shards.items():
        write(out, f"originales/{letter}.json", data)


def build_palabras(out):
    """palabras/<id>.json con la entrada del léxico de cada número de Strong, que lee la IA del relato, y
    palabras/index.json con cuántas veces aparece cada palabra (total, AT, NT) para las tarjetas de la app."""
    wanted = {s for tema in json.loads(PALABRAS.read_text(encoding="utf-8")) for p in tema["palabras"] for s in p["strongs"]}
    lexicon = {}
    for name in ("tbesh.txt", "tbesg.txt"):
        with fetch(name).open(encoding="utf-8-sig") as f:
            for line in f:
                cols = line.rstrip("\n").split("\t")
                if len(cols) < 8:
                    continue
                strong = cols[1].split(" ")[0]
                if strong in wanted and strong not in lexicon:
                    lexicon[strong] = {"strong": strong, "lema": cols[3].strip(), "glosa": cols[6].strip(),
                                       "definicion": lexicon_text(cols[7])}
    index = {}
    for tema in json.loads(PALABRAS.read_text(encoding="utf-8")):
        for p in tema["palabras"]:
            total = ot = 0
            for s in p["strongs"]:
                path = out / "concordance" / f"{s}.json"
                if not path.exists():
                    print(f"Aviso: la palabra {p['id']} pide {s}, que no está en la concordancia")
                    continue
                for ref, _, _ in json.loads(path.read_text(encoding="utf-8"))["uses"]:
                    total += 1
                    ot += ref.split(".")[0] in OT
            missing = [s for s in p["strongs"] if s not in lexicon]
            if missing:
                print(f"Aviso: sin entrada de léxico para {missing}")
            index[p["id"]] = [total, ot, total - ot]
            write(out, f"palabras/{p['id']}.json", {"lexico": [lexicon[s] for s in p["strongs"] if s in lexicon]})
    write(out, "palabras/index.json", index)


VERSIONS = [
    {"id": "rv1909", "name": "Reina-Valera 1909", "abbr": "RV1909", "credit": "Reina-Valera 1909 · dominio público"},
    {"id": "rv1865", "name": "Reina-Valera 1865", "abbr": "RV1865", "credit": "Reina-Valera 1865 · dominio público"},
    {"id": "rvg", "name": "Reina Valera Gómez", "abbr": "RVG",
     "credit": "Reina Valera Gómez · © 2004, 2010 Dr. Humberto Gómez Caballero · distribución libre (eBible.org)"},
    {"id": "bes", "name": "La Biblia en Español Sencillo", "abbr": "BES",
     "credit": "La Biblia en Español Sencillo · AudioBiblia.org, Irma Flores · dominio público"},
    {"id": "pdt", "name": "Palabra de Dios para ti", "abbr": "PDT",
     "credit": "Palabra de Dios para ti · © 2020 Asociación Bíblica Latinoamericana · CC BY 4.0"},
    {"id": "blm", "name": "Santa Biblia libre para el mundo", "abbr": "BLM",
     "credit": "Santa Biblia libre para el mundo · dominio público"},
    # Otros idiomas (su idioma está en src/lib/idiomas.ts)
    {"id": "bsb", "name": "Berean Standard Bible", "abbr": "BSB", "credit": "Berean Standard Bible · dominio público"},
    {"id": "kjv", "name": "King James Version", "abbr": "KJV", "credit": "King James Version (1769) · dominio público"},
    {"id": "web", "name": "World English Bible", "abbr": "WEB", "credit": "World English Bible · dominio público"},
    {"id": "blivre", "name": "Bíblia Livre", "abbr": "BLV",
     "credit": "Bíblia Livre · © 2018 Diego Santos, Mario Sérgio e Marco Teles · distribución libre (eBible.org)"},
    {"id": "lsg", "name": "Louis Segond 1910", "abbr": "LSG", "credit": "Louis Segond 1910 · dominio público"},
    {"id": "lut", "name": "Lutherbibel 1912", "abbr": "LUT", "credit": "Lutherbibel 1912 · dominio público"},
    {"id": "riv", "name": "Riveduta 1927 (Luzzi)", "abbr": "RIV", "credit": "Riveduta 1927, Giovanni Luzzi · dominio público"},
]


# Erratas evidentes del texto publicado: (versión, libro, capítulo, versículo) → (texto equivocado, corrección).
# Solo errores claros, no cambios de traducción (la PDT es CC BY 4.0, que permite adaptarla).
ERRATAS = {
    ("pdt", "2sa", "13", 1): ("tenía una hija muy hermosa", "tenía una hermana muy hermosa"),  # Tamar era su hermana (13:4, 13:20)
}


def build_versions(out):
    """Versiones modernas guardadas por pipeline/fetch_versions.py."""
    for v in VERSIONS[1:]:
        with gzip.open(ROOT / "versions" / f"{v['id']}.json.gz", "rt", encoding="utf-8") as f:
            bible = json.load(f)
        for (vid, bid, ch, n), (mal, bien) in ERRATAS.items():
            if vid == v["id"]:
                for verso in bible[bid][ch]:
                    if verso[0] == n:
                        verso[1] = verso[1].replace(mal, bien)
        for bid, chapters in bible.items():
            for ch, verses in chapters.items():
                write(out, f"text/{v['id']}/{bid}/{ch}.json", verses)
    write(out, "versions.json", VERSIONS)


# Lugares que no se dibujan en el mapa: partes del templo, puertas de Jerusalén, salas…
SKIP_TYPES = {"special", "gate", "structure", "room", "hall", "altar", "district in settlement", "people group"}
# Puntos cardinales y descripciones que OpenBible cataloga como regiones
SKIP_PLACES = {"East", "North", "South 1", "South 2", "South 3", "West", "Angle", "Second Quarter"}
# Nombres en español para lugares que la RV1909 nombra con una descripción y no con un nombre propio
PLACE_NAMES = {
    "Great Sea": "Mar Grande (Mediterráneo)", "Salt Sea": "Mar Salado (mar Muerto)", "Red Sea 1": "Mar Bermejo (mar Rojo)",
    "Red Sea 2": "Mar Bermejo", "Red Sea 3": "Mar Bermejo", "Sea of Galilee": "Mar de Galilea",
    "Mount of Olives": "Monte de las Olivas", "Lebanon": "Líbano", "Negeb": "Neguev (el Mediodía)",
    "Shephelah": "La Sefela", "Wilderness of Sinai": "Desierto de Sinaí", "Valley of Hinnom": "Valle de Hinnom",
    "Valley of Rephaim": "Valle de Rephaim", "Valley of Achor": "Valle de Achôr", "Valley of Jezreel": "Valle de Jezreel",
    "Valley of Salt": "Valle de la Sal", "Valley of Elah": "Valle de Ela", "Beyond the River": "Al otro lado del río",
    "Ramoth-gilead": "Ramoth de Galaad", "Jordan": "Jordán", "Jordan Valley": "Llanura del Jordán",
    "Mount Sinai": "Monte Sinaí", "Mount Zion": "Monte de Sión", "Mount Carmel": "Monte Carmelo",
    "Mount Hermon": "Monte Hermón", "Euphrates": "Éufrates", "Tigris": "Tigris", "Nile": "Nilo",
    "Babylon 1": "Babilonia", "Babylonia": "Babilonia", "Bethlehem 1": "Belén (Beth-lehem)",
    "Carchemish": "Carchêmis", "Upper Pool": "Estanque de arriba", "City of David": "Ciudad de David",
    "Chaldea": "Caldea", "Philistia": "Filistea", "Arabah": "El Arabá (la llanura)", "Alexandria": "Alejandría",
}


def phonetic(s):
    """Forma aproximada de un nombre para comparar el inglés de OpenBible con la RV1909 (Ephesus ≈ Efeso)."""
    s = "".join(c for c in unicodedata.normalize("NFD", s.lower()) if unicodedata.category(c) != "Mn")
    for a, b in [("ph", "f"), ("th", "t"), ("ch", "c"), ("sh", "s"), ("qu", "c"), ("k", "c"), ("z", "s"),
                 ("y", "i"), ("j", "i"), ("h", "")]:
        s = s.replace(a, b)
    s = re.sub(r"(.)\1", r"\1", s)
    return re.sub(r"(us|um|ians|ian|ites|ite|ia|a|o|e)$", "", s)


PROPER = re.compile(r"[A-ZÁÉÍÓÚÑ][a-záéíóúñüâêîôû]+(?:-[a-záéíóúñüâêîôûA-ZÁÉÍÓÚÑ]+)*")


def spanish_name(place, refs, text):
    """El nombre propio de la RV1909 que más se parece al inglés en los versículos donde aparece el lugar."""
    if place["friendly_id"] in PLACE_NAMES:
        return PLACE_NAMES[place["friendly_id"]]
    english = [phonetic(n) for n in (place.get("translation_name_counts") or {place["friendly_id"]: 1})]
    score = defaultdict(float)
    for ref in refs[:40]:
        best = {}
        for word in PROPER.findall(text.get(ref, "")):
            r = max(difflib.SequenceMatcher(None, phonetic(word), e).ratio() for e in english)
            if r >= 0.7:
                best[word] = max(best.get(word, 0), r)
        for word, r in best.items():
            score[word] += r
    if score:
        return max(score, key=score.get)
    return re.sub(r" \d+$", "", place["friendly_id"])  # sin equivalente claro: el nombre de OpenBible


# Licencias libres de las fotos de Wikimedia Commons que cataloga OpenBible ("copyright" y "sentinel" no lo son)
FREE_PHOTO = re.compile(r"^(PD|CC-Zero|CC-PD|CC-BY)")


def place_photos():
    """Foto libre de cada lugar antiguo, la que OpenBible elige como miniatura: {id del lugar: foto}."""
    images = {}
    with fetch("image.jsonl").open(encoding="utf-8") as f:
        for line in f:
            img = json.loads(line)
            if FREE_PHOTO.match(img.get("license", "")) and img.get("thumbnail_url_pattern"):
                images[img["id"]] = img
    return images


def photo_for(place, images):
    thumb = (place.get("media") or {}).get("thumbnail") or {}
    img = images.get(thumb.get("image_id"))
    if not img:
        return None
    w, h = img["width"], img["height"]
    # Miniatura en un ancho que Wikimedia sirve (ver imagenes.py); las fotos pequeñas, el archivo original.
    width = min(THUMB, w)
    return {
        "img": standard_thumb(img["thumbnail_url_pattern"].replace("####", str(width))) if w > THUMB else img["file_url"],
        "w": width, "h": round(h * width / w), "page": img["url"],
        "author": re.sub(r"<[^>]+>", "", img.get("credit") or img.get("author") or "")[:120] or None,
        "license": img["license"].replace("CC-Zero", "CC0").replace("-", " ").replace("CC BY SA", "CC BY-SA"),
    }


def build_places(out, text):
    """Lugares de cada capítulo con su ubicación más probable y las alternativas que proponen los especialistas.

    Devuelve también, por capítulo, los lugares que tienen foto libre, para el estudio del capítulo."""
    by_chapter = defaultdict(dict)
    images = place_photos()
    photos = {}
    with fetch("ancient.jsonl").open(encoding="utf-8") as f:
        for line in f:
            place = json.loads(line)
            if set(place["types"]) & SKIP_TYPES or place["friendly_id"] in SKIP_PLACES:
                continue
            refs = []
            for v in place.get("verses", []):
                book, ch, n = v["osis"].split(".")
                refs.append((XREF_TO_ID[book], int(ch), int(n)))
            # Identificaciones ordenadas por la confianza actual de los especialistas (0-1000)
            options = []
            for ident in place["identifications"]:
                score = ident["score"]["time_total"]
                res = next((r for r in ident.get("resolutions", []) if r.get("lonlat")), None)
                if res and score >= 150 and len(options) < 3:
                    lon, lat = map(float, res["lonlat"].split(","))
                    options.append({"lon": round(lon, 4), "lat": round(lat, 4), "conf": score})
            if not refs or not options:
                continue
            name = spanish_name(place, refs, text)
            photo = photo_for(place, images)
            if photo:
                photos[place["id"]] = photo
            for bid, ch, n in refs:
                entry = by_chapter[(bid, ch)].setdefault(place["id"], {
                    "id": place["id"], "name": name, "en": place["friendly_id"], "type": place["types"][0],
                    **options[0], "alt": options[1:], "verses": [],
                })
                if n not in entry["verses"]:
                    entry["verses"].append(n)
    for (bid, ch), places in by_chapter.items():
        write(out, f"places/{bid}/{ch}.json", sorted(places.values(), key=lambda p: (min(p["verses"]), p["name"])))
    shutil.copy(ROOT / "geo" / "basemap.json", out / "basemap.json")
    with_photo = {}
    for key, places in by_chapter.items():
        found = sorted((p for p in places.values() if p["id"] in photos), key=lambda p: (min(p["verses"]), p["name"]))
        with_photo[key] = [{
            "id": p["id"], "kind": "lugar", "title": p["name"], "verses": p["verses"],
            "caption": f"Foto actual de la zona donde se ubica {p['name']}, según la identificación más probable "
                       "de OpenBible.info.",
            **photos[p["id"]],
        } for p in found[:MAX_PLACE_PHOTOS]]
    return with_photo


def build_context(out, place_pictures):
    """Para el estudio de cada capítulo: medidas antiguas con su equivalencia y objetos, lugares o mapas con imagen."""
    images = resolve_images(CACHE / "imagenes.json")
    src = json.loads(fetch("rv1909.json").read_text(encoding="utf-8"))
    count = 0
    for meta, book in zip(BOOKS, src["books"]):
        bid = meta[0]
        for ch in book["chapters"]:
            verses = [(v["verse"], v["text"]) for v in ch["verses"]]
            measures = chapter_measures(bid, ch["chapter"], verses)
            pictures = [
                {"id": o["id"], "kind": o.get("kind", "objeto"), "title": o["title"], "caption": o["caption"],
                 "verses": hits, **images[o["id"]]}
                for o, hits in chapter_objects(bid, ch["chapter"], verses) if o["id"] in images
            ]
            # Primero objetos, luego lugares y al final los mapas
            maps = [p for p in pictures if p["kind"] == "mapa"]
            pictures = [p for p in pictures if p["kind"] != "mapa"] + place_pictures.get((bid, ch["chapter"]), []) + maps
            if measures or pictures:
                write(out, f"contexto/{bid}/{ch['chapter']}.json", {"medidas": measures, "imagenes": pictures})
                count += 1
    print(f"Capítulos con medidas o imágenes: {count}")


def main():
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT.parent / "public" / "data"
    chapters, text = build_text(out)
    build_xrefs(out)
    build_arcos(out, chapters)
    build_interlinear(out)
    build_hebrew(out)
    build_originales(out)
    build_palabras(out)
    build_versions(out)
    place_pictures = build_places(out, text)
    build_context(out, place_pictures)
    books = [
        {"id": b[0], "name": b[1], "abbr": b[2], "chapters": chapters[b[0]],
         "testament": "AT" if b[0] in OT else "NT", "interlinear": True, "ewSlug": b[5]}
        for b in BOOKS
    ]
    write(out, "books.json", books)
    build_downloads(out, books)
    copy_guiones(out)
    print(f"Listo: {out}")


def copy_guiones(out):
    """Los guiones del pódcast (pipeline/guiones_podcast.ts) y los estudios (pipeline/estudios.ts) escritos de
    antemano: la app los sirve sin la IA."""
    for carpeta in ("guiones", "estudios"):
        src = ROOT / carpeta
        if src.is_dir():
            shutil.copytree(src, out / carpeta, dirs_exist_ok=True)


def build_downloads(out, books):
    """Tamaño de cada libro por recurso, para la pantalla de descargas sin conexión (src/lib/descargas.ts).

    {"text/rv1909": {"gen": [bytes]}, "paragraphs": {"gen": [bytes, [1, 3, …]]}}: la lista de capítulos
    solo aparece cuando al libro le faltan archivos, para no pedirlos y recibir 404.
    """
    resources = [f"text/{v['id']}" for v in VERSIONS] + ["interlinear", "variantes", "paragraphs", "xrefs"]
    sizes = {}
    for res in resources:
        sizes[res] = {}
        for b in books:
            folder = out / res / b["id"]
            files = {int(f.stem): f.stat().st_size for f in folder.glob("*.json")} if folder.is_dir() else {}
            if not files:
                continue
            entry = [sum(files.values())]
            if len(files) < b["chapters"]:
                entry.append(sorted(files))
            sizes[res][b["id"]] = entry
    write(out, "descargas.json", sizes)


if __name__ == "__main__":
    main()
    import genealogias  # módulo aparte: Theographic (CC BY-SA 4.0)
    genealogias.main()
    import fichas  # personas y lugares de STEPBible TIPNR (CC BY 4.0), junto con las genealogías y los mapas
    fichas.main()
    import descubrir  # cifras y edades de toda la Biblia para «Descubrir», comprobadas contra el texto
    descubrir.main()
    sys.path.insert(0, str(ROOT / "acuarelas"))
    import indice as acuarelas  # plantas, animales, objetos, monedas y el templo en acuarela, para los estudios
    acuarelas.main(Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT.parent / "public" / "data")
