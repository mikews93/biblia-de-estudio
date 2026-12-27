// El certificado de «La Biblia en un año» (Mike, 2026-12-27: certificado al terminar). Es un solo dibujo en SVG que la
// app enseña con SvgXml y que la web convierte en PNG para compartir: así no hay dos versiones que se desacomoden.
// Siempre en papel claro, aunque la app esté en oscuro, porque es una imagen para guardar.

import { HITOS_HISTORIA } from './sellosBibliaAnio';

export const CERTIFICADO = { width: 1080, height: 1350 };

const VERDE = '#2F5D50';
const TINTA = '#1F2A27';
const GRIS = '#5E6B66';
const ORO = '#8A6A3A';
const PAPEL = '#FBF7EE';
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

/** El certificado entero, 1080 × 1350 (4:5, cabe en el muro, en Historias con margen y en WhatsApp). */
export function certificadoSvg({ nombre, fecha, dias }: DatosCertificado) {
  const { width: W, height: H } = CERTIFICADO;
  const c = W / 2;
  const final = HITOS_HISTORIA[HITOS_HISTORIA.length - 1].sello.versiculo!;
  const quien = nombre.trim() || 'Quien leyó con nosotros';
  const tamNombre = Math.max(48, Math.min(84, Math.round(1500 / Math.max(quien.length, 12))));

  // El aro del camino, completo: doce tramos con un respiro entre uno y otro.
  const R = 118;
  const cy = 548;
  const tramos = Array.from({ length: 12 }, (_, i) => {
    const sep = (Math.PI / 180) * 6;
    const a0 = -Math.PI / 2 + (i / 12) * Math.PI * 2 + sep / 2;
    const a1 = -Math.PI / 2 + ((i + 1) / 12) * Math.PI * 2 - sep / 2;
    const p = (a: number) => `${(c + Math.cos(a) * R).toFixed(1)} ${(cy + Math.sin(a) * R).toFixed(1)}`;
    return `<path d="M${p(a0)} A${R} ${R} 0 0 1 ${p(a1)}" stroke="${VERDE}" stroke-width="11" stroke-linecap="round" fill="none"/>`;
  }).join('');

  const texto = (y: number, t: string, attrs: string) =>
    `<text x="${c}" y="${y}" text-anchor="middle" ${attrs}>${escapar(t)}</text>`;
  const verso = lineas(`«${final.texto}»`, 40);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<rect width="${W}" height="${H}" fill="${PAPEL}"/>
<rect x="40" y="40" width="${W - 80}" height="${H - 80}" rx="18" fill="none" stroke="${VERDE}" stroke-width="3"/>
<rect x="58" y="58" width="${W - 116}" height="${H - 116}" rx="10" fill="none" stroke="${VERDE}" stroke-opacity="0.35" stroke-width="1.5"/>
${texto(160, 'Z A R Z A', `font-family="${SANS}" font-size="26" font-weight="700" fill="${VERDE}" letter-spacing="6"`)}
${texto(232, 'CERTIFICADO', `font-family="${SANS}" font-size="28" font-weight="700" fill="${ORO}" letter-spacing="9"`)}
${texto(318, 'La Biblia en un año', `font-family="${SERIF}" font-size="74" fill="${TINTA}"`)}
<circle cx="${c}" cy="${cy}" r="${R + 34}" fill="#EAF3EF"/>
${tramos}
${texto(cy + 30, 'Α Ω', `font-family="${SERIF}" font-size="84" fill="${VERDE}"`)}
${texto(770, 'Se reconoce con alegría que', `font-family="${SERIF}" font-style="italic" font-size="34" fill="${GRIS}"`)}
${texto(860, quien, `font-family="${SERIF}" font-size="${tamNombre}" fill="${TINTA}"`)}
<line x1="230" y1="892" x2="${W - 230}" y2="892" stroke="#C9B48A" stroke-width="2"/>
${texto(958, 'leyó la Biblia entera, de Génesis a Apocalipsis,', `font-family="${SERIF}" font-size="34" fill="#3A4643"`)}
${texto(1004, `en los ${dias} días de La Biblia en un año.`, `font-family="${SERIF}" font-size="34" fill="#3A4643"`)}
${verso.map((l, i) => texto(1088 + i * 42, l, `font-family="${SERIF}" font-style="italic" font-size="31" fill="${VERDE}"`)).join('\n')}
${texto(1088 + verso.length * 42 + 6, `${final.ref.toUpperCase()} · RV1909`, `font-family="${SANS}" font-size="20" font-weight="600" fill="${GRIS}" letter-spacing="2"`)}
${texto(1262, fecha ? `Terminado el ${fechaLarga(fecha)} · zarzabiblia.com` : 'zarzabiblia.com', `font-family="${SANS}" font-size="23" fill="${GRIS}"`)}
</svg>`;
}
