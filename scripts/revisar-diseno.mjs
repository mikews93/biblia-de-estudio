// Freno del design system: falla si aparece un botón hecho a mano, un Switch nativo u otro
// componente que ya existe en src/components/ds fuera de él.
// Lo que había antes de las reglas queda anotado en scripts/diseno-pendientes.json y solo puede bajar.
//
//   npm run diseno               revisa (lo corre CI)
//   npm run diseno -- --anotar   vuelve a anotar los pendientes (solo para BAJARLOS tras migrar)
import { ESLint } from 'eslint';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const raiz = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const { config } = require(path.join(raiz, 'eslint.diseno.js'));
const archivoPendientes = path.join(raiz, 'scripts/diseno-pendientes.json');

const tsParser = require('@typescript-eslint/parser');
const eslint = new ESLint({
  cwd: raiz,
  overrideConfigFile: true,
  overrideConfig: [
    {
      ...config,
      languageOptions: { parser: tsParser, parserOptions: { ecmaFeatures: { jsx: true } } },
      linterOptions: { reportUnusedDisableDirectives: 'off' },
      // Las reglas pasan a error aquí: en el editor son avisos.
      rules: Object.fromEntries(Object.entries(config.rules).map(([k, v]) => [k, ['error', ...v.slice(1)]])),
    },
  ],
});

const resultados = await eslint.lintFiles(['src/**/*.{ts,tsx}']);
const cuenta = {};
const detalle = {};
for (const r of resultados) {
  const msgs = r.messages.filter((m) => m.ruleId === 'no-restricted-syntax' || m.ruleId === 'no-restricted-imports');
  if (!msgs.length) continue;
  const rel = path.relative(raiz, r.filePath);
  cuenta[rel] = msgs.length;
  detalle[rel] = msgs.map((m) => `  ${rel}:${m.line}  ${m.message}`);
}

if (process.argv.includes('--anotar')) {
  const ordenado = Object.fromEntries(Object.entries(cuenta).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(archivoPendientes, JSON.stringify(ordenado, null, 2) + '\n');
  const total = Object.values(cuenta).reduce((a, b) => a + b, 0);
  console.log(`Anotados ${total} pendientes en ${Object.keys(cuenta).length} archivos.`);
  process.exit(0);
}

const pendientes = JSON.parse(readFileSync(archivoPendientes, 'utf8'));
const nuevos = [];
const bajaron = [];
for (const [archivo, n] of Object.entries(cuenta)) {
  const antes = pendientes[archivo] ?? 0;
  if (n > antes) nuevos.push(`${archivo}: ${n} (antes ${antes})`, ...detalle[archivo]);
}
for (const [archivo, antes] of Object.entries(pendientes)) {
  if ((cuenta[archivo] ?? 0) < antes) bajaron.push(archivo);
}

if (nuevos.length) {
  console.error('Design system: hay componentes hechos a mano nuevos.\n');
  console.error(nuevos.join('\n'));
  console.error(
    '\nAntes de crear algo nuevo, revisa src/components/ds y la guía /diseno: Boton, BotonIcono, Chip, Chips,' +
      ' Segmentos, Interruptor, FilaInterruptor, Campo, Tarjeta, Aviso, Vacio, Etiqueta…\n' +
      'Si ninguno sirve, agrega el componente o la variante al design system (src/components/ds + /diseno).',
  );
  process.exit(1);
}
if (bajaron.length) {
  console.log(`Bien: bajaron los pendientes en ${bajaron.length} archivos. Corre «npm run diseno -- --anotar» para fijarlo.`);
}
const total = Object.values(cuenta).reduce((a, b) => a + b, 0);
console.log(`Design system: sin componentes hechos a mano nuevos (${total} pendientes de antes).`);
