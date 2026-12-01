"""Sermones que solo existen como texto escaneado (OCR de Internet Archive): Robert Murray M'Cheyne y D. L. Moody.

El índice de sermones (título y pasaje) se revisó a mano en pipeline/sermones/mcheyne.json, porque el OCR del índice
del libro trae errores («Johx t>.. 6»). Aquí solo se corta el libro en sermones y se limpia el texto escaneado.
"""

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent

ROMANOS = {"I": 1, "V": 5, "X": 10, "L": 50, "C": 100}


def romano(s):
    n = 0
    for a, b in zip(s, s[1:] + " "):
        v = ROMANOS[a]
        n += -v if ROMANOS.get(b, 0) > v else v
    return n


# «SERMON  XXIX.» al empezar un sermón; las cabeceras de página llevan el número de página («SERMON    XXIX.  236»)
INICIO = re.compile(r"^\W{0,3}v?SERMON\s+([IVXLl^:]+)[.,]?\s*(?:[,.\s]+[a-z]?)?[^\w\d]{0,3}$")
CABECERA_PAG = re.compile(r"^\S{0,4}\s*SERMON\s+\S+\s*\S{0,4}$|^\S{1,4}$")


def limpiar(lineas):
    """Junta las líneas en párrafos, quita cabeceras de página y guiones de fin de línea."""
    parrafos, actual = [], []
    for l in lineas:
        s = re.sub(r"\s+", " ", l).strip()
        if not s:
            if actual:
                parrafos.append(" ".join(actual))
                actual = []
            continue
        if CABECERA_PAG.match(s) or re.fullmatch(r"[\d\W]+", s):
            continue
        if actual and actual[-1].endswith("-") and not actual[-1].endswith("--"):
            actual[-1] = actual[-1][:-1] + s
        else:
            actual.append(s)
    if actual:
        parrafos.append(" ".join(actual))
    out = []
    for p in parrafos:
        p = re.sub(r"^[■*•^\W]{1,4}(?=[\"“'A-Z])", "", p)  # basura del escáner antes de las comillas
        p = re.sub(r"\s+([;:,.!?])", r"\1", p).replace("  ", " ")
        p = re.sub(r"(\w)- (\w)", r"\1\2", p)
        out.append(p)
    return out


def titulo_de(indice, rom):
    return next(t for r, t, *_ in indice if r == rom)


def sermones_mcheyne(texto):
    indice = json.loads((ROOT / "sermones" / "mcheyne.json").read_text())
    lineas = texto.split("\n")
    # Busca cada sermón en orden: el primer «SERMON N» (sin número de página) después del anterior
    inicios, desde = [], 0
    for rom, *_ in indice:
        for i in range(desde, len(lineas)):
            m = INICIO.match(lineas[i].strip())
            if not m:
                continue
            r = m.group(1).replace("l", "I").replace(":", "").replace("^", "")
            # El escáner lee la I final como L («XVL», «XXL», «XL» por XI)
            if r == rom or (r.endswith("L") and r[:-1] + "I" == rom):
                inicios.append((rom, i))
                desde = i + 1
                break
        else:
            # Sin «SERMON N» legible: el título en mayúsculas («THE VOICE OF MY BELOVED»)
            clave = re.sub(r"[^a-z ]", "", titulo_de(indice, rom).lower()).split()[-3:]
            for i in range(desde, len(lineas)):
                if len(lineas[i].strip()) < 60 and re.sub(r"[^a-z ]", "", lineas[i].lower()).split()[-3:] == clave:
                    inicios.append((rom, i - 1))
                    desde = i + 1
                    break
    pos = {r: i for r, i in inicios}
    orden = [i for _, i in inicios] + [len(lineas)]
    for n, (rom, titulo, libro, cap, v, cap2, v2) in enumerate(indice, 1):
        if rom not in pos:
            continue
        ini = pos[rom]
        fin = min(i for i in orden if i > ini)
        cuerpo = lineas[ini + 1:fin]
        # Lo que viene después de un sermón y no es de él (las alocuciones de la comunión, el índice final)
        for k, l in enumerate(cuerpo):
            if re.match(r"^\s*(ADDRESS|INDEX)\.?\s*$", l):
                cuerpo = cuerpo[:k]
                break
        parrafos = limpiar(cuerpo)
        # Fuera el título en mayúsculas que repite el índice
        while parrafos and ((parrafos[0].upper() == parrafos[0] and len(parrafos[0]) < 120) or len(parrafos[0]) < 40):
            parrafos.pop(0)
        bloques = [["p", p] for p in parrafos]
        if bloques and re.search(r"[\"”]\s*[—-]*\s*[1-3]?\s*[A-Z][a-z]+[.,]*\s+(of \w+ )?[ivxlcILV1]+", bloques[0][1][-70:]):
            bloques[0][0] = "c"
        fecha = ""
        for p in parrafos[-3:]:
            m = re.search(r"(\d{1,2})(?:st|nd|rd|th|d)? (January|February|March|April|May|June|July|August|September|October|November|December),? (18[34]\d)", p)
            if m:
                fecha = m.group(3)
        yield {
            "autor": "mcheyne", "n": n, "titulo": titulo, "fecha": fecha, "lugar": "",
            "pasaje": (libro, cap, v, cap2, v2), "cabecera": [], "bloques": bloques,
            "palabras": sum(len(t.split()) for _, t in bloques),
        }


# ——— D. L. Moody: «Great Joy» (Chicago, 1877), sermones taquigrafiados en el Tabernáculo de Chicago en 1876 ———
# pipeline/sermones/moody.json trae, revisados a mano, el título tal como sale en mayúsculas al empezar cada sermón, el
# título que se muestra y el pasaje que predica. Los que no predican un pasaje (charlas sobre un tema, cómo dirigir
# reuniones) llevan título vacío: solo sirven para saber dónde acaba el anterior.

def _clave(s):
    """«THE  PRECIOUS  BLOOD,  L» → «THE PRECIOUS BLOOD I»: solo letras, y el número romano final que el escáner confunde."""
    s = re.sub(r"[’\'`]", "", s.upper())
    s = re.sub(r"[^A-Z0-9 ]", " ", s).split()
    if s and s[-1] in ("1", "L", "l"):
        s[-1] = "I"
    return " ".join(s)


def _cabecera_moody(s):
    """Cabeceras de página: el título del sermón o «GREAT JOY» en mayúsculas, con el número de página mal leído."""
    letras = [c for c in s if c.isalpha()]
    return len(s) < 70 and len(letras) >= 3 and sum(c.isupper() for c in letras) >= 0.7 * len(letras)


def sermones_moody(texto):
    indice = json.loads((ROOT / "sermones" / "moody.json").read_text())
    lineas = texto.split("\n")
    inicios, desde = [], 0
    for clave, *_ in indice:
        for i in range(desde, len(lineas)):
            if _clave(lineas[i]) == clave:
                inicios.append(i)
                desde = i + 1
                break
        else:
            raise ValueError(f"Moody: no se encontró «{clave}»")
    inicios.append(len(lineas))
    for k, (clave, titulo, libro, cap, v, cap2, v2) in enumerate(indice):
        if not titulo:
            continue
        cuerpo = [l for l in lineas[inicios[k] + 1:inicios[k + 1]] if not _cabecera_moody(l.strip())]
        parrafos = []
        for p in limpiar(cuerpo):
            p = re.sub(r"\s*\[[^\]]{1,40}\]", "", p)  # [Applause.] y otras notas del taquígrafo
            p = re.sub(r"[■^]|(?<=\w)\*", "", p).strip()  # basura del escáner
            # Restos de cabeceras («j62 great joy.», «CHRIST'S command: 213») y notas del editor («see page ooo»)
            if len(p) < 2 or re.fullmatch(r"\W*\w{0,3}\W*great\s*joy\W*", p, re.I) or (len(p) < 40 and re.search(r"\d", p)) or "see page" in p:
                continue
            # Un párrafo cortado por el salto de página sigue en el siguiente
            if parrafos and not re.search(r"[.!?:;\"”’')—]$", parrafos[-1]):
                parrafos[-1] = re.sub(r"-$", "", parrafos[-1]) + ("" if parrafos[-1].endswith("-") else " ") + p
            else:
                parrafos.append(p)
        bloques = [["p", p] for p in parrafos]
        yield {
            # Sin número: el id sale del título («moody-the-penitent-thief») y no cambia si se añaden sermones al índice
            "autor": "moody", "n": 0, "titulo": titulo, "fecha": "1876", "lugar": "Tabernáculo de Chicago",
            "pasaje": (libro, cap, v, cap2, v2), "cabecera": [], "bloques": bloques,
            "palabras": sum(len(t.split()) for _, t in bloques),
        }
