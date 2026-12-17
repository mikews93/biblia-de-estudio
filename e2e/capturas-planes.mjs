// Capturas de «Planes de la comunidad» (no es una prueba): node e2e/capturas-planes.mjs <carpeta>, con el servidor de
// pruebas corriendo (npx tsx e2e/support/server.ts) y CHROMIUM con la ruta del navegador. Planes con las puertas
// nuevas, Descubrir (filas y un tema), crear un plan con la IA, el plan visto por su autor y por quien lo lee, /cuidar
// → Planes y un grupo que lee un plan de la comunidad. En móvil claro y oscuro, y escritorio.
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { chromium, devices } from '@playwright/test';

const BASE = 'http://localhost:8081';
const OUT = process.argv[2];
const DB = process.env.DATABASE_URL ?? 'postgres://postgres:postgres@127.0.0.1:5432/biblia_e2e';
const wait = (ms) => new Promise((res) => setTimeout(res, ms));

async function api(accion, body = {}, llave) {
  const res = await fetch(`${BASE}/api/comunidades`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(llave ? { Authorization: `Bearer ${llave}` } : {}) },
    body: JSON.stringify({ accion, ...body }),
  });
  if (!res.ok) throw new Error(`${accion}: ${await res.text()}`);
  return res.json();
}
const psql = (q) => execSync(`psql "${DB}" -qAt -c "${q.replace(/"/g, '\\"')}"`).toString().trim();
const r = () => Math.random().toString(36).slice(2, 7);
const cuenta = (nombre, correo = `${r()}@prueba.test`) => api('registrarse', { nombre, correo, clave: 'clave-segura-1' });

// Limpia lo de otras corridas
try { psql(`delete from planes_usuario`); } catch {}

const ana = await cuenta('Ana Restrepo');
psql(`update usuarios set iglesia = 'Iglesia Vida Nueva' where id = '${ana.usuario.id}'`);
const pastor = await cuenta('Pastor Andrés Gómez');
const yo = await cuenta('Lucía Mesa');
psql(`delete from usuarios where correo = 'cuidadora@prueba.test'`);
const cuida = await cuenta('Cuidadora', 'cuidadora@prueba.test');

const dia = (titulo, lecturas, nota, pregunta) => ({ titulo, lecturas, nota, pregunta });
const PERDON = {
  titulo: 'Perdonar de verdad',
  descripcion: 'Siete días para soltar lo que te hirieron, de Mateo 18 a la cruz. Para quien sabe que debe perdonar y no puede solo.',
  categorias: ['familia', 'fe'],
  portada: 'zarza:galeria-10',
  dias: [
    dia('Setenta veces siete', [['mat', 18]], 'Pedro pensó que siete veces ya era mucho. Jesús le contestó con una deuda imposible de pagar: diez mil talentos. Antes de hablar de lo que te deben, Jesús te recuerda lo que te perdonaron a ti. No empieces por la herida; empieza por la cruz.', '¿Qué deuda te perdonó Dios que hoy das por sentada?'),
    dia('José y sus hermanos', [['gen', 45], ['gen', 50]], 'José lloró tan fuerte que lo oyeron en la casa del faraón. Perdonar no fue fingir que nada pasó: fue ver la mano de Dios aun en lo que le hicieron.', '¿Dónde ves a Dios en lo que te hirió?'),
    dia('El padre que corre', [['luk', 15]], 'El padre no espera a que el hijo termine su discurso. Corre. Así es como Dios te recibe a ti.', '¿Con cuál de los dos hijos te identificas hoy?'),
    dia('Perdonados para perdonar', [['eph', 4]], '', '¿Qué amargura necesitas soltar?'),
    dia('La oración que perdona', [['mat', 6]], '', '¿Qué pides cuando dices «perdónanos»?'),
    dia('Amar al enemigo', [['luk', 6]], '', '¿Por quién puedes orar esta semana?'),
    dia('Padre, perdónalos', [['luk', 23]], 'En la cruz, antes que nada, Jesús pidió perdón para los que lo clavaban. Ese perdón también es para ti.', '¿Qué te dice la cruz sobre tu propio perdón?'),
  ],
};
const { plan: perdon } = await api('planGuardar', { plan: PERDON }, ana.llave);
await api('planPublicar', { codigo: perdon.codigo }, ana.llave);
await api('cuidarPlan', { codigo: perdon.codigo, decision: 'aprobar' }, cuida.llave);
await api('cuidarPlan', { codigo: perdon.codigo, decision: 'destacar', destacado: true }, cuida.llave);

const otros = [
  { titulo: 'Padres que oran', descripcion: 'Diez días para orar por tus hijos con las oraciones de la Biblia.', categorias: ['familia', 'oracion'], n: 10, libro: 'psa', autor: pastor, portada: 'zarza:galeria-9' },
  { titulo: 'Primeros pasos con Jesús', descripcion: 'Si acabas de creer: lo esencial en dos semanas, sin prisa.', categorias: ['empezar', 'jesus'], n: 14, libro: 'jhn', autor: pastor, portada: 'zarza:galeria-5' },
  { titulo: 'Ansiedad y la paz de Filipenses', descripcion: 'Cinco días con la carta de la alegría escrita desde la cárcel.', categorias: ['ansiedad'], n: 4, libro: 'php', autor: ana },
];
for (const o of otros) {
  const { plan } = await api(
    'planGuardar',
    {
      plan: {
        titulo: o.titulo,
        descripcion: o.descripcion,
        categorias: o.categorias,
        portada: o.portada ?? null,
        dias: Array.from({ length: o.n }, (_, i) => dia(`Día ${i + 1}`, [[o.libro, i + 1]], '', '¿Qué te dice Dios hoy?')),
      },
    },
    o.autor.llave,
  );
  await api('planPublicar', { codigo: plan.codigo }, o.autor.llave);
  await api('cuidarPlan', { codigo: plan.codigo, decision: 'aprobar' }, cuida.llave);
}
// Uno que espera revisión con algo raro y una foto subida (para /cuidar) y el borrador de Lucía
const { url: foto } = await api('planPortadaSubir', { imagen: readFileSync('public/planes/galeria-1.webp').toString('base64') }, pastor.llave);
const { plan: raro } = await api(
  'planGuardar',
  {
    plan: {
      titulo: 'Esperanza más allá',
      descripcion: 'Lo que la Biblia dice de la vida después de la muerte.',
      categorias: ['dolor'],
      portada: foto,
      dias: [dia('', [['1co', 15]], 'La resurrección es la esperanza.', '¿Qué esperas?'), dia('', [['heb', 9]], 'Y el purgatorio limpia lo que falta.', '¿Qué crees?')],
    },
  },
  pastor.llave,
);
await api('planPublicar', { codigo: raro.codigo }, pastor.llave);

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
const nuevoCtx = async (c, { tema = 'claro', desktop = false, extra = {} } = {}) => {
  const scheme = { colorScheme: tema === 'oscuro' ? 'dark' : 'light', locale: 'es-CO' };
  const ctx = await browser.newContext(desktop ? { viewport: { width: 1280, height: 860 }, ...scheme } : { ...devices['Pixel 7'], viewport: { width: 412, height: 915 }, ...scheme });
  const p = await ctx.newPage();
  await p.addInitScript(
    ([c, extra]) => {
      if (c) localStorage.setItem('cuenta', c);
      for (const [k, v] of Object.entries(extra)) localStorage.setItem(k, v);
      localStorage.setItem('deslizar-guia', '1');
      localStorage.setItem('bienvenida-vista', '1');
    },
    [c ? JSON.stringify(c) : null, extra],
  );
  p.on('pageerror', (e) => console.log('error:', e.message));
  return { ctx, p };
};
const shot = async (p, nombre) => {
  await p.getByText('Tu progreso quedó guardado en tu cuenta').waitFor({ state: 'hidden', timeout: 8000 }).catch(() => {});
  return p.screenshot({ path: `${OUT}/${nombre}.jpg`, type: 'jpeg', quality: 82 });
};
const bajar = async (p, px) => {
  await p.evaluate((px) => {
    const el = [...document.querySelectorAll('div')].find((d) => d.scrollHeight > d.clientHeight + 50 && getComputedStyle(d).overflowY !== 'visible');
    (el ?? document.scrollingElement).scrollBy(0, px);
  }, px);
  await wait(600);
};

for (const [tema, desktop, pre] of [
  ['claro', false, 'm'],
  ['oscuro', false, 'o'],
  ['claro', true, 'd'],
]) {
  // Lucía terminó «Libre de condenación»: Descubrir le sugiere planes del mismo tema
  const planes = JSON.stringify({
    plans: [{ id: 'libre-condenacion', def: 'libre-condenacion', title: 'Libre de condenación', readings: [['rom', 8]], minutes: 10, daysPerWeek: 7, started: '2026-11-20', done: { 0: '2026-11-21' }, finished: '2026-11-27' }],
  });
  const { ctx, p } = await nuevoCtx(yo, { tema, desktop, extra: { planes } });
  await p.goto(`${BASE}/planes`);
  await p.getByTestId('planes-descubrir').waitFor({ timeout: 30_000 });
  await wait(1200);
  await shot(p, `${pre}-1-planes`);

  await p.getByTestId('planes-descubrir').click();
  await p.getByText('Perdonar de verdad').first().waitFor({ timeout: 15_000 });
  await wait(1200);
  await shot(p, `${pre}-2-descubrir`);
  await bajar(p, 700);
  await shot(p, `${pre}-3-descubrir-abajo`);
  await bajar(p, -2000);
  await p.getByText('Familia y pareja', { exact: true }).first().click();
  await wait(700);
  await shot(p, `${pre}-4-tema`);

  // El plan de Ana, antes de empezarlo
  await p.goto(`${BASE}/p/${perdon.codigo}`);
  await p.getByText('Por Ana Restrepo').waitFor({ timeout: 15_000 });
  await wait(1000);
  await shot(p, `${pre}-5-plan`);
  await p.getByText('Empezar el plan').click();
  await p.getByTestId('plan-reflexion').waitFor();
  await wait(800);
  await bajar(p, 420);
  await shot(p, `${pre}-6-leyendo`);

  // Crear un plan con la IA
  await p.goto(`${BASE}/planes/crear`);
  await p.getByTestId('plan-ia').click();
  await p.getByPlaceholder('Ej.: cómo perdonar a alguien que me hirió').fill('Perdonar a quien me hirió');
  await wait(300);
  if (tema === 'claro' && !desktop) await shot(p, `${pre}-7-crear-ia`);
  await p.getByText('Proponer los días').click();
  await p.getByTestId('plan-dia-7').waitFor({ timeout: 15_000 });
  await wait(800);
  await shot(p, `${pre}-8-crear`);
  // La portada: una de Zarza (también se puede subir una foto o pintar una con IA)
  await p.getByRole('button', { name: 'De Zarza' }).click();
  await p.getByLabel('Portada 10').click();
  await wait(1200);
  await p.getByTestId('portada-editor').evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await wait(400);
  await shot(p, `${pre}-8b-crear-portada`);
  await bajar(p, 600);
  await shot(p, `${pre}-9-crear-dia`);
  await ctx.close();

  // Ana ve su plan
  const a = await nuevoCtx(ana, { tema, desktop });
  await a.p.goto(`${BASE}/planes/c-${perdon.codigo}`);
  await a.p.getByTestId('plan-mio').waitFor({ timeout: 15_000 });
  await wait(1000);
  await bajar(a.p, 260);
  await shot(a.p, `${pre}-10-autor`);
  await a.ctx.close();

  // Un borrador de Ana (para enseñar «Que otros lo encuentren»)
  if (tema === 'claro' && !desktop) {
    const { plan: b } = await api(
      'planGuardar',
      { plan: { titulo: 'Salmos para la noche', descripcion: 'Una semana de salmos antes de dormir.', categorias: [], portada: 'zarza:galeria-7', dias: [dia('', [['psa', 4]], '', ''), dia('', [['psa', 91]], 'Debajo de sus alas.', '')] } },
      ana.llave,
    );
    const c = await nuevoCtx(ana, { tema, desktop });
    await c.p.goto(`${BASE}/planes/c-${b.codigo}`);
    await c.p.getByTestId('plan-mio').waitFor({ timeout: 15_000 });
    await wait(800);
    await bajar(c.p, 300);
    await shot(c.p, `${pre}-11-borrador`);
    await c.p.goto(`${BASE}/planes/mios`);
    await c.p.getByText('Salmos para la noche').waitFor();
    await wait(800);
    await shot(c.p, `${pre}-12-mios`);
    await c.ctx.close();
  }

  // Quien cuida Zarza
  const k = await nuevoCtx(cuida, { tema, desktop });
  await k.p.goto(`${BASE}/cuidar?tab=planes`);
  await k.p.getByTestId('cuidar-planes').waitFor({ timeout: 20_000 });
  await k.p.getByText('Esperanza más allá').first().evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await bajar(k.p, -80);
  await shot(k.p, `${pre}-13-cuidar`);
  await k.ctx.close();
}

// Un grupo que lee el plan de Ana
const g = await api('crearGrupo', { nombre: 'Célula de los jueves', tipo: 'celula', plan: { propio: perdon.codigo, inicio: new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10) } }, yo.llave);
for (const [tema, pre] of [['claro', 'm'], ['oscuro', 'o']]) {
  const { ctx, p } = await nuevoCtx(yo, { tema });
  await p.goto(`${BASE}/grupos/${g.id}`);
  await p.getByText('PARA CONVERSAR').waitFor({ timeout: 15_000 });
  await wait(1000);
  await shot(p, `${pre}-14-grupo`);
  await ctx.close();
}
await browser.close();
console.log('listo');
