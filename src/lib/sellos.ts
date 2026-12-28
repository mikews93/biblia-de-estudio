import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

import { markStudyDay } from './progress';
import { HAY_SOSTENER } from './sostener';
import { cambio, registrar } from './sincronia';

// «Mis sellos»: la gamificación de la app. Celebra la profundidad y la compañía, nunca la velocidad: no hay
// puntos, ni niveles, ni rankings. Cada función deja una huella cuando se usa («palabra:G26», «lugar:jerusalén»…)
// y un sello se gana al juntar cierto número de huellas de un tipo. Al ganarlo se celebra una sola vez, con un
// versículo, y queda la fecha.
//
// Las huellas se guardan en el dispositivo y en la cuenta (almacén «sellos»). Otras partes de la app pueden
// sumar sellos propios con definirSellos (el Modo jóvenes usa `publico`).

/** Lo que deja huella. Las de estudio también cuentan como un día con la Palabra en «Tu semana». */
export type Tipo =
  | 'palabra' // una palabra hebrea o griega abierta (tarjeta del interlineal, concordancia, historia, audio original)
  | 'historia' // «La historia de una palabra» leída
  | 'original' // un capítulo escuchado en hebreo o griego
  | 'lugar' // un lugar en una ficha o en el mapa que sigue la lectura
  | 'persona' // la ficha de una persona
  | 'viaje' // un recorrido seguido hasta la última parada
  | 'promesa' // un hilo de promesa y cumplimiento recorrido
  | 'diferencia' // un versículo en «¿Por qué difieren las versiones?»
  | 'respondida' // una oración respondida (privada: solo cuenta la primera)
  | 'sermon' // una semana del sermón completa (5 días)
  | 'celula' // una lectura en vivo de la célula
  | 'estudio-grupo' // un estudio en grupo de la lectura en vivo en el que respondiste o preguntaste
  | 'pregunta-estudio' // una pregunta tuya que el grupo estudió con el estudio
  | 'pregunta-apoyada' // una pregunta tuya que otros dos también tenían
  | 'evento' // un evento de la iglesia seguido en vivo
  | 'grupo' // la meta semanal de un grupo cumplida entre todos
  | 'pareja-dia' // un día de un plan en pareja respondido por los dos
  | 'pareja' // un plan en pareja terminado juntos
  | 'dia' // un día con la Palabra
  | 'devocional' // un día con el devocional terminado (src/lib/racha.ts)
  | 'racha' // cada día de la mejor racha devocional («racha:1» … «racha:21»)
  | 'meta' // una semana con la meta de 5 de 7 días
  | 'mision' // una misión del Modo Jóvenes (src/lib/jovenes.ts)
  | 'profunda' // una misión con sus tres estrellas: entendida, pensada y vivida
  | 'ruta' // una ruta de misiones terminada
  | `ruta-${string}` // una misión de esa ruta
  | 'cuento' // una historia del Espacio Niños (src/lib/ninos.ts)
  | 'charla' // una historia conversada en familia
  | 'memoria' // un versículo guardado de memoria
  | 'compartir' // un versículo compartido como imagen o publicado en Comunidad (cada versículo cuenta una vez)
  // El servicio (src/lib/servicio.ts): lo que se prepara y se da a otros
  | 'profundo' // un estudio profundo de un pasaje («2026-10-25|jhn.3.16»), uno por pasaje y día
  | 'escrito' // un mensaje del Taller dado por terminado (va a «Mis sermones»)
  | 'guiar' // una vez guiando a otros: un evento publicado, una lectura en vivo creada o una ocasión predicada
  | 'anio-dia' // un día completo de La Biblia en un año («biblia-anio-2027.17»), src/lib/sellosBibliaAnio.ts
  | 'invitado-anio' // alguien que invitaste a La Biblia en un año y ya lleva una semana (su id), src/lib/sellosJuntosAnio.ts
  | 'juntos-anio' // un día en que todo tu grupo del plan leyó («<grupo>.<fecha>»)
  | 'sembrar'; // un aporte a Zarza vigente en la cuenta (src/lib/comunidad.ts, refreshGroups)

const DE_ESTUDIO: Tipo[] = ['palabra', 'historia', 'original', 'lugar', 'persona', 'viaje', 'promesa', 'diferencia'];

export type Publico = 'todos' | 'jovenes' | 'ninos';

export type Familia = 'palabras' | 'pasaporte' | 'escrituras' | 'oracion' | 'juntos' | 'devocional' | 'constancia' | (string & {});

export type FamiliaDef = { id: Familia; titulo: string; subtitulo: string };

const FAMILIAS_BASE: FamiliaDef[] = [
  { id: 'palabras', titulo: 'Palabras originales', subtitulo: 'El hebreo y el griego que vas descubriendo' },
  { id: 'pasaporte', titulo: 'Pasaporte', subtitulo: 'Los lugares que visitas y las personas que conoces' },
  { id: 'escrituras', titulo: 'Escudriñar', subtitulo: 'Promesas cumplidas y manuscritos comparados' },
  { id: 'oracion', titulo: 'Piedras de memoria', subtitulo: 'Lo que Dios ha respondido, solo para ti' },
  { id: 'juntos', titulo: 'Juntos', subtitulo: 'Compañía, nunca competencia' },
  { id: 'devocional', titulo: 'Racha devocional', subtitulo: 'Días seguidos con tu devocional, con un día libre por semana' },
  { id: 'constancia', titulo: 'Constancia', subtitulo: 'Días con la Palabra, a tu ritmo' },
  { id: 'servicio', titulo: 'Servicio', subtitulo: 'Lo que estudias, preparas y das a otros' },
];

/** Dibujo dentro del sello (ver SelloIcono en components/Sello.tsx). */
export type Dibujo =
  | 'tesoro'
  | 'pico'
  | 'pergamino'
  | 'libro'
  | 'oido'
  | 'peregrino'
  | 'camino'
  | 'pisadas'
  | 'testigos'
  | 'familia'
  | 'hilo'
  | 'amen'
  | 'lupa'
  | 'piedra'
  | 'dos'
  | 'pagina'
  | 'templo'
  | 'pulpito'
  | 'lampara'
  | 'sol'
  // La racha devocional
  | 'llama'
  | 'corona'
  // Los del Modo Jóvenes: el dibujo de cada ruta y dos más
  | 'cruz'
  | 'huella'
  | 'escudo'
  | 'ola'
  | 'amigos'
  | 'ancla'
  | 'chispa'
  // Los del Espacio Niños
  | 'arcoiris'
  | 'oveja'
  | 'corazon'
  // En pareja
  | 'cordon'
  // Compartir versículos
  | 'semilla'
  | 'pies'
  // El servicio
  | 'toalla'
  | 'cayado'
  | 'estrella'
  // El Círculo de sembradores (/sostener)
  | 'gavilla'
  // La Biblia en un año: las etapas de la historia (src/lib/sellosBibliaAnio.ts)
  | 'luz'
  | 'estrellas'
  | 'mar'
  | 'tablas'
  | 'racimo'
  | 'arpa'
  | 'tumba'
  | 'barco'
  | 'alfaomega';

export type Sello = {
  id: string;
  familia: Familia;
  titulo: string;
  /** Cómo se gana, en una frase. */
  como: string;
  /** Lo que se celebra al ganarlo, en pasado. */
  logro: string;
  tipo: Tipo;
  meta: number;
  dibujo: Dibujo;
  versiculo: { ref: string; texto: string; book: string; chapter: number; verse: number };
  /** Adónde ir para ganarlo. */
  ir: { label: string; href: string };
  publico: Publico;
  /** Privado: no muestra el número (las oraciones respondidas no se cuentan). */
  sinCuenta?: boolean;
};

const v = (ref: string, book: string, chapter: number, verse: number, texto: string) => ({ ref, book, chapter, verse, texto });

// Versículos en la RV1909 (dominio público).
const CATALOGO: Sello[] = [
  {
    id: 'palabras-10',
    familia: 'palabras',
    titulo: 'Buscador de tesoros',
    como: 'Abre 10 palabras en hebreo o griego.',
    logro: 'Abriste 10 palabras en hebreo o griego.',
    tipo: 'palabra',
    meta: 10,
    dibujo: 'tesoro',
    versiculo: v('Proverbios 2:4-5', 'pro', 2, 4, 'Si como a la plata la buscares, y como a tesoros la escudriñares: entonces entenderás el temor de Jehová.'),
    ir: { label: 'Toca una palabra en el interlineal', href: '/juan/1' },
    publico: 'todos',
  },
  {
    id: 'palabras-50',
    familia: 'palabras',
    titulo: 'Más que mucho oro',
    como: 'Abre 50 palabras en hebreo o griego.',
    logro: 'Abriste 50 palabras en hebreo o griego.',
    tipo: 'palabra',
    meta: 50,
    dibujo: 'pico',
    versiculo: v('Salmos 19:10', 'psa', 19, 10, 'Deseables más que el oro, y más que mucho oro afinado: y dulces más que miel, y que licor de panales.'),
    ir: { label: 'Toca una palabra en el interlineal', href: '/juan/1' },
    publico: 'todos',
  },
  {
    id: 'palabras-100',
    familia: 'palabras',
    titulo: 'Cien palabras',
    como: 'Abre 100 palabras en hebreo o griego.',
    logro: 'Abriste 100 palabras en hebreo o griego.',
    tipo: 'palabra',
    meta: 100,
    dibujo: 'pergamino',
    versiculo: v('Salmos 119:162', 'psa', 119, 162, 'Regocíjome yo sobre tu palabra, como el que halla muchos despojos.'),
    ir: { label: 'Toca una palabra en el interlineal', href: '/juan/1' },
    publico: 'todos',
  },
  {
    id: 'historias-3',
    familia: 'palabras',
    titulo: 'Palabra viva',
    como: 'Lee la historia de 3 palabras.',
    logro: 'Leíste la historia de 3 palabras.',
    tipo: 'historia',
    meta: 3,
    dibujo: 'libro',
    versiculo: v('Hebreos 4:12', 'heb', 4, 12, 'Porque la palabra de Dios es viva y eficaz, y más penetrante que toda espada de dos filos.'),
    ir: { label: 'Ir a «La historia de una palabra»', href: '/palabras' },
    publico: 'todos',
  },
  {
    id: 'original-1',
    familia: 'palabras',
    titulo: 'Al oído',
    como: 'Escucha un capítulo en hebreo o en griego.',
    logro: 'Escuchaste un capítulo en su lengua original.',
    tipo: 'original',
    meta: 1,
    dibujo: 'oido',
    versiculo: v('Romanos 10:17', 'rom', 10, 17, 'Luego la fe es por el oír, y el oír por la palabra de Dios.'),
    ir: { label: 'Escuchar Génesis 1 en hebreo', href: '/genesis/1' },
    publico: 'todos',
  },
  {
    id: 'lugares-10',
    familia: 'pasaporte',
    titulo: 'Peregrino',
    como: 'Visita 10 lugares en el mapa o en sus fichas.',
    logro: 'Visitaste 10 lugares de la Biblia.',
    tipo: 'lugar',
    meta: 10,
    dibujo: 'peregrino',
    versiculo: v('Hebreos 11:13', 'heb', 11, 13, 'Confesando que eran peregrinos y advenedizos sobre la tierra.'),
    ir: { label: 'Seguir Hechos 13 en el mapa', href: '/recorrido/hechos/13' },
    publico: 'todos',
  },
  {
    id: 'lugares-50',
    familia: 'pasaporte',
    titulo: 'Caminos en el corazón',
    como: 'Visita 50 lugares en el mapa o en sus fichas.',
    logro: 'Visitaste 50 lugares de la Biblia.',
    tipo: 'lugar',
    meta: 50,
    dibujo: 'camino',
    versiculo: v('Salmos 84:5', 'psa', 84, 5, 'Bienaventurado el hombre, que tiene su fortaleza en ti: caminos en sus corazones.'),
    ir: { label: 'Ver los recorridos', href: '/recorridos' },
    publico: 'todos',
  },
  {
    id: 'viaje-1',
    familia: 'pasaporte',
    titulo: 'Tras sus pisadas',
    como: 'Sigue un recorrido en el mapa hasta la última parada.',
    logro: 'Seguiste un recorrido hasta el final.',
    tipo: 'viaje',
    meta: 1,
    dibujo: 'pisadas',
    versiculo: v('1 Pedro 2:21', '1pe', 2, 21, 'Cristo padeció por nosotros, dejándonos un modelo, para que vosotros sigáis sus pisadas.'),
    ir: { label: 'Ver los recorridos', href: '/recorridos' },
    publico: 'todos',
  },
  {
    id: 'personas-10',
    familia: 'pasaporte',
    titulo: 'Nube de testigos',
    como: 'Conoce a 10 personas de la Biblia en sus fichas.',
    logro: 'Conociste a 10 personas de la Biblia.',
    tipo: 'persona',
    meta: 10,
    dibujo: 'testigos',
    versiculo: v('Hebreos 12:1', 'heb', 12, 1, 'Teniendo puesta sobre nosotros una tan grande nube de testigos, corramos con paciencia la carrera.'),
    ir: { label: 'Toca un nombre en el lector', href: '/genesis/12' },
    publico: 'todos',
  },
  {
    id: 'personas-50',
    familia: 'pasaporte',
    titulo: 'Familiares de Dios',
    como: 'Conoce a 50 personas de la Biblia en sus fichas.',
    logro: 'Conociste a 50 personas de la Biblia.',
    tipo: 'persona',
    meta: 50,
    dibujo: 'familia',
    versiculo: v('Efesios 2:19', 'eph', 2, 19, 'Ya no sois forasteros y extranjeros, sino conciudadanos de los santos, y familiares de Dios.'),
    ir: { label: 'Toca un nombre en el lector', href: '/genesis/12' },
    publico: 'todos',
  },
  {
    id: 'promesas-1',
    familia: 'escrituras',
    titulo: 'Sí y Amén',
    como: 'Recorre un hilo de promesa y cumplimiento.',
    logro: 'Recorriste una promesa hasta su cumplimiento.',
    tipo: 'promesa',
    meta: 1,
    dibujo: 'amen',
    versiculo: v('2 Corintios 1:20', '2co', 1, 20, 'Porque todas las promesas de Dios son en él sí, y en él Amén para gloria de Dios por nosotros.'),
    ir: { label: 'Ver las promesas', href: '/promesas' },
    publico: 'todos',
  },
  {
    id: 'promesas-12',
    familia: 'escrituras',
    titulo: 'Todo se cumplió',
    como: 'Recorre 12 hilos de promesa y cumplimiento.',
    logro: 'Recorriste 12 promesas hasta su cumplimiento.',
    tipo: 'promesa',
    meta: 12,
    dibujo: 'hilo',
    versiculo: v('Josué 21:45', 'jos', 21, 45, 'No faltó palabra de todas las buenas palabras que habló Jehová a la casa de Israel, todo se cumplió.'),
    ir: { label: 'Ver las promesas', href: '/promesas' },
    publico: 'todos',
  },
  {
    id: 'bereano',
    familia: 'escrituras',
    titulo: 'Como los de Berea',
    como: 'Mira por qué difieren las versiones en 5 versículos.',
    logro: 'Escudriñaste 5 versículos en los manuscritos.',
    tipo: 'diferencia',
    meta: 5,
    dibujo: 'lupa',
    versiculo: v('Hechos 17:11', 'act', 17, 11, 'Recibieron la palabra con toda codicia, escudriñando cada día las Escrituras, para ver si estas cosas eran así.'),
    ir: { label: 'Comparar Juan 1:18', href: '/comparar/juan/1/18' },
    publico: 'todos',
  },
  {
    id: 'ebenezer',
    familia: 'oracion',
    titulo: 'Ebenezer',
    como: 'Marca una oración como respondida en tu diario.',
    logro: 'Guardaste una oración respondida.',
    tipo: 'respondida',
    meta: 1,
    dibujo: 'piedra',
    versiculo: v('1 Samuel 7:12', '1sa', 7, 12, 'Y Samuel tomó una piedra, y púsole nombre Eben-ezer, diciendo: Hasta aquí nos ayudó Jehová.'),
    ir: { label: 'Abrir mis oraciones', href: '/diario?vista=oraciones' },
    publico: 'todos',
    sinCuenta: true,
  },
  {
    id: 'grupo',
    familia: 'juntos',
    titulo: 'Mejores son dos',
    como: 'Cumplan entre todos la meta de la semana de tu grupo.',
    logro: 'Tu grupo cumplió la meta de la semana.',
    tipo: 'grupo',
    meta: 1,
    dibujo: 'dos',
    versiculo: v('Eclesiastés 4:9', 'ecc', 4, 9, 'Mejores son dos que uno; porque tienen mejor paga de su trabajo.'),
    ir: { label: 'Ir a la comunidad', href: '/comunidades' },
    publico: 'todos',
  },
  {
    id: 'pareja-primero',
    familia: 'juntos',
    titulo: 'El primer nudo',
    como: 'Respondan juntos el primer día de un plan en pareja.',
    logro: 'Respondieron juntos su primer día en pareja.',
    tipo: 'pareja-dia',
    meta: 1,
    dibujo: 'cordon',
    versiculo: v('Génesis 2:18', 'gen', 2, 18, 'Y dijo Jehová Dios: No es bueno que el hombre esté solo; haréle ayuda idónea para él.'),
    ir: { label: 'Ir a En pareja', href: '/pareja' },
    publico: 'todos',
  },
  {
    id: 'pareja-plan',
    familia: 'juntos',
    titulo: 'Cordón de tres dobleces',
    como: 'Terminen juntos un plan en pareja.',
    logro: 'Terminaron juntos un plan en pareja.',
    tipo: 'pareja',
    meta: 1,
    dibujo: 'cordon',
    versiculo: v('Eclesiastés 4:12', 'ecc', 4, 12, 'Y si alguno prevaleciere contra el uno, dos estarán contra él; y cordón de tres dobleces no presto se rompe.'),
    ir: { label: 'Ir a En pareja', href: '/pareja' },
    publico: 'todos',
  },
  {
    id: 'pareja-30',
    familia: 'juntos',
    titulo: 'Donde tú vayas',
    como: 'Respondan juntos 30 días de planes en pareja.',
    logro: 'Respondieron juntos 30 días en pareja.',
    tipo: 'pareja-dia',
    meta: 30,
    dibujo: 'cordon',
    versiculo: v('Rut 1:16', 'rut', 1, 16, 'Respondió Ruth: No me ruegues que te deje, y que me aparte de ti: porque donde quiera que tú fueres, iré yo; y donde quiera que vivieres, viviré. Tu pueblo será mi pueblo, y tu Dios mi Dios.'),
    ir: { label: 'Ir a En pareja', href: '/pareja' },
    publico: 'todos',
  },
  {
    id: 'celula',
    familia: 'juntos',
    titulo: 'Una sola página',
    como: 'Lee en vivo con tu célula.',
    logro: 'Leíste en vivo con tu célula.',
    tipo: 'celula',
    meta: 1,
    dibujo: 'pagina',
    versiculo: v('Salmos 133:1', 'psa', 133, 1, '¡Mirad, cuán bueno, y cuán suave es habitar los hermanos también en uno!'),
    ir: { label: 'Leer en vivo', href: '/vivo' },
    publico: 'todos',
  },
  {
    id: 'estudio-grupo-1',
    familia: 'juntos',
    titulo: 'Hierro con hierro',
    como: 'Responde o pregunta en un estudio en grupo en vivo.',
    logro: 'Estudiaste la Palabra con tu grupo.',
    tipo: 'estudio-grupo',
    meta: 1,
    dibujo: 'lupa',
    versiculo: v('Proverbios 27:17', 'pro', 27, 17, 'Hierro con hierro se aguza; y el hombre aguza el rostro de su amigo.'),
    ir: { label: 'Estudiar en vivo', href: '/vivo' },
    publico: 'todos',
  },
  {
    id: 'estudio-grupo-10',
    familia: 'juntos',
    titulo: 'Perseveraban',
    como: 'Participa en 10 estudios en grupo en vivo.',
    logro: 'Diez estudios en grupo: la constancia de los primeros discípulos.',
    tipo: 'estudio-grupo',
    meta: 10,
    dibujo: 'libro',
    versiculo: v('Hechos 2:42', 'act', 2, 42, 'Y perseveraban en la doctrina de los apóstoles, y en la comunión, y en el partimiento del pan, y en las oraciones.'),
    ir: { label: 'Estudiar en vivo', href: '/vivo' },
    publico: 'todos',
  },
  {
    id: 'pregunta-estudio',
    familia: 'juntos',
    titulo: 'Nos abría las Escrituras',
    como: 'Deja una pregunta en el estudio en grupo y que la estudien juntos.',
    logro: 'Tu pregunta abrió el texto para todo el grupo.',
    tipo: 'pregunta-estudio',
    meta: 1,
    dibujo: 'lampara',
    versiculo: v('Lucas 24:32', 'luk', 24, 32, 'Y decían el uno al otro: ¿No ardía nuestro corazón en nosotros, mientras nos hablaba en el camino, y cuando nos abría las Escrituras?'),
    ir: { label: 'Estudiar en vivo', href: '/vivo' },
    publico: 'todos',
  },
  {
    id: 'sembrador',
    familia: 'juntos',
    titulo: 'Sembrador',
    como: 'Comparte 3 versículos distintos con alguien.',
    logro: 'Sembraste la Palabra en 3 versículos compartidos.',
    tipo: 'compartir',
    meta: 3,
    dibujo: 'semilla',
    versiculo: v('Eclesiastés 11:6', 'ecc', 11, 6, 'Por la mañana siembra tu simiente, y á la tarde no dejes reposar tu mano: porque tú no sabes cuál es lo mejor, si esto ó lo otro, ó si ambas á dos cosas son buenas.'),
    ir: { label: 'Toca un versículo y elige Compartir', href: '/juan/3' },
    publico: 'todos',
  },
  {
    id: 'alegres-nuevas',
    familia: 'juntos',
    titulo: 'Alegres nuevas',
    como: 'Comparte 15 versículos distintos.',
    logro: 'Llevaste 15 versículos a otros.',
    tipo: 'compartir',
    meta: 15,
    dibujo: 'pies',
    versiculo: v('Isaías 52:7', 'isa', 52, 7, '¡Cuán hermosos son sobre los montes los pies del que trae alegres nuevas, del que publica la paz, del que trae nuevas del bien, del que publica salud, del que dice á Sión: Tu Dios reina!'),
    ir: { label: 'Toca un versículo y elige Compartir', href: '/salmos/23' },
    publico: 'todos',
  },
  {
    id: 'pregunta-apoyada',
    familia: 'juntos',
    titulo: 'Las cargas de los otros',
    como: 'Haz una pregunta en el estudio en grupo que otros dos también tengan.',
    logro: 'Pusiste en palabras la duda de otros.',
    tipo: 'pregunta-apoyada',
    meta: 1,
    dibujo: 'dos',
    versiculo: v('Gálatas 6:2', 'gal', 6, 2, 'Sobrellevad los unos las cargas de los otros; y cumplid así la ley de Cristo.'),
    ir: { label: 'Estudiar en vivo', href: '/vivo' },
    publico: 'todos',
  },
  {
    id: 'evento',
    familia: 'juntos',
    titulo: 'En la congregación',
    como: 'Sigue en vivo un evento de tu iglesia.',
    logro: 'Seguiste en vivo a tu iglesia.',
    tipo: 'evento',
    meta: 1,
    dibujo: 'templo',
    versiculo: v('Hebreos 10:25', 'heb', 10, 25, 'No dejando nuestra congregación, como algunos tienen por costumbre, mas exhortándonos.'),
    ir: { label: 'Ver los eventos', href: '/eventos' },
    publico: 'todos',
  },
  {
    id: 'sermon',
    familia: 'juntos',
    titulo: 'Hacedores',
    como: 'Completa los cinco días de una semana del sermón.',
    logro: 'Viviste una semana entera del sermón.',
    tipo: 'sermon',
    meta: 1,
    dibujo: 'pulpito',
    versiculo: v('Santiago 1:22', 'jas', 1, 22, 'Mas sed hacedores de la palabra, y no tan solamente oidores.'),
    ir: { label: 'Del sermón a tu semana', href: '/semana' },
    publico: 'todos',
  },
  {
    id: 'profundo-10',
    familia: 'servicio',
    titulo: 'Escudriñad',
    como: 'Haz 10 estudios profundos de un pasaje.',
    logro: 'Diez estudios profundos escudriñando las Escrituras.',
    tipo: 'profundo',
    meta: 10,
    dibujo: 'lupa',
    versiculo: v('Juan 5:39', 'jhn', 5, 39, 'Escudriñad las Escrituras, porque á vosotros os parece que en ellas tenéis la vida eterna; y ellas son las que dan testimonio de mí.'),
    ir: { label: 'Estudiar un pasaje', href: '/juan/3' },
    publico: 'todos',
  },
  {
    id: 'profundo-100',
    familia: 'servicio',
    titulo: 'Obrero aprobado',
    como: 'Haz 100 estudios profundos de un pasaje.',
    logro: 'Cien estudios profundos trazando bien la palabra de verdad.',
    tipo: 'profundo',
    meta: 100,
    dibujo: 'libro',
    versiculo: v('2 Timoteo 2:15', '2ti', 2, 15, 'Procura con diligencia presentarte á Dios aprobado, como obrero que no tiene de qué avergonzarse, que traza bien la palabra de verdad.'),
    ir: { label: 'Estudiar un pasaje', href: '/juan/3' },
    publico: 'todos',
  },
  {
    id: 'escrito-1',
    familia: 'servicio',
    titulo: 'Tu primer mensaje',
    como: 'Termina un mensaje en el Taller.',
    logro: 'Preparaste tu primer mensaje para darlo a otros.',
    tipo: 'escrito',
    meta: 1,
    dibujo: 'pulpito',
    versiculo: v('1 Pedro 4:10', '1pe', 4, 10, 'Cada uno según el don que ha recibido, adminístrelo á los otros, como buenos dispensadores de las diferentes gracias de Dios.'),
    ir: { label: 'Ir al Taller', href: '/taller' },
    publico: 'todos',
  },
  {
    id: 'escrito-12',
    familia: 'servicio',
    titulo: 'Apacienta mis ovejas',
    como: 'Termina 12 mensajes en el Taller.',
    logro: 'Doce mensajes preparados para alimentar a otros.',
    tipo: 'escrito',
    meta: 12,
    dibujo: 'cayado',
    versiculo: v('Juan 21:17', 'jhn', 21, 17, 'Dícele Jesús: Apacienta mis ovejas.'),
    ir: { label: 'Ir al Taller', href: '/taller' },
    publico: 'todos',
  },
  {
    id: 'guiar-1',
    familia: 'servicio',
    titulo: 'Toalla y lebrillo',
    como: 'Guía a otros una vez: un evento, una lectura en vivo o un mensaje predicado.',
    logro: 'Serviste a otros guiándolos en la Palabra.',
    tipo: 'guiar',
    meta: 1,
    dibujo: 'toalla',
    versiculo: v('Juan 13:14', 'jhn', 13, 14, 'Pues si yo, el Señor y el Maestro, he lavado vuestros pies, vosotros también debéis lavar los pies los unos á los otros.'),
    ir: { label: 'Ir al Taller', href: '/taller' },
    publico: 'todos',
  },
  {
    id: 'guiar-25',
    familia: 'servicio',
    titulo: 'Como las estrellas',
    como: 'Guía a otros 25 veces.',
    logro: 'Veinticinco veces enseñando la Palabra a otros.',
    tipo: 'guiar',
    meta: 25,
    dibujo: 'estrella',
    versiculo: v('Daniel 12:3', 'dan', 12, 3, 'Y los entendidos resplandecerán como el resplandor del firmamento; y los que enseñan á justicia la multitud, como las estrellas á perpetua eternidad.'),
    ir: { label: 'Ir al Taller', href: '/taller' },
    publico: 'todos',
  },
  {
    id: 'racha-3',
    familia: 'devocional',
    titulo: 'Pan de cada día',
    como: 'Haz tu devocional 3 días seguidos.',
    logro: 'Tres días seguidos con tu devocional.',
    tipo: 'racha',
    meta: 3,
    dibujo: 'chispa',
    versiculo: v('Mateo 6:11', 'mat', 6, 11, 'Danos hoy nuestro pan cotidiano.'),
    ir: { label: 'Hacer el devocional de hoy', href: '/diario?hoy=1' },
    publico: 'todos',
  },
  {
    id: 'racha-7',
    familia: 'devocional',
    titulo: 'De mañana',
    como: 'Haz tu devocional 7 días seguidos.',
    logro: 'Una semana entera con tu devocional.',
    tipo: 'racha',
    meta: 7,
    dibujo: 'llama',
    versiculo: v('Salmos 5:3', 'psa', 5, 3, 'Oh Jehová, de mañana oirás mi voz; de mañana me presentaré á ti, y esperaré.'),
    ir: { label: 'Hacer el devocional de hoy', href: '/diario?hoy=1' },
    publico: 'todos',
  },
  {
    id: 'racha-21',
    familia: 'devocional',
    titulo: 'Tres semanas, como Daniel',
    como: 'Haz tu devocional 21 días seguidos.',
    logro: 'Tres semanas seguidas: ya es un hábito.',
    tipo: 'racha',
    meta: 21,
    dibujo: 'lampara',
    versiculo: v(
      'Daniel 10:12',
      'dan',
      10,
      12,
      'Daniel, no temas: porque desde el primer día que diste tu corazón á entender, y á afligirte en la presencia de tu Dios, fueron oídas tus palabras.',
    ),
    ir: { label: 'Hacer el devocional de hoy', href: '/diario?hoy=1' },
    publico: 'todos',
  },
  {
    id: 'racha-40',
    familia: 'devocional',
    titulo: 'Cuarenta días',
    como: 'Haz tu devocional 40 días seguidos.',
    logro: 'Cuarenta días seguidos alimentándote de la Palabra.',
    tipo: 'racha',
    meta: 40,
    dibujo: 'peregrino',
    versiculo: v('Mateo 4:4', 'mat', 4, 4, 'Escrito está: No con solo el pan vivirá el hombre, mas con toda palabra que sale de la boca de Dios.'),
    ir: { label: 'Hacer el devocional de hoy', href: '/diario?hoy=1' },
    publico: 'todos',
  },
  {
    id: 'racha-100',
    familia: 'devocional',
    titulo: 'Todo el día',
    como: 'Haz tu devocional 100 días seguidos.',
    logro: 'Cien días seguidos meditando en su Palabra.',
    tipo: 'racha',
    meta: 100,
    dibujo: 'libro',
    versiculo: v('Salmos 119:97', 'psa', 119, 97, '¡Cuánto amo yo tu ley! todo el día es ella mi meditación.'),
    ir: { label: 'Hacer el devocional de hoy', href: '/diario?hoy=1' },
    publico: 'todos',
  },
  {
    id: 'racha-365',
    familia: 'devocional',
    titulo: 'Coronas el año',
    como: 'Haz tu devocional 365 días seguidos.',
    logro: 'Un año entero, día tras día, con Él.',
    tipo: 'racha',
    meta: 365,
    dibujo: 'corona',
    versiculo: v('Salmos 65:11', 'psa', 65, 11, 'Tú coronas el año de tus bienes; y tus nubes destilan grosura.'),
    ir: { label: 'Hacer el devocional de hoy', href: '/diario?hoy=1' },
    publico: 'todos',
  },
  {
    id: 'racha-2555',
    familia: 'devocional',
    titulo: 'La estatura de Cristo',
    como: 'Haz tu devocional siete años seguidos (2555 días).',
    logro: 'Siete años, día tras día, creciendo hasta parecerte a Él.',
    tipo: 'racha',
    meta: 2555,
    dibujo: 'sol',
    versiculo: v(
      'Efesios 4:13',
      'eph',
      4,
      13,
      'Hasta que todos lleguemos á la unidad de la fe y del conocimiento del Hijo de Dios, á un varón perfecto, á la medida de la edad de la plenitud de Cristo.',
    ),
    ir: { label: 'Hacer el devocional de hoy', href: '/diario?hoy=1' },
    publico: 'todos',
  },
  {
    id: 'devocionales-30',
    familia: 'devocional',
    titulo: 'En lo secreto',
    como: 'Termina 30 devocionales, a tu ritmo.',
    logro: 'Treinta devocionales a solas con tu Padre.',
    tipo: 'devocional',
    meta: 30,
    dibujo: 'amen',
    versiculo: v(
      'Mateo 6:6',
      'mat',
      6,
      6,
      'Mas tú, cuando oras, éntrate en tu cámara, y cerrada tu puerta, ora á tu Padre que está en secreto; y tu Padre que ve en secreto, te recompensará en público.',
    ),
    ir: { label: 'Hacer el devocional de hoy', href: '/diario?hoy=1' },
    publico: 'todos',
  },
  {
    id: 'meta-1',
    familia: 'constancia',
    titulo: 'De día y de noche',
    como: 'Cumple la meta de 5 días en una semana.',
    logro: 'Cumpliste la meta de 5 días en una semana.',
    tipo: 'meta',
    meta: 1,
    dibujo: 'lampara',
    versiculo: v('Salmos 1:2', 'psa', 1, 2, 'Mas antes en la ley de Jehová es su voluntad: y en su ley meditará de día y de noche.'),
    ir: { label: 'Seguir leyendo', href: '/' },
    publico: 'todos',
  },
  {
    id: 'dias-30',
    familia: 'constancia',
    titulo: 'Nuevas cada mañana',
    como: 'Pasa 30 días con la Palabra, a tu ritmo.',
    logro: 'Llevas 30 días con la Palabra.',
    tipo: 'dia',
    meta: 30,
    dibujo: 'sol',
    versiculo: v('Lamentaciones 3:22-23', 'lam', 3, 22, 'Sus misericordias nunca desfallecieron. Nuevas cada mañana: grande es tu fe.'),
    ir: { label: 'Seguir leyendo', href: '/' },
    publico: 'todos',
  },
];

// El sello del Círculo de sembradores: se gana con el primer aporte y se queda aunque el aporte termine.
// Solo donde se puede sembrar (no en iPhone por ahora).
const SELLO_SEMBRADOR: Sello = {
  id: 'circulo-sembradores',
  familia: 'servicio',
  titulo: 'Círculo de sembradores',
  como: 'Siembra en Zarza, una vez o cada mes.',
  logro: 'Sembraste para que la lámpara siga encendida para otros.',
  tipo: 'sembrar',
  meta: 1,
  dibujo: 'gavilla',
  versiculo: v('2 Corintios 9:7', '2co', 9, 7, 'Cada uno dé como propuso en su corazón: no con tristeza, ó por necesidad; porque Dios ama el dador alegre.'),
  ir: { label: 'Ir a Sembrar en Zarza', href: '/sostener' },
  publico: 'todos',
};

let catalogo = [...CATALOGO, ...(HAY_SOSTENER ? [SELLO_SEMBRADOR] : [])];
let familias = [...FAMILIAS_BASE];
const catalogoListeners = new Set<() => void>();

/** Las familias en que se agrupan los sellos en la página, en orden. */
export const getFamilias = () => familias;

/**
 * Suma sellos al catálogo (por ejemplo, los del Modo jóvenes), y si hace falta familias nuevas para agruparlos.
 * Un id repetido reemplaza al anterior.
 */
export function definirSellos(nuevos: Sello[], nuevasFamilias: FamiliaDef[] = []) {
  const ids = new Set(nuevos.map((s) => s.id));
  catalogo = [...catalogo.filter((s) => !ids.has(s.id)), ...nuevos];
  const fids = new Set(nuevasFamilias.map((f) => f.id));
  familias = [...familias.filter((f) => !fids.has(f.id)), ...nuevasFamilias];
  catalogoListeners.forEach((l) => l());
  revisar();
}

/** Los sellos que ve cada público: los de todos y, si hay modo, los suyos. */
export const sellosPara = (publico: Publico = 'todos') => catalogo.filter((s) => s.publico === 'todos' || s.publico === publico);

export const selloPorId = (id: string) => catalogo.find((s) => s.id === id);

// ——— Estado ———

type Ganado = { fecha: string; visto: boolean };
export type Estado = {
  /** «tipo:id» → día de la primera vez («AAAA-MM-DD»). */
  huellas: Record<string, string>;
  ganados: Record<string, Ganado>;
  /** Ya se revisó lo que había antes de los sellos (eso no se celebra uno por uno). */
  iniciado: boolean;
};

const KEY = 'sellos';
let state: Estado = { huellas: {}, ganados: {}, iniciado: false };
let loaded: Promise<void> | null = null;
const listeners = new Set<() => void>();

function load() {
  loaded ??= AsyncStorage.getItem(KEY)
    .then((raw) => {
      if (raw) state = { ...state, ...JSON.parse(raw) };
    })
    .catch(() => {})
    .then(() => listeners.forEach((l) => l()));
  return loaded;
}

function write(next: Estado) {
  state = next;
  AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
  listeners.forEach((l) => l());
}

const hoy = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Cuántas huellas hay de un tipo. */
export function cuenta(s: Pick<Estado, 'huellas'>, tipo: Tipo) {
  const pre = `${tipo}:`;
  let n = 0;
  for (const k in s.huellas) if (k.startsWith(pre)) n++;
  return n;
}

/** Los sellos que ya se cumplen y aún no estaban ganados. */
export function nuevosGanados(s: Estado, lista: Sello[] = catalogo): Sello[] {
  return lista.filter((sello) => !s.ganados[sello.id] && cuenta(s, sello.tipo) >= sello.meta);
}

function revisar(next: Estado = state) {
  const nuevos = nuevosGanados(next);
  if (!nuevos.length) return next === state ? undefined : write(next);
  const fecha = hoy();
  const ganados = { ...next.ganados };
  // Lo que ya se había hecho antes de los sellos se gana sin fiesta: se ve en la página, pero no salta encima
  for (const s of nuevos) ganados[s.id] = { fecha, visto: !next.iniciado };
  write({ ...next, ganados });
}

/**
 * Deja una huella. La primera vez de cada cosa cuenta; repetirla no suma. Las de estudio marcan además el día
 * en «Tu semana»: explorar una palabra o un lugar también es un día con la Palabra.
 */
export async function huella(tipo: Tipo, id: string) {
  await load();
  if (DE_ESTUDIO.includes(tipo)) markStudyDay();
  const k = `${tipo}:${id.toLowerCase()}`;
  if (state.huellas[k]) return;
  revisar({ ...state, huellas: { ...state.huellas, [k]: hoy() } });
  cambio();
}

/** Una palabra hebrea o griega: «G0026», «G26» y «g26a» cuentan como la misma. */
export function huellaPalabra(strong: string | null | undefined) {
  const m = /^([GH])0*(\d{1,4})/i.exec(strong?.trim() ?? '');
  if (m) return huella('palabra', `${m[1]}${m[2]}`);
}

/** Un lugar, por su nombre: el mapa y las fichas usan ids distintos, pero «Antioquía» es la misma en los dos. */
export function huellaLugar(nombre: string) {
  const clave = nombre
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  if (clave) return huella('lugar', clave);
}

/**
 * Huellas que salen de lo que la app ya guarda (días leídos, oraciones respondidas, semanas del sermón): se
 * suman todas de una vez. La primera vez marca el inicio, así lo de antes no se celebra uno por uno.
 */
export async function huellasDe(tipo: Tipo, ids: string[]) {
  await load();
  const faltan = ids.filter((id) => !state.huellas[`${tipo}:${id.toLowerCase()}`]);
  if (!faltan.length) return;
  const huellas = { ...state.huellas };
  for (const id of faltan) huellas[`${tipo}:${id.toLowerCase()}`] = hoy();
  revisar({ ...state, huellas });
  cambio();
}

/** Lunes («AAAA-MM-DD») de cada semana en que se cumplió la meta de días. */
export function semanasConMeta(days: string[], meta = 5) {
  const porSemana = new Map<string, number>();
  for (const d of new Set(days)) {
    const [y, m, dd] = d.split('-').map(Number);
    const fecha = new Date(y, m - 1, dd);
    fecha.setDate(fecha.getDate() - ((fecha.getDay() + 6) % 7));
    const lunes = `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;
    porSemana.set(lunes, (porSemana.get(lunes) ?? 0) + 1);
  }
  return [...porSemana].filter(([, n]) => n >= meta).map(([lunes]) => lunes);
}

/** Ya pasó la revisión de lo que había antes: desde ahora cada sello nuevo se celebra. */
export async function iniciar() {
  await load();
  if (!state.iniciado) write({ ...state, iniciado: true });
}

/** El siguiente sello por celebrar, si hay. */
export const porCelebrar = (s: Estado = state) =>
  catalogo.find((sello) => s.ganados[sello.id] && !s.ganados[sello.id].visto) ?? null;

export async function celebrado(id: string) {
  await load();
  const g = state.ganados[id];
  if (g && !g.visto) write({ ...state, ganados: { ...state.ganados, [id]: { ...g, visto: true } } });
}

/** Avance de un sello: cuántas huellas lleva de las que pide. */
export function avance(s: Estado, sello: Sello) {
  const n = Math.min(cuenta(s, sello.tipo), sello.meta);
  return { n, meta: sello.meta, ganado: s.ganados[sello.id] ?? null, parte: n / sello.meta };
}

/** El sello aún sin ganar que está más cerca, para animar sin presionar. */
export function siguienteSello(s: Estado, lista: Sello[]) {
  return (
    lista
      .filter((sello) => !s.ganados[sello.id] && !sello.sinCuenta)
      .map((sello) => ({ sello, ...avance(s, sello) }))
      .filter((a) => a.n > 0)
      .sort((a, b) => b.parte - a.parte)[0] ?? null
  );
}

/** Los ganados, del más reciente al más antiguo. */
export const ganadosRecientes = (s: Estado, lista: Sello[]) =>
  lista.filter((sello) => s.ganados[sello.id]).sort((a, b) => s.ganados[b.id].fecha.localeCompare(s.ganados[a.id].fecha));

export function useSellos() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const l = () => setTick((t) => t + 1);
    listeners.add(l);
    catalogoListeners.add(l);
    load();
    return () => {
      listeners.delete(l);
      catalogoListeners.delete(l);
    };
  }, []);
  return state;
}

// En la cuenta va una huella por entrada («h.palabra:g26») y un sello ganado por entrada («g.bereano»).
export function partirSellos(s: Estado): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, fecha] of Object.entries(s.huellas)) out[`h.${k}`] = fecha;
  for (const [id, g] of Object.entries(s.ganados)) out[`g.${id}`] = g.fecha;
  return out;
}

/** Un sello que llega de otro dispositivo ya se celebró allá. */
export function unirSellos(entradas: Record<string, unknown>, antes: Estado): Estado {
  const huellas: Record<string, string> = {};
  const ganados: Record<string, Ganado> = {};
  for (const [k, valor] of Object.entries(entradas)) {
    if (typeof valor !== 'string') continue;
    if (k.startsWith('h.')) huellas[k.slice(2)] = valor;
    else if (k.startsWith('g.')) {
      const id = k.slice(2);
      ganados[id] = { fecha: valor, visto: antes.ganados[id]?.visto ?? true };
    }
  }
  return { huellas, ganados, iniciado: antes.iniciado || Object.keys(huellas).length > 0 };
}

registrar<Estado>({
  nombre: 'sellos',
  leer: () => load().then(() => state),
  escribir: (s) => {
    write(s);
    revisar();
  },
  partir: partirSellos,
  unir: unirSellos,
});
