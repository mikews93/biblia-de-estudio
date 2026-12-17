// Otras formas de escribir una palabra griega o hebrea en letras latinas. La concordancia trae la transliteración de
// STEPBible (κατάλυμα → «kataluma»), pero la gente busca en Google la académica («katalyma»), con tilde («katályma»)
// o a la española («katálima», «járis», «jésed»). Las páginas de /concordancia las nombran todas para que se
// encuentren con cualquiera de ellas.

const LETRAS: Record<string, string> = {
  α: 'a', β: 'b', γ: 'g', δ: 'd', ε: 'e', ζ: 'z', η: 'ē', θ: 'th', ι: 'i', κ: 'k', λ: 'l', μ: 'm', ν: 'n',
  ξ: 'x', ο: 'o', π: 'p', ρ: 'r', σ: 's', ς: 's', τ: 't', υ: 'y', φ: 'ph', χ: 'ch', ψ: 'ps', ω: 'ō',
};
const VOCAL = /[αεηιουω]/;
const TILDE: Record<string, string> = { a: 'á', e: 'é', ē: 'é', i: 'í', o: 'ó', ō: 'ó', u: 'ú', y: 'ý' };
// Acento agudo, grave o circunflejo (con sus formas griegas); espíritu áspero.
const ACENTO = /[\u0300\u0301\u0342\u0340\u0341]/;
const ASPERO = '\u0314';

type Trozo = { latin: string; tilde: boolean };

/** Transliteración académica (SBL) del griego, por letras, con dónde cae el acento. */
function trozosGriego(palabra: string): Trozo[] {
  const letras = [...palabra.toLowerCase().normalize('NFD')].reduce<{ l: string; marcas: string }[]>((acc, c) => {
    if (/\p{M}/u.test(c)) {
      if (acc.length) acc[acc.length - 1].marcas += c;
    } else if (LETRAS[c]) acc.push({ l: c, marcas: '' });
    return acc;
  }, []);
  const out: Trozo[] = [];
  for (let i = 0; i < letras.length; i++) {
    const { l, marcas } = letras[i];
    const sig = letras[i + 1]?.l;
    let latin = LETRAS[l];
    // υ tras vocal forma diptongo (αυ, ευ, ηυ, ου): se escribe u
    if (l === 'υ' && i > 0 && /[αεηο]/.test(letras[i - 1].l)) latin = 'u';
    // γ nasal ante γ, κ, ξ, χ
    if (l === 'γ' && sig && /[γκξχ]/.test(sig)) latin = 'n';
    // Espíritu áspero: h antes de la vocal (o del diptongo, que lo lleva en la segunda) y rh en la ρ
    const aspero = marcas.includes(ASPERO);
    if (aspero && l === 'ρ') latin = 'rh';
    else if (aspero) {
      const inicio = i > 0 && VOCAL.test(letras[i - 1].l) && out.length === 1 ? 0 : out.length;
      if (inicio < out.length) out[inicio].latin = 'h' + out[inicio].latin;
      else latin = 'h' + latin;
    }
    out.push({ latin, tilde: ACENTO.test(marcas) });
  }
  return out;
}

function conTilde(t: Trozo): string {
  if (!t.tilde) return t.latin;
  // La tilde va en la última vocal del trozo (el de la υ de «ou» o la vocal tras la h)
  const m = /([aeēioōuy])([^aeēioōuy]*)$/.exec(t.latin);
  return m ? t.latin.slice(0, m.index) + TILDE[m[1]] + m[2] : t.latin;
}

const sinLargas = (s: string) => s.replace(/ē/g, 'e').replace(/ō/g, 'o');

/** A la española: ch → j, ph → f, y → i; ks → x se deja. */
const espanola = (s: string) =>
  s
    .replace(/ch/g, 'j')
    .replace(/ph/g, 'f')
    .replace(/rh/g, 'r')
    .replace(/ý/g, 'í')
    .replace(/y/g, 'i');

/**
 * Formas en letras latinas de una palabra del original, sin la que ya da la concordancia y sin repetidas.
 * Griego: académica (katalyma), con tilde (katályma) y a la española (katálima). Hebreo: a partir de la
 * transliteración de STEP, con j y con h en lugar de ch (chesed → jesed, hesed) y sin signos.
 */
export function grafias(lema: string, translit: string, lengua: 'griego' | 'hebreo'): string[] {
  const formas: string[] = [];
  if (lengua === 'griego' && /[\u0370-\u03ff\u1f00-\u1fff]/.test(lema)) {
    const trozos = trozosGriego(lema.split(/\s+/)[0]);
    if (trozos.length) {
      const academica = sinLargas(trozos.map((t) => t.latin).join(''));
      const tildada = sinLargas(trozos.map(conTilde).join(''));
      formas.push(academica, tildada, espanola(tildada));
    }
  } else if (lengua === 'hebreo' && translit) {
    const base = translit
      .toLowerCase()
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .replace(/[ʼʾʿ'’`]/g, '');
    formas.push(base);
    if (/ch/.test(base)) formas.push(base.replace(/ch/g, 'j'), base.replace(/ch/g, 'h'));
    if (/^y/.test(base)) formas.push(base.replace(/^y/, 'i'));
  }
  const ya = new Set([translit.toLowerCase()]);
  return formas.filter((f) => f && /^[a-záéíóúýñ-]+$/.test(f) && !ya.has(f) && (ya.add(f), true)).slice(0, 4);
}
