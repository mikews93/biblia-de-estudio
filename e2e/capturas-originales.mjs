// Capturas de las palabras del griego y el hebreo que se tocan en los textos (no es una prueba):
// node e2e/capturas-originales.mjs <carpeta>, con el servidor de pruebas corriendo (npx tsx e2e/support/server.ts).
// El mensaje se carga como lo dejaba el borrador de la IA: con *dianoigon* y la cita repetida «(Lucas 24:32) Lucas 24:32».
import { chromium, devices } from '@playwright/test';

const BASE = process.env.BASE ?? 'http://127.0.0.1:8081';
const OUT = process.argv[2];

async function post(path, body, llave) {
  const r = await fetch(BASE + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(llave ? { Authorization: `Bearer ${llave}` } : {}) },
    body: JSON.stringify(body),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(JSON.stringify(j));
  return j;
}
const cuenta = (nombre) =>
  post('/api/comunidades', {
    accion: 'registrarse',
    nombre,
    correo: `${nombre.split(' ')[0].toLowerCase()}${Date.now()}${Math.random().toString(36).slice(2, 6)}@prueba.test`,
    clave: 'clave-segura-1',
  });

const s = (id, titulo, texto, claves, minutos) => ({ id, titulo, ayuda: '', texto, claves, minutos });
const mensaje = (id) => ({
  id,
  tipo: 'sermon',
  titulo: 'Escudriñar las Escrituras',
  pasaje: { book: 'act', chapter: 17, from: 10, to: 12 },
  plantilla: 'expositiva',
  observacion: '',
  tema: 'La Palabra abierta',
  complemento: 'enciende el corazón de quien la escudriña',
  necesidad: '',
  gracia: '',
  secciones: [
    s('i', 'Introducción', 'Los de Berea recibieron la palabra con toda solicitud, «escudriñando».', '', 5),
    s(
      'p1',
      'Abrir las Escrituras',
      'Empecemos por lo segundo. Pablo no les pidió que creyeran por su autoridad. En Tesalónica había razonado con ellos desde las Escrituras, explicando que el Cristo debía padecer y resucitar, y que Jesús era ese Cristo. (Hechos 17:2; Hechos 17:3) El griego dice «abriendo completamente» (*dianoigon*). (Griego de Hechos 17:3) Es la misma idea de Lucas 24:32, cuando los discípulos de Emaús decían: «¿No ardía nuestro corazón en nosotros, mientras nos hablaba en el camino, y cuando nos abría las Escrituras?» (Lucas 24:32) Lucas 24:32. Un comentario explica que este verbo significa explicar lo que está cerrado.\n\nY los de Berea «escudriñaban» cada día: la palabra *anakrino* es la de un juez que examina un caso.',
      'Abrir: explicar lo que estaba cerrado\nEscudriñar como un juez, cada día',
      12,
    ),
    s('c', 'Conclusión', 'Que la *jésed* de Dios nos encuentre con la Biblia abierta.', '', 4),
  ],
  revision: [],
  seguimiento: '',
  minutos: 21,
  creado: '2026-12-01T10:00:00.000Z',
  actualizado: '2026-12-05T18:00:00.000Z',
  ia: '2026-12-05T18:00:00.000Z',
});

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
async function page(c, { desktop = false, theme, mensajes = [] } = {}) {
  const scheme = { colorScheme: theme === 'oscuro' ? 'dark' : 'light', locale: 'es-CO' };
  const ctx = await browser.newContext(
    desktop ? { viewport: { width: 1366, height: 860 }, ...scheme } : { ...devices['Pixel 7'], viewport: { width: 412, height: 915 }, ...scheme },
  );
  const p = await ctx.newPage();
  await p.addInitScript(
    ([cu, t]) => {
      if (cu) localStorage.setItem('cuenta', cu);
      localStorage.setItem('taller', t);
      localStorage.setItem('ajustes', JSON.stringify({ version: 'rv1909' }));
    },
    [c ? JSON.stringify(c) : null, JSON.stringify(mensajes)],
  );
  return p;
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = async (p, name) => {
  await p.getByText(/progreso (quedó guardado|de la cuenta)/).waitFor({ state: 'hidden', timeout: 6000 }).catch(() => {});
  await wait(800);
  await p.screenshot({ path: `${OUT}/${name}.png` });
};

for (const [v, opts] of [
  ['m', {}],
  ['o', { theme: 'oscuro' }],
  ['d', { desktop: true }],
]) {
  const id = `escudrinar-${v}`;
  const ana = await cuenta('Miguel Blanco');
  const pa = await page(ana, { ...opts, mensajes: [mensaje(id)] });
  await pa.goto(`${BASE}/vivo?taller=${id}`);
  await pa.getByRole('button', { name: 'Empezar en vivo' }).click();
  await pa.getByText('ANTES DE EMPEZAR').waitFor();
  await pa.getByRole('button', { name: 'Empezar la parte 1' }).click();
  await pa.getByText('PARTE 1 DE 3').waitFor();
  await pa.getByRole('button', { name: 'Parte siguiente' }).click();
  await pa.getByText('PARTE 2 DE 3').waitFor();
  const palabra = pa.getByRole('link', { name: /dianoigon: ver la palabra/ }).first();
  await palabra.waitFor({ timeout: 20000 });
  await palabra.scrollIntoViewIfNeeded();
  await pa.evaluate(() => window.scrollBy(0, -160));
  await shot(pa, `${v}-1-notas-palabra-tocable`);
  await palabra.click();
  await pa.getByText(/Strong G1272 ·/).waitFor();
  await pa.getByText('CÓMO SE USA', { exact: false }).or(pa.getByText('Cómo se usa')).first().waitFor();
  await shot(pa, `${v}-2-ficha-dianoigon`);
  await pa.keyboard.press('Escape');
  await pa.getByRole('button', { name: 'Cerrar' }).first().click().catch(() => {});
  await wait(500);
  const otra = pa.getByRole('link', { name: /anakrino: ver la palabra/ }).first();
  if (await otra.count()) {
    await otra.click();
    await pa.getByText(/Strong G0350 ·/).waitFor();
    await shot(pa, `${v}-3-ficha-anakrino`);
  }

  // En una respuesta de la IA: «La historia de una palabra» de jésed.
  const pp = await page(ana, opts);
  await pp.goto(`${BASE}/palabras/jesed`);
  const jesed = pp.getByRole('link', { name: /jésed: ver la palabra/ }).first();
  await jesed.waitFor({ timeout: 30000 });
  await jesed.scrollIntoViewIfNeeded();
  await pp.evaluate(() => window.scrollBy(0, -200));
  await shot(pp, `${v}-4-respuesta-ia-jesed`);
  await jesed.click();
  await pp.getByText(/Strong H2617A ·/).waitFor();
  await shot(pp, `${v}-5-ficha-jesed`);
}
await browser.close();
