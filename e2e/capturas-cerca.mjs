// Capturas de «Comunidad sana» (no es una prueba): Cerca de ti, leer juntos, Oré con una línea, «¿Sigue vigente?»,
// la pausa antes de publicar y la promesa de privacidad.
// node e2e/capturas-cerca.mjs <carpeta>, con el servidor de pruebas corriendo (npx tsx e2e/support/server.ts) y psql.
import { execSync } from 'node:child_process';

import { chromium, devices } from '@playwright/test';

const BASE = 'http://localhost:8081';
const OUT = process.argv[2];
const DB = process.env.DATABASE_URL ?? 'postgres://postgres:postgres@127.0.0.1:5432/biblia_e2e';
const hoy = new Date().toISOString().slice(0, 10);
const r = Math.random().toString(36).slice(2, 6);
const psql = (q) => execSync(`psql "${DB}" -tAc "${q}"`).toString().trim();

async function api(accion, body = {}, llave) {
  const res = await fetch(`${BASE}/api/comunidades`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(llave ? { Authorization: `Bearer ${llave}` } : {}) },
    body: JSON.stringify({ accion, hoy, ...body }),
  });
  if (!res.ok) throw new Error(`${accion}: ${await res.text()}`);
  return res.json();
}
const cuenta = (nombre) => api('registrarse', { nombre, correo: `${nombre.replace(/\W/g, '').toLowerCase()}${r}@prueba.dev`, clave: 'clave-segura-1' });
const amigos = async (a, b) => {
  await api('pedirAmistad', { usuario: b.usuario.id }, a.llave);
  await api('responderAmistad', { usuario: a.usuario.id, aceptar: true }, b.llave);
};

const mike = await cuenta('Mike Blanco');
const laura = await cuenta('Laura Gómez');
const pablo = await cuenta('Pablo Ruiz');
const ana = await cuenta('Ana Torres');
const sofia = await cuenta('Sofía Mejía');
for (const o of [laura, pablo, ana, sofia]) await amigos(mike, o);

// Lo leído hoy y el capítulo leído juntos.
await api('leido', { libro: 'jhn', capitulo: 3 }, mike.llave);
await api('leido', { libro: 'jhn', capitulo: 3 }, laura.llave);
await api('leido', { libro: 'jhn', capitulo: 3 }, pablo.llave);
await api('leido', { libro: 'jhn', capitulo: 4 }, pablo.llave);
await api('leido', { libro: 'psa', capitulo: 23 }, ana.llave);
await api('leido', { libro: 'rom', capitulo: 8 }, sofia.llave);
await api('charlar', { libro: 'jhn', capitulo: 3, texto: '«El viento sopla de donde quiere»: me consuela que no tengo que entenderlo todo para nacer de nuevo.' }, laura.llave);
await api('charlar', { libro: 'jhn', capitulo: 3, texto: 'A mí me impactó que Nicodemo llegó de noche. Hay preguntas que uno hace a escondidas.' }, pablo.llave);

// Un grupo con un pedido de oración de Ana, y uno de Mike de hace ocho días.
const { id: grupo } = await api('crearGrupo', { nombre: 'Célula de los jueves', tipo: 'celula' }, mike.llave);
const codigo = psql(`select codigo from grupos where id = '${grupo}'`);
for (const o of [laura, ana]) await api('unirse', { codigo }, o.llave);
await api('nuevaPeticion', { grupo, texto: 'Por la entrevista de trabajo de mi esposo el viernes. Estamos un poco ansiosos.' }, ana.llave);
const { id: mia } = await api('nuevaPeticion', { grupo, texto: 'Por la salud de mi mamá, que sigue en exámenes.' }, mike.llave);
psql(`update peticiones set creado = now() - interval '8 days' where id = '${mia}'`);
await api('orar', { peticion: mia }, laura.llave);
await api('orar', { peticion: mia }, ana.llave);

// Una publicación de Mike con reacciones y una línea, y una de Laura para reaccionar.
const { id: post } = await api('publicar', { tipo: 'resaltado', audiencia: 'amigos', libro: 'psa', capitulo: 46, versiculo: 10, datos: { color: 'azul' }, texto: 'Lo necesitaba hoy.' }, mike.llave);
await api('meGusta', { id: post, reaccion: 'ore', nota: 'Oré para que encuentres esa quietud esta semana, hermano.' }, laura.llave);
await api('meGusta', { id: post, reaccion: 'amen' }, pablo.llave);
await api('meGusta', { id: post, reaccion: 'mehablo' }, ana.llave);
await api('publicar', { tipo: 'reflexion', audiencia: 'amigos', texto: 'Hoy entendí que esperar en Dios no es quedarse quieto, es confiar mientras caminas.' }, laura.llave);

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
async function page({ desktop = false, theme } = {}) {
  const scheme = { colorScheme: theme === 'oscuro' ? 'dark' : 'light', locale: 'es-CO' };
  const ctx = await browser.newContext(
    desktop ? { viewport: { width: 1280, height: 860 }, ...scheme } : { ...devices['Pixel 7'], viewport: { width: 412, height: 915 }, ...scheme },
  );
  const p = await ctx.newPage();
  await p.addInitScript((c) => localStorage.setItem('cuenta', c), JSON.stringify(mike));
  return p;
}
const wait = (ms) => new Promise((res) => setTimeout(res, ms));
const shot = async (p, name, full = false) => {
  await wait(900);
  await p.screenshot({ path: `${OUT}/${name}.png`, fullPage: full });
};

async function recorrido(prefix, opts) {
  const p = await page(opts);
  await p.goto(`${BASE}/comunidades`);
  await p.getByText('Cerca de ti').waitFor({ timeout: 15000 });
  await p.getByTestId('cerca-leyo').first().waitFor();
  await shot(p, `${prefix}-1-cerca`);
  // El muro, más abajo, con reacciones.
  await p.getByText('Lo que comparten').scrollIntoViewIfNeeded();
  const ore = p.getByTestId('reaccion-ore').first();
  if ((await ore.getAttribute('aria-selected')) !== 'true') await ore.click();
  await p.getByTestId('reaccion-linea-abrir').first().click();
  await p.getByLabel(/Unas palabras para/).first().fill('Oré para que lo vivas hoy');
  await shot(p, `${prefix}-2-muro-ore`);
  await p.getByTestId('promesa-privacidad').scrollIntoViewIfNeeded();
  await shot(p, `${prefix}-3-promesa`);
  // Lo que me dijeron en mi publicación.
  await p.goto(`${BASE}/comunidades/publicacion/${post}`);
  await p.getByText('Lo que te dijeron').waitFor();
  await shot(p, `${prefix}-4-lo-que-te-dijeron`);
  // La pausa.
  await p.getByPlaceholder('Escribe un comentario…').fill('Eso que dices es de un hereje, no sabes nada');
  await p.getByRole('button', { name: 'Comentar', exact: true, disabled: false }).click();
  await p.getByTestId('pausa').waitFor();
  await p.getByTestId('pausa').scrollIntoViewIfNeeded();
  await shot(p, `${prefix}-5-pausa`);
  // La charla del capítulo leído juntos.
  await p.goto(`${BASE}/comunidades/charla/jhn/3`);
  await p.getByTestId('charla-mensaje').first().waitFor();
  await shot(p, `${prefix}-6-charla`);
  // El grupo: «¿Sigue vigente?».
  await p.goto(`${BASE}/grupos/${grupo}?tab=oracion`);
  await p.getByTestId('sigue-vigente').waitFor();
  await p.getByTestId('sigue-vigente').scrollIntoViewIfNeeded();
  await shot(p, `${prefix}-7-sigue-vigente`);
  // El final de un capítulo: «¿Lo leemos juntos?».
  await p.goto(`${BASE}/juan/3`);
  const terminar = p.getByRole('button', { name: 'Terminé este capítulo' });
  await terminar.waitFor({ timeout: 15000 }).catch(() => {});
  if (await terminar.count()) await terminar.click();
  await p.getByTestId('leer-juntos').waitFor({ timeout: 15000 });
  await p.getByTestId('leer-juntos').evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await shot(p, `${prefix}-8-leer-juntos`);
  await p.goto(`${BASE}/comunidades/privacidad`);
  await p.getByText('Lo que compartes en Zarza no se vende').waitFor();
  await shot(p, `${prefix}-9-privacidad`);
  await p.context().close();
}

await recorrido('m', {});
await recorrido('o', { theme: 'oscuro' });
await recorrido('d', { desktop: true });
await browser.close();
