// Capturas del progreso único del pódcast (no es una prueba): node e2e/capturas-podcast-progreso.mjs <carpeta>
// Con el servidor de pruebas corriendo (npx tsx e2e/support/server.ts). /api/estudiar y /api/podcast-grabado se imitan:
// el guion llega por partes y la grabación termina cuando el script lo dice.
import { chromium, devices } from '@playwright/test';

const BASE = 'http://localhost:8081';
const OUT = process.argv[2];

const LINEAS = [
  'ANA: Juan cinco empieza junto a un estanque lleno de enfermos que esperan.⟦1⟧',
  'TOMÁS: Y un hombre lleva treinta y ocho años ahí, sin nadie que lo ayude a bajar al agua.⟦1⟧',
  'ANA: Jesús le pregunta algo que suena raro: ¿quieres ser sano?⟦2⟧',
  'TOMÁS: ¿Y tú qué piensas? ¿Qué llevas años esperando que alguien haga por ti?',
];

const cuenta = await (
  await fetch(`${BASE}/api/comunidades`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ accion: 'registrarse', nombre: 'Mike', correo: `podcast-progreso-${Date.now()}@prueba.test`, clave: 'clave-segura-1' }),
  })
).json();

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });

async function page({ theme, escritorio }) {
  const ctx = await browser.newContext({
    ...(escritorio ? { viewport: { width: 1280, height: 860 } } : { ...devices['Pixel 7'], viewport: { width: 412, height: 915 } }),
    colorScheme: theme === 'oscuro' ? 'dark' : 'light',
    locale: 'es-CO',
    deviceScaleFactor: 2,
    serviceWorkers: 'block',
  });
  const p = await ctx.newPage();
  const grab = { estado: 'ninguno', terminar: null };
  await p.route('**/api/podcast-grabado**', (r) => {
    const url = r.request().url();
    if (r.request().method() === 'POST') {
      grab.estado = 'grabando';
      return new Promise((resolve) => {
        grab.terminar = () => {
          grab.estado = 'listo';
          resolve(r.fulfill({ json: LISTO }));
        };
      });
    }
    if (url.includes('grabadas=1')) return r.fulfill({ json: { versiones: [] } });
    if (url.includes('cuota=1')) return r.fulfill({ json: { quedan: 3, limite: 3, cuida: false } });
    return r.fulfill({ json: grab.estado === 'listo' ? LISTO : { estado: grab.estado } });
  });
  await p.addInitScript(
    ([cu, lineas]) => {
      localStorage.setItem('cuenta', cu);
      localStorage.setItem('permiso-ia', 'si');
      const real = window.fetch;
      window.fetch = (url, init) => {
        if (!String(url).endsWith('/api/estudiar')) return real(url, init);
        const enc = new TextEncoder();
        return Promise.resolve(
          new Response(
            new ReadableStream({
              async start(c) {
                const send = (e) => c.enqueue(enc.encode(JSON.stringify(e) + '\n'));
                const espera = (ms) => new Promise((r) => setTimeout(r, ms));
                await espera(20_000);
                send({ type: 'source', n: 1, label: 'Juan 5:5', ref: 'jhn.5.5' });
                send({ type: 'source', n: 2, label: 'Juan 5:6', ref: 'jhn.5.6' });
                send({ type: 'text', text: lineas.slice(0, 2).join('\n') });
                await espera(12_000);
                send({ type: 'text', text: '\n' + lineas.slice(2).join('\n') });
                send({ type: 'done' });
                c.close();
              },
            }),
          ),
        );
      };
    },
    [JSON.stringify(cuenta), LINEAS],
  );
  return { p, grab };
}

const LISTO = { estado: 'listo', url: '/audio/podcast/jhn-3.mp3', duracion: 312, credito: 'Voces de ElevenLabs (Cristina Campos y Mauricio).' };

for (const [pre, theme, escritorio] of [
  ['m', 'claro', false],
  ['o', 'oscuro', false],
  ['d', 'claro', true],
]) {
  const { p, grab } = await page({ theme, escritorio });
  await p.clock.install();
  await p.goto(`${BASE}/podcast/juan/5`);
  await p.getByTestId('preparando-podcast').waitFor();
  await p.clock.runFor(6000);
  await p.waitForTimeout(800);
  await p.screenshot({ path: `${OUT}/${pre}-1-leyendo.png` });
  await p.clock.runFor(18_000);
  await p.waitForTimeout(800);
  await p.screenshot({ path: `${OUT}/${pre}-2-conversacion.png` });
  await p.clock.runFor(10_000);
  await p.getByText('Grabando sus voces naturales').waitFor();
  await p.clock.runFor(40_000);
  await p.waitForTimeout(900);
  await p.screenshot({ path: `${OUT}/${pre}-3-voces.png` });
  grab.terminar();
  await p.getByText('Listo: ya empieza a sonar').waitFor();
  await p.waitForTimeout(500);
  await p.screenshot({ path: `${OUT}/${pre}-4-listo.png` });
  await p.clock.runFor(3000);
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `${OUT}/${pre}-5-sonando.png` });
  await p.context().close();
}

await browser.close();
