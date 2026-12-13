"""Datos de «Descubrir» (análisis que abarcan toda la Biblia; pedido de Mike, 2026-12-13).

Escribe en <salida>/descubrir/:
  - numeros.json: cada cifra escrita en la Reina-Valera 1909, [ref, valor, palabra que sigue] («gen.5.5», 930, «años»).
    La IA (api/_descubrir.ts) cuenta con esto y no de memoria, y la app dibuja las gráficas con lo mismo.
  - edades.json: las personas cuya edad da el texto (al tener al hijo de la línea, los años que vivió después y al
    morir), cada cifra con su versículo. La lista es a mano, pero cada cifra se comprueba contra el texto: si un
    versículo no trae el número, la compilación falla.

Uso: python3 pipeline/descubrir.py [carpeta de datos]   (por defecto public/data; lee text/rv1909 de ahí)
"""

import json
import re
import sys
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent

UNIDADES = {
    "dos": 2, "tres": 3, "cuatro": 4, "cinco": 5, "seis": 6, "siete": 7, "ocho": 8, "nueve": 9,
    "diez": 10, "once": 11, "doce": 12, "trece": 13, "catorce": 14, "quince": 15, "dieciseis": 16, "diecisiete": 17,
    "dieciocho": 18, "diecinueve": 19, "veinte": 20, "veintiun": 21, "veintiuno": 21, "veintiuna": 21, "veintidos": 22,
    "veintitres": 23, "veinticuatro": 24, "veinticinco": 25, "veintiseis": 26, "veintisiete": 27, "veintiocho": 28,
    "veintinueve": 29, "treinta": 30, "cuarenta": 40, "cincuenta": 50, "sesenta": 60, "setenta": 70, "ochenta": 80,
    "noventa": 90, "cien": 100, "ciento": 100, "doscientos": 200, "doscientas": 200, "trescientos": 300,
    "trescientas": 300, "cuatrocientos": 400, "cuatrocientas": 400, "quinientos": 500, "quinientas": 500,
    "seiscientos": 600, "seiscientas": 600, "setecientos": 700, "setecientas": 700, "ochocientos": 800,
    "ochocientas": 800, "novecientos": 900, "novecientas": 900, "nuevecientos": 900, "nuevecientas": 900,
}
# «un», «una», «uno» son casi siempre artículos: solo cuentan dentro de una cifra («treinta y un», «un mil»).
UNO = {"un", "uno", "una"}
MULT = {"mil": 1000, "millon": 1_000_000, "millones": 1_000_000}
# Lo que sigue a la cifra y no dice qué cuenta
VACIAS = {"de", "del", "los", "las", "el", "la", "en", "y", "a", "sus", "su", "mas", "veces"}


def norm(s):
    # Sin tildes pero con la ñ: «años» no es «anos».
    s = s.lower().replace("ñ", "\0")
    return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn").replace("\0", "ñ")


def cifras(texto):
    """Las cifras escritas en un versículo: [(valor, palabra que sigue)]. «ciento y treinta años» → (130, «años»)."""
    palabras = re.findall(r"[a-zñ]+", norm(texto))
    out = []
    i = 0
    while i < len(palabras):
        w = palabras[i]
        empieza = w in UNIDADES or w in MULT or (w in UNO and i + 1 < len(palabras) and palabras[i + 1] in MULT)
        if not empieza:
            i += 1
            continue
        total, actual, j = 0, 0, i
        while j < len(palabras):
            p = palabras[j]
            if p in UNIDADES:
                actual += UNIDADES[p]
            elif p in UNO and (j > i):
                actual += 1
            elif p in UNO and j + 1 < len(palabras) and palabras[j + 1] in MULT:
                actual += 1
            elif p in MULT:
                total += max(actual, 1) * MULT[p]
                actual = 0
            elif p == "y" and j + 1 < len(palabras) and (palabras[j + 1] in UNIDADES or palabras[j + 1] in UNO or palabras[j + 1] in MULT):
                pass
            else:
                break
            j += 1
        valor = total + actual
        sigue = next((p for p in palabras[j : j + 3] if p not in VACIAS), "")
        if valor > 1:
            out.append((valor, sigue))
        i = j
    return out


# [id, nombre, grupo, hijo, después, vida, nota]. Cada cifra es [valor, ref]; «vida» sin cifra se calcula (hijo + después).
P = None
EDADES = [
    ["adan", "Adán", "antes", [130, "gen.5.3"], [800, "gen.5.4"], [930, "gen.5.5"], None],
    ["set", "Set", "antes", [105, "gen.5.6"], [807, "gen.5.7"], [912, "gen.5.8"], None],
    ["enos", "Enós", "antes", [90, "gen.5.9"], [815, "gen.5.10"], [905, "gen.5.11"], None],
    ["cainan", "Cainán", "antes", [70, "gen.5.12"], [840, "gen.5.13"], [910, "gen.5.14"], None],
    ["mahalaleel", "Mahalaleel", "antes", [65, "gen.5.15"], [830, "gen.5.16"], [895, "gen.5.17"], None],
    ["jared", "Jared", "antes", [162, "gen.5.18"], [800, "gen.5.19"], [962, "gen.5.20"], None],
    ["enoc", "Enoc", "antes", [65, "gen.5.21"], [300, "gen.5.22"], [365, "gen.5.23"], "No murió: «desapareció, porque le llevó Dios» (Génesis 5:24)."],
    ["matusalen", "Matusalén", "antes", [187, "gen.5.25"], [782, "gen.5.26"], [969, "gen.5.27"], None],
    ["lamec", "Lamec", "antes", [182, "gen.5.28"], [595, "gen.5.30"], [777, "gen.5.31"], None],
    ["noe", "Noé", "antes", [500, "gen.5.32"], [350, "gen.9.28"], [950, "gen.9.29"], "Vivió 600 años antes del diluvio (Génesis 7:6) y 350 después."],
    ["sem", "Sem", "despues", [100, "gen.11.10"], [500, "gen.11.11"], P, None],
    ["arfaxad", "Arfaxad", "despues", [35, "gen.11.12"], [403, "gen.11.13"], P, None],
    ["sala", "Sala", "despues", [30, "gen.11.14"], [403, "gen.11.15"], P, None],
    ["heber", "Heber", "despues", [34, "gen.11.16"], [430, "gen.11.17"], P, None],
    ["peleg", "Peleg", "despues", [30, "gen.11.18"], [209, "gen.11.19"], P, None],
    ["reu", "Reu", "despues", [32, "gen.11.20"], [207, "gen.11.21"], P, None],
    ["serug", "Serug", "despues", [30, "gen.11.22"], [200, "gen.11.23"], P, None],
    ["nacor", "Nacor", "despues", [29, "gen.11.24"], [119, "gen.11.25"], P, None],
    ["tare", "Taré", "despues", [70, "gen.11.26"], P, [205, "gen.11.32"], None],
    ["abraham", "Abraham", "patriarcas", [100, "gen.21.5"], P, [175, "gen.25.7"], "Tenía 86 años cuando nació Ismael (Génesis 16:16)."],
    ["sara", "Sara", "patriarcas", P, P, [127, "gen.23.1"], None],
    ["ismael", "Ismael", "patriarcas", P, P, [137, "gen.25.17"], None],
    ["isaac", "Isaac", "patriarcas", [60, "gen.25.26"], P, [180, "gen.35.28"], None],
    ["jacob", "Jacob", "patriarcas", P, P, [147, "gen.47.28"], None],
    ["jose", "José", "patriarcas", P, P, [110, "gen.50.26"], None],
    ["levi", "Leví", "exodo", P, P, [137, "exo.6.16"], None],
    ["coat", "Coat", "exodo", P, P, [133, "exo.6.18"], None],
    ["amram", "Amram", "exodo", P, P, [137, "exo.6.20"], None],
    ["aaron", "Aarón", "exodo", P, P, [123, "num.33.39"], None],
    ["moises", "Moisés", "exodo", P, P, [120, "deu.34.7"], "«Sus ojos nunca se oscurecieron, ni perdió su vigor» (Deuteronomio 34:7)."],
    ["josue", "Josué", "exodo", P, P, [110, "jos.24.29"], None],
    ["eli", "Elí", "reyes", P, P, [98, "1sa.4.15"], "Tenía 98 años cuando murió (1 Samuel 4:15-18)."],
    ["joiada", "Joiada", "reyes", P, P, [130, "2ch.24.15"], None],
]

GRUPOS = {
    "antes": "Antes del diluvio",
    "despues": "Después del diluvio",
    "patriarcas": "Los patriarcas",
    "exodo": "Del éxodo a Josué",
    "reyes": "Jueces y reyes",
}


def main():
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT.parent / "public" / "data"
    texto = out / "text" / "rv1909"
    versos = {}
    numeros = []
    for libro in sorted(p for p in texto.iterdir() if p.is_dir()):
        for cap in sorted(libro.glob("*.json"), key=lambda f: int(f.stem)):
            for n, t in json.loads(cap.read_text("utf-8")):
                ref = f"{libro.name}.{cap.stem}.{n}"
                versos[ref] = t
                for valor, sigue in cifras(t):
                    numeros.append([ref, valor, sigue])

    errores = []
    personas = []
    for pid, nombre, grupo, hijo, despues, vida, nota in EDADES:
        for cifra in (hijo, despues, vida):
            if cifra and cifra[0] not in [v for v, _ in cifras(versos.get(cifra[1], ""))]:
                errores.append(f"{nombre}: {cifra[1]} no dice {cifra[0]}")
        p = {"id": pid, "nombre": nombre, "grupo": grupo}
        if hijo:
            p["hijo"] = hijo
        if despues:
            p["despues"] = despues
        if vida:
            p["vida"] = vida
        elif hijo and despues:
            # Génesis 11 da la edad al tener al hijo y los años que vivió después: la suma es la de su muerte.
            p["vida"] = [hijo[0] + despues[0], hijo[1], despues[1]]
            p["calculada"] = True
        if nota:
            p["nota"] = nota
        personas.append(p)
    if errores:
        sys.exit("descubrir: edades que el texto no dice:\n  " + "\n  ".join(errores))

    dest = out / "descubrir"
    dest.mkdir(parents=True, exist_ok=True)
    (dest / "numeros.json").write_text(json.dumps(numeros, ensure_ascii=False, separators=(",", ":")), "utf-8")
    (dest / "edades.json").write_text(
        json.dumps({"grupos": GRUPOS, "personas": personas}, ensure_ascii=False, separators=(",", ":")), "utf-8"
    )
    print(f"Descubrir: {len(numeros)} cifras en la RV1909, {len(personas)} personas con edades")


if __name__ == "__main__":
    main()
