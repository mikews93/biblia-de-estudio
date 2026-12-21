// Cliente de «Cuidar Zarza» (api/_cuidar.ts): solo responde a quienes cuidan la app (CUIDADORES en Vercel).

import { api } from './comunidad';
import { Motivo } from './senales';

export type Raro = {
  clave: string;
  raros: number;
  ayudo: number;
  motivos: Motivo[];
  notas: string[];
  enfoque: string;
  libro: string;
  capitulo: number;
  versiculo: number | null;
  palabra: number | null;
};
export type PasajePendiente = { libro: string; capitulo: number; personas: number; nuevas: number };
export type IglesiaCuidada = {
  id: string;
  nombre: string;
  ciudad: string | null;
  codigo: string;
  lampara: number;
  activa: boolean;
  miembros: number;
  /** Por qué se pausó sola (demasiados miembros nuevos en un día), o null. */
  pausa?: string | null;
  encargado?: string | null;
};
/** Una iglesia que pide ser anfitriona, con los datos para comprobar que existe. */
export type PostulacionCuidada = {
  id: string;
  nombre: string;
  ciudad: string;
  direccion: string | null;
  denominacion: string | null;
  responsable: string;
  cargo: string | null;
  contacto: string;
  enlace: string | null;
  mensaje: string | null;
  creado: string;
  /** El nombre y el correo de la cuenta que la envió. */
  cuenta: string;
  correo: string | null;
};
export type Resumen = {
  minPersonas: number;
  raros: Raro[];
  pasajes: PasajePendiente[];
  frecuentes: number;
  iglesias: IglesiaCuidada[];
  postulaciones: PostulacionCuidada[];
};
export type PreguntaAnonima = { versiculo: number | null; texto: string; quien: string; dia: string; nueva: boolean };
export type FrecuenteCuidada = { id: number; versiculo: number | null; texto: string; personas: number };
export type Propuesta = { texto: string; versiculo: number | null; personas: number };

export const resumen = () => api<Resumen>('cuidarResumen');
export const detallePasaje = (libro: string, capitulo: number) =>
  api<{ minPersonas: number; preguntas: PreguntaAnonima[]; frecuentes: FrecuenteCuidada[] }>('cuidarPasaje', { libro, capitulo });
export const proponer = (libro: string, capitulo: number) => api<{ propuestas: Propuesta[] }>('cuidarProponer', { libro, capitulo });
export const aprobar = (libro: string, capitulo: number, p: Propuesta) =>
  api<{ id: number }>('cuidarAprobar', { libro, capitulo, versiculo: p.versiculo, texto: p.texto, personas: p.personas });
export const quitarFrecuente = (id: number) => api('cuidarQuitarFrecuente', { id });
export const marcarRevisado = (libro: string, capitulo: number) => api('cuidarRevisado', { libro, capitulo });
export const rehacer = (clave: string) => api('cuidarRehacer', { clave });
export const descartar = (clave: string) => api('cuidarDescartar', { clave });
export const nuevaIglesia = (nombre: string, ciudad: string, lampara: number) =>
  api<{ iglesia: IglesiaCuidada }>('cuidarNuevaIglesia', { nombre, ciudad, lampara });
export const cambiarIglesia = (id: string, cambio: { activa?: boolean; lampara?: number; reanudar?: true }) => api('cuidarIglesia', { id, ...cambio });
export const aprobarPostulacion = (id: string, lampara: number) =>
  api<{ estado: 'aprobada'; iglesia: IglesiaCuidada }>('cuidarPostulacion', { id, aprobar: true, lampara });
export const rechazarPostulacion = (id: string, motivo: string) => api('cuidarPostulacion', { id, aprobar: false, motivo });

/** Un fallo de la app (api/_errores.ts): los avisos iguales se juntan y cuentan las veces. */
export type FalloApp = {
  firma: string;
  plataforma: 'web' | 'android' | 'ios';
  origen: 'pantalla' | 'global' | 'promesa';
  mensaje: string;
  pila: string | null;
  ruta: string | null;
  version: string | null;
  /** En qué versiones salió y cuántas veces en cada una, la de la última vez primero (vacío en los fallos viejos). */
  versiones?: { version: string; veces: number }[];
  fatal: boolean;
  veces: number;
  primera: string;
  ultima: string;
  resuelto: boolean;
};
/** Lo que alguien contó desde «Reportar un problema» (Acerca de Zarza). */
export type ReporteApp = {
  id: string;
  texto: string;
  contacto: string | null;
  plataforma: 'web' | 'android' | 'ios';
  ruta: string | null;
  version: string | null;
  creado: string;
  resuelto: boolean;
};
export const fallos = () => api<{ errores: FalloApp[]; reportes?: ReporteApp[] }>('cuidarErrores');
export const marcarReporte = (id: string, resuelto: boolean) => api('cuidarReporteResuelto', { id, resuelto });
export const fallosAQuilate = () => api<{ enviados: number }>('cuidarErroresQuilate');
export const marcarFallo = (firma: string, resuelto: boolean) => api('cuidarErrorResuelto', { firma, resuelto });

/** Cuánta gente usa Zarza (api/_cuidar.ts cuidarUso): solo totales, sin contar a quienes cuidan. null = aún no hay
 * esa tabla en la base. */
export type Uso = {
  cuentas: { total: number; semana: number; mes: number };
  activas: { hoy: number; semana: number; mes: number };
  /** Las últimas semanas, de la más vieja a la actual; `semana` es el lunes (AAAA-MM-DD). */
  semanas: { semana: string; nuevas: number; activas: number }[];
  ia: { personas: number; usos: number; personasMes: number; usosMes: number } | null;
  capitulos: { semana: number; mes: number } | null;
  /** Devocionales terminados por cuentas (Mi diario): personas y cuántos, en 7 y 30 días; repiten = 2+ días en 30. */
  devocionales?: { personas: number; hechos: number; personasMes: number; hechosMes: number; repiten: number } | null;
  /** El Taller en cuentas: personas con mensajes guardados (en 30 días = los tocaron), mensajes y cuántos se dieron por terminados. */
  taller?: { personas: number; personasMes: number; mensajes: number; sermones: number; conSermon: number } | null;
  invitadas: number | null;
  avisos: { total: number; sinCuenta: number } | null;
  enIglesias: number | null;
  /** Lo contado sin saber de quién en los últimos 7 días (api/_uso.ts): clave, total y cuántas hoy. */
  eventos?: { clave: string; n: number; hoy: number }[] | null;
};
export const uso = () => api<Uso>('cuidarUso');

const NOMBRES: Record<string, string> = { google: 'Google', facebook: 'Facebook', apple: 'Apple' };

/**
 * Las claves de api/_uso.ts en filas para /cuidar: teléfonos con la app abierta, y cómo terminó entrar con cada
 * proveedor (bien, cancelado o con fallo).
 */
export function resumenEventos(eventos: { clave: string; n: number; hoy: number }[]) {
  const filas: { label: string; valor: number; nota?: string }[] = [];
  const suma = (re: RegExp) => eventos.filter((e) => re.test(e.clave)).reduce((t, e) => t + e.n, 0);
  for (const p of ['android', 'ios']) {
    // Las versiones de antes de medir.ts avisaban con «app:android:abierta»; las de ahora, con «app:abierta:dia:android».
    // Cada aparato manda una sola de las dos al día, así que se suman.
    const es = eventos.filter((x) => x.clave === `app:${p}:abierta` || x.clave === `app:abierta:dia:${p}`);
    if (!es.length) continue;
    const n = es.reduce((t, e) => t + e.n, 0);
    const hoy = es.reduce((t, e) => t + e.hoy, 0);
    filas.push({ label: `App de ${p === 'ios' ? 'iPhone' : 'Android'} abierta (aparatos por día, 7 días)`, valor: n, nota: `${hoy} hoy` });
  }
  for (const p of ['google', 'facebook', 'apple']) {
    const bien = suma(new RegExp(`^entrar:${p}:\\w+:(creada|listo|conectado)$`));
    const fallo = suma(new RegExp(`^entrar:${p}:\\w+:(error|correo|ocupada)$`));
    const cancelado = suma(new RegExp(`^entrar:${p}:\\w+:cancelado$`));
    const dentro = suma(new RegExp(`^entrar:${p}:\\w+:dentro-de-app$`));
    if (!bien && !fallo && !cancelado && !dentro) continue;
    const notas = [fallo && `${fallo} con fallo`, cancelado && `${cancelado} cancelados`, dentro && `${dentro} desde Instagram/Facebook`].filter(Boolean);
    filas.push({ label: `Entraron con ${NOMBRES[p]} (7 días)`, valor: bien, nota: notas.join(' · ') || undefined });
  }
  const perdidos = suma(/^entrar:sin-viaje$/);
  if (perdidos) filas.push({ label: 'Vueltas de Google/Facebook que se perdieron', valor: perdidos, nota: 'otro navegador o sin galletas' });
  return filas;
}
