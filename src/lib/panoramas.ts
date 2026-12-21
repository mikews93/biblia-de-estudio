// «De un vistazo»: la introducción de cada libro, la misma que publica Zarza en redes los miércoles
// (carruseles «Panorama · <libro>», generados en project-files/app/redes/carruseles/propuestas-referentes/).
// Sale al abrir el capítulo 1 de un libro, al principio de un plan que lee un libro entero y en /panorama/<libro>.
//
// Aquí no va ningún texto de una versión con derechos: el versículo clave se guarda solo como cita y se lee
// en la versión que la persona tiene elegida. Todo lo demás está escrito con palabras propias.
// Fuentes de las fechas y autores: introducciones evangélicas (ISBE, Tyndale) y el propio texto bíblico.

import { PANORAMAS_AT } from './panoramasAT';
import { PANORAMAS_NT } from './panoramasNT';

export type Idioma = 'he' | 'gr';

export type Parte = {
  titulo: string;
  /** Capítulo donde empieza la parte (para ir a leerla). */
  desde: number;
  /** Lo que se ve, con versículos si la parte no empieza al principio de un capítulo: «4:14 – 9:50». */
  rango: string;
  texto: string;
  /** Cuántos capítulos ocupa, para dibujar la barra en proporción. */
  peso: number;
};

export type Fila = {
  titulo: string;
  detalle: string;
  /** Cita dentro del mismo libro: [capítulo, versículo]. */
  cita: [number, number];
  /** Cómo se lee la cita: «10:30–37», «Sal 23». */
  etiqueta: string;
};

export type Panorama = {
  /** Código interno del libro (gen, jhn…). */
  book: string;
  /** Una línea que dice de qué va el libro. */
  lema: string;
  autor: { valor: string; detalle: string };
  fecha: { etiqueta: 'Fecha' | 'Época'; valor: string; detalle: string };
  extension: { valor: string; detalle: string };
  palabra: { etiqueta: string; original: string; idioma: Idioma; translit: string; significado: string; detalle: string };
  /** El versículo que resume el libro, leído en la versión elegida. */
  clave: { etiqueta: string; capitulo: number; versiculo: number; hasta?: number };
  partes: Parte[];
  tabla: { titulo: string; subtitulo?: string; filas: Fila[] };
  /** «Casi nadie lo nota». */
  nota: { titulo: string; texto: string };
  /** Para seguir explorando en la app: árboles familiares, fichas… `ruta` es una ruta de la app. */
  enlaces?: { titulo: string; subtitulo?: string; filas: Enlace[] };
};

export type Enlace = { titulo: string; detalle: string; ruta: string };

/** Los primeros, de los carruseles; el resto de los 66 libros está en panoramasAT.ts y panoramasNT.ts. */
const DE_CARRUSELES: Panorama[] = [
  {
    book: 'gen',
    lema: 'El libro de los comienzos: la creación, la caída y la promesa de una familia por la que Dios bendeciría al mundo.',
    autor: { valor: 'Moisés', detalle: 'Según la tradición judía y las palabras de Jesús (Lucas 24:27)' },
    fecha: { etiqueta: 'Fecha', valor: 'Hacia 1446–1406\u00a0a.\u00a0C.', detalle: 'En los años del desierto' },
    extension: { valor: '50 capítulos', detalle: '1533 versículos' },
    palabra: {
      etiqueta: 'Palabra clave',
      original: 'תּוֹלְדוֹת',
      idioma: 'he',
      translit: 'toledót',
      significado: 'generaciones',
      detalle: 'Ordena todo el libro',
    },
    clave: { etiqueta: 'La promesa que lo cambia todo', capitulo: 12, versiculo: 3 },
    partes: [
      { titulo: 'Los orígenes', desde: 1, rango: '1 – 11', texto: 'Creación, caída, diluvio y Babel.', peso: 11 },
      { titulo: 'Abraham', desde: 12, rango: '12 – 25', texto: 'Dios llama a un hombre y le promete una familia.', peso: 14 },
      { titulo: 'Isaac y Jacob', desde: 25, rango: '25 – 36', texto: 'La promesa pasa de padre a hijo, a pesar de todo.', peso: 11 },
      { titulo: 'José', desde: 37, rango: '37 – 50', texto: 'Vendido por sus hermanos, salva a su familia en Egipto.', peso: 14 },
    ],
    tabla: {
      titulo: '10 veces: «Estas son las generaciones…»',
      subtitulo: 'La frase que abre cada sección',
      filas: [
        { titulo: 'De los cielos y la tierra', detalle: 'La creación', cita: [2, 4], etiqueta: '2:4' },
        { titulo: 'De Adán', detalle: 'De Adán a Noé', cita: [5, 1], etiqueta: '5:1' },
        { titulo: 'De Noé', detalle: 'El diluvio', cita: [6, 9], etiqueta: '6:9' },
        { titulo: 'De los hijos de Noé', detalle: 'Las naciones', cita: [10, 1], etiqueta: '10:1' },
        { titulo: 'De Sem', detalle: 'De Sem a Abraham', cita: [11, 10], etiqueta: '11:10' },
        { titulo: 'De Taré', detalle: 'La historia de Abraham', cita: [11, 27], etiqueta: '11:27' },
        { titulo: 'De Ismael', detalle: 'El otro hijo', cita: [25, 12], etiqueta: '25:12' },
        { titulo: 'De Isaac', detalle: 'Jacob y Esaú', cita: [25, 19], etiqueta: '25:19' },
        { titulo: 'De Esaú', detalle: 'Edom', cita: [36, 1], etiqueta: '36:1' },
        { titulo: 'De Jacob', detalle: 'La historia de José', cita: [37, 2], etiqueta: '37:2' },
      ],
    },
    nota: {
      titulo: 'Un libro armado con una sola palabra',
      texto:
        'Diez veces aparece «estas son las generaciones de…» (toledót). Cada vez la historia se cierra un poco más: del cielo y la tierra a una familia, y de esa familia a un hijo. Así Génesis va enfocando la promesa hasta el pueblo del que vendría el Mesías.',
    },
  },
  {
    book: 'exo',
    lema: 'De esclavos a pueblo de Dios: la salida de Egipto, el pacto en el Sinaí y Dios viviendo en medio de ellos.',
    autor: { valor: 'Moisés', detalle: 'El libro dice que Moisés escribió las palabras del Señor (24:4)' },
    fecha: { etiqueta: 'Fecha', valor: 'Hacia 1446–1406\u00a0a.\u00a0C.', detalle: 'Escrito en el desierto' },
    extension: { valor: '40 capítulos', detalle: '1213 versículos' },
    palabra: {
      etiqueta: 'El nombre de Dios',
      original: 'אֶהְיֶה',
      idioma: 'he',
      translit: 'ehyéh',
      significado: 'Yo soy',
      detalle: 'Lo que Dios dijo desde la zarza (3:14)',
    },
    clave: { etiqueta: 'Dios dice Su nombre', capitulo: 3, versiculo: 14 },
    partes: [
      { titulo: 'Liberación', desde: 1, rango: '1 – 18', texto: 'Esclavitud, la zarza, las plagas, la Pascua y el mar.', peso: 18 },
      { titulo: 'Pacto', desde: 19, rango: '19 – 24', texto: 'En el Sinaí Dios da Su ley y hace pacto con Israel.', peso: 6 },
      { titulo: 'Presencia', desde: 25, rango: '25 – 40', texto: 'El tabernáculo, el becerro de oro y la gloria que llena la tienda.', peso: 16 },
    ],
    tabla: {
      titulo: 'Los 10 mandamientos',
      subtitulo: 'Éxodo 20',
      filas: [
        { titulo: 'No tendrás otros dioses', detalle: 'Con Dios', cita: [20, 3], etiqueta: '20:3' },
        { titulo: 'No harás ídolos', detalle: 'Con Dios', cita: [20, 4], etiqueta: '20:4' },
        { titulo: 'No usarás el nombre de Dios en vano', detalle: 'Con Dios', cita: [20, 7], etiqueta: '20:7' },
        { titulo: 'Acuérdate del día de reposo', detalle: 'Con Dios', cita: [20, 8], etiqueta: '20:8' },
        { titulo: 'Honra a tu padre y a tu madre', detalle: 'Con los demás', cita: [20, 12], etiqueta: '20:12' },
        { titulo: 'No matarás', detalle: 'Con los demás', cita: [20, 13], etiqueta: '20:13' },
        { titulo: 'No cometerás adulterio', detalle: 'Con los demás', cita: [20, 14], etiqueta: '20:14' },
        { titulo: 'No robarás', detalle: 'Con los demás', cita: [20, 15], etiqueta: '20:15' },
        { titulo: 'No darás falso testimonio', detalle: 'Con los demás', cita: [20, 16], etiqueta: '20:16' },
        { titulo: 'No codiciarás', detalle: 'Con los demás', cita: [20, 17], etiqueta: '20:17' },
      ],
    },
    nota: {
      titulo: 'Esta app se llama Zarza por Éxodo 3',
      texto:
        'Moisés vio una zarza que ardía sin consumirse, y allí Dios dijo Su nombre: «Yo soy». Siglos después Jesús dijo «antes que Abraham fuera, Yo soy» (Juan 8:58), y por eso quisieron apedrearlo. Y la Pascua que nace en Éxodo 12 es la misma semana en que Jesús murió.',
    },
  },
  {
    book: 'psa',
    lema: 'Ciento cincuenta oraciones y canciones de mil años, para hablar con Dios en la alegría y en la angustia.',
    autor: { valor: 'David y otros', detalle: '73 salmos llevan su nombre' },
    fecha: { etiqueta: 'Época', valor: 'Unos 1000 años', detalle: 'De Moisés (Salmo 90) al exilio (Salmo 137)' },
    extension: { valor: '150 salmos', detalle: '2461 versículos' },
    palabra: {
      etiqueta: 'Nombre hebreo',
      original: 'תְּהִלִּים',
      idioma: 'he',
      translit: 'tehilím',
      significado: 'alabanzas',
      detalle: 'Hasta los lamentos terminan en alabanza',
    },
    clave: { etiqueta: 'El más conocido', capitulo: 23, versiculo: 1 },
    partes: [
      { titulo: 'Libro I', desde: 1, rango: '1 – 41', texto: 'Casi todos de David. Cierra con una bendición (41:13).', peso: 41 },
      { titulo: 'Libro II', desde: 42, rango: '42 – 72', texto: 'Los hijos de Coré, David y Salomón.', peso: 31 },
      { titulo: 'Libro III', desde: 73, rango: '73 – 89', texto: 'Asaf y el dolor de la caída de Jerusalén.', peso: 17 },
      { titulo: 'Libro IV', desde: 90, rango: '90 – 106', texto: 'Empieza con Moisés: Dios es nuestro refugio.', peso: 17 },
      { titulo: 'Libro V', desde: 107, rango: '107 – 150', texto: 'Peregrinación y aleluyas: el 150 cierra todo.', peso: 44 },
    ],
    tabla: {
      titulo: 'Un salmo para cada momento',
      filas: [
        { titulo: 'Para empezar', detalle: 'Dos caminos', cita: [1, 1], etiqueta: 'Sal 1' },
        { titulo: 'Cuando tienes miedo', detalle: 'El Señor es mi luz', cita: [27, 1], etiqueta: 'Sal 27' },
        { titulo: 'Cuando estás triste', detalle: '¿Hasta cuándo, Señor?', cita: [13, 1], etiqueta: 'Sal 13' },
        { titulo: 'Cuando fallaste', detalle: 'Un corazón limpio', cita: [51, 1], etiqueta: 'Sal 51' },
        { titulo: 'Para dar gracias', detalle: 'Bendice, alma mía', cita: [103, 1], etiqueta: 'Sal 103' },
        { titulo: 'Para viajar', detalle: 'Alzaré mis ojos a los montes', cita: [121, 1], etiqueta: 'Sal 121' },
        { titulo: 'Para alabar', detalle: 'Todo lo que respira', cita: [150, 1], etiqueta: 'Sal 150' },
      ],
    },
    nota: {
      titulo: 'El Salmo 119 es un alfabeto',
      texto:
        'Tiene 22 estrofas, una por cada letra del alfabeto hebreo. Cada estrofa tiene 8 versículos y cada uno empieza con esa letra. Por eso son 176: una alabanza a la Palabra de Dios de la A a la Z.',
    },
  },
  {
    book: 'pro',
    lema: 'Sabiduría para la vida diaria: las palabras, el dinero, el trabajo, los amigos y la familia. Un capítulo para cada día del mes.',
    autor: { valor: 'Salomón y otros', detalle: 'También Agur (30) y el rey Lemuel (31)' },
    fecha: { etiqueta: 'Época', valor: 'Siglo X\u00a0a.\u00a0C.', detalle: 'Reunido hasta los días de Ezequías, hacia 700\u00a0a.\u00a0C. (25:1)' },
    extension: { valor: '31 capítulos', detalle: '915 versículos' },
    palabra: {
      etiqueta: 'Palabra clave',
      original: 'חָכְמָה',
      idioma: 'he',
      translit: 'jokmá',
      significado: 'sabiduría',
      detalle: 'Saber vivir delante de Dios',
    },
    clave: { etiqueta: 'El lema del libro', capitulo: 1, versiculo: 7 },
    partes: [
      { titulo: 'De padre a hijo', desde: 1, rango: '1 – 9', texto: 'Discursos para escoger la sabiduría.', peso: 9 },
      { titulo: 'Proverbios de Salomón', desde: 10, rango: '10:1 – 22:16', texto: 'Frases cortas de dos líneas.', peso: 12.5 },
      { titulo: 'Dichos de los sabios', desde: 22, rango: '22:17 – 24:34', texto: 'Consejos en grupos.', peso: 2.5 },
      { titulo: 'Copiados en tiempos de Ezequías', desde: 25, rango: '25 – 29', texto: 'Más proverbios de Salomón.', peso: 5 },
      { titulo: 'Agur y Lemuel', desde: 30, rango: '30 – 31', texto: 'Termina con la mujer virtuosa (31:10–31).', peso: 2 },
    ],
    tabla: {
      titulo: 'Proverbios para guardar',
      filas: [
        { titulo: 'Las palabras', detalle: 'La respuesta suave calma el enojo', cita: [15, 1], etiqueta: '15:1' },
        { titulo: 'El trabajo', detalle: 'Mira a la hormiga', cita: [6, 6], etiqueta: '6:6' },
        { titulo: 'La amistad', detalle: 'El amigo ama en todo tiempo', cita: [17, 17], etiqueta: '17:17' },
        { titulo: 'El orgullo', detalle: 'Antes de la caída', cita: [16, 18], etiqueta: '16:18' },
        { titulo: 'La familia', detalle: 'Enseña al niño su camino', cita: [22, 6], etiqueta: '22:6' },
        { titulo: 'Confiar', detalle: 'De todo corazón', cita: [3, 5], etiqueta: '3:5–6' },
        { titulo: 'Cuidar el corazón', detalle: 'De él brota la vida', cita: [4, 23], etiqueta: '4:23' },
      ],
    },
    nota: {
      titulo: '31 capítulos: uno por cada día del mes',
      texto:
        'Muchos leen el capítulo del día: el 5 de enero, Proverbios 5. En un año se lee doce veces. Y el último pasaje, la mujer virtuosa (31:10–31), es un acróstico: 22 versículos, uno por cada letra hebrea, como el Salmo 119.',
    },
  },
  {
    book: 'isa',
    lema: 'El profeta que más habló del Mesías, 700 años antes: juicio para un pueblo rebelde y consuelo para el que vuelve.',
    autor: { valor: 'Isaías, hijo de Amoz', detalle: 'Isaías 1:1' },
    fecha: { etiqueta: 'Época', valor: 'Hacia 740–680\u00a0a.\u00a0C.', detalle: 'Reyes Uzías, Jotam, Acaz y Ezequías' },
    extension: { valor: '66 capítulos', detalle: '1292 versículos' },
    palabra: {
      etiqueta: 'Su nombre',
      original: 'יְשַׁעְיָהוּ',
      idioma: 'he',
      translit: 'yeshayáhu',
      significado: 'el Señor salva',
      detalle: 'Todo el libro en una frase',
    },
    clave: { etiqueta: 'Un Niño nos ha nacido', capitulo: 9, versiculo: 6 },
    partes: [
      { titulo: 'Juicio', desde: 1, rango: '1 – 39', texto: 'Dios confronta a Judá y a las naciones. Ezequías y Asiria (36–39).', peso: 39 },
      { titulo: 'Consuelo', desde: 40, rango: '40 – 66', texto: 'El Siervo que sufre, el regreso y los cielos nuevos.', peso: 27 },
    ],
    tabla: {
      titulo: 'Jesús en Isaías',
      subtitulo: 'Promesa y cumplimiento',
      filas: [
        { titulo: 'Nacerá de una virgen', detalle: 'Mateo 1:22–23', cita: [7, 14], etiqueta: '7:14' },
        { titulo: 'Un Niño nos ha nacido', detalle: 'Lucas 1:32–33', cita: [9, 6], etiqueta: '9:6–7' },
        { titulo: 'Un retoño del tronco de Isaí', detalle: 'Romanos 15:12', cita: [11, 1], etiqueta: '11:1–10' },
        { titulo: 'Una voz en el desierto', detalle: 'Mateo 3:3', cita: [40, 3], etiqueta: '40:3' },
        { titulo: 'Herido por nuestras rebeliones', detalle: '1 Pedro 2:24', cita: [53, 5], etiqueta: '53:5' },
        { titulo: 'El Espíritu del Señor está sobre mí', detalle: 'Lucas 4:18–21', cita: [61, 1], etiqueta: '61:1' },
      ],
    },
    nota: {
      titulo: '39 + 27, como la Biblia',
      texto:
        'La primera parte tiene 39 capítulos y la segunda 27, como los 39 libros del Antiguo Testamento y los 27 del Nuevo. Y la segunda parte empieza con una voz en el desierto (40:3), igual que los evangelios empiezan con Juan el Bautista. No es una regla de interpretación, pero ayuda a recordarlo.',
    },
  },
  {
    book: 'mrk',
    lema: 'El evangelio más corto y directo: Jesús en acción, camino a la cruz. Se lee de una sentada.',
    autor: { valor: 'Juan Marcos', detalle: 'Compañero de Pedro y de Pablo (1 Pedro 5:13; Hechos 12:12)' },
    fecha: { etiqueta: 'Fecha', valor: 'Hacia 55–65\u00a0d.\u00a0C.', detalle: 'Probablemente el primer evangelio escrito' },
    extension: { valor: '16 capítulos', detalle: '678 versículos' },
    palabra: {
      etiqueta: 'Palabra clave',
      original: 'εὐθύς',
      idioma: 'gr',
      translit: 'euthýs',
      significado: 'enseguida',
      detalle: 'Unas 40 veces: el libro va de prisa',
    },
    clave: { etiqueta: 'Por qué vino Jesús', capitulo: 10, versiculo: 45 },
    partes: [
      { titulo: 'Preparación', desde: 1, rango: '1:1 – 13', texto: 'Juan el Bautista, el bautismo y el desierto.', peso: 0.8 },
      { titulo: 'En Galilea', desde: 1, rango: '1:14 – 8:26', texto: 'Milagros, parábolas y una pregunta: ¿quién es este?', peso: 7.4 },
      { titulo: 'Camino a Jerusalén', desde: 8, rango: '8:27 – 10:52', texto: 'Pedro confiesa al Cristo y Jesús anuncia la cruz.', peso: 2.8 },
      { titulo: 'La última semana', desde: 11, rango: '11 – 16', texto: 'La entrada, la cruz y la tumba vacía.', peso: 6 },
    ],
    tabla: {
      titulo: 'Tres veces anuncia la cruz',
      subtitulo: 'Y tres veces no lo entienden',
      filas: [
        { titulo: 'El Hijo del Hombre debe sufrir', detalle: 'Pedro lo reprende', cita: [8, 31], etiqueta: '8:31' },
        { titulo: 'Será entregado y resucitará', detalle: 'Discuten quién es el mayor', cita: [9, 31], etiqueta: '9:31' },
        { titulo: 'Subimos a Jerusalén', detalle: 'Piden los primeros puestos', cita: [10, 33], etiqueta: '10:33–34' },
      ],
    },
    nota: {
      titulo: 'Un tercio del libro es una sola semana',
      texto:
        'Marcos corre por tres años de ministerio en diez capítulos y luego se detiene: del capítulo 11 al 16 cuenta solo los últimos días en Jerusalén. Para Marcos, lo más importante de la vida de Jesús es Su muerte y Su resurrección.',
    },
  },
  {
    book: 'luk',
    lema: 'La historia de Jesús contada en orden por un médico: el Salvador que busca a los perdidos, los pobres y los de afuera.',
    autor: { valor: 'Lucas, el médico amado', detalle: 'Colosenses 4:14 · compañero de Pablo' },
    fecha: { etiqueta: 'Fecha', valor: 'Hacia el 60–62\u00a0d.\u00a0C.', detalle: 'Antes de Hechos, su segunda parte' },
    extension: { valor: '24 capítulos', detalle: '1151 versículos' },
    palabra: {
      etiqueta: 'Palabra clave',
      original: 'σῴζω',
      idioma: 'gr',
      translit: 'sṓzō',
      significado: 'salvar',
      detalle: 'También rescatar y sanar',
    },
    clave: { etiqueta: 'A buscar y a salvar', capitulo: 19, versiculo: 10 },
    partes: [
      { titulo: 'Nacimiento e infancia', desde: 1, rango: '1 – 2', texto: 'Gabriel, María, Belén, los pastores y el templo.', peso: 2 },
      { titulo: 'Preparación', desde: 3, rango: '3:1 – 4:13', texto: 'Juan el Bautista, el bautismo y la tentación.', peso: 2.3 },
      { titulo: 'En Galilea', desde: 4, rango: '4:14 – 9:50', texto: 'Nazaret, milagros y los doce.', peso: 5.5 },
      { titulo: 'Camino a Jerusalén', desde: 9, rango: '9:51 – 19:27', texto: 'Casi la mitad del libro, llena de parábolas.', peso: 9.6 },
      { titulo: 'En Jerusalén', desde: 19, rango: '19:28 – 24', texto: 'La cruz, la tumba vacía y el camino a Emaús.', peso: 5.5 },
    ],
    tabla: {
      titulo: 'Parábolas que solo cuenta Lucas',
      subtitulo: 'Lucas 10 – 18',
      filas: [
        { titulo: 'El buen samaritano', detalle: '¿Quién es mi prójimo?', cita: [10, 30], etiqueta: '10:30–37' },
        { titulo: 'El rico insensato', detalle: 'Graneros más grandes', cita: [12, 16], etiqueta: '12:16–21' },
        { titulo: 'La moneda perdida', detalle: 'Una de diez', cita: [15, 8], etiqueta: '15:8–10' },
        { titulo: 'El hijo pródigo', detalle: 'Y el hermano mayor', cita: [15, 11], etiqueta: '15:11–32' },
        { titulo: 'El rico y Lázaro', detalle: 'Un abismo entre los dos', cita: [16, 19], etiqueta: '16:19–31' },
        { titulo: 'La viuda y el juez', detalle: 'Orar sin desanimarse', cita: [18, 1], etiqueta: '18:1–8' },
        { titulo: 'El fariseo y el recaudador', detalle: 'Dos oraciones en el templo', cita: [18, 9], etiqueta: '18:9–14' },
      ],
    },
    nota: {
      titulo: 'Lucas escribió más del Nuevo Testamento que Pablo',
      texto:
        'Lucas y Hechos, los dos dedicados a Teófilo, son cerca de una cuarta parte del Nuevo Testamento contando palabras en griego: más que las trece cartas de Pablo juntas. Y probablemente fue el único autor de la Biblia que no era judío (Colosenses 4:10–14).',
    },
  },
  {
    book: 'jhn',
    lema: 'Escrito para que creas: las señales, los «Yo soy» y la gloria de la cruz. Un buen primer libro para leer.',
    autor: { valor: 'Juan, el discípulo a quien Jesús amaba', detalle: 'Juan 21:20, 24' },
    fecha: { etiqueta: 'Fecha', valor: 'Hacia el 85–95\u00a0d.\u00a0C.', detalle: 'Probablemente desde Éfeso' },
    extension: { valor: '21 capítulos', detalle: '879 versículos' },
    palabra: {
      etiqueta: 'Palabra clave',
      original: 'πιστεύω',
      idioma: 'gr',
      translit: 'pisteúō',
      significado: 'creer',
      detalle: 'Unas 98 veces',
    },
    clave: { etiqueta: 'Por qué lo escribió', capitulo: 20, versiculo: 31 },
    partes: [
      { titulo: 'Prólogo', desde: 1, rango: '1:1 – 18', texto: 'El Verbo que estaba con Dios se hace carne.', peso: 1 },
      { titulo: 'El libro de las señales', desde: 1, rango: '1:19 – 12:50', texto: 'Siete milagros que muestran quién es Jesús.', peso: 11 },
      { titulo: 'El libro de la gloria', desde: 13, rango: '13 – 20', texto: 'La última cena, la cruz y la tumba vacía.', peso: 8 },
      { titulo: 'Epílogo', desde: 21, rango: '21', texto: 'Pedro restaurado junto al lago.', peso: 1 },
    ],
    tabla: {
      titulo: 'Los 7 «Yo soy»',
      subtitulo: 'ἐγώ εἰμι',
      filas: [
        { titulo: 'El pan de vida', detalle: 'Después de alimentar a cinco mil', cita: [6, 35], etiqueta: '6:35' },
        { titulo: 'La luz del mundo', detalle: 'En la fiesta de los tabernáculos', cita: [8, 12], etiqueta: '8:12' },
        { titulo: 'La puerta', detalle: 'La entrada al redil', cita: [10, 9], etiqueta: '10:9' },
        { titulo: 'El buen pastor', detalle: 'Da Su vida por las ovejas', cita: [10, 11], etiqueta: '10:11' },
        { titulo: 'La resurrección y la vida', detalle: 'Junto a la tumba de Lázaro', cita: [11, 25], etiqueta: '11:25' },
        { titulo: 'El camino, la verdad y la vida', detalle: 'La noche antes de la cruz', cita: [14, 6], etiqueta: '14:6' },
        { titulo: 'La vid verdadera', detalle: 'Rumbo a Getsemaní', cita: [15, 1], etiqueta: '15:1' },
      ],
    },
    nota: {
      titulo: 'Habla de creer 98 veces y nunca dice «fe»',
      texto:
        'Juan usa el verbo «creer» (pisteúō) unas 98 veces, pero el sustantivo «fe» (pístis) no aparece ni una vez en su evangelio. Para Juan la fe no es una idea, es un verbo: Dios nos da creer (Juan 6:65), y creer es confiar en Jesús una y otra vez.',
    },
  },
  {
    book: 'rom',
    lema: 'El evangelio explicado de principio a fin: todos necesitamos a Dios, Dios nos declara justos por la fe y nos da una vida nueva.',
    autor: { valor: 'Pablo', detalle: 'Lo dictó a Tercio (16:22)' },
    fecha: { etiqueta: 'Fecha', valor: 'Hacia el 57\u00a0d.\u00a0C.', detalle: 'Desde Corinto, antes de ir a Jerusalén (15:25)' },
    extension: { valor: '16 capítulos', detalle: '433 versículos' },
    palabra: {
      etiqueta: 'Palabra clave',
      original: 'δικαιοσύνη',
      idioma: 'gr',
      translit: 'dikaiosýnē',
      significado: 'justicia',
      detalle: 'Estar bien delante de Dios',
    },
    clave: { etiqueta: 'El tema de la carta', capitulo: 1, versiculo: 16, hasta: 17 },
    partes: [
      { titulo: 'Todos necesitan a Dios', desde: 1, rango: '1:18 – 3:20', texto: 'Paganos y religiosos por igual.', peso: 2.6 },
      { titulo: 'Justos por la fe', desde: 3, rango: '3:21 – 5:21', texto: 'Un regalo, como lo recibió Abraham.', peso: 2.4 },
      { titulo: 'Una vida nueva', desde: 6, rango: '6 – 8', texto: 'Libres del pecado, guiados por el Espíritu.', peso: 3 },
      { titulo: 'Israel y el plan de Dios', desde: 9, rango: '9 – 11', texto: 'Dios no ha olvidado Sus promesas.', peso: 3 },
      { titulo: 'Vivir el evangelio', desde: 12, rango: '12 – 16', texto: 'Un sacrificio vivo, el amor y la iglesia.', peso: 5 },
    ],
    tabla: {
      titulo: 'El camino de Romanos',
      subtitulo: 'El evangelio en seis versículos',
      filas: [
        { titulo: 'Todos pecaron', detalle: 'Nadie alcanza la gloria de Dios', cita: [3, 23], etiqueta: '3:23' },
        { titulo: 'Dios mostró Su amor', detalle: 'Cuando aún éramos pecadores', cita: [5, 8], etiqueta: '5:8' },
        { titulo: 'La paga y el regalo', detalle: 'Muerte o vida eterna', cita: [6, 23], etiqueta: '6:23' },
        { titulo: 'Ninguna condenación', detalle: 'Para los que están en Cristo', cita: [8, 1], etiqueta: '8:1' },
        { titulo: 'Confesar y creer', detalle: 'Con la boca y el corazón', cita: [10, 9], etiqueta: '10:9' },
        { titulo: 'Un sacrificio vivo', detalle: 'La respuesta a tanta gracia', cita: [12, 1], etiqueta: '12:1' },
      ],
    },
    nota: {
      titulo: 'Romanos 8 empieza y termina igual',
      texto:
        'El capítulo abre diciendo que ya no hay ninguna condenación para los que están en Cristo (8:1) y cierra diciendo que nada nos podrá separar del amor de Dios (8:38–39). Todo lo que está en medio, el Espíritu, el sufrimiento y la esperanza, queda abrazado por esas dos frases.',
    },
  },
];

export const PANORAMAS: Panorama[] = [...DE_CARRUSELES, ...PANORAMAS_AT, ...PANORAMAS_NT];

const POR_LIBRO = new Map(PANORAMAS.map((p) => [p.book, p]));

/** La introducción del libro, si ya la tenemos. */
export const panoramaDe = (book: string): Panorama | undefined => POR_LIBRO.get(book);

/** Si un plan lee un solo libro de principio a fin, ese libro; si no, null. */
export function libroDelPlan(spec: [string, number?][]): string | null {
  if (spec.length !== 1) return null;
  const [book, chapter] = spec[0];
  return chapter === undefined ? book : null;
}
