// Capturas de las preguntas del día de «La Biblia en un año» (no es una prueba): node e2e/capturas-reto-dia.mjs <carpeta>,
// con el servidor de pruebas corriendo (npx tsx e2e/support/server.ts). El día 1 (Génesis 1–5) ya leído: la tarjeta
// al final de Génesis 5 y en el plan, la portada del reto, la ruleta antes y después de girar, una pregunta respondida
// y el final con el muro. En móvil claro y oscuro, y escritorio.
import { execSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { chromium, devices } from '@playwright/test';

const BASE = 'http://localhost:8081';
const OUT = process.argv[2];
const DB = process.env.DATABASE_URL ?? 'postgres://postgres:postgres@127.0.0.1:5432/biblia_e2e';
const wait = (ms) => new Promise((res) => setTimeout(res, ms));
const psql = (q) => execSync(`psql "${DB}" -qAt`, { input: q }).toString().trim();

async function api(accion, body = {}, llave) {
  const res = await fetch(`${BASE}/api/comunidades`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(llave ? { Authorization: `Bearer ${llave}` } : {}) },
    body: JSON.stringify({ accion, ...body }),
  });
  if (!res.ok) throw new Error(`${accion}: ${await res.text()}`);
  return res.json();
}

// Lo que la IA prepararía una vez para todos: el repaso de Génesis 1 y 5 y la ruleta de Génesis 3.
const HERRAMIENTAS = {
  'repaso gen 1': `P: ¿Qué creó Dios el primer día?
A) El sol y la luna
B) La luz
C) Los animales del campo
D) El hombre
R: B
V: Génesis 1:3

P: ¿Qué se movía sobre la faz de las aguas?
A) Un viento del oriente
B) El Espíritu de Dios
C) Una nube espesa
D) El arca
R: B
V: Génesis 1:2

P: ¿Cómo creó Dios al hombre?
A) A imagen de los ángeles
B) A su imagen, conforme a su semejanza
C) Igual que a los animales
D) Del agua del mar
R: B
V: Génesis 1:26-27`,
  'repaso gen 5': `P: ¿Qué dice el capítulo de Enoc?
A) Que vivió más que todos
B) Que caminó con Dios y desapareció, porque le llevó Dios
C) Que edificó una ciudad
D) Que fue padre de Caín
R: B
V: Génesis 5:24

P: ¿Quién fue el hijo de Lamec?
A) Enós
B) Jared
C) Noé
D) Cainán
R: C
V: Génesis 5:29

P: ¿Cuántos años vivió Matusalén?
A) 930
B) 969
C) 777
D) 365
R: B
V: Génesis 5:27`,
  'ruleta gen 3': `C: tema
N: 2
P: Después de que Adán y Eva comieron del árbol, ¿qué hizo Dios primero?
A) Los destruyó en el acto
B) Los buscó y los llamó: «¿Dónde estás tú?»
C) Se alejó de ellos para siempre
D) Mandó a un ángel a castigarlos
R: B
V: Génesis 3:9`,
};
psql(`create table if not exists herramientas_ia (herramienta text not null, libro text not null, capitulo int not null,
  texto text not null, fuentes jsonb not null, modelo text, creado timestamptz not null default now(), primary key (herramienta, libro, capitulo));`);
for (const [k, texto] of Object.entries(HERRAMIENTAS)) {
  const [h, libro, cap] = k.split(' ');
  psql(`insert into herramientas_ia (herramienta, libro, capitulo, texto, fuentes) values ('${h}', '${libro}', ${cap}, $z$${texto}$z$, '[]')
    on conflict (herramienta, libro, capitulo) do update set texto = excluded.texto;`);
}
const { codigo } = await api('retoDelDia', { anio: 2027, dia: 0 });
psql(`delete from reto_respuestas where reto = '${codigo}';`);

// La comunidad que ya respondió: votos y muro.
const r = () => Math.random().toString(36).slice(2, 7);
const cuenta = (nombre) => api('registrarse', { nombre, correo: `${r()}@prueba.test`, clave: 'clave-segura-1' });
const yo = await cuenta('Lucía Mesa');
const ana = await cuenta('Ana Restrepo');
await api('pedirAmistad', { usuario: ana.usuario.id }, yo.llave);
await api('responderAmistad', { usuario: yo.usuario.id, aceptar: true }, ana.llave);
const MURO = [
  [ana, 'Que Dios fue a buscar a Adán. No esperó a que él volviera: «¿Dónde estás tú?» me quedó dando vueltas todo el día.'],
  [null, 'Me impresionó Enoc. Caminar con Dios suena tan sencillo, y a la vez es todo.'],
  [null, 'Que todo lo que Dios hizo era bueno en gran manera. Incluso yo, antes de todo lo demás.'],
  [null, 'Hoy leí Génesis con mi hija. Le encantó que Dios hablara y las cosas fueran.'],
];
for (const [quien, texto] of MURO) {
  const tel = randomUUID();
  const como = quien ? [{}, quien.llave] : [{ participante: tel }];
  for (let i = 0; i < 7; i++) await api('retoResponder', { codigo, pregunta: i, opcion: i === 3 ? 1 : [1, 1, 1, 1, 1, 2, 1][i], ...como[0] }, como[1]).catch(() => {});
  await api('retoAbierta', { codigo, texto, anonima: !quien, ...como[0] }, como[1]);
}
// Unos cuantos más, sin escribir, para que haya votos.
for (let n = 0; n < 3; n++) {
  const tel = randomUUID();
  for (let i = 0; i < 7; i++) await api('retoResponder', { codigo, participante: tel, pregunta: i, opcion: [0, 1, 3, 1, 1, 2, 1][i] }).catch(() => {});
}

// Mi plan: el día 1 (Génesis 1–5) leído el 1 de enero.
const readings = [...readFileSync('src/lib/planCronologico.ts', 'utf8').split('CRONOLOGICO_POR_DIA')[0].matchAll(/\['([0-9a-z]+)', (\d+)\]/g)].map((m) => [m[1], Number(m[2])]);
const plan = {
  id: 'biblia-anio-2027',
  def: 'biblia-anio',
  title: 'La Biblia en un año, juntos',
  readings,
  minutes: 0,
  daysPerWeek: 5,
  started: '2027-01-01',
  done: { 0: '2027-01-01', 1: '2027-01-01', 2: '2027-01-01', 3: '2027-01-01', 4: '2027-01-01' },
};
const extra = {
  planes: JSON.stringify({ plans: [plan] }),
  progreso: JSON.stringify({ chapters: { gen: [1, 2, 3, 4, 5] }, days: ['2027-01-01'] }),
};

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
const nuevo = async ({ tema = 'claro', desktop = false, reloj = true } = {}) => {
  const scheme = { colorScheme: tema === 'oscuro' ? 'dark' : 'light', locale: 'es-CO' };
  const ctx = await browser.newContext(
    desktop ? { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2, ...scheme } : { ...devices['Pixel 7'], viewport: { width: 412, height: 915 }, ...scheme },
  );
  const p = await ctx.newPage();
  // El plan va del 1 de enero; en las preguntas el reloj corre (la ruleta y las animaciones lo necesitan).
  if (reloj) await p.clock.install({ time: new Date('2027-01-01T20:30:00') });
  await p.addInitScript(
    ([c, extra]) => {
      localStorage.setItem('cuenta', c);
      for (const [k, v] of Object.entries(extra)) localStorage.setItem(k, v);
      localStorage.setItem('deslizar-guia', '1');
      localStorage.setItem('bienvenida-vista', '1');
    },
    [JSON.stringify({ llave: yo.llave, usuario: yo.usuario }), extra],
  );
  p.on('pageerror', (e) => console.log('error:', e.message));
  return p;
};
const shot = (p, nombre) => p.screenshot({ path: `${OUT}/${nombre}.png` });
const responder = async (p, n = 1, foto) => {
  await p.getByTestId(`reto-opcion-${n}`).first().click();
  await p.getByTestId('reto-siguiente').first().waitFor();
  await wait(400);
  if (foto) await shot(p, foto);
  await p.getByTestId('reto-siguiente').first().click();
};
const alFinal = async (p) => {
  await p.evaluate(() => {
    for (const d of document.querySelectorAll('div')) if (d.scrollHeight > d.clientHeight + 50 && getComputedStyle(d).overflowY !== 'visible') d.scrollTop = d.scrollHeight;
    window.scrollTo(0, document.body.scrollHeight);
  });
  await wait(900);
};

for (const [tema, desktop] of [['claro', false], ['oscuro', false], ['claro', true]]) {
  const t = `${desktop ? 'd' : tema === 'oscuro' ? 'o' : 'm'}`;
  const p = await nuevo({ tema, desktop });

  // 1. Al terminar Génesis 5, el último capítulo del día.
  await p.goto(`${BASE}/genesis/5`);
  await p.getByTestId('reto-dia-abrir').first().waitFor({ timeout: 30000 }).catch(() => {});
  await alFinal(p);
  await p.getByTestId('reto-dia').first().scrollIntoViewIfNeeded().catch(() => {});
  await wait(600);
  await shot(p, `${t}-1-fin-del-dia`);

  // 2. En el plan, la tarjeta del día.
  await p.goto(`${BASE}/planes/biblia-anio?dia=1`);
  await p.getByTestId('reto-dia').first().waitFor({ timeout: 30000 });
  await p.getByTestId('reto-dia-abrir').first().waitFor({ timeout: 30000 });
  await p.getByTestId('reto-dia').first().evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await wait(900);
  await shot(p, `${t}-2-en-el-plan`);

  // 3. La portada del reto.
  await p.goto(`${BASE}/reto/${codigo}`);
  await p.getByTestId('reto-empezar').first().waitFor();
  await wait(500);
  await shot(p, `${t}-3-portada`);

  await p.context().close();
}

// La ruleta en claro, oscuro y escritorio: antes y después de girar.
for (const [tema, desktop] of [['claro', false], ['oscuro', false], ['claro', true]]) {
  const t = `${desktop ? 'd' : tema === 'oscuro' ? 'o' : 'm'}`;
  const p = await nuevo({ tema, desktop, reloj: false });
  // Cada uno con su teléfono: empieza el reto de cero.
  await p.addInitScript(() => localStorage.removeItem('cuenta'));
  await p.goto(`${BASE}/reto/${codigo}`);
  await p.getByTestId('reto-empezar').first().click();
  // 4. Una pregunta respondida: la correcta, el versículo y qué eligieron los demás.
  await responder(p, 1, `${t}-4-respondida`);
  for (let i = 0; i < 2; i++) await responder(p);
  await p.getByTestId('reto-girar').waitFor();
  await wait(500);
  await shot(p, `${t}-5-ruleta`);
  await p.getByTestId('reto-girar').click();
  await p.getByText('¿qué hizo Dios primero?', { exact: false }).waitFor({ timeout: 10000 });
  await wait(700);
  await shot(p, `${t}-6-ruleta-pregunta`);
  await responder(p, 1, `${t}-7-ruleta-respondida`);
  for (let i = 0; i < 2; i++) await responder(p);
  // De memoria, si sale; luego la abierta.
  await p.getByTestId('reto-palabra').or(p.getByTestId('reto-abierta')).first().waitFor();
  if (await p.getByTestId('reto-palabra').isVisible().catch(() => false)) {
    await p.getByText('No me acuerdo').click();
    await p.getByTestId('reto-seguir').first().click();
  }
  await p.getByTestId('reto-abierta').fill('Que Dios hizo todo bueno, y que me busca aunque me esconda.');
  await p.getByTestId('reto-enviar').click();
  await p.getByTestId('reto-muro').waitFor({ timeout: 10000 });
  await wait(1200);
  await shot(p, `${t}-8-final`);
  await p.context().close();
}
await browser.close();
console.log('listo', codigo);
