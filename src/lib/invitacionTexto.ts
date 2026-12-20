// El mensaje para invitar a un grupo (Mike, 2026-12-20). Una invitación personal y concreta funciona más que una
// genérica: qué leen hoy, que toma pocos minutos y desde cuándo. Puro, para probarlo sin la app.
import type { Lectura } from './comunidad';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** «el lunes 4 de enero» desde AAAA-MM-DD; mañana y hoy por su nombre. */
export function cuandoEmpieza(inicio: string, hoy: string): string {
  if (inicio <= hoy) return 'hoy';
  const d = new Date(`${inicio}T12:00:00Z`);
  const manana = new Date(`${hoy}T12:00:00Z`);
  manana.setUTCDate(manana.getUTCDate() + 1);
  if (d.toISOString().slice(0, 10) === manana.toISOString().slice(0, 10)) return 'mañana';
  const dia = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'][d.getUTCDay()];
  return `el ${dia} ${d.getUTCDate()} de ${MESES[d.getUTCMonth()]}`;
}

const pasaje = (l: Lectura) =>
  l.propio?.dia ? l.propio.dia : `${l.nombre} ${l.capitulos.length > 1 ? `${l.capitulos[0]}–${l.capitulos[l.capitulos.length - 1]}` : l.capitulos[0]}`;

/**
 * El texto que se manda por WhatsApp o donde sea. Con la lectura del grupo dice qué leen y cuándo; sin plan, para qué
 * es el grupo. El enlace va al final para que la vista previa salga debajo.
 */
export function mensajeInvitacion({ nombre, lectura, inicio, url, hoy }: { nombre: string; lectura: Lectura | null; inicio?: string | null; url: string; hoy: string }) {
  const grupo = `«${nombre}»`;
  if (lectura?.estado === 'activo' && lectura.capitulos.length) {
    return `Te invito a leer la Biblia conmigo en ${grupo}. Hoy leemos ${pasaje(lectura)} (día ${lectura.dia} de ${lectura.total}): son unos minutos al día y lo comentamos juntos. Únete aquí: ${url}`;
  }
  if (lectura?.estado === 'pronto' && inicio) {
    const libro = lectura.siguiente ? `${lectura.nombre} ${lectura.siguiente}` : lectura.nombre;
    return `Te invito a leer la Biblia conmigo en ${grupo}. Empezamos ${cuandoEmpieza(inicio, hoy)} con ${libro}: unos minutos al día y lo comentamos juntos. Únete aquí: ${url}`;
  }
  return `Te invito a leer la Biblia conmigo en ${grupo}: leemos lo mismo cada día, lo comentamos y oramos unos por otros. Únete aquí: ${url}`;
}

/**
 * La invitación de pareja. Leer y orar juntos ayuda cuando los dos quieren, así que se invita sin presión: qué es,
 * cuánto toma y que lo que respondan solo lo ven ellos.
 */
export function mensajePareja({ nombre, plan, url }: { nombre?: string | null; plan?: string | null; url: string }) {
  const quien = nombre?.trim().split(/\s+/)[0];
  const que = plan ? `«${plan}»` : 'unos devocionales en pareja';
  return `${quien ? `${quien} quiere hacer contigo` : 'Hagamos juntos'} ${que} en Zarza: cinco minutos al día, el mismo pasaje y una pregunta que cada uno responde. Lo que escribas solo lo vemos los dos. ¿Lo hacemos? Acepta aquí: ${url}`;
}
