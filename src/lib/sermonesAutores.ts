// Los predicadores de la colección de sermones clásicos (pipeline/build_sermones.py). Solo predicadores evangélicos
// cuyos sermones son de dominio público; las reglas de fuentes de la app dejan fuera sectas y fuentes católicas.

export type Predicador = {
  id: string;
  nombre: string;
  corto: string;
  vida: string;
  /** Dónde y cómo predicó, en una frase. */
  breve: string;
  /** Unas líneas para la página del predicador. */
  semblanza: string;
  obra: string;
};

export const PREDICADORES: Record<string, Predicador> = {
  spurgeon: {
    id: 'spurgeon',
    nombre: 'Charles H. Spurgeon',
    corto: 'Spurgeon',
    vida: '1834–1892',
    breve: 'Pastor bautista en Londres, el «príncipe de los predicadores».',
    semblanza:
      'Empezó a predicar a los 17 años y a los 22 llenaba los salones más grandes de Londres. Durante casi cuarenta años predicó en el Tabernáculo Metropolitano a unas cinco mil personas cada domingo. Sus sermones se taquigrafiaban, él los corregía el lunes y se vendían por toda la ciudad el jueves: son la mayor colección de sermones de un solo predicador.',
    obra: 'The New Park Street Pulpit y The Metropolitan Tabernacle Pulpit (1855–1917)',
  },
  wesley: {
    id: 'wesley',
    nombre: 'John Wesley',
    corto: 'Wesley',
    vida: '1703–1791',
    breve: 'Predicador anglicano, padre del avivamiento metodista.',
    semblanza:
      'Después de sentir su corazón «extrañamente ardiente» en 1738, recorrió Inglaterra a caballo más de cuatrocientos mil kilómetros y predicó al aire libre a mineros y obreros que no pisaban una iglesia. Sus Sermones en diversas ocasiones se escribieron para enseñar la fe y la vida santa.',
    obra: 'Sermons on Several Occasions (1771, ed. de 1872)',
  },
  whitefield: {
    id: 'whitefield',
    nombre: 'George Whitefield',
    corto: 'Whitefield',
    vida: '1714–1770',
    breve: 'Evangelista del Gran Despertar en Inglaterra y América.',
    semblanza:
      'Cruzó el Atlántico trece veces y predicó a multitudes de hasta treinta mil personas en los campos, con una voz que se oía a más de un kilómetro. Sus sermones sobre el nuevo nacimiento encendieron el Gran Despertar en las colonias americanas.',
    obra: 'Selected Sermons of George Whitefield',
  },
  edwards: {
    id: 'edwards',
    nombre: 'Jonathan Edwards',
    corto: 'Edwards',
    vida: '1703–1758',
    breve: 'Pastor y teólogo de Nueva Inglaterra, voz del Gran Despertar.',
    semblanza:
      'Pastor congregacional en Northampton, Massachusetts, y uno de los pensadores más profundos de América. Sus sermones, leídos con calma desde el púlpito, unían la razón y el afecto; en 1741 «Pecadores en manos de un Dios airado» sacudió a toda una congregación.',
    obra: 'Select Sermons of Jonathan Edwards',
  },
  maclaren: {
    id: 'maclaren',
    nombre: 'Alexander Maclaren',
    corto: 'Maclaren',
    vida: '1826–1910',
    breve: 'Pastor bautista en Manchester, el «predicador de los predicadores».',
    semblanza:
      'Pastoreó durante cuarenta y cinco años la iglesia bautista de Union Chapel, en Manchester. Preparaba cada sermón de rodillas y con el texto en hebreo y griego, y predicaba sin leer. Sus Exposiciones de la Sagrada Escritura recorren la Biblia de Génesis a Apocalipsis, pasaje por pasaje.',
    obra: 'Expositions of Holy Scripture (1904–1910)',
  },
  mcheyne: {
    id: 'mcheyne',
    nombre: "Robert Murray M'Cheyne",
    corto: "M'Cheyne",
    vida: '1813–1843',
    breve: 'Pastor escocés de Dundee, conocido por su santidad y su plan de lectura bíblica.',
    semblanza:
      'Murió a los 29 años, después de solo siete de ministerio en la iglesia de San Pedro, en Dundee, donde hubo un gran avivamiento en 1839. Su amor por Cristo y por las almas se nota en cada sermón. Su plan para leer la Biblia en un año todavía se usa en todo el mundo.',
    obra: "Sermons of the Rev. Robert Murray M'Cheyne (1863)",
  },
  moody: {
    id: 'moody',
    nombre: 'Dwight L. Moody',
    corto: 'Moody',
    vida: '1837–1899',
    breve: 'Evangelista de Chicago, el predicador de los grandes avivamientos del siglo XIX.',
    semblanza:
      'Fue vendedor de zapatos y nunca estudió teología, pero llevó el evangelio a millones en Estados Unidos y Gran Bretaña con un lenguaje sencillo y lleno de historias. Estos sermones los tomaron taquígrafos en el Tabernáculo de Chicago en 1876, tal como los dijo, con sus llamados al final. Fundó el Instituto Bíblico Moody.',
    obra: 'Great Joy: Sermons and Prayer-Meeting Talks (1877)',
  },
  ryle: {
    id: 'ryle',
    nombre: 'J. C. Ryle',
    corto: 'Ryle',
    vida: '1816–1900',
    breve: 'Primer obispo anglicano de Liverpool, de estilo sencillo y directo.',
    semblanza:
      'Hijo de un banquero arruinado, encontró en la predicación su vocación y escribió con frases cortas para que lo entendiera cualquiera. Defendió la fe evangélica en la Iglesia de Inglaterra con firmeza y con calidez. «Santidad» es todavía uno de los libros más leídos sobre la vida cristiana.',
    obra: 'Holiness (1879) y The Upper Room (1888)',
  },
  owen: {
    id: 'owen',
    nombre: 'John Owen',
    corto: 'Owen',
    vida: '1616–1683',
    breve: 'Pastor y teólogo puritano, el «príncipe de los puritanos».',
    semblanza:
      'Fue capellán de Oliver Cromwell, decano en Oxford y, cuando lo expulsaron de la iglesia oficial, pastor de una congregación independiente en Londres. Escribió con una profundidad que pocos igualan sobre la obra de Cristo, el Espíritu Santo y la lucha contra el pecado.',
    obra: 'The Works of John Owen, sermones (ed. de William Goold, 1850–1853)',
  },
  watson: {
    id: 'watson',
    nombre: 'Thomas Watson',
    corto: 'Watson',
    vida: 'c. 1620–1686',
    breve: 'Predicador puritano de Londres, claro y lleno de imágenes.',
    semblanza:
      'Fue pastor de St. Stephen Walbrook, en Londres, hasta que en 1662 lo expulsaron con otros dos mil ministros puritanos; siguió predicando en casas. Su estilo es breve, práctico y lleno de comparaciones. Sus sermones sobre las Bienaventuranzas recorren Mateo 5 frase por frase.',
    obra: 'The Beatitudes (1660)',
  },
  latimer: {
    id: 'latimer',
    nombre: 'Hugh Latimer',
    corto: 'Latimer',
    vida: 'c. 1487–1555',
    breve: 'Obispo reformador inglés, mártir en la hoguera en Oxford.',
    semblanza:
      'Predicaba al pueblo y al rey con la misma franqueza, en el inglés de la calle. Sus sermones ante Eduardo VI y sobre el Padre Nuestro denunciaban la injusticia y llamaban a volver a la Escritura. Murió quemado junto a Nicholas Ridley: «Encenderemos hoy una vela que nunca se apagará».',
    obra: 'Sermons by Hugh Latimer (Everyman, 1906)',
  },
  luther: {
    id: 'luther',
    nombre: 'Martín Lutero',
    corto: 'Lutero',
    vida: '1483–1546',
    breve: 'Reformador alemán; predicó miles de sermones en Wittenberg.',
    semblanza:
      'Monje y profesor de Biblia que redescubrió la justificación por la fe sola y desató la Reforma en 1517. Predicaba varias veces por semana en la iglesia de Wittenberg, explicando el evangelio del domingo con palabras sencillas para la gente del pueblo.',
    obra: 'The Sermons of Martin Luther (ed. de John N. Lenker, 1904–1909)',
  },
};

export const ORDEN_PREDICADORES = ['spurgeon', 'maclaren', 'wesley', 'whitefield', 'edwards', 'mcheyne', 'moody', 'ryle', 'owen', 'watson', 'latimer', 'luther'];
