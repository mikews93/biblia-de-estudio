"""Traducciones hechas de antemano de las descripciones de las fichas (STEPBible TIPNR, CC BY 4.0).

Se traducen en sesiones de Claude, sin gastar la API de la app, y quedan en el repositorio:
pipeline/traducciones/fichas/<id>.md, con una primera línea «<!-- en:<huella> -->» (huella del texto en inglés que se
tradujo). fichas.py mete el texto en la ficha («es») solo si la huella coincide con la descripción actual; si STEPBible
cambia el artículo, la ficha vuelve a traducirse a pedido con /api/comentario como antes.

Uso:
  python3 pipeline/traducciones_fichas.py lote --desde 0 --cuantos 100 > lote.txt   # fichas sin traducir, más citadas primero
  python3 pipeline/traducciones_fichas.py guardar lote-traducido.txt                 # separa un lote traducido en archivos
  python3 pipeline/traducciones_fichas.py revisar                                    # comprueba marcas, párrafos y huellas
  python3 pipeline/traducciones_fichas.py estado

Formato de un lote (el traducido conserva las cabeceras «=== id en:huella» y cambia solo el texto):
  === h1732 en:1a2b3c4d
  <texto>
"""

import hashlib
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DIR = ROOT / "traducciones" / "fichas"
DATA = ROOT.parent / "public" / "data" / "fichas"
MARCA = re.compile(r"⟦[^⟧]*⟧")
CABECERA = re.compile(r"^<!-- en:([0-9a-f]{8}) -->\n")
LOTE = re.compile(r"^=== ([gh]\d{4}[a-z]?) en:([0-9a-f]{8})\s*$", re.M)


def huella(en):
    return hashlib.sha1(en.strip().encode("utf-8")).hexdigest()[:8]


def leer(id_):
    """(huella, texto) de la traducción guardada, o None."""
    p = DIR / f"{id_}.md"
    if not p.exists():
        return None
    s = p.read_text(encoding="utf-8")
    m = CABECERA.match(s)
    if not m:
        raise ValueError(f"{p}: falta la cabecera <!-- en:… -->")
    return m.group(1), s[m.end():].strip()


def traduccion(id_, en):
    """La traducción de la descripción si se hizo sobre este mismo texto en inglés."""
    t = leer(id_)
    return t[1] if t and en and t[0] == huella(en) else None


def problemas(en, es):
    out = []
    if sorted(MARCA.findall(en)) != sorted(MARCA.findall(es)):
        out.append("las marcas ⟦…⟧ no coinciden")
    pe, ps = len([p for p in en.split("\n\n") if p.strip()]), len([p for p in es.split("\n\n") if p.strip()])
    if pe != ps:
        out.append(f"párrafos {pe} → {ps}")
    if not es.strip():
        out.append("vacía")
    largo = len(es) / max(1, len(en))
    if largo < 0.7 or largo > 1.8:
        out.append(f"largo raro ({largo:.2f})")
    ingles = len(re.findall(r"\b(the|and|which|was|were|with|from|that)\b", es))
    if ingles > 2:
        out.append(f"{ingles} palabras inglesas")
    return out


def fichas():
    for p in sorted((DATA / "f").glob("*.json")):
        yield json.loads(p.read_text(encoding="utf-8"))


def por_menciones():
    indice = json.loads((DATA / "indice.json").read_text(encoding="utf-8"))
    return [r[0] for r in indice]


def lote(desde, cuantos):
    pendientes = []
    for id_ in por_menciones():
        f = json.loads((DATA / "f" / f"{id_}.json").read_text(encoding="utf-8"))
        if f.get("en") and not traduccion(id_, f["en"]):
            pendientes.append(f)
    for f in pendientes[desde:desde + cuantos]:
        glos = "; ".join(f"{a} → {b}" for a, b in (f.get("glosario") or {}).items() if a != b)
        print(f"=== {f['id']} en:{huella(f['en'])}")
        print(f"# {f['nombre']}" + (f" | Glosario RV1909: {glos}" if glos else ""))
        print(f["en"].strip())
        print()


def guardar(path):
    s = Path(path).read_text(encoding="utf-8")
    partes = LOTE.split(s)
    DIR.mkdir(parents=True, exist_ok=True)
    n, malos = 0, []
    for i in range(1, len(partes), 3):
        id_, h, texto = partes[i], partes[i + 1], partes[i + 2]
        texto = re.sub(r"^# .*\n", "", texto.strip()).strip()
        f = json.loads((DATA / "f" / f"{id_}.json").read_text(encoding="utf-8"))
        if h != huella(f["en"]):
            malos.append(f"{id_}: el inglés cambió")
            continue
        pr = problemas(f["en"], texto)
        if pr:
            malos.append(f"{id_}: {', '.join(pr)}")
        (DIR / f"{id_}.md").write_text(f"<!-- en:{h} -->\n{texto}\n", encoding="utf-8")
        n += 1
    print(f"Guardadas {n}")
    for m in malos:
        print("  revisar", m)


def revisar():
    total = hechas = viejas = 0
    malos = []
    for f in fichas():
        if not f.get("en"):
            continue
        total += 1
        t = leer(f["id"])
        if not t:
            continue
        if t[0] != huella(f["en"]):
            viejas += 1
            continue
        hechas += 1
        pr = problemas(f["en"], t[1])
        if pr:
            malos.append(f"{f['id']}: {', '.join(pr)}")
    print(f"Traducidas {hechas} de {total} (desactualizadas {viejas})")
    for m in malos:
        print("  revisar", m)
    return not malos


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "estado"
    if cmd == "lote":
        args = dict(zip(sys.argv[2::2], sys.argv[3::2]))
        lote(int(args.get("--desde", 0)), int(args.get("--cuantos", 50)))
    elif cmd == "guardar":
        guardar(sys.argv[2])
    elif cmd in ("revisar", "estado"):
        sys.exit(0 if revisar() else 1)
