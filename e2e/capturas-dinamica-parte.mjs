// Capturas de la dinámica de cada parte (no es una prueba): node e2e/capturas-dinamica-parte.mjs <carpeta>
// Con el servidor de pruebas corriendo (npx tsx e2e/support/server.ts). El caso real de Mike (2026-12-05): un sermón
// sobre los de Berea con una dinámica sugerida por la IA en la Conclusión y su nota entre corchetes. Ahora la ve en el
// Taller, no sale sola al presentar y la puede cambiar o quitar ahí mismo.
import { chromium, devices } from '@playwright/test';

const BASE = 'http://localhost:8081';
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

const s = (id, titulo, texto, claves, minutos, extra = {}) => ({ id, titulo, ayuda: '', texto, claves, minutos, ...extra });
const mensaje = (id) => ({
  id,
  tipo: 'sermon',
  titulo: 'Los nobles',
  pasaje: { book: 'act', chapter: 17, from: 10, to: 15 },
  plantilla: 'expositiva',
  observacion: '',
  tema: 'Los de Berea',
  complemento: 'recibieron la Palabra con ganas y la examinaron cada día',
  necesidad: '',
  gracia: '',
  secciones: [
    s('i', 'Introducción', 'Pablo y Silas llegan de noche a Berea, después de salir huyendo de Tesalónica (Hechos 17:10).', 'Huyendo, pero predicando', 5),
    s(
      'p1',
      'Recibieron la Palabra',
      'Lucas dice que estos eran «más nobles» que los de Tesalónica, porque recibieron la palabra «con toda solicitud» (Hechos 17:11).',
      'Nobleza = actitud ante la Palabra',
      10,
    ),
    s(
      'c',
      'Conclusión',
      'Ahora quiero que volvamos al principio. Quería dejarles algo que durara, y es esto: sean como los bereanos. Reciban la Palabra con ganas y escudríñenla cada día, para ver si estas cosas son así.\n\nNo les dejo una regla más. Les dejo una invitación: abran esa Palabra mañana cada mañana, y pidan al Señor que les hable.\n\n[Aquí, la dinámica poner a prueba lo aprendido, con las preguntas comunes pero que puede que no sean bíblicas]\n\nGracias por ser sinceros. Por eso les pido que la fe de mañana tenga raíz propia, la de quien abre la Palabra y la examina cada día (Hechos 17:11).',
      'Reciban con ganas, escudriñen cada día, compartan lo hallado.\nLa gracia: Cristo nos buscó primero y nos recibe cada día.',
      9,
      // Lo que dejó la IA del borrador: una dinámica que Mike no eligió (sin dinamicaElegida, como los mensajes de antes).
      {
        dinamica: 'pregunta-en-ronda',
        dinamicaPasos: [
          'Cada uno responde en una frase: ¿quién te enseñó a leer la Biblia?',
          'Escuchen sin comentar hasta que todos hayan hablado.',
        ],
      },
    ),
  ],
  revision: [],
  seguimiento: '',
  minutos: 40,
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
  await p
    .getByText(/progreso (quedó guardado|de la cuenta)/)
    .waitFor({ state: 'hidden', timeout: 6000 })
    .catch(() => {});
  await wait(800);
  await p.screenshot({ path: `${OUT}/${name}.png` });
};

for (const [v, opts] of [
  ['m', {}],
  ['o', { theme: 'oscuro' }],
  ['d', { desktop: true }],
]) {
  const id = `nobles-${v}`;
  const ana = await cuenta('Miguel Blanco');
  const beto = await cuenta('Beto Ramírez');

  // 1. En el Taller, la Conclusión muestra la dinámica que sugirió la IA, con Usar esta / Cambiar / Quitar.
  const pa = await page(ana, { ...opts, mensajes: [mensaje(id)] });
  await pa.goto(`${BASE}/taller/${id}?paso=bosquejo`);
  await pa.getByText('Sugerida por la IA').waitFor();
  await pa.getByText('Sugerida por la IA').scrollIntoViewIfNeeded();
  await pa.evaluate(() => window.scrollBy(0, 160));
  await shot(pa, `${v}-1-taller-sugerida`);

  // 2. Presentar con el grupo y llegar a la Conclusión: la dinámica no sale sola; la nota entre corchetes se ve aparte.
  await pa.goto(`${BASE}/vivo?taller=${id}`);
  await pa.getByRole('button', { name: 'Empezar en vivo' }).click();
  await pa.getByText('ANTES DE EMPEZAR').waitFor();
  const S = new URL(pa.url()).pathname.split('/').pop();
  await post('/api/vivo', { accion: 'unirseSala', sala: S }, beto.llave);
  await pa.getByRole('button', { name: 'Empezar la parte 1' }).click();
  await pa.getByText('PARTE 1 DE 3').waitFor();
  await pa.getByRole('button', { name: 'Parte siguiente' }).click();
  await pa.getByText('PARTE 2 DE 3').waitFor();
  await pa.getByRole('button', { name: 'Parte siguiente' }).click();
  await pa.getByText('PARTE 3 DE 3').waitFor();
  await pa.getByText('NOTA PARA TI').scrollIntoViewIfNeeded();
  await shot(pa, `${v}-2-presentar-nota`);
  const pb = await page(beto, opts);
  await pb.goto(`${BASE}/vivo/${S}`);
  await pb.getByText('Hechos 17', { exact: false }).first().waitFor({ timeout: 15000 });
  await wait(2500);
  await shot(pb, `${v}-3-grupo-sin-dinamica`);

  // 3. Cambiarla ahí mismo por «¿Está en la Biblia?» y mostrarla: solo entonces la ven todos.
  await pa.getByText('Sugerida · no la ven').scrollIntoViewIfNeeded();
  await shot(pa, `${v}-4-presentar-dinamica-sugerida`);
  await pa.getByRole('button', { name: 'Cambiar dinámica' }).click();
  await pa.getByText('Elegir dinámica').waitFor();
  await pa.getByText('¿Está en la Biblia?').scrollIntoViewIfNeeded();
  await shot(pa, `${v}-5-elegir-otra`);
  await pa.getByText('¿Está en la Biblia?').locator('xpath=ancestor::*[.//*[text()="Usar esta"]][1]').getByText('Usar esta').click();
  await pa.getByText('¿Está en la Biblia?').first().waitFor();
  await pa.getByRole('button', { name: /Mostrar «¿Está en la Biblia\?» ahora|Mostrar la dinámica a todos/ }).first().click();
  await pb.getByText('Escuchen una frase', { exact: false }).waitFor({ timeout: 15000 });
  await pa.getByText('¿Está en la Biblia?').first().scrollIntoViewIfNeeded();
  await shot(pa, `${v}-6-presentar-cambiada`);
  await shot(pb, `${v}-7-grupo-ve-la-elegida`);

  await post('/api/vivo', { accion: 'cerrarSala', sala: S }, ana.llave);
  for (const p of [pa, pb]) await p.context().close();
}
await browser.close();
