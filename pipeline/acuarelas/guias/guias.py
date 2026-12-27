"""Dibujos guía de lo que el modelo no cuenta bien (copas del candelero, panes, alas de los querubines).

Son esquemas propios, exactos según el texto, que generar.py pasa como imagen de partida (image_input) para que el
modelo los vuelva a pintar en acuarela sin cambiar el número de piezas. Uso: python3 guias.py (deja los .svg aquí) y node png.mjs (los pasa a .png).
"""
import math
from pathlib import Path

AQUI = Path(__file__).resolve().parent
ORO = '#c9a13b'
OSC = '#7a5a12'


def flor(x, y, s=1.0):
    """Copa en forma de flor de almendro con su manzana (botón) debajo: Éx 25:33."""
    return (
        f'<circle cx="{x}" cy="{y + 16 * s}" r="{8 * s}" fill="{ORO}" stroke="{OSC}" stroke-width="2"/>'
        f'<path d="M{x - 13 * s},{y - 12 * s} Q{x - 10 * s},{y + 6 * s} {x},{y + 8 * s} Q{x + 10 * s},{y + 6 * s} {x + 13 * s},{y - 12 * s} '
        f'Q{x + 6 * s},{y - 4 * s} {x},{y - 14 * s} Q{x - 6 * s},{y - 4 * s} {x - 13 * s},{y - 12 * s}Z" fill="{ORO}" stroke="{OSC}" stroke-width="2"/>'
    )


def candelero():
    cx, top = 400, 140
    out = [f'<rect width="800" height="600" fill="#f3ead8"/>']
    radios = [90, 180, 270]
    for r in radios:  # brazos en semicírculo, las puntas a la misma altura
        out.append(f'<path d="M{cx - r},{top} A{r},{r} 0 0 0 {cx + r},{top}" fill="none" stroke="{ORO}" stroke-width="12"/>')
    out.append(f'<rect x="{cx - 7}" y="{top}" width="14" height="{560 - top}" fill="{ORO}"/>')
    out.append(f'<ellipse cx="{cx}" cy="562" rx="90" ry="18" fill="{ORO}" stroke="{OSC}" stroke-width="2"/>')
    for r in radios:  # una manzana debajo de cada par de brazos (Éx 25:35)
        out.append(f'<circle cx="{cx}" cy="{top + r}" r="12" fill="{ORO}" stroke="{OSC}" stroke-width="2"/>')
        for lado in (-1, 1):  # tres copas por brazo (Éx 25:33)
            for ang in (22, 45, 68):
                a = math.radians(ang)
                out.append(flor(cx + lado * r * math.sin(a), top + r * math.cos(a) - 18, 0.9))
    for y in (top + 45, top + 135, top + 225, top + 330):  # cuatro copas en la caña (Éx 25:34)
        out.append(flor(cx, y, 0.9))
    for x in [cx - r for r in radios[::-1]] + [cx] + [cx + r for r in radios]:  # siete lámparas (Éx 25:37)
        out.append(f'<path d="M{x - 18},{top - 4} L{x + 18},{top - 4} L{x + 24},{top - 16} L{x - 24},{top - 16}Z" fill="{ORO}" stroke="{OSC}" stroke-width="2"/>')
        out.append(f'<path d="M{x},{top - 42} Q{x + 8},{top - 26} {x},{top - 18} Q{x - 8},{top - 26} {x},{top - 42}Z" fill="#f2b33d"/>')
    return out


def panes():
    out = ['<rect width="800" height="600" fill="#efe3c8"/>']
    # mesa de 2 × 1 codos y 1½ de alto, vista de tres cuartos
    for x, y in ((135, 300), (555, 300)):  # patas de atrás, detrás del tablero
        out.append(f'<rect x="{x - 8}" y="{y}" width="16" height="170" fill="#a8812a" stroke="{OSC}" stroke-width="2"/>')
    out.append(f'<path d="M120,300 L560,300 L680,380 L240,380Z" fill="{ORO}" stroke="{OSC}" stroke-width="3"/>')
    out.append(f'<path d="M240,380 L680,380 L680,398 L240,398Z" fill="#b38a2c" stroke="{OSC}" stroke-width="2"/>')
    for x, y in ((250, 398), (670, 398)):
        out.append(f'<rect x="{x - 8}" y="{y}" width="16" height="170" fill="{ORO}" stroke="{OSC}" stroke-width="2"/>')
    for x0 in (290, 470):  # dos hileras de seis (Lv 24:6)
        for i in range(6):
            y = 330 - i * 22
            out.append(f'<ellipse cx="{x0}" cy="{y}" rx="70" ry="20" fill="#d9b483" stroke="#8a5d2b" stroke-width="2"/>')
        out.append(f'<ellipse cx="{x0}" cy="{330 - 6 * 22 + 6}" rx="22" ry="8" fill="#ffffff" stroke="#999" stroke-width="1"/>')
    return out


def querubines():
    # Corte de frente del Lugar Santísimo (20 × 20 codos; 1 codo = 25 px): dos querubines de 10 codos, cada ala de 5
    # codos; las cuatro alas en una sola línea de pared a pared, tocándose en el centro (1 R 6:23-27).
    out = ['<rect width="800" height="600" fill="#f3ead8"/>']
    x0, y0, lado = 150, 50, 500
    out.append(f'<rect x="{x0}" y="{y0}" width="{lado}" height="{lado}" fill="#e2c46f" stroke="{OSC}" stroke-width="6"/>')
    for x in (x0 + 40, x0 + lado - 40):  # palmeras talladas en la pared (1 R 6:29)
        out.append(f'<line x1="{x}" y1="{y0 + 60}" x2="{x}" y2="{y0 + 160}" stroke="#b8963c" stroke-width="5"/>')
    piso = y0 + lado
    alto = lado // 2
    for cx in (x0 + lado // 4, x0 + 3 * lado // 4):
        out.append(f'<rect x="{cx - 20}" y="{piso - alto + 40}" width="40" height="{alto - 40}" rx="14" fill="{ORO}" stroke="{OSC}" stroke-width="2"/>')
        out.append(f'<circle cx="{cx}" cy="{piso - alto + 22}" r="22" fill="{ORO}" stroke="{OSC}" stroke-width="2"/>')
        y = piso - alto + 60
        for lado_ala in (-1, 1):
            x2 = cx + lado_ala * lado // 4
            out.append(f'<path d="M{cx},{y} L{x2},{y - 12} L{x2},{y + 14} L{cx},{y + 30}Z" fill="#e7c252" stroke="{OSC}" stroke-width="2"/>')
    out.append(f'<rect x="{x0 + lado // 2 - 45}" y="{piso - 50}" width="90" height="50" fill="{ORO}" stroke="{OSC}" stroke-width="2"/>')
    return out


def main():
    dibujos = {'realia-4.3.4': candelero(), 'realia-4.3.5.1': panes(), 'realia-4.1.2': querubines()}
    for id_, partes in dibujos.items():
        svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">{"".join(partes)}</svg>'
        (AQUI / f'{id_}.svg').write_text(svg, encoding='utf-8')
        print(f'✓ {id_}.svg')


if __name__ == '__main__':
    main()
