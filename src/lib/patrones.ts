// «Descubrir»: análisis que abarcan toda la Biblia (pedido de Mike, 2026-12-13). La regla es que la app cuenta y la
// IA explica: las cifras salen de los datos que prepara pipeline/descubrir.py (edades y números de la RV1909,
// comprobados contra el texto) o de buscar en toda la RV1909, nunca de lo que la IA recuerde.
//
// La IA pide los datos con sus herramientas (api/_investigar.ts) y, para enseñar una gráfica, escribe en su propia
// línea la marca que la herramienta le dio, como ⦅edades:antes,despues|vida⦆. La app (components/Patron.tsx) dibuja
// la gráfica con los mismos datos, cada barra o parada con su versículo para tocarlo. El servidor quita las marcas que
// no salieron de una herramienta en esa respuesta.
//
// Este archivo lo usan la app y el servidor: no importa nada de React ni de Node.

export type Cifra = [number, string];
export type Persona = {
  id: string;
  nombre: string;
  grupo: Grupo;
  hijo?: Cifra;
  despues?: Cifra;
  /** [años, ref] o, si se calcula (Génesis 11: hijo + después), [años, ref del hijo, ref de después]. */
  vida?: [number, string] | [number, string, string];
  calculada?: boolean;
  nota?: string;
};
export type Grupo = 'antes' | 'despues' | 'patriarcas' | 'exodo' | 'reyes';
export type Edades = { grupos: Record<Grupo, string>; personas: Persona[] };
/** [ref, valor, palabra que sigue a la cifra («años», «codos»)]. */
export type Numero = [string, number, string];

export const GRUPOS: Grupo[] = ['antes', 'despues', 'patriarcas', 'exodo', 'reyes'];
export type Medida = 'vida' | 'hijo';

// ---------------------------------------------------------------- Marcas de gráfica

export type Grafica =
  | { tipo: 'edades'; grupos: Grupo[]; medida: Medida }
  | { tipo: 'contar'; palabras: string }
  | { tipo: 'numero'; valor: number }
  | { tipo: 'terminaciones'; desde: string; hasta: string }
  | { tipo: 'recorrido'; tema: string; paradas: Parada[] };
export type Parada = { ref: string; nota: string };

/** Una marca sola en su línea: ⦅tipo:datos⦆. */
export const MARCA_GRAFICA = /^⦅([a-z]+):([^⦆\n]{1,1500})⦆$/;
const REF = /^[1-3]?[a-z]{2,3}\.\d{1,3}\.\d{1,3}$/;
const CAP = /^[1-3]?[a-z]{2,3}\.\d{1,3}$/;

/** Lo que va dentro de una nota o un tema: sin los signos que separan las partes de la marca. */
const limpio = (t: string, max: number) =>
  t
    .replace(/[⦅⦆|;~\n]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);

export function marca(g: Grafica): string {
  switch (g.tipo) {
    case 'edades':
      return `⦅edades:${g.grupos.join(',')}|${g.medida}⦆`;
    case 'contar':
      return `⦅contar:${limpio(g.palabras, 80)}⦆`;
    case 'numero':
      return `⦅numero:${g.valor}⦆`;
    case 'terminaciones':
      return `⦅terminaciones:${g.desde}${g.hasta !== g.desde ? `-${g.hasta}` : ''}⦆`;
    case 'recorrido':
      return `⦅recorrido:${limpio(g.tema, 60)}|${g.paradas.map((p) => `${p.ref}~${limpio(p.nota, 70)}`).join(';')}⦆`;
  }
}

/** La gráfica de una marca, o null si no es una marca válida. */
export function leerMarca(linea: string): Grafica | null {
  const m = linea.trim().match(MARCA_GRAFICA);
  if (!m) return null;
  const [, tipo, datos] = m;
  if (tipo === 'edades') {
    const [g, medida] = datos.split('|');
    const grupos = g.split(',').filter((x): x is Grupo => (GRUPOS as string[]).includes(x));
    if (!grupos.length || (medida !== 'vida' && medida !== 'hijo')) return null;
    return { tipo, grupos, medida };
  }
  if (tipo === 'contar') return datos.trim() ? { tipo, palabras: datos.trim() } : null;
  if (tipo === 'numero') {
    const valor = Number(datos);
    return Number.isInteger(valor) && valor > 1 ? { tipo, valor } : null;
  }
  if (tipo === 'terminaciones') {
    const [desde, hasta = desde] = datos.split('-');
    return CAP.test(desde) && CAP.test(hasta) ? { tipo, desde, hasta } : null;
  }
  if (tipo === 'recorrido') {
    const [tema, lista = ''] = datos.split('|');
    const paradas = lista
      .split(';')
      .map((p) => {
        const [ref, nota = ''] = p.split('~');
        return { ref: ref.trim(), nota: nota.trim() };
      })
      .filter((p) => REF.test(p.ref));
    return tema.trim() && paradas.length >= 2 ? { tipo, tema: tema.trim(), paradas: paradas.slice(0, 12) } : null;
  }
  return null;
}

/** Quita del texto de la IA las marcas que no dio una herramienta en esta respuesta ni estaban ya en la conversación:
 * así ninguna gráfica sale de cifras inventadas. */
export function soloMarcasDadas(texto: string, dadas: Set<string>, antes: string): string {
  if (!texto.includes('⦅')) return texto;
  return texto
    .replace(/⦅[^⦆\n]*⦆/g, (m) => (leerMarca(m) && (dadas.has(m) || antes.includes(m)) ? m : ''))
    .replace(/\n{3,}/g, '\n\n');
}

// ---------------------------------------------------------------- Series para las gráficas

export type Barra = { etiqueta: string; valor: number; ref: string; detalle: string; tenue?: boolean; nota?: string };

/** Las personas de esos grupos con su edad al morir o al tener al hijo de la línea, en el orden de la Biblia. */
export function serieEdades(d: Edades, grupos: Grupo[], medida: Medida): Barra[] {
  return d.personas
    .filter((p) => grupos.includes(p.grupo))
    .flatMap((p): Barra[] => {
      const c = medida === 'vida' ? p.vida : p.hijo;
      if (!c) return [];
      const [valor, ref] = c;
      const detalle =
        medida === 'hijo'
          ? `${valor} años al tener a su hijo`
          : p.calculada
            ? `${valor} años (${p.hijo?.[0]} + ${p.despues?.[0]})`
            : `${valor} años`;
      return [{ etiqueta: p.nombre, valor, ref, detalle, tenue: p.id === 'enoc' && medida === 'vida', nota: p.nota }];
    });
}

/** Texto para la IA: cada persona con sus cifras y versículos. */
export function tablaEdades(d: Edades, grupos: Grupo[], etiqueta: (ref: string) => string): string {
  return d.personas
    .filter((p) => grupos.includes(p.grupo))
    .map((p) => {
      const partes = [
        p.hijo && `tuvo al hijo de la línea a los ${p.hijo[0]} (${etiqueta(p.hijo[1])})`,
        p.despues && `vivió ${p.despues[0]} años después (${etiqueta(p.despues[1])})`,
        p.vida && `${p.calculada ? 'en total' : 'murió a los'} ${p.vida[0]} años${p.calculada ? ' (suma de las dos cifras)' : ` (${etiqueta(p.vida[1])})`}`,
        p.nota,
      ].filter(Boolean);
      return `- ${p.nombre} [${d.grupos[p.grupo]}]: ${partes.join('; ')}`;
    })
    .join('\n');
}

const [libroDe, capituloDe, versiculoDe] = [(r: string) => r.split('.')[0], (r: string) => Number(r.split('.')[1]), (r: string) => Number(r.split('.')[2])];

/** Por libro, en el orden de la Biblia: cuántas veces y el primer versículo. */
export function porLibro(refs: string[], orden: string[]): { libro: string; n: number; primera: string }[] {
  const m = new Map<string, { n: number; primera: string }>();
  for (const r of refs) {
    const b = libroDe(r);
    const e = m.get(b);
    if (e) e.n++;
    else m.set(b, { n: 1, primera: r });
  }
  return orden.filter((b) => m.has(b)).map((libro) => ({ libro, ...m.get(libro)! }));
}

/** Las cifras de un tramo de capítulos del mismo libro («gen.5» a «gen.11»), en orden. */
export function cifrasDelTramo(numeros: Numero[], desde: string, hasta: string): Numero[] {
  const [b, c1] = [libroDe(desde), capituloDe(desde)];
  const c2 = libroDe(hasta) === b ? capituloDe(hasta) : c1;
  return numeros
    .filter(([r]) => libroDe(r) === b && capituloDe(r) >= c1 && capituloDe(r) <= c2)
    .sort((x, y) => capituloDe(x[0]) - capituloDe(y[0]) || versiculoDe(x[0]) - versiculoDe(y[0]));
}

/** Cuántas cifras terminan en cada dígito, del 0 al 9. */
export function terminaciones(cifras: Numero[]): number[] {
  const t = Array(10).fill(0) as number[];
  for (const [, v] of cifras) t[v % 10]++;
  return t;
}

// ---------------------------------------------------------------- Lo que casi nadie nota

export type Hallazgo = {
  id: string;
  /** Lo que se ve grande en la tarjeta. */
  cifra: string;
  titulo: string;
  /** Lo que dice el texto, en dos o tres frases, sin interpretar. */
  texto: string;
  grafica: Grafica;
  citas: string[];
  /** Quién lo notó antes: solo testigos comprobados, con dónde abrirlo. */
  notado?: { quien: string; donde: string; href?: string }[];
  /** Una lectura prudente, desde la fe evangélica: lo que sí y lo que no se puede decir. */
  lectura: string;
  /** Capítulos donde se ofrece al leer («¿Te diste cuenta?»), como «gen.5». */
  capitulos: string[];
  /** Etapas de la línea de tiempo (src/lib/historia.ts, PERIODOS) donde se ofrece. */
  periodos: string[];
  pregunta: string;
};

export const HALLAZGOS: Hallazgo[] = [
  {
    id: 'vidas-se-acortan',
    cifra: '969 → 120',
    titulo: 'Las vidas se acortan después del diluvio',
    texto:
      'Antes del diluvio casi todos pasan de 900 años. Después, cada generación vive menos: Sem 600, Arfaxad 438, Peleg 239, Taré 205. Con los patriarcas ya son menos de 200, y Moisés muere a los 120.',
    grafica: { tipo: 'edades', grupos: ['antes', 'despues', 'patriarcas', 'exodo'], medida: 'vida' },
    citas: ['gen.5.27', 'gen.11.10-gen.11.32', 'gen.25.7', 'deu.34.7', 'psa.90.10'],
    notado: [
      { quien: 'Agustín de Hipona', donde: 'La ciudad de Dios, libro XV, capítulos 9 a 15' },
      { quien: 'Flavio Josefo', donde: 'Antigüedades de los judíos, libro I, capítulo 3' },
    ],
    lectura:
      'Muchos lo leen junto a Génesis 6:3 («serán sus días ciento veinte años») y ven en el descenso el peso del pecado sobre la creación; otros entienden ese versículo como el plazo antes del diluvio. El texto muestra la caída de las edades, pero no da una fórmula.',
    capitulos: ['gen.5', 'gen.11'],
    periodos: ['origenes', 'abraham', 'isaac-jacob'],
    pregunta: '¿Por qué las personas vivían tanto antes del diluvio y después cada vez menos?',
  },
  {
    id: 'cifras-genesis-5',
    cifra: '0 2 5 7 9',
    titulo: 'Las 28 edades de Génesis 5 solo terminan en estos cinco números',
    texto:
      'Génesis 5 da 28 edades: cuándo tuvo cada uno a su hijo, cuánto vivió después y cuántos años vivió en total. Ninguna termina en 1, 3, 4, 6 u 8. Lo contó la app en el texto.',
    grafica: { tipo: 'terminaciones', desde: 'gen.5', hasta: 'gen.5' },
    citas: ['gen.5.3-gen.5.32'],
    lectura:
      'Es un dato del texto, y algunos estudiosos evangélicos modernos lo han señalado. Lo que significa no está claro, y la Biblia no esconde códigos: lo que importa del capítulo es la línea de la promesa, de Adán a Noé, y el estribillo «y murió», que solo se rompe con Enoc.',
    capitulos: ['gen.5'],
    periodos: ['origenes'],
    pregunta: '¿Por qué las edades de Génesis 5 terminan solo en 0, 2, 5, 7 o 9?',
  },
  {
    id: 'setenta-veces-siete',
    cifra: '70 × 7',
    titulo: 'Lamec pide venganza «setenta veces siete»; Jesús manda perdonar «setenta veces siete»',
    texto:
      'El descendiente de Caín presume de vengarse sin medida (Génesis 4:24). Cuando Pedro pregunta cuántas veces perdonar, Jesús responde con la misma cifra (Mateo 18:22). En el hebreo, Lamec dice «setenta y siete».',
    grafica: {
      tipo: 'recorrido',
      tema: 'De la venganza al perdón',
      paradas: [
        { ref: 'gen.4.15', nota: 'Siete veces será vengado Caín' },
        { ref: 'gen.4.24', nota: 'Lamec: setenta veces siete' },
        { ref: 'mat.18.21', nota: 'Pedro: ¿hasta siete?' },
        { ref: 'mat.18.22', nota: 'Jesús: setenta veces siete' },
      ],
    },
    citas: ['gen.4.24', 'mat.18.22'],
    notado: [{ quien: 'Las referencias cruzadas clásicas', donde: 'unen Mateo 18:22 con Génesis 4:24 (OpenBible.info)' }],
    lectura:
      'Muchos comentaristas ven aquí un contraste a propósito: la venganza sin límite del hombre caído frente al perdón sin límite del reino. Jesús no fija un número: enseña a no llevar la cuenta.',
    capitulos: ['gen.4', 'mat.18'],
    periodos: ['origenes'],
    pregunta: '¿Qué relación hay entre el «setenta veces siete» de Lamec y el de Jesús?',
  },
];

/** Los hallazgos que se ofrecen al leer este capítulo. */
export const hallazgosDelPeriodo = (periodo: string) => HALLAZGOS.filter((h) => h.periodos.includes(periodo));
export const hallazgosDe = (libro: string, capitulo: number) => HALLAZGOS.filter((h) => h.capitulos.includes(`${libro}.${capitulo}`));

// ---------------------------------------------------------------- Recorridos de Génesis a Apocalipsis

export type Recorrido = { id: string; tema: string; intro: string; paradas: Parada[]; pregunta: string };

export const RECORRIDOS: Recorrido[] = [
  {
    id: 'cordero',
    tema: 'El cordero',
    intro: 'De la pregunta de Isaac al Cordero en el trono.',
    paradas: [
      { ref: 'gen.22.8', nota: 'Dios se proveerá de cordero' },
      { ref: 'exo.12.13', nota: 'La sangre en las puertas' },
      { ref: 'isa.53.7', nota: 'Como cordero al matadero' },
      { ref: 'jhn.1.29', nota: 'He aquí el Cordero de Dios' },
      { ref: '1pe.1.19', nota: 'Rescatados con sangre preciosa' },
      { ref: 'rev.5.6', nota: 'Un Cordero como inmolado' },
    ],
    pregunta: 'Sigue al cordero de Génesis a Apocalipsis',
  },
  {
    id: 'arbol-de-vida',
    tema: 'El árbol de la vida',
    intro: 'Del huerto perdido a la ciudad que viene.',
    paradas: [
      { ref: 'gen.2.9', nota: 'En medio del huerto' },
      { ref: 'gen.3.24', nota: 'Querubines guardan el camino' },
      { ref: 'pro.3.18', nota: 'La sabiduría es árbol de vida' },
      { ref: 'rev.2.7', nota: 'Al que venciere, le daré a comer' },
      { ref: 'rev.22.2', nota: 'Sus hojas sanan a las naciones' },
    ],
    pregunta: 'Sigue el árbol de la vida de Génesis a Apocalipsis',
  },
  {
    id: 'lenguas',
    tema: 'Las lenguas',
    intro: 'Babel divide; Pentecostés une; el cielo canta junto.',
    paradas: [
      { ref: 'gen.11.7', nota: 'Confundamos su lengua' },
      { ref: 'gen.11.9', nota: 'Por eso se llamó Babel' },
      { ref: 'act.2.4', nota: 'Comenzaron a hablar en otras lenguas' },
      { ref: 'act.2.8', nota: 'Cada uno los oye en su lengua' },
      { ref: 'rev.7.9', nota: 'De todas naciones y lenguas' },
    ],
    pregunta: 'Sigue las lenguas de Babel a Apocalipsis',
  },
];
