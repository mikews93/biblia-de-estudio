// Pantallas de la escena «Estúdialo tú mismo» de la serie «Lo que casi nadie nota». Con el servidor de pruebas
// corriendo (npx tsx e2e/support/server.ts):  node video/promo/scripts/funciones/serie.mjs [id ...]
// Dos recorridos con datos reales: «verso» (toca el versículo y abre Comentario, Referencias u Original) y
// «palabra» (interlineal → la palabra → todas las veces en la Biblia).
import { abrir } from './comun.mjs';
import { writeFileSync, mkdirSync } from 'node:fs';

export const VARIAS = {
  caballo: { texto: /cayendo en tierra/, modo: 'versiones', ruta: '/hechos/9' },
  lucero: { texto: /Lucero/, modo: 'versiones', ruta: '/isaias/14' },
  soportar: { texto: /tentación/, modo: 'versiones', ruta: '/1-corintios/10' },
  dinero: { texto: /raíz de todos los males/, modo: 'versiones', ruta: '/1-timoteo/6' },
  juzgar: { texto: /viga de tu ojo/, modo: 'versiones', ruta: '/mateo/7' },
  todolopuedo: { texto: /Todo lo puedo/, modo: 'versiones', ruta: '/filipenses/4' },
  jonas: { texto: /ballena/, modo: 'cumple', ruta: '/mateo/12' },
  magos: { texto: /Y tú, Bethlehem/, modo: 'cumple', ruta: '/mateo/2' },
};

export const SERIE = {
  meson: { texto: /no había lugar para ellos/, modo: 'palabra', ruta: '/lucas/2', verso: 7, glosa: /cuarto de huéspedes/ },
  magos: { texto: /magos/, modo: 'palabra', ruta: '/mateo/2', verso: 1, glosa: /magos/i },
  fecha: { texto: /pastores/, modo: 'verso', ruta: '/lucas/2', verso: 8, boton: 'Referencias' },
  manzana: { texto: /Mas del fruto del árbol/, modo: 'verso', ruta: '/genesis/3', verso: 3, boton: 'Original' },
  jonas: { texto: /ballena/, modo: 'palabra', ruta: '/mateo/12', verso: 40, glosa: /ballena|monstruo|pez/i },
  fruto: { texto: /fruto del Espíritu/, modo: 'palabra', ruta: '/galatas/5', verso: 22, glosa: /^fruto$/i },
  cireneo: { texto: /Cireneo/, modo: 'verso', ruta: '/marcos/15', verso: 21, boton: 'Referencias' },
  sanson: { texto: /ya se había de él apartado/, modo: 'verso', ruta: '/jueces/16', verso: 20, boton: 'Referencias' },
  arca: { texto: /animales limpios/, modo: 'verso', ruta: '/genesis/7', verso: 2, boton: 'Referencias' },
  caballo: { texto: /cayendo en tierra/, modo: 'verso', ruta: '/hechos/9', verso: 4, boton: 'Referencias' },
  aguja: { texto: /camello/, modo: 'verso', ruta: '/mateo/19', verso: 24, boton: 'Referencias' },
  ayuda: { texto: /cuando aun éramos flacos/, modo: 'verso', ruta: '/romanos/5', verso: 6, boton: 'Referencias' },
  dinero: { texto: /raíz de todos los males/, modo: 'palabra', ruta: '/1-timoteo/6', verso: 10, glosa: /cariño a/ },
  todolopuedo: { texto: /Todo lo puedo/, modo: 'verso', ruta: '/filipenses/4', verso: 13, boton: 'Referencias' },
  jeremias: { texto: /pensamientos/, modo: 'verso', ruta: '/jeremias/29', verso: 11, boton: 'Referencias' },
  dtalmanera: { texto: /de tal manera/, modo: 'palabra', ruta: '/juan/3', verso: 16, glosa: /^así$|de tal manera/i },
  magdalena: { texto: /Magdalena/, modo: 'verso', ruta: '/lucas/8', verso: 2, boton: 'Referencias' },
  soportar: { texto: /tentación/, modo: 'palabra', ruta: '/1-corintios/10', verso: 13, glosa: /tentación|prueba/i },
  dosotres: { texto: /congregados/, modo: 'verso', ruta: '/mateo/18', verso: 20, boton: 'Referencias' },
  juzgar: { texto: /viga de tu ojo/, modo: 'verso', ruta: '/mateo/7', verso: 5, boton: 'Referencias' },
  ojonovio: { texto: /Cosas que ojo/, modo: 'verso', ruta: '/1-corintios/2', verso: 9, boton: 'Referencias' },
  ojoporojo: { texto: /Ojo por ojo/, modo: 'verso', ruta: '/mateo/5', verso: 38, boton: 'Referencias' },
  envano: { texto: /en vano/, modo: 'palabra', ruta: '/exodo/20', verso: 7, glosa: /tomarás|llevarás|tomar/i },
  olvida: { texto: /perdonándoos/, modo: 'palabra', ruta: '/efesios/4', verso: 32, glosa: /perdon/i },
  shalom: { texto: /La paz os dejo/, modo: 'palabra', ruta: '/juan/14', verso: 27, glosa: /^paz$/i },
  lucero: { texto: /Lucero/, modo: 'verso', ruta: '/isaias/14', verso: 12, boton: 'Referencias' },
  costilla: { texto: /costillas/, modo: 'palabra', ruta: '/genesis/2', verso: 21, glosa: /costilla/i },
  carpintero: { texto: /carpintero/, modo: 'palabra', ruta: '/marcos/6', verso: 3, glosa: /carpintero|artesano/i },
  meamas: { texto: /me amas/, modo: 'palabra', ruta: '/juan/21', verso: 15, glosa: /Estás amando/ },
  errar: { texto: /pecaron/, modo: 'palabra', ruta: '/romanos/3', verso: 23, glosa: /pecaron|pecado/i },
};

const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(process.env.VARIAS ? VARIAS : SERIE);
const ROOT = new URL('../../', import.meta.url).pathname;
for (const id of ids) {
  const c = process.env.VARIAS ? VARIAS[id] : SERIE[id];
  const toques = {};
  try {
    const { p, shot, toque, sinAviso, wait, cerrar } = await abrir(process.env.VARIAS ? `${id}-v2` : id);
    const foto = async (n, loc) => { const t = loc ? await toque(loc) : null; toques[n] = t; await shot(n, t, 1200); };
    await p.goto(c.ruta);
    await wait(3500);
    await sinAviso();
    try {
      const buscar = async () => {
        const v = p.getByText(c.texto).filter({ visible: true }).first();
        for (let i = 0; i < 40 && !(await v.count()); i++) { await p.mouse.wheel(0, 500); await wait(400); }
        await v.evaluate((el) => el.scrollIntoView({ block: 'center' }));
        await wait(800);
        return v;
      };
      if (c.modo === 'palabra') {
        const b = p.getByText('Interlineal', { exact: true }).filter({ visible: true }).first();
        await b.click();
        await wait(2500);
        await sinAviso();
        await buscar();
        const todasG = p.getByText(c.glosa).filter({ visible: true });
        let w = null, mejor = 1e9;
        for (let i = 0; i < Math.min(await todasG.count(), 60); i++) {
          const el = todasG.nth(i);
          if ((await el.textContent()).length > 30) continue;
          const bb = await el.boundingBox();
          if (bb && Math.abs(bb.y - 457) < mejor) { mejor = Math.abs(bb.y - 457); w = el; }
        }
        if (!w) throw new Error('sin glosa');
        await w.evaluate((el) => el.scrollIntoView({ block: 'center' }));
        await foto('1-texto', w);
        await w.click();
        await wait(1800);
        const todas = p.getByText('Todas las veces en la Biblia').filter({ visible: true }).first();
        await foto('2-palabra', todas);
        await todas.click();
        await wait(3500);
        await foto('3-concordancia');
      } else if (c.modo === 'versiones' || c.modo === 'cumple') {
        const v = await buscar();
        await foto('1-texto', v);
        await v.click();
        await wait(1500);
        const b = p.getByText('Versiones', { exact: true }).filter({ visible: true }).last();
        await foto('2-versiculo', c.modo === 'versiones' ? b : null);
        await b.click();
        await wait(3000);
        if (c.modo === 'cumple') {
          const ch = p.getByText(/Se cumple/).filter({ visible: true }).first();
          await foto('3-panel', ch);
          await ch.click();
          await wait(3500);
          await foto('4-cumple');
        } else {
          await foto('3-detalle');
        }
      } else {
        const v = await buscar();
        await foto('1-texto', v);
        await v.click();
        await wait(1500);
        const b = p.getByText(c.boton, { exact: true }).filter({ visible: true }).last();
        await foto('2-versiculo', b);
        await b.click();
        await wait(3500);
        await foto('3-detalle');
      }
    } finally {
      await cerrar();
    }
    mkdirSync(`${ROOT}src/funciones`, { recursive: true });
    writeFileSync(`${ROOT}src/funciones/${process.env.VARIAS ? id + '-v2' : id}.taps.json`, JSON.stringify(toques, null, 1) + '\n');
    console.log('OK', id);
  } catch (e) {
    console.log('FALLA', id, String(e).split('\n')[0]);
  }
}
