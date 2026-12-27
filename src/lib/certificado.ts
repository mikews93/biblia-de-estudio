// El certificado de «La Biblia en un año» (Mike, 2026-12-27: certificado al terminar). Es un solo dibujo en SVG que la
// app enseña con SvgXml y que la web convierte en PNG para compartir: así no hay dos versiones que se desacomoden.
// Siempre en papel claro, aunque la app esté en oscuro, porque es una imagen para guardar.

import { HITOS_HISTORIA } from './sellosBibliaAnio';

export const CERTIFICADO = { width: 1080, height: 1350 };

const NOCHE = '#0F231D';
const VERDE = '#24493E';
const CREMA = '#F6EEDC';
const CREMA_SUAVE = '#CFC6B2';
const VINO = '#8E2F2F';
const SERIF = 'Georgia, &quot;Iowan Old Style&quot;, &quot;Times New Roman&quot;, serif';
const SANS = 'system-ui, -apple-system, &quot;Segoe UI&quot;, Roboto, sans-serif';

const escapar = (t: string) =>
  t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

/** «31 de diciembre de 2027», sin depender de Intl (Hermes puede no traer los meses en español). */
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export function fechaLarga(fecha: string) {
  const [a, m, d] = fecha.slice(0, 10).split('-').map(Number);
  if (!a || !m || !d) return '';
  return `${d} de ${MESES[m - 1]} de ${a}`;
}

/** Parte un texto en líneas de hasta `max` letras, sin cortar palabras. */
export function lineas(texto: string, max: number) {
  const out: string[] = [];
  let linea = '';
  for (const p of texto.split(/\s+/).filter(Boolean)) {
    const otra = linea ? `${linea} ${p}` : p;
    if (otra.length > max && linea) {
      out.push(linea);
      linea = p;
    } else linea = otra;
  }
  if (linea) out.push(linea);
  return out;
}

export type DatosCertificado = { nombre: string; fecha: string; dias: number };

/** Una hoja de laurel: elipse girada en (x, y). */
const hoja = (x: number, y: number, a: number, l = 26) =>
  `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${l / 2}" ry="${(l / 5).toFixed(1)}" transform="rotate(${a.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)})" fill="url(#oro)"/>`;

/** Una rama de laurel en arco alrededor de (cx, cy), de un lado (lado = 1 derecha, -1 izquierda). */
function laurel(cx: number, cy: number, r: number, lado: 1 | -1) {
  const out: string[] = [];
  const n = 9;
  for (let i = 0; i < n; i++) {
    // De abajo hacia arriba por el costado: de 100° a 200° (izquierda) o espejo a la derecha
    const t = 112 + (i / (n - 1)) * 86;
    const ang = ((lado === -1 ? t : 180 - t) * Math.PI) / 180;
    const x = cx + Math.cos(ang) * r;
    const y = cy + Math.sin(ang) * r;
    const tang = (ang * 180) / Math.PI + (lado === -1 ? 90 : -90);
    out.push(hoja(x + Math.cos(ang) * 12, y + Math.sin(ang) * 12, tang + 35 * lado, 30 - i));
    out.push(hoja(x - Math.cos(ang) * 12, y - Math.sin(ang) * 12, tang - 35 * lado, 30 - i));
  }
  const a0 = ((lado === -1 ? 112 : 68) * Math.PI) / 180;
  const a1 = ((lado === -1 ? 198 : -18) * Math.PI) / 180;
  const p = (a: number) => `${(cx + Math.cos(a) * r).toFixed(1)} ${(cy + Math.sin(a) * r).toFixed(1)}`;
  out.unshift(`<path d="M${p(a0)} A${r} ${r} 0 0 ${lado === -1 ? 1 : 0} ${p(a1)}" stroke="url(#oro)" stroke-width="3" fill="none"/>`);
  return out.join('');
}

/** Un adorno de esquina: dos trazos dorados y un rombo. sx, sy = 1 o -1 según la esquina. */
function esquina(x: number, y: number, sx: number, sy: number) {
  const P = (dx: number, dy: number) => `${x + dx * sx} ${y + dy * sy}`;
  return `<path d="M${P(0, 90)} L${P(0, 18)} Q${P(0, 0)} ${P(18, 0)} L${P(90, 0)}" stroke="url(#oro)" stroke-width="3" fill="none"/>
<path d="M${P(14, 60)} L${P(14, 26)} Q${P(14, 14)} ${P(26, 14)} L${P(60, 14)}" stroke="url(#oro)" stroke-width="1.5" fill="none" opacity="0.7"/>
<path d="M${P(30, 22)} L${P(38, 30)} L${P(30, 38)} L${P(22, 30)} Z" fill="url(#oro)"/>`;
}

/** El certificado entero, 1080 × 1350 (4:5, cabe en el muro, en Historias con margen y en WhatsApp). */
export function certificadoSvg({ nombre, fecha, dias }: DatosCertificado) {
  const { width: W, height: H } = CERTIFICADO;
  const c = W / 2;
  const final = HITOS_HISTORIA[HITOS_HISTORIA.length - 1].sello.versiculo!;
  const quien = nombre.trim() || 'Quien leyó con nosotros';
  const tamNombre = Math.max(50, Math.min(92, Math.round(1600 / Math.max(quien.length, 12))));

  // El emblema: rayos de luz, doce sellos en anillo (las doce etapas) y el Alfa y la Omega en el centro.
  const cy = 560;
  const rayos = Array.from({ length: 72 }, (_, i) => {
    const a = (i / 72) * Math.PI * 2;
    const r1 = 150;
    const r2 = i % 2 ? 205 : 245;
    return `M${(c + Math.cos(a) * r1).toFixed(1)} ${(cy + Math.sin(a) * r1).toFixed(1)}L${(c + Math.cos(a) * r2).toFixed(1)} ${(cy + Math.sin(a) * r2).toFixed(1)}`;
  }).join('');
  const sellos = Array.from({ length: 12 }, (_, i) => {
    const a = -Math.PI / 2 + (i / 12) * Math.PI * 2;
    const x = c + Math.cos(a) * 128;
    const y = cy + Math.sin(a) * 128;
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="17" fill="${NOCHE}" stroke="url(#oro)" stroke-width="3"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="6" fill="url(#oro)"/>`;
  }).join('');

  const texto = (y: number, t: string, attrs: string) =>
    `<text x="${c}" y="${y}" text-anchor="middle" ${attrs}>${escapar(t)}</text>`;
  const verso = lineas(`«${final.texto}»`, 42);
  const yVerso = 1096;
  const yFecha = 1268;

  // El sello de lacre, abajo a la derecha, con su cinta.
  const lx = W - 190;
  const ly = H - 210;
  const festones = Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2;
    return `<circle cx="${(lx + Math.cos(a) * 56).toFixed(1)}" cy="${(ly + Math.sin(a) * 56).toFixed(1)}" r="9" fill="${VINO}"/>`;
  }).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs>
<radialGradient id="fondo" cx="50%" cy="40%" r="75%"><stop offset="0" stop-color="${VERDE}"/><stop offset="1" stop-color="${NOCHE}"/></radialGradient>
<linearGradient id="oro" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F7E4A6"/><stop offset="0.35" stop-color="#D9AE52"/><stop offset="0.6" stop-color="#A57A26"/><stop offset="1" stop-color="#EBCB7A"/></linearGradient>
<linearGradient id="oroTexto" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FBEBB8"/><stop offset="0.55" stop-color="#E0B85E"/><stop offset="1" stop-color="#B8892F"/></linearGradient>
<radialGradient id="halo" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#F7E4A6" stop-opacity="0.38"/><stop offset="1" stop-color="#F7E4A6" stop-opacity="0"/></radialGradient>
<radialGradient id="lacre" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#B84A40"/><stop offset="1" stop-color="#6E1E1E"/></radialGradient>
</defs>
<rect width="${W}" height="${H}" fill="url(#fondo)"/>
<rect x="36" y="36" width="${W - 72}" height="${H - 72}" rx="6" fill="none" stroke="url(#oro)" stroke-width="4"/>
<rect x="54" y="54" width="${W - 108}" height="${H - 108}" rx="4" fill="none" stroke="url(#oro)" stroke-width="1.2" opacity="0.6"/>
${esquina(54, 54, 1, 1)}${esquina(W - 54, 54, -1, 1)}${esquina(54, H - 54, 1, -1)}${esquina(W - 54, H - 54, -1, -1)}
${texto(150, 'Z A R Z A', `font-family="${SANS}" font-size="24" font-weight="700" fill="url(#oroTexto)" letter-spacing="8"`)}
${texto(206, 'CERTIFICADO DE LECTURA', `font-family="${SANS}" font-size="24" font-weight="600" fill="${CREMA_SUAVE}" letter-spacing="7"`)}
${texto(292, 'La Biblia en un año', `font-family="${SERIF}" font-size="82" fill="${CREMA}"`)}
<circle cx="${c}" cy="${cy}" r="300" fill="url(#halo)"/>
<path d="${rayos}" stroke="url(#oro)" stroke-width="2" opacity="0.45"/>
<circle cx="${c}" cy="${cy}" r="150" fill="${NOCHE}" stroke="url(#oro)" stroke-width="4"/>
<circle cx="${c}" cy="${cy}" r="128" fill="none" stroke="url(#oro)" stroke-width="1.5" opacity="0.6"/>
${sellos}
<circle cx="${c}" cy="${cy}" r="92" fill="${VERDE}" stroke="url(#oro)" stroke-width="2"/>
${texto(cy + 30, 'Α Ω', `font-family="${SERIF}" font-size="86" fill="url(#oroTexto)"`)}
${laurel(c, cy, 184, -1)}${laurel(c, cy, 184, 1)}
${texto(822, 'Se reconoce con alegría que', `font-family="${SERIF}" font-style="italic" font-size="34" fill="${CREMA_SUAVE}"`)}
${texto(910, quien, `font-family="${SERIF}" font-size="${tamNombre}" fill="url(#oroTexto)"`)}
<path d="M220 944 L${c - 24} 944 M${c + 24} 944 L${W - 220} 944" stroke="#D9AE52" stroke-width="2"/>
<path d="M${c} 934 L${c + 10} 944 L${c} 954 L${c - 10} 944 Z" fill="url(#oro)"/>
${texto(1002, 'leyó la Biblia entera, de Génesis a Apocalipsis,', `font-family="${SERIF}" font-size="34" fill="${CREMA}"`)}
${texto(1046, `en los ${dias} días de La Biblia en un año.`, `font-family="${SERIF}" font-size="34" fill="${CREMA}"`)}
${verso.map((l, i) => `<text x="130" y="${yVerso + 26 + i * 40}" font-family="${SERIF}" font-style="italic" font-size="29" fill="${CREMA_SUAVE}">${escapar(l)}</text>`).join('\n')}
<text x="130" y="${yVerso + 26 + verso.length * 40 + 4}" font-family="${SANS}" font-size="19" font-weight="700" fill="url(#oroTexto)" letter-spacing="2">${escapar(`${final.ref.toUpperCase()} · RV1909`)}</text>
<text x="130" y="${yFecha}" font-family="${SANS}" font-size="22" fill="${CREMA_SUAVE}">${escapar(fecha ? `Terminado el ${fechaLarga(fecha)} · zarzabiblia.com` : 'zarzabiblia.com')}</text>
<path d="M${lx - 30} ${ly + 30} L${lx - 58} ${ly + 128} L${lx - 34} ${ly + 112} L${lx - 18} ${ly + 136} L${lx - 4} ${ly + 40} Z" fill="${VINO}"/>
<path d="M${lx + 30} ${ly + 30} L${lx + 58} ${ly + 128} L${lx + 34} ${ly + 112} L${lx + 18} ${ly + 136} L${lx + 4} ${ly + 40} Z" fill="#7A2626"/>
${festones}
<circle cx="${lx}" cy="${ly}" r="58" fill="url(#lacre)"/>
<circle cx="${lx}" cy="${ly}" r="44" fill="none" stroke="#E9A79C" stroke-opacity="0.45" stroke-width="2"/>
<text x="${lx}" y="${ly + 17}" text-anchor="middle" font-family="${SERIF}" font-size="48" font-weight="700" fill="#F3C7BE" fill-opacity="0.85">Z</text>
</svg>`;
}
