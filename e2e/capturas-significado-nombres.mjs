// Capturas del significado de los nombres de las fichas (no es una prueba): node e2e/capturas-significado-nombres.mjs
// <carpeta>, con la web exportada servida en BASE. Se toca el nombre hebreo o griego de la portada y se abre lo que
// significa (src/components/SignificadoNombre.tsx).
import { chromium, devices } from '@playwright/test';

const BASE = process.env.BASE ?? 'http://127.0.0.1:8081';
const OUT = process.argv[2];

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function recorrido(prefijo, { desktop = false, theme = 'claro' } = {}) {
  const scheme = { colorScheme: theme === 'oscuro' ? 'dark' : 'light', locale: 'es-CO' };
  const ctx = await browser.newContext(
    desktop
      ? { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2, ...scheme }
      : { ...devices['Pixel 7'], viewport: { width: 412, height: 915 }, ...scheme },
  );
  const p = await ctx.newPage();
  // forma: cuál de los nombres originales de la portada se toca (0: el primero)
  const ficha = async (ruta, forma, n) => {
    await p.goto(`${BASE}${ruta}`);
    const nombres = p.getByRole('button', { name: /^Qué significa el nombre/ });
    await nombres.first().waitFor({ timeout: 60000 });
    await wait(1200);
    await p.screenshot({ path: `${OUT}/${prefijo}-${n}a-portada.png` });
    await nombres.nth(forma).click();
    await p.getByText('QUÉ SIGNIFICA SU NOMBRE').waitFor();
    await wait(700);
    await p.screenshot({ path: `${OUT}/${prefijo}-${n}b-significado.png` });
  };
  await ficha('/ficha/h0452g-elias', 0, 1);
  await ficha('/ficha/h0452g-elias', 1, 2);
  await ficha('/ficha/g2424g-jesus', 0, 3);
  await ficha('/ficha/g4074g-pedro', 0, 4);
  await ctx.close();
}

await recorrido('m', {});
await recorrido('o', { theme: 'oscuro' });
await recorrido('d', { desktop: true });
await browser.close();
