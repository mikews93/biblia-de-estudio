// Genera src/lib/planCronologico.ts: «La Biblia en un año, juntos» (Mike, 2026-12-20).
// Toda la Biblia en el orden aproximado en que pasó la historia, en 261 días de lectura (lunes a viernes de un año),
// con los días parejos en minutos (public/data/words.json) y sin que un día mezcle dos libros, para que un grupo lea
// «Génesis 12–15» y no tres pedazos sueltos. Uso: node scripts/plan-cronologico.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const DIAS = 261;
const books = JSON.parse(readFileSync('public/data/books.json', 'utf8'));
const words = JSON.parse(readFileSync('public/data/words.json', 'utf8'));
const caps = Object.fromEntries(books.map((b) => [b.id, b.chapters]));

// [libro, desde, hasta] en orden de la historia. Los salmos van con quien los escribió (David, Salomón, Asaf y los
// hijos de Coré) y el resto tras el regreso; los profetas, en el reinado en que hablaron.
const T = (id, a = 1, z = caps[id]) => [id, a, z];
const ORDEN = [
  T('gen', 1, 11), T('job'), T('gen', 12, 50), T('exo'), T('lev'), T('num'), T('deu'), T('jos'), T('jdg'), T('rut'),
  T('1sa'), T('2sa'), T('1ch'), T('psa', 1, 72),
  T('1ki', 1, 11), T('2ch', 1, 9), T('pro'), T('ecc'), T('sng'), T('psa', 73, 89),
  T('1ki', 12, 22), T('2ki', 1, 14), T('2ch', 10, 25), T('jon'), T('amo'), T('hos'), T('jol'),
  T('2ki', 15, 20), T('2ch', 26, 32), T('isa'), T('mic'),
  T('2ki', 21, 25), T('2ch', 33, 36), T('nam'), T('zep'), T('hab'), T('jer'), T('lam'), T('oba'),
  T('ezk'), T('dan'), T('psa', 90, 150), T('ezr', 1, 6), T('hag'), T('zec'), T('est'), T('ezr', 7, 10), T('neh'), T('mal'),
  T('mat'), T('mrk'), T('luk'), T('jhn'),
  T('act', 1, 12), T('jas'), T('act', 13, 14), T('gal'), T('act', 15, 18), T('1th'), T('2th'),
  T('act', 19, 20), T('1co'), T('2co'), T('rom'), T('act', 21, 28), T('eph'), T('php'), T('col'), T('phm'),
  T('1ti'), T('tit'), T('1pe'), T('heb'), T('2ti'), T('2pe'), T('jud'), T('1jn'), T('2jn'), T('3jn'), T('rev'),
];

// Cada capítulo una sola vez
const vistos = new Set();
for (const [id, a, z] of ORDEN) for (let c = a; c <= z; c++) {
  const k = `${id}.${c}`;
  if (vistos.has(k)) throw new Error(`Repetido ${k}`);
  vistos.add(k);
}
const total = books.reduce((s, b) => s + b.chapters, 0);
if (vistos.size !== total) throw new Error(`Faltan capítulos: ${vistos.size} de ${total}`);

const w = (id, c) => words[id]?.[c - 1] ?? 400;
const peso = ORDEN.map(([id, a, z]) => { let s = 0; for (let c = a; c <= z; c++) s += w(id, c); return s; });
const todo = peso.reduce((s, x) => s + x, 0);

// Días por tramo, proporcionales a las palabras (mínimo uno, nunca más días que capítulos), por restos mayores
const ideal = peso.map((p) => (p / todo) * DIAS);
const n = ideal.map((x, i) => Math.min(ORDEN[i][2] - ORDEN[i][1] + 1, Math.max(1, Math.floor(x))));
while (n.reduce((s, x) => s + x, 0) < DIAS) {
  let mejor = -1, resto = -Infinity;
  n.forEach((x, i) => {
    const [, a, z] = ORDEN[i];
    if (x < z - a + 1 && ideal[i] - x > resto) { resto = ideal[i] - x; mejor = i; }
  });
  n[mejor]++;
}
while (n.reduce((s, x) => s + x, 0) > DIAS) {
  let peor = -1, resto = Infinity;
  n.forEach((x, i) => { if (x > 1 && ideal[i] - x < resto) { resto = ideal[i] - x; peor = i; } });
  n[peor]--;
}

// Reparte los capítulos del tramo en sus días: corta donde lo acumulado pasa la parte que le toca a cada día
const spec = [];
const porDia = [];
ORDEN.forEach(([id, a, z], i) => {
  const capitulos = [];
  for (let c = a; c <= z; c++) capitulos.push(c);
  const dias = n[i];
  let acum = 0, dia = [], hechos = 0;
  capitulos.forEach((c, j) => {
    dia.push(c);
    acum += w(id, c);
    const quedanCaps = capitulos.length - j - 1;
    const quedanDias = dias - hechos - 1;
    const meta = (peso[i] * (hechos + 1)) / dias;
    if (quedanDias > 0 && (acum >= meta - w(id, c) / 2 || quedanCaps === quedanDias)) {
      porDia.push(dia.length); spec.push(...dia.map((x) => [id, x])); dia = []; hechos++;
    }
  });
  if (dia.length) { porDia.push(dia.length); spec.push(...dia.map((x) => [id, x])); hechos++; }
  if (hechos !== dias) throw new Error(`${id} ${a}-${z}: ${hechos} días en vez de ${dias}`);
});
if (porDia.length !== DIAS) throw new Error(`${porDia.length} días`);

// Minutos por día, para revisar que queden parejos
const min = [];
let k = 0;
for (const d of porDia) { let s = 0; for (let j = 0; j < d; j++) s += w(...spec[k + j]); k += d; min.push(s / 150); }
min.sort((x, y) => x - y);
console.log(`${DIAS} días; minutos: mínimo ${min[0].toFixed(0)}, mediana ${min[130].toFixed(0)}, máximo ${min[DIAS - 1].toFixed(0)}`);

const linea = (xs, por = 12) => xs.reduce((out, x, i) => out + (i % por === 0 ? '\n  ' : ' ') + x + ',', '');
writeFileSync(
  'src/lib/planCronologico.ts',
  `// Generado por scripts/plan-cronologico.mjs: no editar a mano.
// «La Biblia en un año, juntos»: ${spec.length} capítulos en el orden aproximado de la historia, en ${DIAS} días (de lunes a
// viernes), cada día dentro de un solo libro.

/** [libro, capítulo] en orden de lectura. */
export const CRONOLOGICO: [string, number][] = [${linea(spec.map(([b, c]) => `['${b}', ${c}]`), 8)}
];

/** Cuántos capítulos lleva cada día. */
export const CRONOLOGICO_POR_DIA: number[] = [${linea(porDia, 30)}
];
`,
);
