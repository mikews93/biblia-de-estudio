// Capturas de /cuidar → Uso (no es una prueba): node e2e/capturas-funciones-uso.mjs <carpeta>, con el servidor de
// pruebas corriendo (npx tsx e2e/support/server.ts). Primero alguien toca botones de verdad en Hoy y en el lector
// (el teléfono manda sus sumas) y se muestra lo que llegó; después se suman números de muestra de dos meses.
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

psql(`create table if not exists uso_diario (dia date not null, clave text not null, n int not null default 0, primary key (dia, clave))`);
psql(`delete from uso_diario`);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });

// 1) Toques de verdad: un versículo y sus botones, la barra del capítulo y el buscador.
{
  const ctx = await browser.newContext({ ...devices['Pixel 7'], locale: 'es-CO' });
  const p = await ctx.newPage();
  await p.addInitScript(() => {
    window.__medirSiempre = true;
  });
  await p.goto(`${BASE}/?bienvenida=1`);
  await p.getByRole('button', { name: 'Saltar la bienvenida' }).click({ timeout: 20_000 });
  await wait(1200);
  await p.getByRole('button', { name: /Seguir leyendo|Empieza aquí/ }).first().click();
  await wait(1500);
  await p.goto(`${BASE}/juan/3`);
  await p.getByText('Porque de tal manera amó Dios', { exact: false }).first().click();
  await wait(800);
  await p.getByRole('button', { name: 'Referencias' }).first().click();
  await wait(600);
  await p.keyboard.press('Escape');
  await wait(600);
  await p.getByRole('button', { name: /Más herramientas/ }).first().click().catch(() => {});
  await wait(600);
  await p.getByRole('button', { name: /referencias cruzadas del capítulo/ }).first().click().catch(() => {});
  await wait(1500);
  await p.goto(`${BASE}/buscar?q=${encodeURIComponent('el amor de Dios')}`);
  await wait(3000);
  await p.goto(`${BASE}/buscar`);
  await p.getByRole('searchbox').or(p.locator('input')).first().fill('Salmo 23');
  await p.keyboard.press('Enter');
  await wait(14_000);
  await ctx.close();
  console.log('Lo que mandó el teléfono:\n' + psql(`select clave || ' = ' || n from uso_diario order by clave`));
}

// 2) Números de muestra: 30 días y los 30 de antes (solo en la base de pruebas).
const muestra = {
  'funcion:libros': [55, 40], 'funcion:leer-capitulo': [131, 90], 'funcion:estudiar': [64, 51], 'funcion:planes': [26, 30],
  'funcion:podcast': [15, 22], 'funcion:escuchar-lectura': [33, 20], 'funcion:escuchar-dramatizado': [18, 4], 'funcion:taller': [27, 19],
  'funcion:sermones': [12, 9], 'funcion:palabras': [12, 6], 'funcion:comunidad': [28, 31], 'funcion:compartir-imagen': [9, 7],
  'funcion:devocional-abrir': [48, 0], 'funcion:devocional-terminar': [17, 0], 'funcion:preguntar': [21, 12], 'funcion:concordancia': [8, 3],
  'funcion:comparar': [6, 5], 'funcion:notas': [4, 3], 'funcion:sellos': [3, 5], 'funcion:despertador': [2, 1], 'funcion:mapa-mental': [1, 0],
  'toque:capitulo:estudiar': [41, 0], 'toque:capitulo:escuchar': [36, 0], 'toque:capitulo:lectura': [22, 0], 'toque:capitulo:dramatizado': [14, 0],
  'toque:capitulo:podcast': [11, 0], 'toque:capitulo:interlineal': [9, 0], 'toque:capitulo:mas': [7, 0], 'toque:capitulo:conexiones': [2, 0],
  'toque:versiculo:estudiar': [24, 0], 'toque:versiculo:resaltar': [19, 0], 'toque:versiculo:compartir': [12, 0], 'toque:versiculo:copiar': [11, 0],
  'toque:versiculo:referencias': [8, 0], 'toque:versiculo:versiones': [6, 0], 'toque:versiculo:original': [5, 0], 'toque:versiculo:nota': [3, 0],
  'toque:versiculo:comentario': [2, 0], 'toque:versiculo:varios': [2, 0],
  'toque:hoy:seguir-leyendo': [58, 0], 'toque:hoy:devocional': [44, 0], 'toque:hoy:buscar': [29, 0], 'toque:hoy:versiculo': [17, 0],
  'toque:hoy:acceso': [15, 0], 'toque:hoy:compartir': [6, 0], 'toque:hoy:para-ti': [4, 0], 'toque:hoy:plan': [9, 0],
  'toque:buscar:cita': [22, 0], 'toque:buscar:rapida': [19, 0], 'toque:buscar:pregunta': [14, 0], 'toque:buscar:resultado': [21, 0],
  'toque:buscar:ia': [3, 0], 'toque:buscar:sin-resultados': [5, 0], 'toque:buscar:voz': [2, 0],
  'toque:estudio:profundo': [52, 0], 'toque:estudio:devocional': [48, 0], 'toque:estudio:pregunta': [16, 0], 'toque:estudio:fuente': [7, 0],
  'toque:estudio:palabra': [4, 0],
  'toque:bienvenida:ver': [92, 0], 'toque:bienvenida:meta': [61, 0], 'toque:bienvenida:letra': [44, 0], 'toque:bienvenida:terminar': [39, 0],
  'toque:bienvenida:saltar': [41, 0],
  'pantalla:hoy': [138, 99], 'pantalla:lector': [124, 88], 'pantalla:libros': [55, 40], 'pantalla:buscar': [32, 25], 'pantalla:comunidades': [28, 31],
  'pantalla:taller': [28, 19], 'pantalla:planes': [26, 30], 'pantalla:podcast': [15, 22], 'pantalla:cuenta': [13, 10], 'pantalla:palabras': [12, 6],
};
const filas = Object.entries(muestra).flatMap(([c, [n, antes]]) => [
  `((now() at time zone 'America/Bogota')::date - 3, '${c}', ${n})`,
  ...(antes ? [`((now() at time zone 'America/Bogota')::date - 40, '${c}', ${antes})`] : []),
]);
psql(`insert into uso_diario (dia, clave, n) values ${filas.join(',')} on conflict (dia, clave) do update set n = uso_diario.n + excluded.n`);

// 3) /cuidar → Uso en el teléfono (claro y oscuro) y en el computador.
const sesion = await api('registrarse', { nombre: 'Cuidadora', correo: 'cuidadora@prueba.test', clave: 'clave-segura-1' }).catch(() =>
  api('entrar', { correo: 'cuidadora@prueba.test', clave: 'clave-segura-1' }),
);
async function capturas(prefijo, { desktop = false, tema = 'claro' } = {}) {
  const scheme = { colorScheme: tema === 'oscuro' ? 'dark' : 'light', locale: 'es-CO' };
  const ctx = await browser.newContext(desktop ? { viewport: { width: 1280, height: 860 }, ...scheme } : { ...devices['Pixel 7'], viewport: { width: 412, height: 915 }, ...scheme });
  const p = await ctx.newPage();
  await p.addInitScript((c) => localStorage.setItem('cuenta', c), JSON.stringify(sesion));
  await p.goto(`${BASE}/cuidar?tab=uso`);
  await p.getByTestId('cuidar-funciones').waitFor({ timeout: 30_000 });
  await wait(6000);
  const arriba = async (id, nombre) => {
    await p.getByTestId(id).evaluate((el) => el.scrollIntoView({ block: 'start' }));
    await p.evaluate(() => {
      const el = [...document.querySelectorAll('div')].find((d) => d.scrollHeight > d.clientHeight + 50 && getComputedStyle(d).overflowY !== 'visible');
      (el ?? document.scrollingElement).scrollBy(0, -70);
    });
    await wait(600);
    await p.screenshot({ path: `${OUT}/${prefijo}-${nombre}.png` });
  };
  await arriba('funciones-decidir', '1-decidir');
  await arriba('funciones-funciones', '2-funciones');
  await arriba('funciones-toque-versiculo', '3-versiculo');
  await arriba('funciones-toque-bienvenida', '4-bienvenida');
  await ctx.close();
}
await capturas('m', {});
await capturas('o', { tema: 'oscuro' });
await capturas('d', { desktop: true });
await browser.close();
