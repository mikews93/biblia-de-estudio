// Capturas de «Ayudar a que la gente termine sus planes» (no es una prueba): node e2e/capturas-planes-seguir.mjs
// <carpeta> <planes.json>, con el servidor de pruebas corriendo (npx tsx e2e/support/server.ts) y CHROMIUM con la ruta
// del navegador. planes.json trae las lecturas de adviento, juan y paz-ansiedad (src/lib/planesCatalogo.ts).
import { readFileSync } from 'node:fs';
import { chromium, devices } from '@playwright/test';

const BASE = 'http://localhost:8081';
const OUT = process.argv[2];
const CAT = JSON.parse(readFileSync(process.argv[3], 'utf8'));
const wait = (ms) => new Promise((res) => setTimeout(res, ms));
const hoy = new Date().toLocaleDateString('en-CA');
const haceDias = (n) => new Date(Date.now() - n * 86_400_000).toLocaleDateString('en-CA');

const plan = (def, patch = {}) => ({
  id: def === 'adviento' ? 'adviento-2026' : def,
  def,
  title: CAT[def].title,
  readings: CAT[def].readings,
  minutes: 10,
  daysPerWeek: 7,
  started: def === 'adviento' ? '2026-12-01' : haceDias(8),
  done: {},
  ...patch,
});

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
async function pagina({ tema = 'claro', desktop = false, planes = [], ultima = null }) {
  const scheme = { colorScheme: tema === 'oscuro' ? 'dark' : 'light', locale: 'es-CO' };
  const ctx = await browser.newContext(
    desktop ? { viewport: { width: 1280, height: 860 }, ...scheme } : { ...devices['Pixel 7'], viewport: { width: 412, height: 915 }, ...scheme },
  );
  const p = await ctx.newPage();
  await p.addInitScript(
    ([planes, ultima]) => {
      localStorage.setItem('planes', JSON.stringify({ plans: planes }));
      if (ultima) localStorage.setItem('ultima-lectura', JSON.stringify(ultima));
      localStorage.setItem('bienvenida', '1');
      localStorage.setItem('deslizar-guia', '1');
    },
    [planes, ultima],
  );
  return { ctx, p };
}
const shot = (p, nombre) => p.screenshot({ path: `${OUT}/${nombre}.jpg`, type: 'jpeg', quality: 82 });
const alCentro = async (p, id, subir = -120) => {
  await p.getByTestId(id).first().evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await p.evaluate((subir) => {
    const el = [...document.querySelectorAll('div')].find((d) => d.scrollHeight > d.clientHeight + 50 && getComputedStyle(d).overflowY !== 'visible');
    (el ?? document.scrollingElement).scrollBy(0, subir);
  }, subir);
  await wait(700);
};

const atrasado = () => plan('adviento', { done: { 0: '2026-12-01', 1: '2026-12-02' } });
const juanVuelve = () => plan('juan', { done: { 0: haceDias(8), 1: haceDias(7), 2: haceDias(5) } });

for (const [tema, desktop, k] of [['claro', false, 'm'], ['oscuro', false, 'o'], ['claro', true, 'd']]) {
  // 1 · Hoy: el día del reto es la lectura principal, aunque vaya atrasado (lleva al día de hoy, no al día 1).
  {
    const { ctx, p } = await pagina({ tema, desktop, planes: [atrasado(), juanVuelve()] });
    await p.goto(`${BASE}/`);
    await p.getByTestId('hoy-plan-destacado').waitFor({ timeout: 30000 });
    await alCentro(p, 'sigue-donde-ibas');
    await shot(p, `${k}-1-hoy-reto-del-dia`);
    // 7 · Al tocarlo abre el reto en el día de hoy: primero se ve cuánto lleva, luego la lectura.
    await p.getByTestId('hoy-plan-destacado').click();
    await p.waitForURL(/\/planes\/adviento\?dia=\d+/);
    await wait(1500);
    await shot(p, `${k}-7-reto-al-tocar`);
    await ctx.close();
  }
  // 2 · Hoy: quien vuelve a su plan tras unos días («Retoma tu plan»), sin contar lo que no hizo.
  {
    const { ctx, p } = await pagina({ tema, desktop, planes: [juanVuelve()] });
    await p.goto(`${BASE}/`);
    await p.getByTestId('hoy-plan-destacado').waitFor({ timeout: 30000 });
    await alCentro(p, 'sigue-donde-ibas');
    await shot(p, `${k}-2-hoy-retoma`);
    await ctx.close();
  }
  // 3 · Hoy: el plan de hoy ya leído («Listo por hoy»); vuelve «Seguir leyendo» como principal.
  {
    const { ctx, p } = await pagina({ tema, desktop, planes: [plan('paz-ansiedad', { started: haceDias(2), done: { 0: haceDias(2), 1: haceDias(1), 2: hoy } })] });
    await p.goto(`${BASE}/`);
    await p.getByTestId('hoy-plan-paz-ansiedad').waitFor({ timeout: 30000 });
    await alCentro(p, 'sigue-donde-ibas');
    await shot(p, `${k}-3-hoy-listo-por-hoy`);
    await ctx.close();
  }
  // 4 y 5 · El reto atrasado: «Seguir desde hoy» o «Ponerme al día», y cómo queda después.
  {
    const { ctx, p } = await pagina({ tema, desktop, planes: [atrasado()] });
    await p.goto(`${BASE}/planes/adviento`);
    await p.getByTestId('reto-atrasado').waitFor({ timeout: 30000 });
    await alCentro(p, 'plan-momento', -260);
    await shot(p, `${k}-4-reto-atrasado`);
    await p.getByTestId('reto-seguir-hoy').click();
    await p.getByTestId('reto-desde').waitFor();
    await wait(500);
    await shot(p, `${k}-5-reto-sigue-desde-hoy`);
    await ctx.close();
  }
  // 6 · «¿Cuándo vas a leer?» → el aviso a esa hora, con la lectura del día.
  {
    const { ctx, p } = await pagina({ tema, desktop, planes: [juanVuelve()] });
    await p.goto(`${BASE}/planes/juan`);
    await p.getByTestId('plan-momento').waitFor({ timeout: 30000 });
    await p.getByTestId('plan-momento-manana').click();
    await wait(400);
    await alCentro(p, 'plan-momento', -200);
    await shot(p, `${k}-6-plan-avisame`);
    await ctx.close();
  }
}
await browser.close();
