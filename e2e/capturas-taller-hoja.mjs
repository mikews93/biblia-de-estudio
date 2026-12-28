// Capturas del Taller nuevo (no es una prueba): el inicio estilo Word, la hoja libre, Traer, Pregunta con la IA,
// el bosquejo y el computador en tres columnas.
// node e2e/capturas-taller-hoja.mjs <carpeta>, con el servidor de pruebas corriendo (npx tsx e2e/support/server.ts).
import { chromium, devices } from '@playwright/test';

const BASE = 'http://localhost:8081';
const OUT = process.argv[2];
const ahora = Date.now();
const h = 3600_000;
const iso = (t) => new Date(t).toISOString();

const seccion = (id, titulo, texto, minutos = 8) => ({ id, titulo, ayuda: '', texto, minutos });
const mensaje = (id, extra) => ({
  id,
  tipo: 'sermon',
  plantilla: 'expositivo',
  pasaje: null,
  titulo: '',
  observacion: '',
  tema: '',
  complemento: '',
  necesidad: '',
  gracia: '',
  secciones: [],
  revision: [],
  seguimiento: '',
  minutos: 30,
  creado: iso(ahora - 50 * h),
  actualizado: iso(ahora - 2 * 60_000),
  ...extra,
});
const MENSAJES = [
  mensaje('padre', {
    pasaje: { book: 'luk', chapter: 15, from: 11, to: 32 },
    titulo: 'El Padre que corre',
    observacion: 'Contar la historia de Andrés, con su permiso',
    secciones: [
      seccion('i', 'Introducción', 'Todos sabemos lo que es querer volver a casa y no saber si nos van a recibir.', 4),
      seccion(
        'p1',
        'Nos fuimos lejos',
        'El hijo menor pide la herencia en vida. En esa cultura era como decirle al padre: para mí ya estás muerto.\n\n«Y no muchos días después, juntándolo todo el hijo menor, partió lejos á una provincia apartada» (Lucas 15:13)',
      ),
      seccion(
        'p2',
        'El Padre corre',
        'Un hombre mayor no corría en público. Este padre sí: sale a buscarlo antes de que el hijo diga una palabra.\n\n«Y como aun estuviese lejos, viólo su padre, y fué movido á misericordia, y corrió, y echóse sobre su cuello, y besóle» (Lucas 15:20)\n\n[Aquí, pausa. Dejar que pese.]',
      ),
      seccion('p3', 'La fiesta y el hermano mayor', 'La historia no termina en el abrazo: termina con una puerta abierta para el que se quedó afuera.'),
    ],
  }),
  mensaje('fe', {
    tipo: 'reflexion',
    plantilla: 'devocional',
    pasaje: { book: 'heb', chapter: 11, from: 1, to: 1 },
    titulo: 'La fe que espera',
    secciones: [seccion('t', 'El mensaje', 'Esperar no es quedarse quieto. Es seguir caminando con la luz que ya tenemos.', 5)],
    actualizado: iso(ahora - 26 * h),
  }),
  mensaje('nico', {
    tipo: 'encuentro',
    plantilla: 'dbs',
    pasaje: { book: 'jhn', chapter: 3, from: 1, to: 16 },
    titulo: 'Nicodemo de noche',
    secciones: [
      seccion('c', 'Conectar', '', 10),
      { ...seccion('t', 'El texto', 'Leemos despacio y cada uno dice qué le llamó la atención.', 15), paraGrupo: '¿Qué te dice que viniera de noche?' },
    ],
    actualizado: iso(ahora - 3 * 24 * h),
  }),
  mensaje('gracia', {
    pasaje: { book: '2co', chapter: 12, from: 9, to: 9 },
    titulo: 'Gracia para hoy',
    secciones: [seccion('t', 'Mi gracia te basta', 'La debilidad no es el final de la historia: es donde Dios trabaja.', 25)],
    terminado: new Date(ahora - 9 * 24 * h).toISOString(),
    actualizado: iso(ahora - 9 * 24 * h),
  }),
];

// Una cuenta por contexto: la cuenta sincroniza los ajustes, y con una sola el tema de un contexto pasaría al otro.
async function cuentaNueva() {
  const res = await fetch(`${BASE}/api/comunidades`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ accion: 'registrarse', nombre: 'Mike', correo: `capturas-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@prueba.test`, clave: 'clave-segura-1' }),
  });
  return res.json();
}

const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
async function contexto(tema, opciones) {
  const cuenta = await cuentaNueva();
  const ctx = await browser.newContext({ ...opciones, locale: 'es-CO' });
  await ctx.addInitScript(
    ([tema, mensajes, cuenta]) => {
      if (!localStorage.getItem('taller')) localStorage.setItem('taller', mensajes);
      localStorage.setItem('cuenta', cuenta);
      localStorage.setItem('comunidad-muro-primero', '1');
      const s = JSON.parse(localStorage.getItem('ajustes') || '{}');
      localStorage.setItem('ajustes', JSON.stringify({ ...s, theme: tema }));
    },
    [tema, JSON.stringify(MENSAJES), JSON.stringify(cuenta)],
  );
  return ctx;
}
const quieto = (p, ms = 900) => p.waitForTimeout(ms);
const visible = (p, t) => p.getByText(t).filter({ visible: true }).first();

for (const tema of ['claro', 'oscuro']) {
  const ctx = await contexto(tema, devices['Pixel 7']);
  const p = await ctx.newPage();
  await p.goto(`${BASE}/taller`);
  await visible(p, 'RECIENTES').waitFor();
  await p.reload();
  await visible(p, 'RECIENTES').waitFor();
  await quieto(p, 2500);
  await p.screenshot({ path: `${OUT}/1-inicio-${tema}.png` });

  await p.goto(`${BASE}/taller/padre`);
  await p.getByLabel('Título del mensaje').waitFor();
  await quieto(p, 1500);
  await p.screenshot({ path: `${OUT}/2-hoja-${tema}.png` });

  if (tema === 'claro') {
    await p.getByTestId('hoja-traer').click();
    await visible(p, 'Traer a la hoja').waitFor();
    await quieto(p);
    await p.screenshot({ path: `${OUT}/3-traer-${tema}.png` });
    await p.keyboard.press('Escape');
    await p.goto(`${BASE}/taller/padre`);
    await p.getByLabel('Título del mensaje').waitFor();
  }

  await p.getByTestId('hoja-pregunta').click();
  const caja = p.getByPlaceholder('Pregunta sobre el pasaje o tu mensaje').filter({ visible: true });
  await caja.fill('¿Por qué es tan fuerte que el padre corra?');
  await caja.press('Enter');
  await visible(p, /Respuesta simulada de la hoja/).waitFor();
  await quieto(p, 1200);
  await p.screenshot({ path: `${OUT}/4-pregunta-${tema}.png` });

  await p.goto(`${BASE}/taller/padre/bosquejo`);
  await visible(p, 'El Padre corre').waitFor();
  await quieto(p, 1200);
  await p.screenshot({ path: `${OUT}/5-bosquejo-${tema}.png` });
  await ctx.close();
}

const ctx = await contexto('claro', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
await p.goto(`${BASE}/taller/padre`);
await p.getByLabel('Título del mensaje').waitFor();
const caja = p.getByPlaceholder('Pregunta sobre el pasaje o tu mensaje').filter({ visible: true });
await caja.fill('¿Por qué es tan fuerte que el padre corra?');
await caja.press('Enter');
await visible(p, /Respuesta simulada de la hoja/).waitFor();
await quieto(p, 1500);
await p.screenshot({ path: `${OUT}/6-computador.png` });
await p.goto(`${BASE}/taller`);
await visible(p, 'RECIENTES').waitFor();
await quieto(p, 2000);
await p.screenshot({ path: `${OUT}/7-inicio-computador.png` });
await ctx.close();
await browser.close();
