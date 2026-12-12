// Capturas de «Compartir un estudio con enlace» (no es una prueba): node e2e/capturas-compartir-estudio.mjs <carpeta>
// Con el servidor de pruebas corriendo (npx tsx e2e/support/server.ts). Las respuestas de /api/estudiar se simulan en
// el navegador, firmadas con el secreto de pruebas (como las firma api/_firma.ts), así el servidor acepta compartirlas.
import { chromium, devices } from '@playwright/test';
import { createHmac } from 'node:crypto';

const BASE = 'http://localhost:8081';
const OUT = process.argv[2];
const SECRETO = process.env.AUTH_SECRET ?? 'secreto-de-prueba-para-auth-js';

const firmar = (texto, fuentes) =>
  createHmac('sha256', SECRETO)
    .update(`zarza-respuesta\u0000${texto.trim()}\u0000${JSON.stringify(fuentes.map((s) => [s.n, s.label ?? '', s.ref ?? '', s.url ?? '', s.nota ?? '']))}`)
    .digest('base64url')
    .slice(0, 32);

/** Una respuesta como la manda el servidor: fuentes, texto y «done» con su firma. */
function respuesta(fuentes, text) {
  return [...fuentes.map((f) => ({ type: 'source', ...f })), { type: 'text', text }, { type: 'done', firma: firmar(text, fuentes) }];
}

const ESTUDIO = respuesta(
  [
    { n: 1, label: 'Juan 3:16', ref: 'jhn.3.16' },
    { n: 2, label: 'Griego de Juan 3:16', ref: 'jhn.3.16' },
    { n: 3, label: 'Romanos 5:8', ref: 'rom.5.8' },
    { n: 4, label: 'Matthew Henry, Juan 3', ref: 'jhn.3.16' },
  ],
  '## Panorama\n\nJesús conversa de noche con Nicodemo, un maestro de Israel. El versículo 16 resume la conversación: el origen de todo es el amor de Dios por el mundo.⟦1⟧\n\nNicodemo había venido a preguntar por señales; Jesús le habla de nacer de nuevo y de mirar al Hijo levantado, como Israel miró la serpiente en el desierto.\n\n## Palabras del griego\n\n- **ēgapēsen** («amó») está en aoristo: un amor que se mostró en un hecho concreto, el envío del Hijo.⟦2⟧\n- **monogenēs** («unigénito») habla de un Hijo único, sin otro igual.⟦2⟧\n- **kosmos** («mundo») no es solo la creación: es la humanidad que le da la espalda.\n- **pisteuōn** («el que cree») está en presente: una confianza que sigue.\n\n## Interpreta\n\nEl amor de Dios no espera a que el mundo sea amable. Matthew Henry lo resume así: el regalo es tan grande como el amor que lo da.⟦4⟧\n\n## Pasajes relacionados\n\n- Pablo dice lo mismo desde otro ángulo: Dios mostró su amor cuando aún éramos pecadores.⟦3⟧\n\n## Para aplicar\n\n- ¿Dónde te cuesta creer que Dios te ama sin condiciones?\n- Lee Romanos 5:8 en voz alta hoy.',
);

const SEGUIMIENTO = respuesta(
  [
    { n: 1, label: 'Juan 3:3-5', ref: 'jhn.3.3' },
    { n: 2, label: 'Ezequiel 36:26', ref: 'ezk.36.26' },
  ],
  '## Nacer de nuevo\n\nJesús usa una palabra que puede significar «de nuevo» y «de arriba»: es una vida que Dios da, no un esfuerzo propio.⟦1⟧ Nicodemo, que conocía a Ezequiel, debía recordar la promesa de un corazón nuevo y un espíritu nuevo.⟦2⟧\n\nNo se trata de mejorar la vida vieja, sino de recibir otra.',
);

const PREGUNTA = respuesta(
  [
    { n: 1, label: 'Filipenses 4:6-7', ref: 'php.4.6' },
    { n: 2, label: '1 Pedro 5:7', ref: '1pe.5.7' },
    { n: 3, label: 'Mateo 6:34', ref: 'mat.6.34' },
    { n: 4, label: 'Spurgeon, sermón sobre 1 Pedro 5:7', ref: '1pe.5.7' },
  ],
  '## En corto\n\nLa Biblia no dice que sentir ansiedad sea pecado. Invita a llevarla a Dios en oración, con gratitud, y promete una paz que cuida el corazón.⟦1⟧\n\n⟪Filipenses 4:6-7⟫\n\n## Lo que dice la Biblia\n\nPedro dice que podemos echar sobre Dios toda ansiedad, porque Él cuida de nosotros.⟦2⟧ Jesús enseña a vivir un día a la vez: cada día tiene su propio afán.⟦3⟧\n\nLos salmos están llenos de personas angustiadas que hablan con Dios con honestidad.\n\n## Cómo lo han entendido\n\nSpurgeon decía que el creyente no carga sus preocupaciones solo: las pone en manos de Quien sí puede llevarlas.⟦4⟧\n\n## Para pensar\n\n- ¿Qué te preocupa hoy que todavía no le has dicho a Dios?\n- ¿Con quién podrías hablarlo esta semana?\n\nSigue: ¿La ansiedad es falta de fe? | ¿Qué salmos leer cuando estoy ansioso?',
);

const cuenta = await (
  await fetch(`${BASE}/api/comunidades`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ accion: 'registrarse', nombre: 'Mike Blanco', correo: `compartir-${Date.now()}@prueba.test`, clave: 'clave-segura-1' }),
  })
).json();

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
async function page({ desktop = false, theme, conCuenta = true } = {}) {
  const scheme = { colorScheme: theme === 'oscuro' ? 'dark' : 'light', locale: 'es-CO' };
  const ctx = await browser.newContext(
    desktop ? { viewport: { width: 1280, height: 860 }, ...scheme } : { ...devices['Pixel 7'], viewport: { width: 412, height: 915 }, ...scheme },
  );
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
  const p = await ctx.newPage();
  await p.addInitScript(
    ([cu, estudio, seguimiento, pregunta]) => {
      if (cu) localStorage.setItem('cuenta', cu);
      localStorage.setItem('ajustes', JSON.stringify({ enfoque: 'profundo', version: 'rv1909' }));
      localStorage.setItem('bienvenida', JSON.stringify({ hecha: true }));
      const real = window.fetch;
      window.fetch = (url, init) => {
        if (!String(url).endsWith('/api/estudiar')) return real(url, init);
        const body = JSON.parse(init.body);
        const enc = new TextEncoder();
        const eventos = body.pregunta ? pregunta : body.messages.length ? seguimiento : estudio;
        const stream = new ReadableStream({
          start(c) {
            eventos.forEach((e) => c.enqueue(enc.encode(JSON.stringify(e) + '\n')));
            c.close();
          },
        });
        return Promise.resolve(new Response(stream, { headers: { 'Content-Type': 'application/x-ndjson' } }));
      };
    },
    [conCuenta ? JSON.stringify(cuenta) : '', ESTUDIO, SEGUIMIENTO, PREGUNTA],
  );
  return p;
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = async (p, name, espera = 700) => {
  await wait(espera);
  await p.screenshot({ path: `${OUT}/${name}.png` });
};

async function serie(prefijo, opts) {
  // 1. El estudio profundo con una pregunta propia, y la hoja de compartir.
  const p = await page(opts);
  await p.goto(`${BASE}/juan/3/16`);
  await p.getByRole('button', { name: 'Estudiar', exact: true }).first().click();
  await p.getByText('Panorama').first().waitFor();
  await p.getByPlaceholder(/Pregunta sobre/).fill('¿Qué significa nacer de nuevo?');
  await p.getByRole('button', { name: 'Enviar pregunta' }).click();
  await p.getByText('No se trata de mejorar la vida vieja').first().waitFor();
  await shot(p, `${prefijo}-0-estudio`);
  await p.getByRole('button', { name: 'Compartir o guardar este estudio' }).click();
  await p.getByTestId('crear-enlace').waitFor();
  await shot(p, `${prefijo}-1-hoja`);
  await p.getByTestId('crear-enlace').click();
  await p.getByTestId('enlace-estudio').waitFor();
  const enlace = (await p.getByTestId('enlace-estudio').innerText()).split('\n')[0].trim();
  await shot(p, `${prefijo}-2-enlace`);
  await p.getByTestId('guardar-estudio').click();
  await p.getByText('Guardado en Mis estudios').waitFor();
  await shot(p, `${prefijo}-3-guardado`, 400);

  // 2. Quien recibe el enlace, sin cuenta.
  const id = enlace.split('/e/')[1];
  const q = await page({ ...opts, conCuenta: false });
  await q.goto(`${BASE}/e/${id}`);
  await q.getByText('Leer el pasaje').waitFor();
  await shot(q, `${prefijo}-4-recibido`, 1200);
  await q.getByText('Nacer de nuevo').first().scrollIntoViewIfNeeded();
  await shot(q, `${prefijo}-5-recibido-pregunta`);
  await q.getByText('Estudia la Biblia a fondo').scrollIntoViewIfNeeded();
  await shot(q, `${prefijo}-6-recibido-final`);
  await q.getByTestId('guardar-compartido').scrollIntoViewIfNeeded();
  await q.getByTestId('guardar-compartido').click();
  await q.goto(`${BASE}/guardados`);
  await q.getByText('Mis estudios guardados').first().waitFor();
  await shot(q, `${prefijo}-7-guardados`);

  // 3. Pregúntale a la Biblia.
  const r = await page(opts);
  await r.goto(`${BASE}/preguntar?q=${encodeURIComponent('¿Qué dice la Biblia sobre la ansiedad?')}`);
  await r.getByTestId('compartir-pregunta').waitFor();
  await r.getByTestId('compartir-pregunta').scrollIntoViewIfNeeded();
  await shot(r, `${prefijo}-8-pregunta`);
  await r.getByTestId('compartir-pregunta').click();
  await r.getByTestId('forma-completo').click();
  await shot(r, `${prefijo}-9-pregunta-hoja`);
  await r.getByTestId('crear-enlace').click();
  await r.getByTestId('enlace-estudio').waitFor();
  const enlace2 = (await r.getByTestId('enlace-estudio').innerText()).split('\n')[0].trim();
  await r.goto(`${BASE}/e/${enlace2.split('/e/')[1]}`);
  await r.getByText('¿Tienes otra pregunta?').waitFor();
  await shot(r, `${prefijo}-10-pregunta-recibida`, 1200);
  await Promise.all([p.context().close(), q.context().close(), r.context().close()]);
  return [id, enlace2.split('/e/')[1]];
}

const ids = [];
ids.push(...(await serie('m', {})));
ids.push(...(await serie('o', { theme: 'oscuro' })));
ids.push(...(await serie('d', { desktop: true })));
console.log(JSON.stringify(ids));
await browser.close();
