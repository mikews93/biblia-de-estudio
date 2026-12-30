// Capturas del botón «Escuchar» en la ficha de una palabra (no es una prueba): node e2e/capturas-pronunciacion.mjs <carpeta>
// Con la web exportada servida en localhost:8081. Abre Juan 3 con el interlineal, toca «Νικόδημος» (3:1; por expresión regular, porque getByText no encuentra el griego o el hebreo exacto por la normalización Unicode) y fotografía la ficha.
import { chromium, devices } from '@playwright/test';

const BASE = 'http://localhost:8081';
const OUT = process.argv[2];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function ficha(prefix, { desktop = false, theme, ruta = '/juan/3', palabra = /^Νικ.δημος$/, interruptor = /^Ver cada palabra en griego/ } = {}) {
  const scheme = { colorScheme: theme === 'oscuro' ? 'dark' : 'light', locale: 'es-CO' };
  const ctx = await browser.newContext(
    desktop
      ? { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2, ...scheme }
      : { ...devices['Pixel 7'], viewport: { width: 412, height: 830 }, ...scheme },
  );
  const p = await ctx.newPage();
  await p.addInitScript(() => localStorage.setItem('bienvenida-vista', '1'));
  await p.goto(`${BASE}${ruta}`);
  await p.getByRole('switch', { name: interruptor }).first().click();
  await wait(1500);
  const w = p.getByText(palabra).first();
  await w.scrollIntoViewIfNeeded();
  await w.click();
  await p.getByText('Forma de diccionario').waitFor();
  await p.getByTestId('pronunciar-palabra').waitFor({ timeout: 10000 });
  await wait(700);
  await p.screenshot({ path: `${OUT}/${prefix}.png` });
  await ctx.close();
}

await ficha('m-griego');
await ficha('o-griego', { theme: 'oscuro' });
await ficha('d-griego', { desktop: true });
await ficha('m-hebreo', { ruta: '/genesis/1', palabra: /^א\S*ל\S*ה\S*י\S*ם$/, interruptor: /^Ver cada palabra en hebreo/ });
await browser.close();
