// Capturas de «Llevar la psicología de los retos a otras funciones» (no es una prueba): node e2e/capturas-psicologia.mjs
// <carpeta> [parte], con el servidor de pruebas corriendo (ZARZA_OFICIAL=1 npx tsx e2e/support/server.ts) y CHROMIUM
// con la ruta del navegador. Final del capítulo, devocional, «Dios respondió», Taller, Zarza del día y planes.
import { randomUUID } from 'node:crypto';
import { chromium, devices } from '@playwright/test';

const BASE = 'http://localhost:8081';
const OUT = process.argv[2];
const SOLO = process.argv[3];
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
const r = () => Math.random().toString(36).slice(2, 7);
const cuenta = (nombre) => api('registrarse', { nombre, correo: `${r()}@prueba.test`, clave: 'clave-segura-1' });

/** Otras personas que ya tocaron y escribieron en un muro (unas con nombre, otras sin él). */
async function sembrar(muro, gente) {
  for (const [nombre, eleccion, texto] of gente) {
    if (nombre) {
      const c = await cuenta(nombre);
      if (eleccion) await api('muroTocar', { muro, eleccion }, c.llave);
      if (texto) await api('muroEscribir', { muro, texto, anonima: false }, c.llave);
    } else {
      const participante = randomUUID();
      if (eleccion) await api('muroTocar', { muro, eleccion, participante });
      if (texto) await api('muroEscribir', { muro, texto, participante });
    }
  }
}

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
const nuevoCtx = async (c, { tema = 'claro', desktop = false, extra = {} } = {}) => {
  const scheme = { colorScheme: tema === 'oscuro' ? 'dark' : 'light', locale: 'es-CO' };
  const ctx = await browser.newContext(
    desktop ? { viewport: { width: 1280, height: 860 }, ...scheme } : { ...devices['Pixel 7'], viewport: { width: 412, height: 915 }, ...scheme },
  );
  const p = await ctx.newPage();
  await p.addInitScript(
    ([c, extra]) => {
      if (c) localStorage.setItem('cuenta', c);
      for (const [k, v] of Object.entries(extra)) localStorage.setItem(k, v);
      localStorage.setItem('deslizar-guia', '1');
      localStorage.setItem('bienvenida-vista', '1');
      localStorage.setItem('comunidad-muro-primero', '1');
    },
    [c ? JSON.stringify(c) : null, extra],
  );
  return { ctx, p };
};
const shot = async (p, nombre) => {
  await p.getByText('Tu progreso quedó guardado en tu cuenta').waitFor({ state: 'hidden', timeout: 8000 }).catch(() => {});
  return p.screenshot({ path: `${OUT}/${nombre}.jpg`, type: 'jpeg', quality: 82 });
};
const alCentro = async (p, id, subir = -24) => {
  await p.getByTestId(id).first().evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await p.evaluate((subir) => {
    const el = [...document.querySelectorAll('div')].find((d) => d.scrollHeight > d.clientHeight + 50 && getComputedStyle(d).overflowY !== 'visible');
    (el ?? document.scrollingElement).scrollBy(0, subir);
  }, subir);
  await wait(600);
};
const bajarTodo = (p) =>
  p.evaluate(() => {
    for (const el of document.querySelectorAll('div')) {
      if (el.offsetParent === null || el.scrollHeight <= el.clientHeight + 4) continue;
      const { overflowY } = getComputedStyle(el);
      if (overflowY === 'auto' || overflowY === 'scroll') el.scrollTop = el.scrollHeight;
    }
  });
const parte = (n) => !SOLO || SOLO === n;

// B · Final del capítulo: un toque, cómo respondió la comunidad, una línea y lo de los demás.
if (parte('b')) {
  await sembrar('cap:jhn-15', [
    ['Ana Restrepo', 'Me consoló', 'Que sin Él nada puedo hacer, y que no tengo que poder solo.'],
    [null, 'Un llamado', 'Permanecer: volver a orar en la mañana antes del celular.'],
    ['Tomás Gil', 'Me consoló', null],
    [null, 'Me confrontó', 'La poda duele, pero es para dar más fruto. Eso me confrontó esta semana.'],
    [null, 'Me consoló', null],
    ['Carolina Ruiz', 'Una promesa', '«Ya no os llamaré siervos… os he llamado amigos». Me lo llevo.'],
  ]);
  for (const tema of ['claro', 'oscuro']) {
    const yo = await cuenta('Lucía Mesa');
    // Instalar la app y los avisos van antes: aquí se dejan cerrados para ver la pregunta.
    const { ctx, p } = await nuevoCtx(yo, { tema, extra: { 'final-cerradas': JSON.stringify(['app:jhn.15', 'avisos:jhn.15']) } });
    await p.goto(`${BASE}/juan/15`);
    await p.locator('[data-testid="fin-del-texto"]').first().waitFor({ state: 'attached' });
    for (let i = 0; i < 25; i++) {
      await bajarTodo(p);
      if (await p.getByTestId('capitulo-muro-encuesta').first().isVisible().catch(() => false)) break;
      await wait(800);
    }
    await alCentro(p, 'pregunta-capitulo');
    await shot(p, `b1-capitulo-pregunta-${tema}`);
    await p.getByTestId('capitulo-muro-encuesta-Me consoló').click();
    await p.getByTestId('capitulo-muro-texto').waitFor();
    await alCentro(p, 'pregunta-capitulo');
    await shot(p, `b2-capitulo-respuesta-${tema}`);
    await p.getByTestId('capitulo-muro-texto').fill('Que la poda no es castigo: es cuidado del Padre.');
    await p.getByTestId('capitulo-muro-enviar').click();
    await p.getByTestId('capitulo-muro-lineas').waitFor();
    await alCentro(p, 'capitulo-muro-lineas', -200);
    await shot(p, `b3-capitulo-muro-${tema}`);
    await ctx.close();
  }
}

// A · Devocional: en Medita, la frase que te detuvo abre lo que otros vieron en el pasaje.
if (parte('a')) {
  await sembrar('dev:jhn-15', [
    ['Ana Restrepo', '5', '«Separados de mí nada podéis hacer». Llevo semanas intentándolo sola.'],
    [null, '9', '«Permaneced en mi amor»: no es esforzarme más, es quedarme.'],
    ['Tomás Gil', '15', 'Amigos, no siervos. Eso cambia cómo oro.'],
  ]);
  for (const tema of ['oscuro']) {
    const yo = await cuenta('Lucía Mesa');
    const { ctx, p } = await nuevoCtx(yo, { tema, extra: { ajustes: JSON.stringify({ permisoIA: true }) } });
    await p.goto(`${BASE}/devocional/jhn/15?v=5`);
    await wait(3000);
    const derecha = () => p.mouse.click(395, 600);
    await derecha();
    await wait(1500);
    await p.getByText(/Separados de mí nada podéis hacer|separados de mí nada/i).first().click().catch(() => {});
    await wait(500);
    await derecha();
    await p.getByTestId('devocional-muro-abrir').waitFor({ timeout: 30000 });
    await alCentro(p, 'devocional-muro-abrir', -420);
    await shot(p, `a1-devocional-candado-${tema}`);
    await p.getByTestId('devocional-muro-abrir').click();
    await p.getByTestId('devocional-muro-texto').waitFor();
    await alCentro(p, 'devocional-muro-texto', -160);
    await shot(p, `a2-devocional-compartir-${tema}`);
    if (!(await p.getByTestId('devocional-muro-texto').inputValue())) await p.getByTestId('devocional-muro-texto').fill('«Separados de mí nada podéis hacer».');
    await p.getByTestId('devocional-muro-enviar').click();
    await p.getByTestId('devocional-muro-lineas').waitFor();
    await alCentro(p, 'devocional-muro-lineas', -40);
    await shot(p, `a3-devocional-muro-${tema}`);
    await ctx.close();
  }
}

// C · «Dios respondió»: un toque, el cierre con los días orando y, si quiere, contarlo para animar a otros.
if (parte('c')) {
  await sembrar('ora:respondio', [
    [null, 'Sí, como pedí', 'Pedí trabajo para mi papá durante cinco meses. Lo llamaron el lunes.'],
    [null, 'Me dio paz', 'No sanó como yo quería, pero tengo paz. Eso también fue respuesta.'],
    ['Ana Restrepo', 'De otra manera', 'Oré por volver con él y Dios me mostró otro camino. Hoy lo agradezco.'],
  ]);
  for (const tema of ['claro', 'oscuro']) {
    const yo = await cuenta('Lucía Mesa');
    const hace = Date.now() - 23 * 86_400_000;
    const oraciones = [
      { id: 'o1', titulo: 'Trabajo para mi hermano', created: hace, versiculos: [], momento: 'noche' },
      { id: 'o2', titulo: 'Paz en la casa', created: Date.now() - 4 * 86_400_000, versiculos: [] },
    ];
    const { ctx, p } = await nuevoCtx(yo, { tema, extra: { oraciones: JSON.stringify(oraciones) } });
    await p.goto(`${BASE}/diario?vista=oraciones`);
    await p.getByText('Trabajo para mi hermano').first().waitFor();
    await wait(800);
    if (tema === 'claro') await shot(p, 'c0-oraciones-momento');
    await p.getByText('Dios respondió').first().click();
    await p.getByTestId('respuesta-como').waitFor();
    await p.getByRole('radio', { name: 'Sí, como pedí' }).click();
    await wait(400);
    await shot(p, `c1-respondio-toque-${tema}`);
    await p.getByRole('button', { name: 'Guardar respuesta' }).click();
    await p.getByTestId('respuesta-cierre').waitFor();
    await wait(600);
    await shot(p, `c2-respondio-cierre-${tema}`);
    await p.getByText('Contarlo para animar a otros').click();
    await p.getByTestId('respuesta-muro-texto').fill('Después de 23 días orando, a mi hermano lo llamaron de la entrevista.');
    await p.getByTestId('respuesta-muro-enviar').click();
    await p.getByTestId('respuesta-muro-lineas').waitFor();
    await p.getByTestId('respuesta-muro-lineas').scrollIntoViewIfNeeded();
    await wait(500);
    await shot(p, `c3-respondio-muro-${tema}`);
    await ctx.close();
  }
}

// D · Taller: empezar tocando, con la barra de avance (teléfono y escritorio).
if (parte('d')) {
  for (const [tema, desktop] of [['claro', false], ['oscuro', false], ['claro', true]]) {
    const yo = await cuenta('Lucía Mesa');
    const { ctx, p } = await nuevoCtx(yo, { tema, desktop });
    await p.goto(`${BASE}/taller/preparar`);
    await p.getByTestId('taller-avance').waitFor();
    await alCentro(p, 'taller-avance', -60);
    const nombre = desktop ? 'escritorio' : tema;
    await shot(p, `d1-taller-antes-${nombre}`);
    await p.getByTestId('taller-para').getByText('Jóvenes').click();
    await p.getByTestId('taller-viven').getByText('Ansiedad').click();
    await p.getByTestId('taller-viven').getByText('Dudas').click();
    await p.getByTestId('taller-tono').getByText('Cercano').click();
    await wait(500);
    await alCentro(p, 'taller-avance', -60);
    await shot(p, `d2-taller-tocado-${nombre}`);
    await ctx.close();
  }
}

// E · Zarza del día con su encuesta de un toque, en el muro de Comunidad.
if (parte('e')) {
  for (const tema of ['claro', 'oscuro']) {
    const yo = await cuenta('Lucía Mesa');
    const { ctx, p } = await nuevoCtx(yo, { tema });
    // La reflexión de Zarza del 16-dic (la del día en el muro cambia cada día; aquí, en su página).
    const id = '20c8c45c-c8af-4cfb-8428-c731ce243701';
    await sembrar(`zarza:${id}`, [[null, 'Lo necesitaba'], [null, 'Me da paz'], [null, 'Lo necesitaba'], ['Ana Restrepo', 'Lo voy a compartir']]);
    await p.goto(`${BASE}/comunidades/publicacion/${id}`);
    const enc = p.getByTestId('zarza-encuesta').first();
    await enc.waitFor({ state: 'attached', timeout: 30000 });
    // Otras personas ya respondieron esta encuesta.
    await enc.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await wait(800);
    await shot(p, `e1-zarza-encuesta-${tema}`);
    await enc.getByRole('radio').first().click();
    await enc.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await wait(1200);
    await shot(p, `e2-zarza-tocada-${tema}`);
    await ctx.close();
  }
}

// F · Planes: «¿Cuándo vas a leer?» y el día 1 que ya leyó hoy.
if (parte('f')) {
  for (const tema of ['claro', 'oscuro']) {
    const yo = await cuenta('Lucía Mesa');
    const { ctx, p } = await nuevoCtx(yo, { tema, extra: { 'planes.leidosHoy': JSON.stringify({ fecha: new Date().toLocaleDateString('en-CA'), caps: ['jhn.1', 'jhn.2'] }) } });
    await p.goto(`${BASE}/planes/juan`);
    await p.getByRole('button', { name: 'Empezar el plan' }).click();
    await p.getByTestId('plan-momento').waitFor();
    await p.getByRole('radio', { name: 'Al despertar' }).click();
    await wait(500);
    await p.evaluate(() => window.scrollTo(0, 0));
    await shot(p, `f1-plan-${tema}`);
    await alCentro(p, 'plan-momento', -300);
    await shot(p, `f2-plan-momento-${tema}`);
    await ctx.close();
  }
}

await browser.close();
console.log('listo');
