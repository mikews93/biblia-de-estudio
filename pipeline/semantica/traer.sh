#!/bin/sh
# Trae los vectores semánticos de las versiones del repositorio a public/data/ (de ahí pasan a dist/data/, que leen
# api/_semantica.ts y api/_biblioteca.ts). Si no se pueden descargar, no detiene la construcción:
# - «semantica-vectores-v1» (acción «Vectores semánticos»): los versículos; sin ellos la búsqueda rápida es solo por
#   palabras.
# - «biblioteca-vectores-v2» (acción «Vectores de la biblioteca»): sermones, teología, ISBE, Torrey y comentarios, en 4
#   bits por dimensión (la v1, en int8 y sin comentarios, queda para compilaciones viejas); sin ellos la IA
#   no tiene la búsqueda por significado en la biblioteca y sigue con sus otras herramientas.
set -u
# traer <versión> <carpeta> <archivos…>
traer() {
  BASE="https://github.com/mikews93/biblia-de-estudio/releases/download/$1"
  NOMBRE="$2"
  DIR="public/data/$2"
  shift 2
  mkdir -p "$DIR"
  for f in "$@"; do
    if ! curl -sfL --retry 3 -o "$DIR/$f.tmp" "$BASE/$f"; then
      echo "Aviso: no se pudieron traer los vectores de $NOMBRE ($f)."
      rm -f "$DIR"/*.tmp
      return 0
    fi
  done
  for f in "$@"; do mv "$DIR/$f.tmp" "$DIR/$f"; done
  echo "Vectores de $NOMBRE: $(du -sh "$DIR" | cut -f1)"
}
traer semantica-vectores-v1 semantica meta.json vectores.i8 escalas.f32
traer biblioteca-vectores-v2 biblioteca meta.json vectores.u4 cuant.f32
