// Trae de Freesound las pistas de ambiente con licencia CC0 (se usan sin pedir crédito) y deja su ficha en
// pipeline/ambiente/traidas.json. Mike eligió el 2026-12-18 dos de las candidatas (Quiet Ruins y shoreline healing);
// la naturaleza (río, viento, pájaros) y el ruido se probaron y no le gustaron.
// Después, pipeline/ambiente/bucle.py las vuelve bucles. Necesita FREESOUND_API_KEY.
//   node pipeline/ambiente/traer.mjs
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const KEY = process.env.FREESOUND_API_KEY;
if (!KEY) throw new Error('Falta FREESOUND_API_KEY');
const DIR = path.join(process.cwd(), 'pipeline', 'ambiente', 'candidatas');
const CAMPOS = 'id,name,username,license,duration,previews,avg_rating,num_ratings,tags,url';

const ELEGIDAS = [
  ['penumbra', 883531, -20],
  ['orilla', 755797, -20],
];
async function api(ruta, params = {}) {
  const u = new URL(`https://freesound.org/apiv2/${ruta}`);
  u.search = new URLSearchParams({ ...params, fields: CAMPOS, token: KEY }).toString();
  const r = await fetch(u, { signal: AbortSignal.timeout(30_000) });
  if (!r.ok) throw new Error(`Freesound ${r.status} ${ruta}`);
  return r.json();
}

async function bajar(s, archivo) {
  for (let i = 0; i < 2; i++) {
    try {
      const r = await fetch(s.previews['preview-hq-mp3'], { signal: AbortSignal.timeout(90_000) });
      if (!r.ok) throw new Error(String(r.status));
      await writeFile(path.join(DIR, archivo), Buffer.from(await r.arrayBuffer()));
      return;
    } catch (e) {
      console.error('reintento', s.id, String(e));
    }
  }
  throw new Error(`No bajó ${s.id}`);
}

const ficha = (id, s, dbfs) => ({ id, archivo: `${id}.mp3`, dbfs, freesound: s.id, titulo: s.name, autor: s.username, licencia: s.license, url: s.url, duracion: Math.round(s.duration) });

await mkdir(DIR, { recursive: true });
const fichas = [];
for (const [id, fs, dbfs] of ELEGIDAS) {
  const s = await api(`sounds/${fs}/`);
  if (!s.license.includes('zero')) throw new Error(`${fs} ya no es CC0`);
  await bajar(s, `${id}.mp3`);
  fichas.push(ficha(id, s, dbfs));
}
await writeFile(path.join(process.cwd(), 'pipeline', 'ambiente', 'traidas.json'), JSON.stringify(fichas, null, 1) + '\n');
console.log(fichas.map((f) => `${f.id} ← ${f.titulo} (${f.autor})`).join('\n'));
