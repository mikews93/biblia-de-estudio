// Capturas del devocional a pantalla completa y del estudio profundo por capítulos (no es una prueba):
// node e2e/capturas-devocional-pantalla.mjs <carpeta>, con el servidor de pruebas corriendo (npx tsx e2e/support/server.ts).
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
      '## Observa\nJesús habla a sus discípulos la última noche. La vid y los pámpanos muestran que el fruto no nace del esfuerzo, sino de estar unidos a Él.⟦1⟧\n\n' +
      '## Medita\n- ¿Qué significa para ti «permanecer» hoy?\n- ¿Dónde intentas dar fruto sin estar unido a Él?\n- ¿Qué te dice que el Padre sea el labrador?\n\n' +
      '## Vive\n- Antes de empezar tu trabajo, ora un minuto pidiendo depender de Él.\n- Escríbele a alguien que te ayudó a crecer en la fe.\n\n' +
      '## Ora\n- **Adora**: Tú eres la vid verdadera.\n- **Confiesa**: He querido dar fruto solo.\n- **Agradece**: Me sostienes aunque no lo note.\n- **Pide**: Enséñame a permanecer en ti.\n\n' +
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
        const evs = body.enfoque === 'profundo' ? prof : dev;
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
  await p.getByRole('button', { name: /^Seguir a/ }).click();
  await wait(400);
};

async function devocional(prefix, opts) {
  const p = await page(opts);
  // Desde el versículo: la puerta «Devocional».
  await p.goto(`${BASE}/juan/15/5`);
  await p.getByRole('button', { name: 'Devocional', exact: true }).first().click();
  await p.getByText('Aquiétate').first().waitFor();
  await wait(1500);
  await shot(p, `${prefix}-1-aquietate`);
  await derecha(p);
  await shot(p, `${prefix}-2-lee`);
  await derecha(p);
  await shot(p, `${prefix}-3-medita`);
  await p.getByRole('button', { name: '¿Qué palabra o frase te detuvo?' }).click();
  await p.getByLabel('¿Qué palabra o frase te detuvo?').last().fill('Permanecer: quedarme quieto en Él, no esforzarme solo.');
  await wait(500);
  await shot(p, `${prefix}-3b-escribir`);
  await p.getByRole('button', { name: 'Listo' }).click();
  await wait(400);
  await shot(p, `${prefix}-3c-escrito`);
  await derecha(p);
  await derecha(p);
  await shot(p, `${prefix}-4-ora`);
  // Se ora una pista a la vez; en «Pide» se tocan los pedidos.
  for (let i = 0; i < 3; i++) {
    await p.getByRole('button', { name: 'Amén ›' }).click();
    await wait(400);
  }
  await p.getByRole('checkbox', { name: 'Por mi familia' }).click();
  await p.getByRole('checkbox', { name: 'Por paz' }).click();
  await wait(300);
  await shot(p, `${prefix}-4b-pide`);
  await p.getByRole('button', { name: /^Música:/ }).click();
  await wait(600);
  await shot(p, `${prefix}-5-musica`);
  // Los himnos van al final de la fila de carátulas.
  await p.getByText('Ruido marrón', { exact: true }).last().scrollIntoViewIfNeeded();
  await wait(400);
  await shot(p, `${prefix}-5b-pistas`);
  await p.getByLabel('Cerrar', { exact: true }).click();
  await p.getByRole('button', { name: 'Amén · Terminar' }).click();
  await wait(800);
  await shot(p, `${prefix}-6-amen`);
  await p.context().close();
}

// El devocional que sale de lo pedido al orar ayer («Para ti»), con su porqué abierto.
async function paraTi(prefix, opts) {
  const p = await page(opts);
  await p.addInitScript(() => {
    if (sessionStorage.getItem('sembrado')) return;
    sessionStorage.setItem('sembrado', '1');
    localStorage.setItem('oraciones', JSON.stringify([{ id: 'p1', titulo: 'Por paz', created: Date.now() - 86_400_000, versiculos: [] }]));
  });
  await p.goto(BASE);
  await p.getByRole('button', { name: /Haz el devocional de hoy/ }).click();
  await p.getByTestId('devocional-para-ti').waitFor();
  await p.getByRole('button', { name: 'Para ti: ¿por qué este devocional?' }).click();
  await wait(500);
  await shot(p, `${prefix}-7-para-ti`);
  await p.context().close();
}

async function profundo(prefix, opts) {
  const p = await page(opts);
  // «Ir más hondo» lleva aquí; «Estudiar» del versículo sigue abriendo la ventana completa.
  await p.goto(`${BASE}/profundo/juan/15?v=1`);
  await p.getByText('Momento histórico').first().waitFor();
  await shot(p, `${prefix}-1-portada`);
  await derecha(p);
  await derecha(p);
  await shot(p, `${prefix}-2-capitulo`);
  await p.context().close();
}

// Primero «Para ti»: después de los otros, el devocional de hoy ya queda hecho en la cuenta.
if (process.env.SOLO_PARA_TI || !process.env.SOLO_PROFUNDO) await paraTi('telefono', {});
if (process.env.SOLO_PARA_TI) process.exit(0);
if (!process.env.SOLO_PROFUNDO) {
  await devocional('telefono', {});
  await devocional('escritorio', { desktop: true });
}
await profundo('profundo-telefono', {});
await profundo('profundo-escritorio', { desktop: true });
await browser.close();
