/**
 * Qué botón se toca dentro de cada pantalla, sin saber quién (Mike, 2026-12-15: «saber si reacomodar funciones,
 * quitar algunas»). Las pantallas ya se cuentan solas (pantalla:<nombre>); esto cuenta los botones de adentro.
 * Puro (sin React Native): lo valida también el servidor (src/lib/usoClaves.ts → api/_uso.ts).
 * Clave: `toque:<zona>:<boton>`, una vez al día por teléfono (src/lib/medir.ts).
 */
export const TOQUES = {
  /** La barra del capítulo en el lector y sus hojas «Escuchar» y «Más». */
  capitulo: [
    'estudiar', 'escuchar', 'mas', 'dramatizado', 'completa', 'lectura', 'podcast', 'interlineal', 'original',
    'recorrido', 'conexiones', 'mapa', 'tarjetas', 'leyendo-contigo', 'avisos-si', 'avisos-no',
  ],
  /** El panel que sale al tocar un versículo. */
  versiculo: [
    'estudiar', 'original', 'versiones', 'referencias', 'promesa', 'comentario', 'nota', 'compartir', 'copiar', 'orar',
    'memorizar', 'preparar', 'resaltar', 'varios', 'devocional', 'atencion', 'atencion-burbuja', 'atencion-guardar', 'atencion-dictar',
  ],
  /** Lo que se toca en Hoy. */
  hoy: [
    'buscar', 'dictar', 'devocional', 'versiculo', 'compartir', 'seguir-leyendo', 'para-ti', 'semana', 'plan', 'repaso',
    'sellos', 'palabra', 'acceso', 'notificaciones', 'perfil', 'comunidad', 'responder-zarza', 'ocultar-comunidad', 'reto', 'reto-retar',
    'mi-ano', 'orando', 'orar-minuto', 'dios-respondio', 'propositos', 'plan-hoy', 'navidad-leer', 'navidad-escuchar', 'navidad-cerrar', 'anio-nuevo-plan', 'anio-nuevo-propositos', 'anio-nuevo-cerrar',
  ],
  /**
   * Seguir los planes (Mike, 2026-12-20: «que los terminen»): días del plan leídos, quién retoma tras 3 días o más,
   * «Seguir desde hoy» en un reto atrasado, cuándo dijo que leería y si pidió el aviso a esa hora.
   */
  plan: ['leyo-dia', 'retomo', 'seguir-desde-hoy', 'ponerme-al-dia', 'momento', 'avisame', 'aviso-hora', 'reto-dia', 'reto-dia-ver'],
  /** «Encomienda tu año» (/propositos): si escriben, si tocan comienzos, si lo entregan y si vuelven a decir cómo va. */
  propositos: ['gracias', 'agregar', 'entregar', 'estado'],
  /** Cómo se busca: una cita, la búsqueda rápida, con IA o una pregunta; si se toca un resultado o no salió nada. */
  buscar: ['cita', 'rapida', 'ia', 'pregunta', 'resultado', 'voz', 'sin-resultados'],
  /** El estudio con IA: con qué enfoque se abre y si después se pregunta algo más. */
  estudio: ['profundo', 'devocional', 'palabra', 'pregunta', 'fuente', 'repaso-ver', 'repaso-bien', 'repaso-costo'],
  /** Abrir la app tocando un aviso (push, racha o despertador). */
  aviso: ['abrir', 'racha', 'despertador', 'dato', 'vuelta', 'podcast', 'palabra', 'plan'],
  /** La bienvenida del primer día: dónde se queda la gente. */
  bienvenida: ['ver', 'meta', 'letra', 'saltar', 'terminar'],
  /**
   * El Taller, paso a paso (Mike, 2026-12-17: «ver qué los detiene»): por dónde entra la gente, hasta qué paso llega
   * y si escribe algo. «p-» es «Preparar un mensaje» con la IA, que solo guarda un mensaje al final del borrador.
   */
  taller: [
    'preparar', 'maqueta', 'nuevo-reflexion', 'nuevo-encuentro', 'nuevo-sermon', 'abrir',
    'paso-pasaje', 'paso-idea', 'paso-bosquejo', 'paso-revisar', 'paso-documento', 'paso-compartir',
    'pasaje', 'escribio', 'ia', 'terminar',
    // Arranque nuevo (2026-12-28): con qué pasaje empezó, si se fue a la IA sin pasaje y la ayuda de la idea central.
    'elegir-sugerido', 'elegir-buscado', 'comenzar-preparar', 'idea-ayuda',
    // La hoja libre (2026-12-28): cómo empieza y qué usa mientras escribe.
    'empezar-blanco', 'empezar-ia', 'empezar-sermon', 'empezar-encuentro', 'empezar-pasaje', 'llevar-hoja',
    'hoja-punto', 'hoja-versiculo', 'hoja-nota', 'hoja-traer', 'hoja-pregunta', 'hoja-insertar', 'hoja-copiar', 'hoja-bosquejo',
    'p-contar', 'p-investigar', 'p-investigado', 'p-direccion', 'p-escribir', 'p-borrador', 'p-guardar', 'p-error',
  ],
} as const;

export type Zona = keyof typeof TOQUES;
export type Boton<Z extends Zona> = (typeof TOQUES)[Z][number];

const SETS = Object.fromEntries(Object.entries(TOQUES).map(([z, b]) => [z, new Set<string>(b)])) as Record<string, Set<string>>;

/** Si es una clave de toque bien formada (la usa claveDeUsoValida). */
export function claveToqueValida(clave: string): boolean {
  const [tipo, zona, boton, ...resto] = clave.split(':');
  return tipo === 'toque' && !resto.length && !!boton && !!SETS[zona]?.has(boton);
}
