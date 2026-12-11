// Capturas de las fuentes que llevan a su lugar exacto dentro de Zarza (no es una prueba):
// node e2e/capturas-fuentes-exactas.mjs <carpeta>, con el servidor de pruebas corriendo (npx tsx e2e/support/server.ts).
// La respuesta de la IA, el comentario y la sección de la obra se sustituyen aquí mismo.
import { chromium, devices } from '@playwright/test';

const BASE = 'http://localhost:8081';
const OUT = process.argv[2];

const FUENTES = [
  { n: 1, label: 'Juan 3:16', ref: 'jhn.3.16' },
  { n: 2, label: 'Matthew Henry, Juan 3:14-18', ref: 'jhn.3.14', nota: 'Comentario de toda la Biblia · Matthew Henry · 1706-1721' },
  { n: 3, label: 'Diccionario bíblico Tyndale, «Amor»', url: '/diccionario/635420', nota: 'Tyndale Open Bible Dictionary · 2023' },
  { n: 4, label: 'Hodge, Teología sistemática, II, The Love of God', url: '/lectura/hodge/120', nota: 'Charles Hodge · 1872 · presbiteriana (Princeton) · dominio público' },
  { n: 5, label: 'Léxico UBS, ἀγαπάω', url: '/concordancia/G0025', nota: 'Sociedades Bíblicas Unidas · 2023 · CC BY-SA 4.0' },
  { n: 6, label: 'Spurgeon, «Dios amó al mundo» (sermón)', url: '/sermones/spurgeon-1000' },
];
const TEXTO = [
  '## El amor que da',
  'Juan dice que Dios «de tal manera amó al mundo» ⟦1⟧. Un comentario clásico nota que la serpiente de bronce apuntaba a la cruz ⟦2⟧.',
  'El amor bíblico no es solo un sentimiento: busca el bien del otro aun a costa propia ⟦3⟧ ⟦5⟧. La teología reformada lo llama amor de benevolencia ⟦4⟧, y un predicador lo resumió así ⟦6⟧.',
].join('\n\n');

const ndjson = (lines) => lines.map((e) => JSON.stringify(e)).join('\n') + '\n';
const RESPUESTA = ndjson([{ type: 'text', text: TEXTO }, ...FUENTES.map((s) => ({ type: 'source', ...s })), { type: 'done' }]);

const COMENTARIO = {
  secciones: [{ desde: 14, hasta: 18, partes: 1 }],
  seccion: {
    desde: 14,
    hasta: 18,
    partes: 1,
    traducidas: [
      {
        parte: 0,
        estado: 'revisado',
        texto:
          'Así como Moisés levantó la serpiente en el desierto, así es necesario que el Hijo del Hombre sea levantado. Los israelitas mordidos no tenían otro remedio que mirar, y mirar era vivir.\n\nDe tal manera amó Dios al mundo: aquí está el origen de todo. No fue el mundo quien buscó a Dios, sino Dios quien dio a su Hijo unigénito, para que todo aquel que en él cree no se pierda.',
      },
    ],
  },
};
const LECTURA = {
  corto: 'Hodge, Teología sistemática',
  autor: 'Charles Hodge',
  año: '1872',
  tradicion: 'presbiteriana (Princeton)',
  enlace: 'https://ccel.org/ccel/hodge/theology1',
  partes: 1,
  traducidas: [
    '## El amor de Dios\n\nSi Dios es amor, en él hay algo que corresponde a lo que en nosotros llamamos amor. No es un mero nombre para su benevolencia, sino el deseo de comunicarse y de tener comunión con sus criaturas.\n\nLas Escrituras lo enseñan con claridad: «Dios es amor» (1 Juan 4:8), y «de tal manera amó Dios al mundo, que ha dado a su Hijo unigénito» (Juan 3:16). Ese amor no depende de lo amable que sea su objeto, porque «siendo aún pecadores, Cristo murió por nosotros» (Romanos 5:8).\n\nEl amor de Dios, entonces, es su complacencia en sus criaturas santas y su compasión por las que han caído.',
  ],
  anterior: '119',
  siguiente: '121',
};

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
const cuenta = await (
  await fetch(`${BASE}/api/comunidades`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ accion: 'registrarse', nombre: 'Mike', correo: `capturas-${Date.now()}@prueba.test`, clave: 'clave-segura-1' }),
  })
).json();

async function page({ desktop = false, theme }) {
  const scheme = { colorScheme: theme === 'oscuro' ? 'dark' : 'light', locale: 'es-CO', serviceWorkers: 'block' };
  const ctx = await browser.newContext(
    desktop
      ? { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2, ...scheme }
      : { ...devices['Pixel 7'], viewport: { width: 412, height: 915 }, ...scheme },
  );
  const p = await ctx.newPage();
  await p.addInitScript((cu) => {
    localStorage.setItem('cuenta', cu);
    localStorage.setItem('permiso-ia', 'si');
  }, JSON.stringify(cuenta));
  await p.route('**/api/estudiar', (r) => r.fulfill({ status: 200, contentType: 'application/x-ndjson', body: RESPUESTA }));
  await p.route((u) => u.pathname === '/api/comentario', (r) => {
    const u = new URL(r.request().url());
    if (u.searchParams.get('lectura')) return r.fulfill({ json: LECTURA });
    if (u.searchParams.get('fuente')) return r.fulfill({ json: u.searchParams.get('fuente') === 'mhc' ? COMENTARIO : { secciones: [], seccion: null } });
    return r.continue();
  });
  return p;
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

for (const [pre, opts] of [
  ['m', { theme: 'claro' }],
  ['o', { theme: 'oscuro' }],
  ['d', { theme: 'claro', desktop: true }],
]) {
  const p = await page(opts);
  await p.goto(`${BASE}/preguntar?q=${encodeURIComponent('¿Qué es el amor de Dios en Juan 3:16?')}`);
  const lista = p.getByTestId('fuentes').last();
  await lista.waitFor();
  await wait(4500);
  await lista.scrollIntoViewIfNeeded();
  await wait(600);
  await lista.screenshot({ path: `${OUT}/${pre}-1-fuentes.png` });

  // El comentario: el versículo con Matthew Henry abierto en su sección
  await p.getByRole('link', { name: /Matthew Henry, Juan 3:14-18: leer el comentario/ }).click();
  await p.waitForURL(/comentario=mhc/);
  await p.getByText('Así como Moisés levantó').waitFor();
  await wait(1200);
  await p.screenshot({ path: `${OUT}/${pre}-2-comentario.png` });

  // La obra de teología: la sección exacta en español
  await p.goto(`${BASE}/lectura/hodge/120?t=${encodeURIComponent('Hodge, Teología sistemática, II, The Love of God')}`);
  await p.getByText('Si Dios es amor').waitFor();
  await wait(1000);
  await p.screenshot({ path: `${OUT}/${pre}-3-lectura.png`, fullPage: !opts.desktop });
  await p.context().close();
}
await browser.close();
