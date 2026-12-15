// Capturas de «traer de vuelta» (no es una prueba): npx tsx e2e/capturas-traer-de-vuelta.mts <carpeta>
// Con el servidor de pruebas corriendo (npx tsx e2e/support/server.ts) y la base de DATABASE_URL.
// La invitación a los avisos al terminar un capítulo, su «Listo», /cuidar → Uso con el correo de regreso, el correo tal
// cual llega y la página de baja.
import { chromium, devices, type Page } from '@playwright/test';
import postgres from 'postgres';

import { firmaBaja } from '../api/_correoVuelta';
import { correoVuelta } from '../src/lib/correoVueltaTexto';

const BASE = 'http://localhost:8081';
const OUT = process.argv[2];
const ZONA = 'America/Bogota';
const sql = postgres(process.env.DATABASE_URL ?? 'postgres://postgres:postgres@127.0.0.1:5432/biblia_e2e', { onnotice: () => {} });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });

type Tema = 'claro' | 'oscuro';
async function pagina({ escritorio = false, tema = 'claro' as Tema, cuenta = null as unknown } = {}) {
  const esquema = { colorScheme: tema === 'oscuro' ? ('dark' as const) : ('light' as const), locale: 'es-CO', timezoneId: ZONA };
  const ctx = await browser.newContext(
    escritorio ? { viewport: { width: 1280, height: 900 }, ...esquema } : { ...devices['Pixel 7'], viewport: { width: 412, height: 915 }, ...esquema },
  );
  const p = await ctx.newPage();
  p.on('console', (m) => m.type() === 'error' && console.log('consola:', m.text().slice(0, 300)));
  // 8:10 de la noche en Bogotá: la hora que la invitación propone.
  await p.clock.install({ time: new Date('2026-12-16T01:10:00Z') });
  await p.clock.resume();
  // Como texto: tsx envuelve las funciones con ayudas propias que no existen en el navegador.
  await p.addInitScript(`
    if (!sessionStorage.getItem('sembrado')) {
      sessionStorage.setItem('sembrado', '1');
      const c = ${JSON.stringify(JSON.stringify(cuenta))};
      if (c !== 'null') localStorage.setItem('cuenta', c);
    }
    // El permiso y el PushManager, simulados como en e2e/notificaciones.spec.ts.
    let permiso = 'default';
    Object.defineProperty(Notification, 'permission', { get: () => permiso });
    Notification.requestPermission = async () => (permiso = 'granted');
    let actual = null;
    PushManager.prototype.getSubscription = async () => actual;
    PushManager.prototype.subscribe = async () => {
      const j = await (await fetch('/__push/nueva')).json();
      actual = { endpoint: j.endpoint, options: { applicationServerKey: null }, toJSON: () => j, unsubscribe: async () => true };
      return actual;
    };
  `);
  return p;
}
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
const foto = async (p: Page, nombre: string) => {
  await espera(900);
  await p.screenshot({ path: `${OUT}/${nombre}.png` });
};
async function terminar(p: Page) {
  await p.goto(`${BASE}/juan/3`);
  await p.locator('[data-testid="fin-del-texto"]').first().waitFor({ state: 'attached' });
  for (let i = 0; i < 40; i++) {
    await p.evaluate(() => {
      for (const el of document.querySelectorAll<HTMLElement>('div')) {
        if (el.offsetParent === null || el.scrollHeight <= el.clientHeight + 4) continue;
        const { overflowY } = getComputedStyle(el);
        if (overflowY === 'auto' || overflowY === 'scroll') el.scrollTop = el.scrollHeight;
      }
    });
    if (await p.getByTestId('invitacion-avisos-capitulo').filter({ visible: true }).count()) break;
    await espera(800);
  }
  await p.getByTestId('invitacion-avisos-capitulo').filter({ visible: true }).scrollIntoViewIfNeeded();
  await p.evaluate(() => {
    const el = document.querySelector('[data-testid="invitacion-avisos-capitulo"]');
    let s = el?.parentElement;
    while (s && s.scrollHeight <= s.clientHeight + 4) s = s.parentElement;
    if (el && s) s.scrollBy(0, el.getBoundingClientRect().top - 140);
  });
}

// 1. Al terminar Juan 3: la invitación y, al tocar «Sí, avísame», el listo.
for (const [pref, opts] of [
  ['m', {}],
  ['o', { tema: 'oscuro' as Tema }],
  ['d', { escritorio: true }],
] as const) {
  const p = await pagina(opts);
  await terminar(p);
  await foto(p, `${pref}-1-final-capitulo`);
  if (pref === 'm') {
    await p.getByTestId('avisos-si').filter({ visible: true }).click();
    await p.getByTestId('invitacion-avisos-listo').filter({ visible: true }).waitFor({ timeout: 10_000 }).catch(async () => {
      await foto(p, `${pref}-2-error`);
      console.log(await p.evaluate(() => localStorage.getItem('avisos')));
      throw new Error('no se activaron');
    });
    await foto(p, `${pref}-2-listo`);
  }
  await p.context().close();
}

// 2. /cuidar → Uso con el correo de regreso: cuentas que llevan días sin volver.
const llave = async (nombre: string, correo: string) => {
  const r = await fetch(`${BASE}/api/comunidades`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ accion: 'registrarse', nombre, correo, clave: 'clave-segura-1' }),
  });
  const j = (await r.json()) as { llave?: string; usuario?: { id: string } };
  if (!j.llave) {
    const e = await fetch(`${BASE}/api/comunidades`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accion: 'entrar', correo, clave: 'clave-segura-1' }),
    });
    return (await e.json()) as { llave: string; usuario: { id: string } };
  }
  return j as { llave: string; usuario: { id: string } };
};
const yo = await llave('Mike', 'cuidar-e2e@prueba.test');
for (const nombre of ['Laura', 'Andrés', 'Camila', 'Felipe', 'Sara', 'Juan David', 'Valentina']) {
  const c = `${nombre.toLowerCase().replace(/\W/g, '')}.${Date.now().toString(36)}@prueba.test`;
  await llave(nombre, c);
  await sql`update usuarios set creado = now() - interval '12 days' where correo = ${c}`;
}
for (const [pref, opts] of [
  ['m', {}],
  ['d', { escritorio: true }],
] as const) {
  const p = await pagina({ ...opts, cuenta: yo });
  await p.goto(`${BASE}/cuidar?tab=uso`);
  await p.getByTestId('cuidar-correo-vuelta').filter({ visible: true }).waitFor();
  await p.getByTestId('cuidar-correo-vuelta').filter({ visible: true }).scrollIntoViewIfNeeded();
  await foto(p, `${pref}-3-cuidar-correo`);
  await p.context().close();
}

// 3. El correo tal como llega, y la página de baja.
const c = correoVuelta({
  nombre: 'Laura Gómez',
  hoy: '2026-12-16',
  lectura: { titulo: 'Juan 3', url: '/juan/3' },
  baja: `${BASE}/correos?u=x&f=y`,
});
for (const [pref, opts] of [
  ['m', {}],
  ['d', { escritorio: true }],
] as const) {
  const p = await pagina(opts);
  await p.setContent(c.html.replaceAll('https://zarzabiblia.com/logo192.png', `${BASE}/logo192.png`));
  await espera(600);
  await p.screenshot({ path: `${OUT}/${pref}-4-correo.png`, fullPage: true });
  await p.context().close();
}
const [laura] = await sql<{ id: string }[]>`select id from usuarios where nombre = 'Laura' order by creado desc limit 1`;
for (const [pref, opts] of [
  ['m', {}],
  ['o', { tema: 'oscuro' as Tema }],
] as const) {
  const p = await pagina(opts);
  await p.goto(`${BASE}/correos?u=${laura.id}&f=${firmaBaja(laura.id)}`);
  await p.getByTestId('correos-fuera').filter({ visible: true }).waitFor();
  await foto(p, `${pref}-5-baja`);
  await p.context().close();
}

await browser.close();
await sql.end();
console.log('listo', OUT);
