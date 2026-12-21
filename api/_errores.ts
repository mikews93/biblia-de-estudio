// «Fallos de la app»: cuando algo se rompe en el teléfono o en la web de alguien, la app manda un aviso corto
// (src/lib/errores.ts) y quienes cuidan Zarza lo ven en /cuidar. Sin esto, si a un tester se le cierra la app, nadie
// se entera.
//
// - No va ligado a ninguna cuenta: solo el mensaje, las primeras líneas de la pila, la pantalla, la versión y la
//   plataforma. Antes de guardar se quitan correos, teléfonos y números largos.
// - Los avisos iguales (misma plataforma, mensaje y primera línea de la pila) se juntan en una fila que cuenta las veces.
//   Si un fallo que se marcó como resuelto vuelve en otra versión, se abre otra vez.
// - Cuando aparece un fallo nuevo se avisa a quienes cuidan Zarza, como mucho AVISOS_DIA veces al día.
//
// El guion bajo hace que Vercel no la publique como función: sus acciones van por /api/comunidades («errorApp» sin
// cuenta, y las de /cuidar con la cuenta de quien cuida).

import { createHash, timingSafeEqual } from 'node:crypto';
import type postgres from 'postgres';

import { esAjeno } from '../src/lib/fallosAjenos';
import { notifyUser } from './_push';
import { cuidadores } from './_senales';

type Sql = ReturnType<typeof postgres>;
type Json = Record<string, unknown>;
type Ctx = { sql: Sql; body: Json; request: Request };

const MAX_MENSAJE = 300;
const MAX_PILA = 2000;
const MAX_RUTA = 120;
const MAX_VERSION = 60;
/** Filas que se guardan como mucho: al pasar, se borran primero las resueltas y luego las más viejas. */
const MAX_FILAS = 400;
const AVISOS_DIA = 5;
export const PLATAFORMAS = ['web', 'android', 'ios'] as const;
export const ORIGENES = ['pantalla', 'global', 'promesa'] as const;

export const ERRORES_SCHEMA = `
create table if not exists errores_app (
  firma text primary key,
  plataforma text not null,
  origen text not null,
  mensaje text not null,
  pila text,
  ruta text,
  version text,
  fatal boolean not null default false,
  veces int not null default 1,
  primera timestamptz not null default now(),
  ultima timestamptz not null default now(),
  resuelto boolean not null default false
);
create index if not exists errores_app_ultima on errores_app (resuelto, ultima desc);
-- Cuántas veces salió en cada versión (Mike, 2026-12-20: «saber si es por una versión en concreto»): { versión: veces }.
alter table errores_app add column if not exists versiones jsonb not null default '{}'::jsonb;
create table if not exists reportes_app (
  id bigserial primary key,
  texto text not null,
  contacto text,
  plataforma text not null,
  ruta text,
  version text,
  creado timestamptz not null default now(),
  resuelto boolean not null default false
);
create index if not exists reportes_app_creado on reportes_app (resuelto, creado desc);
`;

/** «Reportar un problema» (Acerca de Zarza): lo que escribe la persona, sin cuenta. Como mucho estos al día, entre todos. */
const REPORTES_DIA = 60;
const MAX_REPORTES = 500;
const MAX_TEXTO = 2000;
const CORREO = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,20}$/;

/** Quita lo que podría decir quién es la persona: correos, teléfonos, números largos y códigos de enlaces. */
export function limpiar(texto: string) {
  return texto
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[correo]')
    .replace(/\+?\d[\d\s().-]{7,}\d/g, '[número]')
    .replace(/([?&](?:codigo|llave|token|key|clave)=)[^&\s]+/gi, '$1[…]')
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '[id]');
}

const corto = (v: unknown, max: number) => (typeof v === 'string' ? limpiar(v.trim()).slice(0, max) : '');

/** Las rutas con datos de una persona se cortan: /amigo/AB12 → /amigo/…, /taller/abc/presentar → /taller/…/presentar. */
export function rutaLimpia(ruta: string) {
  return ruta
    .split('?')[0]
    .replace(/^\/(amigo|i|unirse|vivo|evento|iglesia|grupos|taller|semana|circulo\/conocer|circulo\/lider|comunidades\/persona|comunidades\/publicacion|pareja\/unirse)\/[^/]+/, '/$1/…')
    .slice(0, MAX_RUTA);
}

/** La firma que junta avisos del mismo fallo: plataforma, mensaje sin números y la primera línea útil de la pila. */
export function firmaDe(plataforma: string, mensaje: string, pila: string) {
  const linea = pila
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l && !l.startsWith(mensaje.slice(0, 20)) && /\bat\b|@|\.js|\.tsx?/.test(l));
  // Los archivos de la web llevan la huella de cada publicación (index-8b13….js): sin quitarla, cada publicación haría
  // una fila y un aviso nuevos del mismo fallo.
  const sinHuella = (t: string) => t.replace(/-[0-9a-f]{16,}(?=\.js)/gi, '');
  const base = `${plataforma}|${sinHuella(mensaje).replace(/\d+/g, '#')}|${sinHuella(linea ?? '').replace(/:\d+(:\d+)?/g, '')}`;
  return createHash('sha256').update(base).digest('hex').slice(0, 32);
}

export function erroresActions({
  cuidador,
  fail,
}: {
  cuidador: (sql: Sql, request: Request) => Promise<unknown>;
  fail: (message: string, status?: number) => Error;
}): Record<string, (ctx: Ctx) => Promise<Json>> {
  return {
    /** Lo manda la app al romperse algo. No pide cuenta ni dice nada de la persona. */
    async errorApp({ sql, body }) {
      const plataforma = PLATAFORMAS.find((p) => p === body.plataforma);
      const origen = ORIGENES.find((o) => o === body.origen) ?? 'global';
      const mensaje = corto(body.mensaje, MAX_MENSAJE);
      if (!plataforma || !mensaje) throw fail('Aviso no válido');
      const pila = corto(body.pila, MAX_PILA);
      // Código que no es de Zarza (billeteras cripto, extensiones, navegadores dentro de otras apps): ni se guarda ni
      // avisa. La app ya no los manda, pero las versiones viejas (PWA abiertas, APK sin actualizar) sí.
      if (esAjeno({ plataforma, mensaje, pila })) return { ok: true, ajeno: true };
      const ruta = rutaLimpia(corto(body.ruta, MAX_RUTA * 2));
      const version = corto(body.version, MAX_VERSION);
      const fatal = body.fatal === true;
      const firma = firmaDe(plataforma, mensaje, pila);

      const [fila] = await sql<{ nuevo: boolean }[]>`
        insert into errores_app (firma, plataforma, origen, mensaje, pila, ruta, version, fatal, versiones)
        values (${firma}, ${plataforma}, ${origen}, ${mensaje}, ${pila || null}, ${ruta || null}, ${version || null}, ${fatal},
          ${version ? sql.json({ [version]: 1 }) : sql.json({})})
        on conflict (firma) do update set
          veces = errores_app.veces + 1,
          versiones = case when excluded.version is null then errores_app.versiones else errores_app.versiones
            || jsonb_build_object(excluded.version, coalesce((errores_app.versiones ->> excluded.version)::int, 0) + 1) end,
          ultima = now(),
          ruta = coalesce(excluded.ruta, errores_app.ruta),
          fatal = errores_app.fatal or excluded.fatal,
          -- Si volvió en otra versión después de marcarlo como resuelto, el arreglo no bastó.
          resuelto = errores_app.resuelto and errores_app.version is not distinct from excluded.version,
          version = coalesce(excluded.version, errores_app.version)
        returning (xmax = 0) as nuevo`;

      // También a los registros de Quilate (console.warn va allá, api/_quilate.ts): ahí se leen 30 días sin entrar a
      // /cuidar, con la fecha y la pila completa.
      registrarFallo({ plataforma, origen, mensaje, pila, ruta, version, fatal, firma, nuevo: !!fila?.nuevo });

      if (fila?.nuevo) {
        const [{ total }] = await sql<{ total: number }[]>`select count(*)::int as total from errores_app`;
        if (total > MAX_FILAS) {
          await sql`
            delete from errores_app where firma in (
              select firma from errores_app order by resuelto desc, ultima asc limit ${total - MAX_FILAS})`;
        }
        await avisarCuidadores(sql, plataforma, mensaje, 'fallo');
      }
      return { ok: true };
    },

    async cuidarErrores({ sql, request }) {
      await cuidador(sql, request);
      const errores = await sql<Json[]>`
        select firma, plataforma, origen, mensaje, pila, ruta, version, fatal, veces,
          primera::text, ultima::text, resuelto, versiones
        from errores_app order by resuelto, ultima desc limit 100`;
      // Las versiones en que salió, la de la última vez primero y después de la que más a la que menos.
      for (const e of errores) e.versiones = versionesDe(e.versiones, e.version);
      const reportes = await sql<Json[]>`
        select id::text, texto, contacto, plataforma, ruta, version, creado::text, resuelto
        from reportes_app order by resuelto, creado desc limit 100`;
      return { errores, reportes };
    },

    /**
     * Lo que alguien cuenta desde «Reportar un problema». No pide cuenta. El correo, solo si la persona quiere que le
     * respondan. Avisa a quienes cuidan Zarza.
     */
    async reportarProblema({ sql, body }) {
      const plataforma = PLATAFORMAS.find((p) => p === body.plataforma) ?? 'web';
      const texto = typeof body.texto === 'string' ? body.texto.trim().slice(0, MAX_TEXTO) : '';
      if (texto.length < 10) throw fail('Cuéntanos un poco más (al menos 10 letras).');
      const contacto = typeof body.contacto === 'string' ? body.contacto.trim().slice(0, 200) : '';
      if (contacto && !CORREO.test(contacto)) throw fail('Ese correo no parece válido.');
      const [{ hoy }] = await sql<{ hoy: number }[]>`select count(*)::int as hoy from reportes_app where creado > now() - interval '1 day'`;
      if (hoy >= REPORTES_DIA) throw fail('Hoy llegaron muchos reportes. Inténtalo mañana, por favor.', 429);
      const ruta = rutaLimpia(corto(body.ruta, MAX_RUTA * 2));
      const version = corto(body.version, MAX_VERSION);
      await sql`
        insert into reportes_app (texto, contacto, plataforma, ruta, version)
        values (${texto}, ${contacto || null}, ${plataforma}, ${ruta || null}, ${version || null})`;
      await sql`
        delete from reportes_app where id in (
          select id from reportes_app order by resuelto desc, creado desc offset ${MAX_REPORTES})`;
      await avisarCuidadores(sql, plataforma, texto, 'reporte');
      return { ok: true };
    },

    /** «Pasar a Quilate» en /cuidar: manda los fallos abiertos a los registros de Quilate, para revisarlos desde ahí. */
    async cuidarErroresQuilate({ sql, request }) {
      await cuidador(sql, request);
      const filas = await sql<FilaFallo[]>`
        select firma, plataforma, origen, mensaje, pila, ruta, version, fatal, veces, primera::text, ultima::text
        from errores_app where not resuelto order by ultima desc limit 100`;
      for (const f of filas) registrarFallo({ ...f, abierto: true });
      return { enviados: filas.length };
    },

    /**
     * Lo llama la acción «Fallos resueltos» (.github/workflows/fallos-resueltos.yml) cuando la publicación de main ya
     * está en el aire: marca como resueltos los fallos que los commits nombran con «Resuelve-fallo: <firma>». Pide la
     * llave FALLOS_TOKEN (Vercel y GitHub). Si el fallo vuelve en una versión nueva, errorApp lo abre otra vez.
     */
    async fallosResueltosPublicados({ sql, body, request }) {
      const esperada = process.env.FALLOS_TOKEN ?? '';
      const llegada = (request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
      const a = Buffer.from(llegada);
      const b = Buffer.from(esperada);
      if (esperada.length < 24 || a.length !== b.length || !timingSafeEqual(a, b)) throw fail('No autorizado', 401);
      const firmas = (Array.isArray(body.firmas) ? body.firmas : [])
        .filter((f): f is string => typeof f === 'string' && /^[0-9a-f]{8,32}$/.test(f))
        .slice(0, 50);
      if (!firmas.length) return { resueltos: [] };
      const filas = await sql<{ firma: string; mensaje: string }[]>`
        update errores_app set resuelto = true
        where not resuelto and left(firma, 8) in ${sql(firmas.map((f) => f.slice(0, 8)))}
        returning firma, mensaje`;
      for (const f of filas) console.warn(`fallo-app · RESUELTO al publicar · firma ${f.firma.slice(0, 8)}\n${f.mensaje}`);
      return { resueltos: filas.map((f) => f.firma.slice(0, 8)) };
    },

    async cuidarReporteResuelto({ sql, body, request }) {
      await cuidador(sql, request);
      if (typeof body.id !== 'string' || !/^\d+$/.test(body.id)) throw fail('Reporte no válido');
      await sql`update reportes_app set resuelto = ${body.resuelto !== false} where id = ${body.id}`;
      return { ok: true };
    },

    async cuidarErrorResuelto({ sql, body, request }) {
      await cuidador(sql, request);
      if (typeof body.firma !== 'string') throw fail('Fallo no válido');
      await sql`update errores_app set resuelto = ${body.resuelto !== false} where firma = ${body.firma}`;
      return { ok: true };
    },
  };
}

/** { versión: veces } → [{ version, veces }], la de la última vez primero. Los fallos de antes no traen ninguna. */
export function versionesDe(mapa: unknown, ultima: unknown): { version: string; veces: number }[] {
  const lista = Object.entries(mapa && typeof mapa === 'object' ? (mapa as Record<string, unknown>) : {})
    .filter((par): par is [string, number] => typeof par[1] === 'number')
    .map(([version, veces]) => ({ version, veces }));
  return lista.sort((a, b) => Number(b.version === ultima) - Number(a.version === ultima) || b.veces - a.veces);
}

type FilaFallo = {
  firma: string;
  plataforma: string;
  origen: string;
  mensaje: string;
  pila: string | null;
  ruta: string | null;
  version: string | null;
  fatal: boolean;
  veces?: number;
  primera?: string;
  ultima?: string;
};

/** Un renglón en Quilate por cada fallo de la app: «fallo-app android /juan/3 1.0.4 · mensaje» y la pila debajo. */
function registrarFallo(f: FilaFallo & { nuevo?: boolean; abierto?: boolean }) {
  const cabeza = [
    'fallo-app',
    f.nuevo ? 'NUEVO' : f.abierto ? 'ABIERTO' : '',
    f.plataforma,
    f.origen,
    f.fatal ? 'cerró la app' : '',
    f.ruta ?? '',
    f.version ?? '',
    f.veces ? `×${f.veces}` : '',
    f.primera ? `primera ${f.primera}` : '',
    f.ultima ? `última ${f.ultima}` : '',
    `firma ${f.firma.slice(0, 8)}`,
  ].filter(Boolean);
  console.warn(`${cabeza.join(' · ')}\n${f.mensaje}${f.pila ? `\n${f.pila}` : ''}`);
}

const NOMBRE = { web: 'la web', android: 'Android', ios: 'iPhone' } as Record<string, string>;

/** Un aviso a quienes cuidan Zarza por cada fallo nuevo, sin pasar de AVISOS_DIA al día. Nunca hace fallar el aviso. */
async function avisarCuidadores(sql: Sql, plataforma: string, mensaje: string, tipo: 'fallo' | 'reporte') {
  const correos = cuidadores();
  if (!correos.length) return;
  try {
    const [{ n }] =
      tipo === 'fallo'
        ? await sql<{ n: number }[]>`select count(*)::int as n from errores_app where primera > now() - interval '1 day'`
        : await sql<{ n: number }[]>`select count(*)::int as n from reportes_app where creado > now() - interval '1 day'`;
    if (n > AVISOS_DIA * (tipo === 'reporte' ? 2 : 1)) return;
    const ids = await sql<{ id: string }[]>`select id from usuarios where lower(correo) = any(${correos})`;
    await Promise.all(
      ids.map(({ id }) =>
        notifyUser(sql, id, {
          title: tipo === 'fallo' ? `Un fallo nuevo en ${NOMBRE[plataforma] ?? plataforma}` : `Alguien reportó un problema en ${NOMBRE[plataforma] ?? plataforma}`,
          body: mensaje.slice(0, 140),
          url: '/cuidar?tab=fallos',
          tag: 'cuidar-fallos',
        }),
      ),
    );
  } catch (err) {
    console.error('errores: aviso', err);
  }
}
