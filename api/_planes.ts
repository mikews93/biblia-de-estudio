// Planes que crea la gente (src/lib/planUsuario.ts). Pedido de Mike, 2026-12-17: abrir la creación de planes y una
// pantalla para descubrir planes, como hace YouVersion.
//
// - Cualquiera con cuenta crea un plan. Nace como borrador privado: se abre con su enlace (zarzabiblia.com/p/CODIGO)
//   o desde un grupo, pero no sale en Descubrir.
// - Para salir en Descubrir se pide publicarlo: la IA lo lee primero (sectas, enseñanza católica, odio, publicidad…)
//   y quien cuida Zarza lo aprueba o no en /cuidar → Planes. Cambiar un plan publicado lo devuelve a revisión.
// - Reportar: con 3 reportes de personas distintas el plan se oculta de Descubrir hasta que alguien lo revise.
// - Privacidad: quien escribe ve cuántos lo empezaron y lo terminaron (desde 3), nunca quiénes. Quien lo empezó
//   conserva su copia aunque el plan se retire.
//
// El guion bajo hace que Vercel no la publique como función: sus acciones van por /api/comunidades (tope de funciones
// del plan Hobby).

import Anthropic from '@anthropic-ai/sdk';
import { randomInt } from 'node:crypto';
import type postgres from 'postgres';

import {
  type Borrador,
  type Estado,
  type PlanUsuario,

  CODIGO_PLAN,
  LETRAS_PLAN,
  MAX_EN_REVISION,
  REPORTES_OCULTAN_PLAN,
  faltasParaPublicar,
  limpiarBorrador,
  planUsuarioId,
} from '../src/lib/planUsuario';
import { MAX_PHOTO_BYTES, imageType, storePhoto } from './_perfil';
import { notifyUser } from './_push';
import { conClaude } from './_quilate';
import { cuidadores, esCuidador } from './_senales';
import { comoPlanUsuario, esCodigoZarza, planJuntos } from '../src/lib/planesJuntos';

export const PLANES_SCHEMA = `
create table if not exists planes_usuario (
  codigo text primary key,
  autor_id uuid references usuarios on delete set null,
  titulo text not null,
  descripcion text not null default '',
  categorias text[] not null default '{}',
  dias jsonb not null,
  estado text not null default 'borrador',
  destacado boolean not null default false,
  motivo text,
  revision_ia jsonb,
  oculto boolean not null default false,
  creado timestamptz not null default now(),
  actualizado timestamptz not null default now(),
  publicado timestamptz
);
create index if not exists planes_usuario_autor on planes_usuario (autor_id);
create index if not exists planes_usuario_estado on planes_usuario (estado);
create table if not exists plan_reportes (
  codigo text not null references planes_usuario on delete cascade,
  usuario_id uuid not null references usuarios on delete cascade,
  motivo text,
  creado timestamptz not null default now(),
  revisado boolean not null default false,
  primary key (codigo, usuario_id)
);
create table if not exists plan_ia (
  usuario_id uuid not null references usuarios on delete cascade,
  dia date not null default current_date,
  n int not null default 0,
  primary key (usuario_id, dia)
);
alter table planes_usuario add column if not exists portada text;
create table if not exists plan_portadas (
  url text primary key,
  usuario_id uuid not null references usuarios on delete cascade,
  ia boolean not null default false,
  creado timestamptz not null default now()
);
create index if not exists plan_portadas_usuario on plan_portadas (usuario_id, creado);
`;

type Sql = ReturnType<typeof postgres>;
type Json = Record<string, unknown>;
type Yo = { id: string; nombre: string; correo?: string | null };
type Ctx = { sql: Sql; body: Json; request: Request };
type Libro = { id: string; name: string; chapters: number };
type Helpers = {
  auth: (sql: Sql, request: Request) => Promise<Yo>;
  quien: (sql: Sql, request: Request) => Promise<Yo | null>;
  fail: (message: string, status?: number) => Error;
  libros: () => Promise<Libro[]>;
  modeloDe: (sql: Sql, usuarioId: string) => Promise<string>;
};

type Fila = {
  codigo: string;
  autor_id: string | null;
  titulo: string;
  descripcion: string;
  categorias: Borrador['categorias'];
  dias: Borrador['dias'];
  estado: Estado;
  destacado: boolean;
  motivo: string | null;
  revision_ia: RevisionIA | null;
  oculto: boolean;
  portada: string | null;
  actualizado: Date;
  publicado: Date | null;
  autor_nombre: string | null;
  autor_iglesia: string | null;
  autor_foto: string | null;
};

/** Lo que dijo la IA al leer el plan antes de la revisión de una persona. */
export type RevisionIA = { veredicto: 'bien' | 'revisar' | 'no'; motivos: string[]; resumen: string };

/** Planes que la IA puede ayudar a armar al día, por cuenta. */
const SUGERENCIAS_DIA = 5;

// Portadas (Mike, 2026-12-17: «que pueda agregarle una imagen o crear una»). Una foto subida pasa por la revisión
// para salir en Descubrir (la IA la mira junto con el texto); las de Zarza y las que se crean con IA, en la misma
// acuarela de las portadas del catálogo (pipeline/planes/portadas.json), no hace falta.
const FOTOS_DIA = 10;
const PORTADAS_IA_DIA = 3;
const PORTADAS_IA_APP_DIA = 40;
const MAX_PORTADA_IA_BYTES = 8_000_000;
const CF_CUENTA = process.env.CLOUDFLARE_ACCOUNT_ID;
const CF_TOKEN = process.env.CLOUDFLARE_AI_API_TOKEN;
// Para las pruebas: una dirección que responde como Cloudflare.
const CF_URL = process.env.PORTADA_IA_URL ?? (CF_CUENTA ? `https://api.cloudflare.com/client/v4/accounts/${CF_CUENTA}/ai/run` : null);
const portadaIALista = () => Boolean(CF_URL && (CF_TOKEN || process.env.PORTADA_IA_URL));
// El mismo estilo «calida» que eligió Mike para las portadas del catálogo (pipeline/planes/portadas.json).
const ESTILO_PORTADA =
  'Cover illustration for a Bible reading plan in a Bible study app. Soft watercolor and gouache on textured paper, delicate loose outlines, warm muted palette (ochre, amber, sienna, soft olive and dusty blue), the same hand as a set of watercolor portraits of Bible people. Painterly and hand-made, clearly an illustration, not a photo and not 3D. A quiet scene or still life of the ancient Middle East with no people in it (no faces, no figures), true to the land and the time (no anachronisms). Calm, hopeful, spacious composition with generous soft sky or wall at the top so a title could sit there. No text, no letters, no border, no frame, no vignette, no white paper margin. Full-bleed: the paint reaches all four edges of the wide canvas.';

/** El gateway devuelve la imagen tal cual o envuelta en JSON (a veces dos veces), en base64 o como URL. */
async function imagenDe(res: Response): Promise<Uint8Array> {
  const tipo = res.headers.get('content-type') ?? '';
  if (!tipo.includes('json')) return new Uint8Array(await res.arrayBuffer());
  const data = (await res.json()) as unknown;
  if ((data as { success?: boolean })?.success === false) throw new Error(`Cloudflare: ${JSON.stringify((data as Json).errors).slice(0, 300)}`);
  const buscar = (n: unknown): string | null => {
    if (typeof n === 'string') return n.startsWith('http') || n.length > 200 ? n : null;
    if (Array.isArray(n)) return n.map(buscar).find(Boolean) ?? null;
    if (n && typeof n === 'object') return Object.values(n).map(buscar).find(Boolean) ?? null;
    return null;
  };
  const x = buscar(data);
  if (!x) throw new Error('Cloudflare no devolvió imagen');
  if (x.startsWith('http')) return new Uint8Array(await (await fetch(x, { signal: AbortSignal.timeout(60_000) })).arrayBuffer());
  return new Uint8Array(Buffer.from(x.split(',').pop()!, 'base64'));
}

async function pintarPortada(escena: string): Promise<Uint8Array> {
  const res = await fetch(CF_URL!, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${CF_TOKEN ?? 'prueba'}`,
      'Content-Type': 'application/json',
      'cf-aig-gateway-id': 'default',
      'cf-aig-collect-log': 'false',
    },
    body: JSON.stringify({ model: 'google/nano-banana-2', input: { prompt: `${ESTILO_PORTADA}\n\nScene: ${escena}`, aspect_ratio: '3:2' } }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!res.ok) throw new Error(`Cloudflare ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return imagenDe(res);
}

const SELECT = (sql: Sql) => sql`
  select p.*, u.nombre as autor_nombre, u.iglesia as autor_iglesia, u.foto as autor_foto
  from planes_usuario p left join usuarios u on u.id = p.autor_id`;

/** Cuántas cuentas tienen el plan en «Mis planes» y cuántas lo terminaron (de la sincronización, sin nombres). */
async function lectores(sql: Sql, codigos: string[]) {
  if (!codigos.length) return new Map<string, { empezaron: number; terminaron: number }>();
  const ids = codigos.map(planUsuarioId);
  const filas = await sql<{ def: string; empezaron: number; terminaron: number }[]>`
    select p.valor->>'def' as def, count(distinct p.usuario_id)::int as empezaron,
      count(distinct p.usuario_id) filter (where
        (select count(*) from datos d where d.usuario_id = p.usuario_id and d.almacen = 'planes' and d.clave like p.clave || '/d/%')
          >= jsonb_array_length(coalesce(p.valor->'readings', '[]'::jsonb))
      )::int as terminaron
    from datos p
    where p.almacen = 'planes' and position('/' in p.clave) = 0 and p.valor->>'def' = any(${ids}::text[])
      and not (p.usuario_id::text = any(array(select id::text from usuarios where lower(correo) = any(${cuidadores()}::text[]))))
    group by 1`.catch(() => []);
  return new Map(filas.map((f) => [f.def.slice(2), { empezaron: f.empezaron, terminaron: f.terminaron }]));
}

const desde3 = (n: number | undefined) => (n && n >= 3 ? n : 0);

function vista(f: Fila, mio: boolean, leyendo?: number): PlanUsuario {
  return {
    codigo: f.codigo,
    titulo: f.titulo,
    descripcion: f.descripcion,
    categorias: f.categorias as PlanUsuario['categorias'],
    dias: f.dias,
    portada: f.portada,
    autor: { nombre: f.autor_nombre ?? 'Alguien de Zarza', iglesia: f.autor_iglesia, foto: f.autor_foto },
    estado: f.estado,
    destacado: f.destacado,
    actualizado: f.actualizado.toISOString(),
    ...(mio && { mio: true, motivo: f.motivo }),
    ...(leyendo !== undefined && { leyendo: desde3(leyendo) }),
  };
}

async function nuevoCodigo(sql: Sql) {
  for (let i = 0; i < 8; i++) {
    const c = Array.from({ length: 7 }, () => LETRAS_PLAN[randomInt(LETRAS_PLAN.length)]).join('');
    if (esCodigoZarza(c)) continue;
    const [ya] = await sql`select 1 from planes_usuario where codigo = ${c}`;
    if (!ya) return c;
  }
  throw new Error('Sin código libre');
}

const REVISAR_SYSTEM = `Eres quien revisa los planes de lectura bíblica que la gente escribe en Zarza, una app evangélica de estudio de la Biblia en español. Un plan tiene título, descripción y días; cada día, capítulos de la Biblia, una reflexión del autor y una pregunta.

Lee el plan y di si puede salir en «Descubrir», donde lo leerá cualquiera. Marca:
- «no»: enseñanza de sectas o grupos fuera de la fe cristiana histórica (Testigos de Jehová, mormones, unicitarios / «solo Jesús», Ciencia Cristiana, cristadelfianos), negar la Trinidad, la deidad de Cristo o la salvación por gracia; odio, burla o desprecio hacia personas o grupos; contenido sexual; publicidad, ventas, enlaces o datos personales (teléfonos, correos, cuentas para dar dinero); consejos que pongan en riesgo la salud (dejar medicinas o tratamientos); texto sin sentido o de prueba.
- «revisar»: doctrina propia de la Iglesia católica (devoción a María o a santos, purgatorio, sacramentos como medio de salvación), adventismo, evangelio de la prosperidad o «declara y recibe», profecías sobre fechas o personas, política partidista, temas delicados (suicidio, abuso) tratados sin cuidado, o citas bíblicas sacadas de contexto de forma grave.
- «bien»: lo demás. Diferencias normales entre iglesias evangélicas (bautismo, dones, escatología, forma de gobierno) están bien.

Si viene una imagen, es la portada que puso el autor: márcala «no» si tiene desnudos, violencia, burla, publicidad, logos de marcas, datos de contacto o algo ajeno a un plan bíblico; «revisar» si muestra imágenes de santos o de la Virgen para venerar, o rostros de personas que podrían no querer salir (niños, fotos privadas). Una foto de paisaje, de una iglesia, de una Biblia o una ilustración tranquila está bien.

Responde solo con JSON, sin texto alrededor: {"veredicto":"bien"|"revisar"|"no","motivos":["frase corta en español", ...],"resumen":"una frase sobre el plan"}. Los motivos van vacíos si es «bien».`;

const ESCENA_SYSTEM = `Describes en inglés, en una o dos frases, la escena para la portada en acuarela de un plan de lectura bíblica. La escena es un paisaje o una naturaleza muerta del antiguo Oriente Medio, sin personas (sin rostros ni figuras), fiel a la tierra y la época, que evoque el tema del plan con objetos, lugares, luz y estación (una lámpara, un camino, un pozo, un olivo, el mar, pan, un rollo, una puerta, el desierto, las estrellas…). Nada de texto ni letras. Si el tema no se puede pintar así o es ofensivo, describe un amanecer tranquilo sobre colinas de Galilea. Responde solo con la escena.`;

const SUGERIR_SYSTEM = `Ayudas a armar planes de lectura bíblica en Zarza, una app evangélica en español. Con el tema que te dan, propón los días: cada día, de 1 a 2 capítulos de la Biblia que de verdad tratan ese tema (no versículos sueltos sacados de contexto), un título corto y cálido (máximo 8 palabras) y una pregunta para pensar y orar (una frase, personal, sin respuesta de sí o no). Recorre el tema con un hilo: que se note un camino, y que termine mirando a Jesús. No escribas la reflexión del día: esa la escribe la persona.

Usa los códigos de libro: gen exo lev num deu jos jdg rut 1sa 2sa 1ki 2ki 1ch 2ch ezr neh est job psa pro ecc sng isa jer lam ezk dan hos jol amo oba jon mic nam hab zep hag zec mal mat mrk luk jhn act rom 1co 2co gal eph php col 1th 2th 1ti 2ti tit phm heb jas 1pe 2pe 1jn 2jn 3jn jud rev. Numeración de la Reina-Valera.

Responde solo con JSON, sin texto alrededor: {"titulo":"…","descripcion":"una o dos frases","dias":[{"titulo":"…","lecturas":[["jhn",14]],"pregunta":"…"}]}`;

let ia: Anthropic | null = null;

function jsonDe(texto: string): unknown {
  const a = texto.indexOf('{');
  const b = texto.lastIndexOf('}');
  if (a === -1 || b <= a) return null;
  try {
    return JSON.parse(texto.slice(a, b + 1));
  } catch {
    return null;
  }
}

async function preguntarIA(nombre: string, modelo: string, system: string, contenido: string, maxTokens: number, imagen?: string) {
  ia ??= new Anthropic();
  const cliente = ia;
  const content: Anthropic.ContentBlockParam[] | string = imagen
    ? [{ type: 'image', source: { type: 'url', url: imagen } }, { type: 'text', text: contenido }]
    : contenido;
  const r = await conClaude(nombre, { fn: 'comunidades', model: modelo, input: contenido.slice(0, 400) }, () =>
    cliente.messages.create({
      model: modelo,
      max_tokens: maxTokens,
      system,
      output_config: { effort: 'low' },
      messages: [{ role: 'user', content }],
    }),
  );
  return r.content
    .filter((b): b is Anthropic.TextBlock => b.type === 'text')
    .map((b) => b.text)
    .join('');
}

/** El plan en texto, para que la IA lo lea. */
function planEnTexto(p: Borrador, libros: Libro[]) {
  const nombre = (id: string) => libros.find((b) => b.id === id)?.name ?? id;
  return [
    `Título: ${p.titulo}`,
    `Descripción: ${p.descripcion}`,
    ...p.dias.map((d, i) =>
      [
        `\nDía ${i + 1}: ${d.titulo}`,
        `Lectura: ${d.lecturas.map(([b, c]) => `${nombre(b)} ${c}`).join(', ')}`,
        d.nota && `Reflexión: ${d.nota}`,
        d.pregunta && `Pregunta: ${d.pregunta}`,
      ]
        .filter(Boolean)
        .join('\n'),
    ),
  ].join('\n');
}

async function revisarConIA(p: Borrador, libros: Libro[], modelo: string): Promise<RevisionIA> {
  try {
    // Solo las fotos (las de Zarza ya se revisaron); la IA de Claude la baja de su dirección pública
    const foto = p.portada?.startsWith('https://') ? p.portada : undefined;
    const texto = await preguntarIA('Revisar plan de la comunidad', modelo, REVISAR_SYSTEM, planEnTexto(p, libros), 1500, foto);
    const j = jsonDe(texto) as Partial<RevisionIA> | null;
    const veredicto = j?.veredicto === 'bien' || j?.veredicto === 'no' ? j.veredicto : 'revisar';
    return {
      veredicto,
      motivos: (Array.isArray(j?.motivos) ? j.motivos : []).filter((m): m is string => typeof m === 'string').slice(0, 6),
      resumen: typeof j?.resumen === 'string' ? j.resumen.slice(0, 300) : '',
    };
  } catch (err) {
    console.error('plan revisar ia', err);
    return { veredicto: 'revisar', motivos: ['La IA no pudo leerlo: revísalo a mano.'], resumen: '' };
  }
}

/** Avisa a quienes cuidan Zarza que hay un plan esperando. */
async function avisarCuidadores(sql: Sql, titulo: string) {
  const correos = cuidadores();
  if (!correos.length) return;
  const filas = await sql<{ id: string }[]>`select id from usuarios where lower(correo) = any(${correos}::text[])`;
  await Promise.all(
    filas.map((u) =>
      notifyUser(sql, u.id, {
        title: 'Un plan espera revisión',
        body: `«${titulo}» quiere salir en Descubrir.`,
        url: '/cuidar?tab=planes',
        tag: 'planes-revision',
      }).catch(() => {}),
    ),
  );
}

/** Una de Zarza, la que ya tenía el plan o una que subió o creó esta misma cuenta (no se enlazan imágenes de fuera). */
async function portadaPermitida(sql: Sql, portada: string | null, usuarioId: string, actual: string | null) {
  if (!portada || portada.startsWith('zarza:') || portada === actual) return portada;
  const [p] = await sql<{ url: string }[]>`select url from plan_portadas where url = ${portada} and usuario_id = ${usuarioId}`;
  return p ? portada : null;
}

const esDeIA = async (sql: Sql, url: string) =>
  (await sql<{ ia: boolean }[]>`select ia from plan_portadas where url = ${url}`)[0]?.ia === true;

export function planesActions({ auth, quien, fail, libros, modeloDe }: Helpers) {
  const capitulosPorLibro = async () => Object.fromEntries((await libros()).map((b) => [b.id, b.chapters]));
  const codigoDe = (v: unknown) => {
    if (typeof v !== 'string' || !CODIGO_PLAN.test(v)) throw fail('Plan no válido');
    return v;
  };
  const filaDe = async (sql: Sql, codigo: string) => {
    const [f] = await sql<Fila[]>`${SELECT(sql)} where p.codigo = ${codigo}`;
    if (!f) throw fail('Este plan ya no existe', 404);
    return f;
  };
  const delAutor = async (sql: Sql, codigo: unknown, yo: Yo) => {
    const f = await filaDe(sql, codigoDe(codigo));
    if (f.autor_id !== yo.id) throw fail('Este plan no es tuyo', 403);
    return f;
  };
  const cuidador = async (sql: Sql, request: Request) => {
    const yo = await auth(sql, request);
    if (!esCuidador(yo.correo)) throw fail('Solo quienes cuidan Zarza pueden ver esto.', 403);
    return yo;
  };

  return {
    /** Crea o cambia un plan propio. Un plan publicado que cambia vuelve a revisión (la IA lo lee de nuevo). */
    async planGuardar({ sql, body, request }: Ctx) {
      const yo = await auth(sql, request);
      const { plan, faltas } = limpiarBorrador(body.plan, await capitulosPorLibro());
      if (faltas.length) throw fail(faltas[0]);
      const anterior = body.codigo ? await delAutor(sql, body.codigo, yo) : null;
      const portada = await portadaPermitida(sql, plan.portada ?? null, yo.id, anterior?.portada ?? null);
      if (anterior) {
        const f = anterior;
        // Una foto nueva subida a mano vuelve a pasar por la revisión; cambiar a una de Zarza o de IA, no
        const fotoNueva = portada !== f.portada && !!portada && !portada.startsWith('zarza:') && !(await esDeIA(sql, portada));
        const cambia =
          fotoNueva || JSON.stringify([f.titulo, f.descripcion, f.categorias, f.dias]) !== JSON.stringify([plan.titulo, plan.descripcion, plan.categorias, plan.dias]);
        let estado: Estado = f.estado === 'rechazado' || f.estado === 'retirado' ? 'borrador' : f.estado;
        let revision: RevisionIA | null = f.revision_ia;
        if (cambia && (f.estado === 'publicado' || f.estado === 'revision')) {
          estado = 'revision';
          revision = await revisarConIA({ ...plan, portada }, await libros(), await modeloDe(sql, yo.id));
          if (f.estado === 'publicado') await avisarCuidadores(sql, plan.titulo);
        }
        const [g] = await sql<Fila[]>`
          update planes_usuario set titulo = ${plan.titulo}, descripcion = ${plan.descripcion}, categorias = ${plan.categorias},
            dias = ${sql.json(plan.dias as never)}, portada = ${portada}, estado = ${estado}, revision_ia = ${revision ? sql.json(revision as never) : null},
            motivo = ${estado === 'borrador' ? null : f.motivo}, actualizado = now()
          where codigo = ${f.codigo} returning codigo`;
        return { plan: vista(await filaDe(sql, g.codigo), true), revision: estado === 'revision' && f.estado === 'publicado' };
      }
      const [{ n }] = await sql<{ n: number }[]>`
        select count(*)::int as n from planes_usuario where autor_id = ${yo.id} and creado > now() - interval '1 day'`;
      if (n >= 10) throw fail('Ya creaste muchos planes hoy. Sigue mañana.', 429);
      const codigo = await nuevoCodigo(sql);
      await sql`
        insert into planes_usuario (codigo, autor_id, titulo, descripcion, categorias, dias, portada)
        values (${codigo}, ${yo.id}, ${plan.titulo}, ${plan.descripcion}, ${plan.categorias}, ${sql.json(plan.dias as never)}, ${portada})`;
      return { plan: vista(await filaDe(sql, codigo), true) };
    },

    /**
     * Un plan por su código (el enlace /p/CODIGO): lo ve cualquiera, sin cuenta. Uno retirado u oculto por reportes
     * sigue abriéndose para quien ya lo tenía empezado (`empezado`), para que no pierda su plan.
     */
    async planVer({ sql, body, request }: Ctx) {
      // Un plan de Zarza para leer con alguien (Juan en 21 días, 40 días de amor): no está en la tabla.
      const zarza = planJuntos(codigoDe(body.codigo));
      if (zarza) return { plan: comoPlanUsuario(zarza) };
      const f = await filaDe(sql, codigoDe(body.codigo));
      const yo = await quien(sql, request).catch(() => null);
      const mio = !!yo && f.autor_id === yo.id;
      const cerrado = f.estado === 'retirado' || f.oculto;
      if (cerrado && !mio && body.empezado !== true && !esCuidador(yo?.correo)) {
        throw fail(f.oculto ? 'Este plan se está revisando.' : 'Quien lo escribió retiró este plan.', 410);
      }
      const leyendo = (await lectores(sql, [f.codigo])).get(f.codigo)?.empezaron;
      return { plan: vista(f, mio, leyendo) };
    },

    /** Los planes que escribí, con cuántos los empezaron y terminaron (solo números de 3 o más). */
    async planesMios({ sql, request }: Ctx) {
      const yo = await auth(sql, request);
      const filas = await sql<Fila[]>`${SELECT(sql)} where p.autor_id = ${yo.id} and p.estado <> 'retirado' order by p.actualizado desc`;
      const n = await lectores(sql, filas.map((f) => f.codigo));
      return {
        planes: filas.map((f) => ({
          ...vista(f, true),
          empezaron: desde3(n.get(f.codigo)?.empezaron),
          terminaron: desde3(n.get(f.codigo)?.terminaron),
        })),
      };
    },

    /** Pide que el plan salga en Descubrir: la IA lo lee y queda esperando a quien cuida Zarza. */
    async planPublicar({ sql, body, request }: Ctx) {
      const yo = await auth(sql, request);
      const f = await delAutor(sql, body.codigo, yo);
      if (f.estado === 'publicado' || f.estado === 'revision') return { plan: vista(f, true) };
      const faltas = faltasParaPublicar(f);
      if (faltas.length) throw fail(faltas[0]);
      const [{ n }] = await sql<{ n: number }[]>`
        select count(*)::int as n from planes_usuario where autor_id = ${yo.id} and estado = 'revision'`;
      if (n >= MAX_EN_REVISION) throw fail(`Ya tienes ${MAX_EN_REVISION} planes esperando revisión. Espera a que se revisen.`, 429);
      const revision = await revisarConIA(f, await libros(), await modeloDe(sql, yo.id));
      await sql`
        update planes_usuario set estado = 'revision', revision_ia = ${sql.json(revision as never)}, motivo = null, actualizado = now()
        where codigo = ${f.codigo}`;
      await avisarCuidadores(sql, f.titulo);
      return { plan: vista(await filaDe(sql, f.codigo), true) };
    },

    /** Lo quita de Descubrir y de los enlaces. Quien ya lo empezó lo conserva. */
    async planRetirar({ sql, body, request }: Ctx) {
      const yo = await auth(sql, request);
      const f = await delAutor(sql, body.codigo, yo);
      await sql`update planes_usuario set estado = 'retirado', destacado = false, actualizado = now() where codigo = ${f.codigo}`;
      return {};
    },

    /** Vuelve a borrador (deja de estar en Descubrir o deja de esperar revisión) sin retirarlo. */
    async planDespublicar({ sql, body, request }: Ctx) {
      const yo = await auth(sql, request);
      const f = await delAutor(sql, body.codigo, yo);
      await sql`update planes_usuario set estado = 'borrador', destacado = false, actualizado = now() where codigo = ${f.codigo}`;
      return { plan: vista(await filaDe(sql, f.codigo), true) };
    },

    /** Los planes publicados de la comunidad, para Descubrir (sin cuenta). La app junta los de Zarza y filtra. */
    async planDescubrir({ sql }: Ctx) {
      const filas = await sql<Fila[]>`
        ${SELECT(sql)} where p.estado = 'publicado' and not p.oculto
        order by p.destacado desc, p.publicado desc nulls last limit 300`;
      const n = await lectores(sql, filas.map((f) => f.codigo));
      return { planes: filas.map((f) => vista(f, false, n.get(f.codigo)?.empezaron)) };
    },

    async planReportar({ sql, body, request }: Ctx) {
      const yo = await auth(sql, request);
      const codigo = codigoDe(body.codigo);
      const motivo = typeof body.motivo === 'string' ? body.motivo.trim().slice(0, 300) : null;
      await sql`
        insert into plan_reportes (codigo, usuario_id, motivo) values (${codigo}, ${yo.id}, ${motivo})
        on conflict (codigo, usuario_id) do update set motivo = excluded.motivo, revisado = false`;
      const [{ n }] = await sql<{ n: number }[]>`
        select count(*)::int as n from plan_reportes where codigo = ${codigo} and not revisado`;
      if (n >= REPORTES_OCULTAN_PLAN) {
        const [f] = await sql<{ titulo: string }[]>`
          update planes_usuario set oculto = true where codigo = ${codigo} and not oculto returning titulo`;
        if (f) await avisarCuidadores(sql, f.titulo);
      }
      return {};
    },

    /** La IA propone los días de un plan sobre un tema: capítulos, títulos y preguntas. La reflexión la escribe la persona. */
    async planSugerir({ sql, body, request }: Ctx) {
      const yo = await auth(sql, request);
      const tema = typeof body.tema === 'string' ? body.tema.trim().slice(0, 400) : '';
      const dias = Math.min(30, Math.max(3, Math.round(Number(body.dias) || 7)));
      if (tema.length < 4) throw fail('Cuéntanos un poco más del tema.');
      const [uso] = await sql<{ n: number }[]>`
        insert into plan_ia (usuario_id) values (${yo.id})
        on conflict (usuario_id, dia) do update set n = plan_ia.n + 1
        returning n`;
      if (uso.n > SUGERENCIAS_DIA) throw fail('La IA ya te ayudó con varios planes hoy. Sigue mañana o arma los días a mano.', 429);
      const texto = await preguntarIA(
        'Sugerir plan de lectura',
        await modeloDe(sql, yo.id),
        SUGERIR_SYSTEM,
        `Tema del plan: ${tema}\nDías: ${dias}`,
        6000,
      );
      const j = jsonDe(texto) as Json | null;
      const { plan } = limpiarBorrador(
        {
          titulo: j?.titulo,
          descripcion: j?.descripcion,
          categorias: [],
          dias: (Array.isArray(j?.dias) ? j.dias : []).map((d) => ({ ...(d as Json), nota: '' })),
        },
        await capitulosPorLibro(),
      );
      const buenos = plan.dias.filter((d) => d.lecturas.length);
      if (!buenos.length) throw fail('No salió bien esta vez. Inténtalo de nuevo con otras palabras.', 502);
      return { plan: { ...plan, dias: buenos } };
    },

    // --- Portadas ---

    /** Qué maneras de poner portada hay: crear con IA solo si el servidor tiene las claves de Cloudflare. */
    async planPortadaOpciones() {
      return { ia: portadaIALista() };
    },

    /** Sube una foto para la portada (ya recortada a 3:2 y achicada en el teléfono). Devuelve su dirección. */
    async planPortadaSubir({ sql, body, request }: Ctx) {
      const yo = await auth(sql, request);
      const raw = typeof body.imagen === 'string' ? body.imagen.replace(/^data:[^,]*,/, '') : '';
      const bytes = new Uint8Array(Buffer.from(raw, 'base64'));
      if (bytes.length > MAX_PHOTO_BYTES) throw fail('La foto es demasiado grande');
      const type = bytes.length ? imageType(bytes) : null;
      if (!type) throw fail('Elige una foto (JPG, PNG o WebP)');
      const [{ n }] = await sql<{ n: number }[]>`
        select count(*)::int as n from plan_portadas where usuario_id = ${yo.id} and not ia and creado > now() - interval '1 day'`;
      if (n >= FOTOS_DIA) throw fail('Ya subiste muchas fotos hoy. Sigue mañana.', 429);
      const url = await storePhoto(yo.id, bytes, type, 'planes');
      await sql`insert into plan_portadas (url, usuario_id) values (${url}, ${yo.id}) on conflict do nothing`;
      return { url };
    },

    /**
     * Crea una portada en la acuarela de Zarza a partir del título y la descripción: Claude imagina la escena (sin
     * personas) y Cloudflare la pinta con el mismo modelo y estilo que las del catálogo. 3 al día por cuenta.
     */
    async planPortadaIA({ sql, body, request }: Ctx) {
      const yo = await auth(sql, request);
      if (!portadaIALista()) throw fail('Crear portadas con IA no está disponible todavía.', 503);
      const titulo = typeof body.titulo === 'string' ? body.titulo.trim().slice(0, 80) : '';
      const descripcion = typeof body.descripcion === 'string' ? body.descripcion.trim().slice(0, 400) : '';
      const idea = typeof body.idea === 'string' ? body.idea.trim().slice(0, 200) : '';
      if (titulo.length < 3 && idea.length < 3) throw fail('Ponle primero un título al plan.');
      const [{ mias, todas }] = await sql<{ mias: number; todas: number }[]>`
        select count(*) filter (where usuario_id = ${yo.id})::int as mias, count(*)::int as todas
        from plan_portadas where ia and creado > now() - interval '1 day'`;
      if (mias >= PORTADAS_IA_DIA) throw fail(`Ya creaste ${PORTADAS_IA_DIA} portadas hoy. Elige una de Zarza o sigue mañana.`, 429);
      if (todas >= PORTADAS_IA_APP_DIA) throw fail('Hoy se crearon muchas portadas. Elige una de Zarza o inténtalo mañana.', 429);
      const escena = (
        await preguntarIA(
          'Escena para portada de plan',
          await modeloDe(sql, yo.id),
          ESCENA_SYSTEM,
          [`Plan: ${titulo}`, descripcion && `De qué trata: ${descripcion}`, idea && `Lo que pide el autor para la portada: ${idea}`].filter(Boolean).join('\n'),
          400,
        )
      ).trim();
      let bytes: Uint8Array;
      try {
        bytes = await pintarPortada(escena || 'A calm sunrise over the hills of Galilee, olive trees and a stone path.');
      } catch (err) {
        console.error('plan portada ia', err);
        throw fail('No se pudo crear la portada ahora. Inténtalo en un rato.', 502);
      }
      const type = imageType(bytes);
      if (!type || bytes.length > MAX_PORTADA_IA_BYTES) throw fail('No se pudo crear la portada ahora. Inténtalo en un rato.', 502);
      const url = await storePhoto(yo.id, bytes, type, 'planes');
      await sql`insert into plan_portadas (url, usuario_id, ia) values (${url}, ${yo.id}, true) on conflict do nothing`;
      return { url, quedan: Math.max(0, PORTADAS_IA_DIA - mias - 1) };
    },

    // --- Para quien cuida Zarza (/cuidar → Planes) ---

    async cuidarPlanes({ sql, request }: Ctx) {
      await cuidador(sql, request);
      const filas = await sql<(Fila & { reportes: { motivo: string | null }[] })[]>`
        select p.*, u.nombre as autor_nombre, u.iglesia as autor_iglesia, u.foto as autor_foto,
          coalesce((select json_agg(json_build_object('motivo', r.motivo)) from plan_reportes r where r.codigo = p.codigo and not r.revisado), '[]'::json) as reportes
        from planes_usuario p left join usuarios u on u.id = p.autor_id
        where p.estado = 'revision' or p.oculto or p.estado = 'publicado'
        order by (p.estado = 'revision' or p.oculto) desc, p.actualizado desc limit 200`;
      return {
        planes: filas.map((f) => ({
          ...vista(f, false),
          oculto: f.oculto,
          revisionIA: f.revision_ia,
          reportes: f.reportes.map((r) => r.motivo).filter(Boolean),
        })),
      };
    },

    /** Aprobar, no publicar (con un motivo para el autor), destacar o devolver un plan oculto por reportes. */
    async cuidarPlan({ sql, body, request }: Ctx) {
      await cuidador(sql, request);
      const f = await filaDe(sql, codigoDe(body.codigo));
      const motivo = typeof body.motivo === 'string' ? body.motivo.trim().slice(0, 500) : '';
      const aviso = (title: string, msg: string) =>
        f.autor_id ? notifyUser(sql, f.autor_id, { title, body: msg, url: '/planes/mios', tag: `plan-${f.codigo}` }).catch(() => {}) : null;
      switch (body.decision) {
        case 'aprobar':
          await sql`
            update planes_usuario set estado = 'publicado', oculto = false, motivo = null, publicado = coalesce(publicado, now())
            where codigo = ${f.codigo}`;
          await sql`update plan_reportes set revisado = true where codigo = ${f.codigo}`;
          if (f.estado === 'revision') await aviso('Tu plan ya está en Descubrir', `«${f.titulo}» ya lo puede encontrar cualquiera en Zarza.`);
          break;
        case 'rechazar':
          if (!motivo) throw fail('Escribe el motivo: le llega a quien lo escribió.');
          await sql`update planes_usuario set estado = 'rechazado', oculto = false, destacado = false, motivo = ${motivo} where codigo = ${f.codigo}`;
          await sql`update plan_reportes set revisado = true where codigo = ${f.codigo}`;
          await aviso('Tu plan no salió en Descubrir', `«${f.titulo}»: ${motivo}`);
          break;
        case 'destacar':
          await sql`update planes_usuario set destacado = ${body.destacado === true} where codigo = ${f.codigo}`;
          break;
        default:
          throw fail('Decisión no válida');
      }
      return {};
    },
  };
}

