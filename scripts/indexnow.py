"""Avisa a IndexNow (Bing y los demás) de las páginas de zarzabiblia.com. Lo corre .github/workflows/indexnow.yml.

Sin TODAS=true manda la portada, /llms.txt, /personajes, cada estudio de src/lib/estudiosReel.json y las fichas con lecciones. Con TODAS=true lee el índice
del sitemap y manda todas sus direcciones en tandas de 10.000 (el máximo de IndexNow por pedido).
La llave es el nombre del único public/<32 hex>.txt.
"""
import json
import os
import re
import sys
import urllib.request
from pathlib import Path

SITIO = "https://zarzabiblia.com"
RAIZ = Path(__file__).resolve().parent.parent


def llave() -> str:
    for f in (RAIZ / "public").glob("*.txt"):
        if re.fullmatch(r"[0-9a-f]{32}", f.stem) and f.read_text().strip() == f.stem:
            return f.stem
    sys.exit("No hay llave de IndexNow en public/")


def leer(url: str) -> str:
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "zarza-indexnow"}), timeout=60) as r:
        return r.read().decode("utf-8")


def del_sitemap() -> list[str]:
    urls: list[str] = []
    for parte in re.findall(r"<loc>([^<]+)</loc>", leer(f"{SITIO}/sitemap.xml")):
        urls += re.findall(r"<loc>([^<]+)</loc>", leer(parte))
    return urls


def basicas() -> list[str]:
    estudios = json.loads((RAIZ / "src/lib/estudiosReel.json").read_text(encoding="utf-8"))
    personajes = sorted(f.stem for f in (RAIZ / "pipeline" / "personajes").glob("*.json"))
    return ([f"{SITIO}/", f"{SITIO}/llms.txt", f"{SITIO}/personajes"] + [f"{SITIO}/estudio/{p}" for p in estudios]
            + [f"{SITIO}/ficha/{p}" for p in personajes])


def avisar(urls: list[str], clave: str) -> None:
    cuerpo = json.dumps({
        "host": "zarzabiblia.com",
        "key": clave,
        "keyLocation": f"{SITIO}/{clave}.txt",
        "urlList": urls,
    }).encode("utf-8")
    pedido = urllib.request.Request(
        "https://api.indexnow.org/indexnow", data=cuerpo, method="POST",
        headers={"Content-Type": "application/json; charset=utf-8"},
    )
    with urllib.request.urlopen(pedido, timeout=60) as r:
        print(f"IndexNow: {len(urls)} direcciones → {r.status}")


def main() -> None:
    clave = llave()
    urls = del_sitemap() if os.environ.get("TODAS") == "true" else basicas()
    urls = list(dict.fromkeys(urls))
    for i in range(0, len(urls), 10_000):
        avisar(urls[i:i + 10_000], clave)


if __name__ == "__main__":
    main()
