"""Qué significa el nombre de cada persona y lugar de las fichas («Elías = Mi Dios es Jehová»).

Fuentes, en este orden:
1. El léxico breve de STEPBible para el hebreo (TBESH, Tyndale House, CC BY 4.0), que ya usa la app: en las entradas de
   nombres propios trae el significado de Brown-Driver-Briggs («§ Elijah = "my God is Jehovah" or "Yah(u) is God"»).
2. Los nombres del Nuevo Testamento que vienen del hebreo (Ἰησοῦς, Ἰωάννης) toman el significado de su nombre hebreo:
   el enlace sale de TBESG («the Greek of H0452G») o del diccionario griego de Strong (dominio público, «of Hebrew
   origin (H3091)», «the same as G2384»).
3. Si no hay nada de lo anterior (Pedro, Esteban, muchos lugares), el diccionario de nombres de Hitchcock (1869, dominio
   público), por el nombre inglés.

Los significados vienen en inglés y se muestran en español con la tabla pipeline/traducciones/nombres.tsv (inglés →
español), traducida a mano en sesiones de Claude. Un significado sin traducción no se muestra (la app nunca enseña el
inglés).

Uso:
  python3 pipeline/nombres.py faltan > faltan.txt     # significados en inglés que aún no tienen traducción
  python3 pipeline/nombres.py estado
"""

import json
import re
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CACHE = ROOT / ".cache"
TABLA = ROOT / "traducciones" / "nombres.tsv"

STRONG_GRIEGO = ("https://raw.githubusercontent.com/openscriptures/strongs/"
                 "0acd2f251c2d35ff8db2dece4e0593979d3ac223/greek/strongs-greek-dictionary.js")
STRONG_GRIEGO_RESPALDO = "https://raw.githubusercontent.com/openscriptures/strongs/master/greek/strongs-greek-dictionary.js"
HITCHCOCK = ("https://raw.githubusercontent.com/neuu-org/bible-dictionary-dataset/"
             "b8e82aa7ca847f4d97fb432cd965e398a111333c/data/02_sources/hitchcock/{}.json")

COMILLAS = re.compile(r'"([^"]+)"')
# «§ Elijah or Eliah = "my God is Jehovah" or "Yah(u) is God"» (a veces sin §: «Jehovah = "the existing One"»)
SIGNIFICADO = re.compile(r'(?:§\s*|^\s*)[^=<"]{1,60}?=\s*((?:"[^"]+"\s*(?:or|,|and)?\s*)+)')


def _fetch(nombre, url, respaldo=None):
    path = CACHE / nombre
    if not path.exists():
        CACHE.mkdir(exist_ok=True)
        print(f"Descargando {nombre}…", file=sys.stderr)
        try:
            data = urllib.request.urlopen(url, timeout=300).read()
        except urllib.error.HTTPError:
            if not respaldo:
                raise
            data = urllib.request.urlopen(respaldo, timeout=300).read()
        path.write_bytes(data)
    return path


def _lexico(nombre):
    """{número base (H0452): [columnas de cada entrada]} de TBESH o TBESG."""
    from build_data import fetch
    out = {}
    with fetch(nombre).open(encoding="utf-8-sig") as f:
        for line in f:
            c = line.rstrip("\n").split("\t")
            if len(c) >= 8 and re.fullmatch(r"[HG]\d{4}", c[0]):
                out.setdefault(c[0], []).append(c)
    return out


_cache = {}


def _fuentes():
    if not _cache:
        _cache["h"] = _lexico("tbesh.txt")
        _cache["g"] = _lexico("tbesg.txt")
        js = _fetch("strongs-griego.js", STRONG_GRIEGO, STRONG_GRIEGO_RESPALDO).read_text(encoding="utf-8")
        _cache["sg"] = json.loads(re.search(r"=\s*(\{.*\})\s*;", js, re.S).group(1))
        hc = {}
        for letra in "abcdefghijklmnopqrstuvz":
            data = json.loads(_fetch(f"hitchcock-{letra}.json", HITCHCOCK.format(letra)).read_text(encoding="utf-8"))
            for clave, e in data.items():
                texto = "; ".join(d["text"].strip() for d in e["definitions"] if d["text"].strip())
                if texto:
                    hc[clave.upper()] = texto
        # «Stephen: same as Stephanas»: se sigue el enlace una vez
        for clave, texto in list(hc.items()):
            m = re.match(r"same as ([\w-]+)", texto, re.I)
            if m:
                destino = hc.get(m.group(1).upper(), "")
                if destino and not destino.lower().startswith("same as"):
                    hc[clave] = destino
                else:
                    del hc[clave]
        _cache["hc"] = hc
    return _cache


def _base(strong):
    """«H0452G» → «H0452»; «H03110» → «H3110»."""
    m = re.match(r"([HG])0*(\d+)", strong)
    return f"{m.group(1)}{int(m.group(2)):04d}" if m else None


def _hebreo(base):
    for c in _fuentes()["h"].get(base, []):
        if not c[5].startswith("N:"):
            continue
        m = SIGNIFICADO.search(c[7].split("<br>1)")[0].split("<BR>")[-1]) or SIGNIFICADO.search(c[7])
        if m:
            return [s.strip() for s in COMILLAS.findall(m.group(1)) if s.strip()]
    return None


def hebreo_de(base, vueltas=3):
    """El número hebreo del que viene un nombre griego (Ἰησοῦς → H3091), por los enlaces de TBESG y de Strong."""
    f = _fuentes()
    for c in f["g"].get(base, []):
        m = re.search(r"the Greek of\s+(H\d{4})", c[1])
        if m and _hebreo(_base(m.group(1))):
            return _base(m.group(1))
    deriv = f["sg"].get(f"G{int(base[1:])}", {}).get("derivation", "")
    m = re.search(r"of Hebrew origin \((H\d+)\)", deriv)
    if m and _hebreo(_base(m.group(1))):
        return _base(m.group(1))
    m = re.match(r"the same as (G\d+)", deriv)
    if m and vueltas:
        return hebreo_de(_base(m.group(1)), vueltas - 1)
    return None


def _griego(base):
    """El significado de un nombre griego que viene del hebreo."""
    h = hebreo_de(base)
    return _hebreo(h) if h else None


def significado(ustrong, nombre_ingles):
    """(significados en inglés, fuente) de una ficha: fuente «lexico» (BDB por TBESH) o «hitchcock»."""
    base = _base(ustrong)
    if base:
        r = _hebreo(base) if base[0] == "H" else _griego(base)
        if r:
            return r, "lexico"
    texto = _fuentes()["hc"].get(nombre_ingles.upper())
    if texto:
        partes = [p.strip() for p in re.split(r";|, or | or ", texto) if p.strip()]
        return partes, "hitchcock"
    return None


def transliteracion(strong):
    """«e.liy.yah» → «eliyyah» (TBESH) o «Hēlias» (TBESG), del número de Strong de una forma del nombre."""
    base = _base(strong)
    if not base:
        return ""
    for c in _fuentes()["h" if base[0] == "H" else "g"].get(base, []):
        if c[4].strip():
            return c[4].strip().replace(".", "")
    return ""


def tabla():
    """{inglés: español} de pipeline/traducciones/nombres.tsv."""
    out = {}
    if TABLA.exists():
        for line in TABLA.read_text(encoding="utf-8").splitlines():
            if "\t" in line and not line.startswith("#"):
                en, es = line.split("\t", 1)
                if es.strip():
                    out[en.strip()] = es.strip()
    return out


def en_espanol(ustrong, nombre_ingles, _t={}):
    """{"es": [«Mi Dios es Jehová», …], "f": fuente} o None si no hay significado o falta su traducción."""
    if not _t:
        _t.update(tabla() or {"": ""})
    r = significado(ustrong, nombre_ingles)
    if not r:
        return None
    es = [_t[s] for s in r[0] if s in _t]
    if not es:
        return None
    out = {"es": list(dict.fromkeys(es)), "f": r[1]}
    # Un nombre griego que viene del hebreo lleva también el nombre hebreo: [forma, transliteración]
    base = _base(ustrong)
    if r[1] == "lexico" and base and base[0] == "G":
        h = hebreo_de(base)
        entrada = next((c for c in _fuentes()["h"].get(h, []) if c[3].strip()), None)
        if entrada:
            out["de"] = [entrada[3].strip(), entrada[4].strip().replace(".", "")]
    return out


def _todos():
    import fichas
    vistos = {}
    for rec in fichas.parse_tipnr(fichas.fetch_tipnr()):
        for f in rec["forms"]:
            if not f["orig"]:
                continue
            r = significado(f["strong"], f["english"][0] if f["english"] else rec["key"].split("@")[0])
            for s in r[0] if r else []:
                vistos[s] = vistos.get(s, 0) + len(f["refs"])
    return vistos


if __name__ == "__main__":
    sys.path.insert(0, str(ROOT))
    orden = sys.argv[1] if len(sys.argv) > 1 else "estado"
    todos = _todos()
    t = tabla()
    faltan = sorted((s for s in todos if s not in t), key=lambda s: -todos[s])
    if orden == "faltan":
        for s in faltan:
            print(f"{s}\t")
    else:
        print(f"{len(todos)} significados distintos, {len(todos) - len(faltan)} traducidos, {len(faltan)} faltan")
