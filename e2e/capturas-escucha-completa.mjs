// Capturas de la escucha completa (no es una prueba): node e2e/capturas-escucha-completa.mjs <carpeta> <audios>
// Con el servidor de pruebas corriendo (npx tsx e2e/support/server.ts). Juan 3 dramatizado a pedido (un MP3 corto de
// <audios>/drama.mp3), la conversación grabada (<audios>/podcast.mp3) y /api/estudiar imitado en el navegador.
import { readFileSync } from 'node:fs';

import { chromium, devices } from '@playwright/test';

const BASE = 'http://localhost:8081';
const OUT = process.argv[2];
const AUDIOS = process.argv[3];

const GUION = `ANA: Hay conversaciones que pasan de noche y cambian una vida entera. La de Juan tres es una de ellas.⟦1⟧
TOMÁS: Nicodemo no es cualquiera: es fariseo, es maestro de Israel. Y aun así viene a buscar a Jesús a escondidas.⟦1⟧
ANA: Y Jesús le dice de entrada que nadie puede ver el reino de Dios si no nace de nuevo.⟦2⟧
TOMÁS: Y llegamos al versículo dieciséis: de tal manera amó Dios al mundo, que ha dado a su Hijo unigénito.⟦3⟧
ANA: ¿Y tú qué piensas? ¿Qué te dice a ti este nacer de arriba?`;

const cuenta = await (
  await fetch(`${BASE}/api/comunidades`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ accion: 'registrarse', nombre: 'Mike', correo: `escucha-${Date.now()}@prueba.test`, clave: 'clave-segura-1' }),
  })
).json();

const mp3 = (n) => readFileSync(`${AUDIOS}/${n}.mp3`);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--autoplay-policy=no-user-gesture-required'] });
async function page({ desktop = false, theme } = {}) {
  const ctx = await browser.newContext({
    ...(desktop ? { viewport: { width: 1280, height: 860 } } : { ...devices['Pixel 7'], viewport: { width: 412, height: 915 } }),
    colorScheme: theme === 'oscuro' ? 'dark' : 'light',
    locale: 'es-CO',
    deviceScaleFactor: 2,
    serviceWorkers: 'block',
  });
  const p = await ctx.newPage();
  await p.route('https://zarza.test/**', (r) => r.fulfill({ body: mp3(r.request().url().includes('drama') ? 'drama' : 'podcast'), contentType: 'audio/mpeg' }));
  await p.route('**/audio/index.json', (r) => r.fulfill({ json: { dramatizado: [], podcast: [], original: [] } }));
  await p.route('**/api/dramatizado**', (r) =>
    r.fulfill({ json: { estado: 'listo', url: 'https://zarza.test/drama.mp3', duracion: 12, credito: 'Voces: ElevenLabs', tiempos: [[1, 0], [9, 4], [16, 8]], soloVoces: 'https://zarza.test/drama-voces.mp3' } }),
  );
  await p.route('**/api/podcast-grabado**', (r) =>
    r.request().url().includes('grabadas=1')
      ? r.fulfill({ json: { versiones: ['rv1909'] } })
      : r.fulfill({ json: { estado: 'listo', url: 'https://zarza.test/podcast.mp3', duracion: 10, credito: 'Voces: ElevenLabs' } }),
  );
  await p.addInitScript(
    ([cu, guion]) => {
      localStorage.setItem('cuenta', cu);
      localStorage.setItem('permiso-ia', 'si');
      const real = window.fetch;
      window.fetch = (url, init) => {
        if (!String(url).endsWith('/api/estudiar')) return real(url, init);
        const body = JSON.parse(init.body);
        if (body.detener || body.senales) return real(url, init);
        const enc = new TextEncoder();
        const stream = new ReadableStream({
          start(c) {
            const send = (e) => c.enqueue(enc.encode(JSON.stringify(e) + '\n'));
            for (const [n, ref] of [[1, '3.1'], [2, '3.3'], [3, '3.16']]) send({ type: 'source', n, label: `Juan ${ref.replace('.', ':')}`, ref: `jhn.${ref}` });
            send({ type: 'text', text: body.herramienta === 'podcast' && !body.messages?.length ? guion : 'Nicodemo era un **maestro de Israel** que vino de noche.⟦1⟧' });
            send({ type: 'done' });
            c.close();
          },
        });
        return Promise.resolve(new Response(stream, { headers: { 'Content-Type': 'application/x-ndjson' } }));
      };
    },
    [JSON.stringify(cuenta), GUION],
  );
  return p;
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const v = (l) => l.filter({ visible: true }).first();

for (const [prefijo, opts] of [['m', {}], ['o', { theme: 'oscuro' }], ['d', { desktop: true }]]) {
  const p = await page(opts);
  await p.goto(`${BASE}/juan/3`);
  await v(p.getByRole('button', { name: /^Escuchar el capítulo/ })).click();
  await wait(700);
  await p.screenshot({ path: `${OUT}/${prefijo}-1-escuchar.png` });

  await v(p.getByRole('button', { name: /^El capítulo, luego la conversación/ })).click();
  await v(p.getByText('Dramatizado', { exact: true })).waitFor();
  await wait(2500);
  await p.screenshot({ path: `${OUT}/${prefijo}-2-capitulo.png` });

  await v(p.getByText('Sigue la conversación', { exact: true })).waitFor({ timeout: 30_000 });
  await wait(2200);
  await p.screenshot({ path: `${OUT}/${prefijo}-3-puente.png` });

  await v(p.getByRole('button', { name: /^Escuchar ya/ })).click();
  await v(p.getByText('Nicodemo no es cualquiera', { exact: false })).waitFor({ timeout: 30_000 });
  await wait(3000);
  await p.screenshot({ path: `${OUT}/${prefijo}-4-conversacion.png` });

  await v(p.getByText('¿Te quedó alguna pregunta?', { exact: true })).waitFor({ timeout: 30_000 });
  await wait(900);
  await p.screenshot({ path: `${OUT}/${prefijo}-5-final.png` });

  await v(p.getByRole('button', { name: /^Preguntar: / })).click();
  await wait(1200);
  await p.screenshot({ path: `${OUT}/${prefijo}-6-preguntar.png` });
  await p.keyboard.press('Escape');
  await wait(600);
  const cerrar = p.getByRole('button', { name: /Cerrar|Seguir escuchando/ });
  if (await v(p.getByText('¿Te quedó alguna pregunta?', { exact: true })).isHidden()) await v(cerrar).click().catch(() => {});
  await wait(600);

  await v(p.getByRole('button', { name: /^Estudiar: / })).click();
  await wait(3500);
  await p.screenshot({ path: `${OUT}/${prefijo}-7-estudiar.png` });
  await p.context().close();
}
await browser.close();
