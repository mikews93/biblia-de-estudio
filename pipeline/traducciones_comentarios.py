"""Traducciones hechas de antemano de los comentarios libres (Matthew Henry, JFB…; pipeline/build_comentarios.py).

Se traducen en sesiones de Claude, sin gastar la API de la app, y quedan en el repositorio:
pipeline/traducciones/comentarios/<fuente>/<libro>/<capítulo>.json = {"<desde>.<parte>": {"en": huella, "es": texto}}.
build_comentarios.py las pone en cada sección («es»: una por parte, o null) solo si la huella coincide con el inglés de
esa parte; /api/comentario las sirve sin llamar a la IA. Lo que no está aquí se sigue traduciendo a pedido.

El texto de una parte es el que traduciría /api/comentario: la parte 0 de una sección con título empieza por
«## <título>».

Uso (la carpeta de comentarios es la salida de build_comentarios.py; por defecto public/comentarios):
  python3 pipeline/traducciones_comentarios.py lote --fuentes mhc,jfb --libros jhn,mat --palabras 11000 --salida /tmp/lotes
      parte lo pendiente en lotes de unas N palabras: /tmp/lotes/<fuente>-<libro>-NNN.txt
  python3 pipeline/traducciones_comentarios.py guardar <lote traducido>
  python3 pipeline/traducciones_comentarios.py estado --fuentes mhc,jfb [--libros jhn]

Formato de un lote (el traducido conserva cada cabecera «=== …» exacta y cambia solo el texto):
  === mhc jhn 3 16.0 en:1a2b3c4d
  <texto>
"""

import gzip
import hashlib
import json
import os
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DIR = ROOT / "traducciones" / "comentarios"
COMENTARIOS = Path(os.environ.get("COMENTARIOS_DIR", ROOT.parent / "public" / "comentarios"))
MARCA = re.compile(r"⟦[^⟧]*⟧")
CABECERA = re.compile(r"^=== ([a-z0-9]+) ([a-z0-9]+) (\d+) (\d+)\.(\d+) en:([0-9a-f]{8})\s*$", re.M)

sys.path.insert(0, str(ROOT))
from books import BOOKS  # noqa: E402

ORDEN = [b[0] for b in BOOKS]


def huella(en):
    return hashlib.sha1(en.strip().encode("utf-8")).hexdigest()[:8]


def texto_parte(seccion, parte):
    t = seccion["partes"][parte]
    return f"## {seccion['titulo']}\n\n{t}" if parte == 0 and seccion.get("titulo") else t


def archivo(fuente, libro, cap):
    return DIR / fuente / libro / f"{cap}.json"


def leer(fuente, libro, cap):
    p = archivo(fuente, libro, cap)
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else {}


def es_de_capitulo(fuente, libro, cap, secciones):
    """Para build_comentarios.py: pone «es» en las secciones con alguna parte traducida sobre el mismo inglés."""
    hechas = leer(fuente, libro, cap)
    if not hechas:
        return
    for s in secciones:
        es = []
        for i in range(len(s["partes"])):
            t = hechas.get(f"{s['desde']}.{i}")
            es.append(t["es"] if t and t["en"] == huella(texto_parte(s, i)) else None)
        if any(es):
            s["es"] = es


def secciones(fuente, libro, cap):
    p = COMENTARIOS / fuente / libro / f"{cap}.json.gz"
    return json.loads(gzip.decompress(p.read_bytes())) if p.exists() else []


def capitulos(fuente, libros):
    for libro in libros:
        d = COMENTARIOS / fuente / libro
        if d.exists():
            for cap in sorted(int(p.name.split(".")[0]) for p in d.glob("*.json.gz")):
                yield libro, cap


def pendientes(fuente, libros):
    """(libro, cap, desde, parte, huella, texto) de cada parte sin traducir, en orden."""
    for libro, cap in capitulos(fuente, libros):
        hechas = leer(fuente, libro, cap)
        for s in secciones(fuente, libro, cap):
            for i in range(len(s["partes"])):
                en = texto_parte(s, i)
                t = hechas.get(f"{s['desde']}.{i}")
                if not (t and t["en"] == huella(en)):
                    yield libro, cap, s["desde"], i, huella(en), en


def problemas(en, es):
    out = []
    # Residuo del módulo de Calvino, no es texto suyo: la traducción lo omite y une la frase que partía.
    residuos = en.count("{Bogus footnote}")
    en = re.sub(r"(?m)^\s*\{Bogus footnote\}\s*$", "", en).strip()
    if sorted(MARCA.findall(en)) != sorted(MARCA.findall(es)):
        out.append("las marcas ⟦…⟧ no coinciden")
    pe = len([p for p in en.split("\n\n") if p.strip()])
    ps = len([p for p in es.split("\n\n") if p.strip()])
    if not pe - residuos <= ps <= pe:
        out.append(f"párrafos {pe} → {ps}")
    if not es.strip():
        out.append("vacía")
    largo = len(es) / max(1, len(en))
    if len(en) >= 120 and (largo < 0.75 or largo > 1.8):
        out.append(f"largo raro ({largo:.2f})")
    # Los títulos de libros antiguos van en cursiva o entre comillas y se dejan en su idioma.
    prosa = re.sub(r'\*[^*\n]+\*|"[^"\n]{3,150}"|«[^»\n]{3,150}»', "", es)
    ingles = len(re.findall(r"\b(the|and|which|was|were|with|from|that|shall|unto|thee)\b", prosa))
    if ingles > 3:
        out.append(f"{ingles} palabras inglesas")
    return out


def arg(nombre, defecto=None):
    a = sys.argv
    return a[a.index(nombre) + 1] if nombre in a else defecto


def libros_arg():
    libros = arg("--libros")
    return libros.split(",") if libros else ORDEN


def lote():
    salida = Path(arg("--salida", "/tmp/lotes"))
    salida.mkdir(parents=True, exist_ok=True)
    tope = int(arg("--palabras", 11000))
    for fuente in arg("--fuentes", "mhc,jfb").split(","):
        for libro in libros_arg():
            n, actual, w = 0, [], 0

            def cerrar():
                nonlocal n, actual, w
                if actual:
                    (salida / f"{fuente}-{libro}-{n:03d}.txt").write_text("".join(actual), encoding="utf-8")
                    n, actual, w = n + 1, [], 0

            for lib, cap, desde, parte, h, en in pendientes(fuente, [libro]):
                actual.append(f"=== {fuente} {lib} {cap} {desde}.{parte} en:{h}\n{en.strip()}\n\n")
                w += len(en.split())
                if w >= tope:
                    cerrar()
            cerrar()
            if n:
                print(f"{fuente} {libro}: {n} lotes")


def guardar(path):
    s = Path(path).read_text(encoding="utf-8")
    partes = CABECERA.split(s)
    por_cap, malos, n = {}, [], 0
    for i in range(1, len(partes), 7):
        fuente, libro, cap, desde, parte, h, texto = partes[i:i + 7]
        cap, desde, parte, texto = int(cap), int(desde), int(parte), texto.strip()
        secs = {x["desde"]: x for x in secciones(fuente, libro, cap)}
        sec = secs.get(desde)
        if not sec or parte >= len(sec["partes"]):
            malos.append(f"{fuente} {libro} {cap} {desde}.{parte}: no existe")
            continue
        en = texto_parte(sec, parte)
        if huella(en) != h:
            malos.append(f"{fuente} {libro} {cap} {desde}.{parte}: el inglés cambió")
            continue
        pr = problemas(en, texto)
        if pr:
            malos.append(f"{fuente} {libro} {cap} {desde}.{parte}: {', '.join(pr)}")
        por_cap.setdefault((fuente, libro, cap), {})[f"{desde}.{parte}"] = {"en": h, "es": texto}
        n += 1
    for (fuente, libro, cap), nuevas in por_cap.items():
        datos = leer(fuente, libro, cap)
        datos.update(nuevas)
        p = archivo(fuente, libro, cap)
        p.parent.mkdir(parents=True, exist_ok=True)
        orden = sorted(datos, key=lambda k: tuple(int(x) for x in k.split(".")))
        p.write_text(json.dumps({k: datos[k] for k in orden}, ensure_ascii=False, indent=0) + "\n", encoding="utf-8")
    print(f"Guardadas {n}")
    for m in malos:
        print("  revisar", m)


def estado():
    for fuente in arg("--fuentes", "mhc,jfb").split(","):
        total = hechas = 0
        for libro in libros_arg():
            for lib, cap in capitulos(fuente, [libro]):
                datos = leer(fuente, lib, cap)
                for s in secciones(fuente, lib, cap):
                    for i in range(len(s["partes"])):
                        w = len(s["partes"][i].split())
                        total += w
                        t = datos.get(f"{s['desde']}.{i}")
                        if t and t["en"] == huella(texto_parte(s, i)):
                            hechas += w
        print(f"{fuente}: {hechas:,} de {total:,} palabras traducidas ({hechas / max(1, total):.1%})")


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "estado"
    {"lote": lote, "estado": estado}.get(cmd, lambda: guardar(sys.argv[2]))()
