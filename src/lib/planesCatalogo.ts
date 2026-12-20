// Catálogo de planes de lectura. Dos clases:
// - «a tu ritmo»: una lista de capítulos que se reparte en días según los minutos que la persona tiene;
// - retos «de temporada»: un capítulo por día con fecha común para todos, siguiendo el año cristiano
//   (Cuaresma, Semana Santa, Pentecostés, Adviento y Año nuevo). Cada día trae una pregunta para pensar:
//   lo que se busca es profundidad, no velocidad.

import type { Icono } from './iconos';
import { CRONOLOGICO, CRONOLOGICO_POR_DIA } from './planCronologico';

/** Los dibujos de la línea de tiempo y dos más: el libro abierto y el sol. */
export type PlanIcono = Icono | 'libro' | 'sol';

export type Season = 'cuaresma' | 'semana-santa' | 'pentecostes' | 'adviento' | 'anio-nuevo' | 'biblia-anio';

/** [libro, capítulo] o [libro] para el libro entero. */
type Spec = [string, number?];

export type PlanDef = {
  id: string;
  title: string;
  description: string;
  /** Símbolo de texto para el título de los avisos push, que no pueden llevar un dibujo. */
  icon: string;
  /** El ícono de línea con que se ve el plan en la app (src/components/PlanIcon.tsx). */
  icono: PlanIcono;
  /** Capítulos en orden; un libro sin capítulo significa el libro entero. */
  spec: Spec[];
  /** Solo en los de temporada: un título por día, en el mismo orden que los capítulos. */
  days?: string[];
  /** Solo en los de temporada: una pregunta para pensar por día. */
  questions?: string[];
  season?: Season;
  /**
   * Solo en los planes para un momento de la vida (ansiedad, duelo, culpa…): un capítulo al día, con título y pregunta
   * como los de temporada pero sin fechas. Se sugieren en «Para ti» de Hoy (src/lib/paraTi.ts) y terminan en la cruz o
   * en la resurrección.
   */
  tema?: string;
  /**
   * Solo en «Con los predicadores»: el sermón clásico de cada día (src/lib/sermones.ts), en el mismo orden que los capítulos.
   * Se lee como los de un tema: un capítulo al día, sin fechas ni ritmo.
   */
  sermones?: string[];
  /**
   * Cuántos capítulos lleva cada día (si falta, uno). En los planes que crea la gente (src/lib/planUsuario.ts), con la
   * reflexión de quien lo escribió para cada día y su nombre; en un reto de temporada, los días de varios capítulos de
   * «La Biblia en un año, juntos».
   */
  porDia?: number[];
  notas?: string[];
  autor?: string;
  /** Planes de la comunidad: «zarza:<id>» o la dirección de su foto (src/lib/planUsuario.ts). */
  portada?: string;
  /**
   * Los planes «para leer con alguien» (un grupo, la pareja): su código fijo de plan, como el de un plan de la
   * comunidad, para que un grupo lo elija y lo lea junto desde la fecha que quiera (src/lib/planesJuntos.ts).
   */
  juntos?: string;
};

const OT = [
  'gen', 'exo', 'lev', 'num', 'deu', 'jos', 'jdg', 'rut', '1sa', '2sa', '1ki', '2ki', '1ch', '2ch', 'ezr', 'neh',
  'est', 'job', 'psa', 'pro', 'ecc', 'sng', 'isa', 'jer', 'lam', 'ezk', 'dan', 'hos', 'jol', 'amo', 'oba', 'jon',
  'mic', 'nam', 'hab', 'zep', 'hag', 'zec', 'mal',
];
const NT = [
  'mat', 'mrk', 'luk', 'jhn', 'act', 'rom', '1co', '2co', 'gal', 'eph', 'php', 'col', '1th', '2th', '1ti', '2ti',
  'tit', 'phm', 'heb', 'jas', '1pe', '2pe', '1jn', '2jn', '3jn', 'jud', 'rev',
];

const books = (ids: string[]): Spec[] => ids.map((id) => [id]);

export const PLANS: PlanDef[] = [
  {
    id: 'juan',
    title: 'El Evangelio de Juan',
    description: 'Para conocer a Jesús de cerca: sus señales, sus palabras y su cruz. Un buen primer plan.',
    icon: '✚',
    icono: 'lampara',
    spec: [['jhn']],
  },
  {
    id: 'marcos',
    title: 'Marcos, la vida de Jesús',
    description: 'El evangelio más corto y directo, lleno de acción. Se lee en pocas semanas.',
    icon: '✦',
    icono: 'pluma',
    spec: [['mrk']],
  },
  {
    id: 'salmos',
    title: 'Los Salmos',
    description: 'Ciento cincuenta oraciones para aprender a hablar con Dios en la alegría y en la angustia.',
    icon: '♪',
    icono: 'arpa',
    spec: [['psa']],
  },
  {
    id: 'proverbios',
    title: 'Proverbios',
    description: 'Sabiduría práctica para el trabajo, la familia, las palabras y el dinero.',
    icon: '◆',
    icono: 'corona',
    spec: [['pro']],
  },
  {
    id: 'romanos',
    title: 'Romanos',
    description: 'El evangelio explicado paso a paso: pecado, gracia, fe y vida nueva.',
    icon: '¶',
    icono: 'pergamino',
    spec: [['rom']],
  },
  {
    id: 'genesis',
    title: 'Génesis',
    description: 'Los comienzos: la creación, la caída y las promesas a Abraham, Isaac, Jacob y José.',
    icon: '☼',
    icono: 'olas',
    spec: [['gen']],
  },
  {
    id: 'nt',
    title: 'El Nuevo Testamento',
    description: 'De Mateo a Apocalipsis, a tu paso.',
    icon: '✧',
    icono: 'paloma',
    spec: books(NT),
  },
  {
    id: 'biblia',
    title: 'La Biblia completa',
    description: 'De Génesis a Apocalipsis. Con unos 13 minutos al día se lee en un año.',
    icon: '☰',
    icono: 'libro',
    spec: books([...OT, ...NT]),
  },

  {
    id: 'cuaresma',
    season: 'cuaresma',
    title: 'Cuaresma: camino a la cruz',
    description:
      'Cuarenta días desde el Miércoles de Ceniza hasta la Pascua. Los domingos no hay lectura nueva: son para descansar o ponerte al día.',
    icon: '✝',
    icono: 'cruz',
    spec: [
      ['psa', 51], ['jol', 2], ['isa', 58], ['mat', 4], ['mat', 5], ['mat', 6], ['mat', 7], ['gen', 22], ['exo', 12],
      ['psa', 22], ['isa', 53], ['luk', 15], ['jhn', 3], ['jhn', 4], ['jhn', 6], ['jhn', 8], ['jhn', 9], ['jhn', 10],
      ['jhn', 11], ['luk', 18], ['luk', 19], ['mrk', 10], ['mrk', 11], ['mrk', 12], ['mrk', 13], ['jhn', 12],
      ['jhn', 13], ['jhn', 14], ['jhn', 15], ['jhn', 16], ['jhn', 17], ['mat', 26], ['mrk', 14], ['luk', 22],
      ['jhn', 18], ['mat', 27], ['luk', 23], ['jhn', 19], ['heb', 9], ['heb', 10], ['jhn', 20],
    ],
    days: [
      'Crea en mí un corazón limpio', 'Volved a mí de todo corazón', 'El ayuno que Dios quiere', 'Tentado en el desierto',
      'Las bienaventuranzas', 'La oración en lo secreto', 'La casa sobre la roca', 'Dios proveerá el cordero',
      'La sangre de la Pascua', '¿Por qué me has desamparado?', 'Herido por nuestras rebeliones', 'El padre que corre',
      'Nacer de nuevo', 'El agua viva', 'El pan de vida', 'La verdad os libertará', 'Ahora veo', 'El buen pastor',
      'Yo soy la resurrección', 'Ten misericordia de mí', 'Zaqueo y la entrada en Jerusalén', 'Vino a servir',
      'La higuera y el templo', 'El mayor mandamiento', 'Velad', 'Si el grano de trigo no muere', 'Lavó sus pies',
      'Yo soy el camino', 'La vid y los pámpanos', 'El Consolador', 'La oración de Jesús', 'Getsemaní',
      'La negación de Pedro', 'La última cena', 'Arrestado', 'Crucificado', 'Hoy estarás conmigo en el paraíso',
      'Consumado es', 'Una sola ofrenda', 'Acerquémonos con confianza', '¡Ha resucitado!',
    ],
    questions: [
      '¿Qué te gustaría pedirle a Dios que limpie o renueve en ti durante esta Cuaresma?',
      'Joel pide rasgar el corazón y no los vestidos. ¿Qué diferencia hay entre arrepentirse por fuera y por dentro?',
      'Según Isaías, ¿qué ayuno agrada a Dios? ¿A quién podrías servir esta semana?',
      'Jesús respondió cada tentación con la Escritura. ¿Qué versículo te ayudaría en tu tentación más frecuente?',
      '¿Cuál de las bienaventuranzas te cuesta más vivir, y por qué?',
      '¿Qué haces para que otros te vean, y qué haces solo para Dios?',
      '¿Qué enseñanza de Jesús has oído muchas veces pero todavía no pones en práctica?',
      '¿Qué te enseña Abraham sobre confiar en Dios cuando no entiendes lo que te pide?',
      '¿Cómo apunta el cordero de la Pascua a lo que Jesús hizo por ti?',
      'Jesús oró este salmo en la cruz. ¿Qué te dice que una oración pueda empezar en la angustia y terminar en alabanza?',
      'Lee despacio los versículos 4 a 6. ¿Qué palabra te detiene, y por qué?',
      '¿Te pareces hoy más al hijo menor o al mayor? ¿Qué te dice el padre a ti?',
      '¿Qué significa para ti «nacer de nuevo»? ¿Cómo se lo explicarías a un amigo?',
      '¿Con qué intentas calmar una sed que no se sacia? ¿Qué te ofrece Jesús en su lugar?',
      'Muchos dejaron a Jesús ese día. ¿Qué te hace quedarte, como Pedro: «¿a quién iremos?»?',
      '¿De qué te gustaría que la verdad de Jesús te hiciera libre?',
      'El ciego contó lo que sabía: «antes era ciego y ahora veo». ¿Qué ha cambiado en ti desde que conoces a Jesús?',
      '¿En qué situación de hoy necesitas escuchar la voz del buen pastor?',
      'Jesús lloró con Marta y María antes de resucitar a Lázaro. ¿Qué te dice eso de cómo te acompaña en tu dolor?',
      '¿Te identificas más con el fariseo o con el publicano? ¿Cómo sería orar hoy como el publicano?',
      'Zaqueo cambió su manera de usar el dinero. ¿Qué cambio concreto trae Jesús a tu vida?',
      'Jesús vino a servir y no a ser servido. ¿Dónde puedes servir esta semana sin que nadie lo note?',
      'La higuera tenía hojas pero no fruto. ¿Hay algo en tu fe que se ve bien por fuera pero no da fruto?',
      '¿Qué significaría amar a Dios con toda tu mente, y no solo con el corazón?',
      '¿Qué te ayuda a vivir despierto y preparado, sin miedo, esperando a Jesús?',
      '¿A qué necesitas morir para que Dios dé fruto en ti?',
      '¿A quién te cuesta servir? ¿Cómo sería, en la práctica, lavarle los pies?',
      '¿Qué te turba hoy? Lee los versículos 1 y 27 como palabras dirigidas a ti.',
      '¿Qué te ayuda a permanecer en Jesús durante un día normal?',
      '¿Qué hace el Espíritu Santo según este capítulo? ¿Cuál de esas cosas necesitas hoy?',
      'En el versículo 20 Jesús oró por ti. ¿Qué pidió, y qué sientes al saberlo?',
      '«No como yo quiero, sino como tú». ¿En qué área de tu vida te cuesta orar así?',
      'Pedro lloró amargamente, pero Jesús no lo desechó. ¿Qué esperanza te da su historia cuando fallas?',
      'Jesús dijo «haced esto en memoria de mí». ¿Qué recuerdas de Él cuando participas de la Santa Cena?',
      'Jesús se entregó cuando podía escapar. ¿Qué te dice eso de su amor por ti?',
      '¿Qué personaje de este capítulo te sorprende más, y por qué?',
      'El ladrón no tenía nada que ofrecer, solo fe. ¿Qué te enseña eso sobre la gracia?',
      '¿Qué quedó terminado en la cruz? ¿Hay algo que todavía intentas pagar tú?',
      '¿Qué diferencia hay entre los sacrificios antiguos y el de Cristo, según este capítulo?',
      '¿Qué te impide acercarte a Dios con confianza? ¿Qué responde el texto a eso?',
      'Si Jesús resucitó, ¿qué cambia en tu manera de ver el miedo, la culpa y la muerte?',
    ],
  },
  {
    id: 'semana-santa',
    season: 'semana-santa',
    title: 'Semana Santa: los últimos días',
    description: 'Ocho días con Jesús, del Domingo de Ramos a la mañana de la resurrección, un día de la semana a la vez.',
    icon: '✠',
    icono: 'laurel',
    spec: [['luk', 19], ['mrk', 11], ['mat', 25], ['jhn', 12], ['jhn', 13], ['jhn', 19], ['isa', 53], ['luk', 24]],
    days: [
      'Domingo de Ramos: bendito el Rey que viene', 'Lunes: casa de oración', 'Martes: velad y estad listos',
      'Miércoles: el perfume de María', 'Jueves Santo: los amó hasta el fin', 'Viernes Santo: consumado es',
      'Sábado: el silencio de la espera', 'Domingo de Resurrección: ¡no está aquí!',
    ],
    questions: [
      'Jesús lloró sobre Jerusalén mientras lo aclamaban (v. 41). ¿Qué te dice eso de su corazón?',
      'Jesús limpió el templo. ¿Qué tendría que limpiar en ti para que tu vida sea casa de oración?',
      'De las tres parábolas, ¿cuál te habla más? ¿Qué significa estar listo hoy?',
      'María derramó por Jesús algo muy valioso. ¿Qué te gustaría ofrecerle tú esta semana?',
      'Jesús lavó los pies incluso de Judas. ¿A quién te pide amar así?',
      'Quédate un momento al pie de la cruz. ¿Qué le quieres decir a Jesús?',
      'El sábado los discípulos esperaban sin entender. ¿Qué esperas tú de Dios sin entenderlo todavía?',
      'A los de Emaús les ardía el corazón mientras Jesús les abría las Escrituras. ¿Cuándo te ha pasado algo así?',
    ],
  },
  {
    id: 'pentecostes',
    season: 'pentecostes',
    title: 'Pentecostés: diez días esperando la promesa',
    description:
      'De la Ascensión a Pentecostés, como los discípulos que esperaron orando juntos la venida del Espíritu Santo.',
    icon: '✹',
    icono: 'fuego',
    spec: [['act', 1], ['jhn', 14], ['jhn', 16], ['jol', 2], ['ezk', 36], ['ezk', 37], ['rom', 8], ['gal', 5], ['1co', 12], ['act', 2]],
    days: [
      'Esperad la promesa del Padre', 'Otro Consolador', 'Os conviene que yo me vaya', 'Derramaré mi Espíritu',
      'Un corazón nuevo', 'Huesos secos, ¡vivid!', 'Guiados por el Espíritu', 'El fruto del Espíritu',
      'Un mismo Espíritu, muchos dones', 'Todos fueron llenos',
    ],
    questions: [
      'Los discípulos esperaron orando juntos (v. 14). ¿Con quién podrías orar en estos diez días?',
      'Jesús promete que el Espíritu estará con nosotros para siempre. ¿Qué cambia saber que no estás solo?',
      '¿Por qué dijo Jesús que convenía que Él se fuera? ¿Qué hace el Espíritu en el mundo y en ti?',
      'Dios promete su Espíritu sobre jóvenes y ancianos, hijos e hijas. ¿Qué te dice eso de a quién quiere usar Dios?',
      '¿Dónde notas tu corazón de piedra? Pídele a Dios el corazón nuevo que promete.',
      '¿Qué parece muerto o sin esperanza en tu vida, tu familia o tu iglesia? Ora por ello con este capítulo.',
      'El Espíritu intercede cuando no sabemos qué pedir (v. 26). ¿Qué te gustaría que Él pusiera en palabras por ti?',
      '¿Qué fruto del Espíritu ves crecer en ti, y cuál necesitas más?',
      '¿Qué don crees que Dios te ha dado para servir a otros? Si no lo sabes, pregúntale a alguien que te conozca bien.',
      'La iglesia nació orando, compartiendo y alabando juntos (v. 42-47). ¿Cuál de esas cosas quieres vivir más con los tuyos?',
    ],
  },
  {
    id: 'adviento',
    season: 'adviento',
    title: 'Adviento: la promesa cumplida',
    description: 'Del 1 al 25 de diciembre, siguiendo la promesa del Mesías desde el Edén hasta Belén.',
    icon: '✶',
    icono: 'estrella',
    spec: [
      ['gen', 3], ['gen', 12], ['2sa', 7], ['psa', 2], ['isa', 7], ['isa', 9], ['isa', 11], ['isa', 35], ['isa', 40],
      ['isa', 42], ['isa', 60], ['isa', 61], ['jer', 23], ['mic', 5], ['mal', 3], ['luk', 1], ['mat', 1], ['psa', 98],
      ['jhn', 1], ['php', 2], ['heb', 1], ['col', 1], ['gal', 4], ['mat', 2], ['luk', 2],
    ],
    days: [
      'La primera promesa', 'En ti serán benditas las familias', 'Un trono para siempre', 'Mi Hijo eres tú',
      'La virgen concebirá', 'Un niño nos es nacido', 'Un vástago de Isaí', 'Él vendrá y os salvará', 'Consolaos',
      'Mi siervo escogido', 'Levántate, resplandece', 'Me ha enviado a sanar', 'El Renuevo justo', 'De ti, Belén',
      'El mensajero', 'Hágase conforme a tu palabra', 'Emanuel', 'Gozo al mundo', 'El Verbo se hizo carne',
      'Se humilló a sí mismo', 'El resplandor de su gloria', 'La imagen del Dios invisible', 'El cumplimiento del tiempo',
      'Los magos lo adoran', 'Os ha nacido un Salvador',
    ],
    questions: [
      'Justo después de la caída, Dios promete un vencedor (v. 15). ¿Qué te dice de Dios que la esperanza llegue tan pronto?',
      'Dios prometió bendecir a todas las familias de la tierra por medio de Abraham. ¿Cómo se cumple esa promesa en Jesús?',
      'Dios promete a David un trono para siempre. ¿Por qué importa que el Mesías sea hijo de David?',
      '¿Qué contraste ves entre las naciones que se rebelan y el Hijo que Dios ha puesto como Rey?',
      '«Emanuel» significa «Dios con nosotros». ¿Dónde necesitas recordar hoy que Dios está contigo?',
      'De los cuatro nombres del niño (v. 6), ¿cuál necesitas más hoy, y por qué?',
      'El Mesías trae justicia y paz. ¿Qué imagen de este capítulo te da más esperanza?',
      'El desierto florecerá. ¿Qué parte seca de tu vida le entregas a Dios en esta Navidad?',
      '«Consolaos». ¿Quién a tu alrededor necesita oír este consuelo esta semana?',
      'El Siervo «no quebrará la caña cascada» (v. 3). ¿Qué te dice eso de cómo trata Jesús a los débiles?',
      'La luz de Dios atrae a las naciones. ¿Cómo puedes reflejar esa luz donde vives o trabajas?',
      'Jesús leyó este pasaje en Nazaret (Lucas 4). ¿Qué parte de esta misión te toca continuar a ti?',
      'Dios promete un Renuevo justo frente a los malos pastores. ¿Qué esperas de un buen pastor, y cómo lo cumple Jesús?',
      'Dios eligió a la pequeña Belén. ¿Qué te dice eso de cómo obra Dios con lo pequeño?',
      'Dios envía un mensajero que prepara el camino. ¿Qué necesitas preparar en tu corazón para recibir a Jesús?',
      'María dijo «hágase conforme a tu palabra». ¿Qué te cuesta rendir a Dios como ella?',
      'En la genealogía de Jesús hay extranjeros y pecadores. ¿Qué te dice eso de la familia que vino a formar?',
      'Escribe tres razones por las que hoy puedes cantar a Dios un cántico nuevo.',
      '«El Verbo se hizo carne y habitó entre nosotros». ¿Qué significa para ti que Dios se acercara tanto?',
      'Cristo se humilló a sí mismo. ¿En qué relación podrías tener hoy ese mismo sentir?',
      '¿Qué dice este capítulo sobre quién es Jesús? Elige una frase y quédate con ella hoy.',
      'Todo fue creado por Él y para Él. ¿Cómo cambia eso tu manera de ver este día?',
      'Dios envió a su Hijo para que fuéramos hijos. ¿Qué significa para ti llamarle «Abba, Padre»?',
      'Los magos viajaron lejos para adorar. ¿Qué te cuesta a ti adorar a Jesús, y qué le ofreces?',
      'Los pastores fueron a ver y luego contaron lo que vieron. ¿A quién le contarás hoy la buena noticia?',
    ],
  },
  {
    // Mike (2026-12-20): toda la Biblia con otros, desde el 1 de enero. Orden de la historia, de lunes a viernes (el fin
    // de semana es para ponerse al día), cada día dentro de un libro (scripts/plan-cronologico.mjs).
    id: 'biblia-anio',
    season: 'biblia-anio',
    title: 'La Biblia en un año, juntos',
    description:
      'Toda la Biblia en el orden en que pasó la historia, de lunes a viernes desde el 1 de enero. Unos 18 minutos al día, con tu grupo o con quien quieras.',
    icon: '☰',
    icono: 'libro',
    spec: CRONOLOGICO,
    porDia: CRONOLOGICO_POR_DIA,
  },
  {
    id: 'anio-nuevo',
    season: 'anio-nuevo',
    title: 'Año nuevo: 21 días para empezar',
    description: 'Del 1 al 21 de enero, para empezar el año con fundamentos firmes.',
    icon: '◐',
    icono: 'sol',
    spec: [
      ['gen', 1], ['psa', 1], ['psa', 90], ['pro', 3], ['isa', 43], ['lam', 3], ['mat', 5], ['mat', 6], ['mat', 7],
      ['jhn', 1], ['jhn', 15], ['rom', 8], ['rom', 12], ['eph', 4], ['php', 3], ['php', 4], ['col', 3], ['heb', 11],
      ['heb', 12], ['jas', 1], ['1jn', 4],
    ],
    days: [
      'En el principio', 'Como árbol plantado', 'Enséñanos a contar nuestros días', 'Fíate de Jehová',
      'Yo hago cosa nueva', 'Nuevas son cada mañana', 'Sal y luz', 'Buscad primeramente el reino', 'Pedid y se os dará',
      'Luz en las tinieblas', 'Permaneced en mí', 'Ninguna condenación', 'Transformaos', 'Vestíos del nuevo hombre',
      'Prosigo a la meta', 'No os afanéis', 'Buscad las cosas de arriba', 'Por la fe', 'Corramos con paciencia',
      'Hacedores de la palabra', 'Dios es amor',
    ],
    questions: [
      'Dios pone orden en el caos con su palabra. ¿Qué área de tu vida quieres ordenar con Él este año?',
      '¿Qué te ayudaría a meditar en la Palabra de día y de noche, de una forma realista para ti?',
      '«Enséñanos de tal modo a contar nuestros días». ¿Qué quieres que cuente de verdad este año?',
      '¿En qué decisión de este año necesitas fiarte de Dios y no de tu propia prudencia?',
      'Dios hace cosa nueva. ¿Qué de lo pasado necesitas soltar para ver lo nuevo?',
      'Sus misericordias son nuevas cada mañana. ¿Cómo empezaría tu día si lo recordaras al despertar?',
      '¿Dónde te ha puesto Dios este año para ser sal y luz?',
      '¿Qué te preocupa del año que empieza? ¿Qué significa buscar primero el reino en eso?',
      '¿Qué quieres pedirle a Dios con confianza este año?',
      '¿Qué tinieblas de tu vida necesitan la luz de Jesús?',
      '¿Qué hábito concreto te ayudaría a permanecer en Jesús este año?',
      '«Ninguna condenación hay». ¿Qué culpa del año pasado necesitas dejar a los pies de Cristo?',
      '¿Qué parte de tu manera de pensar necesita ser transformada?',
      '¿Qué hábito del viejo hombre quieres dejar, y de qué quieres vestirte en su lugar?',
      '¿Qué meta espiritual quieres perseguir este año?',
      'Convierte en oración tres cosas que te preocupan (v. 6).',
      '¿Cómo sería buscar las cosas de arriba en tu trabajo o en tus estudios?',
      '¿Qué persona de fe de este capítulo te inspira más para este año?',
      '¿Qué peso necesitas dejar para correr con paciencia?',
      '¿Qué has leído en estos días que quieres empezar a hacer, y no solo a oír?',
      '¿A quién puedes amar de una manera concreta esta semana, porque Él te amó primero?',
    ],
  },
  // ——— Para leer con alguien: un capítulo al día, con fecha de inicio que elige el grupo o la pareja ———
  {
    id: 'juan-21',
    tema: 'juntos',
    juntos: 'ZARZAJN',
    title: 'Juan en 21 días',
    description:
      'Un capítulo al día para conocer a Jesús con alguien más. Corto, con una pregunta para conversar cada día: el mejor plan para invitar a quien nunca ha leído la Biblia.',
    icon: '✚',
    icono: 'estrella',
    spec: Array.from({ length: 21 }, (_, i): Spec => ['jhn', i + 1]),
    days: [
      'La Palabra se hizo carne', 'El vino nuevo', 'Nacer de nuevo', 'El agua que no se acaba', 'Levántate y anda',
      'El pan de vida', '¿Quién es este?', 'La verdad os hará libres', 'Antes ciego, ahora veo', 'El buen pastor',
      'Yo soy la resurrección', 'El grano de trigo', 'Lavar los pies', 'El camino', 'Permaneced en mí',
      'El Consolador', 'Jesús ora por nosotros', 'Arrestado', 'Consumado es', 'La tumba vacía', '¿Me amas?',
    ],
    questions: [
      'Juan dice que la Palabra «puso su casa» entre nosotros. ¿Qué te dice que Dios quiera estar tan cerca?',
      'El primer milagro de Jesús fue en una boda que se quedó sin vino. ¿Qué se te está acabando a ti?',
      'Nicodemo vino de noche con sus preguntas. ¿Qué pregunta le harías tú a Jesús si lo vieras esta noche?',
      'Jesús le habló a una mujer que todos evitaban. ¿A quién evitas tú, y qué cambiaría si lo vieras como Él?',
      'El hombre llevaba 38 años esperando. ¿Hay algo que llevas tanto tiempo esperando que ya no lo pides?',
      '«Yo soy el pan de vida.» ¿Con qué intentas llenarte que al final no te llena?',
      'La gente discutía quién era Jesús. Si alguien te preguntara hoy, ¿qué le dirías con tus propias palabras?',
      '«La verdad os hará libres.» ¿De qué te gustaría ser libre?',
      'Al ciego lo echaron por contar lo que Jesús hizo. ¿Qué te ha hecho Jesús que podrías contar?',
      'El pastor conoce a sus ovejas por nombre. ¿Qué significa para ti que Dios sepa tu nombre?',
      'Jesús lloró frente a la tumba de su amigo, aunque sabía que lo iba a levantar. ¿Qué te dice eso de tu dolor?',
      'El grano de trigo tiene que caer para dar fruto. ¿Qué te costaría a ti «caer» por amor a alguien?',
      'El Maestro lavó los pies de sus amigos, incluso los del que lo iba a entregar. ¿A quién podrías servir esta semana?',
      'Tomás dijo: «No sabemos el camino». ¿En qué parte de tu vida no sabes el camino ahora mismo?',
      'Una rama solo da fruto pegada a la vid. ¿Qué te ayuda a ti a permanecer cerca de Jesús en un día normal?',
      'Jesús prometió que no nos dejaría solos. ¿Cuándo te has sentido más solo, y qué cambia esta promesa?',
      'Jesús oró por los que iban a creer después, también por ti. ¿Qué sientes al saber que Él oró por ti?',
      'Pedro negó a Jesús tres veces. ¿Te has sentido alguna vez como Pedro esa noche?',
      '«Consumado es»: ya está pagado. ¿Hay algo que todavía intentas pagar tú?',
      'María lo reconoció cuando Él dijo su nombre. ¿Qué cambia que Jesús esté vivo?',
      'Jesús le preguntó a Pedro tres veces «¿Me amas?» y le dio trabajo otra vez. ¿Qué le responderías tú hoy?',
    ],
  },
  {
    id: 'amor-40',
    tema: 'juntos',
    juntos: 'ZARZAMR',
    title: '40 días de amor',
    description:
      'Para leer en pareja: un capítulo corto cada día sobre el amor que viene de Dios, y un reto pequeño y concreto para vivirlo en casa. Sirve si llevan dos meses o cuarenta años.',
    icon: '♡',
    icono: 'fuego',
    spec: [
      ['gen', 2], ['gen', 24], ['gen', 29], ['rut', 1], ['rut', 2], ['rut', 3], ['rut', 4], ['1sa', 1], ['1sa', 25], ['2sa', 11],
      ['2sa', 12], ['psa', 51], ['pro', 5], ['pro', 31], ['ecc', 4], ['sng', 2], ['sng', 8], ['psa', 127], ['psa', 128], ['mal', 2],
      ['hos', 3], ['mat', 5], ['mat', 18], ['mat', 19], ['jhn', 2], ['jhn', 13], ['jhn', 15], ['rom', 12], ['1co', 7], ['1co', 13],
      ['gal', 5], ['gal', 6], ['eph', 4], ['eph', 5], ['php', 2], ['col', 3], ['1pe', 3], ['1jn', 4], ['heb', 13], ['rev', 19],
    ],
    days: [
      'Hechos el uno para el otro', 'Dios guía el camino', 'Siete años que parecieron pocos días', 'Donde tú vayas, iré yo',
      'La bondad se nota', 'Esperar bien', 'Alguien que te rescata', 'Llorar acompañados', 'Una palabra a tiempo', 'Cuando no se cuida',
      'Volver', 'Un corazón limpio', 'La esposa de tu juventud', 'Lo que vale más que las perlas', 'Mejores dos que uno',
      'Las zorras pequeñas', 'Fuerte como la muerte', 'Si Dios no edifica la casa', 'Alrededor de tu mesa', 'No seas desleal',
      'Ve otra vez y ama', 'Reconcíliate primero', 'Setenta veces siete', 'Lo que Dios juntó', 'El mejor vino al final',
      'Lavarse los pies', 'Permanecer', 'Amor sin fingimiento', 'Entregados el uno al otro', 'El amor es paciente',
      'El fruto que se nota en casa', 'Llevar las cargas del otro', 'Que no se ponga el sol', 'Como Cristo amó a la iglesia',
      'El otro primero', 'Vestirse de amor', 'Coherederos de la gracia', 'Porque Él nos amó primero', 'Honroso sea el matrimonio',
      'Las bodas que vienen',
    ],
    questions: [
      'Reto: díganse una cosa del otro que agradecen a Dios desde que se conocieron. Pregunta: ¿en qué se nota que son «ayuda idónea» el uno para el otro?',
      'Reto: cuéntense cómo se dieron cuenta de que el otro era la persona. Pregunta: ¿dónde ven la mano de Dios en su historia?',
      'Reto: hagan hoy algo por el otro que cueste un poco de tiempo. Pregunta: ¿qué hace que un esfuerzo por amor se sienta liviano?',
      'Reto: díganse una promesa que quieren renovar. Pregunta: ¿qué significa hoy para ustedes «tu pueblo será mi pueblo»?',
      'Reto: una bondad sin que el otro la pida (un café, una tarea, un mensaje). Pregunta: ¿qué pequeña bondad del otro les ha marcado?',
      'Reto: escuchen al otro diez minutos sin el teléfono cerca. Pregunta: ¿qué les cuesta esperar juntos ahora mismo?',
      'Reto: díganse en qué momento el otro los «rescató». Pregunta: ¿qué les dice Booz de cómo los ama Cristo?',
      'Reto: pregúntense «¿qué te tiene triste últimamente?» y solo escuchen. Pregunta: ¿cómo acompañar el dolor del otro sin querer arreglarlo?',
      'Reto: antes de reaccionar hoy, una pausa y una palabra amable. Pregunta: ¿cuándo una palabra suya calmó una tormenta?',
      'Reto: nombren juntos un límite que quieren cuidar (pantallas, horarios, amistades). Pregunta: ¿qué pequeñas decisiones protegen su matrimonio?',
      'Reto: si hay algo que pedir perdón, háganlo hoy, sin «pero». Pregunta: ¿qué hace fácil o difícil volver al otro?',
      'Reto: oren juntos con el salmo, en voz baja, por su propio corazón. Pregunta: ¿qué le piden a Dios que limpie en ustedes?',
      'Reto: recuerden juntos un buen momento de cuando empezaron. Pregunta: ¿cómo alimentar la alegría de los primeros años?',
      'Reto: díganle al otro una cualidad que admiran y por qué. Pregunta: ¿qué del carácter del otro vale más que cualquier cosa?',
      'Reto: hagan juntos una tarea que normalmente hace uno solo. Pregunta: ¿qué es el «cordón de tres dobleces» en su casa?',
      'Reto: nombren una «zorra pequeña» (un hábito, un tono) y decidan cuidarla. Pregunta: ¿qué cosa chica les está robando ternura?',
      'Reto: escríbanse una nota corta y déjenla donde el otro la encuentre. Pregunta: ¿qué significa para ustedes un amor «fuerte como la muerte»?',
      'Reto: entreguen a Dios en oración un proyecto de la casa. Pregunta: ¿en qué están edificando solos sin contar con Él?',
      'Reto: una comida juntos sin pantallas, y cada uno dice algo bueno del día. Pregunta: ¿cómo quieren que sea su mesa?',
      'Reto: díganse en qué quieren ser más fieles, también en lo pequeño. Pregunta: ¿qué significa que Dios es testigo de su pacto?',
      'Reto: hagan algo por el otro aunque hoy no lo sientan. Pregunta: ¿qué les enseña Oseas del amor que decide?',
      'Reto: si hay algo pendiente entre ustedes, háblenlo hoy con calma. Pregunta: ¿por qué Jesús pone la reconciliación antes que la ofrenda?',
      'Reto: cada uno suelta en oración una ofensa vieja. Pregunta: ¿qué diferencia hay entre perdonar y olvidar?',
      'Reto: lean juntos el versículo 6 en voz alta y oren por su unión. Pregunta: ¿qué intenta separarlos hoy?',
      'Reto: planeen una salida sencilla para esta semana. Pregunta: ¿dónde necesitan que Jesús convierta «agua» en vino nuevo?',
      'Reto: sirvan al otro en algo que no se ve. Pregunta: ¿qué les cuesta más, servir o dejarse servir?',
      'Reto: lean juntos un salmo antes de dormir. Pregunta: ¿qué los ayuda a permanecer cerca de Jesús como pareja?',
      'Reto: díganle al otro «lo siento» o «gracias» por algo concreto. Pregunta: ¿qué es amar «sin fingimiento» en casa?',
      'Reto: pregunten al otro «¿cómo te puedo amar mejor esta semana?». Pregunta: ¿qué significa que el cuerpo de cada uno es del otro?',
      'Reto: cada uno lee el capítulo poniendo su propio nombre donde dice «el amor». Pregunta: ¿cuál de esas frases les cuesta más?',
      'Reto: escojan un fruto del Espíritu para pedirlo juntos esta semana. Pregunta: ¿cuál notaría más el otro si creciera en ustedes?',
      'Reto: pregúntense «¿qué carga llevas sola o solo?» y ayuden con una. Pregunta: ¿cómo sobrellevar sin cargar culpa?',
      'Reto: antes de dormir, nada pendiente: hablen de lo que molestó hoy. Pregunta: ¿cómo enojarse sin pecar?',
      'Reto: oren cada uno por el otro, en voz alta. Pregunta: ¿qué les enseña la cruz sobre cómo amarse?',
      'Reto: dejen que el otro elija algo hoy (la comida, la película, el plan). Pregunta: ¿en qué les cuesta poner al otro primero?',
      'Reto: perdónense algo pequeño de esta semana sin que el otro lo pida. Pregunta: ¿con qué «ropa» se visten cuando están cansados?',
      'Reto: oren juntos aunque sea un minuto. Pregunta: ¿qué estorba sus oraciones como pareja?',
      'Reto: díganse una manera en que Dios los amó por medio del otro. Pregunta: ¿cómo cambia su amor saber que Él los amó primero?',
      'Reto: escriban juntos tres cosas que quieren cuidar en su matrimonio este año. Pregunta: ¿qué significa honrar el matrimonio hoy?',
      'Reto: celebren estos 40 días con algo sencillo y oren dando gracias. Pregunta: ¿qué les dice que la historia termine en una boda?',
    ],
  },
  // ——— Para un momento de la vida: siete días, un capítulo cada día, terminando en Cristo ———
  {
    id: 'paz-ansiedad',
    tema: 'ansiedad',
    title: 'Paz en la ansiedad',
    description: 'Siete días para los días en que la cabeza no para. Lo que Jesús dice de la preocupación y la paz que Él da.',
    icon: '☁',
    icono: 'paloma',
    spec: [['mat', 6], ['php', 4], ['psa', 23], ['psa', 46], ['1pe', 5], ['jhn', 14], ['mrk', 4]],
    days: [
      'Mirad las aves', 'La paz que guarda el corazón', 'Jehová es mi pastor', 'Estad quietos', 'Echad toda vuestra solicitud',
      'No se turbe vuestro corazón', '¿Quién es este?',
    ],
    questions: [
      '¿Qué te preocupa del mañana? Nómbralo y pregúntate qué parte de eso puedes dejar hoy en manos del Padre.',
      'Pablo escribe desde una cárcel. Convierte en oración, una por una, tres cosas que te inquietan (v. 6).',
      '¿Qué verso del salmo describe mejor lo que necesitas hoy de tu Pastor?',
      '«Estad quietos, y conoced que yo soy Dios». ¿Cómo sería para ti estar quieto cinco minutos hoy?',
      'Pedro dice que echemos la ansiedad sobre Dios porque Él tiene cuidado. ¿Qué te cuesta soltar, y por qué?',
      'Jesús dijo esto la noche antes de la cruz. ¿Qué te dice que Él hablara de paz justo entonces?',
      'Jesús dormía en la tormenta y la calmó con una palabra. ¿Qué cambia saber quién va en tu barca?',
    ],
  },
  {
    id: 'alma-abatida',
    tema: 'tristeza',
    title: 'Cuando el alma está abatida',
    description: 'Siete días con quienes también se sintieron sin fuerzas: los salmistas, Elías, Jeremías. Y Jesús, varón de dolores.',
    icon: '☾',
    icono: 'lampara',
    spec: [['psa', 42], ['1ki', 19], ['psa', 13], ['lam', 3], ['psa', 40], ['mat', 11], ['isa', 53]],
    days: [
      '¿Por qué te abates, oh alma mía?', 'Elías bajo el enebro', '¿Hasta cuándo?', 'Nuevas cada mañana', 'Del pozo a la peña',
      'Venid a mí los cansados', 'Varón de dolores',
    ],
    questions: [
      'El salmista habla con su propia alma. ¿Qué le dirías hoy a la tuya?',
      'Dios le dio a Elías comida y sueño antes que palabras. ¿Qué cuidado del cuerpo necesitas tú hoy?',
      'David empieza preguntando «¿hasta cuándo?» y termina cantando. ¿Puedes orar con esa honestidad?',
      'Jeremías escribe desde las ruinas, y aun así recuerda la misericordia. ¿Qué misericordia pequeña ves hoy?',
      '«Pacientemente esperé». ¿Qué te ayuda a esperar sin dejar de clamar?',
      'Jesús no llama a los fuertes sino a los cansados. ¿Qué carga quieres dejarle hoy?',
      'Jesús llevó nuestros dolores. ¿Qué significa para ti que Él conozca la tristeza desde dentro?',
    ],
  },
  {
    id: 'esperanza-duelo',
    tema: 'duelo',
    title: 'Esperanza en el duelo',
    description: 'Siete días para llorar con esperanza: Dios consuela, Jesús llora con nosotros y la muerte fue vencida.',
    icon: '✿',
    icono: 'estrella',
    spec: [['psa', 23], ['jhn', 11], ['2co', 1], ['1th', 4], ['1co', 15], ['jhn', 20], ['rev', 21]],
    days: [
      'En valle de sombra de muerte', 'Jesús lloró', 'El Dios de toda consolación', 'No como los que no tienen esperanza',
      'Sorbida es la muerte', 'No está aquí', 'Enjugará toda lágrima',
    ],
    questions: [
      'El pastor no saca a la oveja del valle: camina con ella. ¿Dónde lo has sentido cerca estos días?',
      'Jesús sabía que resucitaría a Lázaro y aun así lloró. ¿Qué te dice eso de tus lágrimas?',
      '¿Quién te ha consolado en este tiempo? ¿A quién podrías consolar tú más adelante?',
      'Pablo no prohíbe llorar: cambia la manera de llorar. ¿Qué esperanza concreta te da este pasaje?',
      'Si Cristo resucitó, ¿qué cambia en cómo ves la muerte de quien amas?',
      'María lloraba en la tumba y Jesús la llamó por su nombre. ¿Qué crees que te diría a ti?',
      'Lee despacio el versículo 4. ¿Qué parte de esa promesa esperas con más deseo?',
    ],
  },
  {
    id: 'nunca-solo',
    tema: 'soledad',
    title: 'Nunca solo',
    description: 'Siete días con el Dios que ve a Agar, conoce cada pensamiento y no deja a los suyos. Jesús también fue dejado solo.',
    icon: '◌',
    icono: 'tienda',
    spec: [['gen', 16], ['psa', 139], ['rut', 1], ['jhn', 4], ['heb', 13], ['mat', 27], ['mat', 28]],
    days: [
      'El Dios que me ve', 'Me has examinado y conocido', 'A dondequiera que tú fueres', 'La mujer junto al pozo',
      'No te desampararé', '¿Por qué me has desamparado?', 'Yo estoy con vosotros todos los días',
    ],
    questions: [
      'Agar estaba sola en el desierto y Dios la vio. ¿Dónde necesitas saber que Dios te ve?',
      '¿Qué verso del salmo te sorprende más sobre cuánto te conoce Dios?',
      'Rut se quedó con Noemí. ¿Quién podría ser tu compañía, o de quién podrías serlo tú?',
      'Jesús buscó a una mujer que iba sola al pozo. ¿Qué te dice eso de cómo te busca a ti?',
      '«No te dejaré, ni te desampararé». ¿Cómo sería creer esto esta noche?',
      'Jesús fue abandonado para que tú nunca lo fueras. ¿Qué sientes al leerlo?',
      'Jesús resucitado promete estar contigo todos los días. ¿En qué momento de mañana quieres recordarlo?',
    ],
  },
  {
    id: 'libre-condenacion',
    tema: 'culpa',
    title: 'Libre de condenación',
    description: 'Siete días sobre la culpa, la confesión y el perdón completo que Jesús ganó en la cruz.',
    icon: '✝',
    icono: 'cruz',
    spec: [['psa', 32], ['psa', 51], ['luk', 15], ['jhn', 8], ['1jn', 1], ['isa', 53], ['rom', 8]],
    days: [
      'Bienaventurado aquel cuya transgresión es perdonada', 'Crea en mí un corazón limpio', 'El padre que corre',
      'Ni yo te condeno', 'Fiel y justo para perdonar', 'El castigo de nuestra paz', 'Ninguna condenación',
    ],
    questions: [
      'David callaba y se consumía. ¿Hay algo que estás callando ante Dios?',
      'Escribe tu propia versión del versículo 10 y órala.',
      'El padre corrió antes de oír el discurso del hijo. ¿Qué te dice eso de cómo te recibe Dios?',
      'Jesús dijo «ni yo te condeno» y también «vete y no peques más». ¿Por qué importan las dos cosas?',
      '¿Qué te impide confesar algo concreto hoy, sabiendo que Él es fiel para perdonar?',
      '¿Qué significa que el castigo que te tocaba cayó sobre Él?',
      'Si en Cristo no hay condenación, ¿qué culpa sigues cargando que Él ya pagó?',
    ],
  },
  {
    id: 'no-temas',
    tema: 'miedo',
    title: 'No temas',
    description: 'Siete días con Josué, David, Isaías, tres jóvenes en el horno y unos discípulos encerrados por miedo.',
    icon: '✦',
    icono: 'montana',
    spec: [['jos', 1], ['psa', 27], ['isa', 43], ['dan', 3], ['mat', 14], ['psa', 91], ['jhn', 20]],
    days: [
      'Esfuérzate y sé valiente', 'Jehová es mi luz', 'Te puse nombre, mío eres tú', 'Y si no', 'Tened ánimo, yo soy',
      'Bajo la sombra del Omnipotente', 'Paz a vosotros',
    ],
    questions: [
      'Dios le dice a Josué «no temas» porque Él va con él. ¿A dónde te toca ir con miedo?',
      '¿Qué miedo nombra David que también es tuyo? ¿Qué responde a ese miedo?',
      'Dios dice «mío eres tú». ¿Cómo cambia el miedo cuando sabes a quién perteneces?',
      '«Y si no» (v. 18). ¿Puedes confiar en Dios aunque no sepas cómo terminará?',
      'Pedro se hundió cuando miró el viento. ¿Hacia dónde estás mirando hoy?',
      '¿Qué imagen del salmo te ayuda más a descansar?',
      'Los discípulos estaban encerrados por miedo y Jesús entró y dijo «paz». ¿Qué puerta cerrada tienes tú?',
    ],
  },
  {
    id: 'libres',
    tema: 'libertad',
    title: 'Libres de verdad',
    description: 'Siete días para quien lucha contra una tentación o una adicción. No con fuerza de voluntad sola, sino con Cristo.',
    icon: '⛓',
    icono: 'cadena',
    spec: [['luk', 4], ['jas', 1], ['rom', 7], ['rom', 6], ['1co', 10], ['jhn', 8], ['col', 2]],
    days: [
      'Pregonar libertad a los cautivos', 'Cada uno es tentado', '¡Miserable de mí!', 'Muertos al pecado',
      'Dará también juntamente la salida', 'Verdaderamente libres', 'Clavada en la cruz',
    ],
    questions: [
      'Jesús venció la tentación con la Escritura y vino a liberar cautivos. ¿De qué quieres que te libere?',
      'Santiago describe cómo crece la tentación. ¿En qué momento del día suele empezar la tuya?',
      'Pablo confiesa que hace lo que no quiere. ¿Te alivia saber que no eres el único?',
      '¿Qué significa para ti «consideraos muertos al pecado» en un día normal?',
      '¿Cuál es la salida que Dios te ha dado y que a veces no tomas? ¿Con quién podrías hablarlo?',
      'Jesús dice que la verdad hace libres. ¿Qué mentira crees cuando caes?',
      'La deuda fue clavada en la cruz. ¿Qué cambia saber que tu libertad empieza ahí y no en tu fuerza?',
    ],
  },
  // ——— Con los predicadores: un capítulo y el sermón clásico que lo predica, de Génesis a Apocalipsis ———
  {
    id: 'predicadores',
    title: 'Treinta días con los predicadores',
    description:
      'Cada día un capítulo y lo que predicó sobre él uno de los grandes: Spurgeon, Wesley, Whitefield, Edwards, M’Cheyne, Moody, Ryle, Lutero y más. De la caída al «Ven».',
    icon: '✎',
    icono: 'pergamino',
    spec: [
      ['gen', 3], ['gen', 22], ['exo', 12], ['psa', 23], ['psa', 45], ['psa', 51], ['isa', 53], ['isa', 55], ['jer', 23], ['ezk', 37],
      ['mic', 6], ['mat', 5], ['mat', 6], ['mat', 11], ['mat', 16], ['luk', 8], ['luk', 15], ['luk', 23], ['jhn', 3], ['jhn', 14],
      ['jhn', 20], ['act', 26], ['rom', 1], ['rom', 8], ['1co', 13], ['eph', 2], ['php', 4], ['col', 3], ['heb', 12], ['rev', 22],
    ],
    sermones: [
      'whitefield-1', 'maclaren-faith-tested-and-crowned', 'spurgeon-228', 'spurgeon-1595', 'owen-the-excellency-of-christ', 'mcheyne-16',
      'spurgeon-1099', 'maclaren-the-call-to-the-thirsty', 'whitefield-14', 'mcheyne-65', 'owen-of-walking-humbly-with-god', 'watson-5',
      'latimer-sermons-on-the-lord-s-prayer', 'whitefield-21', 'edwards-a-divine-and-supernatural-light', 'luther-the-parable-of-the-sower',
      'maclaren-the-prodigal-and-his-father', 'moody-the-penitent-thief', 'wesley-45', 'edwards-many-mansions', 'mcheyne-72',
      'whitefield-43', 'owen-the-divine-power-of-the-gospel', 'mcheyne-74', 'wesley-91', 'wesley-1', 'spurgeon-2351', 'ryle-christ-is-all',
      'ryle-holiness', 'spurgeon-279',
    ],
    days: [
      'La simiente de la mujer', 'La fe probada y coronada', 'La sangre', 'El valle de sombra de muerte', 'La excelencia de Cristo',
      'El corazón quebrantado', 'Varón de dolores', 'El llamado a los sedientos', 'Jehová, justicia nuestra', 'Los huesos secos',
      'Andar humildemente con Dios', 'Los pobres en espíritu', 'Sobre el Padrenuestro', 'Descanso para los cansados',
      'Una luz divina y sobrenatural', 'La parábola del sembrador', 'El pródigo y su padre', 'El ladrón arrepentido',
      'El nuevo nacimiento', 'Muchas moradas', '¡Señor mío, y Dios mío!', 'El casi cristiano', 'El poder del evangelio',
      '¿Quién nos separará?', 'El amor', 'Salvos por la fe', 'La oración, remedio de la inquietud', 'Cristo es el todo', 'La santidad',
      'Ven, y bienvenido',
    ],
    questions: [
      'En el mismo día de la caída Dios ya promete al que aplastará a la serpiente. ¿Qué te dice eso de su corazón?',
      'Abraham no retuvo lo que más amaba. ¿Qué te cuesta poner en el altar?',
      '«Veré la sangre y pasaré de vosotros». ¿En qué confías tú para estar a salvo?',
      '¿Qué valle estás cruzando, o cruzaste, en el que supiste que Él iba contigo?',
      'El salmo canta la hermosura del Rey. ¿Qué es lo que más te admira de Cristo hoy?',
      'Dios no desprecia un corazón quebrantado. ¿Qué necesitas confesarle sin adornos?',
      'Él cargó nuestros dolores. ¿Qué dolor tuyo le puedes entregar sabiendo que ya lo conoce?',
      'La invitación es «sin dinero y sin precio». ¿Por qué nos cuesta tanto recibir algo gratis?',
      'Jesús es nuestra justicia, no solo un ejemplo. ¿Qué cambia eso en los días en que fallas?',
      '¿Hay algo en tu vida o en tu iglesia que parezca huesos secos? Pídele al Espíritu que sople ahí.',
      'Hacer justicia, amar misericordia, andar humildemente. ¿Cuál de las tres te cuesta más esta semana?',
      'Ser pobre en espíritu es saber que no tienes nada que ofrecer. ¿Dónde te cuesta reconocerlo?',
      'Ora despacio el Padrenuestro y quédate en la frase que más te hable hoy. ¿Cuál fue?',
      '«Venid a mí». ¿Qué cansancio cargas que todavía no le has llevado a Jesús?',
      'Pedro no supo quién era Jesús por carne ni sangre, sino por revelación. Pídele a Dios que te muestre a Cristo hoy.',
      '¿Qué tipo de tierra ha sido tu corazón esta semana? ¿Qué espinos ahogan la Palabra?',
      'El padre corre hacia el hijo. ¿Te ves más como el pródigo o como el hermano mayor?',
      'Un ladrón moribundo fue el primero en entrar al paraíso con Cristo. ¿Hay alguien a quien das por perdido?',
      '«Os es necesario nacer de nuevo». ¿Cómo explicarías a un amigo qué es nacer de nuevo?',
      'Jesús prepara lugar para los suyos. ¿Cómo cambia saberlo la manera en que vives hoy?',
      'Tomás pasó de la duda a la adoración. ¿Qué duda tuya le puedes llevar a Jesús con honestidad?',
      '«Por poco me persuades a ser cristiano». ¿Hay algo en lo que eres cristiano «casi», pero no del todo?',
      '¿Te avergüenzas a veces del evangelio? ¿Con quién podrías compartirlo esta semana?',
      'Nada nos separa del amor de Cristo. ¿Qué miedo pierde fuerza cuando crees eso?',
      'Lee el capítulo poniendo tu nombre donde dice «el amor». ¿Dónde te quedas corto?',
      'Por gracia, por medio de la fe, no por obras. ¿En qué te sigues apoyando que no es la gracia?',
      'Convierte en oración, una por una, las tres cosas que más te inquietan hoy.',
      '«Cristo es el todo, y en todos». ¿Qué ocupa el lugar que solo Él debería tener?',
      'Sin santidad nadie verá al Señor. ¿Qué paso concreto de obediencia te está pidiendo?',
      '«El que quiera, tome del agua de la vida gratuitamente». ¿A quién quieres invitar a venir?',
    ],
  },
];

export const planById = (id: string) => PLANS.find((p) => p.id === id);
