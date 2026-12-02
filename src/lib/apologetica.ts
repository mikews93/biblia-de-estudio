// Apologética: razones para la fe (pedido de Mike, 2026-11-30). Datos solos, sin dependencias: también los lee el
// servidor (api/estudiar.ts) para las preguntas preparadas.
//
// - ARGUMENTOS: las preguntas que se hacen quienes dudan, cada una con su pregunta preparada. La IA la responde una vez
//   con la Biblia y los clásicos de dominio público (área «apologetica» de api/_teologia.ts) y queda guardada para todos.
//   Enseña los argumentos que hoy presentan autores como Frank Turek y Josh McDowell con sus propias palabras, sin
//   copiar sus libros, y los recomienda para profundizar.
// - CLASICOS: obras de dominio público que defienden la fe; se leen en /apologetica/<obra>, traducidas con IA la
//   primera vez que alguien abre cada parte y guardadas para todos (como las fichas).
// - LIBROS: libros modernos con derechos. Solo se recomiendan con un enlace: la app no tiene ni copia su texto.
//
// Los id de ARGUMENTOS son la llave de la respuesta guardada: no cambiarlos.

export type GrupoArgumento = 'dios' | 'jesus' | 'biblia' | 'dificiles' | 'espiritu';

export const GRUPOS: { id: GrupoArgumento; nombre: string; detalle: string }[] = [
  { id: 'dios', nombre: '¿Existe Dios?', detalle: 'La verdad, el universo, su orden y la conciencia' },
  { id: 'jesus', nombre: '¿Quién es Jesús?', detalle: 'Lo que afirmó, las profecías y la tumba vacía' },
  { id: 'biblia', nombre: '¿Se puede confiar en la Biblia?', detalle: 'Los testigos, las copias y los milagros' },
  { id: 'dificiles', nombre: 'Preguntas difíciles', detalle: 'El mal, las otras religiones y la ciencia' },
  { id: 'espiritu', nombre: 'El Espíritu y los dones', detalle: 'Apóstoles, profecía, lenguas, sanidad y prosperidad' },
];

export type Argumento = {
  id: string;
  grupo: GrupoArgumento;
  nombre: string;
  /** El argumento en una o dos frases, con nuestras palabras. */
  idea: string;
  /** Un pasaje clave (cita para mostrar). */
  pasaje: string;
  /** La pregunta preparada que lo explica. */
  pregunta: string;
  /** Clásicos de CLASICOS que lo tratan. */
  clasicos: string[];
  /** Libros de LIBROS que lo desarrollan. */
  libros: string[];
};

export const ARGUMENTOS: Argumento[] = [
  {
    id: 'apo-verdad',
    grupo: 'dios',
    nombre: 'La verdad existe',
    idea: 'Decir «no hay verdad absoluta» ya es afirmar una verdad absoluta. Si la verdad existe, vale la pena buscar cuál es.',
    pasaje: 'Juan 18:37-38',
    pregunta: '¿Existe la verdad absoluta o cada uno tiene la suya?',
    clasicos: ['machen'],
    libros: ['turek-fe', 'lewis-mero', 'keller-razonable', 'schaeffer-razon'],
  },
  {
    id: 'apo-cosmologico',
    grupo: 'dios',
    nombre: 'El universo tuvo un comienzo',
    idea: 'Todo lo que comienza a existir tiene una causa. El universo comenzó a existir, así que tiene una causa fuera del tiempo, del espacio y de la materia.',
    pasaje: 'Génesis 1:1',
    pregunta: '¿Por qué el universo necesita una causa?',
    clasicos: ['paley-natural', 'orr'],
    libros: ['turek-fe', 'mcdowell-evidencia', 'craig-fe'],
  },
  {
    id: 'apo-diseno',
    grupo: 'dios',
    nombre: 'El orden apunta a un Diseñador',
    idea: 'Si encuentras un reloj en el campo, sabes que alguien lo hizo. El ojo, la célula y las leyes afinadas del universo hablan todavía más fuerte.',
    pasaje: 'Salmos 19:1',
    pregunta: '¿El orden del universo apunta a un Diseñador?',
    clasicos: ['paley-natural', 'fundamentals'],
    libros: ['turek-fe', 'strobel-creador', 'lennox-ciencia'],
  },
  {
    id: 'apo-moral',
    grupo: 'dios',
    nombre: 'La ley moral',
    idea: 'Todos sabemos que torturar a un niño por diversión está mal, en cualquier cultura. Una ley moral que obliga a todos apunta a un Legislador.',
    pasaje: 'Romanos 2:14-15',
    pregunta: 'Si no hay Dios, ¿existe de verdad el bien y el mal?',
    clasicos: ['paley-natural', 'butler'],
    libros: ['lewis-mero', 'turek-fe'],
  },
  {
    id: 'apo-trilema',
    grupo: 'jesus',
    nombre: '¿Solo un buen maestro?',
    idea: 'Jesús afirmó ser Dios, perdonar pecados y juzgar al mundo. Quien dice eso no es solo un buen maestro: o miente, o está equivocado, o es el Señor.',
    pasaje: 'Juan 10:30-33',
    pregunta: '¿Pudo Jesús ser solo un buen maestro y no Dios?',
    clasicos: ['machen', 'fundamentals', 'orr', 'pierson'],
    libros: ['lewis-mero', 'mcdowell-carpintero', 'lewis-banquillo'],
  },
  {
    id: 'apo-resurreccion',
    grupo: 'jesus',
    nombre: 'La tumba vacía',
    idea: 'La tumba quedó vacía, muchos lo vieron vivo, sus discípulos dieron la vida por anunciarlo y sus enemigos nunca mostraron el cuerpo. ¿Qué lo explica mejor?',
    pasaje: '1 Corintios 15:3-8',
    pregunta: '¿Qué pruebas hay de que Jesús resucitó?',
    clasicos: ['morison', 'greenleaf', 'paley-evidencias'],
    libros: ['mcdowell-evidencia', 'strobel-cristo', 'turek-fe', 'wallace-caso'],
  },
  {
    id: 'apo-profecias',
    grupo: 'jesus',
    nombre: 'Profecías cumplidas',
    idea: 'Siglos antes, los profetas anunciaron dónde nacería el Mesías, cómo sufriría y que vencería la muerte. Jesús cumplió lo que nadie podía arreglar.',
    pasaje: 'Isaías 53:5-6',
    pregunta: '¿Cumplió Jesús las profecías del Antiguo Testamento?',
    clasicos: ['paley-evidencias', 'fundamentals', 'pierson'],
    libros: ['mcdowell-evidencia', 'mcdowell-carpintero'],
  },
  {
    id: 'apo-evangelios',
    grupo: 'biblia',
    nombre: 'Los evangelios como testimonio',
    idea: 'Un jurista que enseñaba las reglas de la prueba examinó a los evangelistas como testigos en un juicio: escriben como quien vio, con detalles que se pueden comprobar.',
    pasaje: 'Lucas 1:1-4',
    pregunta: '¿Son confiables los evangelios como testimonio de lo que pasó?',
    clasicos: ['greenleaf', 'paley-evidencias', 'torrey'],
    libros: ['strobel-cristo', 'mcdowell-evidencia', 'wallace-caso'],
  },
  {
    id: 'apo-manuscritos',
    grupo: 'biblia',
    nombre: 'Las copias de la Biblia',
    idea: 'Del Nuevo Testamento hay miles de copias antiguas, muchas más que de cualquier otro libro de su época. Al compararlas se ve que el mensaje no cambió.',
    pasaje: 'Isaías 40:8',
    pregunta: '¿Cambió la Biblia con el paso de los siglos?',
    clasicos: ['fundamentals', 'torrey'],
    libros: ['mcdowell-evidencia', 'turek-fe'],
  },
  {
    id: 'apo-milagros',
    grupo: 'biblia',
    nombre: '¿Son posibles los milagros?',
    idea: 'Si existe un Dios que creó el universo, no es extraño que actúe en él. El mayor milagro, el comienzo de todo, ya ocurrió.',
    pasaje: 'Juan 20:30-31',
    pregunta: '¿Es razonable creer en milagros?',
    clasicos: ['paley-evidencias', 'greenleaf', 'pierson', 'butler'],
    libros: ['lewis-milagros', 'turek-fe', 'lewis-banquillo'],
  },
  {
    id: 'apo-mal',
    grupo: 'dificiles',
    nombre: 'El problema del mal',
    idea: 'Para llamar «mal» a algo necesitamos una medida del bien. La cruz muestra a un Dios que no mira el sufrimiento de lejos, sino que lo carga.',
    pasaje: 'Romanos 8:18-21',
    pregunta: 'Si Dios es bueno y todopoderoso, ¿por qué existe el mal?',
    clasicos: ['paley-natural', 'torrey', 'orr'],
    libros: ['lewis-dolor', 'graham-paz', 'strobel-fe'],
  },
  {
    id: 'apo-religiones',
    grupo: 'dificiles',
    nombre: '¿Todas las religiones llevan a Dios?',
    idea: 'Las religiones se contradicen en lo más importante: quién es Dios y cómo nos salvamos. No pueden ser verdad todas a la vez; Jesús dijo ser el único camino.',
    pasaje: 'Juan 14:6',
    pregunta: '¿No llevan todas las religiones a Dios?',
    clasicos: ['machen', 'orr'],
    libros: ['turek-fe', 'graham-paz', 'keller-razonable'],
  },
  {
    id: 'apo-ciencia',
    grupo: 'dificiles',
    nombre: 'La ciencia y la fe',
    idea: 'La ciencia moderna nació de creyentes que esperaban orden en la creación. La ciencia explica cómo funciona el mundo; no puede explicar por qué existe.',
    pasaje: 'Romanos 1:20',
    pregunta: '¿La ciencia contradice la fe cristiana?',
    clasicos: ['paley-natural', 'fundamentals', 'torrey'],
    libros: ['turek-fe', 'strobel-creador', 'lennox-ciencia'],
  },
  // El Espíritu y los dones (pedido de Mike, 2026-12-01, tras leer «Fuego extraño»). Donde los evangélicos leen
  // distinto (si los dones siguen hoy) la respuesta muestra las dos lecturas; es firme solo donde hay acuerdo amplio.
  {
    id: 'apo-espiritu-obra',
    grupo: 'espiritu',
    nombre: 'Lo que el Espíritu hace hoy',
    idea: 'El mayor milagro del Espíritu es un pecador que vuelve a nacer. Él convence, da vida nueva, vive en cada creyente, lo sella y lo hace parecerse a Cristo.',
    pasaje: 'Juan 16:8',
    pregunta: '¿Qué hace el Espíritu Santo hoy en la vida de un creyente?',
    clasicos: [],
    libros: ['macarthur-fuego', 'grudem-sistematica'],
  },
  {
    id: 'apo-apostoles',
    grupo: 'espiritu',
    nombre: '¿Hay apóstoles hoy?',
    idea: 'Los doce y Pablo vieron a Cristo resucitado y fueron enviados por él en persona. Sobre ellos se puso el fundamento de la iglesia, y un fundamento se pone una vez.',
    pasaje: 'Efesios 2:20',
    pregunta: '¿Existen apóstoles hoy como los del Nuevo Testamento?',
    clasicos: [],
    libros: ['macarthur-fuego', 'grudem-sistematica'],
  },
  {
    id: 'apo-profecia',
    grupo: 'espiritu',
    nombre: 'Examinar la profecía',
    idea: 'Una «palabra de Dios» se pesa con la Biblia: si lleva a otro evangelio o no se cumple, Dios no la dio. La Escritura basta para creer y vivir.',
    pasaje: 'Deuteronomio 18:22',
    pregunta: '¿Cómo saber si una profecía viene de Dios?',
    clasicos: [],
    libros: ['macarthur-fuego', 'grudem-sistematica'],
  },
  {
    id: 'apo-lenguas',
    grupo: 'espiritu',
    nombre: 'El don de lenguas',
    idea: 'En Pentecostés cada uno oyó el evangelio en su propio idioma. Pablo pidió orden, interpretación y edificar a los demás. Los evangélicos difieren sobre si el don sigue.',
    pasaje: 'Hechos 2:8',
    pregunta: '¿Qué era el don de lenguas y sigue hoy?',
    clasicos: [],
    libros: ['macarthur-fuego', 'grudem-sistematica'],
  },
  {
    id: 'apo-sanidad',
    grupo: 'espiritu',
    nombre: '¿Dios sana hoy?',
    idea: 'Sí: la Biblia manda orar por los enfermos y Dios responde como él quiere. Las sanidades de Jesús eran completas, al instante y sin cobrar a nadie.',
    pasaje: 'Santiago 5:14-15',
    pregunta: '¿Dios sigue sanando hoy y qué pasa si no me sana?',
    clasicos: [],
    libros: ['macarthur-fuego', 'grudem-sistematica'],
  },
  {
    id: 'apo-caer',
    grupo: 'espiritu',
    nombre: '«Caer en el Espíritu»',
    idea: 'En la Biblia, quien cae ante Dios lo hace con temor y sin que nadie lo empuje. El fruto del Espíritu incluye dominio propio, y él no produce desorden.',
    pasaje: '1 Corintios 14:33',
    pregunta: '¿Qué dice la Biblia sobre caer en el Espíritu?',
    clasicos: [],
    libros: ['macarthur-fuego'],
  },
  {
    id: 'apo-lleno',
    grupo: 'espiritu',
    nombre: 'Ser lleno del Espíritu',
    idea: 'No es una experiencia de una vez, sino vivir cada día bajo su control. Lo que Efesios dice del Espíritu, Colosenses lo dice de la Palabra que vive en nosotros.',
    pasaje: 'Efesios 5:18',
    pregunta: '¿Qué significa ser lleno del Espíritu Santo?',
    clasicos: [],
    libros: ['macarthur-fuego', 'grudem-sistematica'],
  },
  {
    id: 'apo-prosperidad',
    grupo: 'espiritu',
    nombre: 'El evangelio de la prosperidad',
    idea: 'Prometer salud y dinero a cambio de una ofrenda es otro evangelio. Jesús llamó a negarse a sí mismo, y el contentamiento vale más que la ganancia.',
    pasaje: '1 Timoteo 6:6',
    pregunta: '¿Qué dice la Biblia del evangelio de la prosperidad?',
    clasicos: ['machen'],
    libros: ['macarthur-fuego'],
  },
];

/**
 * Probar los espíritus: cinco preguntas para examinar una enseñanza, un video o una «palabra», sacadas de 1 Juan 4 como
 * las leyó Jonathan Edwards (también las usa «Fuego extraño»; aquí van con palabras propias).
 */
export const PRUEBAS: { pregunta: string; detalle: string; pasaje: string }[] = [
  {
    pregunta: '¿Pone a Jesús en el centro?',
    detalle: 'El Espíritu no se exalta a sí mismo ni a un predicador: da gloria al Cristo de la Biblia, Dios hecho hombre.',
    pasaje: '1 Juan 4:2',
  },
  {
    pregunta: '¿Me aleja del pecado?',
    detalle: 'Lo que viene de Dios produce santidad y desapego del mundo, no ganas de tener más ni de ser visto.',
    pasaje: '1 Juan 4:5',
  },
  {
    pregunta: '¿Me lleva a la Biblia?',
    detalle: 'El Espíritu que inspiró la Escritura no dice nada que la contradiga ni la pone en segundo lugar.',
    pasaje: '1 Juan 4:6',
  },
  {
    pregunta: '¿Afirma la verdad?',
    detalle: 'La doctrina sana no se acomoda a lo que se siente. La experiencia se mide con la Palabra, no al revés.',
    pasaje: 'Hechos 17:11',
  },
  {
    pregunta: '¿Produce amor?',
    detalle: 'Amor a Dios con el corazón y la mente, y servicio a los demás. Los dones son para edificar a otros.',
    pasaje: '1 Juan 4:7',
  },
];

export type Clasico = {
  id: string;
  autor: string;
  /** El título en español (la obra se publicó en inglés). */
  titulo: string;
  original: string;
  año: number;
  /** Quién fue el autor, en una frase. */
  quien: string;
  /** Por qué se lee, en una o dos frases. */
  resumen: string;
};

/** El orden es el de la pantalla. Los id son los de pipeline/build_teologia.py (área «apologetica»). */
export const CLASICOS: Clasico[] = [
  {
    id: 'morison',
    autor: 'Frank Morison',
    titulo: '¿Quién movió la piedra?',
    original: 'Who Moved the Stone?',
    año: 1930,
    quien: 'Periodista inglés (Albert Henry Ross) que de joven dudaba de los milagros.',
    resumen: 'Se propuso escribir sobre los últimos siete días de Jesús dejando fuera la resurrección. Al estudiar las fuentes, el libro que escribió fue otro.',
  },
  {
    id: 'greenleaf',
    autor: 'Simon Greenleaf',
    titulo: 'El testimonio de los evangelistas',
    original: 'An Examination of the Testimony of the Four Evangelists by the Rules of Evidence',
    año: 1846,
    quien: 'Profesor de la Facultad de Derecho de Harvard y autor de un tratado clásico sobre la prueba en los juicios.',
    resumen: 'Examina a Mateo, Marcos, Lucas y Juan como testigos ante un tribunal: su honestidad, su capacidad, su número y si sus relatos concuerdan.',
  },
  {
    id: 'paley-natural',
    autor: 'William Paley',
    titulo: 'Teología natural',
    original: 'Natural Theology',
    año: 1802,
    quien: 'Clérigo y filósofo inglés, profesor en Cambridge.',
    resumen: 'El libro del relojero: si un reloj necesita un relojero, el ojo, la mano y el cuerpo entero muestran todavía más el diseño de un Creador.',
  },
  {
    id: 'paley-evidencias',
    autor: 'William Paley',
    titulo: 'Evidencias del cristianismo',
    original: 'A View of the Evidences of Christianity',
    año: 1794,
    quien: 'Clérigo y filósofo inglés, profesor en Cambridge.',
    resumen: 'Por qué los primeros cristianos arriesgaron todo por lo que vieron, cómo se transmitieron los evangelios y qué dicen las profecías.',
  },
  {
    id: 'machen',
    autor: 'J. Gresham Machen',
    titulo: 'Cristianismo y liberalismo',
    original: 'Christianity and Liberalism',
    año: 1923,
    quien: 'Profesor de Nuevo Testamento en Princeton y fundador del Seminario Westminster.',
    resumen: 'Un cristianismo sin milagros, sin cruz y sin resurrección no es otra versión del cristianismo: es otra religión. Defiende la fe histórica con claridad.',
  },
  {
    id: 'fundamentals',
    autor: 'R. A. Torrey, James Orr y otros',
    titulo: 'Los fundamentos',
    original: 'The Fundamentals: A Testimony to the Truth',
    año: 1910,
    quien: 'Pastores y profesores evangélicos de Estados Unidos, Inglaterra y Escocia.',
    resumen: 'Doce tomos que defendieron la inspiración de la Biblia, la divinidad de Cristo, su resurrección y la fe frente a la crítica de su tiempo.',
  },
  {
    id: 'torrey',
    autor: 'R. A. Torrey',
    titulo: 'Dificultades de la Biblia',
    original: 'Difficulties and Alleged Errors and Contradictions in the Bible',
    año: 1907,
    quien: 'Evangelista y primer director del Instituto Bíblico Moody de Chicago.',
    resumen: '¿De dónde sacó Caín a su esposa? ¿Por qué los cananeos? ¿Y las dos genealogías de Jesús? Responde una por una las preguntas que más le hacían.',
  },
  {
    id: 'pierson',
    autor: 'Arthur T. Pierson',
    titulo: 'Muchas pruebas indubitables',
    original: 'Many Infallible Proofs: The Evidences of Christianity',
    año: 1886,
    quien: 'Pastor presbiteriano e impulsor de las misiones; predicó en el Tabernáculo de Spurgeon en Londres cuando este murió.',
    resumen: 'Las profecías cumplidas, los milagros y la persona de Cristo, explicados para quien duda con un lenguaje cálido y directo.',
  },
  {
    id: 'butler',
    autor: 'Joseph Butler',
    titulo: 'La analogía de la religión',
    original: 'The Analogy of Religion, Natural and Revealed',
    año: 1736,
    quien: 'Obispo anglicano de Durham, uno de los grandes pensadores ingleses de su siglo.',
    resumen: 'Responde a los deístas: las mismas dificultades que se le ponen a la Biblia aparecen en la naturaleza, que ellos sí aceptan como obra de Dios.',
  },
  {
    id: 'orr',
    autor: 'James Orr',
    titulo: 'La visión cristiana de Dios y del mundo',
    original: 'The Christian View of God and the World',
    año: 1893,
    quien: 'Teólogo presbiteriano escocés, editor de la enciclopedia bíblica ISBE y autor en The Fundamentals.',
    resumen: 'El cristianismo como una visión completa de la realidad, con Cristo en el centro, frente al materialismo y el pesimismo de su tiempo.',
  },
];

export type Libro = {
  id: string;
  titulo: string;
  autor: string;
  /** Una frase sobre de qué trata. */
  detalle: string;
  /** Búsqueda para el enlace a la tienda. */
  buscar: string;
};

/** Libros con derechos: la app solo los recomienda. Pedido de Mike: Lewis, Turek, McDowell y Billy Graham, y otros apologistas evangélicos conocidos. */
export const LIBROS: Libro[] = [
  {
    id: 'turek-fe',
    titulo: 'No tengo suficiente fe para ser ateo',
    autor: 'Norman Geisler y Frank Turek',
    detalle: 'De la verdad a la existencia de Dios y de ahí a Jesús, paso a paso.',
    buscar: 'No tengo suficiente fe para ser ateo Geisler Turek',
  },
  {
    id: 'lewis-mero',
    titulo: 'Mero cristianismo',
    autor: 'C. S. Lewis',
    detalle: 'La ley moral, quién es Jesús y qué creen todos los cristianos.',
    buscar: 'Mero cristianismo C. S. Lewis',
  },
  {
    id: 'lewis-cartas',
    titulo: 'Cartas del diablo a su sobrino',
    autor: 'C. S. Lewis',
    detalle: 'Las tentaciones de cada día, vistas desde el otro lado.',
    buscar: 'Cartas del diablo a su sobrino C. S. Lewis',
  },
  {
    id: 'lewis-dolor',
    titulo: 'El problema del dolor',
    autor: 'C. S. Lewis',
    detalle: 'Por qué un Dios bueno permite el sufrimiento.',
    buscar: 'El problema del dolor C. S. Lewis',
  },
  {
    id: 'lewis-milagros',
    titulo: 'Milagros',
    autor: 'C. S. Lewis',
    detalle: 'Si es razonable creer que Dios actúa en el mundo.',
    buscar: 'Milagros C. S. Lewis libro',
  },
  {
    id: 'mcdowell-evidencia',
    titulo: 'Nueva evidencia que demanda un veredicto',
    autor: 'Josh McDowell',
    detalle: 'La obra de consulta sobre la Biblia, Jesús y la resurrección.',
    buscar: 'Nueva evidencia que demanda un veredicto Josh McDowell',
  },
  {
    id: 'mcdowell-carpintero',
    titulo: 'Más que un carpintero',
    autor: 'Josh McDowell',
    detalle: 'Corto y directo: quién dijo Jesús que era.',
    buscar: 'Más que un carpintero Josh McDowell',
  },
  {
    id: 'graham-paz',
    titulo: 'Paz con Dios',
    autor: 'Billy Graham',
    detalle: 'El evangelio explicado con sencillez a quien busca.',
    buscar: 'Paz con Dios Billy Graham',
  },
  {
    id: 'strobel-cristo',
    titulo: 'El caso de Cristo',
    autor: 'Lee Strobel',
    detalle: 'Un periodista ateo entrevista a expertos sobre Jesús.',
    buscar: 'El caso de Cristo Lee Strobel',
  },
  {
    id: 'strobel-creador',
    titulo: 'El caso del Creador',
    autor: 'Lee Strobel',
    detalle: 'Lo que la cosmología, la física y la biología dicen del diseño.',
    buscar: 'El caso del Creador Lee Strobel',
  },
  {
    id: 'keller-razonable',
    titulo: '¿Es razonable creer en Dios?',
    autor: 'Timothy Keller',
    detalle: 'Las objeciones de hoy (el mal, las otras religiones, la ciencia) respondidas por un pastor de Nueva York.',
    buscar: 'Es razonable creer en Dios Timothy Keller',
  },
  {
    id: 'craig-fe',
    titulo: 'Fe razonable',
    autor: 'William Lane Craig',
    detalle: 'El comienzo del universo, el sentido de la vida y la resurrección, con rigor filosófico.',
    buscar: 'Fe razonable William Lane Craig',
  },
  {
    id: 'lennox-ciencia',
    titulo: '¿Ha enterrado la ciencia a Dios?',
    autor: 'John Lennox',
    detalle: 'Un matemático de Oxford muestra que la ciencia y la fe no se excluyen.',
    buscar: 'Ha enterrado la ciencia a Dios John Lennox',
  },
  {
    id: 'wallace-caso',
    titulo: 'Cristianismo, caso sin resolver',
    autor: 'J. Warner Wallace',
    detalle: 'Un detective de homicidios examina los evangelios como examina a los testigos.',
    buscar: 'Cristianismo caso sin resolver J. Warner Wallace',
  },
  {
    id: 'strobel-fe',
    titulo: 'El caso de la fe',
    autor: 'Lee Strobel',
    detalle: 'Las ocho objeciones más duras contra el cristianismo, empezando por el sufrimiento.',
    buscar: 'El caso de la fe Lee Strobel',
  },
  {
    id: 'lewis-banquillo',
    titulo: 'Dios en el banquillo',
    autor: 'C. S. Lewis',
    detalle: 'Ensayos breves sobre los milagros, el mal y las preguntas de quien duda.',
    buscar: 'Dios en el banquillo C. S. Lewis',
  },
  {
    id: 'schaeffer-razon',
    titulo: 'Huyendo de la razón',
    autor: 'Francis A. Schaeffer',
    detalle: 'Cómo el pensamiento moderno perdió la verdad y por qué la Biblia la devuelve.',
    buscar: 'Huyendo de la razón Francis Schaeffer',
  },
  // Los dones: una lectura de cada lado, para que quien lea vea las dos (decisión de Mike, 2026-12-01).
  {
    id: 'macarthur-fuego',
    titulo: 'Fuego extraño',
    autor: 'John MacArthur',
    detalle: 'Cómo probar lo que se presenta como obra del Espíritu; sostiene que los dones milagrosos cesaron.',
    buscar: 'Fuego extraño John MacArthur',
  },
  {
    id: 'grudem-sistematica',
    titulo: 'Teología sistemática',
    autor: 'Wayne Grudem',
    detalle: 'Una teología evangélica completa; en los dones sostiene que siguen, con orden y examinados por la Biblia.',
    buscar: 'Teología sistemática Wayne Grudem',
  },
];

/** Enlace a la tienda del libro (la app no gana comisión). */
export const libroHref = (l: Libro) => `https://www.amazon.com/s?k=${encodeURIComponent(l.buscar)}&i=stripbooks`;

/** Para el sistema de la IA: los libros que puede recomendar, sin inventar otros. */
export const librosParaIa = () => LIBROS.map((l) => `«${l.titulo}», de ${l.autor}`).join('; ');
