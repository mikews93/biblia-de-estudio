// Propósitos y oraciones para el año nuevo (Mike, 2026-12-18): lo que la persona le encomienda a Dios para el año
// que viene, por áreas, con un versículo cada una. Puro (sin React Native) para probarlo con Vitest.
//
// No es un «mapa de sueños» (visualizar, decretar y declarar): se encomienda (Prov 16:3) y se dice «si el Señor
// quisiere» (Stg 4:15). Por eso la pantalla empieza mirando atrás con gratitud y termina con una oración de entrega.

export type Area = 'dios' | 'familia' | 'iglesia' | 'trabajo' | 'caracter' | 'otros';

/** Cómo va un propósito: lo marca la persona al revisarlo cada mes. */
export type Estado = 'bien' | 'cuesta' | 'respondio' | 'suelto';

export type Proposito = {
  id: string;
  /** El año para el que se encomendó (2027). */
  ano: number;
  area: Area;
  texto: string;
  created: number;
  /** Las veces que la persona dijo cómo iba, de la más vieja a la más nueva. */
  estados: { fecha: number; estado: Estado }[];
  /** Si es una persona por quien orar, su petición en el diario de oración (src/lib/oraciones.ts). */
  oracion?: string;
};

/** Lo del año entero: la gratitud por el que se va y cuándo lo entregó en oración. */
export type Encomienda = { ano: number; gracias?: string; entregado?: number };

export type AreaInfo = {
  id: Area;
  nombre: string;
  /** La pregunta que abre el área, en segunda persona. */
  pregunta: string;
  /** Comienzos que se tocan en lugar de escribir; los «…» se completan. */
  comienzos: string[];
  /** El versículo del área: [libro, capítulo, versículo, «Mateo 6:33»]. */
  versiculo: [string, number, number, string];
};

export const AREAS: AreaInfo[] = [
  {
    id: 'dios',
    nombre: 'Con Dios',
    pregunta: '¿Cómo quieres buscar a Dios este año?',
    comienzos: ['Leer toda la Biblia', 'Orar cada mañana', 'Memorizar un versículo por semana', 'Ayunar una vez al mes', 'Leer el Nuevo Testamento'],
    versiculo: ['mat', 6, 33, 'Mateo 6:33'],
  },
  {
    id: 'familia',
    nombre: 'Mi familia',
    pregunta: '¿Qué le pides a Dios para tu casa?',
    comienzos: ['Orar juntos en familia', 'Un devocional en casa cada semana', 'Más tiempo con mis hijos', 'Reconciliarme con…', 'Cuidar mi matrimonio'],
    versiculo: ['jos', 24, 15, 'Josué 24:15'],
  },
  {
    id: 'iglesia',
    nombre: 'Servir',
    pregunta: '¿Dónde quieres servir?',
    comienzos: ['Servir en un ministerio', 'Unirme a un grupo o célula', 'Bautizarme', 'Discipular a alguien', 'Invitar a alguien a la iglesia'],
    versiculo: ['1pe', 4, 10, '1 Pedro 4:10'],
  },
  {
    id: 'trabajo',
    nombre: 'Trabajo y estudios',
    pregunta: '¿Qué pones en sus manos de tu trabajo o tus estudios?',
    comienzos: ['Conseguir trabajo', 'Terminar mis estudios', 'Salir de deudas', 'Dar con generosidad', 'Ser honesto en todo'],
    versiculo: ['col', 3, 23, 'Colosenses 3:23'],
  },
  {
    id: 'caracter',
    nombre: 'Mi carácter',
    pregunta: '¿Qué quieres que Dios cambie en ti?',
    comienzos: ['Más paciencia', 'Cuidar mi lengua', 'Dejar un vicio', 'Menos tiempo en el celular', 'Confiar en vez de afanarme'],
    versiculo: ['gal', 5, 22, 'Gálatas 5:22'],
  },
  {
    id: 'otros',
    nombre: 'Por otros',
    pregunta: '¿Por quién vas a orar todo el año?',
    comienzos: ['Que … conozca a Cristo', 'La salud de …', 'Mi pastor y mi iglesia', 'Mi país', 'Mis amigos que se alejaron'],
    versiculo: ['1ti', 2, 1, '1 Timoteo 2:1'],
  },
];

export const areaInfo = (a: Area) => AREAS.find((x) => x.id === a)!;

export const ESTADOS: { id: Estado; label: string }[] = [
  { id: 'bien', label: 'Voy bien' },
  { id: 'cuesta', label: 'Me cuesta' },
  { id: 'respondio', label: 'Dios respondió' },
  { id: 'suelto', label: 'Lo suelto' },
];

export const MAX_TEXTO = 140;

/**
 * El año que se encomienda en esta fecha: en diciembre, el que viene; el resto del año, el que corre (quien llega en
 * enero o en marzo todavía puede encomendar su año).
 */
export function anoParaEncomendar(ahora = new Date()) {
  return ahora.getMonth() === 11 ? ahora.getFullYear() + 1 : ahora.getFullYear();
}

/** Del 20 de diciembre al 15 de enero: Hoy invita a encomendar el año. */
export function esTemporada(ahora = new Date()) {
  const m = ahora.getMonth();
  const d = ahora.getDate();
  return (m === 11 && d >= 20) || (m === 0 && d <= 15);
}

/** El estado más reciente de un propósito, si ya lo revisó alguna vez. */
export const ultimoEstado = (p: Proposito): Estado | undefined => p.estados[p.estados.length - 1]?.estado;

const mesDe = (t: number) => {
  const d = new Date(t);
  return d.getFullYear() * 12 + d.getMonth();
};

/** Si ya dijo cómo va este mes (o lo escribió este mes, que es lo mismo que haberlo revisado). */
export const revisadoEsteMes = (p: Proposito, ahora = new Date()) =>
  mesDe(p.created) === mesDe(ahora.getTime()) || p.estados.some((e) => mesDe(e.fecha) === mesDe(ahora.getTime()));

/** Los que siguen en pie: ni respondidos ni soltados. */
export const enPie = (lista: Proposito[]) => lista.filter((p) => {
  const e = ultimoEstado(p);
  return e !== 'respondio' && e !== 'suelto';
});

export type Aviso =
  | { tipo: 'encomendar'; ano: number; antes: number }
  | { tipo: 'revisar'; ano: number; pendientes: number; total: number }
  | null;

/**
 * Qué le dice Hoy a la persona sobre sus propósitos:
 * - En temporada (20 dic–15 ene), mientras no haya entregado el año: «Encomienda tu 2027» (antes = cuántos dejó el
 *   año anterior, para que en diciembre de 2027 le recuerde lo que escribió).
 * - Del 1 al 7 de cada mes (desde febrero), si tiene propósitos en pie sin revisar este mes: «¿Cómo vas?».
 */
export function avisoHoy(propositos: Proposito[], encomiendas: Encomienda[], ahora = new Date()): Aviso {
  const ano = anoParaEncomendar(ahora);
  const entregado = encomiendas.some((e) => e.ano === ano && e.entregado);
  if (esTemporada(ahora) && !entregado) {
    return { tipo: 'encomendar', ano, antes: propositos.filter((p) => p.ano === ano - 1).length };
  }
  const delAno = propositos.filter((p) => p.ano === ahora.getFullYear());
  const vivos = enPie(delAno);
  if (ahora.getMonth() >= 1 && ahora.getDate() <= 7 && vivos.length) {
    const pendientes = vivos.filter((p) => !revisadoEsteMes(p, ahora)).length;
    if (pendientes) return { tipo: 'revisar', ano: ahora.getFullYear(), pendientes, total: delAno.length };
  }
  return null;
}

/** La oración de entrega, armada con las áreas que la persona llenó. */
export function oracionDeEntrega(ano: number, areas: Area[], gracias?: string) {
  const nombres: Record<Area, string> = {
    dios: 'mi tiempo contigo',
    familia: 'mi familia',
    iglesia: 'mi servicio en tu iglesia',
    trabajo: 'mi trabajo y mis estudios',
    caracter: 'mi carácter',
    otros: 'las personas por quienes oro',
  };
  const lista = AREAS.map((a) => a.id).filter((a) => areas.includes(a)).map((a) => nombres[a]);
  const y = lista.length > 1 ? `${lista.slice(0, -1).join(', ')} y ${lista[lista.length - 1]}` : lista[0];
  return [
    `Señor, gracias por ${ano - 1}. Hasta aquí me ayudaste${gracias?.trim() ? ', y no lo olvido' : ''}.`,
    y ? `Hoy pongo en tus manos ${y}.` : `Hoy pongo en tus manos este año.`,
    'No te pido que se haga lo que yo quiero, sino lo que tú quieras. Si tú lo permites, haremos esto o aquello.',
    'Endereza mis pasos, y que todo sea para tu gloria. En el nombre de Jesús, amén.',
  ];
}

const DIA = 86_400_000;
const numeroDeDia = (f: Date) => Math.floor(Date.UTC(f.getFullYear(), f.getMonth(), f.getDate()) / DIA);

/** Los propósitos que valen en esta fecha: los del año que corre y, en diciembre, también los del que viene. */
export function vigentes(lista: Proposito[], fecha = new Date()) {
  const anos = new Set([fecha.getFullYear(), anoParaEncomendar(fecha)]);
  return enPie(lista.filter((p) => anos.has(p.ano)));
}

/**
 * «De vez en cuando» en el devocional (Mike, 2026-12-18): un día sí y otro no, uno de sus propósitos, por turnos, para
 * orar por él en «Pide». Los demás días el devocional queda como siempre.
 */
export function propositoDelDia(lista: Proposito[], fecha = new Date()): Proposito | null {
  const vivos = vigentes(lista, fecha);
  const n = numeroDeDia(fecha);
  if (!vivos.length || n % 2) return null;
  return vivos[Math.floor(n / 2) % vivos.length];
}

/**
 * Para que «Para ti» elija a veces el devocional según lo encomendado: uno por turnos, cada cuatro días, como si lo
 * hubiera pedido ayer (src/lib/paraTi.ts solo mira peticiones de días anteriores).
 */
export function comoPeticion(lista: Proposito[], fecha = new Date()): { id: string; titulo: string; created: number } | null {
  const vivos = vigentes(lista, fecha);
  const n = numeroDeDia(fecha);
  if (!vivos.length || n % 4) return null;
  const p = vivos[Math.floor(n / 4) % vivos.length];
  const ayer = new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate()).getTime() - 1;
  return { id: `proposito-${p.id}`, titulo: p.texto, created: ayer };
}
