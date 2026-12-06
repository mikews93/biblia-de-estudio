// Capturas de la ficha de una palabra que ahora se desplaza (no es una prueba): node e2e/capturas-ficha-scroll.mjs <carpeta>
// Con el servidor de pruebas corriendo (npx tsx e2e/support/server.ts). Abre Mateo 13:55 en modo estudio,
// toca «ἀδελφοὶ», abre la nota del diccionario UBS y baja dentro de la ficha con el dedo (táctil) o la rueda.
import { chromium, devices } from '@playwright/test';

const BASE = 'http://localhost:8081';
const OUT = process.argv[2];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function recorrido(prefix, { desktop = false, theme } = {}) {
  const scheme = { colorScheme: theme === 'oscuro' ? 'dark' : 'light', locale: 'es-CO' };
  const ctx = await browser.newContext(
    desktop
      ? { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2, ...scheme }
      : { ...devices['Pixel 7'], viewport: { width: 412, height: 830 }, ...scheme },
  );
  const p = await ctx.newPage();
  await p.addInitScript(() => localStorage.setItem('bienvenida-vista', '1'));
  await p.goto(`${BASE}/mateo/13`);
  await p.getByRole('switch', { name: /^Ver cada palabra en griego/ }).first().click();
  await wait(1200);
  const palabra = p.getByText('ἀδελφοὶ', { exact: true });
  await palabra.first().scrollIntoViewIfNeeded();
  // La de 13:55 es la última de «ἀδελφοὶ» antes de 13:56; basta con la que esté en ese versículo
  const n = await palabra.count();
  let abierta = false;
  for (let i = 0; i < n && !abierta; i++) {
    await palabra.nth(i).scrollIntoViewIfNeeded();
    await palabra.nth(i).click();
    await wait(600);
    abierta = await p.getByText('Mateo 13:55', { exact: true }).isVisible().catch(() => false);
    if (!abierta) await p.keyboard.press('Escape').catch(() => {});
    if (!abierta) await p.mouse.click(5, 5);
    await wait(300);
  }
  await p.getByText('Forma de diccionario').waitFor();
  await wait(1200);
  const nota = p.getByText('Leer la nota');
  if (await nota.count()) await nota.first().click();
  await wait(500);
  await p.screenshot({ path: `${OUT}/${prefix}-1-ficha-arriba.png` });

  const box = await p.getByText('Forma de diccionario').boundingBox();
  const x = box.x + 60;
  const y = desktop ? 600 : 620;
  if (desktop) {
    await p.mouse.move(x, y);
    for (let i = 0; i < 8; i++) {
      await p.mouse.wheel(0, 250);
      await wait(120);
    }
  } else {
    // Deslizar con el dedo dentro de la ficha (eventos táctiles reales)
    const cdp = await ctx.newCDPSession(p);
    for (let k = 0; k < 4; k++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      for (let i = 1; i <= 20; i++) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - i * 22 }] });
        await wait(16);
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await wait(300);
    }
  }
  await wait(700);
  await p.screenshot({ path: `${OUT}/${prefix}-2-ficha-abajo.png` });
  const desplazado = await p.evaluate(() => {
    const el = [...document.querySelectorAll('div')].find(
      (d) => getComputedStyle(d).overflowY === 'auto' && d.textContent.includes('Forma de diccionario') && d.scrollHeight > d.clientHeight,
    );
    return el ? `${el.scrollTop} de ${el.scrollHeight - el.clientHeight}` : 'no se puede desplazar';
  });
  console.log(prefix, 'ficha desplazada:', desplazado);
  await ctx.close();
}

await recorrido('m');
await recorrido('o', { theme: 'oscuro' });
await recorrido('d', { desktop: true });
await browser.close();
