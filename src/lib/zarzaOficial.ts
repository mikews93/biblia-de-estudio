// Publicaciones de Zarza en Comunidad (api/_zarza.ts): mientras hay poca gente, la cuenta oficial «Zarza» comparte
// cada día un versículo, una reflexión breve o una pregunta para comentar, y de vez en cuando un video o una imagen
// de las redes de Zarza. Siempre va marcada como de Zarza (nunca se hace pasar por una persona) y se va apagando sola
// a medida que la comunidad publica: rellena lo que falta para que el muro no se vea vacío, nada más.
//
// El texto bíblico lo pone el servidor desde la RV1909 (dominio público). Las reflexiones y preguntas son nuestras,
// sin citar autores ni fuentes.

/** El id fijo de la cuenta oficial: el servidor la crea sola la primera vez. */
export const ZARZA_ID = '2a72a000-0000-4000-8000-000000000001';
export const ZARZA_NOMBRE = 'Zarza';

/** Cuántas publicaciones reales de la semana hacen falta para que el muro se vea vivo sin ayuda. */
export const OBJETIVO_SEMANA = 8;
/** Cuántos días hacia atrás pueden verse las publicaciones de Zarza (y cuántos se siembran la primera vez). */
export const DIAS_ZARZA = 7;

export type TipoSemilla = 'resaltado' | 'reflexion' | 'pregunta';

export type Semilla = {
  tipo: TipoSemilla;
  /** Lo que se lee junto al nombre: «Versículo del día», «Pregunta para hoy», «Adviento · 1.er domingo»… */
  etiqueta: string;
  /** El versículo (id de libro de la app, capítulo, versículo); el texto lo pone el servidor. */
  ref?: [string, number, number];
  texto?: string;
};

const V = 'Versículo del día';
const R = 'Para pensar hoy';
const P = 'Pregunta para hoy';

/**
 * Un ciclo de seis semanas: versículo, reflexión y pregunta se turnan, para que el muro no repita la misma forma
 * dos días seguidos. Se elige por la fecha, así todos ven lo mismo el mismo día.
 */
export const BANCO: Semilla[] = [
  { tipo: 'resaltado', etiqueta: V, ref: ['lam', 3, 22] },
  {
    tipo: 'reflexion',
    etiqueta: R,
    ref: ['mat', 11, 28],
    texto: 'Jesús no dice «venid los que ya pueden». Llama a los cansados. Si hoy llegas sin fuerzas, llegas justo a quien te está llamando.',
  },
  {
    tipo: 'pregunta',
    etiqueta: P,
    ref: ['psa', 119, 105],
    texto: '¿Qué versículo te ha alumbrado el camino en una decisión difícil? Cuéntalo para que alguien más lo lea hoy.',
  },
  { tipo: 'resaltado', etiqueta: V, ref: ['isa', 41, 10] },
  {
    tipo: 'reflexion',
    etiqueta: R,
    ref: ['luk', 15, 20],
    texto: 'El padre ve al hijo «cuando aún estaba lejos». No esperó a que llegara limpio ni con un discurso perfecto. Así nos recibe Dios.',
  },
  {
    tipo: 'pregunta',
    etiqueta: P,
    texto: 'Si pudieras sentarte una tarde con un personaje de la Biblia (que no sea Jesús), ¿a quién elegirías y qué le preguntarías?',
  },
  { tipo: 'resaltado', etiqueta: V, ref: ['php', 4, 6] },
  {
    tipo: 'reflexion',
    etiqueta: R,
    ref: ['1ki', 19, 12],
    texto:
      'Elías esperaba a Dios en el viento, el terremoto y el fuego, y lo halló en un silbo apacible. A veces lo que más necesitamos es apagar el ruido.',
  },
  {
    tipo: 'pregunta',
    etiqueta: P,
    ref: ['psa', 23, 1],
    texto: '¿Cuál es el salmo al que vuelves cuando las cosas se ponen difíciles? ¿Por qué ese?',
  },
  { tipo: 'resaltado', etiqueta: V, ref: ['jhn', 14, 27] },
  {
    tipo: 'reflexion',
    etiqueta: R,
    ref: ['gen', 50, 20],
    texto:
      'José pudo decir «Dios lo encaminó a bien» después de años de pozo y de cárcel. Lo que hoy no entiendes todavía no es el final de la historia.',
  },
  {
    tipo: 'pregunta',
    etiqueta: P,
    ref: ['jas', 5, 16],
    texto: '¿Por quién estás orando esta semana? No hace falta decir el nombre: escribe «Oré» en las de los demás.',
  },
  { tipo: 'resaltado', etiqueta: V, ref: ['pro', 3, 5] },
  {
    tipo: 'reflexion',
    etiqueta: R,
    ref: ['mrk', 4, 39],
    texto:
      'Los discípulos tenían a Jesús en la barca y aun así tuvieron miedo. Él no los regañó por remar: calmó el mar. Llévale tu tormenta como está.',
  },
  {
    tipo: 'pregunta',
    etiqueta: P,
    texto: '¿Qué libro de la Biblia te gustaría estudiar a fondo el año que viene? Quizá alguien quiera leerlo contigo.',
  },
  { tipo: 'resaltado', etiqueta: V, ref: ['rom', 8, 28] },
  {
    tipo: 'reflexion',
    etiqueta: R,
    ref: ['jhn', 21, 17],
    texto:
      'Tres negaciones, tres preguntas. Jesús no le pidió a Pedro que se explicara: le preguntó si lo amaba y le devolvió el trabajo. La gracia restaura.',
  },
  {
    tipo: 'pregunta',
    etiqueta: P,
    ref: ['psa', 46, 10],
    texto: '¿Cómo haces para estar quieto delante de Dios en medio de un día lleno? Comparte lo que te funciona.',
  },
  { tipo: 'resaltado', etiqueta: V, ref: ['2co', 12, 9] },
  {
    tipo: 'reflexion',
    etiqueta: R,
    ref: ['rut', 1, 16],
    texto:
      'Rut eligió quedarse cuando lo fácil era volver. La fidelidad no siempre se ve heroica: a veces es acompañar a alguien en el camino largo.',
  },
  {
    tipo: 'pregunta',
    etiqueta: P,
    texto: '¿Qué historia de la Biblia te costaba entender y un día por fin se te abrió? ¿Qué la hizo clara?',
  },
  { tipo: 'resaltado', etiqueta: V, ref: ['jos', 1, 9] },
  {
    tipo: 'reflexion',
    etiqueta: R,
    ref: ['mat', 6, 34],
    texto:
      'El afán de mañana pesa hoy sin ayudar en nada. Jesús nos invita a vivir el día que tenemos en las manos, con el Padre que ya sabe lo que necesitamos.',
  },
  {
    tipo: 'pregunta',
    etiqueta: P,
    ref: ['1th', 5, 18],
    texto: 'Tres cosas por las que hoy das gracias a Dios. Pueden ser pequeñas.',
  },
  { tipo: 'resaltado', etiqueta: V, ref: ['psa', 34, 18] },
  {
    tipo: 'reflexion',
    etiqueta: R,
    ref: ['jhn', 11, 35],
    texto: 'Jesús sabía que iba a resucitar a Lázaro y aun así lloró con sus amigos. Él no mira tu dolor desde lejos.',
  },
  {
    tipo: 'pregunta',
    etiqueta: P,
    texto: '¿Quién te enseñó a leer la Biblia o te la regaló por primera vez? Un buen día para agradecerle.',
  },
  { tipo: 'resaltado', etiqueta: V, ref: ['mic', 6, 8] },
  {
    tipo: 'reflexion',
    etiqueta: R,
    ref: ['neh', 8, 10],
    texto:
      '«El gozo de Jehová es vuestra fortaleza.» Nehemías lo dijo a un pueblo que lloraba al oír la ley. El gozo no niega las lágrimas: las sostiene.',
  },
  {
    tipo: 'pregunta',
    etiqueta: P,
    ref: ['col', 3, 16],
    texto: '¿Qué himno o canción cristiana te sabe a Biblia? Deja el título y el versículo que te recuerda.',
  },
  { tipo: 'resaltado', etiqueta: V, ref: ['heb', 4, 16] },
  {
    tipo: 'reflexion',
    etiqueta: R,
    ref: ['luk', 10, 41],
    texto: 'Marta servía a Jesús y María lo escuchaba. Las dos lo amaban, pero solo una se sentó. Hoy vale la pena sentarse un rato a sus pies.',
  },
  {
    tipo: 'pregunta',
    etiqueta: P,
    texto: '¿A qué hora del día lees la Biblia y dónde? Puede darle ideas a alguien que está empezando.',
  },
  { tipo: 'resaltado', etiqueta: V, ref: ['isa', 40, 31] },
  {
    tipo: 'reflexion',
    etiqueta: R,
    ref: ['gen', 16, 13],
    texto: 'Agar, sola en el desierto, llamó a Dios «el que me ve». Nadie es invisible para Él, aunque se sienta olvidado por todos.',
  },
  {
    tipo: 'pregunta',
    etiqueta: P,
    ref: ['eph', 4, 32],
    texto: '¿Qué te ha ayudado a perdonar cuando no te nacía? Una frase, un versículo o una persona.',
  },
  { tipo: 'resaltado', etiqueta: V, ref: ['jhn', 15, 5] },
  {
    tipo: 'reflexion',
    etiqueta: R,
    ref: ['psa', 51, 10],
    texto: 'David no pidió un corazón mejorado sino uno nuevo, creado por Dios. El arrepentimiento empieza por reconocer que solo Él lo puede hacer.',
  },
  {
    tipo: 'pregunta',
    etiqueta: P,
    texto: '¿Qué te gustaría que alguien te explicara de la Biblia? Escríbelo: otro lector puede tener la respuesta.',
  },
  { tipo: 'resaltado', etiqueta: V, ref: ['1jn', 4, 19] },
  {
    tipo: 'reflexion',
    etiqueta: R,
    ref: ['mat', 14, 30],
    texto:
      'Pedro caminó sobre el agua mientras miraba a Jesús y se hundió al mirar el viento. Y aun hundiéndose, la mano de Jesús llegó «al momento».',
  },
  {
    tipo: 'pregunta',
    etiqueta: P,
    ref: ['psa', 90, 12],
    texto: 'Si este fuera tu último mes del año, ¿qué conversación pendiente tendrías con Dios o con alguien?',
  },
];

/** Domingo de Resurrección (algoritmo gregoriano de Meeus), como «AAAA-MM-DD». */
export function pascua(ano: number): string {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return fecha(Date.UTC(ano, mes - 1, dia));
}

const DIA = 86_400_000;
const fecha = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const ms = (f: string) => Date.parse(`${f}T00:00:00Z`);
const masDias = (f: string, n: number) => fecha(ms(f) + n * DIA);

/** Los cuatro domingos de Adviento del año: el cuarto es el domingo antes de Navidad (o el 24 si cae domingo). */
export function domingosAdviento(ano: number): string[] {
  const navidad = ms(`${ano}-12-25`);
  const dow = new Date(navidad).getUTCDay();
  const cuarto = navidad - (dow === 0 ? 7 : dow) * DIA;
  return [3, 2, 1, 0].map((n) => fecha(cuarto - n * 7 * DIA));
}

/** Los días con publicación propia: Adviento, Navidad, fin de año, Semana Santa y Pentecostés. */
export function especialDe(f: string): Semilla | null {
  const ano = Number(f.slice(0, 4));
  const adviento = domingosAdviento(ano).indexOf(f);
  const ADVIENTO: Semilla[] = [
    {
      tipo: 'reflexion',
      etiqueta: 'Adviento · 1.er domingo',
      ref: ['isa', 9, 2],
      texto:
        'Empieza el Adviento: cuatro semanas para esperar a Jesús como lo esperaba Israel. La luz llega primero a los que andan en tinieblas. ¿Dónde necesitas que alumbre este año?',
    },
    {
      tipo: 'reflexion',
      etiqueta: 'Adviento · 2.º domingo',
      ref: ['isa', 40, 3],
      texto:
        'Segunda semana de Adviento. Juan el Bautista preparó el camino llamando al arrepentimiento. Preparar la Navidad también es enderezar algo por dentro.',
    },
    {
      tipo: 'pregunta',
      etiqueta: 'Adviento · 3.er domingo',
      ref: ['luk', 2, 10],
      texto: 'Tercera semana de Adviento, la del gozo. ¿Qué «nuevas de gran gozo» te ha dado Dios este año? Cuéntalas.',
    },
    {
      tipo: 'reflexion',
      etiqueta: 'Adviento · 4.º domingo',
      ref: ['luk', 1, 38],
      texto:
        'Última semana de Adviento. María no entendía todo y aun así dijo «hágase conforme a tu palabra». Esperar con fe es confiar antes de ver.',
    },
  ];
  if (adviento >= 0) return ADVIENTO[adviento];

  const md = f.slice(5);
  if (md === '12-24')
    return {
      tipo: 'reflexion',
      etiqueta: 'Nochebuena',
      ref: ['luk', 2, 7],
      texto:
        'No había lugar para ellos en el mesón. Esta noche, en medio de la cena y el ruido, hazle lugar a Jesús en la mesa y en la conversación.',
    };
  if (md === '12-25')
    return {
      tipo: 'resaltado',
      etiqueta: '¡Feliz Navidad!',
      ref: ['isa', 9, 6],
    };
  if (md === '12-31')
    return {
      tipo: 'pregunta',
      etiqueta: 'Fin de año',
      ref: ['1sa', 7, 12],
      texto: '«Hasta aquí nos ayudó Jehová.» ¿En qué momento de este año viste la ayuda de Dios? Deja tu «Ebenezer» aquí.',
    };
  if (md === '01-01')
    return {
      tipo: 'reflexion',
      etiqueta: 'Año nuevo',
      ref: ['lam', 3, 23],
      texto: 'Sus misericordias son nuevas cada mañana, también la primera del año. No hace falta tenerlo todo resuelto para empezar con Él.',
    };

  const escuchar = escucharDe(f);
  if (escuchar) return escuchar;

  const resurreccion = pascua(ano);
  if (f === masDias(resurreccion, -2))
    return {
      tipo: 'resaltado',
      etiqueta: 'Viernes Santo',
      ref: ['isa', 53, 5],
    };
  if (f === resurreccion)
    return {
      tipo: 'resaltado',
      etiqueta: '¡Cristo vive!',
      ref: ['mat', 28, 6],
    };
  if (f === masDias(resurreccion, 49))
    return {
      tipo: 'reflexion',
      etiqueta: 'Pentecostés',
      ref: ['act', 2, 4],
      texto:
        'Hoy se recuerda la venida del Espíritu Santo sobre la iglesia. El mismo Espíritu que llenó a los discípulos sigue dando valor para hablar de Jesús.',
    };
  return null;
}

/**
 * «Zarza quiere escucharte» (Mike, 2026-12-17): unos días la pregunta de Zarza es para quienes usan la app: si les está
 * gustando y qué mejorarían o les gustaría ver. Sale en la tarjeta «Hoy en la comunidad» y en el muro, y las respuestas
 * llegan como comentarios a la publicación. `desde` es el primer día; las demás preguntas van `dias` después (sin
 * pisar Adviento ni las fiestas). En Vercel, ZARZA_ESCUCHAR=AAAA-MM-DD la mueve a otra fecha y «0» la apaga.
 */
export const ESCUCHAR = {
  desde: '2026-12-18' as string | null,
  preguntas: [
    {
      dias: 0,
      semilla: {
        tipo: 'pregunta',
        etiqueta: 'Zarza quiere escucharte',
        texto: '¿Te está gustando Zarza? Cuéntanos con toda sinceridad qué es lo que más usas y en qué te ha servido. Leemos cada respuesta.',
      },
    },
    {
      dias: 1,
      semilla: {
        tipo: 'pregunta',
        etiqueta: 'Zarza quiere escucharte',
        ref: ['pro', 15, 22],
        texto:
          '¿Qué mejorarías de Zarza o qué te gustaría ver en ella? Una función, un plan de lectura, algo que te estorba… Todo nos ayuda a hacerla mejor.',
      },
    },
    {
      dias: 4,
      semilla: {
        tipo: 'pregunta',
        etiqueta: 'Zarza quiere escucharte',
        texto: 'Si pudieras pedirle una sola cosa a Zarza para el 2027, ¿cuál sería?',
      },
    },
  ] as { dias: number; semilla: Semilla }[],
};

function desdeEscuchar(): string | null {
  const env = typeof process !== 'undefined' ? process.env?.ZARZA_ESCUCHAR : undefined;
  if (env === '0') return null;
  return env && /^\d{4}-\d{2}-\d{2}$/.test(env) ? env : ESCUCHAR.desde;
}

/** La pregunta de «Zarza quiere escucharte» de una fecha, o null si ese día no toca. */
export function escucharDe(f: string, desde = desdeEscuchar()): Semilla | null {
  if (!desde) return null;
  return ESCUCHAR.preguntas.find((p) => masDias(desde, p.dias) === f)?.semilla ?? null;
}

/** Lo que Zarza publica en una fecha («AAAA-MM-DD»): el día especial o el que toca del ciclo. */
export function semillaDelDia(f: string): Semilla {
  const especial = especialDe(f);
  if (especial) return especial;
  const n = Math.floor(ms(f) / DIA);
  return BANCO[((n % BANCO.length) + BANCO.length) % BANCO.length];
}

/** Las fechas que Zarza debería tener publicadas: hoy y los días anteriores, de la más vieja a la más nueva. */
export function fechasASembrar(hoy: string, dias = DIAS_ZARZA): string[] {
  return Array.from({ length: dias }, (_, i) => masDias(hoy, i - dias + 1));
}

/**
 * Cuántas publicaciones de Zarza se muestran: las que faltan para llegar a OBJETIVO_SEMANA publicaciones reales.
 * Con una comunidad viva, Zarza desaparece del muro sola.
 */
export function cuantasDeZarza(reales: number): number {
  return Math.max(0, Math.min(DIAS_ZARZA + 2, OBJETIVO_SEMANA - reales));
}

/** Cada cuántos días un video, historia o carrusel de las redes ocupa el lugar de la publicación del día. */
export const CADA_MEDIO = 3;
export const esDiaDeMedio = (f: string) => Math.floor(ms(f) / DIA) % CADA_MEDIO === 0 && !especialDe(f);

/**
 * Aviso fijado de Zarza que cuenta lo que cuesta la app e invita a sembrar (hilo «Invitar a donar en redes y en la
 * app», 2026-12-10). Sale arriba del muro `DIAS_AVISO` días desde `desde`, una sola vez por persona: «Ahora no» lo
 * oculta como cualquier publicación de Zarza. Nunca en el Modo Jóvenes ni a quien ya siembra, y no en iPhone (allí no
 * hay cómo sembrar). Con `desde` en null está apagado: Mike lo enciende cuando sembrar desde Android funcione, aquí o con la variable
 * ZARZA_AVISO_SEMBRAR=AAAA-MM-DD en Vercel (la lee api/comunidades.ts).
 */
export const AVISO_SEMBRAR = {
  desde: null as string | null,
  dias: 3,
  etiqueta: 'Zarza te cuenta',
  texto:
    'Esta semana llegaron muchas personas nuevas a Zarza. ¡Bienvenidos! 🌱 Queremos contarles cómo se sostiene: no tiene anuncios ni vende datos, y la IA, las voces y los servidores los paga hoy una sola persona. Si Zarza te ha servido, puedes sembrar desde 1 USD. Si no, una reseña o compartirla con alguien también la sostiene. Gracias por estar aquí.',
};

/** La clave del aviso vigente hoy («aviso:sembrar:AAAA-MM-DD»), o null si no toca. */
export function avisoSembrarHoy(hoy: string, aviso: { desde: string | null; dias: number } = AVISO_SEMBRAR): string | null {
  if (!aviso.desde) return null;
  const dif = (ms(hoy) - ms(aviso.desde)) / DIA;
  return dif >= 0 && dif < aviso.dias ? `aviso:sembrar:${aviso.desde}` : null;
}
