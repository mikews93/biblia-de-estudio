// Capturas de /cuidar → Comunidad (no es una prueba): node e2e/capturas-comunidad-uso.mjs <carpeta>, con el servidor de
// pruebas corriendo (ZARZA_OFICIAL=1 npx tsx e2e/support/server.ts), imágenes c0..c3.png y prueba.webm en
// dist/fotos-prueba/zarza/demo/. Primero una persona recorre Comunidad de verdad (el teléfono manda sus sumas) y se
// muestra lo que llegó; después se suman números de muestra para ver la pantalla con un mes de uso.
import { execSync } from 'node:child_process';
import { chromium, devices } from '@playwright/test';

const BASE = 'http://localhost:8081';
const OUT = process.argv[2];
const DB = process.env.DATABASE_URL ?? 'postgres://postgres:postgres@127.0.0.1:5432/biblia_e2e';
const wait = (ms) => new Promise((res) => setTimeout(res, ms));

async function api(accion, body = {}, llave) {
  const res = await fetch(`${BASE}/api/comunidades`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(llave ? { Authorization: `Bearer ${llave}` } : {}) },
    body: JSON.stringify({ accion, ...body }),
  });
  if (!res.ok) throw new Error(`${accion}: ${await res.text()}`);
  return res.json();
}
const psql = (q) => execSync(`psql "${DB}" -qAt -c "${q.replace(/"/g, '\\"')}"`).toString().trim();
const r = () => Math.random().toString(36).slice(2, 7);
const cuenta = (nombre, correo) => api('registrarse', { nombre, correo: correo ?? `${r()}@prueba.test`, clave: 'clave-segura-1' });

// Videos y carruseles de Rvela (antes, un pedido para que el servidor cree sus tablas en una base nueva).
await api('descubrir', {}, (await cuenta('Primera')).llave);
psql(`create table if not exists uso_diario (dia date not null, clave text not null, n int not null default 0, primary key (dia, clave))`);
psql(`delete from publicaciones where clave like 'medio:%'; delete from zarza_medios; delete from uso_diario;`);
const img = (i) => `/fotos-prueba/zarza/demo/c${i}.png`;
const medios = [
  ['carrusel', `["${img(0)}","${img(1)}","${img(2)}"]`, 'Lo que casi nadie nota en Juan 21: Jesús prepara el desayuno antes de preguntarle a Pedro si lo ama.', 'vertical'],
  ['video', '["/fotos-prueba/zarza/demo/prueba.webm"]', 'Jésed: el amor que no suelta. La palabra que el Antiguo Testamento usa para el amor leal de Dios.', 'historia'],
  ['carrusel', `["${img(1)}","${img(3)}"]`, 'Las dos a la vez: Dios es justo y perdona. Romanos 3:26 en dos imágenes.', 'vertical'],
  ['video', '["/fotos-prueba/zarza/demo/prueba.webm"]', 'Pregunta incómoda: ¿por qué Dios permitió el diluvio?', 'historia'],
  ['carrusel', `["${img(2)}","${img(0)}"]`, '9 proverbios para la semana: la lengua, el trabajo y los amigos.', 'vertical'],
];
for (const [tipo, urls, texto, formato] of medios) {
  psql(`insert into zarza_medios (tipo, urls, texto, formato) values ('${tipo}', '${urls}', '${texto}', '${formato}')`);
}

// Personas: dos amigos que publican y una cuenta que recorre.
const ana = await cuenta('Ana Restrepo');
const tomas = await cuenta('Tomás Gil');
const yo = await cuenta('Lucía Mesa');
for (const amigo of [ana, tomas]) {
  await api('pedirAmistad', { usuario: amigo.usuario.id }, yo.llave);
  await api('responderAmistad', { usuario: yo.usuario.id, aceptar: true }, amigo.llave);
}
await api('publicar', { tipo: 'pregunta', texto: '¿Cómo leen ustedes los salmos de lamento? A mí me cuestan.' }, ana.llave);
await api('publicar', { tipo: 'reflexion', texto: 'Hoy me quedé con Juan 21: el desayuno antes de la pregunta.' }, tomas.llave);
await api('publicar', { tipo: 'resaltado', libro: 'psa', capitulo: 23, versiculo: 1, version: 'rv1909' }, ana.llave);

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });

// 1) Un recorrido de verdad: el muro, Deslizar y una reacción. medir.ts solo cuenta en los dominios públicos:
//    __medirSiempre lo deja contar aquí.
{
  const ctx = await browser.newContext({ ...devices['Pixel 7'], locale: 'es-CO' });
  const p = await ctx.newPage();
  await p.addInitScript((c) => {
    localStorage.setItem('cuenta', c);
    localStorage.setItem('deslizar-guia', '1');
    window.__medirSiempre = true;
  }, JSON.stringify(yo));
  await p.goto(`${BASE}/comunidades`);
  await p.getByTestId('entrada-deslizar').waitFor();
  await wait(1500);
  await p.mouse.wheel(0, 900);
  await wait(800);
  await p.getByTestId('entrada-deslizar').click();
  await p.getByTestId('deslizar').waitFor();
  await wait(1800);
  for (let i = 0; i < 12; i++) {
    await p.keyboard.press('ArrowDown');
    await wait(i % 3 ? 900 : 5600);
  }
  await wait(16_000);
  await ctx.close();
  console.log('Lo que mandó el teléfono:\n' + psql(`select clave || ' = ' || n from uso_diario order by clave`));
}

// 2) Números de muestra de un mes, para ver la pantalla llena (solo en la base de pruebas).
const ids = psql(`select id from zarza_medios order by creado`).split('\n');
const muestra = {
  'pantalla:comunidades': 214, 'embudo:con-cuenta': 96, 'embudo:sin-cuenta': 118, 'embudo:con-amigos': 21, 'embudo:sin-amigos': 75,
  'embudo:entrada-deslizar': 41, 'embudo:deslizar': 52, 'embudo:deslizar-sin-amigos': 38, 'embudo:deslizar-3': 39, 'embudo:deslizar-10': 17,
  'embudo:deslizar-30': 4, 'embudo:al-dia': 9, 'embudo:fin': 2, 'embudo:interactuar': 11, 'embudo:ver-muro': 63,
  'embudo:publicar-abrir': 8, 'embudo:publicar': 3, 'embudo:pedir-amistad': 5,
  'com:ver:video': 44, 'com:mirar:video': 31, 'com:pasar:video': 6, 'com:mitad:video': 25, 'com:fin:video': 14, 'com:reaccion:video': 6, 'com:compartir:video': 3, 'com:comentar:video': 1,
  'com:ver:carrusel': 47, 'com:mirar:carrusel': 22, 'com:pasar:carrusel': 15, 'com:mitad:carrusel': 19, 'com:fin:carrusel': 9, 'com:reaccion:carrusel': 3,
  'com:ver:zarza-dia': 81, 'com:mirar:zarza-dia': 9, 'com:pasar:zarza-dia': 46, 'com:reaccion:zarza-dia': 2,
  'com:ver:zarza-mas': 39, 'com:mirar:zarza-mas': 7, 'com:pasar:zarza-mas': 24,
  'com:ver:gente-pregunta': 12, 'com:mirar:gente-pregunta': 8, 'com:comentar:gente-pregunta': 3, 'com:reaccion:gente-pregunta': 2, 'com:abrir:gente-pregunta': 5,
  'com:ver:gente-resaltado': 15, 'com:mirar:gente-resaltado': 6, 'com:reaccion:gente-resaltado': 4,
  'com:ver:gente-reflexion': 9, 'com:reaccion:gente-reflexion': 2,
  [`medio:ver:${ids[0]}`]: 21, [`medio:fin:${ids[0]}`]: 8, [`medio:reaccion:${ids[0]}`]: 2,
  [`medio:ver:${ids[1]}`]: 24, [`medio:fin:${ids[1]}`]: 9, [`medio:compartir:${ids[1]}`]: 2,
  [`medio:ver:${ids[2]}`]: 14, [`medio:fin:${ids[2]}`]: 1,
  [`medio:ver:${ids[3]}`]: 20, [`medio:fin:${ids[3]}`]: 5, [`medio:compartir:${ids[3]}`]: 1,
  [`medio:ver:${ids[4]}`]: 12,
};
const valores = Object.entries(muestra)
  .map(([c, n]) => `((now() at time zone 'America/Bogota')::date - 3, '${c}', ${n})`)
  .join(',');
psql(`insert into uso_diario (dia, clave, n) values ${valores} on conflict (dia, clave) do update set n = uso_diario.n + excluded.n`);
// Algunas reacciones y comentarios en la base, de personas que no cuidan.
const pubs = (await api('descubrir', {}, tomas.llave)).publicaciones.filter((p) => p.datos.medio);
for (const [i, pub] of pubs.slice(0, 3).entries()) {
  await api('meGusta', { id: pub.id, si: true, reaccion: i ? 'amen' : undefined }, tomas.llave);
  if (!i) await api('comentar', { id: pub.id, texto: '¡Qué detalle! No lo había visto.' }, ana.llave);
}

// 3) /cuidar → Comunidad, en el teléfono (claro y oscuro) y en el computador.
const sesion = await cuenta('Cuidadora', 'cuidadora@prueba.test').catch(() =>
  api('entrar', { correo: 'cuidadora@prueba.test', clave: 'clave-segura-1' }),
);

async function capturas(prefijo, { desktop = false, tema = 'claro' } = {}) {
  const scheme = { colorScheme: tema === 'oscuro' ? 'dark' : 'light', locale: 'es-CO' };
  const ctx = await browser.newContext(desktop ? { viewport: { width: 1280, height: 860 }, ...scheme } : { ...devices['Pixel 7'], viewport: { width: 412, height: 915 }, ...scheme });
  const p = await ctx.newPage();
  await p.addInitScript((c) => localStorage.setItem('cuenta', c), JSON.stringify(sesion));
  await p.goto(`${BASE}/cuidar?tab=comunidad`);
  await p.getByTestId('cuidar-comunidad').waitFor({ timeout: 30_000 });
  await wait(1500);
  // Espera a que se vaya el aviso de «progreso guardado».
  await wait(4500);
  const arriba = async (id, nombre) => {
    await p.getByTestId(id).evaluate((el) => el.scrollIntoView({ block: 'start' }));
    await p.evaluate(() => {
      const el = [...document.querySelectorAll('div')].find((d) => d.scrollHeight > d.clientHeight + 50 && getComputedStyle(d).overflowY !== 'visible');
      (el ?? document.scrollingElement).scrollBy(0, -16);
    });
    await wait(600);
    await p.screenshot({ path: `${OUT}/${prefijo}-${nombre}.png` });
  };
  await arriba('comunidad-titulo', '1-diagnostico');
  await arriba('comunidad-camino', '2-camino');
  await arriba('comunidad-clases', '3-por-clase');
  await arriba('comunidad-red', '4-red');
  await arriba('comunidad-rvela', '5-rvela');
  await ctx.close();
}
await capturas('m', {});
await capturas('o', { tema: 'oscuro' });
await capturas('d', { desktop: true });
await browser.close();
