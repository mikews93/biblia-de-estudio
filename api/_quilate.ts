// Trazas hacia Quilate, la plataforma propia donde se revisa lo que responde la IA de cada app.
// Con QUILATE_KEY y QUILATE_URL cada respuesta de la IA sale como una traza (la pregunta, cada vuelta con su modelo y
// tokens, cada herramienta), y los avisos y errores de la consola van a sus registros (30 días). Sin ellas no hace nada. Nada de lo que le pase a Quilate frena ni tumba la app.
//
// La clase es una copia de la librería de Quilate (sdk-ts/src/index.ts): cuando Quilate la publique como paquete, este
// archivo se queda solo con la parte de «Zarza» del final. No se edita aquí: se cambia en Quilate y se vuelve a copiar.
import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';

import { waitUntil } from './_seguir';

export type SpanKind = 'model' | 'tool' | 'retrieval' | 'chain';
/** Un paso tal como viaja a `/v1/ingest`. */
export interface SpanPayload {
  id: string; traceId: string; parentId: string | null; kind: SpanKind; name: string; startedAt: string; endedAt: string;
  input: unknown; output: unknown; model: string | null;
  inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number; error: string | null;
  sessionId: string | null; fn: string | null; appVersion: string | null; environment: string | null; promptHash: string | null;
}
/** Manda un lote y devuelve el código de respuesta. */
/** `dropped`: pasos que se perdieron desde el último envío que llegó; Quilate los muestra en la salud de la llegada. */
export type Transport = (url: string, key: string, spans: readonly SpanPayload[], dropped?: number) => Promise<number>;

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';
/** Un renglón tal como viaja a `/v1/logs` (ADR 0008). */
export interface LogPayload { at: string; level: LogLevel; message: string; source?: string; attrs?: Record<string, unknown>; traceId?: string; requestId?: string }
export type LogTransport = (url: string, key: string, lines: readonly LogPayload[]) => Promise<number>;
type ConsoleLike = Partial<Record<'log' | 'info' | 'warn' | 'error' | 'debug', (...args: unknown[]) => void>>;

export interface SpanOptions {
  kind: SpanKind;
  /** Solo en la raíz: para usar el id de la petición de la app como id de la traza. */
  traceId?: string;
  sessionId?: string; fn?: string; appVersion?: string; environment?: string;
  model?: string; input?: unknown; promptHash?: string;
}
export interface QuilateOptions {
  key: string | undefined; url: string | undefined; transport?: Transport;
  flushIntervalMs?: number; maxBatch?: number; maxQueue?: number; maxRetries?: number; retryDelayMs?: number;
  appVersion?: string; environment?: string;
  /** Cómo viajan los registros; por defecto, HTTP a `/v1/logs`. */
  logTransport?: LogTransport;
  /** La fuente que llevan los registros si no dicen otra (por ejemplo «api» o «worker»). */
  source?: string;
}

const INGEST_PATH = '/v1/ingest';
const LOGS_PATH = '/v1/logs';
/** Lo que acepta Quilate por lote y por mensaje. */
const MAX_LOG_BATCH = 200;
const MAX_LOG_MESSAGE = 4000;
const HTTP_TIMEOUT_MS = 5000;
const MAX_ERROR_CHARS = 2000;
const TOO_MANY_REQUESTS = 429;

const httpTransport: Transport = async (url, key, spans, dropped = 0) => {
  const res = await fetch(url, {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
    body: JSON.stringify(dropped > 0 ? { spans, dropped } : { spans }), signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
  });
  return res.status;
};

const httpLogTransport: LogTransport = async (url, key, lines) => {
  const res = await fetch(url, {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
    body: JSON.stringify({ lines }), signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
  });
  return res.status;
};

/** Tacha lo que parece una llave, un token o la contraseña de una dirección. La misma regla de Quilate (`packages/core/src/logs.ts`). */
const MARK = '[tachado]';
const SECRET_PATTERNS: [RegExp, string][] = [
  [/Bearer\s+[A-Za-z0-9._~+/=-]+/g, MARK],
  [/\bquilate_(?:sk|at|rt)_[A-Za-z0-9_-]+/g, MARK],
  [/\b(?:sk|rk|pk)-[A-Za-z0-9_-]{16,}/g, MARK],
  [/\bAIza[0-9A-Za-z_-]{30,}/g, MARK],
  [/\b(?:ghp|gho|ghs|github_pat|xox[abps])_[A-Za-z0-9_-]{16,}/g, MARK],
  [/(\/\/[^:/\s@]+:)[^@\s/]+@/g, `$1${MARK}@`],
];
export const redactSecrets = (text: string): string => SECRET_PATTERNS.reduce((value, [pattern, replacement]) => value.replace(pattern, replacement), text);
const redactDeep = (value: unknown): unknown =>
  typeof value === 'string' ? redactSecrets(value)
    : Array.isArray(value) ? value.map(redactDeep)
      : typeof value === 'object' && value !== null ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, redactDeep(v)]))
        : value;
/** Lo que se pasa a `console` como un solo texto: los errores con su nombre, los objetos como JSON. */
const describeArg = (value: unknown): string => {
  if (typeof value === 'string') return value;
  if (value instanceof Error) return `${value.name}: ${value.message}`;
  try { return JSON.stringify(value) ?? String(value); } catch { return String(value); }
};

/** Copia el valor como JSON en el momento. Lo que no es JSON se guarda como texto en vez de romper la llamada. */
function snapshot(value: unknown): unknown {
  if (value === undefined || value === null) return null;
  try {
    return stripMedia(JSON.parse(JSON.stringify(value, (_key, inner: unknown) => (typeof inner === 'bigint' ? inner.toString() : inner))) as unknown);
  } catch {
    return String(value);
  }
}

/**
 * Video, audio e imágenes pegados (data URL o base64) no viajan: pesan megas y Quilate no los guarda.
 * Se cambian por una marca con su tipo y su peso; un enlace se deja, y la pantalla lo muestra como miniatura.
 * La misma regla que aplica Quilate al recibir (`packages/core/src/media.ts`).
 */
const MIN_INLINE_MEDIA_CHARS = 1024;
const DATA_URL = /^data:([\w.+-]+\/[\w.+-]+)?(?:;[\w=.+-]+)*;base64,/;
const BASE64 = /^[A-Za-z0-9+/\r\n]+=*$/;
const MIME_FIELDS = ['media_type', 'mime_type', 'mimeType', 'mime', 'type'] as const;
const decodedBytes = (base64: string) => Math.floor(base64.replace(/[\r\n=]/g, '').length * 3 / 4);
function stripMedia(value: unknown, holder: Record<string, unknown> | null = null): unknown {
  if (typeof value === 'string') {
    if (value.length < MIN_INLINE_MEDIA_CHARS) return value;
    const dataUrl = DATA_URL.exec(value);
    if (dataUrl) return { $quilate: 'media', mime: dataUrl[1] ?? null, bytes: decodedBytes(value.slice(dataUrl[0].length)) };
    if (!BASE64.test(value)) return value;
    const mime = MIME_FIELDS.map((field) => holder?.[field]).find((inner): inner is string => typeof inner === 'string' && inner.includes('/')) ?? null;
    return { $quilate: 'media', mime, bytes: decodedBytes(value) };
  }
  if (Array.isArray(value)) return value.map((item) => stripMedia(item));
  if (typeof value === 'object' && value !== null) {
    const record = value as Record<string, unknown>;
    return Object.fromEntries(Object.entries(record).map(([key, inner]) => [key, stripMedia(inner, record)]));
  }
  return value;
}

/** Un paso en curso. La app le pone la salida y los tokens antes de terminar. */
export class Span {
  output: unknown = null;
  error: string | null = null;
  inputTokens = 0;
  outputTokens = 0;
  cacheReadTokens = 0;
  cacheWriteTokens = 0;
  /** @internal */
  constructor(
    readonly id: string, readonly traceId: string, readonly parentId: string | null, readonly name: string, readonly kind: SpanKind,
    readonly inherited: { sessionId: string | null; fn: string | null; appVersion: string | null; environment: string | null },
    readonly model: string | null, readonly promptHash: string | null, readonly input: unknown, readonly startedAt: Date,
  ) {}
}

export class Quilate {
  readonly enabled: boolean;
  /** Pasos que no llegaron a Quilate: cola llena, cliente cerrado o Quilate caído tras los reintentos. */
  dropped = 0;
  /** Lo perdido que Quilate todavía no sabe: va en el siguiente envío que llegue. */
  private unreported = 0;
  private readonly key: string;
  private readonly url: string;
  private readonly transport: Transport;
  private readonly flushIntervalMs: number;
  private readonly maxBatch: number;
  private readonly maxQueue: number;
  private readonly maxRetries: number;
  private readonly retryDelayMs: number;
  private readonly defaults: { appVersion: string | null; environment: string | null };
  private readonly current = new AsyncLocalStorage<Span>();
  private queue: SpanPayload[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private sending: Promise<void> = Promise.resolve();
  private closing = false;
  private lastStart = 0;
  /** Renglones que no llegaron a Quilate (cola llena o Quilate caído tras los reintentos). */
  droppedLogs = 0;
  private readonly logsUrl: string;
  private readonly logTransport: LogTransport;
  private readonly source: string | null;
  private logQueue: LogPayload[] = [];
  private logTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(options: QuilateOptions) {
    this.enabled = Boolean(options.key && options.url);
    this.key = options.key ?? '';
    this.url = (options.url ?? '').replace(/\/+$/, '') + INGEST_PATH;
    this.transport = options.transport ?? httpTransport;
    this.logsUrl = (options.url ?? '').replace(/\/+$/, '') + LOGS_PATH;
    this.logTransport = options.logTransport ?? httpLogTransport;
    this.source = options.source ?? null;
    this.flushIntervalMs = options.flushIntervalMs ?? 1000;
    this.maxBatch = options.maxBatch ?? 100;
    this.maxQueue = options.maxQueue ?? 10_000;
    this.maxRetries = options.maxRetries ?? 4;
    this.retryDelayMs = options.retryDelayMs ?? 500;
    this.defaults = { appVersion: options.appVersion ?? null, environment: options.environment ?? null };
  }

  /** Lee QUILATE_KEY y QUILATE_URL. Si falta alguna, el cliente queda apagado y no hace nada. */
  static fromEnv(options: Omit<QuilateOptions, 'key' | 'url'> = {}, env: Record<string, string | undefined> = process.env): Quilate {
    return new Quilate({ ...options, key: env.QUILATE_KEY, url: env.QUILATE_URL });
  }

  /** Corre `work` como un paso. Los pasos que se abran adentro quedan como sus hijos. El error de `work` sigue su camino. */
  async span<T>(name: string, options: SpanOptions, work: (span: Span) => T | Promise<T>): Promise<T> {
    const parent = this.current.getStore() ?? null;
    const span = new Span(
      randomUUID().replaceAll('-', ''), options.traceId ?? parent?.traceId ?? randomUUID().replaceAll('-', ''), parent?.id ?? null, name, options.kind,
      {
        sessionId: options.sessionId ?? parent?.inherited.sessionId ?? null, fn: options.fn ?? parent?.inherited.fn ?? null,
        appVersion: options.appVersion ?? parent?.inherited.appVersion ?? this.defaults.appVersion,
        environment: options.environment ?? parent?.inherited.environment ?? this.defaults.environment,
      },
      options.model ?? null, options.promptHash ?? null, this.enabled ? snapshot(options.input) : null, this.nextStart(),
    );
    const clock = performance.now();
    try {
      return await this.current.run(span, () => work(span));
    } catch (error) {
      if (span.error === null) span.error = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
      throw error;
    } finally {
      // El final sale del reloj monótono: nunca queda antes del comienzo aunque cambie la hora del sistema.
      this.record(span, new Date(span.startedAt.getTime() + Math.max(0, Math.round(performance.now() - clock))));
    }
  }

  /**
   * Guarda un renglón en los registros de Quilate (ADR 0008). Si hay un paso abierto, lleva su traza.
   * Nunca lanza: si Quilate no responde, se cuenta en `droppedLogs` y la app sigue.
   */
  log(level: LogLevel, message: string, attrs?: Record<string, unknown>, options: { source?: string; requestId?: string; traceId?: string } = {}): void {
    if (!this.enabled) return;
    try {
      if (this.closing || this.logQueue.length >= this.maxQueue) { this.droppedLogs += 1; return; }
      const traceId = options.traceId ?? this.current.getStore()?.traceId;
      const source = options.source ?? this.source;
      const line: LogPayload = { at: new Date().toISOString(), level, message: redactSecrets(String(message || '(vacío)')).slice(0, MAX_LOG_MESSAGE) };
      if (source) line.source = source;
      if (attrs && Object.keys(attrs).length > 0) line.attrs = redactDeep(snapshot(attrs)) as Record<string, unknown>;
      if (traceId) line.traceId = traceId;
      if (options.requestId) line.requestId = options.requestId;
      this.logQueue.push(line);
      if (this.logQueue.length >= MAX_LOG_BATCH) this.drainLogs();
      else if (!this.logTimer) {
        this.logTimer = setTimeout(() => { this.logTimer = null; this.drainLogs(); }, this.flushIntervalMs);
        (this.logTimer as { unref?: () => void }).unref?.();
      }
    } catch {
      this.droppedLogs += 1;
    }
  }

  /**
   * Hace que `console` también mande a Quilate, sin dejar de mostrar. Devuelve cómo quitarlo.
   * Por defecto manda `info`, `warn` y `error` (`console.log` cuenta como `info`).
   */
  captureConsole(target: ConsoleLike = console as unknown as ConsoleLike, options: { levels?: LogLevel[]; ignore?: RegExp[] } = {}): () => void {
    const levels = new Set<LogLevel>(options.levels ?? ['info', 'warn', 'error']);
    const methods = { log: 'info', info: 'info', warn: 'warn', error: 'error', debug: 'debug' } as const;
    const originals: ConsoleLike = {};
    for (const [method, level] of Object.entries(methods) as [keyof ConsoleLike, LogLevel][]) {
      const original = target[method];
      if (!original || !levels.has(level)) continue;
      originals[method] = original;
      target[method] = (...args: unknown[]) => {
        original.apply(target, args);
        const message = args.map(describeArg).join(' ');
        if (!options.ignore?.some((pattern) => pattern.test(message))) this.log(level, message);
      };
    }
    return () => { Object.assign(target, originals); };
  }

  /** Manda lo pendiente y deja de aceptar pasos. Llamarlo al apagar la app. */
  async close(): Promise<void> {
    this.closing = true;
    await this.flush();
  }

  /** Manda lo pendiente sin cerrar. En una función sin servidor el temporizador no llega a correr: llamarlo al terminar cada petición. */
  async flush(): Promise<void> {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    if (this.logTimer) { clearTimeout(this.logTimer); this.logTimer = null; }
    this.drain();
    this.drainLogs();
    await this.sending;
  }

  /** Quilate ordena los pasos por su inicio, al milisegundo: dos seguidos en el mismo milisegundo perderían su orden. */
  private nextStart(): Date {
    this.lastStart = Math.max(Date.now(), this.lastStart + 1);
    return new Date(this.lastStart);
  }

  // Lo que sigue no debe lanzar nunca hacia la app.

  private record(span: Span, endedAt: Date): void {
    if (!this.enabled) return;
    try {
      if (this.closing || this.queue.length >= this.maxQueue) { this.lose(1); return; }
      this.queue.push({
        id: span.id, traceId: span.traceId, parentId: span.parentId, kind: span.kind, name: span.name,
        startedAt: span.startedAt.toISOString(), endedAt: endedAt.toISOString(),
        input: span.input, output: snapshot(span.output), model: span.model,
        inputTokens: Math.trunc(span.inputTokens || 0), outputTokens: Math.trunc(span.outputTokens || 0),
        cacheReadTokens: Math.trunc(span.cacheReadTokens || 0), cacheWriteTokens: Math.trunc(span.cacheWriteTokens || 0),
        error: span.error ? span.error.slice(0, MAX_ERROR_CHARS) : null, ...span.inherited, promptHash: span.promptHash,
      });
      if (this.queue.length >= this.maxBatch) this.drain();
      else if (!this.timer) {
        this.timer = setTimeout(() => { this.timer = null; this.drain(); }, this.flushIntervalMs);
        // El temporizador no mantiene viva la app: si termina, lo pendiente sale con `close()`.
        (this.timer as { unref?: () => void }).unref?.();
      }
    } catch {
      this.lose(1);
    }
  }

  private lose(count: number): void {
    this.dropped += count;
    this.unreported += count;
  }

  /** Saca la cola en lotes, uno tras otro, para que lleguen en orden. */
  private drain(): void {
    while (this.queue.length > 0) {
      const batch = this.queue.splice(0, this.maxBatch);
      this.sending = this.sending.then(() => this.send(batch));
    }
  }

  private drainLogs(): void {
    while (this.logQueue.length > 0) {
      const batch = this.logQueue.splice(0, MAX_LOG_BATCH);
      this.sending = this.sending.then(() => this.sendLogs(batch));
    }
  }

  private async sendLogs(batch: LogPayload[]): Promise<void> {
    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      let status = 0;
      try { status = await this.logTransport(this.logsUrl, this.key, batch); } catch { /* se reintenta */ }
      if (status >= 200 && status < 300) return;
      if (!(status === 0 || status === TOO_MANY_REQUESTS || status >= 500) || attempt === this.maxRetries) break;
      await new Promise((resolve) => setTimeout(resolve, this.retryDelayMs * 2 ** attempt));
    }
    this.droppedLogs += batch.length;
  }

  private async send(batch: SpanPayload[]): Promise<void> {
    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      let status = 0; // sin red: se reintenta
      const report = this.unreported;
      try { status = await this.transport(this.url, this.key, batch, report); } catch { /* se reintenta */ }
      if (status >= 200 && status < 300) { this.unreported -= report; return; }
      // Una llave mala o un lote mal formado no mejoran al reintentar; una caída o un «más despacio», sí.
      if (!(status === 0 || status === TOO_MANY_REQUESTS || status >= 500) || attempt === this.maxRetries) break;
      await new Promise((resolve) => setTimeout(resolve, this.retryDelayMs * 2 ** attempt));
    }
    this.lose(batch.length);
  }
}

// ── Zarza ──

/** El cliente de todas las funciones. En Vercel el temporizador no llega a correr: cada función llama a `enviarTrazas()` al terminar. */
export const quilate = Quilate.fromEnv({ environment: process.env.VERCEL_ENV, appVersion: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7), maxRetries: 2, source: 'api' });

/**
 * Registros (ADR 0008 de Quilate): Zarza no usa Observability Plus de Vercel (se sacó el 2026-12-19 por costo), así que
 * Vercel guarda los registros de las funciones solo 3 días. Todo lo que se escribe en la consola (log, warn y error)
 * también va a Quilate, que lo guarda 30 días. Los avisos y errores salen en cuanto se escriben; `console.log` sale con
 * las trazas, después de responder. Lo que parece una llave sale tachado.
 */
// El aviso de Node al arrancar en frío («ExperimentalWarning: vm.USE_MAIN_CONTEXT…») sale por console.error en cada
// función y tapaba los errores de verdad: se queda en Vercel y no va a Quilate.
const quitarCaptura = quilate.captureConsole(console, { levels: ['info', 'warn', 'error'], ignore: [/^\(node:\d+\) ExperimentalWarning:/] });
const conEnvio = (['warn', 'error'] as const).map((metodo) => {
  const anterior = console[metodo];
  console[metodo] = (...partes: unknown[]) => { anterior.apply(console, partes); waitUntil(quilate.flush()); };
  return () => { console[metodo] = anterior; };
});
/** Devuelve la consola a como estaba (para las pruebas). */
export function dejarDeRegistrar() { for (const quitar of conEnvio) quitar(); quitarCaptura(); }

/** Manda lo pendiente después de responder, sin hacer esperar a la persona. */
export const enviarTrazas = () => waitUntil(quilate.flush());

/** Lo más largo que se guarda de un texto: un encargo o una respuesta caben de sobra. */
export const MAX_TEXTO_TRAZA = 12_000;

/** Texto corto para la traza: lo escrito, sin los documentos del pasaje (son siempre los mismos y pesan cientos de KB). */
export function textoDe(content: unknown): string {
  if (typeof content === 'string') return content.slice(0, MAX_TEXTO_TRAZA);
  if (!Array.isArray(content)) return '';
  return content
    .filter((bloque): bloque is { type: 'text'; text: string } => !!bloque && typeof bloque === 'object' && (bloque as { type?: unknown }).type === 'text' && typeof (bloque as { text?: unknown }).text === 'string')
    .map((bloque) => bloque.text)
    .join('')
    .slice(0, MAX_TEXTO_TRAZA);
}

/** Lo que una llamada a la IA deja en su traza: lo que respondió y los tokens que contó el proveedor. */
export interface Uso {
  salida: unknown;
  entrada?: number | null;
  salidaTokens?: number | null;
  cacheLeido?: number | null;
  cacheEscrito?: number | null;
}

/** Recorta un texto para la traza; lo demás va tal cual. */
const corto = (valor: unknown) => (typeof valor === 'string' ? valor.slice(0, MAX_TEXTO_TRAZA) : valor);

/**
 * Una llamada a la IA como un paso de tipo «model». Si no hay una traza abierta, es una traza sola y sale al terminar;
 * si la hay (una respuesta de /api/estudiar, una búsqueda), queda dentro de ella.
 */
export async function trazarIA<R>(
  nombre: string,
  pedido: { fn: string; model: string; input: unknown },
  llamar: () => Promise<R>,
  leer: (respuesta: R) => Uso,
): Promise<R> {
  try {
    return await quilate.span(nombre, { kind: 'model', fn: pedido.fn, model: pedido.model, input: corto(pedido.input) }, async (paso) => {
      const respuesta = await llamar();
      const uso = leer(respuesta);
      paso.output = corto(uso.salida);
      paso.inputTokens = uso.entrada ?? 0;
      paso.outputTokens = uso.salidaTokens ?? 0;
      paso.cacheReadTokens = uso.cacheLeido ?? 0;
      paso.cacheWriteTokens = uso.cacheEscrito ?? 0;
      return respuesta;
    });
  } finally {
    enviarTrazas();
  }
}

/** Lo que importa de un mensaje de Claude, venga de `messages.create`, de `beta.messages.create` o de un stream. */
export interface MensajeClaude {
  content: readonly { type: string; text?: string; name?: string; input?: unknown }[];
  usage?: {
    input_tokens?: number | null;
    output_tokens?: number | null;
    cache_read_input_tokens?: number | null;
    cache_creation_input_tokens?: number | null;
  } | null;
}

/** El texto que escribió Claude; si respondió con herramientas, lo que le pasó a cada una. */
export function usoDeClaude(mensaje: MensajeClaude): Uso {
  const herramientas = mensaje.content.filter((bloque) => bloque.type === 'tool_use');
  return {
    salida: herramientas.length ? Object.fromEntries(herramientas.map((bloque) => [bloque.name, bloque.input])) : textoDe(mensaje.content),
    entrada: mensaje.usage?.input_tokens,
    salidaTokens: mensaje.usage?.output_tokens,
    cacheLeido: mensaje.usage?.cache_read_input_tokens,
    cacheEscrito: mensaje.usage?.cache_creation_input_tokens,
  };
}

/** Una llamada a Claude con su traza. `llamar` devuelve el mensaje final (en un stream, `finalMessage()`). */
export const conClaude = <R extends MensajeClaude>(nombre: string, pedido: { fn: string; model: string; input: unknown }, llamar: () => Promise<R>) =>
  trazarIA(nombre, pedido, llamar, usoDeClaude);
