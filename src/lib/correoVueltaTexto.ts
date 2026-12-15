// El correo de regreso: a quien tiene cuenta y lleva días sin volver a Zarza (api/_correoVuelta.ts). Tres cosas que
// quizás no alcanzó a ver, con un enlace directo a cada una, y la baja con un toque. Nunca un reproche ni prisa.
// Sin dependencias: lo usan el servidor (que lo envía) y /cuidar (la vista previa antes de enviarlo).
import { datoDelDia } from './datoDelDia';

export const SITIO = 'https://zarzabiblia.com';

export type DatosCorreo = {
  /** El nombre de la cuenta; se usa solo la primera palabra. */
  nombre: string;
  /** El último capítulo que leyó, si lo sabemos: «Juan 3» y su ruta. */
  lectura?: { titulo: string; url: string } | null;
  /** El día del envío («AAAA-MM-DD»): elige el dato que casi nadie nota. */
  hoy: string;
  /** El enlace para no recibir más correos. */
  baja: string;
};

type Punto = { titulo: string; cuerpo: string; enlace: string; boton: string; etiqueta: string };

/** De dónde viene cada visita del correo, para verlo en las visitas web (Web Analytics lo pasa a utm_source). */
const desde = (ruta: string) => `${SITIO}${ruta}${ruta.includes('?') ? '&' : '?'}de=correo-vuelta`;

export function primerNombre(nombre: string) {
  const n = nombre.trim().split(/\s+/)[0] ?? '';
  return n.length > 1 && n.length <= 30 ? n : '';
}

export function puntosCorreo(d: Pick<DatosCorreo, 'hoy' | 'lectura'>): Punto[] {
  const dato = datoDelDia(d.hoy, 3);
  return [
    {
      titulo: dato.titulo,
      cuerpo: dato.intro,
      enlace: desde(dato.url),
      boton: 'Leer el estudio corto',
      etiqueta: dato.serie === 'Pregunta incómoda' ? 'UNA PREGUNTA QUE MUCHOS HACEN' : 'CASI NADIE LO NOTA',
    },
    {
      titulo: 'Escucha un capítulo como pódcast',
      cuerpo: 'Dos voces conversan sobre el capítulo con su contexto y las fuentes. Ideal para el carro o la cocina.',
      enlace: desde(d.lectura ? `/podcast${d.lectura.url}` : '/podcast/juan/3'),
      boton: d.lectura ? `Escuchar ${d.lectura.titulo}` : 'Escuchar Juan 3',
      etiqueta: 'PARA ESCUCHAR',
    },
    {
      titulo: 'Lo que dice el griego y el hebreo',
      cuerpo: 'Toca una palabra de la Biblia y ves la original, lo que significa y cómo se usa en toda la Escritura.',
      enlace: desde('/palabras'),
      boton: 'Ver la historia de una palabra',
      etiqueta: 'EN EL ORIGINAL',
    },
  ];
}

export function correoVuelta(d: DatosCorreo) {
  const n = primerNombre(d.nombre);
  const saludo = n ? `Hola, ${n}:` : 'Hola:';
  const intro =
    'Hace unos días abriste Zarza. Te escribimos para contarte tres cosas que quizás no alcanzaste a ver. Son gratis, sin anuncios, y están ahí cuando tengas un momento.';
  const puntos = puntosCorreo(d);
  const seguir = d.lectura ? { texto: `Seguir con ${d.lectura.titulo}`, enlace: desde(d.lectura.url) } : { texto: 'Abrir Zarza', enlace: desde('/') };
  const firma = 'Con cariño,\nel equipo de Zarza';
  const pie = 'Te escribimos porque tienes una cuenta en Zarza. No te vamos a llenar el correo: como mucho uno al mes.';
  const subject = n ? `${n}, ¿sabías esto de la Biblia?` : '¿Sabías esto de la Biblia?';
  // El texto que algunos correos enseñan junto al asunto, antes de abrirlo.
  const preheader = puntos[0].titulo;

  const text = [
    saludo,
    intro,
    ...puntos.map((p, i) => `${i + 1}. ${p.titulo}\n${p.cuerpo}\n${p.enlace}`),
    `${seguir.texto}: ${seguir.enlace}`,
    `¿Tienes Android? La app: ${SITIO}/play`,
    firma,
    `${pie}\nPara no recibir más: ${d.baja}`,
  ].join('\n\n');

  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const fila = (p: Punto) => `<tr><td style="padding:0 0 22px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #E3E0DB;border-radius:14px"><tr><td style="padding:18px 18px 16px">
<div style="font-size:11px;font-weight:700;letter-spacing:1px;color:#94561A;padding-bottom:6px">${esc(p.etiqueta)}</div>
<div style="font-family:Georgia,serif;font-size:19px;line-height:25px;font-weight:700;color:#1C1B19;padding-bottom:6px">${esc(p.titulo)}</div>
<div style="font-size:15px;line-height:22px;color:#625E58;padding-bottom:12px">${esc(p.cuerpo)}</div>
<a href="${esc(p.enlace)}" style="color:#2A2826;font-weight:700;font-size:15px;text-decoration:underline">${esc(p.boton)} ›</a>
</td></tr></table></td></tr>`;
  const html = `<!doctype html><html lang="es"><head><meta name="color-scheme" content="light only"></head><body style="margin:0;background:#F9F8F6;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1C1B19">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:18px;padding:32px 28px">
<tr><td style="padding-bottom:20px"><img src="${SITIO}/logo192.png" width="40" height="40" alt="" style="border-radius:10px;vertical-align:middle"> <span style="font-family:Georgia,serif;font-size:22px;font-weight:700;vertical-align:middle;padding-left:8px">Zarza</span></td></tr>
<tr><td style="font-size:16px;line-height:24px;padding-bottom:8px">${esc(saludo)}</td></tr>
<tr><td style="font-size:16px;line-height:24px;padding-bottom:24px">${esc(intro)}</td></tr>
${puntos.map(fila).join('\n')}
<tr><td align="center" style="padding:6px 0 22px"><a href="${esc(seguir.enlace)}" style="display:inline-block;background:#2A2826;color:#ffffff;text-decoration:none;font-weight:700;font-size:16px;padding:14px 26px;border-radius:26px">${esc(seguir.texto)}</a></td></tr>
<tr><td align="center" style="font-size:14px;color:#625E58;padding-bottom:24px">¿Tienes Android? <a href="${SITIO}/play?de=correo-vuelta" style="color:#2A2826;font-weight:700">Instala la app</a></td></tr>
<tr><td style="font-size:16px;line-height:24px;white-space:pre-line">${esc(firma)}</td></tr>
</table>
<p style="max-width:520px;font-size:12px;line-height:18px;color:#625E58;margin:16px auto 0">${esc(pie)} <a href="${esc(d.baja)}" style="color:#625E58">No recibir más correos</a>.</p>
</td></tr></table></body></html>`;
  return { subject, text, html };
}
