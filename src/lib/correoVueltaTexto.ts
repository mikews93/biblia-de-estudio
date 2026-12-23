// El correo de regreso: a quien tiene cuenta y lleva días sin volver a Zarza (api/_correoVuelta.ts). Abre con una
// portada oscura y un estudio corto de los que casi nadie nota, con su palabra en griego o hebreo en grande; deja el
// final para la app, y suma el pódcast y la historia de una palabra. Nunca un reproche ni prisa; la baja con un toque.
// Sin dependencias: lo usan el servidor (que lo envía) y /cuidar (la vista previa antes de enviarlo).
import estudios from './estudiosReel.json';
import { NO_EN_AVISO, numeroDia } from './datoDelDia';

export const SITIO = 'https://zarzabiblia.com';

export type DatosCorreo = {
  /** El nombre de la cuenta; se usa solo la primera palabra. */
  nombre: string;
  /** El último capítulo que leyó, si lo sabemos: «Juan 3» y su ruta. */
  lectura?: { titulo: string; url: string } | null;
  /** El día del envío («AAAA-MM-DD»): elige el estudio. */
  hoy: string;
  /** El enlace para no recibir más correos. */
  baja: string;
};

type Bloque = { tipo: string; kicker?: string; titulo?: string; cuerpo?: string; palabra?: string; translit?: string; strong?: string; significa?: string };
type Estudio = { serie: string; titulo: string; intro: string; bloques: Bloque[] };
const TODOS = estudios as Record<string, Estudio>;

/** Los estudios que tienen una palabra original: son los que más lucen en un correo. */
const CON_PALABRA = Object.keys(TODOS).filter((k) => !NO_EN_AVISO.has(k) && TODOS[k].bloques.some((b) => b.tipo === 'palabra'));

export type EstudioCorreo = {
  clave: string;
  serie: string;
  titulo: string;
  intro: string;
  palabra: { palabra: string; translit: string; strong: string; significa: string; cuerpo: string; hebreo: boolean } | null;
  sigue: { kicker: string; titulo: string; cuerpo: string } | null;
};

/** El estudio del correo: en diciembre el de la Navidad (y los magos desde el 21); el resto del año cambia cada mes. */
export function estudioDelCorreo(hoy: string): EstudioCorreo {
  const [a, m, d] = hoy.split('-').map(Number);
  let clave = CON_PALABRA[((a * 12 + m) % CON_PALABRA.length + CON_PALABRA.length) % CON_PALABRA.length];
  if (m === 12 || (m === 1 && d <= 6)) clave = m === 12 && d <= 20 ? 'meson' : 'magos';
  if (!TODOS[clave]) clave = CON_PALABRA[numeroDia(hoy) % CON_PALABRA.length];
  const e = TODOS[clave];
  const p = e.bloques.find((b) => b.tipo === 'palabra');
  const t = e.bloques.find((b) => b.tipo === 'texto' && b.titulo && b.cuerpo);
  return {
    clave,
    serie: e.serie,
    titulo: e.titulo,
    intro: e.intro,
    palabra: p
      ? { palabra: p.palabra ?? '', translit: p.translit ?? '', strong: p.strong ?? '', significa: p.significa ?? '', cuerpo: p.cuerpo ?? '', hebreo: (p.strong ?? '').startsWith('H') }
      : null,
    sigue: t ? { kicker: t.kicker ?? '', titulo: t.titulo!, cuerpo: recortar(t.cuerpo!, 190) } : null,
  };
}

/** Corta en una palabra y deja los puntos suspensivos: el resto se lee en la app. */
function recortar(s: string, max: number) {
  if (s.length <= max) return s;
  const corte = s.slice(0, max);
  return `${corte.slice(0, corte.lastIndexOf(' ')).replace(/[,;:.\s]+$/, '')}…`;
}

/** De dónde viene cada visita del correo, para verlo en las visitas web (Web Analytics lo pasa a utm_source). */
const desde = (ruta: string) => `${SITIO}${ruta}${ruta.includes('?') ? '&' : '?'}de=correo-vuelta`;

export function primerNombre(nombre: string) {
  const n = nombre.trim().split(/\s+/)[0] ?? '';
  return n.length > 1 && n.length <= 30 ? n : '';
}

export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// La paleta de la app: grafito, y ámbar solo en lo que se toca o se destaca.
export const C = { noche: '#1C1B19', grafito: '#2A2826', humo: '#CFC9C0', gris: '#625E58', borde: '#E7E2DA', papel: '#FBF7F0', ambar: '#E39B3B', ambarOscuro: '#94561A', fondo: '#ECE8E2' };
export const SERIF = "Georgia,'Times New Roman',serif";
export const SANS = "-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

export function correoVuelta(d: DatosCorreo) {
  const n = primerNombre(d.nombre);
  const e = estudioDelCorreo(d.hoy);
  const etiqueta = e.serie === 'Pregunta incómoda' || e.serie === 'Preguntas sobre Jesús' || e.serie === 'Preguntas sobre la Biblia' ? 'UNA PREGUNTA QUE MUCHOS HACEN' : 'CASI NADIE LO NOTA';
  const estudio = desde(`/estudio/${e.clave}`);
  const podcast = { enlace: desde(d.lectura ? `/podcast${d.lectura.url}` : '/podcast/juan/3'), boton: d.lectura ? `Escuchar ${d.lectura.titulo}` : 'Escuchar Juan 3' };
  const palabras = desde('/palabras');
  const seguir = d.lectura ? { texto: `Seguir con ${d.lectura.titulo}`, enlace: desde(d.lectura.url) } : { texto: 'Abrir Zarza', enlace: desde('/') };
  const saludo = n ? `Hola, ${n}` : 'Hola';
  const intro = 'Hace unos días abriste Zarza. Te guardamos algo que casi nadie nota cuando lee la Biblia:';
  const firma = 'Con cariño,\nel equipo de Zarza';
  const pie = 'Te escribimos porque tienes una cuenta en Zarza. No te vamos a llenar el correo: como mucho uno al mes.';
  const subject = n ? `${n}, ¿sabías esto de la Biblia?` : '¿Sabías esto de la Biblia?';
  const preheader = e.palabra ? `${e.palabra.palabra} (${e.palabra.translit}): ${e.titulo}` : e.titulo;

  const text = [
    `${saludo}:`,
    intro,
    `${etiqueta}\n${e.titulo}\n${e.intro}`,
    e.palabra ? `La palabra original: ${e.palabra.palabra} (${e.palabra.translit}, ${e.palabra.strong})\n${e.palabra.significa}\n${e.palabra.cuerpo}` : '',
    e.sigue ? `${e.sigue.titulo}\n${e.sigue.cuerpo}` : '',
    `Descubre el resto: ${estudio}`,
    `También en Zarza:\n- Un capítulo como pódcast, dos voces que conversan con el contexto y las fuentes: ${podcast.enlace}\n- La historia de una palabra en griego o hebreo: ${palabras}`,
    `${seguir.texto}: ${seguir.enlace}`,
    `¿Tienes Android? La app: ${SITIO}/play?de=correo-vuelta`,
    firma,
    `${pie}\nPara no recibir más: ${d.baja}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const palabra = e.palabra
    ? `<tr><td style="padding:0 28px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${C.papel}" style="background:${C.papel};border:1px solid ${C.borde};border-radius:18px;margin-top:-22px">
<tr><td align="center" style="padding:28px 22px 8px;font-family:${SANS};font-size:11px;font-weight:700;letter-spacing:2px;color:${C.ambarOscuro}">LA PALABRA ORIGINAL</td></tr>
<tr><td align="center" ${e.palabra.hebreo ? 'dir="rtl" ' : ''}style="padding:4px 16px 2px;font-family:${SERIF};font-size:52px;line-height:64px;color:${C.ambarOscuro}">${esc(e.palabra.palabra)}</td></tr>
<tr><td align="center" style="padding:0 16px 14px;font-family:${SERIF};font-size:18px;font-style:italic;color:${C.gris}">${esc(e.palabra.translit)}${e.palabra.strong ? ` <span style="font-family:${SANS};font-style:normal;font-size:11px;font-weight:700;letter-spacing:1px;color:${C.gris};border:1px solid ${C.borde};border-radius:10px;padding:2px 8px;margin-left:6px">${esc(e.palabra.strong)}</span>` : ''}</td></tr>
<tr><td align="center" style="padding:0 26px 16px;font-family:${SERIF};font-size:19px;line-height:27px;font-weight:700;color:${C.noche}">${esc(e.palabra.significa)}</td></tr>
<tr><td style="padding:0 26px 26px;font-family:${SANS};font-size:15px;line-height:23px;color:${C.gris}">${esc(e.palabra.cuerpo)}</td></tr>
</table></td></tr>`
    : '';

  const sigue = e.sigue
    ? `<tr><td style="padding:30px 32px 0;font-family:${SANS};font-size:11px;font-weight:700;letter-spacing:2px;color:${C.ambarOscuro}">${esc(e.sigue.kicker.toUpperCase())}</td></tr>
<tr><td style="padding:6px 32px 8px;font-family:${SERIF};font-size:22px;line-height:29px;font-weight:700;color:${C.noche}">${esc(e.sigue.titulo)}</td></tr>
<tr><td style="padding:0 32px;font-family:${SANS};font-size:16px;line-height:25px;color:${C.gris}">${esc(e.sigue.cuerpo)}</td></tr>`
    : '';

  const boton = (texto: string, enlace: string, fondo: string, color: string, borde = fondo) =>
    `<a href="${esc(enlace)}" style="display:inline-block;background:${fondo};color:${color};border:2px solid ${borde};text-decoration:none;font-family:${SANS};font-weight:700;font-size:16px;padding:15px 30px;border-radius:30px">${esc(texto)}</a>`;

  // Cada tarjeta es la celda misma (no una tabla dentro): así las dos de una fila miden lo mismo en todos los correos.
  const mosaico = (glifo: string, titulo: string, cuerpo: string, enlace: string, accion: string) =>
    `<td class="col" width="48%" valign="top" bgcolor="${C.grafito}" style="background:${C.grafito};border-radius:16px;padding:20px 18px">
<div style="width:44px;height:44px;line-height:44px;text-align:center;border-radius:22px;background:${C.noche};color:${C.ambar};font-family:${SERIF};font-size:19px;font-weight:700">${glifo}</div>
<div style="padding:14px 0 6px;font-family:${SERIF};font-size:18px;line-height:23px;font-weight:700;color:#ffffff">${esc(titulo)}</div>
<div style="font-family:${SANS};font-size:14px;line-height:21px;color:${C.humo};padding-bottom:14px">${esc(cuerpo)}</div>
<a href="${esc(enlace)}" style="font-family:${SANS};font-size:14px;font-weight:700;color:${C.ambar};text-decoration:none">${esc(accion)} →</a>
</td>`;

  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light">
<style>@media (max-width:520px){.col{display:block!important;width:auto!important}.hueco{display:block!important;width:auto!important;height:12px!important}.hero h1{font-size:27px!important;line-height:33px!important}}</style></head>
<body style="margin:0;padding:0;background:${C.fondo};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${C.fondo}"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="max-width:560px;background:#ffffff;border-radius:22px;overflow:hidden">
<tr><td class="hero" bgcolor="${C.noche}" style="background:${C.noche};background-image:radial-gradient(ellipse at 50% -10%,rgba(227,155,59,0.42) 0%,rgba(227,155,59,0.12) 38%,rgba(28,27,25,0) 70%);padding:34px 32px 58px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td><img src="${SITIO}/logo192.png" width="38" height="38" alt="" style="border-radius:10px;vertical-align:middle;border:0"><span style="font-family:${SANS};font-size:13px;font-weight:700;letter-spacing:4px;color:${C.ambar};vertical-align:middle;padding-left:12px">ZARZA</span></td></tr></table>
<p style="margin:30px 0 0;font-family:${SANS};font-size:17px;line-height:26px;color:#ffffff;font-weight:700">${esc(saludo)}:</p>
<p style="margin:6px 0 26px;font-family:${SANS};font-size:16px;line-height:25px;color:${C.humo}">${esc(intro)}</p>
<span style="display:inline-block;font-family:${SANS};font-size:11px;font-weight:700;letter-spacing:2px;color:${C.noche};background:${C.ambar};border-radius:12px;padding:5px 12px">${esc(etiqueta)}</span>
<h1 style="margin:16px 0 12px;font-family:${SERIF};font-size:32px;line-height:39px;font-weight:700;color:#ffffff">${esc(e.titulo)}</h1>
<p style="margin:0;font-family:${SERIF};font-size:18px;line-height:28px;font-style:italic;color:${C.humo}">${esc(e.intro)}</p>
</td></tr>
${palabra}
${sigue}
<tr><td align="center" style="padding:28px 32px 8px">${boton('Descubrir el resto →', estudio, C.ambar, C.noche)}</td></tr>
<tr><td align="center" style="padding:0 32px 34px;font-family:${SANS};font-size:13px;color:${C.gris}">Son 2 minutos. Gratis y sin anuncios.</td></tr>
<tr><td style="padding:0 32px"><div style="border-top:1px solid ${C.borde};font-size:0;line-height:0">&nbsp;</div></td></tr>
<tr><td style="padding:28px 32px 14px;font-family:${SANS};font-size:11px;font-weight:700;letter-spacing:2px;color:${C.ambarOscuro}">Y CUANDO TENGAS UN RATO</td></tr>
<tr><td style="padding:0 32px 6px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
${mosaico('▶', 'La Biblia como pódcast', 'Dos voces conversan sobre el capítulo con su contexto y las fuentes. Para el carro o la cocina.', podcast.enlace, podcast.boton)}
<td class="hueco" width="4%" style="font-size:0;line-height:0">&nbsp;</td>
${mosaico('α א', 'La historia de una palabra', 'Toca una palabra y ves la original, lo que significa y dónde más aparece.', palabras, 'Explorar palabras')}
</tr></table></td></tr>
<tr><td align="center" style="padding:20px 32px 10px">${boton(seguir.texto, seguir.enlace, '#ffffff', C.noche, C.noche)}</td></tr>
<tr><td align="center" style="padding:6px 32px 30px;font-family:${SANS};font-size:14px;color:${C.gris}">¿Tienes Android? <a href="${SITIO}/play?de=correo-vuelta" style="color:${C.noche};font-weight:700">Instala la app</a></td></tr>
<tr><td style="padding:0 32px 34px;font-family:${SERIF};font-size:17px;line-height:26px;color:${C.noche};white-space:pre-line">${esc(firma)}</td></tr>
</table>
<p style="max-width:520px;font-family:${SANS};font-size:12px;line-height:18px;color:${C.gris};margin:18px auto 0;text-align:center">${esc(pie)}<br><a href="${esc(d.baja)}" style="color:${C.gris}">No recibir más correos</a></p>
</td></tr></table></body></html>`;
  return { subject, text, html };
}
