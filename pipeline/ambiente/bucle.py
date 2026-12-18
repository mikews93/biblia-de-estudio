"""Pistas de ambiente que no salen de pads.py (Mike, 2026-12-18): grabaciones libres de Freesound (CC0) y ruido suave.

Las deja como las de pads.py: un bucle que empalma sin corte, a -20 dBFS de media (la naturaleza y el ruido más bajo),
con COLA segundos iguales al principio pegados al final (src/lib/ambiente.ts cruza dos reproductores ahí).

  python3 pipeline/ambiente/bucle.py <origen.mp3|wav> <id> [dBFS]   # una grabación → public/audio/ambiente/<id>.mp3
  python3 pipeline/ambiente/bucle.py ruido rosa|marron               # ruido hecho aquí

Imprime «<id> <segundos del bucle>», el número que va en PISTAS (src/lib/ambiente.ts).
"""
import os
import subprocess
import sys

import numpy as np

SR = 44100
COLA = 6.0
EMPALME = 8.0  # segundos del final que se funden con el principio para que el bucle no se note
DEST = os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'audio', 'ambiente')


def leer(origen: str) -> np.ndarray:
    crudo = subprocess.run(
        ['ffmpeg', '-loglevel', 'error', '-i', origen, '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'],
        check=True, capture_output=True).stdout
    return np.frombuffer(crudo, dtype=np.float32).reshape(-1, 2).T.astype(np.float64)


def empalmar(x: np.ndarray, empalme: float = EMPALME) -> np.ndarray:
    """Un bucle de len(x) - empalme: el final se funde (a potencia constante) con el principio."""
    c = int(empalme * SR)
    t = np.linspace(0, np.pi / 2, c)
    y = x[:, : x.shape[1] - c].copy()
    y[:, :c] = x[:, :c] * np.sin(t) + x[:, -c:] * np.cos(t)
    return y


def ruido(color: str, segundos: float = 75.0, semilla: int = 7) -> np.ndarray:
    rng = np.random.default_rng(semilla)
    n = int(segundos * SR)
    blanco = rng.standard_normal((2, n))
    f = np.fft.rfftfreq(n, 1 / SR)
    f[0] = f[1]
    # rosa: 1/f de potencia; marrón: 1/f², más grave y quieto. Sin lo más agudo, que cansa.
    curva = (1 / np.sqrt(f)) if color == 'rosa' else (1 / f)
    curva *= 1 / (1 + (f / 6000) ** 4)
    curva[f < 25] = 0
    x = np.fft.irfft(np.fft.rfft(blanco, axis=1) * curva, n=n, axis=1)
    # Un vaivén lento, como olas lejanas, para que no suene a máquina.
    t = np.arange(n) / SR
    x *= 1 + 0.12 * np.sin(2 * np.pi * t / 15)
    return x


def guardar(y: np.ndarray, id_: str, dbfs: float) -> float:
    y = y * (10 ** (dbfs / 20) / np.sqrt(np.mean(y ** 2)))
    pico = np.max(np.abs(y))
    if pico > 0.95:
        y *= 0.95 / pico
    bucle = y.shape[1] / SR
    z = np.concatenate([y, y[:, : int(COLA * SR)]], axis=1)
    pcm = (np.clip(z, -1, 1) * 32767).astype('<i2').T.tobytes()
    subprocess.run(
        ['ffmpeg', '-y', '-loglevel', 'error', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', '-',
         '-c:a', 'libmp3lame', '-b:a', '112k', os.path.join(DEST, f'{id_}.mp3')],
        input=pcm, check=True)
    return bucle


if __name__ == '__main__':
    if sys.argv[1] == 'ruido':
        color = sys.argv[2]
        y = empalmar(ruido(color))
        print(color, round(guardar(y, color, -26), 2))
    else:
        origen, id_ = sys.argv[1], sys.argv[2]
        dbfs = float(sys.argv[3]) if len(sys.argv) > 3 else -20
        y = empalmar(leer(origen))
        print(id_, round(guardar(y, id_, dbfs), 2))
