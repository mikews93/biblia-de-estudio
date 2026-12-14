// «Desde Adán»: las vidas de Génesis 5 y 11 (y de los patriarcas hasta José) puestas en una misma regla de años,
// contados desde la creación de Adán (año 0), según el texto hebreo masorético que siguen la RV1909 y casi todas
// las versiones en español. Con las vidas en fila se ve quién alcanzó a conocer a quién.
//
// Cada nacimiento sale de una cifra del texto (la edad del padre al tenerlo) y cada muerte de la edad que da el
// texto; las cifras se leen de descubrir/edades.json (pipeline/descubrir.py comprueba que cada versículo las dice).
// Donde el año no sale de una sola cifra, `nace` explica de qué versículos sale.
import type { Edades, Persona } from './patrones';

export type Vida = {
  id: string;
  nombre: string;
  /** Año desde Adán en que nació y en que murió (o fue llevado, Enoc). */
  nace: number;
  muere: number;
  años: number;
  /** De dónde sale el año de su nacimiento: la edad del padre al tenerlo. */
  naceRef?: string;
  naceTexto?: string;
  /** El versículo que da los años que vivió (o los dos que se suman, en Génesis 11). */
  vidaRefs: string[];
  antes: boolean;
  nota?: string;
  llevado?: boolean;
  /** El padre en esta línea (Adán no tiene). */
  padre?: string;
};

/** Para no confundirlo con otro del mismo nombre. */
const ACLARA: Record<string, string> = {
  jose: 'El hijo de Jacob y Raquel, el que fue vendido a Egipto (Génesis 37–50); no José de Nazaret, el esposo de María, que vivió casi 1.900 años después.',
  lamec: 'El padre de Noé, de la línea de Set; no Lamec el de la canción de venganza (Génesis 4:23-24), de la línea de Caín.',
  enoc: 'El de la línea de Set, que «caminó con Dios»; no Enoc el hijo de Caín (Génesis 4:17).',
};

/** El diluvio: «Noé tenía seiscientos años cuando el diluvio de las aguas vino sobre la tierra» (Génesis 7:6). */
export const DILUVIO = 1656;
export const DILUVIO_REF = 'gen.7.6';

/** La línea de Adán a José, en orden. */
const LINEA = [
  'adan', 'set', 'enos', 'cainan', 'mahalaleel', 'jared', 'enoc', 'matusalen', 'lamec', 'noe',
  'sem', 'arfaxad', 'sala', 'heber', 'peleg', 'reu', 'serug', 'nacor', 'tare', 'abraham', 'isaac', 'jacob', 'jose',
] as const;

/** Nacimientos que no salen de la edad del padre en la persona anterior. */
const ESPECIALES: Record<string, { año: (v: Record<string, number>) => number; ref: string; texto: string }> = {
  // Génesis 5:32 da 500 años a Noé al empezar a tener hijos, pero Génesis 11:10 fija a Sem: 100 años dos después del diluvio.
  sem: {
    año: () => DILUVIO + 2 - 100,
    ref: 'gen.11.10',
    texto: 'Tenía 100 años dos años después del diluvio (Génesis 11:10)',
  },
  // Jacob tenía 130 años ante el faraón (47:9), cuando José tenía 39: 30 al presentarse (41:46), 7 de abundancia y 2 de hambre (45:6).
  jose: {
    año: (v) => v.jacob + 91,
    ref: 'gen.47.9',
    texto: 'Jacob tenía 91 años: 130 ante el faraón (Génesis 47:9) cuando José tenía 39 (41:46 y 45:6)',
  },
  // Isaac fue padre a los 60 (25:26), pero edades.json guarda esa cifra en Isaac.
  jacob: {
    año: (v) => v.isaac + 60,
    ref: 'gen.25.26',
    texto: 'Isaac tenía 60 años cuando nacieron Esaú y Jacob (Génesis 25:26)',
  },
};

const etiquetaPadre = (padre: Persona, hijo: Persona) =>
  `${padre.nombre} tenía ${padre.hijo![0]} años cuando nació ${hijo.nombre}`;

export function vidasDesdeAdan(d: Edades): Vida[] {
  const porId = new Map(d.personas.map((p) => [p.id, p]));
  const nace: Record<string, number> = {};
  const vidas: Vida[] = [];
  LINEA.forEach((id, i) => {
    const p = porId.get(id);
    if (!p?.vida) throw new Error(`desdeAdan: falta la edad de ${id}`);
    let naceRef: string | undefined;
    let naceTexto: string | undefined;
    if (i === 0) nace[id] = 0;
    else if (ESPECIALES[id]) {
      nace[id] = ESPECIALES[id].año(nace);
      naceRef = ESPECIALES[id].ref;
      naceTexto = ESPECIALES[id].texto;
    } else {
      const padre = porId.get(LINEA[i - 1])!;
      if (!padre.hijo) throw new Error(`desdeAdan: falta la edad de ${padre.id} al tener a ${id}`);
      nace[id] = nace[padre.id] + padre.hijo[0];
      naceRef = padre.hijo[1];
      naceTexto = etiquetaPadre(padre, p);
    }
    const años = p.vida[0];
    vidas.push({
      id,
      nombre: p.nombre,
      nace: nace[id],
      muere: nace[id] + años,
      años,
      naceRef,
      naceTexto,
      vidaRefs: p.vida.slice(1) as string[],
      antes: p.grupo === 'antes',
      nota: [ACLARA[id], p.nota].filter(Boolean).join(' ') || undefined,
      llevado: id === 'enoc',
      padre: i ? porId.get(LINEA[i - 1])?.nombre : undefined,
    });
  });
  return vidas;
}

/** Los años que dos vidas coincidieron (0 si no se cruzaron). */
export const coinciden = (a: Vida, b: Vida) => Math.max(0, Math.min(a.muere, b.muere) - Math.max(a.nace, b.nace));

/** Con quiénes coincidió una vida, en orden, y cuántos años. */
export const contemporaneos = (v: Vida, todas: Vida[]) =>
  todas.filter((o) => o !== v && coinciden(v, o) > 0).map((o) => ({ vida: o, años: coinciden(v, o) }));

/** Escala humana: quien viviera hoy esos años habría nacido en este año de nuestra era. */
export const nacidoHoy = (años: number, hoy = new Date().getFullYear()) => hoy - años;

export type Hallazgo = { id: string; titulo: string; texto: string; personas: string[] };

/** Lo que salta a la vista al poner las vidas juntas; cada cifra se calcula de las vidas, no se escribe a mano. */
export function hallazgosDesdeAdan(vidas: Vida[]): Hallazgo[] {
  const v = Object.fromEntries(vidas.map((x) => [x.id, x])) as Record<(typeof LINEA)[number], Vida>;
  const out: Hallazgo[] = [];
  out.push({
    id: 'matusalen-adan',
    titulo: `Matusalén conoció a Adán ${coinciden(v.matusalen, v.adan)} años`,
    texto: `Nació en el año ${v.matusalen.nace} y Adán murió en el ${v.adan.muere}. Y Matusalén murió en el ${v.matusalen.muere}, el año del diluvio.`,
    personas: ['matusalen', 'adan'],
  });
  out.push({
    id: 'lamec-adan',
    titulo: `El padre de Noé alcanzó a Adán`,
    texto: `Lamec nació en el año ${v.lamec.nace}: tenía ${v.adan.muere - v.lamec.nace} años cuando murió Adán. Noé nació ${v.noe.nace - v.adan.muere} años después.`,
    personas: ['lamec', 'adan', 'noe'],
  });
  const vivosDiluvio = vidas.filter((x) => x.nace <= DILUVIO && x.muere >= DILUVIO).map((x) => x.nombre);
  out.push({
    id: 'diluvio',
    titulo: 'Del arca bajaron dos que habían conocido a Matusalén',
    texto: `En el año ${DILUVIO} solo vivían de esta línea ${lista(vivosDiluvio)}. Matusalén murió ese mismo año.`,
    personas: ['noe', 'sem', 'matusalen'],
  });
  out.push({
    id: 'noe-abraham',
    titulo: `Abraham tenía ${v.noe.muere - v.abraham.nace} años cuando murió Noé`,
    texto: `Noé vivió ${v.noe.muere - DILUVIO} años después del diluvio y murió en el año ${v.noe.muere}; Abraham había nacido en el ${v.abraham.nace}.`,
    personas: ['noe', 'abraham'],
  });
  out.push({
    id: 'sem-abraham',
    titulo: `Sem vivió ${v.sem.muere - v.abraham.muere} años más que Abraham`,
    texto: `Sem, que salió del arca, murió en el año ${v.sem.muere}; Abraham, en el ${v.abraham.muere}. Sem alcanzó a conocer a Isaac ${coinciden(v.sem, v.isaac)} años y a Jacob ${coinciden(v.sem, v.jacob)}.`,
    personas: ['sem', 'abraham', 'isaac', 'jacob'],
  });
  out.push({
    id: 'heber',
    titulo: `Heber, de quien viene «hebreo», murió cuando Jacob tenía ${v.heber.muere - v.jacob.nace} años`,
    texto: `Heber nació en el año ${v.heber.nace} y vivió ${v.heber.años} años: sobrevivió a Abraham y alcanzó a Jacob.`,
    personas: ['heber', 'abraham', 'jacob'],
  });
  return out;
}

const lista = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs.at(-1)}`);

/** El nacimiento de Abraham según Génesis 11:26 (Taré «de setenta años» empezó a tener hijos). Si Abraham no fue el
 * primero y Taré tenía 130 años (Génesis 11:32 con 12:4 y Hechos 7:4), todo lo de Abraham en adelante se corre 60 años. */
export const NOTA_ABRAHAM =
  'El año de Abraham sigue Génesis 11:26 (Taré tenía 70 años). Muchos leen que Taré tenía 130, por Génesis 11:32, 12:4 y Hechos 7:4: entonces Abraham y los que le siguen nacen 60 años después, y aun así Sem y Heber lo sobreviven.';
export const FUENTE_ANNO =
  'Años contados desde la creación de Adán con las cifras del texto hebreo masorético (Génesis 5 y 11), el que traduce la RV1909. La Septuaginta griega da cifras más largas a varios padres, así que estos años no son fechas de calendario: muestran quién vivió a la vez que quién según el texto.';
