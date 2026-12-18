// Capturas de «funciones escondidas» (no es una prueba): node e2e/capturas-funciones-escondidas.mjs <carpeta>, con el
// servidor de pruebas corriendo (npx tsx e2e/support/server.ts). Hoy con Mi año y «Sigues orando por», la hoja del
// versículo al resaltar, la nota a pantalla completa, Juntos en Todo y el repaso en el Amén del devocional.
import { chromium, devices } from '@playwright/test';

const BASE = 'http://localhost:8081';
const OUT = process.argv[2];
const DIA = 86_400_000;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });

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
async function page({ tema = 'claro', hora = '2026-12-20T14:00:00Z', cuenta = null } = {}) {
  const ctx = await browser.newContext({ ...devices['Pixel 7'], viewport: { width: 412, height: 915 }, colorScheme: tema === 'oscuro' ? 'dark' : 'light', locale: 'es-CO', timezoneId: 'America/Bogota' });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('error:', e.message.slice(0, 200)));
  await p.clock.install({ time: new Date(hora) });
  await p.clock.resume();
  const ahora = Date.parse(hora);
  await p.addInitScript(
    ([ahora, DIA, dev]) => {
      localStorage.setItem('bienvenida', JSON.stringify({ hecha: true }));
      localStorage.setItem('bienvenida-vista', '1');
      localStorage.setItem('permiso-ia', 'si');
      if (!sessionStorage.getItem('sembrado')) {
        sessionStorage.setItem('sembrado', '1');
        const dias = Array.from({ length: 38 }, (_, i) => new Date(ahora - i * 3 * DIA).toISOString().slice(0, 10)).reverse();
        localStorage.setItem('progreso', JSON.stringify({ chapters: { jhn: [1, 2, 3], rom: [8] }, days: dias }));
        localStorage.setItem(
          'oraciones',
          JSON.stringify([
            { id: 'p1', titulo: 'Por mi familia', created: ahora - 6 * DIA, versiculos: [] },
            { id: 'p2', titulo: 'Trabajo para papá', created: ahora - 12 * DIA, versiculos: [] },
          ]),
        );
        localStorage.setItem(
          'tarjetas',
          JSON.stringify({
            'v.php.4.6': { id: 'v.php.4.6', kind: 'versiculo', book: 'php', chapter: 4, verse: 6, front: 'Filipenses 4:6 · «Por nada estéis afanosos…»', back: 'Por nada estéis afanosos; sino sean notorias vuestras peticiones delante de Dios en toda oración y ruego, con hacimiento de gracias.', label: 'Filipenses 4:6', created: ahora - 9 * DIA, due: '2026-12-01', interval: 1, ease: 2.5, reps: 1, lapses: 0 },
          }),
        );
      }
      const real = window.fetch;
      window.fetch = (url, init) => {
        if (!String(url).endsWith('/api/estudiar')) return real(url, init);
        const enc = new TextEncoder();
        const stream = new ReadableStream({ start(c) { dev.forEach((e) => c.enqueue(enc.encode(JSON.stringify(e) + '\n'))); c.close(); } });
        return Promise.resolve(new Response(stream, { headers: { 'Content-Type': 'application/x-ndjson' } }));
      };
    },
    [ahora, DIA, DEVOCIONAL],
  );
  if (cuenta) await p.addInitScript((c) => localStorage.setItem('cuenta', c), JSON.stringify(cuenta));
  return p;
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = async (p, name, full = false) => {
  await wait(900);
  await p.screenshot({ path: `${OUT}/${name}.png`, fullPage: full });
};

async function hoy(tema) {
  const p = await page({ tema });
  await p.goto(BASE);
  const orando = p.getByTestId('hoy-orando').filter({ visible: true });
  await orando.waitFor();
  await orando.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await shot(p, `hoy-orando-${tema}`);
  const ano = p.getByTestId('hoy-mi-ano').filter({ visible: true });
  await ano.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await shot(p, `hoy-mi-ano-${tema}`);
  const accesos = p.getByText('Todo en Zarza').filter({ visible: true }).first();
  await accesos.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await shot(p, `hoy-accesos-${tema}`);
  await p.context().close();
}

async function resaltar(tema) {
  const p = await page({ tema });
  await p.goto(`${BASE}/juan/3`);
  await p.getByText('Porque de tal manera amó Dios al mundo').filter({ visible: true }).last().click();
  await p.getByRole('button', { name: 'Resaltar en amarillo' }).filter({ visible: true }).click();
  await p.getByTestId('atencion-caja').waitFor();
  await shot(p, `resaltar-${tema}`);
  await p.getByTestId('resaltar-paleta').click();
  await p.getByTestId('paleta-propia').waitFor();
  await shot(p, `resaltar-paleta-${tema}`);
  await p.getByRole('button', { name: 'Resaltar en #A855F7' }).click();
  await wait(300);
  await shot(p, `resaltar-propio-${tema}`);
  await p.getByTestId('atencion-caja').click();
  await p.getByTestId('nota-pantalla').waitFor();
  await wait(300);
  await shot(p, `nota-vacia-${tema}`);
  await p.getByRole('button', { name: 'Me consuela' }).click();
  await p.getByTestId('nota-texto').pressSequentially('que dice «al mundo»: no hay nadie fuera');
  await shot(p, `nota-${tema}`);
  await p.getByTestId('nota-guardar').click();
  await wait(500);
  await shot(p, `resaltar-con-nota-${tema}`);
  await p.context().close();
}

async function todo(tema) {
  const p = await page({ tema });
  await p.goto(`${BASE}/todo`);
  await p.getByTestId('juntos-cajon').scrollIntoViewIfNeeded();
  await p.getByTestId('juntos-cajon').click();
  await wait(300);
  await p.getByTestId('juntos-comunidad').scrollIntoViewIfNeeded();
  await p.evaluate(() => window.scrollBy(0, -60));
  await shot(p, `todo-juntos-${tema}`);
  await p.context().close();
}

async function amen() {
  // El devocional guiado pide cuenta.
  const cuenta = await (
    await fetch(`${BASE}/api/comunidades`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accion: 'registrarse', nombre: 'Mike', correo: `capturas-${Date.now()}@prueba.test`, clave: 'clave-segura-1' }),
    })
  ).json();
  const p = await page({ cuenta });
  await p.goto(`${BASE}/juan/15/5`);
  await p.getByRole('button', { name: 'Devocional', exact: true }).first().click();
  await p.getByText('Aquiétate').first().waitFor();
  await wait(1200);
  const derecha = async () => {
    await p.getByRole('button', { name: /^Seguir a/ }).click();
    await wait(400);
  };
  await derecha();
  await derecha();
  await p.getByRole('button', { name: '¿Qué palabra o frase te detuvo?' }).click();
  await p.getByLabel('¿Qué palabra o frase te detuvo?').last().fill('Permanecer.');
  await p.getByRole('button', { name: 'Listo' }).click();
  await wait(400);
  await derecha();
  await derecha();
  for (let i = 0; i < 3; i++) {
    await p.getByRole('button', { name: 'Amén ›' }).click();
    await wait(300);
  }
  await p.getByRole('button', { name: 'Amén · Terminar' }).click();
  await p.getByTestId('repaso-amen').waitFor();
  await shot(p, 'amen-repaso');
  await p.getByTestId('repaso-amen-ver').click();
  await shot(p, 'amen-repaso-volteada');
  await p.getByTestId('devocional-hondo').scrollIntoViewIfNeeded();
  await wait(600);
  await shot(p, 'amen-hondo');
  await p.context().close();
}

const solo = process.env.SOLO;
for (const tema of ['claro', 'oscuro']) {
  if (!solo || solo === 'hoy') await hoy(tema).catch((e) => console.log('hoy', tema, e.message));
  if (!solo || solo === 'resaltar') await resaltar(tema).catch((e) => console.log('resaltar', tema, e.message));
  if (!solo || solo === 'todo') await todo(tema).catch((e) => console.log('todo', tema, e.message));
}
if (!solo || solo === 'amen') await amen().catch((e) => console.log('amen', e.message));
await browser.close();
