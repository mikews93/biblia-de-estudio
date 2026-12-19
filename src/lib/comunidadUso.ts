// /cuidar → Comunidad: qué publicaciones se ven y cuáles mueven a reaccionar o comentar (api/_comunidadUso.ts), sin
// saber de quién. Aquí están los tipos, el pedido y las cuentas que arman los números para leerlos de un vistazo.

import { api } from './comunidad';
import { GRUPOS, type Grupo } from './comunidadClaves';

export type FilaGrupoBase = {
  grupo: string;
  publicaciones: number;
  autores: number;
  reacciones: number;
  quienesReaccionan: number;
  comentarios: number;
  quienesComentan: number;
};

export type MedioUso = {
  id: string;
  tipo: string;
  texto: string | null;
  portada: string | null;
  veces: number;
  reacciones: number;
  comentarios: number;
  /** Personas al día que lo vieron, se quedaron, lo pasaron, vieron la mitad o el final, reaccionaron… */
  uso: Partial<Record<'ver' | 'mirar' | 'pasar' | 'mitad' | 'fin' | 'reaccion' | 'comentar' | 'compartir', number>>;
};

export type ComunidadUso = {
  dias: number;
  /** El primer día con sumas de Comunidad en el teléfono (null si aún no hay). */
  desde: string | null;
  porGrupo: FilaGrupoBase[];
  reacciones: { reaccion: string; n: number }[];
  personas: { alguna: number; publican: number; reaccionan: number; comentan: number } | null;
  red: { cuentas: number; conAmigos: number; amistades: number; pendientes: number; nuevasAmistades: number } | null;
  charlas: { n: number; personas: number } | null;
  oracion: { peticiones: number; oraron: number } | null;
  /** Las sumas anónimas: clave, total en la ventana y en los últimos 7 días. */
  anonimas: { clave: string; n: number; semana: number }[];
  medios: MedioUso[];
};

export const comunidadUso = (dias: 7 | 30) => api<ComunidadUso>('cuidarComunidad', { dias });

export const NOMBRE_GRUPO: Record<Grupo, string> = {
  video: 'Videos de Zarza',
  carrusel: 'Carruseles de Zarza',
  'zarza-dia': 'Zarza del día',
  'zarza-mas': 'Versículos de Zarza al deslizar',
  'zarza-aviso': 'Aviso fijado de Zarza',
  'gente-resaltado': 'Versículos resaltados',
  'gente-imagen': 'Imágenes de versículos',
  'gente-pregunta': 'Preguntas',
  'gente-reflexion': 'Reflexiones',
  'gente-lectura': 'Lecturas',
  'gente-historia': 'Historias de 24 horas',
};

export const NOMBRE_REACCION: Record<string, string> = { megusta: 'Me gusta', amen: 'Amén', ore: 'Oré', mehablo: 'Me habló' };

/** Una clase de publicación con todo junto: lo que dice el teléfono (personas al día) y lo que dice la base. */
export type ResumenGrupo = {
  grupo: Grupo;
  nombre: string;
  ver: number;
  mirar: number;
  pasar: number;
  abrir: number;
  /** Personas al día que reaccionaron, comentaron o compartieron (del teléfono). */
  interactuar: number;
  compartir: number;
  mitad: number;
  fin: number;
  /** De la base: cuántas hubo, reacciones y comentarios en la ventana. */
  publicaciones: number;
  reacciones: number;
  comentarios: number;
  /** De cada 100 que la vieron, cuántas hicieron algo (reaccionar, comentar o compartir). null sin vistas. */
  engancha: number | null;
  /** De cada 100 que la vieron en Deslizar, cuántas se quedaron 5 s o más. */
  sequedan: number | null;
};

const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : null);

export function resumirGrupos(d: ComunidadUso): ResumenGrupo[] {
  const anon = new Map(d.anonimas.map((a) => [a.clave, a.n]));
  const n = (evento: string, g: string) => anon.get(`com:${evento}:${g}`) ?? 0;
  return GRUPOS.map((g) => {
    const base = d.porGrupo.find((f) => f.grupo === g);
    const ver = n('ver', g);
    const interactuar = Math.max(n('reaccion', g), n('comentar', g), n('compartir', g));
    const mirar = n('mirar', g);
    const pasar = n('pasar', g);
    return {
      grupo: g,
      nombre: NOMBRE_GRUPO[g],
      ver,
      mirar,
      pasar,
      abrir: n('abrir', g),
      interactuar,
      compartir: n('compartir', g),
      mitad: n('mitad', g),
      fin: n('fin', g),
      publicaciones: base?.publicaciones ?? 0,
      reacciones: base?.reacciones ?? 0,
      comentarios: base?.comentarios ?? 0,
      engancha: pct(n('reaccion', g) + n('comentar', g) + n('compartir', g), ver),
      sequedan: mirar + pasar ? pct(mirar, ver) : null,
    };
  })
    .filter((r) => r.ver || r.publicaciones || r.reacciones || r.comentarios)
    .sort((a, b) => b.ver - a.ver || b.reacciones + b.comentarios - (a.reacciones + a.comentarios));
}

/** Los pasos del camino de Comunidad, de abrir la pestaña a hacer algo con alguien. */
export function embudo(d: ComunidadUso) {
  const anon = new Map(d.anonimas.map((a) => [a.clave, a.n]));
  const e = (paso: string) => anon.get(`embudo:${paso}`) ?? 0;
  const abrieron = Math.max(anon.get('pantalla:comunidades') ?? 0, e('con-cuenta') + e('sin-cuenta'));
  return [
    { paso: 'Abrieron Comunidad', n: abrieron },
    // Desde 2026-12-19 se desliza también sin cuenta (lo de Zarza): los dos cuentan como «abrieron Deslizar».
    { paso: 'Abrieron Deslizar (con o sin cuenta)', n: e('deslizar') + e('deslizar-sin-cuenta') },
    { paso: 'Pasaron 3 o más', n: e('deslizar-3') },
    { paso: 'Pasaron 10 o más', n: e('deslizar-10') },
    { paso: 'Llegaron a «Ya estás al día»', n: e('al-dia') },
    { paso: 'Con cuenta', n: e('con-cuenta') },
    { paso: 'Con al menos un amigo', n: e('con-amigos') },
    { paso: 'Reaccionaron, comentaron o compartieron', n: e('interactuar') },
  ].map((p) => ({ ...p, de: pct(p.n, abrieron) }));
}

/** Otros números del camino que no son pasos en fila. */
export function extrasEmbudo(d: ComunidadUso) {
  const anon = new Map(d.anonimas.map((a) => [a.clave, a.n]));
  const e = (paso: string) => anon.get(`embudo:${paso}`) ?? 0;
  return {
    sinCuenta: e('sin-cuenta'),
    sinAmigos: e('sin-amigos'),
    deslizarSinAmigos: e('deslizar-sin-amigos'),
    entrada: e('entrada-deslizar'),
    verMuro: e('ver-muro'),
    publicarAbrir: e('publicar-abrir'),
    publicar: e('publicar'),
    pedirAmistad: e('pedir-amistad'),
    deslizarSinCuenta: e('deslizar-sin-cuenta'),
    pedirCuenta: e('pedir-cuenta'),
    fin: e('fin'),
  };
}

/**
 * Lo que dicen los números, en frases cortas para quien cuida. Solo dice algo cuando hay datos para decirlo; si
 * todavía no hay sumas del teléfono, lo dice y se apoya en la base.
 */
export function diagnostico(d: ComunidadUso): string[] {
  const frases: string[] = [];
  const red = d.red;
  if (red && red.cuentas) {
    const sin = red.cuentas - red.conAmigos;
    if (sin / red.cuentas >= 0.5) {
      frases.push(
        `${sin} de ${red.cuentas} cuentas no tienen ni un amigo en Zarza: su muro solo muestra a Zarza. Sin amigos no hay a quién responder.`,
      );
    }
    if (red.pendientes) frases.push(`${red.pendientes} solicitudes de amistad esperan respuesta.`);
  }
  const p = d.personas;
  if (p && red?.cuentas) {
    frases.push(
      `En ${d.dias} días, ${p.alguna} ${p.alguna === 1 ? 'persona hizo' : 'personas hicieron'} algo en Comunidad (publicar: ${p.publican} · reaccionar: ${p.reaccionan} · comentar: ${p.comentan}).`,
    );
  }
  const grupos = resumirGrupos(d).filter((g) => g.ver >= 5 && g.engancha !== null);
  if (grupos.length >= 2) {
    const orden = [...grupos].sort((a, b) => (b.engancha ?? 0) - (a.engancha ?? 0));
    const mejor = orden[0];
    const peor = orden[orden.length - 1];
    if ((mejor.engancha ?? 0) > (peor.engancha ?? 0)) {
      frases.push(
        `Lo que más mueve a responder: ${mejor.nombre} (${mejor.engancha} de cada 100 que lo ven). Lo que menos: ${peor.nombre} (${peor.engancha}).`,
      );
    }
  }
  const rapido = resumirGrupos(d).filter((g) => g.ver >= 5 && g.pasar / g.ver >= 0.5);
  if (rapido.length) frases.push(`Se pasa rápido (menos de 1,5 s): ${rapido.map((g) => g.nombre).join(', ')}.`);
  const camino = embudo(d);
  const [abrieron, deslizar] = camino;
  if (abrieron.n >= 5 && deslizar.n / abrieron.n < 0.3) {
    frases.push(`Solo ${deslizar.de} de cada 100 que abren Comunidad entran a Deslizar.`);
  }
  if (!d.desde) frases.push('El teléfono aún no ha mandado sumas de Comunidad: las vistas y el embudo empiezan cuando esta versión llegue a la app.');
  return frases;
}
