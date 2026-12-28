// El Taller: preparar reflexiones, encuentros de grupo y sermones. Todo se guarda en el dispositivo (y en la cuenta, si hay una).
// El recorrido es el mismo para los tres tipos: pasaje → idea central → bosquejo → revisión → presentar.
// Con cuenta, cada mensaje también se guarda en ella (sincronia.ts).
// Diseño: investigacion/reflexiones-dinamicas-sermones.md en los archivos del proyecto.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

import type { Book } from './data';
import { type Bloque, hojaASecciones, hojaInicial, seccionesAHoja } from './hoja';
import { huella } from './sellos';
import { cambio, registrar } from './sincronia';
import { alCerrarLaApp, borrarTallerIa } from './tallerIa';
import { tocar } from './toques';

import { t } from './i18n';
export type Tipo = 'reflexion' | 'encuentro' | 'sermon';

export type Pasaje = { book: string; chapter: number; from?: number; to?: number };

export type Seccion = {
  id: string;
  titulo: string;
  /** Qué se hace en esta parte, según la plantilla. */
  ayuda: string;
  /** Notas o borrador de quien prepara (en un encuentro, las notas del líder). */
  texto: string;
  minutos: number;
  /** Lo que ve el grupo (preguntas, instrucciones) en un encuentro, o la congregación en un evento de iglesia. */
  paraGrupo?: string;
  /** Solo encuentros: quién guía la parte. */
  responsable?: string;
  dinamica?: string;
  /**
   * Los pasos de la dinámica escritos para este mensaje (por la IA del borrador): lo que hace cada persona, con el
   * pasaje y la pregunta concretos. Sin ellos se usan los pasos del catálogo.
   */
  dinamicaPasos?: string[];
  /**
   * ¿Quien prepara eligió esta dinámica? Solo entonces sale sola en las pantallas de todos al llegar a la parte.
   * La que sugiere la IA del borrador llega en false: se ve en las notas y se muestra solo si quien presenta la toca.
   * Sin el campo (mensajes de antes) vale lo de siempre: en un encuentro sale sola, en un sermón o reflexión no.
   */
  dinamicaElegida?: boolean;
  /** Un pasaje que apoya esta parte, sugerido por la maqueta de un tema (src/lib/tallerTema.ts). */
  apoyo?: { cita: string; porque: string };
  /** Puntos concretos para hablar, uno por línea: lo que orienta a quien predica en esta parte. */
  claves?: string;
};

/** Una vez que se compartió el mensaje: cuándo y dónde. */
export type Ocasion = { fecha: string; lugar?: string };

export type Mensaje = {
  id: string;
  tipo: Tipo;
  titulo: string;
  pasaje: Pasaje | null;
  plantilla: string;
  observacion: string;
  tema: string;
  complemento: string;
  necesidad: string;
  gracia: string;
  secciones: Seccion[];
  revision: string[];
  seguimiento: string;
  minutos: number;
  creado: string;
  actualizado: string;
  /** Si empezó desde un tema: lo que la persona grabó o escribió que quería tratar. */
  situacion?: string;
  /** Si se publicó como evento de iglesia (src/lib/eventos.ts): su código y si lleva las notas de quien predica. */
  evento?: { codigo: string; conNotas: boolean; gradual: boolean };
  /** Los anuncios que se dan al final, uno por línea. Van al cierre del documento. */
  anuncios?: string;
  /** Cuándo se dio por terminado. Sin esta fecha es un borrador; con ella va a «Mis sermones». */
  terminado?: string;
  /** Las veces que se predicó o compartió, de la más reciente a la más antigua. */
  ocasiones?: Ocasion[];
  /** Si la IA escribió el borrador (el Taller con borrador, src/lib/borrador.ts): cuándo. */
  ia?: string;
  /** El reto de preguntas del mensaje (src/lib/retoPreguntas.ts): su código, zarzabiblia.com/r/CODIGO. */
  reto?: string;
  /** El repaso hablado para practicar el mensaje (modo «practicar»), y con qué versión del texto se hizo. */
  practicar?: { texto: string; huella: string };
  /**
   * La hoja libre donde se escribe (src/lib/hoja.ts). Las secciones salen de ella. Sin hoja (mensajes de antes, o si otra
   * pantalla cambió las secciones) se arma desde las secciones al abrirlo.
   */
  hoja?: Bloque[];
};

type SeccionBase = { titulo: string; ayuda: string; minutos: number; dinamica?: string };
export type Plantilla = { id: string; tipo: Tipo; nombre: string; descripcion: string; secciones: SeccionBase[] };

const punto = (n: number): SeccionBase => ({
  titulo: `Punto ${n}`,
  ayuda: 'Un punto que sale del texto. Explícalo (qué dice), ilústralo (cómo se ve en la vida) y aplícalo (qué hago con esto).',
  minutos: 7,
});

export const PLANTILLAS: Plantilla[] = [
  {
    id: 'oia',
    tipo: 'reflexion',
    nombre: 'Devocional breve',
    descripcion: 'Observar, interpretar y aplicar en 5 a 10 minutos.',
    secciones: [
      { titulo: 'El versículo', ayuda: 'Lee el versículo o la escena. ¿Qué pasa? ¿Quién habla y a quién?', minutos: 1 },
      { titulo: 'Algo que sorprende', ayuda: 'Una observación que despierte interés: un detalle del texto, una palabra del original o una referencia cruzada.', minutos: 2 },
      { titulo: 'Una verdad sobre Dios', ayuda: '¿Qué muestra este pasaje de quién es Dios y de lo que hace?', minutos: 2 },
      { titulo: 'Un paso para hoy', ayuda: 'Una pregunta o una acción concreta y posible hoy mismo.', minutos: 2 },
      { titulo: 'Oración', ayuda: 'Una oración breve que responda a lo que dice el texto.', minutos: 1 },
    ],
  },
  {
    id: 'yo-nosotros-breve',
    tipo: 'reflexion',
    nombre: 'Yo, nosotros, Dios, tú, nosotros',
    descripcion: 'La estructura de Andy Stanley en versión corta: crea tensión antes de resolverla.',
    secciones: [
      { titulo: 'Yo', ayuda: 'Cómo te ha tocado a ti este problema o esta pregunta.', minutos: 1 },
      { titulo: 'Nosotros', ayuda: 'A todos nos pasa: nombra la tensión que compartimos.', minutos: 1 },
      { titulo: 'Dios', ayuda: 'Qué dice el texto. Aquí se resuelve la tensión.', minutos: 3 },
      { titulo: 'Tú', ayuda: 'Qué significa para quien escucha esta semana.', minutos: 2 },
      { titulo: 'Nosotros', ayuda: 'Cómo sería nuestro grupo o iglesia si todos viviéramos esto, desde el amor de Dios y no desde la culpa.', minutos: 1 },
    ],
  },
  {
    id: 'dbs',
    tipo: 'encuentro',
    nombre: 'Descubrimiento (DBS)',
    descripcion: 'Conexión, mirar atrás, mirar arriba, mirar adelante y oración. El grupo descubre el texto preguntando.',
    secciones: [
      {
        titulo: 'Conexión',
        ayuda: 'Una dinámica para conectar. «¿Por qué das gracias esta semana?», «¿Qué te tiene preocupado?», «¿Cómo podemos ayudarnos?».',
        minutos: 15,
        dinamica: 'pregunta-en-ronda',
      },
      {
        titulo: 'Mirar atrás',
        ayuda: 'Alguien recuenta el pasaje de la vez pasada. «¿Pudiste hacer lo que dijiste?» (con gracia, sin legalismo). «¿Con quién lo compartiste?».',
        minutos: 10,
      },
      {
        titulo: 'Mirar arriba',
        ayuda: 'Dos personas leen el pasaje en voz alta. Alguien lo recuenta con sus palabras. ¿Qué enseña sobre Dios? ¿Qué enseña sobre las personas? Añade una pregunta de profundización con un dato del interlineal o de las referencias.',
        minutos: 30,
        dinamica: 'recuento-en-cadena',
      },
      {
        titulo: 'Mirar adelante',
        ayuda: '«¿Qué vas a hacer esta semana en respuesta?» en forma de «Yo voy a…». «¿Con quién lo vas a compartir?». Un minuto de silencio.',
        minutos: 15,
        dinamica: 'yo-voy-a',
      },
      { titulo: 'Oración', ayuda: 'Oren por las cargas compartidas al inicio.', minutos: 10 },
    ],
  },
  {
    id: '4e',
    tipo: 'encuentro',
    nombre: 'Célula de las 4 E',
    descripcion: 'Bienvenida, exaltación, edificación y evangelismo, la estructura de célula de Joel Comiskey.',
    secciones: [
      { titulo: 'Bienvenida', ayuda: 'Un rompehielos para que todos hablen en los primeros minutos.', minutos: 15, dinamica: 'dos-verdades-un-deseo' },
      { titulo: 'Exaltación', ayuda: 'Adoración: un canto, un salmo leído juntos u oraciones breves de gratitud.', minutos: 15 },
      { titulo: 'Edificación', ayuda: 'La Palabra: lectura del pasaje y preguntas para descubrirlo y aplicarlo.', minutos: 35, dinamica: 'pregunta-luz-desafio' },
      { titulo: 'Evangelismo', ayuda: 'Mirar hacia fuera: por quién orar, a quién invitar, cómo servir esta semana.', minutos: 10, dinamica: 'silla-vacia' },
    ],
  },
  {
    id: 'expositiva',
    tipo: 'sermon',
    nombre: 'Expositiva',
    descripcion: 'Robinson y Chapell: la necesidad, puntos que salen del texto y la respuesta de la gracia.',
    secciones: [
      { titulo: 'Introducción: la necesidad', ayuda: 'Presenta la necesidad humana que toca el pasaje, en lenguaje de hoy. Que la gente sienta que el problema es suyo.', minutos: 5 },
      punto(1),
      punto(2),
      punto(3),
      { titulo: 'Conclusión', ayuda: 'Repite la idea central y muestra cómo responde la gracia de Dios en Cristo. Termina con una respuesta concreta.', minutos: 5 },
    ],
  },
  {
    id: 'yo-nosotros',
    tipo: 'sermon',
    nombre: 'Yo, nosotros, Dios, tú, nosotros',
    descripcion: 'Andy Stanley: un solo punto y una tensión que el texto resuelve.',
    secciones: [
      { titulo: 'Yo', ayuda: 'Cómo te ha tocado a ti este problema. Sé honesto y breve.', minutos: 4 },
      { titulo: 'Nosotros', ayuda: 'A todos nos pasa. Deja sentir la tensión antes de resolverla.', minutos: 5 },
      { titulo: 'Dios', ayuda: 'Qué dice el texto. Explícalo con calma: aquí la tensión se resuelve.', minutos: 12 },
      { titulo: 'Tú', ayuda: 'Qué significa esta semana para distintas personas: padres, jóvenes, quien está en crisis…', minutos: 6 },
      { titulo: 'Nosotros', ayuda: 'Cómo sería nuestra iglesia si todos viviéramos esto. Motiva desde el amor de Dios, no desde la culpa.', minutos: 3 },
    ],
  },
  {
    id: 'narrativa',
    tipo: 'sermon',
    nombre: 'Narrativa en cinco movimientos',
    descripcion: 'La trama de Eugene Lowry, para pasajes narrativos.',
    secciones: [
      { titulo: 'Desequilibrio', ayuda: 'Algo no encaja. Presenta el conflicto o la pregunta que abre el relato.', minutos: 4 },
      { titulo: 'Análisis', ayuda: '¿Por qué pasa esto? Profundiza en el problema, también en nosotros.', minutos: 7 },
      { titulo: 'Pista de resolución', ayuda: 'El giro del texto: lo inesperado que cambia la historia.', minutos: 6 },
      { titulo: 'Evangelio', ayuda: 'Dios actúa. Muestra su gracia como la respuesta al problema.', minutos: 8 },
      { titulo: 'Anticipación', ayuda: 'Qué cambia ahora. Una respuesta concreta para esta semana.', minutos: 5 },
    ],
  },
];

export const TIPOS: { tipo: Tipo; nombre: string; duracion: string; descripcion: string; minutos: number }[] = [
  {
    tipo: 'reflexion',
    nombre: 'Reflexión',
    duracion: '5 a 10 min',
    descripcion: 'Un devocional corto para compartir en un mensaje, al abrir una reunión o en familia.',
    minutos: 8,
  },
  {
    tipo: 'encuentro',
    nombre: 'Encuentro de grupo',
    duracion: '60 a 90 min',
    descripcion: 'La guía del líder con dinámicas sin materiales y la hoja para el grupo.',
    minutos: 80,
  },
  {
    tipo: 'sermon',
    nombre: 'Sermón',
    duracion: '20 a 45 min',
    descripcion: 'Una idea central que sale del texto, desarrollada con explicación, ilustración y aplicación.',
    minutos: 30,
  },
];

/** Para quién es el mensaje: la IA adapta el lenguaje, los ejemplos y las dinámicas. */
export type Publico = 'todos' | 'adultos' | 'jovenes' | 'ninos';
export const PUBLICOS: { value: Publico; label: string }[] = [
  { value: 'todos', label: 'Todas las edades' },
  { value: 'adultos', label: 'Adultos' },
  { value: 'jovenes', label: 'Jóvenes' },
  { value: 'ninos', label: 'Niños' },
];

/** Las duraciones que se ofrecen por tipo de mensaje (minutos). La primera sugerida es `minutos` del tipo. */
export const DURACIONES: Record<Tipo, number[]> = {
  reflexion: [5, 8, 10],
  sermon: [15, 20, 30, 45],
  encuentro: [60, 75, 90],
};

export const tipoInfo = (tipo: Tipo) => TIPOS.find((x) => x.tipo === tipo)!;
export const plantilla = (id: string) => PLANTILLAS.find((p) => p.id === id);

/** Lista de verificación de calidad (§2.3 del diseño). */
export const REVISION: { id: string; texto: string; solo?: Tipo[] }[] = [
  { id: 'una-frase', texto: '¿Puedo decir la idea central en una frase?' },
  { id: 'del-texto', texto: '¿Sale del texto, o la traje yo y busqué un versículo que la apoye?' },
  { id: 'contexto', texto: '¿Respeté el contexto: quién escribe, a quién, por qué, qué viene antes y después?' },
  { id: 'necesidad', texto: '¿Nombré la necesidad humana que el pasaje toca?' },
  { id: 'gracia', texto: '¿Dios y su gracia son el centro, o solo hay consejos?' },
  { id: 'eia', texto: '¿Cada punto tiene explicación, ilustración y aplicación?', solo: ['sermon'] },
  { id: 'preguntas', texto: '¿Las preguntas llevan al texto y no tienen respuesta de sí o no?', solo: ['encuentro'] },
  { id: 'concreta', texto: '¿La aplicación es concreta y posible esta semana?' },
  { id: 'memorable', texto: '¿Hay al menos una historia o imagen que la gente recordará?' },
  { id: 'tiempo', texto: '¿Cabe en el tiempo disponible?' },
];

export const revisionPara = (tipo: Tipo) => REVISION.filter((r) => !r.solo || r.solo.includes(tipo));

const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

const fromTemplate = (p: Plantilla): Seccion[] =>
  p.secciones.map((s) => ({ id: uid(), titulo: t(s.titulo), ayuda: t(s.ayuda), texto: '', minutos: s.minutos, dinamica: s.dinamica }));

/** Cambia de plantilla conservando lo escrito en las secciones que coinciden por posición. */
export function applyTemplate(m: Mensaje, id: string): Partial<Mensaje> {
  const p = plantilla(id);
  if (!p) return {};
  const next = fromTemplate(p);
  const written = m.secciones.filter((s) => s.texto.trim() || s.paraGrupo?.trim());
  written.forEach((s, i) => {
    if (next[i]) next[i] = { ...next[i], texto: s.texto, paraGrupo: s.paraGrupo, responsable: s.responsable };
    else next.push({ ...s, id: uid() });
  });
  return { plantilla: id, secciones: next };
}

export function nuevaSeccion(tipo: Tipo): Seccion {
  return tipo === 'sermon'
    ? { id: uid(), ...punto(0), titulo: 'Nuevo punto', texto: '' }
    : { id: uid(), titulo: 'Nueva parte', ayuda: '', texto: '', minutos: tipo === 'encuentro' ? 10 : 2 };
}

// Almacén en el dispositivo, con el mismo patrón que el progreso de lectura.
const KEY = 'taller';
let state: Mensaje[] = [];
let loaded: Promise<void> | null = null;
let isLoaded = false;
const listeners = new Set<() => void>();
let saveTimer: ReturnType<typeof setTimeout> | null = null;

function load() {
  loaded ??= AsyncStorage.getItem(KEY)
    .then((raw) => {
      if (raw) state = JSON.parse(raw) as Mensaje[];
    })
    .catch(() => {})
    .then(() => {
      isLoaded = true;
      listeners.forEach((l) => l());
    });
  return loaded;
}

const guardar = () => {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
};

// Si la app se cierra justo después de escribir, lo último no espera al temporizador.
alCerrarLaApp(() => saveTimer && guardar());

function commit(next: Mensaje[]) {
  state = next;
  listeners.forEach((l) => l());
  // Se guarda poco después de dejar de escribir.
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(guardar, 400);
  cambio();
}

registrar<Mensaje[]>({
  nombre: 'taller',
  leer: () => load().then(() => state),
  escribir: (next) => {
    state = next;
    listeners.forEach((l) => l());
    if (saveTimer) clearTimeout(saveTimer);
    AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
  },
  partir: (s) => Object.fromEntries(s.map((m) => [m.id, m])),
  // Se conserva el orden del dispositivo; los mensajes que llegan de otro van primero.
  unir: (entradas, antes) => {
    const order = antes.map((m) => m.id);
    return (Object.values(entradas) as Mensaje[]).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id) || b.creado.localeCompare(a.creado));
  },
  hora: (v) => Date.parse((v as Mensaje).actualizado) || undefined,
});

export async function crearMensaje(tipo: Tipo, pasaje: Pasaje | null = null, titulo = '', hoja?: Bloque[]): Promise<string> {
  await load();
  const p = PLANTILLAS.find((x) => x.tipo === tipo)!;
  const now = new Date().toISOString();
  const m: Mensaje = {
    id: uid(),
    tipo,
    titulo,
    pasaje,
    plantilla: p.id,
    observacion: '',
    tema: '',
    complemento: '',
    necesidad: '',
    gracia: '',
    secciones: hoja ? hojaASecciones(hoja, [], tipo).secciones : fromTemplate(p),
    revision: [],
    seguimiento: '',
    minutos: tipoInfo(tipo).minutos,
    creado: now,
    actualizado: now,
    ...(hoja && { hoja }),
  };
  commit([m, ...state]);
  return m.id;
}

/** Las formas de empezar una hoja desde el inicio del Taller. */
export type Forma = 'blanco' | 'sermon' | 'encuentro';
const TIPO_DE_FORMA: Record<Forma, Tipo> = { blanco: 'reflexion', sermon: 'sermon', encuentro: 'encuentro' };

/** Una hoja nueva: en blanco, con los tres puntos de un sermón o con las partes de un encuentro. */
export function crearHoja(forma: Forma, pasaje: Pasaje | null = null, titulo = '', antes: Bloque[] = []) {
  tocar('taller', `nuevo-${TIPO_DE_FORMA[forma]}`);
  return crearMensaje(TIPO_DE_FORMA[forma], pasaje, titulo, [...antes, ...hojaInicial(forma)]);
}

/** La hoja del mensaje: la guardada, o la que sale de sus secciones si es de antes. */
export const hojaDe = (m: Mensaje): Bloque[] => m.hoja ?? seccionesAHoja(m);

/** Guarda lo escrito en la hoja y arma de ella las secciones y los anuncios. */
export function actualizarHoja(id: string, hoja: Bloque[]) {
  const m = state.find((x) => x.id === id);
  if (!m) return;
  const { secciones, anuncios } = hojaASecciones(hoja, m.secciones, m.tipo);
  if (hoja.some((b) => b.tipo !== 'punto' && b.texto.trim())) tocar('taller', 'escribio');
  guardarCambio(id, {
    hoja,
    secciones,
    anuncios: anuncios || undefined,
    // Lo que era «observación» ya está en la hoja como nota.
    ...(m.observacion && !m.hoja && { observacion: '' }),
  });
}

/**
 * Un mensaje del Taller a partir de un sermón clásico (src/app/sermones/[id].tsx): el pasaje que predicó, su resumen en las
 * notas de observación y un punto por cada punto de su bosquejo, con el detalle como claves. Lo demás lo escribe quien
 * prepara: la idea es partir de lo que vio el predicador, no repetir su sermón. Desde ahí se puede presentar en vivo.
 */
export async function crearDesdeSermon(o: {
  titulo: string;
  pasaje: Pasaje;
  fuente: string;
  resumen?: string;
  bosquejo?: { punto: string; detalle: string }[];
}): Promise<string> {
  const id = await crearMensaje('sermon', o.pasaje, o.titulo);
  const m = state.find((x) => x.id === id)!;
  const puntos = (o.bosquejo ?? []).slice(0, 6);
  const secciones = puntos.length
    ? [
        m.secciones[0],
        ...puntos.map((p, i) => ({ id: uid(), ...punto(i + 1), titulo: p.punto, texto: '', claves: p.detalle })),
        m.secciones[m.secciones.length - 1],
      ]
    : m.secciones;
  guardarCambio(id, { secciones, observacion: [o.fuente, o.resumen].filter(Boolean).join('\n\n') });
  return id;
}

export function actualizarMensaje(id: string, patch: Partial<Mensaje>) {
  // Para saber hasta dónde llega la gente en el Taller, sin saber quién ni qué escribe (src/lib/toquesClaves.ts).
  if (patch.pasaje) tocar('taller', 'pasaje');
  if (patch.terminado) tocar('taller', 'terminar');
  if (
    ['titulo', 'observacion', 'tema', 'complemento', 'necesidad', 'gracia', 'seguimiento'].some((k) => !!patch[k as keyof Mensaje]) ||
    patch.secciones?.some((s) => !!s.texto)
  )
    tocar('taller', 'escribio');
  guardarCambio(id, patch);
}

/** Cambia el mensaje sin contarlo como trabajo de la persona (lo que arma la app sola, como copiar un sermón). */
function guardarCambio(id: string, patch: Partial<Mensaje>) {
  // Si otra pantalla cambia las secciones (el borrador de la IA, una dinámica, el evento), la hoja se vuelve a armar
  // desde ellas al abrirla.
  if (patch.secciones && !('hoja' in patch)) patch = { ...patch, hoja: undefined };
  commit(state.map((m) => (m.id === id ? { ...m, ...patch, actualizado: new Date().toISOString() } : m)));
}

export function actualizarSeccion(id: string, seccion: string, patch: Partial<Seccion>) {
  const m = state.find((x) => x.id === id);
  if (!m) return;
  actualizarMensaje(id, { secciones: m.secciones.map((s) => (s.id === seccion ? { ...s, ...patch } : s)) });
}

/** Cambia lo que la hoja no muestra de una sección (sus minutos, quién la guía) sin volver a armar la hoja. */
export function ajustarSeccion(id: string, seccion: string, patch: Pick<Partial<Seccion>, 'minutos' | 'responsable'>) {
  const m = state.find((x) => x.id === id);
  if (!m) return;
  guardarCambio(id, { secciones: m.secciones.map((s) => (s.id === seccion ? { ...s, ...patch } : s)), hoja: m.hoja });
}

export function borrarMensaje(id: string) {
  commit(state.filter((m) => m.id !== id));
  borrarTallerIa(id);
}

/**
 * Borra un mensaje desde la lista y devuelve cómo deshacerlo: vuelve a su lugar mientras no pase el tiempo del aviso.
 * Lo guardado del Acompañante se borra cuando ya no se puede deshacer.
 */
export function borrarConDeshacer(id: string, ms = 8000): { deshacer: () => void; confirmar: () => void } {
  const i = state.findIndex((m) => m.id === id);
  const m = state[i];
  if (!m) return { deshacer: () => {}, confirmar: () => {} };
  commit(state.filter((x) => x.id !== id));
  let hecho = false;
  const confirmar = () => {
    if (hecho) return;
    hecho = true;
    clearTimeout(timer);
    borrarTallerIa(id);
  };
  const timer = setTimeout(confirmar, ms);
  return {
    deshacer: () => {
      if (hecho) return;
      hecho = true;
      clearTimeout(timer);
      if (state.some((x) => x.id === id)) return;
      const next = [...state];
      next.splice(Math.min(i, next.length), 0, m);
      commit(next);
    },
    confirmar,
  };
}

export async function duplicarMensaje(id: string): Promise<string | null> {
  await load();
  const m = state.find((x) => x.id === id);
  if (!m) return null;
  const now = new Date().toISOString();
  const copy: Mensaje = {
    ...m,
    id: uid(),
    titulo: m.titulo ? `${m.titulo} (copia)` : '',
    secciones: m.secciones.map((s) => ({ ...s, id: uid() })),
    hoja: undefined,
    revision: [],
    seguimiento: '',
    evento: undefined,
    terminado: undefined,
    ocasiones: undefined,
    creado: now,
    actualizado: now,
  };
  commit([copy, ...state]);
  return copy.id;
}

// Borradores y terminados: un mensaje es borrador hasta que quien lo prepara lo da por terminado. Terminado queda en
// «Mis sermones» para volver a leerlo, presentarlo otra vez o adaptarlo para otra ocasión.

export const esTerminado = (m: Mensaje) => !!m.terminado;

export function terminarMensaje(id: string) {
  actualizarMensaje(id, { terminado: new Date().toISOString() });
  huella('escrito', id).catch(() => {});
}

export function volverABorrador(id: string) {
  actualizarMensaje(id, { terminado: undefined });
}

export function anotarOcasion(id: string, o: Ocasion) {
  const m = state.find((x) => x.id === id);
  if (!m) return;
  const lugar = o.lugar?.trim();
  const ocasiones = [{ fecha: o.fecha, ...(lugar && { lugar }) }, ...(m.ocasiones ?? [])].sort((a, b) => b.fecha.localeCompare(a.fecha));
  actualizarMensaje(id, { ocasiones });
  // Predicarlo cuenta como servir a otros (src/lib/servicio.ts).
  huella('guiar', `ocasion:${id}|${o.fecha}`).catch(() => {});
}

export function quitarOcasion(id: string, i: number) {
  const m = state.find((x) => x.id === id);
  if (!m?.ocasiones) return;
  actualizarMensaje(id, { ocasiones: m.ocasiones.filter((_, k) => k !== i) });
}

export const esIntroduccion = (s: Seccion) => /introducci/i.test(s.titulo);
export const esConclusion = (s: Seccion) => /conclusi/i.test(s.titulo);

/** Añade una introducción al principio o una conclusión al final, para las estructuras que no la traen. */
export function anadirExtremo(id: string, cual: 'introduccion' | 'conclusion') {
  const m = state.find((x) => x.id === id);
  if (!m) return;
  const s: Seccion =
    cual === 'introduccion'
      ? { id: uid(), titulo: 'Introducción', ayuda: 'Cómo vas a empezar: una pregunta, una historia o la necesidad que toca el pasaje.', texto: '', minutos: 4 }
      : { id: uid(), titulo: 'Conclusión', ayuda: 'Repite la idea central y termina con una respuesta concreta.', texto: '', minutos: 4 };
  actualizarMensaje(id, { secciones: cual === 'introduccion' ? [s, ...m.secciones] : [...m.secciones, s] });
}

export function useTaller() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const l = () => setTick((t) => t + 1);
    listeners.add(l);
    load();
    return () => {
      listeners.delete(l);
    };
  }, []);
  return { mensajes: state, ready: isLoaded };
}

// Pasajes

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

/** Lee «Juan 3», «jn 3:16», «1 Corintios 13:1-7» o «Salmo 23». */
export function parsePasaje(input: string, books: Book[]): Pasaje | null {
  const m = fold(input).match(/^(.+?)\s*(\d+)(?:\s*[:.]\s*(\d+)(?:\s*[-–]\s*(\d+))?)?$/);
  if (!m) return null;
  const name = m[1].replace(/\s+/g, ' ').replace(/^(\d)\s*/, '$1 ').trim();
  const book =
    books.find((b) => fold(b.name) === name || fold(b.abbr) === name || b.id === name) ??
    books.find((b) => fold(b.name).startsWith(name) && name.length >= 2) ??
    (name === 'salmo' ? books.find((b) => b.id === 'psa') : undefined);
  if (!book) return null;
  const chapter = Number(m[2]);
  if (chapter < 1 || chapter > book.chapters) return null;
  const from = m[3] ? Number(m[3]) : undefined;
  const to = m[4] ? Number(m[4]) : undefined;
  if (from !== undefined && to !== undefined && to < from) return null;
  return { book: book.id, chapter, from, to: to !== from ? to : undefined };
}

export function pasajeLabel(p: Pasaje | null, books: Book[]) {
  if (!p) return '';
  const name = books.find((b) => b.id === p.book)?.name ?? p.book;
  if (!p.from) return `${name} ${p.chapter}`;
  return `${name} ${p.chapter}:${p.from}${p.to && p.to !== p.from ? `-${p.to}` : ''}`;
}

/** Los anuncios del mensaje, uno por línea y sin viñetas. Al presentar van como la última parte, «Anuncios». */
export const anunciosDe = (m: Pick<Mensaje, 'anuncios'>) =>
  (m.anuncios ?? '')
    .split('\n')
    .map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim())
    .filter(Boolean);

export const ANUNCIOS = 'Anuncios';

export const enPasaje = (p: Pasaje, verse: number) => !p.from || (verse >= p.from && verse <= (p.to ?? p.from));

// Tiempo y textos para compartir

const PALABRAS_POR_MINUTO = 130;

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

/** Minutos estimados: en un encuentro, los de cada parte; en lo demás, lo escrito leído en voz alta. */
export function duracion(m: Mensaje) {
  if (m.tipo === 'encuentro') return m.secciones.reduce((n, s) => n + (s.minutos || 0), 0);
  return Math.round(m.secciones.reduce((n, s) => n + words(s.texto), 0) / PALABRAS_POR_MINUTO);
}

export function ideaCentral(m: Mensaje) {
  const tema = m.tema.trim();
  const complemento = m.complemento.trim();
  if (!tema && !complemento) return '';
  return [tema, complemento].filter(Boolean).join(': ');
}

export function tituloDe(m: Mensaje, books: Book[]) {
  return m.titulo.trim() || pasajeLabel(m.pasaje, books) || `${tipoInfo(m.tipo).nombre} sin título`;
}

/** Todo el mensaje como texto, para copiar o enviar por WhatsApp. */
export function comoTexto(m: Mensaje, books: Book[]) {
  const out = [tituloDe(m, books)];
  const pasaje = pasajeLabel(m.pasaje, books);
  if (pasaje && pasaje !== out[0]) out.push(pasaje);
  const idea = ideaCentral(m);
  if (idea) out.push('', `Idea central: ${idea}`);
  for (const s of m.secciones) {
    const body = [s.texto.trim(), s.paraGrupo?.trim()].filter(Boolean).join('\n\n');
    if (!body) continue;
    out.push('', `*${s.titulo}*`, body);
  }
  return out.join('\n');
}

/** La hoja del participante de un encuentro: sin las notas del líder. */
export function hojaDelGrupo(m: Mensaje, books: Book[], dinamicaNombre: (id?: string) => string | undefined) {
  const out = [tituloDe(m, books)];
  const pasaje = pasajeLabel(m.pasaje, books);
  if (pasaje && pasaje !== out[0]) out.push(`Pasaje: ${pasaje}`);
  for (const s of m.secciones) {
    const lines = [`## ${s.titulo}${s.minutos ? ` · ${s.minutos} min` : ''}`];
    const nombre = dinamicaNombre(s.dinamica);
    if (nombre) lines.push(`Dinámica: ${nombre}`);
    if (s.responsable?.trim()) lines.push(`Guía: ${s.responsable.trim()}`);
    if (s.paraGrupo?.trim()) lines.push(s.paraGrupo.trim());
    out.push('', ...lines);
  }
  return out.join('\n');
}

/** El borrador resumido para que la IA lo lea en los modos Sugerir y Revisar. */
export function borradorParaIA(m: Mensaje) {
  const out: string[] = [];
  // Lo que quería tratar va aparte (campo «situacion» del pedido): aquí solo lo escrito.
  if (m.observacion.trim()) out.push(`Observaciones del autor: ${m.observacion.trim()}`);
  if (m.tema.trim() || m.complemento.trim()) out.push(`Idea central: tema «${m.tema.trim()}», complemento «${m.complemento.trim()}»`);
  if (m.necesidad.trim()) out.push(`Necesidad humana que toca el pasaje: ${m.necesidad.trim()}`);
  if (m.gracia.trim()) out.push(`Respuesta de la gracia: ${m.gracia.trim()}`);
  m.secciones.forEach((s, i) => {
    const parts = [
      s.texto.trim() && `Notas: ${s.texto.trim()}`,
      s.claves?.trim() && `Puntos para hablar: ${s.claves.trim().replace(/\n+/g, '; ')}`,
      s.paraGrupo?.trim() && `Para el grupo: ${s.paraGrupo.trim()}`,
    ]
      .filter(Boolean)
      .join(' | ');
    const apoyo = s.apoyo ? ` [pasaje de apoyo: ${s.apoyo.cita}]` : '';
    out.push(`Sección ${i + 1}, ${s.titulo}${s.dinamica ? ` (dinámica: ${s.dinamica})` : ''}${apoyo}: ${parts || '(vacía)'}`);
  });
  return out.join('\n').slice(0, 12000);
}

// Sugerencias de la IA que se llevan a un campo con un toque. La IA propone ideas sueltas (una por línea de
// lista); quien prepara elige cuáles le sirven y luego las escribe con sus palabras.

/** Dónde puede ir una sugerencia: un campo de la idea central o una parte del bosquejo. */
export type Destino = { id: string; label: string; grupo: 'Pasaje' | 'Idea central' | 'Bosquejo' };

export type Sugerencia = {
  /** El título «## » bajo el que vino la línea, sin las almohadillas. */
  seccion: string;
  /** La línea lista para escribir: sin negritas y con las citas como referencias entre paréntesis. */
  texto: string;
  /** Si la línea trae «Tema: … | Complemento: …», las dos partes por separado. */
  idea?: { tema: string; complemento: string };
};

const CAMPOS_IDEA: { id: 'tema' | 'complemento' | 'necesidad' | 'gracia'; label: string }[] = [
  { id: 'tema', label: 'Tema' },
  { id: 'complemento', label: 'Complemento' },
  { id: 'necesidad', label: 'La necesidad' },
  { id: 'gracia', label: 'La gracia' },
];

export function destinosDe(m: Mensaje): Destino[] {
  const out: Destino[] = [
    { id: 'observacion', label: 'Observar', grupo: 'Pasaje' },
    { id: 'idea', label: 'Tema y complemento', grupo: 'Idea central' },
    ...CAMPOS_IDEA.map((c) => ({ id: c.id, label: c.label, grupo: 'Idea central' as const })),
  ];
  for (const s of m.secciones) {
    const titulo = s.titulo.trim() || 'Parte sin título';
    if (m.tipo === 'encuentro') {
      out.push({ id: `grupo:${s.id}`, label: `${titulo} · para el grupo`, grupo: 'Bosquejo' });
      out.push({ id: `notas:${s.id}`, label: `${titulo} · notas`, grupo: 'Bosquejo' });
    } else {
      out.push({ id: `notas:${s.id}`, label: titulo, grupo: 'Bosquejo' });
      out.push({ id: `claves:${s.id}`, label: `${titulo} · puntos para hablar`, grupo: 'Bosquejo' });
    }
  }
  return out;
}

const citas = (s: string, sources: { n: number; label: string }[], keep: boolean) =>
  s
    .replace(/(?:\s*⟦\d+⟧)+/g, (run) => {
      if (!keep) return '';
      const labels = [...new Set([...run.matchAll(/⟦(\d+)⟧/g)].map(([, n]) => sources.find((x) => x.n === Number(n))?.label).filter(Boolean))];
      return labels.length ? ` (${labels.join('; ')})` : '';
    })
    .trim();

const limpiar = (s: string) => s.replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();

/** Las líneas de lista de una respuesta de la IA, cada una con el título bajo el que vino. */
export function sugerenciasDe(markdown: string, sources: { n: number; label: string }[] = []): Sugerencia[] {
  const out: Sugerencia[] = [];
  let seccion = '';
  for (const line of markdown.split('\n')) {
    const h = line.match(/^#{1,3} (.+)/);
    if (h) {
      seccion = limpiar(citas(h[1], sources, false));
      continue;
    }
    const item = line.match(/^\s*[-*] (.+)/);
    if (!item) continue;
    const raw = limpiar(item[1]);
    if (!raw) continue;
    const idea = raw.match(/^tema\s*:\s*(.+?)\s*(?:\||·|—|–|;)\s*complemento\s*:\s*(.+)$/i);
    out.push({
      seccion,
      texto: citas(raw, sources, true),
      idea: idea ? { tema: citas(idea[1], sources, false).replace(/[.«»"]+$/g, '').replace(/^[«"]/, ''), complemento: citas(idea[2], sources, false).replace(/[«»"]/g, '') } : undefined,
    });
  }
  return out;
}

/** El campo que mejor encaja con una sugerencia, según el título bajo el que vino. */
export function destinoSugerido(m: Mensaje, s: Sugerencia): string | undefined {
  const t = fold(s.seccion);
  if (s.idea) return 'idea';
  const encuentro = m.tipo === 'encuentro';
  // Primero las partes del bosquejo por su nombre: «Introducción: la necesidad» es una parte, no el campo.
  const parte = t
    ? (m.secciones.find((x) => fold(x.titulo) === t) ??
      m.secciones.find((x) => fold(x.titulo).length >= 3 && (t.startsWith(fold(x.titulo)) || fold(x.titulo).startsWith(t))))
    : undefined;
  if (parte) return `${encuentro ? 'grupo' : 'notas'}:${parte.id}`;
  if (/necesidad/.test(t)) return 'necesidad';
  if (/gracia/.test(t)) return 'gracia';
  if (/observ/.test(t)) return 'observacion';
  // En un encuentro, las preguntas de conversación van a la parte en que el grupo lee el texto.
  if (encuentro && /pregunta/.test(t)) {
    const texto = m.secciones.find((x) => /mirar arriba|edificaci/.test(fold(x.titulo)));
    if (texto) return `grupo:${texto.id}`;
  }
  return undefined;
}

const sumar = (actual: string | undefined, texto: string) => {
  const prev = (actual ?? '').replace(/\s+$/, '');
  return prev ? `${prev}\n${texto}` : texto;
};

type Previo = Record<string, string | undefined>;

/**
 * El cambio que lleva la sugerencia al campo y lo que había antes, para deshacerlo. El tema y el complemento son
 * una frase y se reemplazan; en los demás campos la sugerencia se añade en una línea nueva, sin borrar lo escrito.
 */
export function agregarSugerencia(m: Mensaje, destino: string, s: Sugerencia): { cambio: Partial<Mensaje>; previo: Previo } | null {
  if (destino === 'idea') {
    return {
      cambio: { tema: s.idea?.tema ?? '', complemento: s.idea?.complemento ?? s.texto },
      previo: { tema: m.tema, complemento: m.complemento },
    };
  }
  if (destino === 'tema' || destino === 'complemento') {
    const texto = destino === 'tema' ? (s.idea?.tema ?? s.texto) : (s.idea?.complemento ?? s.texto);
    return { cambio: { [destino]: texto }, previo: { [destino]: m[destino] } };
  }
  if (destino === 'observacion' || destino === 'necesidad' || destino === 'gracia') {
    return { cambio: { [destino]: sumar(m[destino], s.texto) }, previo: { [destino]: m[destino] } };
  }
  const [campo, id] = destino.split(':');
  const seccion = m.secciones.find((x) => x.id === id);
  if (!seccion || (campo !== 'notas' && campo !== 'grupo' && campo !== 'claves')) return null;
  const key = campo === 'notas' ? 'texto' : campo === 'claves' ? 'claves' : 'paraGrupo';
  return {
    cambio: { secciones: m.secciones.map((x) => (x.id === id ? { ...x, [key]: sumar(x[key], s.texto) } : x)) },
    previo: { [key]: seccion[key] },
  };
}

/** Devuelve a como estaba solo el campo que tocó la sugerencia; lo escrito después en otros campos se respeta. */
export function deshacerSugerencia(m: Mensaje, destino: string, previo: Previo): Partial<Mensaje> {
  if (!destino.includes(':')) return previo as Partial<Mensaje>;
  const id = destino.split(':')[1];
  return { secciones: m.secciones.map((x) => (x.id === id ? { ...x, ...previo } : x)) };
}
