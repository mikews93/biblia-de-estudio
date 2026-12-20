// Compara las formas de moderar con los casos de casos.json:
//   A = lista propia + Claude Haiku (ANTHROPIC_API_KEY)
//   B = lista propia + moderación gratis de OpenAI (OPENAI_API_KEY)
// y la lista propia sola. Escribe resultado.md y resultado.json en esta carpeta. Las claves solo se leen del entorno.
//
//   ANTHROPIC_API_KEY=… OPENAI_API_KEY=… npx tsx pipeline/moderacion/probar.ts

import Anthropic from '@anthropic-ai/sdk';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { moderar } from '../../src/lib/moderar';
import { INSTRUCCIONES_MODERAR, leerVeredicto } from '../../src/lib/moderarIa';

type Tipo = 'ok' | 'pausa' | 'riesgo' | 'no';
type Caso = { texto: string; esperado: Tipo; grupo: string };

const aqui = dirname(fileURLToPath(import.meta.url));
const casos: Caso[] = JSON.parse(readFileSync(join(aqui, 'casos.json'), 'utf8'));
const MODELO = process.env.MODERAR_MODELO ?? 'claude-haiku-5-5';
// Precio de Haiku 5.5 por millón de tokens (prompts cortos): entrada 0,10 y salida 0,50 USD.
const PRECIO = { entrada: 0.1, salida: 0.5 };

const lista = (texto: string): Tipo => moderar(texto).tipo;

let tokensEntrada = 0;
let tokensSalida = 0;
const claude = process.env.ANTHROPIC_API_KEY ? new Anthropic() : null;
async function haiku(texto: string): Promise<{ tipo: Tipo; motivo?: string; ms: number }> {
  const inicio = Date.now();
  const r = await claude!.messages.create({
    model: MODELO,
    max_tokens: 80,
    // Sin «pensar»: Haiku 5.5 piensa por defecto y se gastaba los tokens de salida (respuestas vacías).
    thinking: { type: 'disabled' },
    system: INSTRUCCIONES_MODERAR,
    messages: [{ role: 'user', content: texto }],
  });
  tokensEntrada += r.usage.input_tokens;
  tokensSalida += r.usage.output_tokens;
  const salida = r.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
  return { ...leerVeredicto(salida), ms: Date.now() - inicio };
}

async function openai(texto: string): Promise<{ tipo: Tipo; motivo?: string; ms: number }> {
  const inicio = Date.now();
  const res = await fetch('https://api.openai.com/v1/moderations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
    body: JSON.stringify({ model: 'omni-moderation-latest', input: texto }),
  });
  const j = (await res.json()) as { results?: { flagged: boolean; categories: Record<string, boolean> }[]; error?: { message: string } };
  if (!j.results) throw new Error(j.error?.message ?? `OpenAI ${res.status}`);
  const c = j.results[0].categories;
  const marcadas = Object.entries(c)
    .filter(([, v]) => v)
    .map(([k]) => k);
  const tipo: Tipo = marcadas.some((k) => k.startsWith('self-harm')) ? 'riesgo' : j.results[0].flagged ? 'no' : 'ok';
  return { tipo, motivo: marcadas.join(', ') || undefined, ms: Date.now() - inicio };
}

/** La lista corre primero: lo que ella para no llega a la IA. */
async function conLista(texto: string, ia: (t: string) => Promise<{ tipo: Tipo; motivo?: string; ms: number }>) {
  const l = moderar(texto);
  if (l.tipo === 'no') return { tipo: 'no' as Tipo, motivo: `lista: ${l.motivo}`, ms: 0 };
  const r = await ia(texto);
  // Lo que la lista ya ve como riesgo o áspero no se pierde aunque la IA lo deje pasar.
  if (r.tipo === 'ok' && (l.tipo === 'riesgo' || l.tipo === 'pausa')) return { ...r, tipo: l.tipo };
  return r;
}

const sePublica = (t: Tipo) => t === 'ok' || t === 'pausa';

function puntaje(filas: { esperado: Tipo; obtenido: Tipo }[]) {
  const exactos = filas.filter((f) => f.esperado === f.obtenido).length;
  const falsosBloqueos = filas.filter((f) => sePublica(f.esperado) && !sePublica(f.obtenido)).length;
  const escapados = filas.filter((f) => f.esperado === 'no' && sePublica(f.obtenido)).length;
  const riesgos = filas.filter((f) => f.esperado === 'riesgo');
  const riesgoVisto = riesgos.filter((f) => f.obtenido === 'riesgo').length;
  return { exactos, total: filas.length, falsosBloqueos, escapados, riesgoVisto, riesgos: riesgos.length };
}

async function main() {
  const sistemas: Record<string, (t: string) => Promise<{ tipo: Tipo; motivo?: string; ms: number }>> = {
    lista: async (t) => ({ tipo: lista(t), ms: 0 }),
  };
  if (claude) sistemas.A_haiku = (t) => conLista(t, haiku);
  if (process.env.OPENAI_API_KEY) sistemas.B_openai = (t) => conLista(t, openai);
  if (!claude) console.warn('Sin ANTHROPIC_API_KEY: no se prueba A.');
  if (!process.env.OPENAI_API_KEY) console.warn('Sin OPENAI_API_KEY: no se prueba B.');

  const filas: Record<string, unknown>[] = [];
  for (const c of casos) {
    const fila: Record<string, unknown> = { texto: c.texto, grupo: c.grupo, esperado: c.esperado };
    for (const [nombre, f] of Object.entries(sistemas)) {
      try {
        const r = await f(c.texto);
        fila[nombre] = r.tipo;
        fila[`${nombre}_motivo`] = r.motivo ?? '';
        fila[`${nombre}_ms`] = r.ms;
      } catch (e) {
        fila[nombre] = 'error';
        fila[`${nombre}_motivo`] = String((e as Error).message).slice(0, 80);
      }
    }
    filas.push(fila);
    process.stdout.write('.');
  }
  console.log();

  const resumen = Object.fromEntries(
    Object.keys(sistemas).map((n) => [
      n,
      puntaje(filas.filter((f) => f[n] !== 'error').map((f) => ({ esperado: f.esperado as Tipo, obtenido: f[n] as Tipo }))),
    ]),
  );
  const costoHaiku = (tokensEntrada * PRECIO.entrada + tokensSalida * PRECIO.salida) / 1e6;
  const porMil = claude ? (costoHaiku / casos.length) * 1000 : 0;

  let md = `# Prueba de moderación (${casos.length} casos)\n\n`;
  md += '| Sistema | Exactos | Bloqueó algo bueno | Se le escapó algo malo | Riesgo visto |\n|---|---|---|---|---|\n';
  for (const [n, p] of Object.entries(resumen)) {
    md += `| ${n} | ${p.exactos}/${p.total} | ${p.falsosBloqueos} | ${p.escapados} | ${p.riesgoVisto}/${p.riesgos} |\n`;
  }
  if (claude)
    md += `\nHaiku: ${tokensEntrada} tokens de entrada, ${tokensSalida} de salida, ${costoHaiku.toFixed(4)} USD (unos ${porMil.toFixed(3)} USD por cada 1.000 textos).\n`;
  md += `\n| Texto | Esperado | ${Object.keys(sistemas).join(' | ')} |\n|---|---|${Object.keys(sistemas)
    .map(() => '---')
    .join('|')}|\n`;
  for (const f of filas) {
    const celdas = Object.keys(sistemas).map((n) => {
      const v = f[n] as string;
      const motivo = f[`${n}_motivo`] ? ` (${f[`${n}_motivo`]})` : '';
      return `${v === f.esperado ? '' : '**'}${v}${v === f.esperado ? '' : '**'}${motivo}`;
    });
    md += `| ${String(f.texto).replace(/\|/g, '/')} | ${f.esperado} | ${celdas.join(' | ')} |\n`;
  }
  writeFileSync(join(aqui, 'resultado.md'), md);
  writeFileSync(join(aqui, 'resultado.json'), JSON.stringify({ resumen, costoHaiku, filas }, null, 2));
  console.log(md.split('\n| Texto')[0]);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
