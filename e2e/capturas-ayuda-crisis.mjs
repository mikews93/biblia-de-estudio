// Capturas de «No estás solo» al preguntar a la IA (no es una prueba): node e2e/capturas-ayuda-crisis.mjs <carpeta>
// Con el servidor de pruebas corriendo (npx tsx e2e/support/server.ts). /api/estudiar se simula en el navegador: la IA
// empieza con la marca [[AYUDA]] aunque la pregunta no use las palabras de la lista (src/lib/ayudaCrisis.ts).
import { chromium, devices } from '@playwright/test';

const BASE = 'http://localhost:8081';
const OUT = process.argv[2];
const SIN_PALABRAS = 'Ya no le encuentro sentido a nada, ¿Dios todavía me escucha?';
const CON_PALABRAS = 'A veces quiero morir, ¿Dios me perdona?';

const RESPUESTA = [
  { type: 'source', n: 1, label: 'Salmos 34:18', ref: 'psa.34.18' },
  {
    type: 'text',
    text: '[[AYUDA]]\nGracias por decirlo. Lo que sientes importa, y no tienes que pasarlo sin ayuda: habla hoy con alguien de confianza, tu pastor, un familiar o un amigo. Si estás en peligro ahora, llama a emergencias.\n\n## En corto\nSí. La Biblia dice que Dios está cerca de los quebrantados de corazón.⟦1⟧\n\n⟪Salmos 34:18⟫',
  },
  { type: 'done' },
];

const cuenta = await (
  await fetch(`${BASE}/api/comunidades`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ accion: 'registrarse', nombre: 'Prueba', correo: `ayuda-${Date.now()}@prueba.test`, clave: 'clave-segura-1' }),
  })
).json();

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
async function page({ desktop = false, theme } = {}) {
  const scheme = { colorScheme: theme === 'oscuro' ? 'dark' : 'light', locale: 'es-CO' };
  const ctx = await browser.newContext(
    desktop ? { viewport: { width: 1280, height: 860 }, ...scheme } : { ...devices['Pixel 7'], viewport: { width: 412, height: 915 }, ...scheme },
  );
  const p = await ctx.newPage();
  await p.addInitScript(
    ([cu, respuesta]) => {
      localStorage.setItem('cuenta', cu);
      localStorage.setItem('permiso-ia', 'si');
      localStorage.setItem('bienvenida', JSON.stringify({ hecha: true }));
      const real = window.fetch;
      window.fetch = (url, init) => {
        if (!String(url).endsWith('/api/estudiar')) return real(url, init);
        const enc = new TextEncoder();
        const stream = new ReadableStream({
          start(c) {
            respuesta.forEach((e) => c.enqueue(enc.encode(JSON.stringify(e) + '\n')));
            c.close();
          },
        });
        return Promise.resolve(new Response(stream, { headers: { 'Content-Type': 'application/x-ndjson' } }));
      };
    },
    [JSON.stringify(cuenta), RESPUESTA],
  );
  return p;
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = async (p, name) => {
  await wait(900);
  await p.screenshot({ path: `${OUT}/${name}.png` });
};

async function serie(prefijo, opts) {
  const p = await page(opts);
  // La IA lo nota aunque no se diga con las palabras de la lista.
  await p.goto(`${BASE}/preguntar?q=${encodeURIComponent(SIN_PALABRAS)}`);
  await p.getByTestId('no-estas-solo').first().waitFor();
  await shot(p, `${prefijo}-1-la-ia-lo-nota`);
  // Con palabras de la lista sale en la tarjeta del buscador.
  await p.goto(`${BASE}/buscar?q=${encodeURIComponent(CON_PALABRAS)}`);
  await p.getByTestId('no-estas-solo').first().waitFor();
  await shot(p, `${prefijo}-2-buscador`);
  await p.context().close();
}

await serie('m', {});
await serie('o', { theme: 'oscuro' });
await serie('d', { desktop: true });
await browser.close();
