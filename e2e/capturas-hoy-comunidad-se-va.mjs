// Capturas de «Hoy en la comunidad» que se va al responder o con la ✕ (no es una prueba): node e2e/capturas-hoy-comunidad-se-va.mjs <carpeta>,
// servidor de pruebas corriendo (ZARZA_OFICIAL=1 npx tsx e2e/support/server.ts) y un video en
// dist/fotos-prueba/zarza/demo/prueba.webm. Hoy en la comunidad, el muro con vida sin números, la tarjeta de invitar,
// «Leyendo contigo ahora» y la pregunta al final de un video.
import { execSync } from 'node:child_process';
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
const cuenta = (nombre) => api('registrarse', { nombre, correo: `${r()}@prueba.test`, clave: 'clave-segura-1' });

const ana = await cuenta('Ana Restrepo');
const tomas = await cuenta('Tomás Gil');
const caro = await cuenta('Carolina Ruiz');
const yo = await cuenta('Lucía Mesa');
const nuevo = await cuenta('Pedro Nuevo');
for (const amigo of [ana, tomas]) {
  await api('pedirAmistad', { usuario: amigo.usuario.id }, yo.llave);
  await api('responderAmistad', { usuario: yo.usuario.id, aceptar: true }, amigo.llave);
}

// La pregunta de Zarza de hoy (si el ciclo de hoy no es pregunta, una de muestra).
await api('muro', { filtro: 'todos' }, yo.llave);
const hayPregunta = psql(`select count(*) from publicaciones where clave like 'zarza:%' and tipo = 'pregunta'`);
if (hayPregunta === '0') {
  psql(`insert into publicaciones (usuario_id, tipo, audiencia, texto, clave, datos)
    select usuario_id, 'pregunta', 'todos', '¿Qué promesa de Dios te sostuvo esta semana?', 'zarza:muestra', '{\"etiqueta\":\"Pregunta del día\"}'::jsonb
    from publicaciones where clave like 'zarza:%' limit 1`);
}
const zarza = psql(`select id from publicaciones where clave like 'zarza:%' and tipo = 'pregunta' order by creado desc limit 1`);
await api('meGusta', { id: zarza, reaccion: 'amen' }, ana.llave);
await api('meGusta', { id: zarza, reaccion: 'ore' }, caro.llave);
await api('comentar', { id: zarza, texto: 'Isaías 41:10. La leí tres veces el martes.' }, caro.llave);

// Gente: una pregunta de Ana con un Amén de Tomás, un «Oré» de alguien que Lucía no conoce y una respuesta.
const pregunta = (await api('publicar', { tipo: 'pregunta', audiencia: 'todos', texto: '¿Cómo leen ustedes los salmos de lamento? A mí me cuestan.' }, ana.llave)).id;
await api('meGusta', { id: pregunta, reaccion: 'amen' }, tomas.llave);
await api('meGusta', { id: pregunta, reaccion: 'ore' }, caro.llave);
await api('comentar', { id: pregunta, texto: 'Yo los leo en voz alta. El 13 empieza en queja y termina cantando.' }, caro.llave);
await api('comentar', { id: pregunta, texto: 'A mí me ayudó leerlos como oraciones mías.' }, tomas.llave);
const reflexion = (await api('publicar', { tipo: 'reflexion', audiencia: 'todos', texto: 'Hoy me quedé con Juan 21: el desayuno antes de la pregunta.' }, caro.llave)).id;
await api('meGusta', { id: reflexion, reaccion: 'mehablo' }, ana.llave);
psql(`update me_gusta set creado = now() - interval '25 minutes' where publicacion_id = '${reflexion}'`);

// Lo de Lucía le habló a dos personas esta semana.
const mia = (await api('publicar', { tipo: 'reflexion', audiencia: 'todos', texto: 'Salmo 23 en un día difícil.' }, yo.llave)).id;
await api('meGusta', { id: mia, reaccion: 'mehablo' }, ana.llave);
await api('comentar', { id: mia, texto: 'Gracias por esto.' }, caro.llave);

// Números de toda la comunidad hoy.
psql(`create table if not exists uso_diario (dia date not null, clave text not null, n int not null default 0, primary key (dia, clave))`);
psql(`insert into uso_diario (dia, clave, n) values ((now() at time zone 'America/Bogota')::date, 'funcion:leer-capitulo', 37) on conflict (dia, clave) do update set n = 37`);
for (const p of [ana, tomas, caro, yo]) psql(`insert into lecturas values ('${p.usuario.id}', 'jhn', 3, (now() at time zone 'America/Bogota')::date) on conflict do nothing`);
for (let i = 0; i < 9; i++) {
  const x = await cuenta(`Orante ${i}`);
  await api('meGusta', { id: pregunta, reaccion: 'ore' }, x.llave);
}

// Personas en el reto de Adviento (cuentas con una lectura reciente del plan).
psql(`create sequence if not exists datos_seq; create table if not exists datos (usuario_id uuid not null, almacen text not null, clave text not null, valor jsonb, t bigint not null, seq bigint not null default nextval('datos_seq'), primary key (usuario_id, almacen, clave))`);
for (const p of [ana, tomas, caro, yo, nuevo]) {
  psql(`insert into datos (usuario_id, almacen, clave, valor, t) values ('${p.usuario.id}', 'planes', 'adviento-2026', '{\"def\":\"adviento\"}', 1), ('${p.usuario.id}', 'planes', 'adviento-2026/d/3', to_jsonb(to_char(now(), 'YYYY-MM-DD')), 1) on conflict do nothing`);
}

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
const nuevoCtx = async (c, { tema = 'claro', desktop = false } = {}) => {
  const scheme = { colorScheme: tema === 'oscuro' ? 'dark' : 'light', locale: 'es-CO' };
  const ctx = await browser.newContext(desktop ? { viewport: { width: 1280, height: 860 }, ...scheme } : { ...devices['Pixel 7'], viewport: { width: 412, height: 915 }, ...scheme });
  const p = await ctx.newPage();
  await p.addInitScript((c) => {
    if (c) localStorage.setItem('cuenta', c);
    localStorage.setItem('deslizar-guia', '1');
    localStorage.setItem('bienvenida-vista', '1');
  }, c ? JSON.stringify(c) : null);
  return { ctx, p };
};
const pantallaHoy = async (p) => {
  await p.goto(`${BASE}/`);
  await p.getByTestId('hoy-en-zarza').waitFor({ timeout: 30_000 });
  await wait(4500);
};
const carrusel = async (p) => {
  await p.getByTestId('hoy-en-zarza').evaluate((el) => el.scrollIntoView({ block: 'center' }));
  // En el carrusel, la tarjeta de la comunidad a la vista (si está).
  if (await p.getByTestId('comunidad-hoy').count()) {
    await p.getByTestId('comunidad-hoy').evaluate((el) => {
      let s = el.parentElement;
      while (s && !(s.scrollWidth > s.clientWidth + 20 && getComputedStyle(s).overflowX !== 'visible')) s = s.parentElement;
      if (s) s.scrollLeft += el.getBoundingClientRect().left - s.getBoundingClientRect().left - 20;
    });
  }
  await p.getByTestId('hoy-en-zarza').evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await wait(900);
};
for (const tema of ['claro', 'oscuro']) {
  const quien = tema === 'claro' ? yo : nuevo;
  const { ctx, p } = await nuevoCtx(quien, { tema });
  await pantallaHoy(p);
  await p.getByTestId('comunidad-hoy').waitFor();
  await carrusel(p);
  await p.screenshot({ path: `${OUT}/${tema}-1-con-pregunta.png` });
  if (tema === 'claro') {
    await p.getByTestId('comunidad-hoy-input').fill('Isaías 43:2. Me acompañó en el hospital.');
    await p.getByTestId('comunidad-hoy-enviar').click();
    await wait(1500);
    await carrusel(p);
    await p.screenshot({ path: `${OUT}/${tema}-2-gracias.png` });
    await pantallaHoy(p);
    await carrusel(p);
    console.log('tras responder, tarjeta:', await p.getByTestId('comunidad-hoy').count());
    await p.screenshot({ path: `${OUT}/${tema}-3-ya-no-esta.png` });
  } else {
    await p.getByTestId('comunidad-hoy-ocultar').click();
    await wait(1200);
    await p.screenshot({ path: `${OUT}/${tema}-2-ocultada.png` });
    await pantallaHoy(p);
    console.log('tras la ✕, tarjeta:', await p.getByTestId('comunidad-hoy').count());
  }
  await ctx.close();
}
await browser.close();
