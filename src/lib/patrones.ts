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
  /** La gráfica tocable; las figuras de un solo pasaje no la necesitan. */
  grafica?: Grafica;
  /** Qué clase de hallazgo es: un patrón contado por la app, una figura que vieron los Padres, un versículo que se
   * debatió en un concilio o un número que explicaron. Da el rótulo de la fila. */
  clase?: 'patron' | 'figura' | 'concilio' | 'numero';
  /** Las palabras de quien lo notó, traducidas de la edición de Schaff (dominio público). */
  cita?: { texto: string; quien: string };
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
    notado: [
      { quien: 'Tertuliano', donde: 'Sobre la oración (hacia el año 200)' },
      { quien: 'Basilio de Cesarea', donde: 'Carta 260, 3 y 5' },
      { quien: 'Gregorio Nacianceno', donde: 'Discurso 41, 3' },
    ],
    cita: {
      texto: 'Pedro preguntó si había que perdonar siete veces, y Él dijo: «setenta y siete veces», para rehacer la ley para bien; porque en el Génesis la venganza se fijó en «siete veces» para Caín, y para Lamec en «setenta y siete veces».',
      quien: 'Tertuliano, Sobre la oración',
    },
    lectura:
      'Muchos comentaristas ven aquí un contraste a propósito: la venganza sin límite del hombre caído frente al perdón sin límite del reino. Jesús no fija un número: enseña a no llevar la cuenta.',
    capitulos: ['gen.4', 'mat.18'],
    periodos: ['origenes'],
    pregunta: '¿Qué relación hay entre el «setenta veces siete» de Lamec y el de Jesús?',
  },
  // ---- Figuras que vieron los Padres: cada una con su testigo comprobado en la edición de Schaff (pipeline/build_padres.py).
  {
    id: 'isaac-lena',
    clase: 'figura',
    cifra: 'Gn 22 → Jn 19',
    titulo: 'Isaac carga la leña; Jesús carga su cruz',
    texto:
      'Abraham pone la leña sobre su hijo Isaac y suben juntos al monte (Génesis 22:6). Siglos después, Jesús sale cargando su cruz hacia el Calvario (Juan 19:17). Y Abraham había dicho: «Dios se proveerá de cordero».',
    grafica: {
      tipo: 'recorrido',
      tema: 'La leña y la cruz',
      paradas: [
        { ref: 'gen.22.6', nota: 'Isaac carga la leña' },
        { ref: 'gen.22.8', nota: 'Dios se proveerá de cordero' },
        { ref: 'gen.22.13', nota: 'Un carnero en lugar del hijo' },
        { ref: 'jhn.19.17', nota: 'Jesús carga su cruz' },
      ],
    },
    citas: ['gen.22.6', 'jhn.19.17'],
    notado: [
      { quien: 'Tertuliano', donde: 'Respuesta a los judíos, 10' },
      { quien: 'Clemente de Alejandría', donde: 'El pedagogo, libro I' },
      { quien: 'Juan Crisóstomo', donde: 'Homilías sobre Juan, 85' },
      { quien: 'Agustín de Hipona', donde: 'La ciudad de Dios, XVI, 32' },
    ],
    cita: {
      texto: 'Isaac, llevado por su padre como víctima y cargando él mismo su leña, ya señalaba la muerte de Cristo, entregado como víctima por el Padre y cargando la leña de su propia pasión.',
      quien: 'Tertuliano, Respuesta a los judíos, 10',
    },
    lectura:
      'Hebreos 11:17-19 ya lee a Isaac como figura de muerte y resurrección. Los Padres vieron además la leña y la cruz; también notaron la diferencia: Isaac no murió, y Dios proveyó otro sacrificio.',
    capitulos: ['gen.22', 'jhn.19'],
    periodos: ['abraham'],
    pregunta: '¿Por qué los padres de la Iglesia vieron a Jesús en Isaac cargando la leña?',
  },
  {
    id: 'cordon-rahab',
    clase: 'figura',
    cifra: 'Hilo de grana',
    titulo: 'El cordón rojo de Rahab y la sangre que salva',
    texto:
      'Para salvarse cuando cayera Jericó, Rahab debía atar a su ventana un cordón de grana (Josué 2:18). Toda su familia quedaba a salvo dentro de la casa. Rahab aparece después en la genealogía de Jesús (Mateo 1:5).',
    grafica: {
      tipo: 'recorrido',
      tema: 'Una señal roja',
      paradas: [
        { ref: 'exo.12.13', nota: 'La sangre en las puertas' },
        { ref: 'jos.2.18', nota: 'El cordón de grana' },
        { ref: 'jos.6.25', nota: 'Rahab y su casa, salvas' },
        { ref: 'mat.1.5', nota: 'Rahab en la línea de Jesús' },
        { ref: 'heb.11.31', nota: 'Por la fe' },
      ],
    },
    citas: ['jos.2.18', 'jos.6.25', 'heb.11.31'],
    notado: [
      { quien: 'Clemente de Roma', donde: 'Carta a los corintios, 12 (hacia el año 96)' },
      { quien: 'Ambrosio de Milán', donde: 'Exposición de la fe, V, 10' },
      { quien: 'Jerónimo', donde: 'Carta 52, 3' },
      { quien: 'Agustín de Hipona', donde: 'Comentario al Salmo 87' },
    ],
    cita: {
      texto: 'Le dieron una señal: que colgara de su casa un cordón de grana. Así dejaron ver que la redención vendría por la sangre del Señor a todos los que creen y esperan en Dios.',
      quien: 'Clemente de Roma, Carta a los corintios, 12',
    },
    lectura:
      'Es de las figuras más antiguas: Clemente escribió casi en tiempos de los apóstoles. Hebreos y Santiago ponen a Rahab como ejemplo de fe; el cordón es una lectura de los Padres, no algo que el texto explique.',
    capitulos: ['jos.2', 'jos.6'],
    periodos: ['conquista'],
    pregunta: '¿Qué vieron los primeros cristianos en el cordón rojo de Rahab?',
  },
  {
    id: 'arca-bautismo',
    clase: 'figura',
    cifra: '8 personas',
    titulo: 'El arca de Noé y el bautismo',
    texto:
      'En el arca se salvaron ocho personas «por agua». Pedro dice que el bautismo es la figura que corresponde a eso (1 Pedro 3:20-21): no quitar las inmundicias de la carne, sino la demanda de una buena conciencia hacia Dios.',
    grafica: {
      tipo: 'recorrido',
      tema: 'Salvados por agua',
      paradas: [
        { ref: 'gen.7.1', nota: 'Entra en el arca' },
        { ref: 'gen.7.23', nota: 'Solo quedó Noé y los suyos' },
        { ref: 'exo.14.22', nota: 'Por en medio del mar' },
        { ref: '1pe.3.20', nota: 'Ocho personas salvadas por agua' },
        { ref: '1pe.3.21', nota: 'La figura del bautismo' },
      ],
    },
    citas: ['gen.7.23', '1pe.3.20', '1pe.3.21'],
    notado: [
      { quien: 'Agustín de Hipona', donde: 'Carta 164' },
      { quien: 'Cipriano de Cartago', donde: 'Carta 75' },
    ],
    cita: {
      texto: 'Los que han creído y son salvos por el bautismo pueden compararse con los que entonces, estando en el arca, fueron salvados por el agua.',
      quien: 'Agustín de Hipona, Carta 164',
    },
    lectura:
      'Aquí la figura la da la misma Escritura. Pedro aclara que lo que salva no es el agua, sino Cristo resucitado; el bautismo es la demanda de una buena conciencia hacia Dios.',
    capitulos: ['gen.7', '1pe.3'],
    periodos: ['origenes'],
    pregunta: '¿Qué tiene que ver el arca de Noé con el bautismo, según 1 Pedro 3?',
  },
  {
    id: 'costado',
    clase: 'figura',
    cifra: 'Gn 2 → Jn 19',
    titulo: 'Del costado de Adán, Eva; del costado de Cristo, sangre y agua',
    texto:
      'Dios hace dormir a Adán, toma una de sus costillas (en hebreo, la palabra también es «costado») y forma a la mujer (Génesis 2:21-22). En la cruz, un soldado abre el costado de Jesús y sale sangre y agua (Juan 19:34). Pablo llama a la unión de Cristo y la Iglesia un «gran misterio» (Efesios 5:32).',
    grafica: {
      tipo: 'recorrido',
      tema: 'Del costado',
      paradas: [
        { ref: 'gen.2.21', nota: 'Adán duerme; Dios toma una costilla' },
        { ref: 'gen.2.23', nota: 'Hueso de mis huesos' },
        { ref: 'jhn.19.34', nota: 'Sangre y agua del costado' },
        { ref: 'eph.5.32', nota: 'Cristo y la Iglesia' },
      ],
    },
    citas: ['gen.2.21', 'jhn.19.34', 'eph.5.32'],
    notado: [{ quien: 'Tertuliano', donde: 'Sobre el alma, 43' }],
    cita: {
      texto: 'Como Adán fue figura de Cristo, el sueño de Adán anunciaba la muerte de Cristo, para que de la herida de su costado fuera figurada, como Eva, la Iglesia, la verdadera madre de los vivientes.',
      quien: 'Tertuliano, Sobre el alma, 43',
    },
    lectura:
      'Pablo une a Adán con Cristo (Romanos 5:14) y el matrimonio con Cristo y la Iglesia (Efesios 5). Que el costado abierto sea esa figura es una lectura de los Padres, no una enseñanza explícita del texto.',
    capitulos: ['gen.2', 'jhn.19'],
    periodos: ['origenes'],
    pregunta: '¿Por qué los padres de la Iglesia relacionaron el costado de Adán con el costado de Cristo en la cruz?',
  },
  // ---- Versículos que se debatieron en los concilios (src/lib/herejias.ts).
  {
    id: 'proverbios-8-22',
    clase: 'concilio',
    cifra: 'Pr 8:22',
    titulo: '«Jehová me poseía»: el versículo que usó Arrio',
    texto:
      'Proverbios 8 hace hablar a la Sabiduría: «Jehová me poseía en el principio de su camino» (8:22). La traducción griega decía «me creó», y Arrio lo leyó del Hijo para enseñar que era una criatura. El concilio de Nicea confesó al Hijo «engendrado, no creado».',
    citas: ['pro.8.22', 'pro.8.30', 'jhn.1.1', 'col.1.16'],
    notado: [
      { quien: 'Atanasio de Alejandría', donde: 'Carta a los obispos de Egipto, 17' },
      { quien: 'Hilario de Poitiers', donde: 'Sobre la Trinidad, I, 35' },
    ],
    cita: {
      texto: 'Pero está escrito, dicen ellos: «El Señor me creó al principio de sus caminos». ¡Oh, ignorantes! También lo llaman las Escrituras siervo, cordero y oveja, y dicen que padeció cansancio y sed.',
      quien: 'Atanasio, Carta a los obispos de Egipto, 17',
    },
    lectura:
      'Atanasio respondió que esas palabras hablan de lo que el Hijo tomó al hacerse hombre, no de su ser eterno. Juan 1:1-3 dice que todo fue hecho por medio del Verbo: Él no está entre lo creado.',
    capitulos: ['pro.8'],
    periodos: [],
    pregunta: '¿Por qué Proverbios 8:22 fue tan importante en la discusión con Arrio y en el concilio de Nicea?',
  },
  {
    id: 'juan-1-1',
    clase: 'concilio',
    cifra: 'Jn 1:1',
    titulo: '«Era el Verbo»: una frase contra dos errores',
    texto:
      'Juan 1:1 dice tres cosas: el Verbo ya «era» en el principio, estaba «con Dios» y «era Dios». Los Padres vieron ahí la respuesta a Arrio, que decía que el Hijo había empezado a existir, y a Sabelio, que decía que el Padre y el Hijo son la misma persona.',
    citas: ['jhn.1.1', 'jhn.1.2', 'jhn.1.3', 'jhn.1.14'],
    notado: [
      { quien: 'Ambrosio de Milán', donde: 'Exposición de la fe, I, 8, 57' },
      { quien: 'Agustín de Hipona', donde: 'Tratados sobre el Evangelio de Juan, 1' },
      { quien: 'Atanasio de Alejandría', donde: 'Carta festal 11' },
    ],
    cita: {
      texto: 'Lo que era «en el principio» no está encerrado en el tiempo: que calle, pues, Arrio. Lo que estaba «con Dios» no se confunde con Él: que calle también Sabelio.',
      quien: 'Ambrosio, Exposición de la fe, I, 8, 57',
    },
    lectura:
      'Las tres frases se sostienen juntas: eterno, distinto del Padre y Dios. Así lo confesó Nicea y así lo confiesan las iglesias evangélicas.',
    capitulos: ['jhn.1'],
    periodos: [],
    pregunta: '¿Cómo usaron los padres de la Iglesia Juan 1:1 contra Arrio y contra Sabelio?',
  },
  {
    id: 'filipenses-2-6',
    clase: 'concilio',
    cifra: 'Fil 2:6',
    titulo: '«En forma de Dios»: Dios de verdad y hombre de verdad',
    texto:
      'Filipenses 2:6-7 dice que Cristo, «siendo en forma de Dios», se despojó y tomó «forma de siervo». Los Padres razonaron: si la forma de siervo es ser hombre de verdad, la forma de Dios es ser Dios de verdad.',
    citas: ['php.2.6', 'php.2.7', 'php.2.11'],
    notado: [
      { quien: 'Juan Crisóstomo', donde: 'Homilías sobre Filipenses, 6 y 7' },
      { quien: 'Atanasio de Alejandría', donde: 'Carta 60, a Adelfio, 4' },
    ],
    cita: {
      texto: '¿Qué diremos contra Arrio, que dice que el Hijo es de otra sustancia? «Tomó forma de siervo» quiere decir que se hizo hombre; por eso «siendo en forma de Dios» quiere decir que era Dios.',
      quien: 'Juan Crisóstomo, Homilías sobre Filipenses, 6',
    },
    lectura:
      'El himno no dice que Cristo dejara de ser Dios, sino que no se aferró a su gloria y se humilló hasta la cruz. Por eso Pablo lo pone como ejemplo de humildad para la iglesia.',
    capitulos: ['php.2'],
    periodos: [],
    pregunta: '¿Qué significa que Cristo era «en forma de Dios» y tomó «forma de siervo», y cómo lo usaron contra Arrio?',
  },
  // ---- Números que explicaron los Padres: lo que vieron, sin numerología.
  {
    id: 'peces-153',
    clase: 'numero',
    cifra: '153',
    titulo: 'Los 153 peces de la última pesca',
    texto:
      'Después de resucitar, Jesús manda echar la red a la derecha y sacan «ciento cincuenta y tres peces grandes; y siendo tantos, la red no se rompió» (Juan 21:11). Juan anota la cifra exacta, como quien los contó.',
    citas: ['jhn.21.6', 'jhn.21.11', 'luk.5.6'],
    notado: [
      { quien: 'Agustín de Hipona', donde: 'Tratados sobre el Evangelio de Juan, 122 y 123' },
      { quien: 'Agustín de Hipona', donde: 'Comentario al Salmo 50' },
    ],
    cita: {
      texto: 'Si al diez de la ley añadimos el Espíritu Santo, figurado por el siete, tenemos diecisiete; y si se suman todos los números del uno al diecisiete, el total es ciento cincuenta y tres.',
      quien: 'Agustín, Tratados sobre Juan, 122',
    },
    lectura:
      'Es cierto que 153 es la suma de 1 a 17. Agustín lo leyó como la Iglesia completa de los salvados; otros solo ven a un testigo que recuerda lo que contó. El texto no lo explica: lo seguro es la abundancia y que la red no se rompió, al revés que en Lucas 5:6.',
    capitulos: ['jhn.21'],
    periodos: [],
    pregunta: '¿Por qué Juan dice que eran 153 peces y qué vieron en ese número los padres de la Iglesia?',
  },
  {
    id: 'cuarenta',
    clase: 'numero',
    cifra: '40',
    titulo: 'Cuarenta: los tiempos de prueba y de preparación',
    texto:
      'Cuarenta días de lluvia en el diluvio, cuarenta días de Moisés en el monte, cuarenta años en el desierto, cuarenta días de Elías hasta Horeb y cuarenta días de Jesús en el desierto. Toca una barra para ver dónde aparece.',
    grafica: { tipo: 'numero', valor: 40 },
    citas: ['gen.7.12', 'exo.24.18', 'num.14.33', '1ki.19.8', 'mat.4.2', 'act.1.3'],
    notado: [
      { quien: 'Atanasio de Alejandría', donde: 'Cartas festales 1 y 3' },
      { quien: 'Agustín de Hipona', donde: 'Comentario al Salmo 50' },
    ],
    cita: {
      texto: 'No se dice que Moisés ayunara más de cuarenta días, los que pasó hablando con Dios: mientras hablaba con Dios ayunaba en el cuerpo, pero se alimentaba de palabras divinas.',
      quien: 'Atanasio, Carta festal 1',
    },
    lectura:
      'El cuarenta acompaña tiempos de prueba, espera y preparación, y Jesús repite en el desierto los cuarenta de Israel, pero sin caer. No es una clave escondida: es el ritmo con que Dios forma a su pueblo.',
    capitulos: ['mat.4', 'exo.34'],
    periodos: ['desierto'],
    pregunta: '¿Qué tienen en común los cuarenta días y los cuarenta años de la Biblia?',
  },
];

/** Los hallazgos de una etapa de la línea de tiempo y los que se ofrecen al leer un capítulo. */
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
