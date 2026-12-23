"""Traducciones hechas de antemano de los sermones clásicos que la app muestra más («Una palabra de…» en Hoy y el plan
«Treinta días con los predicadores»).

Se traducen en sesiones de Claude, sin gastar la API de la app, y quedan en el repositorio:
pipeline/traducciones/sermones/<id>.json = {"<parte>": {"en": huella, "es": texto}}, con las mismas partes de unas 900
palabras que corta api/_sermones.ts (partes()). build_sermones.py las publica en /sermones/es/<id>.json.gz solo si la
huella coincide con el inglés de ahora; /api/comentario las sirve sin llamar a la IA. Lo que no está aquí se sigue
traduciendo a pedido.

Uso:
  python3 pipeline/traducciones_sermones.py lote --sermones public/sermones --palabras 9000 --salida /tmp/lotes
  python3 pipeline/traducciones_sermones.py guardar --sermones public/sermones <lote traducido>…
  python3 pipeline/traducciones_sermones.py estado --sermones public/sermones

--sermones es la carpeta que escribe build_sermones.py (indice.json, dia.json, t/<id>.json.gz).

Formato de un lote (el traducido conserva cada cabecera «=== …» exacta y cambia solo el texto; las líneas «--- …» dicen
el sermón y no se copian):
  === sermon spurgeon-228 3 en:1a2b3c4d
  --- C. H. Spurgeon, «The Blood» (Éxodo 12:13), parte 4 de 6
  <texto>
"""

import gzip
import hashlib
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DIR = ROOT / "traducciones" / "sermones"
PLANES = ROOT.parent / "src" / "lib" / "planesCatalogo.ts"
# Igual que PALABRAS_PARTE en api/_sermones.ts
PALABRAS_PARTE = 900
CABECERA = re.compile(r"^=== sermon ([a-z]+-[a-z0-9-]{1,60}) (\d+) en:([0-9a-f]{8})\s*$", re.M)
INGLES = re.compile(r"\b(the|and|which|was|were|with|from|that|shall|unto|thee)\b")


def huella(en):
    return hashlib.sha1(en.strip().encode("utf-8")).hexdigest()[:8]


def _marcado(b):
    tipo, t = b
    return f"## {t}" if tipo == "h" else f"> {t}" if tipo == "c" else t


def partes(texto):
    """El sermón en partes de unas 900 palabras, como partes() de api/_sermones.ts (deben cortar igual)."""
    out, actual, n = [], [], 0
    for b in texto["bloques"]:
        w = len(re.split(r"\s+", b[1]))
        if n > 0 and n + w > PALABRAS_PARTE and not (actual and actual[-1].startswith("## ")):
            out.append("\n\n".join(actual))
            actual, n = [], 0
        actual.append(_marcado(b))
        n += w
    if actual:
        if n < 200 and out:
            out[-1] += "\n\n" + "\n\n".join(actual)
        else:
            out.append("\n\n".join(actual))
    return out


def texto_de(carpeta, sid):
    p = Path(carpeta) / "t" / f"{sid}.json.gz"
    return json.loads(gzip.decompress(p.read_bytes())) if p.exists() else None


def elegidos(carpeta):
    """Los sermones que se traducen de antemano: los de «Una palabra de…» (dia.json) y los del plan de predicadores."""
    ids = list(dict.fromkeys(s["id"] for s in json.loads((Path(carpeta) / "dia.json").read_text())))
    plan = re.search(r"sermones: \[(.*?)\]", PLANES.read_text(), re.S)
    for sid in re.findall(r"'([a-z]+-[a-z0-9-]+)'", plan.group(1) if plan else ""):
        if sid not in ids:
            ids.append(sid)
    return ids


# Orden para traducir todos: primero los que más se muestran o ya se abrieron, luego los
# predicadores con pocos sermones, luego Spurgeon y Maclaren por libro (los más leídos antes).
ABIERTOS = ROOT / "sermones" / "abiertos.json"
POCOS = ["wesley", "whitefield", "edwards", "mcheyne", "ryle", "moody", "owen", "watson", "latimer", "luther"]
LIBROS = ["jhn", "psa", "mat", "rom", "luk", "mrk", "act", "eph", "gen", "isa", "heb", "1co", "php", "gal",
          "1jn", "col", "2co", "exo", "pro", "rev", "1pe", "jas"]


def todos(carpeta):
    indice = json.loads((Path(carpeta) / "indice.json").read_text())
    ids = elegidos(carpeta)
    if ABIERTOS.exists():
        ids += json.loads(ABIERTOS.read_text())
    rango = {a: k for k, a in enumerate(POCOS)}
    ids += [s["id"] for s in sorted((s for s in indice if s["autor"] in rango), key=lambda s: (rango[s["autor"]], s["n"] or 0, s["id"]))]
    libro = {b: k for k, b in enumerate(LIBROS)}
    resto = [s for s in indice if s["autor"] not in rango]
    ids += [s["id"] for s in sorted(resto, key=lambda s: (libro.get(s["libro"], len(LIBROS)), s["libro"], s["cap"] or 0, s["v"] or 0, s["id"]))]
    return list(dict.fromkeys(ids))


def leer(sid):
    p = DIR / f"{sid}.json"
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else {}


def vigentes(sid, ps):
    """{parte: español} de lo traducido sobre el mismo inglés de ahora."""
    hechas = leer(sid)
    return {n: hechas[str(n)]["es"] for n, en in enumerate(ps) if str(n) in hechas and hechas[str(n)]["en"] == huella(en)}


def publicar(carpeta):
    """Para build_sermones.py: carpeta/es/<id>.json.gz = {"<parte>": español}, solo lo que sigue valiendo."""
    total, ids = 0, []
    for p in sorted(DIR.glob("*.json")) if DIR.exists() else []:
        sid = p.stem
        texto = texto_de(carpeta, sid)
        if not texto:
            continue
        datos = {str(n): es for n, es in vigentes(sid, partes(texto)).items()}
        if not datos:
            continue
        dest = Path(carpeta) / "es" / f"{sid}.json.gz"
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(gzip.compress(json.dumps(datos, ensure_ascii=False, separators=(",", ":")).encode(), 9, mtime=0))
        total += len(datos)
        ids.append(sid)
    (Path(carpeta) / "es").mkdir(parents=True, exist_ok=True)
    (Path(carpeta) / "es" / "indice.json").write_text(json.dumps(ids))
    print(f"sermones: {total} partes de {len(ids)} sermones traducidas de antemano")


def parrafos(t):
    return [p for p in t.split("\n\n") if p.strip()]


def problemas(en, es):
    out = []
    pe, ps = parrafos(en), parrafos(es)
    if not len(pe) * 0.85 - 1 <= len(ps) <= len(pe) + 1:
        out.append(f"párrafos {len(pe)} → {len(ps)}")
    largo = len(es) / max(1, len(en))
    if not 0.8 <= largo <= 1.6:
        out.append(f"largo raro ({largo:.2f})")
    ingles = len(INGLES.findall(es))
    if ingles > 3:
        out.append(f"{ingles} palabras inglesas")
    if es.startswith("---"):
        out.append("sobra la línea «--- …»")
    tit_en = sum(p.startswith("## ") for p in pe)
    tit_es = sum(p.startswith("## ") for p in ps)
    if tit_en != tit_es:
        out.append(f"títulos ## {tit_en} → {tit_es}")
    return out


def lote(carpeta, salida, tope, lista=None, desde=0):
    indice = {s["id"]: s for s in json.loads((Path(carpeta) / "indice.json").read_text())}
    salida.mkdir(parents=True, exist_ok=True)
    lotes, w = [[]], 0
    for sid in (lista if lista is not None else elegidos(carpeta)):
        texto = texto_de(carpeta, sid)
        if not texto:
            print(f"  {sid}: no está")
            continue
        info = indice[sid]
        ps = partes(texto)
        hechas = vigentes(sid, ps)
        pendientes = [n for n in range(len(ps)) if n not in hechas]
        palabras = sum(len(ps[n].split()) for n in pendientes)
        # Un sermón no se parte entre lotes
        if w and w + palabras > tope:
            lotes.append([])
            w = 0
        for n in pendientes:
            ref = f"{info['libro']} {info['cap']}" + (f":{info['v']}" if info["v"] else "")
            lotes[-1].append(f"=== sermon {sid} {n} en:{huella(ps[n])}\n--- {info['autor']}, «{info['titulo']}» ({ref}), parte {n + 1} de {len(ps)}\n{ps[n].strip()}\n\n")
        w += palabras
    hechos = [x for x in lotes if x]
    for k, ps in enumerate(hechos):
        (salida / (f"s{k + desde:04d}.txt" if desde else f"s{k:03d}.txt")).write_text("".join(ps), encoding="utf-8")
    print(f"{len(hechos)} lotes en {salida}")


def guardar(carpeta, archivos):
    cache = {}
    n, malos, nuevas = 0, [], {}
    for a in archivos:
        trozos = CABECERA.split(Path(a).read_text(encoding="utf-8"))
        for i in range(1, len(trozos), 4):
            sid, k, h, es = trozos[i], int(trozos[i + 1]), trozos[i + 2], trozos[i + 3].strip()
            if sid not in cache:
                t = texto_de(carpeta, sid)
                cache[sid] = partes(t) if t else []
            ps = cache[sid]
            if k >= len(ps) or huella(ps[k]) != h:
                malos.append(f"{sid} {k}: no existe o el inglés cambió")
                continue
            pr = problemas(ps[k], es)
            if pr:
                malos.append(f"{sid} {k}: {', '.join(pr)} (no se guardó)")
                continue
            nuevas.setdefault(sid, {})[str(k)] = {"en": h, "es": es}
            n += 1
    DIR.mkdir(parents=True, exist_ok=True)
    for sid, datos in nuevas.items():
        juntas = {**leer(sid), **datos}
        orden = {k: juntas[k] for k in sorted(juntas, key=int)}
        (DIR / f"{sid}.json").write_text(json.dumps(orden, ensure_ascii=False, indent=0) + "\n", encoding="utf-8")
    print(f"Guardadas {n}")
    for m in malos:
        print("  revisar", m)
    return not malos


def estado(carpeta, lista=None):
    total = hechas = completos = 0
    ids = lista if lista is not None else elegidos(carpeta)
    for sid in ids:
        texto = texto_de(carpeta, sid)
        if not texto:
            continue
        ps = partes(texto)
        v = len(vigentes(sid, ps))
        total += len(ps)
        hechas += v
        completos += v == len(ps)
    print(f"{completos} de {len(ids)} sermones completos; {hechas} de {total} partes")


if __name__ == "__main__":
    a = sys.argv[1:]
    cmd = a[0] if a else "estado"

    def opcion(nombre, defecto):
        if nombre in a:
            i = a.index(nombre)
            v = a[i + 1]
            del a[i : i + 2]
            return v
        return defecto

    carpeta = opcion("--sermones", str(ROOT.parent / "public" / "sermones"))
    if cmd == "lote":
        tope = int(opcion("--palabras", "9000"))
        desde = int(opcion("--desde", "0"))
        lista = todos(carpeta) if "--todos" in a else None
        lote(carpeta, Path(opcion("--salida", "/tmp/lotes")), tope, lista, desde)
    elif cmd == "guardar":
        sys.exit(0 if guardar(carpeta, a[1:]) else 1)
    else:
        estado(carpeta, todos(carpeta) if "--todos" in a else None)
