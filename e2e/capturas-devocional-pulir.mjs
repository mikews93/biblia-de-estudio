// Capturas del pulido del devocional (2026-12-19: doble borde, pedidos del pasaje, caja de preguntas): no es una prueba.
// node e2e/capturas-devocional-pulir.mjs <carpeta>, con el servidor de pruebas corriendo (npx tsx e2e/support/server.ts).
// Las respuestas de /api/estudiar se simulan en el navegador.
import { chromium, devices } from '@playwright/test';

const BASE = 'http://localhost:8081';
const OUT = process.argv[2];

const cuenta = await (
  await fetch(`${BASE}/api/comunidades`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ accion: 'registrarse', nombre: 'Mike', correo: `capturas-${Date.now()}@prueba.test`, clave: 'clave-segura-1' }),
  })
).json();

const DEVOCIONAL = [
  { type: 'source', n: 1, label: 'Juan 15:5', ref: 'jhn.15.5' },
  {
    type: 'text',
    text:
      '## Observa\nJesús habla a sus discípulos la última noche. La vid y los pámpanos muestran que el fruto no nace del esfuerzo, sino de estar unidos a Él.⟦1⟧\n\n⟪Juan 15:4-5⟫\n\n' +
      '## Medita\n- ¿Qué significa para ti «permanecer» hoy?\n- ¿Dónde intentas dar fruto sin estar unido a Él?\n- ¿Qué te dice que el Padre sea el labrador?\n\n' +
      '## Vive\n- Antes de empezar tu trabajo, ora un minuto pidiendo depender de Él.\n- Escríbele a alguien que te ayudó a crecer en la fe.\n\n' +
      '## Ora\n- **Adora**: Tú eres la vid verdadera.\n- **Confiesa**: He querido dar fruto solo.\n- **Agradece**: Me sostienes aunque no lo note.\n- **Pide**: Enséñame a permanecer en ti.\n\n' +
      '## Pedidos\n- Por permanecer unido a Jesús\n- Por dar fruto que dure\n- Por dejarme podar sin miedo\n\n' +
      '## Llévalo contigo\n5',
  },
  { type: 'done' },
];
const PROFUNDO = [
  { type: 'source', n: 1, label: 'Juan 15:1', ref: 'jhn.15.1' },
  { type: 'source', n: 2, label: 'Isaías 5:1-7', ref: 'isa.5.1' },
  {
    type: 'text',
    text:
      'Jesús sale del aposento alto hacia Getsemaní y usa una imagen que todo judío conocía: Israel como la viña de Dios.⟦2⟧\n\n' +
      '## Momento histórico\nEs la noche antes de la cruz. Los discípulos están confundidos y Jesús los prepara para su partida.\n\n' +
      '## Lo que dice el griego\n- **menō** («permanecer») aparece once veces en el capítulo: es la palabra clave.⟦1⟧\n\n' +
      '## La vid en el Antiguo Testamento\nIsaías canta sobre una viña que dio uvas silvestres.⟦2⟧ Jesús se presenta como la vid verdadera: lo que Israel no fue, Él lo es.\n\n' +
      '## Lo que dicen las fuentes\nLos comentarios clásicos coinciden en que el fruto es el carácter de Cristo formado en el creyente.\n\n' +
      '## Puntos de vista\nAlgunos leen la poda como disciplina; otros, como la limpieza que hace la Palabra (v. 3).\n\n' +
      '## Para pensar\n- ¿Qué está podando Dios en tu vida?',
  },
  { type: 'done' },
];

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--autoplay-policy=no-user-gesture-required'] });
async function page({ desktop = false, theme } = {}) {
  const scheme = { colorScheme: theme === 'oscuro' ? 'dark' : 'light', locale: 'es-CO' };
  const ctx = await browser.newContext(
    desktop ? { viewport: { width: 1280, height: 860 }, ...scheme } : { ...devices['Pixel 7'], viewport: { width: 412, height: 915 }, ...scheme },
  );
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('error:', e.message.slice(0, 200)));
  await p.addInitScript(
    ([cu, dev, prof]) => {
      localStorage.setItem('cuenta', cu);
      localStorage.setItem('permiso-ia', 'si');
      const real = window.fetch;
      window.fetch = (url, init) => {
        if (!String(url).endsWith('/api/estudiar')) return real(url, init);
        const body = JSON.parse(init.body);
        const enc = new TextEncoder();
        const evs = body.messages?.length > 1 ? [{ type: 'text', text: Array.from({ length: 8 }, (_, i) => `Párrafo ${i + 1}: permanecer es seguir unido a Jesús en lo pequeño de cada día, como el pámpano que no se esfuerza por dar uvas sino que recibe la savia de la vid. Por eso el fruto no es una meta que se persigue sino una consecuencia.`).join('\n\n') }, { type: 'done' }] : body.enfoque === 'profundo' ? prof : dev;
        const stream = new ReadableStream({
          start(c) {
            evs.forEach((e) => c.enqueue(enc.encode(JSON.stringify(e) + '\n')));
            c.close();
          },
        });
        return Promise.resolve(new Response(stream, { headers: { 'Content-Type': 'application/x-ndjson' } }));
      };
    },
    [JSON.stringify(cuenta), DEVOCIONAL, PROFUNDO],
  );
  return p;
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = async (p, name) => {
  await wait(900);
  await p.screenshot({ path: `${OUT}/${name}.png` });
};
const derecha = async (p) => {
  await p.getByRole('button', { name: /^Seguir a/ }).click({ timeout: 8000 }).catch(async (e) => {
    await p.screenshot({ path: `${OUT}/fallo.png` });
    throw e;
  });
  await wait(400);
};

if (process.env.SOLO_PROFUNDO) {
  const q = await page({});
  await q.goto(`${BASE}/juan/15`);
  await q.goto(`${BASE}/profundo/juan/15?v=1`);
  await q.getByText('Momento histórico').first().waitFor();
  for (let i = 0; i < 12; i++) {
    const b = q.getByRole('button', { name: /^Seguir a/ });
    if (!(await b.count())) break;
    await b.click();
    await wait(250);
  }
  await shot(q, '5-profundo-final');
  await q.getByRole('button', { name: 'Terminar', exact: true }).click();
  await wait(800);
  console.log('después de terminar:', q.url());
  await browser.close();
  process.exit(0);
}

const p = await page({});
await p.goto(`${BASE}/devocional/juan/15?v=5`);
await p.getByText('Aquiétate').first().waitFor();
await wait(1500);
await derecha(p);
await derecha(p);
await shot(p, '1-medita-sin-doble-borde');
await derecha(p);
await derecha(p);
for (let i = 0; i < 3; i++) {
  await p.getByRole('button', { name: 'Amén ›' }).click();
  await wait(400);
}
await p.getByRole('checkbox', { name: 'Por dar fruto que dure' }).click();
await shot(p, '2-pide-del-pasaje');
await p.getByPlaceholder('¿Qué no entiendes?').first().fill('¿Qué significa permanecer?');
await shot(p, '3-caja-corta');
await p.getByPlaceholder('¿Qué no entiendes?').first().press('Enter');
await wait(2500);
await shot(p, '4-respuesta-desde-el-principio');
await p.getByLabel('Cerrar', { exact: true }).click();
await wait(500);
await shot(p, '6-caja-flotante');
await p.getByRole('button', { name: 'Amén · Terminar' }).click();
await wait(900);
await shot(p, '7-amen-caja-flotante');
await browser.close();
