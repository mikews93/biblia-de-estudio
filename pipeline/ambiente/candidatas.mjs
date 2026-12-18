// Candidatas de música libre para el devocional (Mike, 2026-12-18: «música libre… o instrumentales gratis», y eligió
// usar todas las fuentes). Busca en Freesound piezas tranquilas con licencia CC0 o CC BY (las dos permiten usarlas en
// la app; CC BY pide el crédito en Acerca) y baja la versión de muestra a pipeline/ambiente/candidatas/, con su ficha en
// candidatas.json, para escucharlas antes de elegir. Suma el pack «Indie Meditations» de OpenGameArt (CC BY 4.0).
// No toca public/: lo elegido se copia allí aparte. Necesita FREESOUND_API_KEY.
//   node pipeline/ambiente/candidatas.mjs
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const KEY = process.env.FREESOUND_API_KEY;
const DIR = path.join(process.cwd(), 'pipeline', 'ambiente', 'candidatas');
const CONSULTAS = ['ambient pad calm', 'calm piano', 'meditation music', 'worship ambient', 'soft strings ambient', 'harp', 'relaxing guitar', 'peaceful music loop'];
const LICENCIAS = ['Creative Commons 0', 'Attribution'];
const MAL = ['drum', 'beat', 'hip hop', 'trap', 'edm', 'horror', 'scary', 'dark', 'glitch', 'noise', 'techno', 'dubstep', 'vocal', 'voice', 'singing'];

const OGA = [
  ['lvl_0_the_tutorial', 'Indie Meditations: The Tutorial', 'minimalista'],
  ['lvl_2_the_village', 'Indie Meditations: The Village', 'acogedora'],
  ['lvl_5_the_oasis_or_resting_place', 'Indie Meditations: The Oasis', 'para descansar'],
  ['lvl_6_the_beach', 'Indie Meditations: The Beach', 'día soleado'],
];

async function bajar(url, dest) {
  const r = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  await writeFile(dest, Buffer.from(await r.arrayBuffer()));
}

await mkdir(DIR, { recursive: true });
const fichas = [];
const vistos = new Set();
for (const q of KEY ? CONSULTAS : []) {
  const filtro = `(${LICENCIAS.map((l) => `license:"${l}"`).join(' OR ')}) duration:[40 TO 360]`;
  const u = new URL('https://freesound.org/apiv2/search/text/');
  u.search = new URLSearchParams({ query: q, filter: filtro, sort: 'rating_desc', page_size: '15', fields: 'id,name,username,license,duration,previews,avg_rating,num_ratings,tags,url', token: KEY }).toString();
  const r = await fetch(u);
  if (!r.ok) {
    console.error('Freesound', r.status, q);
    continue;
  }
  const { results } = await r.json();
  let n = 0;
  for (const s of results) {
    const texto = `${s.name} ${s.tags.join(' ')}`.toLowerCase();
    if (vistos.has(s.id) || s.num_ratings < 2 || MAL.some((m) => texto.includes(m))) continue;
    vistos.add(s.id);
    const archivo = `fs-${s.id}.mp3`;
    try {
      await bajar(s.previews['preview-hq-mp3'], path.join(DIR, archivo));
    } catch (e) {
      console.error(String(e));
      continue;
    }
    fichas.push({ archivo, fuente: 'Freesound', titulo: s.name, autor: s.username, licencia: s.license, url: s.url, duracion: Math.round(s.duration), consulta: q, nota: s.avg_rating });
    if (++n >= 2) break;
  }
}
for (const [f, titulo, como] of OGA) {
  const archivo = `oga-${f}.mp3`;
  try {
    await bajar(`https://opengameart.org/sites/default/files/${f}.mp3`, path.join(DIR, archivo));
    fichas.push({ archivo, fuente: 'OpenGameArt', titulo, autor: 'YannZ', licencia: 'https://creativecommons.org/licenses/by/4.0/', url: 'https://opengameart.org/content/indie-meditations-free-music-pack', consulta: como });
  } catch (e) {
    console.error(String(e));
  }
}
await writeFile(path.join(DIR, 'candidatas.json'), JSON.stringify(fichas, null, 1));
console.log(fichas.length, 'candidatas');
