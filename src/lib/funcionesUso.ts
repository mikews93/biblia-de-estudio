// /cuidar → Uso: qué pantallas, funciones y botones se usan y cuáles no (api/_uso.ts usoPorClave), para decidir qué
// reacomodar, esconder o quitar (Mike, 2026-12-15). Los números son «personas al día»: cada teléfono cuenta cada
// clave una vez al día, sin saber quién, y sin quienes cuidan Zarza.

import { api } from './comunidad';
import { catalogo } from './todo';
import { TOQUES, type Zona } from './toquesClaves';
import { ACCIONES, PANTALLAS } from './usoClaves';

export type FilaClave = { clave: string; n: number; antes: number };
export type UsoClaves = { dias: number; desde: string | null; filas: FilaClave[] };
export const usoPorClave = (dias: 7 | 30) => api<UsoClaves>('cuidarFunciones', { dias });

export type Fila = { clave: string; label: string; n: number; antes: number };
export type Seccion = { id: string; titulo: string; detalle: string; filas: Fila[]; total: number };

export const NOMBRE_ZONA: Record<Zona, { titulo: string; detalle: string }> = {
  capitulo: { titulo: 'Barra del capítulo', detalle: 'Los botones de arriba del lector y sus hojas «Escuchar» y «Más».' },
  versiculo: { titulo: 'Panel del versículo', detalle: 'Lo que se toca después de elegir un versículo.' },
  hoy: { titulo: 'Hoy', detalle: 'Qué tarjeta o botón de Hoy se toca.' },
  buscar: { titulo: 'Buscar', detalle: 'Cómo busca la gente y si toca algún resultado.' },
  estudio: { titulo: 'Estudio con IA', detalle: 'Con qué enfoque se abre y si después se pregunta algo más.' },
  aviso: { titulo: 'Avisos', detalle: 'Cuántos abren Zarza tocando una notificación.' },
  bienvenida: { titulo: 'Bienvenida', detalle: 'Hasta qué paso llega la gente el primer día.' },
  propositos: { titulo: 'Propósitos del año', detalle: 'Si escriben gratitud y propósitos, si los entregan en oración y si vuelven a decir cómo van.' },
  plan: { titulo: 'Planes', detalle: 'Si la gente sigue sus planes: días leídos, quién retoma, «Seguir desde hoy» y el aviso a su hora.' },
  taller: { titulo: 'Taller', detalle: 'Por dónde entra la gente, hasta qué paso llega y si escribe o termina.' },
};

export const NOMBRE_BOTON: Record<string, string> = {
  'plan:leyo-dia': 'Leyó un día de su plan',
  'plan:retomo': 'Retomó su plan tras 3 días o más',
  'plan:seguir-desde-hoy': 'Seguir desde hoy (reto atrasado)',
  'plan:ponerme-al-dia': 'Ponerme al día (reto atrasado)',
  'plan:momento': 'Eligió cuándo leer',
  'plan:avisame': 'Activó el aviso a esa hora',
  'plan:aviso-hora': 'Pasó su aviso a esa hora',
  'hoy:plan-hoy': 'Lectura del día de su plan (fila principal)',
  'hoy:navidad-leer': 'Navidad: Leer Lucas 2',
  'hoy:navidad-escuchar': 'Navidad: escuchar Lucas 2',
  'hoy:navidad-cerrar': 'Navidad: cerró la tarjeta',
  'hoy:anio-nuevo-plan': 'Año Nuevo: la Biblia en un año',
  'hoy:anio-nuevo-propositos': 'Año Nuevo: propósitos',
  'hoy:anio-nuevo-cerrar': 'Año Nuevo: cerró la tarjeta',
  'aviso:plan': 'Abrió el aviso de su plan',
  'hoy:propositos': 'Encomienda tu año / ¿Cómo vas?',
  'propositos:gracias': 'Tocó un motivo de gratitud',
  'propositos:agregar': 'Añadió un propósito',
  'propositos:entregar': 'Amén, lo encomiendo',
  'propositos:estado': 'Dijo cómo va un propósito',
  'capitulo:estudiar': 'Estudiar con IA',
  'capitulo:escuchar': 'Escuchar (abre la hoja)',
  'capitulo:mas': 'Más (abre la hoja)',
  'capitulo:dramatizado': 'Dramatizado',
  'capitulo:completa': 'Escucha completa',
  'capitulo:lectura': 'Lectura en voz alta',
  'capitulo:podcast': 'Pódcast',
  'capitulo:interlineal': 'Interlineal',
  'capitulo:original': 'Oír en hebreo o griego',
  'capitulo:recorrido': 'Recorrido o mapa',
  'capitulo:conexiones': 'Conexiones',
  'capitulo:mapa': 'Mapa mental',
  'capitulo:tarjetas': 'Tarjetas',
  'capitulo:avisos-si': 'Activó los avisos al terminar',
  'capitulo:avisos-no': '«Ahora no» a los avisos',
  'versiculo:estudiar': 'Estudiar',
  'versiculo:original': 'Original',
  'versiculo:versiones': 'Versiones',
  'versiculo:referencias': 'Referencias',
  'versiculo:promesa': 'Promesa',
  'versiculo:comentario': 'Comentario',
  'versiculo:nota': 'Nota',
  'versiculo:compartir': 'Compartir',
  'versiculo:copiar': 'Copiar',
  'versiculo:orar': 'Orar',
  'versiculo:memorizar': 'Memorizar',
  'versiculo:preparar': 'Preparar',
  'versiculo:resaltar': 'Resaltar',
  'versiculo:varios': 'Elegir varios versículos',
  'hoy:buscar': 'Buscador',
  'hoy:dictar': 'Dictar la búsqueda',
  'hoy:devocional': 'Devocional de hoy',
  'hoy:versiculo': 'Abrir el versículo del día',
  'hoy:compartir': 'Compartir el versículo del día',
  'hoy:seguir-leyendo': 'Seguir leyendo',
  'hoy:para-ti': 'Para ti',
  'hoy:semana': 'Semana (tarjeta)',
  'hoy:plan': 'Plan de lectura (tarjeta)',
  'hoy:repaso': 'Repaso de hoy',
  'hoy:sellos': 'Sellos',
  'hoy:palabra': 'Palabra de la semana',
  'hoy:acceso': 'Accesos',
  'hoy:notificaciones': 'Campana de avisos',
  'hoy:perfil': 'Perfil',
  'buscar:cita': 'Una cita (Juan 3:16)',
  'buscar:rapida': 'Búsqueda rápida',
  'buscar:ia': 'Búsqueda con IA',
  'buscar:pregunta': 'Una pregunta',
  'buscar:resultado': 'Tocó un resultado',
  'buscar:voz': 'Dictó',
  'buscar:sin-resultados': 'No salió nada',
  'estudio:profundo': 'Estudio profundo',
  'estudio:devocional': 'Devocional',
  'estudio:palabra': '¿Por qué esta palabra?',
  'estudio:pregunta': 'Hizo una pregunta',
  'estudio:fuente': 'Abrió una cita o fuente',
  'aviso:abrir': 'Aviso (push)',
  'aviso:racha': 'Aviso de la racha',
  'aviso:despertador': 'Despertador',
  'aviso:dato': 'Aviso del dato del día',
  'aviso:vuelta': 'Aviso a quien se alejó',
  'aviso:podcast': 'Aviso del pódcast',
  'aviso:palabra': 'Aviso de una palabra original',
  'bienvenida:ver': 'La vio',
  'bienvenida:meta': 'Llegó a «¿Qué buscas?»',
  'bienvenida:letra': 'Llegó a la letra',
  'bienvenida:saltar': 'La saltó',
  'bienvenida:terminar': 'La terminó',
  'taller:preparar': 'Abrió «Preparar un mensaje» (IA)',
  'taller:maqueta': 'Abrió «Solo la maqueta»',
  'taller:nuevo-reflexion': 'Empezó una reflexión',
  'taller:nuevo-encuentro': 'Empezó un encuentro de grupo',
  'taller:nuevo-sermon': 'Empezó un sermón',
  'taller:abrir': 'Abrió un mensaje guardado',
  'taller:paso-pasaje': 'Paso 1: Pasaje',
  'taller:paso-idea': 'Paso 2: Idea central',
  'taller:paso-bosquejo': 'Paso 3: Bosquejo',
  'taller:paso-revisar': 'Paso 4: Revisar',
  'taller:paso-documento': 'Paso 5: Documento',
  'taller:paso-compartir': 'Paso 6: Presentar',
  'taller:pasaje': 'Eligió un pasaje',
  'taller:escribio': 'Escribió algo',
  'taller:ia': 'Pidió ayuda a la IA',
  'taller:terminar': 'Lo dio por terminado',
  'taller:elegir-sugerido': 'Empezó con un pasaje sugerido',
  'taller:elegir-buscado': 'Empezó con un pasaje que buscó',
  'taller:comenzar-preparar': 'Sin pasaje, se fue a «Preparar un mensaje»',
  'taller:idea-ayuda': 'Pidió ayuda a la IA para la idea central',
  'taller:empezar-blanco': 'Hoja: empezó en blanco',
  'taller:empezar-ia': 'Hoja: empezó con la IA',
  'taller:empezar-sermon': 'Hoja: empezó un sermón',
  'taller:empezar-encuentro': 'Hoja: empezó un encuentro',
  'taller:empezar-pasaje': 'Hoja: empezó desde un pasaje',
  'taller:llevar-hoja': 'Llevó un versículo a una hoja',
  'taller:hoja-punto': 'Hoja: agregó un punto',
  'taller:hoja-versiculo': 'Hoja: trajo un versículo',
  'taller:hoja-nota': 'Hoja: escribió una nota',
  'taller:hoja-traer': 'Hoja: abrió «Traer»',
  'taller:hoja-pregunta': 'Hoja: le preguntó a la IA',
  'taller:hoja-insertar': 'Hoja: insertó lo que dijo la IA',
  'taller:hoja-copiar': 'Hoja: copió lo que dijo la IA',
  'taller:hoja-bosquejo': 'Hoja: abrió el bosquejo',
  'taller:p-contar': 'Preparar: escribió o dictó qué quiere tratar',
  'taller:p-investigar': 'Preparar: pidió investigar',
  'taller:p-investigado': 'Preparar: le llegó la investigación',
  'taller:p-direccion': 'Preparar: pasó a elegir enfoque',
  'taller:p-escribir': 'Preparar: pidió el borrador',
  'taller:p-borrador': 'Preparar: le llegó el borrador',
  'taller:p-guardar': 'Preparar: guardó el borrador',
  'taller:p-error': 'Preparar: la IA falló',
};

const ACCION: Record<string, string> = {
  'leer-capitulo': 'Leer un capítulo',
  'escuchar-lectura': 'Escuchar la lectura',
  'escuchar-dramatizado': 'Escuchar el dramatizado',
  'escuchar-podcast': 'Escuchar el pódcast',
  'escuchar-original': 'Escuchar en el idioma original',
  'compartir-imagen': 'Compartir imagen',
  'invitar-app-ver': 'Vio «Llévate la app»',
  'invitar-app-abrir': 'Abrió «Llévate la app»',
  'invitar-app-cerrar': 'Cerró «Llévate la app»',
  'devocional-abrir': 'Abrió el devocional',
  'devocional-lee': 'Devocional: pasó a Lee (2 de 5)',
  'devocional-medita': 'Devocional: pasó a Medita (3 de 5)',
  'devocional-vive': 'Devocional: pasó a Vive (4 de 5)',
  'devocional-ora': 'Devocional: pasó a Ora (5 de 5)',
  'devocional-ia-fallo': 'Devocional: la IA falló al meditar',
  'devocional-sin-cuenta': 'Devocional: pidió cuenta (pasaje sin preparar)',
  'devocional-sin-red': 'Devocional: sin conexión al meditar',
  'devocional-tope': 'Devocional: llegó al tope del día',
  'devocional-terminar': 'Terminó el devocional',
};

/** Pantallas que no son funciones para la gente (o que solo ven quienes cuidan): no se listan. */
const SIN_LISTAR = new Set(['cuidar', 'i', 'amigo', 'gracias', 'recuperar', 'unirse', 'vuelta', 'evento', 'ficha', 'e']);

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).replace(/-/g, ' ');

/** Las filas de la base en secciones, con todo lo que existe aunque nadie lo haya usado (n = 0). */
export function secciones(data: UsoClaves): Seccion[] {
  const por = new Map(data.filas.map((f) => [f.clave, f]));
  const fila = (clave: string, label: string): Fila => ({ clave, label, n: por.get(clave)?.n ?? 0, antes: por.get(clave)?.antes ?? 0 });
  const orden = (filas: Fila[]) => filas.sort((a, b) => b.n - a.n || b.antes - a.antes || a.label.localeCompare(b.label, 'es'));
  const funciones = catalogo({ book: 'x', chapter: 1 }).flatMap((g) => g.funciones);
  const titulo = new Map(funciones.map((f) => [f.id, f.titulo]));
  const out: Seccion[] = [];
  const add = (id: string, t: string, detalle: string, filas: Fila[]) =>
    out.push({ id, titulo: t, detalle, filas: orden(filas), total: filas.reduce((s, f) => s + f.n, 0) });

  add(
    'funciones',
    'Funciones de Zarza',
    'Las de «Todo en Zarza», al abrirlas desde cualquier lado, más leer y escuchar.',
    [...funciones.map((f) => fila(`funcion:${f.id}`, f.titulo)), ...ACCIONES.map((a) => fila(`funcion:${a}`, ACCION[a] ?? capital(a)))],
  );
  for (const zona of Object.keys(TOQUES) as Zona[]) {
    add(
      `toque-${zona}`,
      NOMBRE_ZONA[zona].titulo,
      NOMBRE_ZONA[zona].detalle,
      TOQUES[zona].map((b) => fila(`toque:${zona}:${b}`, NOMBRE_BOTON[`${zona}:${b}`] ?? capital(b))),
    );
  }
  add(
    'pantallas',
    'Pantallas',
    'Cada pantalla abierta, venga de donde venga.',
    PANTALLAS.filter((p) => !SIN_LISTAR.has(p)).map((p) => fila(`pantalla:${p}`, titulo.get(p) ?? capital(p))),
  );
  return out;
}

/** Lo que no es una función que se pueda quitar (el aviso de instalar se cuenta para otra cosa). */
const NO_SE_QUITA = new Set(['funcion:invitar-app-ver', 'funcion:invitar-app-abrir', 'funcion:invitar-app-cerrar', 'funcion:acerca', 'funcion:privacidad', 'funcion:cuenta', 'funcion:reportar']);

/**
 * Lo que nadie usó en el período, por sección, solo de secciones que ya tienen datos (si todo está en 0, aún no se
 * cuenta). Sin pantallas: repetirían las funciones. Sin la bienvenida ni los avisos: ahí un 0 no es algo que quitar.
 */
export function sinUso(secs: Seccion[]) {
  return secs
    .filter((s) => s.total > 0 && !['pantallas', 'toque-bienvenida', 'toque-aviso'].includes(s.id))
    .map((s) => ({ seccion: s.titulo, filas: s.filas.filter((f) => f.n === 0 && f.antes === 0 && !NO_SE_QUITA.has(f.clave)) }))
    .filter((g) => g.filas.length);
}
