// Capturas de las portadas en acuarela de los planes (no es una prueba): node e2e/capturas-portadas-planes.mjs <carpeta>
// Con el servidor de pruebas corriendo (npx tsx e2e/support/server.ts).
import { chromium, devices } from '@playwright/test';

const BASE = 'http://localhost:8081';
const OUT = process.argv[2];
const juan = Array.from({ length: 21 }, (_, i) => ['jhn', i + 1]);
const paz = [['mat', 6], ['php', 4], ['psa', 46], ['jhn', 14], ['1pe', 5], ['mrk', 4], ['jhn', 20]];
const planes = {
  plans: [
    { id: 'juan', def: 'juan', title: 'El Evangelio de Juan', readings: juan, minutes: 10, daysPerWeek: 7, started: '2026-12-10', done: { 0: '2026-12-10', 1: '2026-12-11', 2: '2026-12-12', 3: '2026-12-14', 4: '2026-12-15' } },
    { id: 'paz-ansiedad', def: 'paz-ansiedad', title: 'Paz en la ansiedad', readings: paz, minutes: 5, daysPerWeek: 7, started: '2026-12-15', done: { 0: '2026-12-15' } },
  ],
};

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
async function page({ desktop = false, theme = 'claro' } = {}) {
  const scheme = { colorScheme: theme === 'oscuro' ? 'dark' : 'light', locale: 'es-CO', timezoneId: 'America/Bogota' };
  const ctx = await browser.newContext(
    desktop ? { viewport: { width: 1280, height: 900 }, ...scheme } : { ...devices['Pixel 7'], viewport: { width: 412, height: 915 }, ...scheme },
  );
  const p = await ctx.newPage();
  await p.clock.install({ time: new Date('2026-12-17T13:00:00Z') });
  await p.clock.resume();
  await p.addInitScript((d) => {
    if (sessionStorage.getItem('sembrado')) return;
    sessionStorage.setItem('sembrado', '1');
    localStorage.setItem('planes', JSON.stringify(d));
    localStorage.setItem('bienvenida', JSON.stringify({ hecha: true }));
    localStorage.setItem('bienvenida-vista', '1');
  }, planes);
  return p;
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = async (p, name) => {
  await wait(1500);
  await p.screenshot({ path: `${OUT}/${name}.png` });
};
const scrollTo = async (p, text) => {
  await p.getByText(text, { exact: true }).first().evaluate((el) => {
    let s = el.parentElement;
    while (s && s.scrollHeight <= s.clientHeight + 4) s = s.parentElement;
    (s ?? document.scrollingElement).scrollBy(0, el.getBoundingClientRect().top - 80);
  });
  await wait(700);
};

for (const [pref, opts] of [['m', {}], ['o', { theme: 'oscuro' }], ['d', { desktop: true }]]) {
  const p = await page(opts);
  await p.goto(`${BASE}/planes`);
  await wait(2500);
  await shot(p, `${pref}-1-tus-planes`);
  await scrollTo(p, 'Retos de temporada');
  await shot(p, `${pref}-2-retos`);
  await scrollTo(p, 'Para un momento difícil');
  await shot(p, `${pref}-3-momento-dificil`);
  await scrollTo(p, 'A tu ritmo');
  await shot(p, `${pref}-4-a-tu-ritmo`);
  await p.goto(`${BASE}/planes/salmos`);
  await wait(2500);
  await shot(p, `${pref}-5-detalle`);
  await p.goto(`${BASE}/planes/adviento`);
  await wait(2500);
  await shot(p, `${pref}-6-reto`);
  await p.goto(`${BASE}/`);
  await wait(3000);
  await shot(p, `${pref}-7-hoy`);
  await p.context().close();
}
await browser.close();
