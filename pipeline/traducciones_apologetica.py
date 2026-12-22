"""Traducciones hechas de antemano de los clásicos de «Defender la fe» (área «apologetica» de pipeline/build_teologia.py).

Se traducen en sesiones de Claude, sin gastar la API de la app, y quedan en el repositorio:
pipeline/traducciones/apologetica/<obra>.json = {"<sección>": {"en": huella, "es": texto}}, con el número de la sección
dentro de la obra (la misma llave de /api/comentario). build_teologia.py --publicar las deja en
/teologia/es/<obra>/<k>.json.gz solo si la huella coincide con el inglés de ahora; api/_teologia.ts las sirve sin
llamar a la IA. Lo que no está aquí se sigue traduciendo a pedido.

Uso:
  python3 pipeline/traducciones_apologetica.py lote --palabras 11000 --salida /tmp/lotes   # lo pendiente, en lotes
  python3 pipeline/traducciones_apologetica.py guardar <lote traducido>…
  python3 pipeline/traducciones_apologetica.py estado

Formato de un lote (el traducido conserva cada cabecera «=== …» exacta y cambia solo el texto; las líneas «--- …» dicen
el capítulo y no se copian):
  === apologetica morison 12 en:1a2b3c4d
  --- The real case against the prisoner (6/7)
  <texto>
"""

import gzip
import hashlib
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DIR = ROOT / "traducciones" / "apologetica"
TEOLOGIA = ROOT / "teologia"
# Secciones por archivo publicado (SHARD_ES en api/_teologia.ts)
SHARD_ES = 20
CABECERA = re.compile(r"^=== apologetica ([a-z-]+) (\d+) en:([0-9a-f]{8})\s*$", re.M)
FIN_FRASE = re.compile(r"(?<!\bSt)[.!?][\"'”’)\]*_\d\s]*$")
INGLES = re.compile(r"\b(the|and|which|was|were|with|from|that|shall|unto|thee)\b")


def huella(en):
    return hashlib.sha1(en.strip().encode("utf-8")).hexdigest()[:8]


def _json(p):
    return json.loads(gzip.decompress(p.read_bytes()))


def secciones():
    """{obra: [(título, texto en inglés), …]} de los clásicos de apologética, en el orden de la obra."""
    indice = _json(TEOLOGIA / "indice.json.gz")
    textos = {}
    for p in (TEOLOGIA / "textos").glob("*.json.gz"):
        textos.update(_json(p))
    out = {}
    for i, (o, titulo, *_) in enumerate(indice["secciones"]):
        obra = indice["obras"][o]
        if obra["area"] == "apologetica":
            out.setdefault(obra["id"], []).append((titulo, "\n\n".join(textos[str(i)])))
    return out


def leer(obra):
    p = DIR / f"{obra}.json"
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else {}


def vigentes(obra, secs):
    """{sección: español} de lo traducido sobre el mismo inglés de ahora."""
    hechas = leer(obra)
    return {n: hechas[str(n)]["es"] for n, (_, en) in enumerate(secs) if str(n) in hechas and hechas[str(n)]["en"] == huella(en)}


def publicar(dest):
    """Para build_teologia.py --publicar: dest/es/<obra>/<k>.json.gz = {"<sección>": español}."""
    total = 0
    for obra, secs in secciones().items():
        shards = {}
        for n, es in vigentes(obra, secs).items():
            shards.setdefault(n // SHARD_ES, {})[str(n)] = es
            total += 1
        for k, datos in shards.items():
            p = Path(dest) / "es" / obra / f"{k}.json.gz"
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_bytes(gzip.compress(json.dumps(datos, ensure_ascii=False, separators=(",", ":")).encode(), 9, mtime=0))
    print(f"Clásicos de apologética: {total} partes traducidas de antemano")


def parrafos(t):
    return [p for p in t.split("\n\n") if p.strip()]


def problemas(en, es):
    out = []
    pe, ps = parrafos(en), parrafos(es)
    # Se quitan los números de página y encabezados repetidos del libro escaneado, y se unen los párrafos que el salto de
    # página partió a mitad de frase; se quita el aviso de Project Gutenberg: puede haber alguno menos.
    cortos = sum(
        len(p.split()) <= 8 or not FIN_FRASE.search(p) or "Gutenberg" in p or sig[:1].islower()
        for p, sig in zip(pe, pe[1:] + [""])
    )
    if not len(pe) - cortos <= len(ps) <= len(pe):
        out.append(f"párrafos {len(pe)} → {len(ps)}")
    largo = len(es) / max(1, len(en))
    if not 0.8 <= largo <= 1.6:
        out.append(f"largo raro ({largo:.2f})")
    ingles = len(INGLES.findall(es))
    if ingles > 3:
        out.append(f"{ingles} palabras inglesas")
    if es.startswith("---"):
        out.append("sobra la línea «--- …»")
    return out


def lote(salida, tope):
    salida.mkdir(parents=True, exist_ok=True)
    for obra, secs in secciones().items():
        hechas = vigentes(obra, secs)
        lotes, w = [[]], 0
        for n, (titulo, en) in enumerate(secs):
            if n in hechas:
                continue
            if w >= tope:
                lotes.append([])
                w = 0
            lotes[-1].append(f"=== apologetica {obra} {n} en:{huella(en)}\n--- {titulo}\n{en.strip()}\n\n")
            w += len(en.split())
        for k, partes in enumerate(x for x in lotes if x):
            (salida / f"{obra}-{k:02d}.txt").write_text("".join(partes), encoding="utf-8")
        print(f"{obra}: {len([x for x in lotes if x])} lotes")


def guardar(archivos):
    todas = secciones()
    n, malos, nuevas = 0, [], {}
    for a in archivos:
        partes = CABECERA.split(Path(a).read_text(encoding="utf-8"))
        for i in range(1, len(partes), 4):
            obra, k, h, es = partes[i], int(partes[i + 1]), partes[i + 2], partes[i + 3].strip()
            secs = todas.get(obra, [])
            if k >= len(secs) or huella(secs[k][1]) != h:
                malos.append(f"{obra} {k}: no existe o el inglés cambió")
                continue
            pr = problemas(secs[k][1], es)
            if pr:
                malos.append(f"{obra} {k}: {', '.join(pr)} (no se guardó)")
                continue
            nuevas.setdefault(obra, {})[str(k)] = {"en": h, "es": es}
            n += 1
    DIR.mkdir(parents=True, exist_ok=True)
    for obra, datos in nuevas.items():
        juntas = {**leer(obra), **datos}
        orden = {k: juntas[k] for k in sorted(juntas, key=int)}
        (DIR / f"{obra}.json").write_text(json.dumps(orden, ensure_ascii=False, indent=0) + "\n", encoding="utf-8")
    print(f"Guardadas {n}")
    for m in malos:
        print("  revisar", m)
    return not malos


def estado():
    for obra, secs in secciones().items():
        hechas = vigentes(obra, secs)
        print(f"{obra}: {len(hechas)} de {len(secs)} partes")


if __name__ == "__main__":
    a = sys.argv[1:]
    cmd = a[0] if a else "estado"
    if cmd == "lote":
        lote(Path(a[a.index("--salida") + 1] if "--salida" in a else "/tmp/lotes"), int(a[a.index("--palabras") + 1]) if "--palabras" in a else 11000)
    elif cmd == "guardar":
        sys.exit(0 if guardar(a[1:]) else 1)
    else:
        estado()
