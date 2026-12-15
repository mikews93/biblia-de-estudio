// Capturas de «Retos de preguntas» (no es una prueba): node e2e/capturas-retos.mjs <carpeta>, con el servidor de
// pruebas corriendo (npx tsx e2e/support/server.ts) y CHROMIUM con la ruta del navegador. El reto del mensaje (portada,
// pregunta respondida, la abierta, el final con el muro), «Cómo va», las tarjetas de Hoy y Comunidad y el QR al
// terminar de presentar.
import { execSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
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

const pastor = await cuenta('Pastor Andrés Gómez');
const ana = await cuenta('Ana Restrepo');
const tomas = await cuenta('Tomás Gil');
const yo = await cuenta('Lucía Mesa');
const caro = await cuenta('Carolina Ruiz');
for (const amigo of [ana, tomas, caro]) {
  await api('pedirAmistad', { usuario: amigo.usuario.id }, yo.llave);
  await api('responderAmistad', { usuario: yo.usuario.id, aceptar: true }, amigo.llave);
}

const PREGUNTAS = [
  {
    texto: '¿Por qué Lucas dice que los de Berea eran «más nobles» que los de Tesalónica?',
    opciones: ['Eran de familias importantes', 'Recibieron la Palabra con ganas y la examinaban cada día', 'Le dieron dinero a Pablo', 'Expulsaron a los que causaban problemas'],
    correcta: 1,
    cita: 'Hechos 17:11',
    solucion: 'La nobleza de Berea no era de sangre: era su actitud ante la Palabra.',
  },
  {
    texto: '¿Cada cuánto escudriñaban las Escrituras?',
    opciones: ['Cada sábado', 'Una vez al mes', 'Cada día', 'Solo cuando Pablo predicaba'],
    correcta: 2,
    cita: 'Hechos 17:11',
  },
  {
    texto: '¿Qué buscaban al examinar las Escrituras?',
    opciones: ['Errores en Pablo', 'Si estas cosas eran así', 'Profecías del fin', 'Reglas nuevas'],
    correcta: 1,
    cita: 'Hechos 17:11',
  },
  {
    texto: '¿Qué pasó con muchos de ellos?',
    opciones: ['Se fueron', 'Creyeron, y también mujeres griegas de distinción', 'Persiguieron a Pablo', 'Pidieron una señal'],
    correcta: 1,
    cita: 'Hechos 17:12',
  },
  {
    texto: '¿Quiénes llegaron desde Tesalónica a alborotar?',
    opciones: ['Los judíos de Tesalónica', 'Los romanos', 'Los filósofos de Atenas', 'Los discípulos de Juan'],
    correcta: 0,
    cita: 'Hechos 17:13',
  },
];
const { codigo } = await api(
  'retoCrear',
  {
    tipo: 'mensaje',
    titulo: 'Los nobles de Berea',
    pasaje: 'Hechos 17:10-15',
    preguntas: PREGUNTAS,
    abierta: '¿Qué vas a hacer esta semana con este mensaje?',
    tarea: 'Lee Hechos 17 cada mañana y anota una cosa que examinaste.',
    dias: 7,
  },
  pastor.llave,
);
psql(`update retos set de = 'Iglesia Vida Nueva' where codigo = '${codigo}'`);

// Gente que ya lo hizo: Ana y Tomás (amigos de Lucía) y cinco teléfonos sin cuenta.
const ABIERTAS = [
  'Voy a leer Hechos 17 con mi hija antes del colegio.',
  'Leer antes de abrir el celular, aunque sea un versículo.',
  'Preguntarme cada día: ¿esto es así según la Palabra?',
  'Llevar la Biblia al trabajo y leer en el almuerzo.',
];
const quienes = [
  { llave: ana.llave, el: [1, 2, 1, 1, 0], abierta: ABIERTAS[0] },
  { llave: tomas.llave, el: [1, 2, 1, 3, 0], abierta: ABIERTAS[1] },
  ...[
    [1, 2, 1, 1, 1],
    [0, 2, 1, 1, 0],
    [1, 0, 1, 1, 0],
    [1, 2, 3, 1, 2],
    [2, 2, 1, 1, 0],
  ].map((el, i) => ({ participante: randomUUID(), el, abierta: ABIERTAS[i + 2] })),
];
for (const q of quienes) {
  const quien = q.participante ? { participante: q.participante } : {};
  for (const [i, opcion] of q.el.entries()) await api('retoResponder', { codigo, pregunta: i, opcion, ...quien }, q.llave);
  if (q.abierta) await api('retoAbierta', { codigo, texto: q.abierta, anonima: !q.llave, ...quien }, q.llave);
  await api('retoSumarse', { codigo, ...quien }, q.llave);
}

// El reto de la semana de Zarza: el repaso del capítulo, como si la IA ya lo hubiera preparado.
const { pendiente } = await api('retosParaMi', { participante: randomUUID() });
if (pendiente) {
  const repaso = [1, 2, 3, 4, 5]
    .map((n) => `P: Pregunta ${n} del capítulo de la semana\nA) Uno\nB) Dos\nC) Tres\nD) Cuatro\nR: B\nV: ${pendiente.libro} ${pendiente.capitulo}:${n}`)
    .join('\n\n');
  psql(`create table if not exists herramientas_ia (herramienta text not null, libro text not null, capitulo int not null, texto text not null, fuentes jsonb not null, modelo text, creado timestamptz not null default now(), primary key (herramienta, libro, capitulo))`);
  psql(`insert into herramientas_ia (herramienta, libro, capitulo, texto, fuentes) values ('repaso', '${pendiente.libro}', ${pendiente.capitulo}, '${repaso.replace(/'/g, "''")}', '[]') on conflict do nothing`);
}
const { retos } = await api('retosParaMi', {}, ana.llave);
const semana = retos.find((x) => x.tipo === 'semana');
if (semana) {
  // Ana (amiga de Lucía) ya hizo el de la semana.
  for (let i = 0; i < semana.preguntas - 1; i++) await api('retoResponder', { codigo: semana.codigo, pregunta: i, opcion: 1 }, ana.llave);
}
// Lucía es de la iglesia: el reto del mensaje le sale por su grupo.
const grupo = await api('crearGrupo', { nombre: 'Jóvenes Vida Nueva', tipo: 'celula' }, pastor.llave);
const codigoGrupo = psql(`select codigo from grupos where id = '${grupo.id}'`);
await api('unirse', { codigo: codigoGrupo }, yo.llave);
psql(`update retos set grupos = array['${grupo.id}'::uuid] where codigo = '${codigo}'`);

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
const nuevoCtx = async (c, { tema = 'claro', desktop = false, taller } = {}) => {
  const scheme = { colorScheme: tema === 'oscuro' ? 'dark' : 'light', locale: 'es-CO' };
  const ctx = await browser.newContext(desktop ? { viewport: { width: 1280, height: 860 }, ...scheme } : { ...devices['Pixel 7'], viewport: { width: 412, height: 915 }, ...scheme });
  const p = await ctx.newPage();
  await p.addInitScript(
    ([c, t]) => {
      if (c) localStorage.setItem('cuenta', c);
      if (t) localStorage.setItem('taller', t);
      localStorage.setItem('deslizar-guia', '1');
      localStorage.setItem('bienvenida-vista', '1');
    },
    [c ? JSON.stringify(c) : null, taller ? JSON.stringify(taller) : null],
  );
  return { ctx, p };
};
const shot = async (p, nombre) => {
  // El aviso «Tu progreso quedó guardado» se va solo: que no tape la captura.
  await p.getByText('Tu progreso quedó guardado en tu cuenta').waitFor({ state: 'hidden', timeout: 8000 }).catch(() => {});
  return p.screenshot({ path: `${OUT}/${nombre}.jpg`, type: 'jpeg', quality: 82 });
};
const alCentro = async (p, id, subir = -24) => {
  await p.getByTestId(id).first().evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await p.evaluate((subir) => {
    const el = [...document.querySelectorAll('div')].find((d) => d.scrollHeight > d.clientHeight + 50 && getComputedStyle(d).overflowY !== 'visible');
    (el ?? document.scrollingElement).scrollBy(0, subir);
  }, subir);
  await wait(600);
};
const alFinal = async (p) => {
  await p.evaluate(() => {
    for (const d of document.querySelectorAll('div')) if (d.scrollHeight > d.clientHeight + 50 && getComputedStyle(d).overflowY !== 'visible') d.scrollTop = d.scrollHeight;
  });
  await wait(600);
};

// Ana le pasó el reto a Lucía con su enlace (?por=): la portada dice quién la retó.
const codigoAna = (await api('retoVer', { codigo }, ana.llave)).reto.miCodigo;
for (const tema of ['claro', 'oscuro']) {
  // Lucía empieza de cero en cada tema. Dos amigos y tres personas más lo hicieron porque ella se lo pasó.
  psql(`delete from reto_respuestas where reto = '${codigo}' and usuario_id = '${yo.usuario.id}'`);
  psql(`update reto_respuestas set invitado_por = '${yo.usuario.id}' where reto = '${codigo}' and terminado is not null and (usuario_id is null or usuario_id in ('${tomas.usuario.id}', '${caro.usuario.id}'))`);
  const { ctx, p } = await nuevoCtx(yo, { tema });
  p.on('pageerror', (e) => console.log('error:', e.message));
  await p.goto(`${BASE}/r/${codigo}?por=${codigoAna}`);
  await p.getByTestId('reto-empezar').waitFor({ timeout: 30_000 }).catch(async (e) => {
    console.log(p.url(), (await p.locator('body').innerText()).slice(0, 800));
    throw e;
  });
  await wait(1500);
  await shot(p, `1-portada-${tema}`);
  await p.getByTestId('reto-empezar').click();
  await p.getByTestId('reto-opcion-1').waitFor();
  await wait(500);
  if (tema === 'claro') await shot(p, '2-pregunta');
  await p.getByTestId('reto-opcion-1').click();
  await p.getByTestId('reto-mensaje').waitFor();
  await wait(900);
  await shot(p, `3-respuesta-${tema}`);
  for (const op of [2, 1, 1, 0]) {
    await p.getByTestId('reto-siguiente').click();
    await p.getByTestId(`reto-opcion-${op}`).waitFor();
    await wait(300);
    await p.getByTestId(`reto-opcion-${op}`).click();
    await p.getByTestId('reto-mensaje').waitFor();
    await wait(300);
  }
  await p.getByTestId('reto-siguiente').click();
  // De memoria: completar el versículo.
  await p.getByTestId('reto-palabra').waitFor({ timeout: 15_000 });
  await wait(400);
  if (tema === 'claro') await shot(p, '4a-versiculo');
  await p.getByTestId('reto-palabra').fill('tesalonica');
  await p.getByTestId('reto-revisar').click();
  await p.getByTestId('reto-palabra-resultado').waitFor();
  await wait(500);
  await shot(p, `4b-versiculo-${tema}`);
  await p.getByTestId('reto-seguir').click();
  await p.getByTestId('reto-abierta').waitFor();
  await p.getByTestId('reto-abierta').fill('Leer Hechos 17 con mi esposo en la noche.');
  await wait(400);
  if (tema === 'claro') await shot(p, '4-abierta');
  await p.getByTestId('reto-enviar').click();
  await p.getByTestId('reto-final').waitFor();
  await wait(2500);
  await shot(p, `5-final-${tema}`);
  await p.getByTestId('reto-sumarme').click();
  await p.getByTestId('reto-momento').waitFor();
  await p.getByText('En la mañana', { exact: true }).click();
  await wait(1200);
  await alCentro(p, 'reto-tarea', -20);
  await shot(p, `5b-tarea-momento-${tema}`);
  await alCentro(p, 'reto-retar', -200);
  await shot(p, `5c-retar-${tema}`);
  if (tema === 'claro') {
    await p.getByTestId('reto-amigo').click();
    await p.getByText('Invitar', { exact: true }).first().waitFor({ timeout: 15_000 });
    await p.getByRole('button', { name: /Invitar a Ana/ }).click();
    await p.getByRole('button', { name: /Invitar a Carolina/ }).click();
    await p.getByText('Invitado', { exact: true }).waitFor();
    await p.getByText('Ya lo hizo', { exact: true }).waitFor();
    await wait(500);
    await shot(p, '5d-elegir-amigo');
    await p.getByText('Cerrar', { exact: true }).click();
  }
  await alCentro(p, 'reto-muro', -120);
  await shot(p, `6-muro-${tema}`);
  await ctx.close();
}

// El repaso de mitad de semana (desde el aviso), en los dos temas.
for (const tema of ['claro', 'oscuro']) {
  const { ctx, p } = await nuevoCtx(yo, { tema });
  await p.goto(`${BASE}/reto/${codigo}?repaso=1`);
  await p.getByTestId('reto-repaso-opcion-1').waitFor({ timeout: 30_000 });
  await wait(800);
  if (tema === 'claro') await shot(p, '6a-repaso');
  await p.getByTestId('reto-repaso-opcion-1').click();
  await p.getByTestId('reto-repaso-siguiente').waitFor();
  await wait(600);
  await shot(p, `6b-repaso-${tema}`);
  await ctx.close();
}

// Hoy y Comunidad con los retos (Lucía ya hizo el del mensaje; el de la semana le falta).
for (const tema of ['claro', 'oscuro']) {
  let { ctx, p } = await nuevoCtx(yo, { tema });
  await p.goto(`${BASE}/`);
  await p.getByTestId('retos-hoy').waitFor({ timeout: 30_000 });
  await wait(3000);
  await alCentro(p, 'retos-hoy', -140);
  await shot(p, `7-hoy-${tema}`);
  await ctx.close();
  ({ ctx, p } = await nuevoCtx(yo, { tema }));
  await p.goto(`${BASE}/comunidades`);
  await p.getByTestId('retos-comunidad').waitFor({ timeout: 30_000 });
  await wait(3000);
  await alCentro(p, 'retos-comunidad', -160);
  await shot(p, `8-comunidad-${tema}`);
  await ctx.close();
}

// «Cómo va», para el pastor.
for (const tema of ['claro', 'oscuro']) {
  const { ctx, p } = await nuevoCtx(pastor, { tema });
  await p.goto(`${BASE}/reto/${codigo}/como-va`);
  await p.getByText('La que más costó').waitFor({ timeout: 30_000 });
  await wait(1200);
  await shot(p, `9-como-va-${tema}`);
  if (tema === 'claro') {
    await alFinal(p);
    await shot(p, '9b-como-va-abajo');
  }
  await ctx.close();
}

// En el computador: la portada y la respuesta.
{
  const { ctx, p } = await nuevoCtx(null, { desktop: true });
  await p.goto(`${BASE}/r/${codigo}`);
  await p.getByTestId('reto-empezar').waitFor({ timeout: 30_000 });
  await wait(1500);
  await shot(p, '10-computador-portada');
  await p.getByTestId('reto-empezar').click();
  await p.getByTestId('reto-opcion-0').click();
  await p.getByTestId('reto-mensaje').waitFor();
  await wait(900);
  await shot(p, '11-computador-respuesta');
  await ctx.close();
}

// El Taller: la tarjeta del reto y el QR al terminar de presentar.
const s = (id, titulo, texto, minutos) => ({ id, titulo, ayuda: '', texto, minutos });
const mensaje = {
  id: 'berea',
  tipo: 'sermon',
  titulo: 'Los nobles de Berea',
  pasaje: { book: 'act', chapter: 17, from: 10, to: 15 },
  plantilla: 'expositiva',
  observacion: '',
  tema: 'Los de Berea',
  complemento: '',
  necesidad: '',
  gracia: '',
  secciones: [
    s('i', 'Introducción', 'Pablo y Silas llegan de noche a Berea (Hechos 17:10).', 5),
    s('p1', 'Recibieron la Palabra', 'Recibieron la palabra con toda solicitud (Hechos 17:11).', 10),
    s('c', 'Conclusión', 'Sean como los bereanos: escudriñen cada día.', 8),
  ],
  revision: [],
  seguimiento: '',
  minutos: 25,
  creado: '2026-12-01T10:00:00.000Z',
  actualizado: '2026-12-14T18:00:00.000Z',
  anuncios: 'Ayuno congregacional el miércoles a las 6 a. m.',
  reto: codigo,
};
for (const tema of ['claro', 'oscuro']) {
  const { ctx, p } = await nuevoCtx(pastor, { tema, taller: [mensaje] });
  await p.goto(`${BASE}/taller/berea/presentar`);
  await p.getByText('Siguiente', { exact: true }).waitFor({ timeout: 30_000 });
  for (let i = 0; i < 3; i++) {
    await p.getByText('Siguiente', { exact: true }).click();
    await wait(300);
  }
  await p.getByText('Anuncios', { exact: true }).last().click();
  await wait(1200);
  await alFinal(p);
  await shot(p, `12-presentar-qr-${tema}`);
  await ctx.close();
}
{
  const { ctx, p } = await nuevoCtx(pastor, { taller: [mensaje] });
  await p.goto(`${BASE}/taller/berea?paso=compartir`);
  await p.getByText('Reto de preguntas').first().waitFor({ timeout: 30_000 });
  await wait(1200);
  await p.getByText('Reto de preguntas').first().evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await wait(600);
  await shot(p, '13-taller-tarjeta');
  await ctx.close();
}
await browser.close();
console.log('listo', codigo);
