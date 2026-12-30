// Servidor que imita la API de Anthropic para las pruebas: las funciones de /api usan el SDK real con
// ANTHROPIC_BASE_URL apuntando aquí. Responde según lo que se le pide (estudio, herramienta, búsqueda,
// traducción…) y guarda cada petición para que las pruebas comprueben qué recibió la IA.

import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';

type Block = {
  type: string;
  text?: string;
  title?: string;
  source?: { content?: { text: string }[] } | string;
  content?: string | Block[];
};
type Msg = { role: string; content: string | Block[] };
type Body = {
  stream?: boolean;
  system?: string | Block[];
  messages: Msg[];
  output_config?: { format?: { type: string; schema?: { properties?: Record<string, unknown> } } };
  tools?: { name: string }[];
  tool_choice?: { type: string; name?: string };
};

export const requests: Body[] = [];

const text = (c: Msg['content']) =>
  typeof c === 'string' ? c : c.flatMap((b) => (b.type === 'text' && b.text ? [b.text] : [])).join('\n');
const systemText = (s: Body['system']) => (typeof s === 'string' ? s : (s ?? []).map((b) => b.text ?? '').join('\n'));

const SEMANA = [
  '# Nacer de nuevo',
  ...[
    ['Un encuentro de noche', 'Juan 3:1-3', 'Nicodemo vino de noche', 3],
    ['El viento sopla', 'Juan 3:4-8', 'El Espíritu es como el viento', 8],
    ['Mirar y vivir', 'Juan 3:9-15', 'Mirar a Jesús como a la serpiente', 14],
    ['Tanto amó Dios', 'Juan 3:16-18', 'Dios amó primero', 16],
    ['De la luz a la luz', 'Juan 3:19-21', 'Venir a la luz', 21],
  ].map(
    ([titulo, pasaje, domingo, llevar], i) => `## Día ${i + 1} · ${titulo}
Pasaje: ${pasaje}
Del domingo: «${domingo}»

### Observa
Observación simulada del día ${i + 1}: el texto muestra a Dios que busca.

### Medita
- ¿Qué ves de Dios en el día ${i + 1}?
- ¿Dónde te encuentras tú en este texto?
- ¿Qué te dice hoy «${domingo}»?

### Vive
- Paso simulado ${i + 1}: llama a alguien y escúchale.
- Lee el pasaje otra vez antes de dormir.

### Ora
- Adora: Dios que da vida.
- Confiesa: lo que escondes de noche.
- Agradece: su amor que busca.
- Pide: ojos para ver su reino.

### Llévalo contigo
${llevar}`,
  ),
].join('\n\n');

const DEVOCIONAL = SEMANA.split('## Día 4 · ')[1]
  .split('\n\n## Día 5')[0]
  .replace(/^[^\n]*\n(Pasaje|Del domingo)[^\n]*\n(Del domingo[^\n]*\n)?/, '')
  .replace(/^### /gm, '## ') + '\n\n## Pedidos\n- Por un corazón que obedezca\n- Por vivir libre del pecado\n- Por fruto que dure';

/**
 * Un relato con citas a pasajes concretos (la de jésed, la palabra de la semana en las pruebas): cada tramo cita el
 * bloque de los documentos que empieza por «cita» («Génesis 24:27:», «Léxico…»).
 */
type Segment = { text: string; cite?: string };
const RELATO: Segment[] = [
  { text: '## Qué significa\n\nEl léxico explica *jésed* como bondad, amabilidad y fidelidad: un amor que cumple lo prometido.', cite: '' },
  { text: ' Aparece 245 veces en el Antiguo Testamento, sobre todo en los Salmos, y la Reina-Valera casi siempre la traduce «misericordia».', cite: 'jésed (' },
  { text: '\n\n## Una oración respondida\n\nEl siervo de Abraham busca esposa para Isaac y, al encontrar a Rebeca, bendice a Dios porque «no apartó su misericordia y su verdad» de su amo.', cite: 'Génesis 24:27:' },
  { text: ' La primera vez que la palabra suena en boca de alguien que ora, describe a un Dios que cumple paso a paso lo que había prometido.' },
  { text: '\n\n## El Dios que guarda el pacto\n\nMoisés recuerda al pueblo que Jehová es «Dios fiel, que guarda el pacto y la misericordia» a los que le aman.', cite: 'Deuteronomio 7:9:' },
  { text: ' Aquí *jésed* va unida al pacto: no es un sentimiento pasajero, sino una lealtad que Dios se compromete a mantener.' },
  { text: '\n\n## La bondad de un pariente\n\nEn Rut, Noemí descubre que Booz es pariente suyo y bendice a Dios, que «no ha rehusado a los vivos la benevolencia que tuvo con los finados».', cite: 'Rut 2:20:' },
  { text: ' La lealtad de Dios se deja ver en la de una persona que cuida a dos viudas sin estar obligada.' },
  { text: '\n\n## Para siempre es su misericordia\n\nEl Salmo 136 repite en cada verso «porque para siempre es su misericordia», mientras recorre la creación y la historia de Israel.', cite: 'Salmos 136:4:' },
  { text: ' La palabra se vuelve canto: el pueblo aprende a leer toda su historia a la luz de ese amor fiel.' },
  { text: '\n\n## Nuevas cada mañana\n\nEntre las ruinas de Jerusalén, Lamentaciones confiesa: «Es por la misericordia de Jehová que no somos consumidos».', cite: 'Lamentaciones 3:22:' },
  { text: ' Aun cuando todo se ha perdido, *jésed* es lo único que no ha decaído.' },
  { text: '\n\n## El hilo\n\nDe la oración de un siervo al lamento de una ciudad destruida, *jésed* es la lealtad de Dios que sostiene el pacto cuando las personas fallan.', cite: 'Deuteronomio 7:9:' },
  { text: ' Por eso Miqueas pide al pueblo «amar misericordia»: quien la recibe aprende a vivirla con otros.', cite: 'Miqueas 6:8:' },
  { text: '\n\n## Para pensar\n\n- ¿En qué momento de tu historia podrías decir, como el siervo de Abraham, que Dios no apartó su misericordia?\n- ¿A quién podrías mostrar hoy una lealtad como la de Booz?' },
];

// El borrador completo de un encuentro (borradorAsk en api/estudiar.ts), con citas a los versículos del pasaje.
const BORRADOR: Segment[] = [
  { text: '# Mira a Jesús, no a las olas\n\n## Idea central\n- Tema: La ansiedad por el futuro | Complemento: se vence mirando a Jesús y no al viento\n\n## Bienvenida | 15\n' },
  {
    text: 'Empieza con una pregunta sencilla: ¿qué te quita el sueño esta semana? Todos tenemos una tormenta, aunque desde fuera parezca que el mar está tranquilo. Pide que cada uno lo escriba en un papel, sin nombre, y que lo guarde: al final vamos a volver a esas olas.\n> dinámica: pregunta-en-ronda\n* Romper el hielo con honestidad, sin presionar\n* Cada uno escribe su ola y la guarda\n\n## Exaltación | 15\nCanten juntos y lean en voz alta el Salmo 46, despacio. «Dios es nuestro amparo y fortaleza»: es la verdad que sostiene todo lo que vamos a ver.\n* Un canto y el Salmo 46 leído juntos\n\n## Edificación | 30\n',
  },
  { text: 'Lean Mateo 14:22-33. Fíjate en algo: los discípulos no estaban en la tormenta por desobedecer. Estaban ahí porque Jesús los mandó a cruzar.', cite: 'Mateo 14:22' },
  {
    text: ' Y mientras ellos remaban, Él estaba en el monte orando.\n\nPedro pide caminar sobre el agua y camina. Pero el texto dice que, «al ver el viento fuerte», tuvo miedo y comenzó a hundirse. No cambió el mar: cambió hacia dónde miraba.',
    cite: 'Mateo 14:30',
  },
  {
    text: '\n\nPregunta al grupo: ¿qué «viento» estás mirando tú? ¿Qué cambia si Jesús ya estaba orando por ti antes de que empezara la tormenta?\n> dinámica: pregunta-luz-desafio\n* No estar en la tormenta por error\n* Pedro se hunde al mirar el viento\n* ¿Qué viento estás mirando?\n\n## Evangelismo | 10\n',
  },
  {
    text: '«Al momento Jesús, extendiendo la mano, trabó de él». La mano de Jesús llega antes que el agua. Piensen en alguien de su escuela o su trabajo que está hundiéndose en ansiedad: ¿cómo podemos ser esa mano esta semana?',
    cite: 'Mateo 14:31',
  },
  { text: '\n\nCierren orando en parejas por las olas que escribieron al principio.\n> dinámica: silla-vacia\n* Ser la mano para alguien esta semana\n* Orar por las olas escritas\n' },
];

// La investigación del Taller con borrador (prepararTask): pasajes, fuentes, puntos de vista, predicaciones de la
// web, contexto y enfoques. La predicación cita el resultado de la búsqueda en la web.
const PREPARAR: { text: string; tool?: number; web?: boolean }[] = [
  { text: '## Lo que entiendo\nTus muchachos viven ansiosos por el futuro y sientes que Dios quiere hablarles de confiar en Él en medio de la tormenta.\n\n## Pasajes\n' },
  { text: '- Mateo 14:22-33 | Pedro camina sobre el agua y se hunde cuando mira el viento en vez de mirar a Jesús.', tool: 0 },
  { text: '\n- Mateo 6:25-34 | Jesús habla del afán por el mañana y de un Padre que ya sabe lo que necesitamos.\n- Filipenses 4:6-7 | convertir la ansiedad en oración con gratitud, y la paz que guarda el corazón.\n- 1 Pedro 5:7 | echar toda la ansiedad sobre Dios, porque Él cuida de nosotros.\n\n## Lo que dicen las fuentes\n' },
  { text: '- Un comentario señala que Jesús mandó a los discípulos a la tormenta mientras Él oraba por ellos en el monte.', tool: 1 },
  { text: '\n' },
  { text: '- La tradición reformada explica que la providencia de Dios alcanza también lo que parece azar, y por eso se puede confiar en el mañana.', tool: 2 },
  { text: '\n- El diccionario bíblico describe el mar de Galilea: un lago rodeado de montes donde el viento baja de golpe.' },
  { text: '\n\n## Puntos de vista\n- ¿«No os afanéis» prohíbe planear el futuro? | Una lectura dice que Jesús prohíbe la preocupación ansiosa, no la previsión; otra subraya que el énfasis está en buscar primero el reino antes que cualquier plan.' },
  { text: '\n\n## Predicaciones\n' },
  { text: '- Cuando el viento sopla | La fe de Pedro no falló al salir del barco, sino al cambiar de enfoque: la tormenta no era nueva, su mirada sí.', web: true },
  { text: '\n\n## Momento histórico\n- Las tormentas en el mar de Galilea llegan de repente porque el aire frío baja de los montes al lago, que está muy por debajo del nivel del mar.\n- La cuarta vigilia era entre las tres y las seis de la mañana: llevaban toda la noche remando.\n\n## Protagonistas\n- Pedro | Un pescador de Betsaida, un pueblo pequeño de Galilea, que trabajaba con su hermano Andrés; impulsivo y valiente, el primero en salir del barco y también en hundirse. Dios escoge a gente común para hacer cosas grandes.\n\n## Enfoques\n- Mira a Jesús, no a las olas | Mateo 14:22-33 | La ansiedad se vence mirando a Jesús y no al viento.\n- Tu Padre ya sabe | Mateo 6:25-34 | El afán se calma confiando en un Padre que ya sabe lo que necesitamos.\n- Echa tu carga | Filipenses 4:6-7 | Pasos concretos para convertir la ansiedad en oración con gratitud.' },
];

// Desde un estudio profundo con preguntas, la investigación dice cómo usar cada pregunta en el mensaje.
const PREPARAR_ESTUDIO = PREPARAR.map((x, i) =>
  i < PREPARAR.length - 1
    ? x
    : {
        ...x,
        text: x.text.replace(
          '\n\n## Enfoques\n',
          '\n\n## Lo que preguntaste\n- Explícamelo más sencillo | Escribe el mensaje con palabras de todos los días y una imagen de la vida diaria: fue lo primero que necesitaste al estudiarlo, y la gente lo necesitará también.\n\n## Enfoques\n',
        ),
      },
);

/** Texto de la respuesta y, si corresponde, una cita al primer documento. */
function answer(body: Body): { text: string; cite: boolean; segments?: Segment[]; slow?: boolean } {
  const system = systemText(body.system);
  const first = text(body.messages[0].content);
  const last = body.messages[body.messages.length - 1];
  const followUp = body.messages.length > 1 ? text(last.content) : '';

  // El guion del audio dramatizado (api/dramatizado.ts): una escena con ambiente y un efecto; el versículo 1 lo
  // reparte entre el narrador y un personaje, el 2 lo dice Dios desde el cielo, el 3 lo cambia (la app lo corrige) y
  // los demás los lee el narrador.
  if (system.startsWith('Escribes el guion de un capítulo dramatizado')) {
    const versos = first.split('\n').flatMap((l) => {
      const m = l.match(/^(\d+) (.+)$/);
      return m ? [[Number(m[1]), m[2]] as const] : [];
    });
    const out = [
      'TONO esperanza',
      'PERSONAJE JUAN_BAUTISTA | hombre | joven | Juan el Bautista',
      'ESCENA A la orilla del río | ambiente: flowing river, gentle current | espacio: abierto | ritmo: lento',
      'DIRECCION Juan proclama ante la gente; el narrador cuenta despacio.',
    ];
    for (const [n, t] of versos) {
      if (n === 1) {
        // La segunda mitad la dice Juan con una pausa dentro; el gesto [smiling] no se oye y la app lo quita.
        const corte = t.indexOf(' ', Math.floor(t.length / 2));
        const [primera, ...resto] = t.slice(corte + 1).split(' ');
        out.push(
          `1 NARRADOR [slow, solemn]: ${t.slice(0, corte)}`,
          'SONIDO crowd murmuring by the water | 3',
          `1 JUAN_BAUTISTA [proclaiming] [smiling]: ${primera} [short pause] ${resto.join(' ')}`,
          'EFECTO splashing water | 2',
          'PAUSA 1',
        );
      } else if (n === 2) out.push(`2 DIOS aprobacion: ${t}`);
      else if (n === 3) out.push(`3 NARRADOR: ${t} y algo que no dice la Biblia`);
      else out.push(`${n} NARRADOR: ${t}`);
    }
    return { text: out.join('\n'), cite: false };
  }
  // La remezcla de un dramatizado ya grabado: un llanto que detiene la narración en medio de una toma, un sonido de la
  // biblioteca bajo la voz y uno de un versículo que no existe (se ignora).
  if (system.startsWith('Revisas un capítulo de la Biblia que ya está dramatizado')) {
    if (first.includes('sin nada que añadir')) return { text: 'NADA', cite: false };
    return { text: ['DESPUES 3 | ESPERA | a newborn baby crying, brief | 2', 'DESPUES 1 | DEBAJO | lib:cabras | 2', 'DESPUES 99 | ESPERA | thunder | 2'].join('\n'), cite: false };
  }
  if (system.startsWith('Traduces al español las fichas')) {
    // Conserva las marcas de referencia del original, como pide la traducción
    const marks = first.match(/⟦[^⟧]+⟧/g) ?? [];
    return { text: `Descripción simulada de la ficha ${marks.slice(0, 2).join(' ')}.\n\nSegundo párrafo de la descripción.`, cite: false };
  }
  if (system.startsWith('Escribes una línea de contexto')) {
    return { text: '«Jesús se lo dice de noche a Nicodemo, un fariseo que vino a buscarlo.»', cite: false };
  }
  if (system.startsWith('Traduces al español')) {
    return { text: 'Traducción simulada: Dios amó al mundo de tal manera que dio a su Hijo.', cite: false };
  }
  if (system.startsWith('Revisas traducciones')) return { text: 'SIN CAMBIOS', cite: false };
  // Planes de la comunidad (api/_planes.ts): la revisión antes de Descubrir y los días que propone la IA
  if (system.startsWith('Describes en inglés, en una o dos frases, la escena para la portada')) {
    return { text: 'A clay oil lamp burning on a stone windowsill at dawn, olive trees and soft hills of Galilee beyond.', cite: false };
  }
  if (system.startsWith('Eres quien revisa los planes de lectura')) {
    const raro = first.includes('purgatorio');
    return {
      text: JSON.stringify(
        raro
          ? { veredicto: 'revisar', motivos: ['Habla del purgatorio como enseñanza bíblica (día 3).'], resumen: 'Un plan sobre la esperanza tras la muerte.' }
          : { veredicto: 'bien', motivos: [], resumen: 'Siete días sobre el perdón, de Mateo 18 a la cruz.' },
      ),
      cite: false,
    };
  }
  if (system.startsWith('Ayudas a armar planes de lectura bíblica')) {
    return {
      text: JSON.stringify({
        titulo: 'Aprender a perdonar',
        descripcion: 'Siete días para soltar lo que te hirieron, de la mano de Jesús.',
        dias: [
          { titulo: 'Setenta veces siete', lecturas: [['mat', 18]], pregunta: '¿A quién te cuesta perdonar hoy?' },
          { titulo: 'José y sus hermanos', lecturas: [['gen', 45]], pregunta: '¿Qué vio José que sus hermanos no veían?' },
          { titulo: 'El padre que corre', lecturas: [['luk', 15]], pregunta: '¿Con cuál de los dos hijos te identificas?' },
          { titulo: 'Perdonados para perdonar', lecturas: [['eph', 4]], pregunta: '¿Qué amargura necesitas soltar?' },
          { titulo: 'La oración que perdona', lecturas: [['mat', 6]], pregunta: '¿Qué pides cuando dices «perdónanos»?' },
          { titulo: 'Amar al enemigo', lecturas: [['luk', 6]], pregunta: '¿Por quién puedes orar esta semana?' },
          { titulo: 'Padre, perdónalos', lecturas: [['luk', 23]], pregunta: '¿Qué te dice la cruz sobre tu propio perdón?' },
        ],
      }),
      cite: false,
    };
  }
  if (system.startsWith('Preparas preguntas')) {
    return { text: '1. ¿Qué nos enseña este pasaje sobre Dios?\n2. ¿Cómo lo viviremos esta semana?', cite: false };
  }
  if (first.includes('guion de un pódcast sobre la historia de la palabra')) {
    return {
      text: [
        'ANA: ¿Te has fijado en cuántas veces dice la Biblia que la misericordia de Dios es para siempre?',
        'TOMÁS: Muchísimas. Detrás de esa frase hay una palabra hebrea: jésed.',
        'ANA: El léxico la explica como bondad, amabilidad y fidelidad. Un amor que no se suelta.',
        'TOMÁS: Y el primero en usarla así es el siervo de Abraham, en Génesis veinticuatro, veintisiete.',
        'ANA: ¿Qué pregunta te deja a ti?',
      ].join('\n'),
      cite: false,
    };
  }
  if (first.includes('Cuenta la historia de la palabra')) return { text: '', cite: false, segments: RELATO };
  // Una pregunta mientras se escucha el pódcast (src/lib/podcastPreguntas.ts): responde a ella, no con otro guion.
  if (first.includes('guion de un resumen en audio') && followUp) {
    return { text: `Respuesta simulada a «${followUp.replace(/^\(Pausé el pódcast[^)]*\)\n\n/, '')}» mientras suena el pódcast.`, cite: true };
  }
  if (first.includes('guion de un resumen en audio')) {
    return {
      text: 'ANA: Este capítulo empieza con una sorpresa.\nTOMÁS: Sí, y el versículo dieciséis lo resume todo.\nANA: ¿Qué pregunta te deja a ti?',
      cite: false,
    };
  }
  if (first.includes('tarjetas de repaso')) {
    return {
      text: [
        'P: ¿Quién visitó a Jesús de noche?\nR: Nicodemo, un principal de los judíos (Juan 3:1-2)',
        'P: ¿Qué dijo Jesús que hay que hacer para ver el reino de Dios?\nR: Nacer otra vez (Juan 3:3)',
        'P: Completa: «Porque de tal manera amó Dios al mundo…»\nR: que ha dado á su Hijo unigénito (Juan 3:16)',
      ].join('\n\n'),
      cite: false,
    };
  }
  // El repaso de un mensaje en un evento (Taller, modo «repaso»): sale del bosquejo y de sus citas.
  if (first.includes('repaso relámpago de este mensaje')) {
    return {
      text: [
        'P: ¿Qué hizo el padre cuando vio al hijo de lejos?\nA) Lo esperó en la puerta\nB) Corrió y lo besó\nC) Mandó a un siervo\nD) Lo reprendió\nR: B\nV: Lucas 15:20',
        'P: Según Romanos 5:8, ¿cuándo murió Cristo por nosotros?\nA) Siendo aún pecadores\nB) Después de arrepentirnos\nC) Al ser bautizados\nD) Al guardar la ley\nR: A\nV: Romanos 5:8',
      ].join('\n\n'),
      cite: false,
    };
  }
  // La ruleta: una pregunta por categoría y nivel; la correcta siempre es la B para poder jugarla en las pruebas.
  if (first.includes('Prepara la ruleta de preguntas')) {
    const mensaje = first.includes('de este mensaje');
    const nombres: Record<string, string> = { texto: 'Lo que dice', sentido: 'Qué significa', tema: 'El tema', vida: 'Para la vida' };
    return {
      text: ['texto', 'sentido', 'tema', 'vida']
        .flatMap((c) =>
          [1, 2, 3].map(
            (n) =>
              `C: ${c}\nN: ${n}\nP: ${mensaje ? 'Del mensaje' : 'De Colosenses 3'}: ${nombres[c]}, nivel ${n}\nA) Opción falsa uno\nB) La respuesta fiel al texto\nC) Opción falsa dos\nD) Opción falsa tres\nR: B\nV: ${mensaje ? 'Lucas 15:20' : 'Colosenses 3:1'}`,
          ),
        )
        .join('\n\n'),
      cite: false,
    };
  }
  if (first.includes('«Dos verdades y una mentira»')) {
    return {
      text: [
        'P: Sobre los versículos 1 al 4\nA) Hay que buscar las cosas de arriba\nB) Cristo está sentado a la diestra de Dios\nC) Nuestra vida está escondida en el templo\nR: C\nV: Colosenses 3:3',
        'P: Sobre los versículos 12 al 14\nA) Hay que vestirse de caridad\nB) La caridad es el vínculo de la perfección\nC) Hay que vestirse de ira\nR: C\nV: Colosenses 3:12',
      ].join('\n\n'),
      cite: false,
    };
  }
  if (first.includes('«¿Quién lo dijo?»')) {
    return {
      text: 'P: «Cuando Cristo, vuestra vida, se manifestare»\nA) Pedro\nB) Pablo\nC) Juan\nD) Santiago\nR: B\nV: Colosenses 3:4',
      cite: false,
    };
  }
  if (first.includes('repaso relámpago')) {
    return {
      text: [
        'P: ¿Dónde está sentado Cristo según el versículo 1?\nA) En el templo\nB) A la diestra de Dios\nC) En el monte\nD) Junto al mar\nR: B\nV: Colosenses 3:1',
        'P: ¿Dónde está escondida nuestra vida?\nA) En la ley\nB) En la iglesia\nC) Con Cristo en Dios\nD) En el cielo nuevo\nR: C\nV: Colosenses 3:3',
        'P: ¿De qué hay que vestirse sobre todas las cosas?\nA) De caridad\nB) De paciencia\nC) De gozo\nD) De sabiduría\nR: A\nV: Colosenses 3:14',
      ].join('\n\n'),
      cite: false,
    };
  }
  if (first.includes('Haz el mapa mental')) {
    return {
      text: '# El nuevo nacimiento y el amor de Dios\n- Jesús y Nicodemo (vv. 1-21)\n  - Hay que nacer otra vez (v. 3)\n  - Dios amó al mundo (v. 16)\n- Testimonio de Juan el Bautista (vv. 22-36)\n  - Él crece, yo mengüo (v. 30)',
      cite: false,
    };
  }
  // Del sermón a tu semana: cinco días con el formato de src/lib/semanas.ts
  if (system.includes('Reglas de la semana')) return { text: SEMANA, cite: true };
  // El devocional de un pasaje (pantalla /devocional): las mismas secciones que un día de la semana.
  if (first.includes('Prepara el devocional de') && !followUp) return { text: DEVOCIONAL, cite: true };
  // El Taller con borrador (src/lib/borrador.ts): el mensaje completo, los cambios pedidos y el repaso hablado.
  if (system.includes('Reglas del borrador') && first.includes('Escribe el borrador completo')) return { text: '', cite: false, segments: BORRADOR };
  if (system.includes('Reglas del borrador') && first.includes('Esto quiero cambiar del borrador')) {
    const ids = [...first.matchAll(/\[texto:([\w-]+)\]/g)].map((m) => m[1]);
    const id = ids[Math.min(2, ids.length - 1)];
    return {
      text: '',
      cite: false,
      segments: [
        { text: 'Cambié la tercera parte para que gire en torno a Isaías 43:2: la promesa no es que no haya aguas, sino que Él pasa con nosotros.', cite: '' },
        {
          text: `\n\n@@ texto:${id}\n«Cuando pases por las aguas, yo seré contigo», dice Dios por Isaías. No promete que no habrá olas: promete que no vas a pasarlas solo.\n\nPedro lo vivió en el lago: al empezar a hundirse gritó, y «al momento Jesús, extendiendo la mano, trabó de él». La mano llegó antes que el agua.\n\n@@ nueva:despues:${id}\n## Oración en parejas | 5\nDe dos en dos, cada uno nombra su ola y el otro ora por él en una frase.`,
        },
      ],
    };
  }
  if (system.includes('Reglas del Taller') && first.includes('repaso hablado de este mensaje')) {
    return {
      text: [
        'La idea central es esta: la ansiedad se vence mirando a Jesús, no al viento. Importa porque tus muchachos viven mirando las olas del futuro.',
        'Empiezas con la bienvenida y la dinámica de «Mi ola»: cada uno escribe en un papel lo que le quita el sueño. No lo leas todavía.',
        'Luego pasas al barco: los discípulos estaban en la tormenta porque Jesús los mandó. Mateo catorce, versículo veintidós.',
        'Después Pedro camina y mira el viento. Aquí lees en voz alta el versículo treinta y haces que subrayen el verbo ver.',
        'Cierras con la mano que llega antes: Jesús, extendiendo la mano, lo sostuvo. Vuelves a la idea central y oran en parejas por las olas que escribieron.',
      ].join('\n\n'),
      cite: false,
    };
  }
  // La maqueta de un mensaje que empezó desde un tema (src/lib/tallerTema.ts lee este formato).
  if (system.includes('Reglas del Taller') && first.includes('Arma la maqueta')) {
    const sermon = first.includes('un sermón');
    return {
      text: [
        '## Idea central',
        '- Tema: La paz de Dios | Complemento: guarda el corazón de quien le entrega sus cargas en oración',
        '- Tema: El afán por el mañana | Complemento: se vence presentando todo a Dios con gratitud',
        '',
        '## Introducción: la necesidad', '= Muchos viven el futuro como una amenaza y oran sin sentir que Dios escucha.',
        '? ¿Qué preocupaciones sobre el futuro escuchas más en tus jóvenes, y qué dicen de lo que creen sobre Dios?',
        '> Filipenses 4:6 | el versículo que nombra el afán sin minimizarlo',
        '',
        `## ${sermon ? 'Orar en vez de afanarse' : 'Mirar arriba'}`, '= Pablo no niega el afán: lo convierte en oración con gratitud.',
        '? ¿Por qué Pablo pone «con hacimiento de gracias» junto a la petición?',
        '> Filipenses 4:6-7 | la oración con gratitud y la paz que guarda',
        '',
        `## ${sermon ? 'Un Padre que sabe lo que necesitamos' : 'Mirar adelante'}`, '= El Padre ya sabe lo que necesitamos, y eso cambia cómo miramos el mañana.',
        '? ¿Qué cambia en la ansiedad saber que el Padre ya sabe lo que necesitas?',
        '> Mateo 6:31-34 | Jesús habla del mañana y del Padre que sabe',
        '',
        `## ${sermon ? 'Pensar en lo verdadero' : 'Oración'}`, '= La paz se cuida eligiendo pensar en lo verdadero y no en lo que tememos.',
        '? ¿Qué pensamientos verdaderos pueden reemplazar los escenarios que imaginan?',
        '> Filipenses 4:8 | la lista de lo que hay que pensar',
        ...(sermon ? ['', '## Conclusión', '= La paz de Dios no depende de que todo salga bien, sino de con quién vamos.', '? ¿Qué paso concreto puede dar esta semana alguien que vive con ansiedad?', '> Filipenses 4:9 | «lo que aprendisteis… esto haced»'] : []),
      ].join('\n'),
      cite: true,
    };
  }
  // La hoja libre del Taller: responde a la pregunta, lista para insertarla en la hoja.
  if (system.includes('hoja libre del Taller') && first.includes('Mi pregunta mientras escribo')) {
    return {
      text: 'Respuesta simulada de la hoja: el padre corre hacia el hijo antes de que él diga nada ⟦1⟧.\n\n- ¿Qué te dice que el padre corra?',
      cite: true,
    };
  }
  // Taller: una respuesta distinta por modo (preguntar, sugerir, revisar) en el primer turno.
  if (system.includes('Reglas del Taller') && !followUp) {
    if (first.includes('Hazme de 3 a 5 preguntas')) {
      return { text: 'Preguntas del Taller simuladas:\n- ¿Qué muestra el pasaje del amor de Dios?\n- ¿A quién se lo dice Jesús?', cite: true };
    }
    if (first.includes('propón correcciones puntuales')) {
      // Corrige las faltas que encuentra en cada campo, con el id que trae el borrador.
      const FALTAS: [RegExp, string, string][] = [
        [/\basta\b/, 'hasta', 'Falta la «h»: «hasta» es la preposición.'],
        [/\btambien\b/, 'también', 'Lleva tilde: es aguda terminada en vocal.'],
        [/\bseguun\b/, 'según', 'Se escribe «según», con tilde.'],
        [/ nos salva por que nos ama/, ' nos salva porque nos ama', '«Porque» va junto cuando explica la causa ⟦1⟧.'],
      ];
      const bloques: string[] = [];
      for (const [, id, cuerpo] of first.matchAll(/\[([a-z]+(?::[a-z0-9]+)?)\][^\n]*:\n([\s\S]*?)(?=\n\n\[|\n\n(?:Esta fue|Ahora propón)|$)/g)) {
        for (const linea of cuerpo.split('\n')) {
          for (const [re, bien, porque] of FALTAS) {
            if (re.test(linea)) bloques.push(`@@ ${id}\n- ${linea}\n+ ${linea.replace(re, bien)}\n? ${porque}`);
          }
        }
      }
      return { text: bloques.join('\n\n') || 'SIN CAMBIOS', cite: true };
    }
    if (first.includes('Revisa lo que llevo')) {
      return { text: '## Lo que funciona\n- Revisión simulada: la idea sale del texto.\n\n## Para mejorar\n- Concreta la aplicación.', cite: true };
    }
    if (first.includes('Sugiere ideas para el bosquejo')) {
      return { text: '## El versículo\n- Apunte simulado del bosquejo: leerlo despacio.', cite: true };
    }
    return {
      text: '## Idea central\n- Sugerencia simulada del Taller: Dios ama y da.\n- Tema: El amor de Dios | Complemento: da a su Hijo al mundo\n\n## Necesidad humana\n- Necesidad simulada: sentirnos lejos de Dios.',
      cite: true,
    };
  }
  // Con una versión con derechos la IA no copia versículos: los marca y la app los muestra en esa versión
  // (versionSystem en api/_investigar.ts).
  if (system.includes('⟪Juan 3:16⟫') && !followUp && first.includes('Juan 3')) {
    return {
      text: [
        '## Panorama',
        'Jesús le explica a Nicodemo de dónde viene la vida nueva: no de lo que el hombre hace, sino del amor del Padre que da a su Hijo.',
        '⟪Juan 3:16⟫',
        '## Para aplicar',
        '- Jesús dice que hay que nacer de nuevo (⟪Juan 3:3⟫). ¿Qué parte de tu vida necesita empezar otra vez?',
      ].join('\n\n'),
      cite: true,
    };
  }
  // Una respuesta larga que llega despacio, para leerla mientras aún se escribe.
  if (followUp?.includes('despacio')) {
    const parrafos = Array.from({ length: 40 }, (_, i) => `Párrafo ${i + 1} de la respuesta lenta: Dios ama al mundo.`);
    return { text: parrafos.join('\n\n'), cite: false, slow: true };
  }
  // Una respuesta con una cita bien, una que no dice eso y otra que no existe, para la revisión de citas.
  if (followUp?.includes('citas')) {
    return {
      text: 'Jesús le dice a Nicodemo «que ha dado á su Hijo unigénito» (Juan 3:16). También dice «el Señor es mi pastor, nada me faltará» (Juan 3:17), y lo repite en Juan 3:99.',
      cite: false,
    };
  }
  if (followUp) return { text: `Respuesta simulada a «${followUp}».`, cite: true };
  // El estudio Profundo de Colosenses 3 con sus secciones, para el estudio en grupo de la lectura en vivo.
  if (first.includes('## Cómo avanza') && first.includes('Colosenses 3')) {
    return {
      text: [
        '## Panorama\n\nPablo pasa de lo que Cristo hizo a cómo vive quien resucitó con él: «buscad las cosas de arriba».',
        '## Cómo avanza\n\n- Vv. 1-4: la vida escondida con Cristo.\n- Vv. 5-17: lo que se deja y lo que se viste.\n- Vv. 18-25: la casa.',
        '## Palabras del griego\n\n**Zēteite** («buscad») está en presente: es una búsqueda que sigue cada día.',
        '## Para aplicar\n\n- ¿Qué cosa «de la tierra» ocupa hoy más tu mente que Cristo?\n- ¿Con quién del grupo necesitas «soportaros y perdonaros»?',
      ].join('\n\n'),
      cite: true,
    };
  }
  return { text: 'Estudio simulado del pasaje: Dios ama al mundo y da a su Hijo.', cite: true };
}

/** Búsqueda por idea (api/buscar.ts): primero propone pasajes y después se queda con algunos. */
function structured(body: Body) {
  const props = body.output_config?.format?.schema?.properties ?? {};
  if ('candidates' in props) return { candidates: ['php.4.6', 'mat.6.34', 'gen.99.1', 'jhn.3.16'] };
  // Preguntas frecuentes de /cuidar (api/_cuidar.ts): una que hicieron cinco personas y otra de una sola.
  if ('propuestas' in props) {
    return {
      propuestas: [
        { texto: '¿Por qué Abdías anuncia juicio contra Edom?', versiculo: null, personas: ['P1', 'P2', 'P3', 'P4', 'P5', 'P5'] },
        { texto: '¿Quién era Abdías?', versiculo: 1, personas: ['P1', 'P99'] },
      ],
    };
  }
  return {
    keep: [
      { n: 1, reason: 'Pide no estar afanosos y presentar todo a Dios en oración.' },
      { n: 2, reason: 'Jesús enseña a no afanarse por el día de mañana.' },
    ],
    note: '',
  };
}

/**
 * La tarjeta «Del diccionario bíblico» (api/comentario.ts): una explicación corta con los pasajes que vienen en la
 * lista de las fuentes, y uno inventado («gen.99.1») que el servidor debe quitar.
 */
function explicar(body: Body) {
  const pedido = text(body.messages[0].content);
  const palabra = pedido.match(/^Palabra: (.+)$/m)?.[1] ?? '';
  const citas = [...pedido.matchAll(/\b([1-3]?[a-z]{2,3}\.\d+\.\d+(?:-[1-3]?[a-z]{2,3}\.\d+\.\d+)?) \(/g)].map((m) => m[1]);
  return {
    breve: `${palabra} era un huerto de olivos al pie del monte de los Olivos, donde Jesús oró la noche antes de morir.`,
    mas: ['Su nombre significa «prensa de aceite».', 'Jesús iba allí a menudo con sus discípulos, y allí lo arrestaron.'],
    pasajes: [
      { tema: 'Jesús ora en el huerto', refs: [...citas.slice(0, 2), 'gen.99.1'] },
      { tema: 'Allí lo arrestan', refs: citas.slice(2, 3) },
    ],
  };
}

const usage = { input_tokens: 10, output_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 };
const message = (content: unknown[]) => ({
  id: 'msg_prueba',
  type: 'message',
  role: 'assistant',
  model: 'claude-prueba',
  content,
  stop_reason: 'end_turn',
  stop_sequence: null,
  usage,
});

/**
 * Preguntas con herramientas (api/_investigar.ts): si la pregunta habla del canon, primero pide leer un pasaje, buscar
 * en la Biblia y consultar las obras de teología; con los resultados, responde citando el segundo versículo del primer
 * resultado y la primera sección de teología (el tercer resultado).
 */
function investigates(body: Body) {
  const last = body.messages[body.messages.length - 1];
  if (!body.tools?.length || typeof last.content === 'string' && !last.content.includes('canon')) return null;
  const results = typeof last.content === 'string' ? [] : last.content.filter((b) => b.type === 'tool_result');
  if (typeof last.content !== 'string' && !results.length) return null;
  return { done: results.length > 0 };
}

// El Taller desde un tema (TEMA_SYSTEM en api/estudiar.ts): lee el pasaje, consulta los comentarios y la teología, y
// responde con el formato de src/lib/tallerTema.ts citando un resultado de cada herramienta.
const TEMA_CALLS = [
  { name: 'leer_pasaje', input: { cita: 'Filipenses 4:4-9' } },
  { name: 'comentarios', input: { cita: 'Filipenses 4:6' } },
  { name: 'teologia', input: { tema: 'la providencia de Dios', busqueda: 'providence God care anxiety prayer', area: 'sistematicas' } },
];

const TEMA: { text: string; tool?: number }[] = [
  { text: '## Lo que entiendo\nQuieres hablar a jóvenes que viven ansiosos por el futuro y sienten que Dios no los escucha, sin minimizar lo que sienten.\n\n## Pasajes\n' },
  { text: '- Filipenses 4:4-9 | Pablo, preso, llama a presentar todo a Dios en oración en vez de afanarse.', tool: 0 },
  { text: '\n- Mateo 6:25-34 | Jesús habla del mañana y de un Padre que sabe lo que necesitamos.\n- Salmos 55 | David entrega su carga cuando lo traicionan y siente que todo se derrumba.\n- 1 Pedro 5:6-7 | echar toda la ansiedad sobre Dios, porque él cuida de nosotros.\n\n## Lo que dicen las fuentes\n' },
  { text: '- Matthew Henry señala que la oración con gratitud es el remedio contra el afán: no quita las cargas, cambia dónde las ponemos.', tool: 1 },
  { text: '\n' },
  { text: '- Hodge explica que la providencia de Dios alcanza también lo pequeño y lo que parece azar, y por eso se puede confiar en el mañana.', tool: 2 },
  { text: '\n\n## Para afinar\n- ¿Qué edades tiene el grupo y qué los preocupa más: estudios, trabajo, familia?\n- ¿Qué esperas que hagan distinto esta semana?\n- ¿Lo vas a predicar a todo el grupo o es para una conversación más pequeña?' },
];

// Una pregunta del buscador (PREGUNTA_SYSTEM en api/estudiar.ts): lee el pasaje y sus comentarios y responde con el
// formato de src/lib/preguntar.ts (En corto con un versículo ⟪…⟫, partes, Para pensar y la línea «Sigue:»).
// Y reúne los pasajes del tema en el índice de Nave.
const PREGUNTA_CALLS = [...TEMA_CALLS.slice(0, 2), { name: 'temas_biblicos', input: { tema: 'la ansiedad', termino: 'Anxiety' } }];

const PREGUNTA: { text: string; tool?: number }[] = [
  { text: '## En corto\n' },
  { text: 'La Biblia no llama pecado a sentir angustia: invita a llevarla a Dios en oración y a confiar en que él cuida de ti.', tool: 0 },
  { text: '\n\n⟪Filipenses 4:6⟫\n\n⟪1 Pedro 5:7⟫\n\n## Lo que dice la Biblia\nPablo escribe desde la cárcel y no pide fingir calma: pide convertir cada preocupación en oración, con gratitud.' },
  { text: ' La promesa es la paz de Dios que guarda el corazón, no que el problema desaparezca.', tool: 0 },
  { text: '\n\nJesús también habla del afán del mañana y lo responde mirando al Padre que alimenta a las aves.', tool: 2 },
  { text: '\n\n## Cómo lo han entendido\n' },
  { text: 'Un comentario señala que la oración con gratitud es el remedio contra el afán: no quita las cargas, cambia dónde las ponemos.', tool: 1 },
  { text: '\n\n## Para pensar\n¿Qué preocupación de hoy podrías poner en palabras delante de Dios, como pide Filipenses 4:6?\n\nSigue: ¿Y si oro y la ansiedad no se va? | ¿Jesús sintió angustia?' },
];

// Una pregunta sobre una herejía antigua («modalismo»): consulta la historia de la Iglesia y los Padres que la
// refutaron (área «herejias»), lee un pasaje y un credo, y responde citando cada herramienta.
const HEREJIA_CALLS = [
  { name: 'teologia', input: { tema: 'el modalismo', busqueda: 'Sabellius modalism Praxeas Patripassian Monarchian', area: 'herejias' } },
  { name: 'leer_pasaje', input: { cita: 'Mateo 3:16-17' } },
  { name: 'teologia', input: { tema: 'la Trinidad en los credos', busqueda: 'Trinity three persons one substance Nicene Creed', area: 'credos' } },
];

const HEREJIA: { text: string; tool?: number }[] = [
  { text: '## En corto\n' },
  {
    text: 'El modalismo enseñaba que Padre, Hijo y Espíritu son un solo Dios con tres «máscaras» o modos, uno tras otro. La Iglesia lo rechazó porque la Biblia muestra a los tres a la vez, hablándose y amándose.',
    tool: 0,
  },
  {
    text: '\n\n⟪Mateo 3:16-17⟫\n\n⟪Juan 17:5⟫\n\n## Qué enseñaba\nA finales del siglo II, maestros como Noeto y Práxeas, y luego Sabelio, quisieron defender que Dios es uno y concluyeron que el Padre mismo nació y sufrió en la cruz.',
  },
  { text: ' Por eso sus críticos los llamaron «patripasianos»: los que hacen sufrir al Padre.', tool: 0 },
  { text: '\n\n## Por qué se rechazó\nEn el bautismo de Jesús el Hijo sale del agua, el Espíritu desciende y el Padre habla desde el cielo, todo en el mismo momento.', tool: 1 },
  { text: ' Un credo antiguo lo resume así: un solo Dios en tres personas, sin confundir las personas ni dividir la sustancia.', tool: 2 },
  { text: '\n\n## Para pensar\n¿Qué cambia en tu oración saber que el Hijo ora al Padre y que el Espíritu ora por ti?\n\nSigue: ¿Qué decidió el concilio de Nicea? | ¿La Trinidad está en la Biblia?' },
];

const esHerejia = (body: Body) => /modalismo|sabeli|arri[ao]/i.test(JSON.stringify(body.messages[0]));

function preguntaTools(body: Body): 'pedir' | 'responder' | null {
  if (!body.tools?.length || !systemText(body.system).includes('te hace una pregunta sobre la Biblia o la fe desde el buscador')) return null;
  const last = body.messages[body.messages.length - 1];
  return typeof last.content !== 'string' && last.content.some((b) => b.type === 'tool_result') ? 'responder' : 'pedir';
}

function temaTools(body: Body): 'pedir' | 'responder' | null {
  if (!body.tools?.length || !systemText(body.system).includes('Esta vez la persona no llega con un pasaje')) return null;
  const last = body.messages[body.messages.length - 1];
  return typeof last.content !== 'string' && last.content.some((b) => b.type === 'tool_result') ? 'responder' : 'pedir';
}

function sendTema(res: ServerResponse, send: (event: Record<string, unknown>) => void, body: Body, segments: { text: string; tool?: number; web?: boolean }[] = TEMA) {
  // El índice del primer search_result que devolvió cada herramienta, en el orden en que los recibió la IA.
  const first: number[] = [];
  const textos: string[] = [];
  let n = 0;
  const last = body.messages[body.messages.length - 1];
  for (const r of typeof last.content === 'string' ? [] : last.content.filter((b) => b.type === 'tool_result')) {
    const blocks = Array.isArray(r.content) ? r.content.filter((b) => b.type === 'search_result') : [];
    first.push(blocks.length ? n : -1);
    n += blocks.length;
    for (const b of blocks) textos.push(String((b.content as { text?: string }[] | undefined)?.[0]?.text ?? ''));
  }
  segments.forEach((seg, index) => {
    const at = seg.tool !== undefined ? first[seg.tool] : -1;
    send({ type: 'content_block_start', index, content_block: { type: 'text', text: '', citations: at >= 0 || seg.web ? [] : null } });
    send({ type: 'content_block_delta', index, delta: { type: 'text_delta', text: seg.text } });
    if (seg.web) {
      send({
        type: 'content_block_delta',
        index,
        delta: {
          type: 'citations_delta',
          citation: { type: 'web_search_result_location', cited_text: '', encrypted_index: 'x', title: 'Cuando el viento sopla', url: 'https://iglesia.example.org/predicas/cuando-el-viento-sopla' },
        },
      });
    }
    if (at >= 0) {
      send({
        type: 'content_block_delta',
        index,
        delta: {
          type: 'citations_delta',
          citation: { type: 'search_result_location', cited_text: textos[at] ?? '', search_result_index: at, source: '', title: null, start_block_index: 0, end_block_index: 1 },
        },
      });
    }
    send({ type: 'content_block_stop', index });
  });
  send({ type: 'message_delta', delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 10 } });
  send({ type: 'message_stop' });
  res.end();
}

// Los temas con «SATURADA» que ya recibieron el error una vez
const SATURADAS = new Set<string>();

function sendTools(res: ServerResponse, send: (event: Record<string, unknown>) => void, list?: { name: string; input: Record<string, unknown> }[], from = 0) {
  const calls = list ?? [
    { name: 'leer_pasaje', input: { cita: '2 Timoteo 3:14-17' } },
    { name: 'buscar_en_la_biblia', input: { palabras: 'escritur', testamento: 'NT' } },
    { name: 'teologia', input: { tema: 'el canon del Nuevo Testamento', busqueda: 'canon New Testament books accepted disputed', area: 'canon' } },
  ];
  calls.forEach((c, i) => {
    const index = from + i;
    send({ type: 'content_block_start', index, content_block: { type: 'tool_use', id: `toolu_${i}`, name: c.name, input: {} } });
    send({ type: 'content_block_delta', index, delta: { type: 'input_json_delta', partial_json: JSON.stringify(c.input) } });
    send({ type: 'content_block_stop', index });
  });
  send({ type: 'message_delta', delta: { stop_reason: 'tool_use', stop_sequence: null }, usage: { output_tokens: 10 } });
  send({ type: 'message_stop' });
  res.end();
}

async function sse(res: ServerResponse, body: Body) {
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
  const send = (event: Record<string, unknown>) => res.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
  send({ type: 'message_start', message: { ...message([]), stop_reason: null } });
  const pregunta = preguntaTools(body);
  if (pregunta === 'pedir') return sendTools(res, send, esHerejia(body) ? HEREJIA_CALLS : PREGUNTA_CALLS);
  if (pregunta === 'responder') return sendTema(res, send, body, esHerejia(body) ? HEREJIA : PREGUNTA);
  const tema = temaTools(body);
  // «SATURADA» en el tema: la IA piensa y deja un texto vacío antes de pedir las herramientas, y la primera vez que
  // recibe los resultados responde que está saturada, como la API real en producción.
  const saturada = tema && JSON.stringify(body.messages[0]).includes('SATURADA');
  if (tema === 'pedir' && saturada) {
    send({ type: 'content_block_start', index: 0, content_block: { type: 'thinking', thinking: '', signature: '' } });
    send({ type: 'content_block_delta', index: 0, delta: { type: 'thinking_delta', thinking: 'Busco pasajes.' } });
    send({ type: 'content_block_delta', index: 0, delta: { type: 'signature_delta', signature: 'firma' } });
    send({ type: 'content_block_stop', index: 0 });
    send({ type: 'content_block_start', index: 1, content_block: { type: 'text', text: '', citations: null } });
    send({ type: 'content_block_stop', index: 1 });
    return sendTools(res, send, TEMA_CALLS, 2);
  }
  const preparar = tema && JSON.stringify(body.messages[0]).includes('Busca también en la web predicaciones');
  // Antes de las herramientas de la app, busca en la web (herramienta del servidor: llega con su resultado).
  if (tema === 'pedir' && preparar) {
    send({ type: 'content_block_start', index: 0, content_block: { type: 'server_tool_use', id: 'srvtoolu_1', name: 'web_search', input: {} } });
    send({ type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: JSON.stringify({ query: 'predicación Pedro camina sobre el agua ansiedad' }) } });
    send({ type: 'content_block_stop', index: 0 });
    send({
      type: 'content_block_start',
      index: 1,
      content_block: {
        type: 'web_search_tool_result',
        tool_use_id: 'srvtoolu_1',
        content: [{ type: 'web_search_result', url: 'https://iglesia.example.org/predicas/cuando-el-viento-sopla', title: 'Cuando el viento sopla', encrypted_content: 'x', page_age: null }],
      },
    });
    send({ type: 'content_block_stop', index: 1 });
    return sendTools(res, send, TEMA_CALLS, 2);
  }
  if (tema === 'responder' && preparar) return sendTema(res, send, body, JSON.stringify(body.messages[0]).includes('<preguntas>') ? PREPARAR_ESTUDIO : PREPARAR);
  // «PENDIENTE» en el tema: la IA pide el código de la búsqueda en la web y a la vez herramientas de la app; la vuelta
  // termina sin el resultado del código, como pasó en producción.
  if (tema === 'pedir' && JSON.stringify(body.messages[0]).includes('PENDIENTE')) {
    send({ type: 'content_block_start', index: 0, content_block: { type: 'server_tool_use', id: 'srvtoolu_pendiente', name: 'code_execution', input: {} } });
    send({ type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: JSON.stringify({ code: 'print(1)' }) } });
    send({ type: 'content_block_stop', index: 0 });
    return sendTools(res, send, TEMA_CALLS, 1);
  }
  if (tema === 'pedir') return sendTools(res, send, TEMA_CALLS);
  if (tema === 'responder' && saturada && !SATURADAS.has(JSON.stringify(body.messages[0]))) {
    SATURADAS.add(JSON.stringify(body.messages[0]));
    send({ type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } });
    return res.end();
  }
  if (tema === 'responder') return sendTema(res, send, body);
  const tools = investigates(body);
  if (tools && !tools.done) return sendTools(res, send);
  if (tools?.done) {
    send({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '', citations: [] } });
    send({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Pablo dice que toda Escritura es inspirada por Dios.' } });
    send({
      type: 'content_block_delta',
      index: 0,
      delta: {
        type: 'citations_delta',
        citation: { type: 'search_result_location', cited_text: '', search_result_index: 0, source: '', title: null, start_block_index: 2, end_block_index: 3 },
      },
    });
    send({ type: 'content_block_stop', index: 0 });
    send({ type: 'content_block_start', index: 1, content_block: { type: 'text', text: '', citations: [] } });
    send({ type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: ' Eusebio distingue los libros aceptados de los discutidos.' } });
    send({
      type: 'content_block_delta',
      index: 1,
      delta: {
        type: 'citations_delta',
        citation: { type: 'search_result_location', cited_text: '', search_result_index: 2, source: '', title: null, start_block_index: 0, end_block_index: 1 },
      },
    });
    send({ type: 'content_block_stop', index: 1 });
    send({ type: 'message_delta', delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 10 } });
    send({ type: 'message_stop' });
    return res.end();
  }
  const { text: out, cite, segments, slow } = answer(body);
  if (segments) return sendSegments(res, send, body, segments);
  send({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '', citations: cite ? [] : null } });
  // Por partes, como la API real
  for (const piece of out.match(/.{1,20}/gs) ?? []) {
    send({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: piece } });
    if (slow) await new Promise((r) => setTimeout(r, 120));
  }
  if (cite) {
    send({
      type: 'content_block_delta',
      index: 0,
      delta: {
        type: 'citations_delta',
        citation: {
          type: 'content_block_location',
          cited_text: '',
          document_index: 0,
          document_title: null,
          start_block_index: 0,
          end_block_index: 1,
        },
      },
    });
  }
  send({ type: 'content_block_stop', index: 0 });
  send({ type: 'message_delta', delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 10 } });
  send({ type: 'message_stop' });
  res.end();
}

/** Busca en los documentos del pedido el bloque que empieza por «prefix»: [documento, bloque]. */
function findBlock(body: Body, prefix: string): [number, number] | null {
  const docs = (typeof body.messages[0].content === 'string' ? [] : body.messages[0].content).filter((b) => b.type === 'document');
  for (let d = 0; d < docs.length; d++) {
    const src = docs[d].source;
    const blocks: { text: string }[] = typeof src === 'object' && src.content ? src.content : [];
    const i = blocks.findIndex((b) => b.text.startsWith(prefix));
    if (i >= 0) return [d, i];
  }
  return null;
}

/** Un bloque de texto por tramo, cada uno con su cita, como responde la API con citas activadas. */
function sendSegments(res: ServerResponse, send: (event: Record<string, unknown>) => void, body: Body, segments: Segment[]) {
  segments.forEach((seg, index) => {
    const at = seg.cite !== undefined ? findBlock(body, seg.cite) : null;
    send({ type: 'content_block_start', index, content_block: { type: 'text', text: '', citations: at ? [] : null } });
    send({ type: 'content_block_delta', index, delta: { type: 'text_delta', text: seg.text } });
    if (at) {
      send({
        type: 'content_block_delta',
        index,
        delta: {
          type: 'citations_delta',
          citation: { type: 'content_block_location', cited_text: '', document_index: at[0], document_title: null, start_block_index: at[1], end_block_index: at[1] + 1 },
        },
      });
    }
    send({ type: 'content_block_stop', index });
  });
  send({ type: 'message_delta', delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 10 } });
  send({ type: 'message_stop' });
  res.end();
}

// Las reglas de la API real que ya rompieron la app en producción: un tool_result con search_result solo lleva search_result.
function rechazo(body: Body): string | null {
  // Como Sonnet/Opus 5.5: no aceptan forzar una herramienta.
  if (body.tool_choice && ['tool', 'any'].includes(body.tool_choice.type)) return `tool_choice.type: '${body.tool_choice.type}' is not supported by this model`;
  for (const [m, msg] of body.messages.entries()) {
    if (typeof msg.content === 'string') continue;
    for (const [c, b] of msg.content.entries()) {
      if (b.type !== 'tool_result' || !Array.isArray(b.content)) continue;
      const tipos = new Set(b.content.map((x) => x.type));
      if (tipos.has('search_result') && tipos.size > 1)
        return `messages.${m}.content.${c}.tool_result: if any blocks in a tool result are of type search_result, all blocks must be of that type`;
    }
    // Como la API: una llamada del servidor sin su resultado solo vale al final del último mensaje (tras una pausa).
    if (msg.role !== 'assistant') continue;
    const bloques = msg.content as (Block & { id?: string; tool_use_id?: string; name?: string })[];
    const resultados = new Set(bloques.map((b) => b.tool_use_id).filter(Boolean));
    for (const [c, b] of bloques.entries()) {
      const alFinal = m === body.messages.length - 1 && c === bloques.length - 1;
      if (b.type === 'server_tool_use' && !resultados.has(b.id) && !alFinal)
        return `messages.${m}: \`${b.name}\` tool use with id \`${b.id}\` was found without a corresponding \`${b.name}_tool_result\` block`;
    }
  }
  return null;
}

async function handle(req: IncomingMessage, res: ServerResponse) {
  if (req.method === 'GET' && req.url === '/__requests') {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify(requests));
  }
  if (req.method === 'DELETE' && req.url === '/__requests') {
    requests.length = 0;
    return res.end();
  }
  // El oEmbed de YouTube y Gemini (api/_videos.ts), simulados: el título del video y su transcripción.
  if (req.method === 'GET' && req.url?.startsWith('/oembed')) {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ title: 'Cuando el viento sopla', author_name: 'Iglesia de prueba' }));
  }
  if (req.method === 'POST' && /^\/v1beta\/models\/[^/]+:generateContent/.test(req.url ?? '')) {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    requests.push(JSON.parse(Buffer.concat(chunks).toString('utf8')));
    res.writeHead(200, { 'content-type': 'application/json' });
    const texto = 'Pedro no se hundió por el viento, se hundió cuando dejó de mirar a Jesús.\n\nEl Señor lo mandó al barco y oraba por ellos en el monte.';
    return res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: texto }] } }], usageMetadata: { promptTokenCount: 1200, candidatesTokenCount: 60 } }));
  }
  if (req.method !== 'POST' || !req.url?.startsWith('/v1/messages')) {
    res.writeHead(404);
    return res.end();
  }
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as Body;
  requests.push(body);
  const invalido = rechazo(body);
  if (invalido) {
    res.writeHead(400, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ type: 'error', error: { type: 'invalid_request_error', message: invalido } }));
  }
  if (body.stream) return sse(res, body);
  // Explicar palabra (api/comentario.ts): Sonnet/Opus 5.5 no aceptan tool_choice forzado, así que se reconoce por la herramienta.
  if (body.tools?.some((t) => t.name === 'explicar')) {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify(message([{ type: 'tool_use', id: 'toolu_explicar', name: 'explicar', input: explicar(body) }])));
  }
  // ¿Pregunta o búsqueda? (api/_tipo.ts): las que hablan de Caín, del cielo o de una herejía son preguntas.
  if (systemText(body.system).startsWith('Clasificas lo que alguien escribió')) {
    const q = JSON.stringify(body.messages[0]?.content ?? '').toLowerCase();
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify(message([{ type: 'text', text: /ca[ií]n|cielo|modalismo|herej/.test(q) ? 'pregunta' : 'busqueda' }])));
  }
  // La revisión de citas (api/_corregir.ts): el Salmo 23 citado como si fuera Juan 3:17 vuelve a su sitio.
  if (systemText(body.system).startsWith('Revisas las citas bíblicas')) {
    const pedido = JSON.stringify(body.messages[0]?.content ?? '');
    const de = '«el Señor es mi pastor, nada me faltará» (Juan 3:17)';
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(
      JSON.stringify(message([{ type: 'text', text: JSON.stringify(pedido.includes('pastor') ? [{ de, a: '«Jehová es mi pastor; nada me faltará» (Salmos 23:1)' }] : []) }])),
    );
  }
  const content =
    body.output_config?.format?.type === 'json_schema'
      ? [{ type: 'text', text: JSON.stringify(structured(body)) }]
      : [{ type: 'text', text: answer(body).text }];
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(JSON.stringify(message(content)));
}

export function startMockAnthropic(port: number) {
  return new Promise<void>((resolve) => createServer((req, res) => void handle(req, res)).listen(port, resolve));
}
