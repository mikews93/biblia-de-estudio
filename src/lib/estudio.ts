// Cliente de /api/estudiar: pide el estudio de un pasaje o la respuesta a una pregunta y lo va recibiendo por partes.

import { CABECERA_PROTOCOLO, PROTOCOLO, type TipoPaso } from './protocolo';
import { quitarMarcaAyuda } from './ayudaCrisis';
import { aRitmo } from './aRitmo';
import { NEEDS_ACCOUNT, aiDenied, aiHeaders, sessionKey } from './comunidad';
import { NEEDS_CONNECTION, requireConnection } from './conexion';
import { fetchPorPartes } from './porPartes';
import { getSettings } from './theme';
import { idiomaActual } from './i18n';
import { ordenarVueltas, recortarVueltas } from './turnos';

// En web la función vive en el mismo dominio; en el teléfono, en la web publicada.
const API = process.env.EXPO_PUBLIC_API_URL ?? '';

/** Una fuente de la respuesta: un pasaje que se abre en la app («ref») o una obra que se lee fuera («url»). */
export type Source = { n: number; label: string; ref?: string; url?: string; nota?: string };
/** Lo que la IA consultó para responder una pregunta (las herramientas de api/_investigar.ts). */
export type Paso = {
  tipo: TipoPaso;
  texto: string;
};
export type Turn = {
  role: 'user' | 'assistant';
  text: string;
  sources?: Source[];
  pasos?: Paso[];
  /** La respuesta se quedó a medias (falló la conexión o se cerró la app mientras llegaba). */
  cortada?: boolean;
  /** La firma del servidor: con ella la respuesta se puede compartir con enlace (src/lib/compartirEstudio.ts). */
  firma?: string;
  /** La IA notó que la persona podría estar en peligro: arriba de la respuesta sale «No estás solo» (ayudaCrisis.ts). */
  ayuda?: true;
};

type Event =
  | { type: 'text'; text: string }
  /** El texto entero otra vez, con sus citas corregidas (api/_corregir.ts): sustituye a lo que llegó. */
  | { type: 'correccion'; text: string }
  | ({ type: 'source' } & Source)
  | ({ type: 'paso' } & Paso)
  | { type: 'done'; firma?: string }
  | { type: 'error'; message: string };

export type TallerRequest = {
  modo: 'preguntar' | 'sugerir' | 'revisar' | 'repaso' | 'ruleta' | 'maqueta' | 'corregir' | 'borrador' | 'cambiar' | 'practicar' | 'hoja';
  tipo: 'reflexion' | 'encuentro' | 'sermon';
  paso: 'pasaje' | 'idea' | 'bosquejo' | 'revisar';
  plantilla?: string;
  desde?: number;
  hasta?: number;
  borrador?: string;
  /** Si el mensaje empezó desde un tema: lo que la persona quería tratar. */
  situacion?: string;
  /** Solo «corregir»: la revisión que las correcciones aplican. */
  revision?: string;
  /** Solo «borrador» (src/lib/borrador.ts): lo marcado de la investigación, la dirección y los minutos. */
  investigacion?: string;
  direccion?: string;
  minutos?: number;
  /** «cambiar»: lo que la persona pide cambiar. «hoja»: lo que pregunta mientras escribe en la hoja libre. */
  pedido?: string;
};

/** Herramientas de un capítulo inspiradas en NotebookLM: resumen en audio, tarjetas de repaso y mapa mental. */
export type Herramienta = 'podcast' | 'tarjetas' | 'mapa' | 'repaso' | 'quien' | 'mentira' | 'ruleta';

type Request = {
  book?: string;
  chapter?: number;
  /** La historia de una palabra del catálogo (src/lib/palabras.ts), en lugar de un pasaje */
  palabra?: string;
  verse?: number;
  /** Varios versículos seguidos: el estudio va de `verse` a `hasta`. */
  hasta?: number;
  word?: number;
  messages: Turn[];
  taller?: TallerRequest;
  herramienta?: Herramienta;
  /** Pregunta durante el pódcast (src/lib/podcastPreguntas.ts): la intervención que sonaba al pausar. */
  momento?: string;
  enfoque?: Enfoque;
  /** Pedir otra versión de la herramienta en vez de la que ya está guardada */
  nueva?: boolean;
  /** Del sermón a tu semana: las notas del sermón para preparar cinco días (src/lib/semanas.ts). */
  semana?: { notas: string; desde?: number; hasta?: number; predicador?: string };
  /** El Taller desde un tema, todavía sin pasaje: lo que la persona quiere tratar (src/lib/tallerTema.ts). */
  tema?: {
    texto: string;
    tipo: 'reflexion' | 'encuentro' | 'sermon';
    preparar?: boolean;
    /** Un estudio profundo convertido en mensaje (src/lib/estudioASermon.ts). */
    estudio?: { cita: string; texto: string; preguntas: { pregunta: string; respuesta: string }[] };
    /** Videos de YouTube que compartió, con la transcripción si la tiene (src/lib/videos.ts). */
    videos?: { url: string; transcripcion?: string }[];
  };
  /** La versión que lee la persona: la IA cita esa (o la RV1909 si es una con derechos; ver api/_investigar.ts). */
  version?: string;
  /** Una pregunta frecuente del pasaje (src/lib/senales.ts): su respuesta es la misma para todos. */
  frecuente?: number;
  /** Una pregunta libre desde el buscador (src/lib/preguntar.ts); con «preparada», una de las que muchos hacen. */
  pregunta?: { texto: string; nivel: 'sencillo' | 'fondo'; preparada?: string };
};

/** Los dos modos de la pestaña de estudio: un devocional guiado o el estudio profundo del texto. */
export type Enfoque = 'devocional' | 'profundo';

/**
 * La historia de una palabra y la respuesta a una pregunta que muchos hacen ya preparadas se leen sin cuenta: la llave
 * va solo si hay sesión (el servidor la pide si hay que prepararla).
 */
async function palabraHeaders(): Promise<Record<string, string>> {
  requireConnection();
  const llave = await sessionKey();
  return {
    'Content-Type': 'application/json',
    'X-Idioma': idiomaActual(),
    [CABECERA_PROTOCOLO]: String(PROTOCOLO),
    ...(llave && { Authorization: `Bearer ${llave}` }),
  };
}

/**
 * Los mensajes de tope diario de la IA (la lámpara o los estudios nuevos, api/_cuenta.ts). Donde se muestran, la web
 * invita con calma a sembrar en Zarza (/sostener); en la app nativa no, por las reglas de pago de las tiendas.
 */
export const TOPES = new Set<string>();
export const esTope = (error: string | null | undefined) => !!error && TOPES.has(error);

/**
 * Por qué no salió el devocional. Antes todo contaba como «la IA falló», y el 22 y 23 de diciembre salieron 2 fallos
 * por día sin ningún error en el servidor (Quilate): lo más probable, personas sin cuenta en un pasaje sin preparar.
 */
export function pasoDelFallo(error: string | null | undefined) {
  if (error === NEEDS_ACCOUNT) return 'sin-cuenta';
  if (error === NEEDS_CONNECTION) return 'sin-red';
  if (esTope(error)) return 'tope';
  return 'ia-fallo';
}

export const CORTADA = 'La respuesta se cortó antes de llegar. Inténtalo de nuevo.';
// Al volver a la app, cada cuánto se pregunta por la respuesta que siguió en el servidor, y hasta cuándo (la función
// puede durar 5 minutos).
const REANUDAR_CADA_MS = 2500;
const REANUDAR_HASTA_MS = 7 * 60_000;

/** Un UUID v4 para «seguir». */
function nuevoId() {
  const b = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(b);
  else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const esperar = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => (clearTimeout(t), resolve()), { once: true });
  });

/** En la web, espera a que la página se vea otra vez: en segundo plano no vale la pena preguntar. */
const visible = (signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (typeof document === 'undefined' || document.visibilityState !== 'hidden') return resolve();
    const listo = () => {
      if (document.visibilityState === 'hidden') return;
      document.removeEventListener('visibilitychange', listo);
      resolve();
    };
    document.addEventListener('visibilitychange', listo);
    signal?.addEventListener('abort', () => (document.removeEventListener('visibilitychange', listo), resolve()), { once: true });
  });

type Fila = { texto: string; fuentes: Source[]; pasos: Paso[]; error: string | null; terminada: boolean; firma?: string };

/**
 * La conexión se cortó (la persona cambió de app o bloqueó la pantalla), pero la IA siguió en el servidor
 * (api/_reanudar.ts): se recoge lo que lleva escrito hasta que termina. Si el servidor no la tiene, falla como antes.
 */
async function recoger(
  id: string,
  headers: Record<string, string>,
  onUpdate: (text: string, sources: Source[], pasos: Paso[]) => void,
  signal: AbortSignal | undefined,
  original: unknown,
): Promise<{ text: string; sources: Source[]; pasos?: Paso[]; firma?: string }> {
  const hasta = Date.now() + REANUDAR_HASTA_MS;
  let faltas = 0;
  let fila: Fila | null = null;
  while (Date.now() < hasta && !signal?.aborted) {
    await visible(signal);
    if (signal?.aborted) break;
    let res: Response;
    try {
      res = await fetch(`${API}/api/estudiar`, { method: 'POST', headers, body: JSON.stringify({ reanudar: id }), signal });
    } catch {
      // Todavía sin red al volver: se intenta otra vez.
      await esperar(REANUDAR_CADA_MS, signal);
      continue;
    }
    if (res.status === 401) aiDenied();
    if (res.status === 404) {
      // La pregunta no llegó al servidor (o la base falló): no hay nada que recoger.
      if (++faltas >= 3) break;
    } else if (res.ok) {
      fila = (await res.json().catch(() => null)) as Fila | null;
      if (fila) {
        onUpdate(fila.texto, fila.fuentes ?? [], fila.pasos ?? []);
        if (fila.terminada) {
          if (fila.error) throw new Error(fila.error);
          if (!fila.texto.trim()) throw new Error(CORTADA);
          return { text: fila.texto, sources: fila.fuentes ?? [], ...(fila.pasos?.length && { pasos: fila.pasos }), ...(fila.firma && { firma: fila.firma }) };
        }
      }
    }
    await esperar(REANUDAR_CADA_MS, signal);
  }
  if (signal?.aborted) throw Object.assign(new Error('Aborted'), { name: 'AbortError' });
  // No terminó a tiempo: si llegó algo, la app lo deja marcado como cortado.
  throw fila?.texto.trim() || !(original instanceof Error) ? new Error(CORTADA) : original;
}

/**
 * Si no llega nada en este tiempo, la conexión murió sin avisar (en Android pasa al salir de la app y volver): el
 * servidor manda un latido cada 10 s aunque la IA esté pensando, así que tanto silencio ya no es espera.
 */
const SILENCIO_MS = 45_000;

/** Lo leído antes de que llegue algo, o null si pasan «ms» sin nada (y entonces se cierra la lectura). */
async function leerConLimite<T>(reader: ReadableStreamDefaultReader<T>, ms: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const silencio = new Promise<null>((r) => (timer = setTimeout(() => r(null), ms)));
  try {
    const leido = await Promise.race([reader.read(), silencio]);
    if (leido === null) reader.cancel().catch(() => {});
    return leido;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Llama a onUpdate con el texto, las fuentes y lo consultado, acumulados, cada vez que llega algo nuevo.
 * Con «compartida» (lo que el servidor prepara una vez para todos: el pódcast, las herramientas) no se recoge con
 * «reanudar»: si se corta, quien llama lo vuelve a pedir y el servidor entrega lo guardado o espera a la preparación
 * que sigue en marcha (api/_preparando.ts).
 */
export async function askStudy(
  req: Request,
  onUpdate: (text: string, sources: Source[], pasos: Paso[], ayuda: boolean) => void,
  signal?: AbortSignal,
  opciones: { compartida?: boolean } = {},
): Promise<{ text: string; sources: Source[]; pasos?: Paso[]; firma?: string; ayuda?: true }> {
  // La IA empieza con MARCA_AYUDA cuando nota que la persona está en peligro (src/lib/ayudaCrisis.ts): nunca se enseña,
  // y una vez vista se queda aunque la corrección de citas devuelva el texto sin ella.
  let ayuda = false;
  const limpiar = (texto: string) => {
    const r = quitarMarcaAyuda(texto);
    ayuda ||= r.ayuda;
    return r.texto;
  };
  const r = await askStudyCrudo(req, (text, sources, pasos) => onUpdate(limpiar(text), sources, pasos, ayuda), signal, opciones);
  const text = limpiar(r.text);
  return ayuda ? { ...r, text, ayuda: true } : { ...r, text };
}

async function askStudyCrudo(
  req: Request,
  onUpdate: (text: string, sources: Source[], pasos: Paso[]) => void,
  signal?: AbortSignal,
  { compartida = false }: { compartida?: boolean } = {},
): Promise<{ text: string; sources: Source[]; pasos?: Paso[]; firma?: string }> {
  // El Espacio Niños no usa IA: la Biblia se escucha y se conversa con un adulto.
  if (getSettings().modo === 'ninos') throw new Error('En el Espacio Niños no hay IA. Pregúntale a un adulto: ¡conversen juntos!');
  // El primer devocional de un pasaje también: casi siempre ya está preparado (el de Hoy es el mismo para todos), y sin
  // cuenta se lee igual; si hay que prepararlo, el servidor pide la cuenta (Mike, 2026-12-21: la mayoría llegaba a
  // «Medita» sin cuenta y se iba ante la pantalla de entrar).
  const devocionalGuardado =
    req.enfoque === 'devocional' && !req.messages.length && !req.taller && !req.herramienta && !req.semana && req.word === undefined && !req.nueva;
  // Con cuenta sigue como siempre (con el permiso antes de la IA, por si hay que prepararlo).
  const sinCuenta = devocionalGuardado && !(await sessionKey());
  const headers = req.palabra || (req.pregunta?.preparada && !req.messages.length) || sinCuenta ? await palabraHeaders() : await aiHeaders();
  // Con cuenta, la respuesta sigue en el servidor aunque se corte la conexión, y se recoge al volver.
  const seguir = headers.Authorization && !req.palabra && !compartida ? nuevoId() : undefined;
  // Si la persona la detiene (o cierra el estudio), también se detiene en el servidor.
  if (seguir) {
    signal?.addEventListener(
      'abort',
      () => {
        fetch(`${API}/api/estudiar`, { method: 'POST', headers, body: JSON.stringify({ detener: seguir }), keepalive: true }).catch(() => {});
      },
      { once: true },
    );
  }
  let res: Response;
  try {
    res = await fetchPorPartes(`${API}/api/estudiar`, {
      method: 'POST',
      headers,
      // En el Modo Jóvenes la IA escribe para su edad (ver JOVENES_SYSTEM en api/estudiar.ts).
      body: JSON.stringify({
        ...req,
        // Alternadas y sin pasarse del máximo, aunque lo guardado en el dispositivo venga de una versión vieja.
        messages: recortarVueltas(ordenarVueltas(req.messages) ?? req.messages).map(({ role, text }) => ({ role, text })),
        ...(seguir && { seguir }),
        ...(getSettings().modo === 'jovenes' ? { publico: 'jovenes' } : {}),
        // Las preguntas sobre el pasaje pueden ayudar a otros, limpias y sin nombre. Nunca en el Modo Jóvenes.
        ...(getSettings().modo === 'general' && getSettings().compartirPreguntas && req.messages.length > 0 && !req.taller && !req.semana && !req.tema && !req.pregunta
          ? { compartir: true }
          : {}),
      }),
      signal,
    });
  } catch (e) {
    if (signal?.aborted || !seguir) throw e;
    return recoger(seguir, headers, onUpdate, signal, e);
  }
  if (res.status === 401) aiDenied();
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const mensaje: string = body?.error ?? `No se pudo generar el estudio (${res.status})`;
    if (body?.sembrar) TOPES.add(mensaje);
    throw new Error(mensaje);
  }

  let text = '';
  const sources: Source[] = [];
  const pasos: Paso[] = [];
  let failure: string | null = null;
  let terminada = false;
  let firma: string | undefined;
  const handle = (line: string) => {
    if (!line.trim()) return;
    const event = JSON.parse(line) as Event;
    if (event.type === 'text') text += event.text;
    else if (event.type === 'correccion') text = event.text;
    else if (event.type === 'source') sources.push({ n: event.n, label: event.label, ref: event.ref, url: event.url, nota: event.nota });
    else if (event.type === 'paso') pasos.push({ tipo: event.tipo, texto: event.texto });
    else if (event.type === 'error') failure = event.message;
    if (event.type === 'done' && typeof event.firma === 'string') firma = event.firma;
    if (event.type === 'done' || event.type === 'error') terminada = true;
  };

  // La pantalla se redibuja a un ritmo que el teléfono aguanta, aunque lleguen muchas palabras por segundo.
  const avisar = aRitmo(onUpdate);
  try {
    const reader = res.body?.getReader?.();
    if (reader) {
      const decoder = new TextDecoder();
      let buffer = '';
      for (;;) {
        const leido = await leerConLimite(reader, SILENCIO_MS);
        if (!leido) throw new Error(CORTADA);
        const { done, value } = leido;
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        lines.forEach(handle);
        avisar(text, [...sources], [...pasos]);
      }
      handle(buffer);
    } else {
      // Sin lectura por partes (no debería pasar: en el teléfono se usa expo/fetch): se muestra al terminar.
      (await res.text()).split('\n').forEach(handle);
    }
  } catch (e) {
    avisar.cancelar();
    // Se cortó a mitad (en el teléfono, al cambiar de app): la IA siguió en el servidor.
    if (signal?.aborted || !seguir) throw e;
    return recoger(seguir, headers, onUpdate, signal, e);
  }
  avisar.cancelar();
  // La conexión se cerró sin «done» (el servidor llegó a su tiempo máximo, un proxy la cortó): se busca lo guardado.
  if (!terminada && seguir && !signal?.aborted) return recoger(seguir, headers, onUpdate, signal, new Error(CORTADA));
  // Lo compartido se guarda entero o nada: una parte no sirve, se vuelve a pedir.
  if (!terminada && compartida) throw new Error(CORTADA);
  onUpdate(text, [...sources], [...pasos]);
  if (failure) throw new Error(failure);
  // La conexión se cerró sin decir nada: no es una respuesta. Sin esto quedaba una respuesta vacía guardada en la
  // conversación y las preguntas siguientes fallaban.
  if (!text.trim()) throw new Error(CORTADA);
  return { text, sources, ...(pasos.length && { pasos }), ...(firma && { firma }) };
}
