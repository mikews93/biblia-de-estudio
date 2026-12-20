"""El sonido al abrir la app en el teléfono (assets/sonidos/espada.wav): una espada que sale de la vaina, por
Hebreos 4:12 («la palabra de Dios es viva y eficaz, y más cortante que toda espada de dos filos»).
Hecho aquí con síntesis, sin derechos de nadie: menos de un segundo y medio.

1. El roce (0 a 0,42 s): ruido que pasa por un filtro de peine (eso lo hace sonar a metal), con un tono
   que sube a medida que la hoja corre, y granos irregulares, porque el roce no es parejo.
2. El filo (desde 0,40 s): cuando la punta sale de la vaina, la hoja vibra libre. Parciales que no son
   armónicos (así suena el metal, no una cuerda), cada uno con un gemelo un poco desafinado para que pulse,
   un golpe brillante al comienzo y una caída de casi un segundo.
3. Una sala pequeña, para que no suene a seco.

Uso: python3 pipeline/espada.py   (necesita numpy)
"""

from pathlib import Path
import wave

import numpy as np

SR = 44100
ROOT = Path(__file__).resolve().parent.parent
rng = np.random.default_rng(412)  # Hebreos 4:12

ROCE = 0.42
FILO_EN = 0.40
LARGO = 1.45


def comb(x: np.ndarray, delay_s: np.ndarray, feedback: float) -> np.ndarray:
    """Filtro de peine con retardo que cambia en el tiempo: resonancias que se mueven, como el metal que roza."""
    out = np.zeros_like(x)
    buf = np.zeros(int(SR * 0.01) + 2)
    w = 0
    size = len(buf)
    for i in range(len(x)):
        d = delay_s[i] * SR
        r = (w - d) % size
        i0 = int(r)
        frac = r - i0
        y = buf[i0] * (1 - frac) + buf[(i0 + 1) % size] * frac
        out[i] = x[i] + feedback * y
        buf[w] = out[i]
        w = (w + 1) % size
    return out


def highpass(x: np.ndarray, hz: float) -> np.ndarray:
    a = np.exp(-2 * np.pi * hz / SR)
    y = np.zeros_like(x)
    prev_x = prev_y = 0.0
    for i, v in enumerate(x):
        prev_y = a * (prev_y + v - prev_x)
        prev_x = v
        y[i] = prev_y
    return y


def roce() -> np.ndarray:
    n = int(ROCE * SR)
    t = np.arange(n) / SR
    ruido = rng.standard_normal(n)
    # El tono del roce sube de unos 1,9 kHz a 3,4 kHz mientras la hoja corre.
    tono = 1900 * (3400 / 1900) ** (t / ROCE)
    metal = comb(ruido * 0.25, 1 / tono, 0.93)
    metal = highpass(metal, 1400)
    # Granos: el roce va a tirones pequeños.
    granos = 0.65 + 0.35 * np.abs(np.sin(2 * np.pi * (38 + 30 * t / ROCE) * t + rng.uniform(0, 6)))
    granos *= 1 + 0.25 * rng.standard_normal(n).cumsum() / np.sqrt(np.arange(1, n + 1)) * 0.1
    sube = (t / ROCE) ** 1.6  # empieza casi en silencio y crece hasta que sale la punta
    env = sube * np.minimum(1, (ROCE - t) / 0.03 + 0.25)
    return metal * granos * env


def filo() -> np.ndarray:
    n = int((LARGO - FILO_EN) * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)
    # Parciales de una hoja: no son múltiplos de una fundamental.
    for f, amp, caida in ((1870, 0.55, 3.2), (3010, 0.8, 4.0), (4420, 0.7, 4.8), (6130, 0.45, 6.0), (8240, 0.3, 8.0), (10900, 0.18, 11.0)):
        for desafino, a in ((0.0, 1.0), (rng.uniform(2.5, 6.0), 0.6)):
            fase = rng.uniform(0, 2 * np.pi)
            out += amp * a * np.sin(2 * np.pi * (f + desafino) * t + fase) * np.exp(-t * caida)
    # El golpe brillante del instante en que sale.
    golpe = highpass(rng.standard_normal(n), 5000) * np.exp(-t * 90) * 0.9
    ataque = np.minimum(1, t / 0.004)
    return (out * 0.33 + golpe) * ataque


def sala(x: np.ndarray, seconds=0.5) -> np.ndarray:
    m = int(seconds * SR)
    ir = rng.standard_normal(m) * np.exp(-np.arange(m) / SR * 9 / seconds)
    ir[0] = 0
    size = len(x) + m
    wet = np.fft.irfft(np.fft.rfft(x, size) * np.fft.rfft(ir, size), size)[: len(x)]
    return wet / (np.max(np.abs(wet)) + 1e-9)


def espada() -> np.ndarray:
    n = int(LARGO * SR)
    out = np.zeros(n)
    r = roce()
    out[: len(r)] += r / (np.max(np.abs(r)) + 1e-9) * 0.55
    f = filo()
    at = int(FILO_EN * SR)
    out[at : at + len(f)] += f / (np.max(np.abs(f)) + 1e-9)
    out = 0.82 * out + 0.22 * sala(out)
    # Sin chasquido al final.
    cola = int(0.12 * SR)
    out[-cola:] *= np.cos(np.linspace(0, np.pi / 2, cola)) ** 2
    return out / np.max(np.abs(out)) * 0.7  # -3 dB: el volumen fino lo pone la app


def write_wav(path: Path, data: np.ndarray):
    path.parent.mkdir(parents=True, exist_ok=True)
    pcm = (np.clip(data, -1, 1) * 32767).astype('<i2')
    with wave.open(str(path), 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


if __name__ == '__main__':
    write_wav(ROOT / 'assets' / 'sonidos' / 'espada.wav', espada())
    print('listo: assets/sonidos/espada.wav')
