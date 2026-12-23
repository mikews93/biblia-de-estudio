// El correo de Navidad (Mike, 2026-12-23): un saludo a todas las cuentas con correo, una sola vez, el 25 de diciembre
// (api/_correoVuelta.ts, correoNavidadAutomatico). La misma portada oscura del post de redes y de la tarjeta de Hoy
// (src/lib/navidad.ts): Lucas 2:11, gracias por el año y una invitación sencilla a leer Lucas 2 o escucharlo.
import { C, esc, primerNombre, SANS, SERIF, SITIO } from './correoVueltaTexto';
import { NAVIDAD } from './navidad';

const desde = (ruta: string) => `${SITIO}${ruta}?de=correo-navidad`;

export function correoNavidad(d: { nombre: string; baja: string }) {
  const n = primerNombre(d.nombre);
  const titulo = n ? `Feliz Navidad, ${n}` : 'Feliz Navidad';
  const subject = `${titulo} ✦`;
  const preheader = 'Os ha nacido hoy un Salvador. Un regalo sencillo para hoy.';
  const leer = desde('/lucas/2');
  const escuchar = desde('/podcast/lucas/2');
  const parrafos = [
    'Gracias por abrir la Biblia con nosotros este año. Cada capítulo que leíste y cada pregunta que hiciste fue para nosotros una alegría.',
    'Esta Navidad te invitamos a algo sencillo: lee Lucas 2 despacio, solo o con tu familia. La noticia que oyeron los pastores sigue siendo para ti: nació el Salvador.',
  ];
  const firma = 'Con cariño,\nel equipo de Zarza';
  const pie = 'Te escribimos porque tienes una cuenta en Zarza.';

  const text = [
    `${titulo}:`,
    `«${NAVIDAD.versiculo}» (${NAVIDAD.cita}, ${NAVIDAD.version})`,
    ...parrafos,
    `Leer Lucas 2: ${leer}`,
    `Escucharlo como pódcast: ${escuchar}`,
    firma,
    `${pie}\nPara no recibir más: ${d.baja}`,
  ].join('\n\n');

  // Las negritas de los párrafos: «Lucas 2» y «nació el Salvador.»
  const resaltar = (s: string) => esc(s).replace('Lucas 2', '<b>Lucas 2</b>').replace('nació el Salvador.', '<b>nació el Salvador.</b>');

  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light">
<style>@media (max-width:520px){.hero h1{font-size:34px!important;line-height:40px!important}}</style></head>
<body style="margin:0;padding:0;background:${C.fondo};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${C.fondo}"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="max-width:560px;background:#ffffff;border-radius:22px;overflow:hidden">
<tr><td class="hero" bgcolor="${C.noche}" style="background:${C.noche};background-image:radial-gradient(ellipse at 50% -10%,rgba(227,155,59,0.42) 0%,rgba(227,155,59,0.12) 38%,rgba(28,27,25,0) 70%);padding:34px 32px 44px">
<img src="${SITIO}/logo192.png" width="38" height="38" alt="" style="border-radius:10px;vertical-align:middle;border:0"><span style="font-family:${SANS};font-size:13px;font-weight:700;letter-spacing:4px;color:${C.ambar};vertical-align:middle;padding-left:12px">ZARZA</span>
<div style="margin-top:34px;font-family:${SERIF};font-size:30px;line-height:30px;color:${C.ambar}">✦</div>
<h1 style="margin:12px 0 18px;font-family:${SERIF};font-size:42px;line-height:48px;font-weight:700;color:#ffffff">${esc(titulo)}</h1>
<p style="margin:0;font-family:${SERIF};font-size:20px;line-height:30px;font-style:italic;color:#E9E4DC">«${esc(NAVIDAD.versiculo)}»</p>
<p style="margin:12px 0 0;font-family:${SANS};font-size:12px;font-weight:700;letter-spacing:2px;color:${C.ambar}">${esc(NAVIDAD.cita.toUpperCase())} · ${NAVIDAD.version}</p>
</td></tr>
<tr><td style="padding:30px 32px 0;font-family:${SANS};font-size:16px;line-height:26px;color:${C.grafito}">
${parrafos.map((p) => `<p style="margin:0 0 16px">${resaltar(p)}</p>`).join('\n')}
</td></tr>
<tr><td align="center" style="padding:14px 32px 8px"><a href="${esc(leer)}" style="display:inline-block;background:${C.ambar};color:${C.noche};text-decoration:none;font-family:${SANS};font-weight:700;font-size:16px;padding:15px 30px;border-radius:30px">Leer Lucas 2 →</a></td></tr>
<tr><td align="center" style="padding:6px 32px 28px;font-family:${SANS};font-size:14px;color:${C.gris}">o <a href="${esc(escuchar)}" style="color:${C.noche};font-weight:700">escúchalo como pódcast</a> en el carro o en la cocina</td></tr>
<tr><td style="padding:0 32px 34px;font-family:${SERIF};font-size:17px;line-height:26px;color:${C.noche};white-space:pre-line">${esc(firma)}</td></tr>
</table>
<p style="max-width:520px;font-family:${SANS};font-size:12px;line-height:18px;color:${C.gris};margin:18px auto 0;text-align:center">${esc(pie)}<br><a href="${esc(d.baja)}" style="color:${C.gris}">No recibir más correos</a></p>
</td></tr></table></body></html>`;
  return { subject, text, html };
}
