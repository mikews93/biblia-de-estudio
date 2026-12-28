// Función de Vercel: las páginas en HTML para buscadores y asistentes de IA (api/_paginas.ts). vercel.json manda aquí
//   /juan/10/28            versículo        → ?t=v&l=juan&c=10&v=28
//   /concordancia/G0026    palabra original → ?t=palabra&id=G0026
//   /ficha/h1732-david     persona o lugar  → ?t=ficha&id=h1732-david (/ficha/h1732 lleva ahí con 301)
//   /diccionario/838113    artículo         → ?t=diccionario&id=838113
//   /mapa/juan/10          lugares          → ?t=mapa&l=juan&c=10
//   /e/Ab3dEf7h            estudio compartido → ?t=estudio&id=Ab3dEf7h (de la base, no de los archivos)
//   /unirse/ABCD2345       invitación a un grupo → ?t=grupo&id=ABCD2345 (de la base: la vista previa de WhatsApp)
//   /pareja/unirse/ABC234  invitación de pareja  → ?t=pareja&id=ABC234
// Lee app.html y los datos de la misma app (archivos estáticos, servidos por la red de Vercel) y guarda la respuesta en
// esa red un día. Si algo falla, devuelve la app sola: la persona nunca ve un error por culpa de esta página.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';

import { baseCompartidos, leerCompartido } from './_compartidos';
import { armar, paginaDiccionario, paginaEstudio, paginaFicha, paginaGrupo, paginaMapa, paginaPalabra, paginaPareja, paginaVersiculo, type Leer, type Pagina } from './_paginas';

const CACHE = {
  'Cache-Control': 'public, max-age=0, must-revalidate',
  'Vercel-CDN-Cache-Control': 'max-age=86400, stale-while-revalidate=604800',
};

/** En las vistas previas protegidas, la función necesita el permiso de Vercel para leer los archivos de la app: el
 *  secreto de automatización si existe, o la sesión de Vercel de quien abrió la página (solo esa cookie). */
function permiso(request: Request): Record<string, string> {
  const h: Record<string, string> = {};
  if (process.env.VERCEL_AUTOMATION_BYPASS_SECRET) h['x-vercel-protection-bypass'] = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
  const jwt = /(?:^|;\s*)(_vercel_jwt=[^;]+)/.exec(request.headers.get('cookie') ?? '')?.[1];
  if (jwt) h.cookie = jwt;
  return h;
}

function lector(origen: string, PERMISO: Record<string, string>): Leer {
  return async (ruta) => {
    try {
      const res = await fetch(origen + ruta, { headers: PERMISO });
      if (!res.ok) return null;
      const buf = Buffer.from(await res.arrayBuffer());
      const texto = buf[0] === 0x1f && buf[1] === 0x8b ? gunzipSync(buf).toString('utf8') : buf.toString('utf8');
      return JSON.parse(texto);
    } catch {
      return null;
    }
  };
}

const entero = (s: string | null) => (s && /^\d{1,3}$/.test(s) ? parseInt(s, 10) : 0);

export async function GET(request: Request) {
  const url = new URL(request.url);
  const q = url.searchParams;
  // El dominio por el que entró la visita (zarzabiblia.com), no la dirección interna del despliegue, que puede estar protegida
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? url.host;
  const origen = `https://${host}`;
  const PERMISO = permiso(request);
  const leer = lector(origen, PERMISO);
  // app.html va dentro de la función (vercel.json, includeFiles): la persona siempre recibe la app, aunque los datos fallen
  let shell = '';
  try {
    shell = readFileSync(join(process.cwd(), 'dist', 'app.html'), 'utf8');
  } catch {
    try {
      const res = await fetch(`${origen}/app.html`, { headers: PERMISO });
      shell = res.ok ? await res.text() : '';
    } catch {}
  }
  if (!shell.includes('<div id="root"></div>')) shell = '';
  if (!shell) return new Response('Zarza no está disponible ahora.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });

  let pagina: Pagina | null = null;
  try {
    const id = q.get('id') ?? '';
    switch (q.get('t')) {
      case 'v':
        pagina = await paginaVersiculo(leer, q.get('l') ?? '', entero(q.get('c')), entero(q.get('v')));
        break;
      case 'palabra':
        pagina = await paginaPalabra(leer, id);
        break;
      case 'ficha':
        pagina = await paginaFicha(leer, id.toLowerCase());
        break;
      case 'diccionario':
        pagina = await paginaDiccionario(leer, id);
        break;
      case 'mapa':
        pagina = await paginaMapa(leer, q.get('l') ?? '', entero(q.get('c')));
        break;
      case 'estudio': {
        const sql = baseCompartidos();
        const e = sql ? await leerCompartido(sql, id) : null;
        pagina = e ? paginaEstudio(e) : null;
        break;
      }
      case 'grupo': {
        const sql = baseCompartidos();
        const codigo = id.toUpperCase().replace(/[^A-Z0-9]/g, '');
        const [g] = sql && codigo
          ? await sql<{ nombre: string; miembros: number }[]>`
              select g.nombre, (select count(*)::int from miembros m where m.grupo_id = g.id) as miembros
              from grupos g where g.codigo = ${codigo}`
          : [];
        pagina = g ? paginaGrupo({ codigo, nombre: g.nombre, miembros: g.miembros }) : null;
        break;
      }
      case 'pareja': {
        const sql = baseCompartidos();
        const codigo = id.toUpperCase().replace(/[^A-Z0-9]/g, '');
        const [p] = sql && codigo
          ? await sql<{ nombre: string | null }[]>`
              select u.nombre from parejas p join usuarios u on u.id = p.a where p.codigo = ${codigo} and p.b is null`
          : [];
        pagina = p ? paginaPareja({ codigo, nombre: p.nombre }) : null;
        break;
      }
    }
  } catch (e) {
    console.warn('[pagina]', q.toString(), e);
  }
  // Lo que sale de la base (un estudio compartido que se puede quitar, una invitación que cambia de código o de
  // miembros): la red lo guarda poco.
  const deLaBase = ['estudio', 'grupo', 'pareja'].includes(q.get('t') ?? '');
  const headers = {
    'Content-Type': 'text/html; charset=utf-8',
    ...(deLaBase ? { 'Cache-Control': 'public, max-age=0, must-revalidate', 'Vercel-CDN-Cache-Control': 'max-age=300' } : CACHE),
  };
  // Sin página propia (un id que no existe): la app sola, que muestra «no encontrada», y que Google no la guarde.
  if (!pagina) return new Response(shell.replace('</title>', '</title>\n    <meta name="robots" content="noindex" />'), { status: 404, headers });
  // Una ficha pedida sin el nombre (/ficha/h1732) o con otro (/ficha/h1732-davd): a la dirección canónica con nombre,
  // la misma que enlaza la app (src/lib/fichaRuta.ts).
  if (q.get('t') === 'ficha' && `/ficha/${q.get('id') ?? ''}` !== pagina.ruta) {
    const resto = new URLSearchParams([...q].filter(([k]) => k !== 't' && k !== 'id')).toString();
    return new Response(null, { status: 301, headers: { Location: pagina.ruta + (resto ? `?${resto}` : ''), ...CACHE } });
  }
  return new Response(armar(shell, pagina), { status: 200, headers });
}
