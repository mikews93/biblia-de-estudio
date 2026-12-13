#!/bin/sh
# Trae los vectores semánticos de las versiones del repositorio a public/data/ (de ahí pasan a dist/data/, que leen
# api/_semantica.ts y api/_biblioteca.ts). Si no se pueden descargar, no detiene la construcción:
# - «semantica-vectores-v1» (acción «Vectores semánticos»): los versículos; sin ellos la búsqueda rápida es solo por
#   palabras.
# - «biblioteca-vectores-v1» (acción «Vectores de la biblioteca»): sermones, teología, ISBE y Torrey; sin ellos la IA
#   no tiene la búsqueda por significado en la biblioteca y sigue con sus otras herramientas.
set -u
traer() {
  BASE="https://github.com/mikews93/biblia-de-estudio/releases/download/$1"
  DIR="public/data/$2"
  mkdir -p "$DIR"
  for f in meta.json vectores.i8 escalas.f32; do
    if ! curl -sfL --retry 3 -o "$DIR/$f.tmp" "$BASE/$f"; then
      echo "Aviso: no se pudieron traer los vectores de $2 ($f)."
      rm -f "$DIR"/*.tmp
      return 0
    fi
  done
  for f in meta.json vectores.i8 escalas.f32; do mv "$DIR/$f.tmp" "$DIR/$f"; done
  echo "Vectores de $2: $(du -sh "$DIR" | cut -f1)"
}
traer semantica-vectores-v1 semantica
traer biblioteca-vectores-v1 biblioteca
