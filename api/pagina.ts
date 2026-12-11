// Función de Vercel: las páginas en HTML para buscadores y asistentes de IA (api/_paginas.ts). vercel.json manda aquí
//   /juan/10/28            versículo        → ?t=v&l=juan&c=10&v=28
//   /concordancia/G0026    palabra original → ?t=palabra&id=G0026
//   /ficha/h1732           persona o lugar  → ?t=ficha&id=h1732
//   /diccionario/838113    artículo         → ?t=diccionario&id=838113
//   /mapa/juan/10          lugares          → ?t=mapa&l=juan&c=10
// Lee app.html y los datos de la misma app (archivos estáticos, servidos por la red de Vercel) y guarda la respuesta en
// esa red un día. Si algo falla, devuelve la app sola: la persona nunca ve un error por culpa de esta página.

import { gunzipSync } from 'node:zlib';

import { armar, paginaDiccionario, paginaFicha, paginaMapa, paginaPalabra, paginaVersiculo, type Leer, type Pagina } from './_paginas';

const CACHE = {
  'Cache-Control': 'public, max-age=0, must-revalidate',
  'Vercel-CDN-Cache-Control': 'max-age=86400, stale-while-revalidate=604800',
};

// En las vistas previas protegidas, la propia función necesita el permiso de Vercel para leer los archivos de la app
const PERMISO: Record<string, string> = process.env.VERCEL_AUTOMATION_BYPASS_SECRET
  ? { 'x-vercel-protection-bypass': process.env.VERCEL_AUTOMATION_BYPASS_SECRET }
  : {};

function lector(origen: string): Leer {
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
  const origen = url.origin;
  const leer = lector(origen);
  let shell = '';
  try {
    const res = await fetch(`${origen}/app.html`, { headers: PERMISO });
    shell = res.ok ? await res.text() : '';
  } catch {}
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
    }
  } catch (e) {
    console.warn('[pagina]', q.toString(), e);
  }
  const headers = { 'Content-Type': 'text/html; charset=utf-8', ...CACHE };
  // Sin página propia (un id que no existe): la app sola, que muestra «no encontrada», y que Google no la guarde.
  if (!pagina) return new Response(shell.replace('</title>', '</title>\n    <meta name="robots" content="noindex" />'), { status: 404, headers });
  return new Response(armar(shell, pagina), { status: 200, headers });
}
