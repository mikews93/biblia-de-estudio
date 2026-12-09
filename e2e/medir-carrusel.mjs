// Mide la fluidez de «Deslizar» con carruseles (no es una prueba).
// node medir-carrusel.mjs [BASE] [cuenta.json] [pantallas]
// BASE por defecto http://localhost:8081; cuenta.json lo crea sembrar-carrusel.mjs.
// Pixel 7, CPU 4× más lenta, toques reales por CDP. Imprime JSON.
import { readFileSync } from 'node:fs';
import { chromium, devices } from '@playwright/test';

const BASE = process.argv[2] ?? 'http://localhost:8081';
const cuenta = readFileSync(process.argv[3] ?? new URL('./cuenta.json', import.meta.url), 'utf8').trim();
const PANTALLAS = Number(process.argv[4] ?? 15);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium' });
const ctx = await browser.newContext({ ...devices['Pixel 7'], viewport: { width: 412, height: 915 }, locale: 'es-CO' });
const page = await ctx.newPage();
await page.addInitScript((c) => {
  localStorage.setItem('cuenta', c);
  localStorage.setItem('deslizar-guia', '1');
  // Los carruseles salen a menudo en «Más de Zarza».
  localStorage.setItem('deslizar-gustos', JSON.stringify({ carrusel: 4 }));
  // Orden repetible: Math.random con semilla.
  let s = 12345;
  Math.random = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}, cuenta);
const cdp = await ctx.newCDPSession(page);
await cdp.send('Performance.enable');
// Bytes de imágenes descargadas (lo que hay que decodificar).
let bytesImg = 0;
let pedidosImg = 0;
const esImagen = new Set();
await cdp.send('Network.enable');
cdp.on('Network.responseReceived', (e) => {
  if (e.type !== 'Image' || esImagen.has(e.requestId)) return;
  esImagen.add(e.requestId);
  pedidosImg++;
});
cdp.on('Network.dataReceived', (e) => esImagen.has(e.requestId) && (bytesImg += e.dataLength));

await page.goto(`${BASE}/comunidades/deslizar`);
await page.getByTestId('deslizar-pantalla').first().waitFor({ timeout: 30_000 });
await wait(2500);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

await page.evaluate(() => {
  window.__cuadros = [];
  let ultimo = performance.now();
  const paso = (t) => {
    window.__cuadros.push(t - ultimo);
    ultimo = t;
    window.__raf = requestAnimationFrame(paso);
  };
  window.__raf = requestAnimationFrame(paso);
});

async function deslizar(x1, y1, x2, y2, pasos = 12, ms = 16) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x1, y: y1 }] });
  for (let i = 1; i <= pasos; i++) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: x1 + ((x2 - x1) * i) / pasos, y: y1 + ((y2 - y1) * i) / pasos }],
    });
    await wait(ms);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

const vistos = [];
let carruselesPasados = 0;
const scrollTop = () => page.getByTestId('deslizar-lista').evaluate((l) => l.scrollTop);
const marca = () => page.evaluate(() => window.__cuadros.length);
const peorDesde = (i) => page.evaluate((i) => Math.round(Math.max(0, ...window.__cuadros.slice(i + 1))), i);
for (let n = 0; n < PANTALLAS; n++) {
  const desde = await marca();
  // ¿Hay un carrusel a la vista? Se pasan 3 imágenes de lado antes de seguir.
  const box = await page
    .getByTestId('zarza-carrusel')
    .evaluateAll((els) =>
      els.map((e) => e.getBoundingClientRect()).find((r) => r.top >= -5 && r.bottom <= innerHeight + 5 && r.height > 50),
    )
    .catch(() => null);
  if (box) {
    vistos.push('carrusel');
    carruselesPasados++;
    const y = box.top + Math.min(box.height / 2, 200);
    for (let k = 0; k < 3; k++) {
      await deslizar(box.left + box.width - 30, y, box.left + 30, y, 10, 16);
      await wait(700);
    }
  } else
    vistos.push(
      (await page
        .getByTestId('video-pantalla')
        .evaluateAll((els) => els.some((e) => Math.abs(e.getBoundingClientRect().top) < 30))
        .catch(() => false))
        ? 'video'
        : 'otra',
    );
  const antes = await scrollTop();
  await deslizar(206, 700, 206, 260, 12, 16);
  await wait(900);
  vistos[vistos.length - 1] += `${(await scrollTop()) > antes ? '' : ' (no pasó)'} peor ${await peorDesde(desde)} ms`;
}

const cuadros = await page.evaluate(() => (cancelAnimationFrame(window.__raf), window.__cuadros.slice(1)));
const total = cuadros.reduce((a, b) => a + b, 0);
const dom = await page.evaluate(() => ({
  elementos: document.getElementsByTagName('*').length,
  imgs: document.images.length,
  imgsCarrusel: [...document.querySelectorAll('[data-testid="zarza-carrusel"] img')].length,
  carruselesMontados: document.querySelectorAll('[data-testid="zarza-carrusel"]').length,
  videos: document.querySelectorAll('video').length,
}));
const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]));
const orden = [...cuadros].sort((a, b) => a - b);
console.log(
  JSON.stringify({
    base: BASE,
    pantallas: PANTALLAS,
    carruselesPasados,
    fps: Math.round((cuadros.length / total) * 1000 * 10) / 10,
    cuadros: cuadros.length,
    cuadrosMas50ms: cuadros.filter((c) => c > 50).length,
    cuadrosMas100ms: cuadros.filter((c) => c > 100).length,
    peorCuadroMs: Math.round(orden.at(-1)),
    p95Ms: Math.round(orden[Math.floor(orden.length * 0.95)]),
    ...dom,
    heapMB: Math.round((m.JSHeapUsedSize / 1048576) * 10) / 10,
    nodos: m.Nodes,
    imagenesPedidas: pedidosImg,
    imagenesMB: Math.round((bytesImg / 1048576) * 10) / 10,
    pasos: vistos,
  }),
);
await browser.close();
