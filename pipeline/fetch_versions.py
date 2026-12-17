"""Descarga versiones modernas libres y las guarda comprimidas en pipeline/versions/ (se suben al repositorio
para que la compilación no dependa de miles de descargas).

Uso: python3 pipeline/fetch_versions.py [bes pdt blm rvg rv1865]  (sin argumentos, todas)

Fuente: wldeh/bible-api (textos de eBible.org con la numeración de cada versión). Solo trae el primer párrafo de cada
versículo: lo que falta se completa con el corpus de BibleNLP (mismo texto, un versículo por línea).
- bes: La Biblia en Español Sencillo, AudioBiblia.org / Irma Flores. Dominio público. (El USFM actual de eBible.org
  es ya otra traducción, por eso no se usa.)

Fuente: archivos USFM de eBible.org (ebible.org no se puede abrir desde todos los entornos; la acción de GitHub
«Versiones de la Biblia» corre este script y sube el resultado).
- blm: Santa Biblia libre para el mundo. Dominio público.
- rvg: Reina Valera Gómez, © 2004, 2010 Dr. Humberto Gómez Caballero. eBible.org la publica como redistribuible.
- pdt: Palabra de Dios para ti, © 2020 Asociación Bíblica Latinoamericana. CC BY 4.0. Antes venía de wldeh/bible-api,
  pero allí cada versículo traía solo su primer párrafo: se perdían las líneas de poesía y las citas que siguen a
  «dijo:» (Mt 22:21, 22:37…), unos 5.000 versículos cortados. El USFM trae el versículo entero y sin notas al pie.

Fuente: scrollmapper/bible_databases (módulos de CrossWire, ya con la numeración de la RV).
- rv1865: Reina-Valera 1865 con arreglos ortográficos. Dominio público.

Otros idiomas, de los USFM de eBible.org (solo los 66 libros):
- bsb: Berean Standard Bible (inglés), dominio público desde 2023.
- kjv: King James Version 1769 (inglés), dominio público.
- web: World English Bible (inglés), dominio público.
- blivre: Bíblia Livre (portugués, revisión de la Almeida), © 2018 Diego Santos, Mario Sérgio y Marco Teles,
  redistribuible.
- lsg: Louis Segond 1910 (francés), dominio público.
- lut: Lutherbibel 1912 (alemán), dominio público.
- riv: Riveduta 1927 de Giovanni Luzzi (italiano), dominio público.

No se incluye la Versión Biblia Libre (de Jonathan Gallagher, adventista): la app evita esas fuentes.
"""

import gzip
import io
import json
import re
import sys
import urllib.parse
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from books import BOOKS

ROOT = Path(__file__).resolve().parent
API = "https://raw.githubusercontent.com/wldeh/bible-api/main/bibles/{src}/books/{book}/chapters/{ch}.json"
VERSIONS = {"bes": "es-bes"}
# Corpus de BibleNLP (mismo texto de eBible.org, un versículo por línea) para comprobar que ningún versículo quedó
# cortado. Usa la numeración hebrea, así que solo se comparan los versículos que empiezan igual.
EBIBLE = "https://raw.githubusercontent.com/BibleNLP/ebible/main/"
CHECK_CORPUS = {"pdt": "corpus/spa-spapddpt.txt", "bes": "corpus/spa-spabes.txt"}
ALT_NAMES = {"nam": ["nahum"]}  # nombres de carpeta que en alguna versión no siguen la regla general
USFM = "https://ebible.org/Scriptures/{id}_usfm.zip"
USFM_VERSIONS = {
    "blm": "spablm", "rvg": "sparvg", "pdt": "spapddpt",
    # Otros idiomas (todas de dominio público salvo la Bíblia Livre, redistribuible), sin los deuterocanónicos
    "bsb": "engbsb", "kjv": "eng-kjv2006", "web": "engwebp",
    "blivre": "porbr2018", "lsg": "fraLSG", "lut": "deu1912", "riv": "ita1927",
}
# Versiones que numeran como las francesas: se pasan a la numeración de la RV1909 (to_rv_numbering)
RENUMBER = {"lsg"}
SCROLLMAPPER = "https://raw.githubusercontent.com/scrollmapper/bible_databases/master/formats/json/{name}.json"
SCROLLMAPPER_VERSIONS = {"rv1865": "SpaRV1865"}
# Códigos USFM de los 66 libros, en el orden de BOOKS
USFM_CODES = (
    "GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN "
    "HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI "
    "2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV"
).split()
# Líneas que no son texto bíblico: títulos, encabezados de sección, introducciones, referencias…
SKIP_LINE = re.compile(r"^\\(id|ide|h|toc\d|mt\d?|imt\d?|is\d?|ip|ipr|io\d?|iot|ie|rem|sts|usfm|s\d?|ms\d?|mr|sr|r|sp|cl|cd)\b")


def chapters():
    src = json.loads((ROOT / ".cache" / "rv1909.json").read_text(encoding="utf-8"))
    return {b[0]: len(book["chapters"]) for b, book in zip(BOOKS, src["books"])}


def fetch_chapter(src, book, ch):
    names = [book[1].lower().replace(" ", ""), *ALT_NAMES.get(book[0], [])]
    for attempt in range(3 * len(names)):
        url = API.format(src=src, book=urllib.parse.quote(names[attempt % len(names)]), ch=ch)
        try:
            with urllib.request.urlopen(url, timeout=30) as res:
                data = json.load(res)["data"]
            break
        except Exception as e:  # noqa: BLE001
            err = e
    else:
        print(f"  falta {src} {book[0]} {ch}: {err}")
        return book[0], ch, []
    verses, seen = [], set()
    for v in data:
        # Algunas versiones unen versículos ("9-20"): se guarda el primero y la etiqueta completa
        label = v["verse"].strip()
        n = int(re.match(r"\d+", label).group())
        text = " ".join(v["text"].split())
        if n in seen or not text:
            continue
        seen.add(n)
        verses.append([n, text] if label == str(n) else [n, text, label])
    return book[0], ch, sorted(verses)


def corpus(rel):
    lines = lambda path: urllib.request.urlopen(EBIBLE + path, timeout=120).read().decode("utf-8").split("\n")
    return dict(zip(lines("metadata/vref.txt"), lines(rel)))


def usfm_text(raw):
    """Texto de un fragmento USFM sin notas, referencias ni marcas."""
    raw = re.sub(r"\\(f|fe|x|ef|ex)\s.*?\\\1\*", " ", raw, flags=re.S)
    raw = re.sub(r"\\\+?w\s+([^|\\]*)(\|[^\\]*)?\\\+?w\*", r"\1", raw)
    raw = re.sub(r"\\\+?[a-z]+\d*\*?", " ", raw)
    text = " ".join(raw.replace("¶", " ").split())
    text = re.sub(r"\s+([,.;:!?»”’)])", r"\1", text)
    return re.sub(r"([¡¿«“‘(])\s+", r"\1", text)


def parse_usfm(source):
    """{capítulo: [[versículo, texto, etiqueta?], …]} de un libro USFM. El título de un salmo (\\d) va al principio
    del versículo 1, como en la RV1909."""
    chapters, verses, title, ch = {}, None, "", 0
    for line in source.splitlines():
        line = line.strip()
        if not line or SKIP_LINE.match(line):
            continue
        if m := re.match(r"\\c\s+(\d+)", line):
            ch, title = int(m.group(1)), ""
            verses = chapters.setdefault(ch, [])
            continue
        if verses is None:
            continue
        if line.startswith("\\d "):
            title = usfm_text(line[3:])
            continue
        # Una línea puede traer varios versículos y también la continuación del anterior
        parts = re.split(r"\\v\s+(\d+[a-z]?(?:-\d+[a-z]?)?)\s*", line)
        if verses and parts[0].strip():
            verses[-1][1] += " " + usfm_text(parts[0])
        for label, chunk in zip(parts[1::2], parts[2::2]):
            n = int(re.match(r"\d+", label).group())
            text = usfm_text(chunk)
            if n == 1 and title:
                text = f"{title}{'' if title[-1] in '.:;!?' else '.'} {text}"
            verses.append([n, text] if label == str(n) else [n, text, label])
    for vs in chapters.values():
        for v in vs:
            v[1] = " ".join(v[1].split())
    return chapters


def from_usfm(ebible_id):
    # eBible.org rechaza el agente por defecto de Python
    request = urllib.request.Request(USFM.format(id=ebible_id), headers={"User-Agent": "Mozilla/5.0 (biblia-de-estudio)"})
    with urllib.request.urlopen(request, timeout=300) as res:
        archive = zipfile.ZipFile(io.BytesIO(res.read()))
    ids = dict(zip(USFM_CODES, (b[0] for b in BOOKS)))
    bible = {}
    for name in archive.namelist():
        if not name.lower().endswith((".usfm", ".sfm")):
            continue
        source = archive.read(name).decode("utf-8-sig")
        code = re.match(r"\\id\s+(\S+)", source)
        if code and code.group(1) in ids:
            bible[ids[code.group(1)]] = {str(ch): [v for v in vs if v[1]] for ch, vs in parse_usfm(source).items()}
    return bible


def from_scrollmapper(name):
    with urllib.request.urlopen(SCROLLMAPPER.format(name=name), timeout=120) as res:
        src = json.load(res)
    bible = {}
    for meta, book in zip(BOOKS, src["books"]):
        for ch in book["chapters"]:
            verses = [[v["verse"], " ".join(v["text"].split())] for v in ch["verses"] if v["text"].strip()]
            if verses:
                bible.setdefault(meta[0], {})[str(ch["chapter"])] = verses
    return bible


def compare(vid, bible):
    """Avisa de los capítulos cuyo número de versículos no coincide con la RV1909."""
    src = json.loads((ROOT / ".cache" / "rv1909.json").read_text(encoding="utf-8"))
    diffs = []
    for meta, book in zip(BOOKS, src["books"]):
        for ch in book["chapters"]:
            ours = {v[0] for v in bible.get(meta[0], {}).get(str(ch["chapter"]), [])}
            theirs = {v["verse"] for v in ch["verses"]}
            if ours != theirs:
                diffs.append(f"{meta[0]} {ch['chapter']} (faltan {sorted(theirs - ours)[:5]}, sobran {sorted(ours - theirs)[:5]})")
    print(f"{vid}: {len(diffs)} capítulos con otra numeración que la RV1909" + "".join(f"\n  {d}" for d in diffs[:20]))
    if diffs:
        print(f"::notice::{vid}: {len(diffs)} capítulos con otra numeración: " + "; ".join(diffs[:12]))


def to_rv_numbering(bible):
    """Pasa a la numeración de la RV1909 (la de las referencias, el interlineal y las demás versiones) una versión que
    numera como las francesas (Louis Segond): el título de un salmo es su versículo 1 (aquí va al principio del 1, como
    en la RV1909) y algunos capítulos empiezan unos versículos antes o después (Éx 7:26-29 = 8:1-4, Os 2:1-2 =
    1:10-11…). Cada tramo de capítulos seguidos con más y menos versículos que se compensan se junta y se vuelve a
    repartir con los de la RV1909. Los capítulos que parten un versículo en dos (1 S 20, Hch 19…) quedan como están."""
    src = json.loads((ROOT / ".cache" / "rv1909.json").read_text(encoding="utf-8"))
    for meta, book in zip(BOOKS, src["books"]):
        chapters = bible.get(meta[0], {})
        target = {ch["chapter"]: len(ch["verses"]) for ch in book["chapters"]}
        diff = {c: len(chapters.get(str(c), [])) - n for c, n in target.items()}
        if meta[0] == "psa":
            for c, extra in diff.items():
                vs = chapters.get(str(c), [])
                if 0 < extra < len(vs):
                    first = [1, " ".join(v[1] for v in vs[: extra + 1])]
                    chapters[str(c)] = [first] + [[v[0] - extra, *v[1:]] for v in vs[extra + 1 :]]
            continue
        c = 1
        while c <= len(target):
            if not diff[c]:
                c += 1
                continue
            end, total = c, diff[c]
            while total and end + 1 <= len(target) and diff[end + 1]:
                end += 1
                total += diff[end]
            if total:
                c = end + 1
                continue
            flat = [v[1] for k in range(c, end + 1) for v in chapters[str(k)]]
            for k in range(c, end + 1):
                chapters[str(k)], flat = [[n + 1, t] for n, t in enumerate(flat[: target[k]])], flat[target[k] :]
            c = end + 1
    return bible


def save(vid, bible):
    path = ROOT / "versions" / f"{vid}.json.gz"
    # mtime=0: el mismo texto da el mismo archivo, así la acción no sube cambios vacíos
    with open(path, "wb") as raw, gzip.GzipFile(fileobj=raw, mode="wb", mtime=0) as gz:
        gz.write(json.dumps(bible, ensure_ascii=False, separators=(",", ":")).encode("utf-8"))
    total = sum(len(v) for b in bible.values() for v in b.values())
    print(f"{vid}: {total} versículos en {sum(len(b) for b in bible.values())} capítulos → {path}")


def omitted_notes(bible):
    """La PDT deja vacíos entre [[ ]] los versículos que faltan en los manuscritos más antiguos (Mt 17:21, Mr 16:9-20,
    Jn 7:53–8:11…) y lo explica en una nota al pie. Se quita el «[[» suelto y el versículo vacío lleva esa nota."""
    for chapters in bible.values():
        for verses in chapters.values():
            for v in verses:
                if v[1] == "]]":
                    many = len(v) > 2 or (v[0] == 53 and len(verses) == v[0])
                    v[1] = ("[Estos versículos no se hallan" if many else "[Este versículo no se halla") + \
                        " en los manuscritos más antiguos y confiables.]"
                else:
                    v[1] = re.sub(r"\s*\[\[$", "", v[1])
    return bible


def pairs(bible, plain):
    """(etiqueta, versículo, texto del corpus) de cada versículo que el corpus también tiene."""
    codes = list(dict.fromkeys(r.split(" ")[0] for r in plain if r))[:66]
    for (bid, *_), code in zip(BOOKS, codes):
        for ch, verses in bible.get(bid, {}).items():
            for v in verses:
                other = " ".join(plain.get(f"{code} {ch}:{v[0]}", "").split())
                if other:
                    yield f"{bid} {ch}:{v[0]}", v, other


def is_cut(text, other):
    return len(other) > len(text) + 3 and other.startswith(text)


def fill_cut(bible, plain):
    """wldeh/bible-api guarda solo el primer párrafo de cada versículo: se completa con el corpus, que es el mismo
    texto. Así se usa con la BES, cuyo USFM actual en eBible.org es ya otra traducción."""
    fixed = 0
    for _, v, other in pairs(bible, plain):
        if is_cut(v[1], other):
            v[1] = other
            fixed += 1
    return fixed


def check_cut(vid, bible, plain):
    """Cuenta los versículos que el corpus trae más largos que los nuestros (empiezan igual pero siguen)."""
    found = list(pairs(bible, plain))
    same = sum(v[1] == other for _, v, other in found)
    if same < 0.9 * len(found):
        # Si el corpus es otro texto la comparación no sirve
        raise SystemExit(f"{vid}: el corpus de BibleNLP no es el mismo texto ({same} de {len(found)} versículos iguales)")
    cut = [ref for ref, v, other in found if is_cut(v[1], other)]
    print(f"{vid}: {len(cut)} versículos más cortos que en el corpus de BibleNLP" + "".join(f"\n  {c}" for c in cut[:20]))
    if cut:
        print(f"::error::{vid}: {len(cut)} versículos cortados: " + "; ".join(cut[:12]))
    return cut


def main(only):
    counts = chapters()
    (ROOT / "versions").mkdir(exist_ok=True)
    for vid, ebible_id in USFM_VERSIONS.items():
        if not only or vid in only:
            try:
                bible = from_usfm(ebible_id)
            except Exception as e:  # noqa: BLE001
                # «::error::» queda como anotación visible en la acción de GitHub
                print(f"::error::{vid}: no se pudo descargar {USFM.format(id=ebible_id)}: {e!r}")
                raise
            if vid == "pdt":
                omitted_notes(bible)
            if vid in RENUMBER:
                to_rv_numbering(bible)
            compare(vid, bible)
            if vid in CHECK_CORPUS and check_cut(vid, bible, corpus(CHECK_CORPUS[vid])):
                raise SystemExit(f"{vid}: quedan versículos cortados, no se guarda")
            save(vid, bible)
    for vid, name in SCROLLMAPPER_VERSIONS.items():
        if not only or vid in only:
            bible = from_scrollmapper(name)
            compare(vid, bible)
            save(vid, bible)
    for vid, src in VERSIONS.items():
        if only and vid not in only:
            continue
        jobs = [(src, b, ch) for b in BOOKS for ch in range(1, counts[b[0]] + 1)]
        with ThreadPoolExecutor(24) as ex:
            results = list(ex.map(lambda j: fetch_chapter(*j), jobs))
        bible = {}
        for bid, ch, verses in results:
            if verses:
                bible.setdefault(bid, {})[str(ch)] = verses
        if vid in CHECK_CORPUS:
            plain = corpus(CHECK_CORPUS[vid])
            print(f"{vid}: {fill_cut(bible, plain)} versículos completados con el corpus de BibleNLP")
            if check_cut(vid, bible, plain):
                raise SystemExit(f"{vid}: quedan versículos cortados, no se guarda")
        save(vid, bible)


if __name__ == "__main__":
    main(sys.argv[1:])
