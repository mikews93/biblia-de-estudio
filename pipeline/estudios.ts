/**
 * Devocionales y estudios profundos de un versículo, y estudios de capítulos enteros, escritos de antemano, en una sesión
 * y sin la API (pedido de Mike, 2026-12-22). Se empezó por los versículos del día (src/lib/daily.ts), que son los que más se repiten.
 *
 *   npx tsx pipeline/estudios.ts encargo jhn 3 [16] --salida dir
 *       Escribe dir/jhn-3-16.md (sistema, las dos tareas y los documentos con cada bloque numerado [D3.12]) y
 *       dir/jhn-3-16.json (las etiquetas de cada bloque, para convertir las citas).
 *   npx tsx pipeline/estudios.ts investigar dir/jhn-3-16 teologia '{"tema":"…","busqueda":"…","area":"historia"}'
 *       Corre una herramienta de la IA y añade sus bloques [R1.3] al encargo.
 *   npx tsx pipeline/estudios.ts guardar dir/jhn-3-16 [--revisar]
 *       dir/jhn-3-16.devocional.md y dir/jhn-3-16.profundo.md, con citas ⟦D3.12⟧, pasan a
 *       pipeline/estudios/<versión de la clave>/<modo>/<libro>/<cap>/<vers>.json = {texto, fuentes}, como los guarda
 *       la app. Con --revisar solo dice los problemas.
 *
 * Correr con DATA_DIR=public/data COMENTARIOS_DIR=public/comentarios, un ANTHROPIC_API_KEY de mentira y public/ servido
 * en localhost:8765: no se llama a la IA.
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { fragmentosEnIngles } from '../src/lib/textoIngles';
import { buscarCitas, esProblema, revisarCitas } from '../src/lib/verificarCitas';
import { bloques, convertir, investigarCmd, req, type Bloques, type Meta } from './encargos';

type Encargo = Bloques & { libro: string; capitulo: number; versiculo?: number };
type Modo = 'devocional' | 'profundo';

const SALIDA = path.join(process.cwd(), 'pipeline');
const SECCIONES: Record<Modo, string[]> = {
  devocional: ['Observa', 'Medita', 'Vive', 'Ora', 'Pedidos', 'Llévalo contigo'],
  profundo: ['Panorama', 'Su mundo', 'Costumbres y trasfondo', 'Observa', 'Palabras del', 'Interpreta', 'Pasajes relacionados', 'La Biblia sobre este tema', 'Para aplicar'],
};
const PALABRAS: Record<Modo, [number, number]> = { devocional: [220, 560], profundo: [850, 1450] };
/** El estudio de un capítulo entero es más largo. */
const CAPITULO: [number, number] = [1000, 1700];
// Los comentaristas y teólogos no se nombran en el texto: su nombre va en la cita.
const AUTORES =
  /\b(Matthew Henry|Calvino|Spurgeon|Keil|Delitzsch|Wesley|Scofield|Barnes|Jamieson|Clarke|Hodge|Strong|Shedd|Miley|Edersheim|Josefo|Agustín|Crisóstomo|Ireneo|Atanasio|Maclaren|Tyndale|Lutero|Schaff|Torrey|Nave|Easton|ISBE|UBS|RV1909|Reina-Valera|NBLA|Nueva Biblia)\b/g;

async function encargo(libro: string, capitulo: number, versiculo: number | undefined, dir: string) {
  const { encargoEstudio } = await import('../api/estudiar');
  const e = await encargoEstudio(req(), libro, capitulo, versiculo);
  const nombre = path.join(dir, [libro, capitulo, versiculo].filter(Boolean).join('-'));
  await mkdir(dir, { recursive: true });
  const md = [
    `# Encargo: ${libro} ${capitulo}${versiculo ? `:${versiculo}` : ''}`,
    '## Sistema',
    e.system,
    // De los capítulos enteros solo se escribe el estudio profundo.
    ...(versiculo ? ['## Tarea 1: devocional', e.devocional] : []),
    `## Tarea ${versiculo ? 2 : 1}: estudio profundo`,
    e.profundo,
    '## Documentos',
    ...e.docs.map((d, i) => bloques(`D${i + 1}`, d.title, d.blocks)),
    '## Investigación',
  ].join('\n\n');
  await writeFile(`${nombre}.md`, md + '\n');
  const datos: Encargo = { version: 'nbla', libro, capitulo, versiculo, docs: e.docs.map((d) => d.blocks.map((b) => b.meta)), investigado: [] };
  await writeFile(`${nombre}.json`, JSON.stringify(datos));
  console.log(`${nombre}.md: ${e.docs.length} documentos, ${md.length} caracteres`);
}

/** La app no pinta cursivas dentro de negritas (src/components/StudyText.tsx): se quedan las negritas solas. */
const sinCursivaEnNegrita = (texto: string) =>
  texto.replace(/\*\*\*([^*\n]+)\*\*\*/g, '**$1**').replace(/\*\*((?:[^*\n]|\*(?!\*)[^*\n]+\*(?!\*))+)\*\*|\*\*\*([^*\n]+)\*([^*\n]*)\*\*/g, (todo) => `**${todo.replace(/\*/g, '')}**`);

async function problemas(modo: Modo, texto: string, fuentes: (Meta & { n: number })[], datos: Encargo): Promise<string[]> {
  const { load } = await import('../api/_investigar');
  const books = await load<{ id: string; name: string; abbr: string; chapters: number }[]>('books.json');
  const p: string[] = [];
  const titulos = [...texto.matchAll(/^## (.+)$/gm)].map((m) => m[1].trim());
  if (!texto.startsWith('## ')) p.push('no empieza por la primera sección');
  if (modo === 'devocional' && titulos.join('|') !== SECCIONES.devocional.join('|')) p.push(`secciones: ${titulos.join(' | ')}`);
  if (modo === 'profundo') {
    for (const s of [...SECCIONES.profundo, ...(datos.versiculo ? [] : ['Cómo avanza'])]) {
      if (s !== 'Palabras del' && !titulos.includes(s)) p.push(`falta la sección «${s}»`);
    }
    if (!titulos.some((t) => t.startsWith('Palabras del'))) p.push('falta «Palabras del hebreo/griego»');
  }
  const palabras = texto.replace(/⟦\d+⟧/g, '').split(/\s+/).filter(Boolean).length;
  const [min, max] = datos.versiculo ? PALABRAS[modo] : CAPITULO;
  if (palabras < min || palabras > max) p.push(`${palabras} palabras (entre ${min} y ${max})`);
  if ((texto.match(/⟦\d+⟧/g) ?? []).length < (modo === 'devocional' ? 6 : 15)) p.push('pocas citas');
  if (modo === 'devocional') {
    const seccion = (t: string) => texto.split(`## ${t}\n`)[1]?.split('\n## ')[0].trim() ?? '';
    const lineas = (t: string) => seccion(t).split('\n').filter((l) => l.startsWith('- '));
    if (lineas('Medita').length !== 3) p.push('Medita: tres preguntas');
    if (lineas('Pedidos').length !== 3 || lineas('Pedidos').some((l) => !l.startsWith('- Por ') || /[⟦(]/.test(l))) p.push('Pedidos: tres, «- Por …», sin cita');
    if (lineas('Ora').map((l) => /^- (\w+):/.exec(l)?.[1]).join() !== 'Adora,Confiesa,Agradece,Pide') p.push('Ora: Adora, Confiesa, Agradece, Pide');
    if (!/^\d+$/.test(seccion('Llévalo contigo'))) p.push('Llévalo contigo: solo el número');
  }
  const sueltos = texto.replace(/\*\*[^*]+\*\*|\*[^*\s][^*]*\*/g, '').match(/^.*\*.*$/gm);
  if (sueltos) p.push(`asteriscos que se verían: ${sueltos[0].slice(0, 80)}`);
  const marcas = [...texto.matchAll(/⟪([^⟫]*)⟫/g)];
  if (marcas.length > 4) p.push(`${marcas.length} marcas ⟪⟫ (como mucho 4)`);
  for (const m of texto.matchAll(/^.*⟪.*$/gm)) if (!/^⟪[^⟫]+⟫$/.test(m[0].trim())) p.push(`la marca va sola en su línea: ${m[0].slice(0, 60)}`);
  // Las marcas y las citas escritas tienen que existir; y nada de palabras copiadas de un versículo.
  const capitulo = async (b: string, c: number, v: string) => load<[number, string][]>(`text/${v}/${b}/${c}.json`);
  const nombre = (id: string) => books.find((b) => b.id === id)?.name ?? id;
  const escritas = buscarCitas(texto, books as never, fuentes as never);
  const enMarcas = buscarCitas(marcas.map((m) => m[1]).join('\n'), books as never);
  if (enMarcas.length < new Set(marcas.map((m) => m[1])).size) p.push('una marca ⟪⟫ no es una cita con versículo');
  for (const r of await revisarCitas([...escritas, ...enMarcas], capitulo as never, ['rv1909'], nombre)) {
    if (esProblema(r)) p.push(`cita que no cuadra: ${r.cita.texto}${r.cita.frase ? ` «${r.cita.frase}»` : ''}`);
    else if (r.cita.frase) p.push(`copia palabras de un versículo: «${r.cita.frase}»`);
  }
  const ingles = fragmentosEnIngles(texto);
  if (ingles.length) p.push(`en inglés: ${ingles.join(' | ')}`);
  const autores = texto.match(AUTORES);
  if (autores) p.push(`nombra autores, obras o versiones: ${[...new Set(autores)].join(', ')}`);
  if (/Jehová|\bvosotros\b/.test(texto)) p.push('giros de la RV1909 (Jehová, vosotros)');
  if (/^\s*(\||>|\d+\.\s|#\s|###)/m.test(texto)) p.push('formato que la app no pinta (tablas, citas, listas numeradas, otros títulos)');
  if (modo === 'devocional' && !/⟦\d+⟧/.test(texto.split('## Medita')[0])) p.push('Observa sin citas');
  if (!fuentes.some((f) => f.ref?.startsWith(`${datos.libro}.${datos.capitulo}.${datos.versiculo ?? ''}`))) p.push('no cita el propio pasaje');
  return p;
}

async function guardar(nombre: string, soloRevisar: boolean) {
  const { rutaEstudio } = await import('../api/estudiar');
  const datos = JSON.parse(await readFile(`${nombre}.json`, 'utf8')) as Encargo;
  let bien = true;
  const listos: [string, object][] = [];
  for (const modo of datos.versiculo ? (['devocional', 'profundo'] as const) : (['profundo'] as const)) {
    const archivo = `${nombre}.${modo}.md`;
    if (!existsSync(archivo)) {
      console.error(`${archivo}: no existe`);
      bien = false;
      continue;
    }
    const { texto, fuentes, malas } = convertir(sinCursivaEnNegrita((await readFile(archivo, 'utf8')).trim()), datos);
    const p = await problemas(modo, texto, fuentes, datos);
    if (malas.length) p.push(`citas que no existen: ${[...new Set(malas)].join(' ')}`);
    if (p.length) {
      console.error(`${archivo}:\n- ${p.join('\n- ')}`);
      bien = false;
      continue;
    }
    console.log(`${path.basename(archivo)}: bien, ${texto.split(/\s+/).length} palabras, ${fuentes.length} fuentes`);
    const ruta = rutaEstudio(modo === 'profundo' ? 'profundo-detallado' : modo, datos.libro, datos.capitulo, datos.versiculo);
    listos.push([path.join(SALIDA, ruta), { texto, fuentes }]);
  }
  if (!bien) process.exit(1);
  if (soloRevisar) return;
  for (const [destino, estudio] of listos) {
    await mkdir(path.dirname(destino), { recursive: true });
    await writeFile(destino, JSON.stringify(estudio, null, 1) + '\n');
  }
}

async function main() {
  const [cmd, ...args] = process.argv.slice(2);
  const salida = args.includes('--salida') ? args[args.indexOf('--salida') + 1] : '/tmp/estudios';
  if (cmd === 'encargo') await encargo(args[0], Number(args[1]), Number(args[2]) || undefined, salida);
  else if (cmd === 'investigar') await investigarCmd(args[0], args[1], args[2]);
  else if (cmd === 'guardar') await guardar(args[0], args.includes('--revisar'));
  else {
    console.error('uso: encargo <libro> <cap> <vers> [--salida dir] | investigar <nombre> <herramienta> <json> | guardar <nombre> [--revisar]');
    process.exit(2);
  }
}
main().then(
  () => process.exit(0),
  (err) => {
    console.error(err);
    process.exit(1);
  },
);
