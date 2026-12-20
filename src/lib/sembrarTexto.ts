// Cuándo Zarza invita a sembrar, sin presión (investigación del 2026-10-30, paquete B que eligió Mike):
// una tarjeta suave en Hoy después de un buen momento. Desde el 2026-12-19 (Mike eligió «1+2+3+6 y Hoy cada mes»):
// desde la primera semana y como mucho una vez al mes, y además al terminar un pódcast. Nunca a quien ya aporta,
// nunca con «Lectura tranquila», nunca a quien llegó hace poco y nunca si el mes ya está cubierto
// (la «regla de Éxodo 36»: cuando hay lo suficiente, se deja de pedir).

export type Momento = 'plan' | 'aniversario' | 'diciembre' | 'lectura';

export type Invitacion = { momento: Momento; titulo: string; texto: string };

export type Recuerdo = {
  /** El primer día que esta persona abrió Hoy (desde que existe esta tarjeta). */
  desde?: string;
  /** El último día que vio la invitación y la respondió («Quiero sembrar» o «Ahora no»). */
  respondida?: string;
  /** Volvió de Stripe a la pantalla de gracias en este dispositivo. */
  aporta?: boolean;
  /** El último día que vio la invitación al terminar un pódcast. */
  podcast?: string;
};

export type Contexto = Recuerdo & {
  /** Hoy, «2026-12-04». */
  hoy: string;
  /** Hay forma de aportar en esta plataforma (solo en la web, hasta que Zarza sea una organización). */
  abierto: boolean;
  tranquila: boolean;
  /** La comunidad ya cubrió el gasto de este mes. */
  mesCubierto: boolean;
  /** Planes terminados: su título y la fecha en que se terminaron. */
  terminados: { title: string; finished: string }[];
  chaptersRead: number;
};

/** Días entre dos fechas «AAAA-MM-DD». */
export const diasEntre = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

/** No se invita a quien llegó hace menos de una semana. */
export const DIAS_DE_GRACIA = 7;
/** Entre una invitación respondida y la siguiente (en Hoy, y aparte la del pódcast). */
export const DIAS_ENTRE_INVITACIONES = 30;
/** Capítulos leídos para que la primera semana ya cuente como buen momento. */
const CAPITULOS_PARA_INVITAR = 3;
/** Un plan terminado cuenta como buen momento durante una semana. */
const DIAS_DEL_PLAN = 7;

const CIERRE = 'La sostienen personas que la usan, como tú. Si algún día quieres ser parte, aquí está. Y si no, sigue leyendo: es tuya igual.';

/** La invitación que toca hoy, o null si no toca. */
export function invitacionDeHoy(c: Contexto): Invitacion | null {
  if (!c.abierto || c.aporta || c.tranquila || c.mesCubierto || !c.desde) return null;
  if (diasEntre(c.desde, c.hoy) < DIAS_DE_GRACIA) return null;
  if (c.respondida && diasEntre(c.respondida, c.hoy) < DIAS_ENTRE_INVITACIONES) return null;

  const plan = c.terminados
    .filter((p) => {
      const d = diasEntre(p.finished, c.hoy);
      return d >= 0 && d < DIAS_DEL_PLAN;
    })
    .sort((a, b) => b.finished.localeCompare(a.finished))[0];
  if (plan) {
    return {
      momento: 'plan',
      titulo: `Terminaste «${plan.title}»`,
      texto: `Zarza existe para momentos así, sin anuncios y sin cobrar. ${CIERRE}`,
    };
  }
  if (diasEntre(c.desde, c.hoy) >= 365) {
    return {
      momento: 'aniversario',
      titulo: 'Ya llevas un año con Zarza',
      texto: `Gracias por leer con nosotros. Zarza sigue sin anuncios y sin cobrar. ${CIERRE}`,
    };
  }
  if (c.hoy.slice(5, 7) === '12' && c.chaptersRead >= CAPITULOS_PARA_INVITAR) {
    return {
      momento: 'diciembre',
      titulo: 'Cerrando el año con la Palabra',
      texto: `Ya leíste ${c.chaptersRead} capítulos en Zarza, sin anuncios y sin cobrar. ${CIERRE}`,
    };
  }
  if (c.chaptersRead >= CAPITULOS_PARA_INVITAR) {
    return {
      momento: 'lectura',
      titulo: `Ya leíste ${c.chaptersRead} capítulos en Zarza`,
      texto: `Sin anuncios y sin cobrar. ${CIERRE}`,
    };
  }
  return null;
}

/**
 * Al terminar un pódcast (reciprocidad: acaba de recibir algo que costó): una vez al mes como mucho, con las mismas
 * reglas que la tarjeta de Hoy pero sin esperar la primera semana.
 */
export function invitacionPodcast(c: Pick<Contexto, 'hoy' | 'abierto' | 'aporta' | 'tranquila' | 'mesCubierto' | 'podcast'>) {
  if (!c.abierto || c.aporta || c.tranquila || c.mesCubierto) return false;
  // El mismo día en que se vio sigue valiendo (al marcarla vista no se esconde mientras se lee).
  return !c.podcast || c.podcast === c.hoy || diasEntre(c.podcast, c.hoy) >= DIAS_ENTRE_INVITACIONES;
}

/** Lo que siembra cada aporte al mes, con lo que hace posible para alguien más (impacto concreto). */
export const SIEMBRAS = [
  { monto: 1, titulo: 'Siembra 2 pódcasts', detalle: 'Dos conversaciones de Ana y Tomás sobre un capítulo, para quien las escuche después.' },
  { monto: 3, titulo: 'Siembra un dramatizado', detalle: 'Un capítulo contado con voces, música y sonidos.' },
  { monto: 5, titulo: 'Siembra un mes de preguntas', detalle: 'Que alguien le pregunte a la Biblia todo un mes sin pagar nada.' },
] as const;

/**
 * Lo que siembra cada aporte, para que se pueda imaginar (impacto concreto). Estimado con lo que cuestan hoy las voces
 * (un pódcast ≈ 0,40 USD) y la IA; si cambian mucho, se ajusta aquí.
 */
export function queSiembra(monto: number) {
  if (monto <= 1) return 'Siembra 2 pódcasts';
  if (monto <= 3) return 'Siembra un dramatizado';
  return 'Siembra un mes de preguntas';
}
