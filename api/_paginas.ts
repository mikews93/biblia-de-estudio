// Páginas en HTML para buscadores y asistentes de IA (api/pagina.ts): versículo, palabra original (concordancia),
// ficha de persona o lugar, artículo del diccionario y lugares de un capítulo. Cada página es la app (app.html) con el
// contenido escrito en el HTML, para que Google y los asistentes que no ejecutan JavaScript lo lean. La app lo tapa al
// cargar (html.js .seo) y muestra la misma información en su pantalla.
//
// Solo se usan fuentes libres: RV1909, RV1865, RVG, BES, PDT y BLM; griego y hebreo de STEPBible; referencias de
// OpenBible; comentarios de dominio público traducidos de antemano y Tyndale Open Study Notes (CC BY-SA); UBS y el
// diccionario Aquifer/Tyndale en español (CC BY-SA). Las versiones con derechos (NBLA, NVI, LBLA, NTV) nunca van aquí.
//
// Todo se lee de los archivos estáticos de la misma app (/data, /comentarios) con la función `leer`, así la
// compilación no crece y la función no lleva archivos propios.

import { ETIQUETA, type EstudioCompartido, descripcion, textoPlano } from '../src/lib/estudioCompartidoTexto';
import { fichaHref, fichaId } from '../src/lib/fichaRuta';
import { BOOK_SLUGS, bookIdFromParam } from '../src/lib/routes';
import { grafias } from './_grafias';

export const SITIO = 'https://zarzabiblia.com';

export type Leer = (ruta: string) => Promise<unknown | null>;
type Libro = { id: string; name: string; abbr: string; chapters: number; testament: string };
type Versiculo = [number, string, ...unknown[]];
type Palabra = [string, string, string, string, string, string, string, string];
type Seccion = { desde: number; hasta: number; titulo?: string; partes: string[]; es?: (string | null)[] | null };

export type Pagina = {
  titulo: string;
  descripcion: string;
  ruta: string;
  cuerpo: string;
  ld: object[];
  tipo?: string;
  noindex?: boolean;
  /** La imagen de la vista previa (WhatsApp, Instagram, Facebook), 1200 × 630; si no, el logo. */
  imagen?: string;
  /** Ancho y alto de imagen, si no es 1200 × 630 (los retratos son cuadrados). */
  imagenTam?: [number, number];
};

/** Versiones libres que se pueden publicar; el orden es el de la página. */
const LIBRES: [string, string][] = [
  ['pdt', 'Palabra de Dios para ti'],
  ['bes', 'La Biblia en Español Sencillo'],
  ['blm', 'Santa Biblia libre para el mundo'],
  ['rvg', 'Reina Valera Gómez'],
  ['rv1865', 'Reina-Valera 1865'],
];

/** Comentarios traducidos de antemano que se citan en la página del versículo. */
const COMENTARIOS: [string, string, string][] = [
  ['tosn', 'Notas de estudio de Tyndale', 'Tyndale Open Study Notes, CC BY-SA 4.0'],
  ['jfb', 'Jamieson, Fausset y Brown', 'dominio público'],
  ['mhc', 'Matthew Henry', 'dominio público'],
  ['clarke', 'Adam Clarke', 'dominio público'],
];

export const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const recorte = (s: string, n: number) => (s.length <= n ? s : s.slice(0, s.lastIndexOf(' ', n) > n * 0.6 ? s.lastIndexOf(' ', n) : n) + '…');

let librosCache: Promise<Libro[]> | null = null;
async function libros(leer: Leer): Promise<Libro[]> {
  if (!librosCache) {
    librosCache = leer('/data/books.json').then((b) => (b as Libro[]) ?? []);
    librosCache.then((b) => !b.length && (librosCache = null));
  }
  return librosCache;
}

const nombreDe = (ls: Libro[], id: string) => ls.find((b) => b.id === id)?.name ?? id;
export const rutaVers = (id: string, c: number, v?: number) => `/${BOOK_SLUGS[id] ?? id}/${c}${v ? `/${v}` : ''}`;

/** «jhn.3.16» o «jhn.3.16-jhn.3.18» → [libro, cap, vers, versFinal]. */
function partirRef(ref: string): [string, number, number, number] | null {
  const m = /^([1-3]?[a-z]+)\.(\d+)\.(\d+)(?:-[1-3]?[a-z]+\.(\d+)\.(\d+))?$/.exec(ref);
  if (!m) return null;
  return [m[1], +m[2], +m[3], m[4] && +m[4] === +m[2] ? +m[5] : +m[3]];
}

function citaTexto(ls: Libro[], ref: string) {
  const p = partirRef(ref);
  if (!p) return ref;
  const [b, c, v, h] = p;
  return `${nombreDe(ls, b)} ${c}:${v}${h !== v ? `-${h}` : ''}`;
}

/** El markdown sencillo de comentarios y diccionarios (##, **, *, ⟦jhn.3.16⟧, ⟦d:id|texto⟧) a HTML. */
export function markdown(ls: Libro[], texto: string) {
  const enLinea = (s: string) =>
    esc(s)
      .replace(/⟦d:([^|⟧]+)\|([^⟧]+)⟧/g, (_, id, t) => `<a href="/diccionario/${esc(id)}">${t}</a>`)
      .replace(/⟦([^⟧]+)⟧/g, (_, ref: string) => {
        const p = partirRef(ref);
        return p ? `<a href="${rutaVers(p[0], p[1], p[2])}">${esc(citaTexto(ls, ref))}</a>` : esc(ref);
      })
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>');
  return texto
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => (p.startsWith('## ') ? `<h4>${enLinea(p.slice(3))}</h4>` : p.startsWith('# ') ? `<h4>${enLinea(p.slice(2))}</h4>` : `<p>${enLinea(p)}</p>`))
    .join('');
}

const migas = (items: [string, string][]) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, ruta], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITIO + ruta })),
});

async function versos(leer: Leer, version: string, b: string, c: number) {
  return ((await leer(`/data/text/${version}/${b}/${c}.json`)) as Versiculo[] | null) ?? [];
}
const textoDe = (vs: Versiculo[], v: number) => vs.find((x) => x[0] === v)?.[1] ?? '';

/** Lo que un comentario dice de un versículo.
 *  Notas por versículo (Tyndale, JFB, Clarke): los párrafos que abren con «**28.**», «**10:27-29**» o «**27-29.**» y
 *  cubren el versículo; gana la nota más ajustada y se dejan fuera las de más de 8 versículos (resúmenes del capítulo).
 *  Matthew Henry comenta por secciones largas: solo los párrafos que citan el versículo (⟦jhn.10.28⟧). */
export function comentarioDel(secciones: Seccion[], b: string, c: number, v: number, porVersiculo: boolean): string[] {
  const parrafos = secciones
    .filter((s) => porVersiculo || s.desde > 0)
    .flatMap((s) => (s.es ?? []).filter((p): p is string => !!p).join('\n\n').split(porVersiculo ? /\n+/ : /\n{2,}/));
  if (porVersiculo) {
    const notas: [number, string[]][] = [];
    let actual: string[] | null = null;
    for (const p of parrafos) {
      const m = /^(?:\*\*)?(?:\d+:)?(\d+)(?:\s*[-–]\s*(?:\d+:)?(\d+))?(?:\.\s|[.\s]*\*\*)/.exec(p.trim());
      if (m) {
        const desde = +m[1];
        const hasta = +(m[2] ?? m[1]);
        actual = desde <= v && v <= hasta && hasta - desde < 8 ? [] : null;
        if (actual) notas.push([hasta - desde, actual]);
      }
      if (actual) actual.push(p);
    }
    notas.sort((x, y) => x[0] - y[0]);
    return notas.length ? notas.filter((n) => n[0] === notas[0][0]).flatMap((n) => n[1]) : [];
  }
  const cita = new RegExp(`⟦${b}\\.${c}\\.(\\d+)(?:-${b}\\.${c}\\.(\\d+))?⟧`, 'g');
  return parrafos
    .filter((p) => [...p.matchAll(cita)].some((m) => +m[1] <= v && v <= +(m[2] ?? m[1])))
    .slice(0, 2);
}

// ─── Versículo ──────────────────────────────────────────────────────────────────────────────────────────────────

export async function paginaVersiculo(leer: Leer, libroParam: string, c: number, v: number): Promise<Pagina | null> {
  const ls = await libros(leer);
  const b = bookIdFromParam(libroParam);
  const libro = ls.find((x) => x.id === b);
  if (!libro || c < 1 || c > libro.chapters) return null;
  const [rv, inter, xrefs, fichas, dicc, lugares, ...otras] = await Promise.all([
    versos(leer, 'rv1909', b, c),
    leer(`/data/interlinear/${b}/${c}.json`) as Promise<Record<string, Palabra[]> | null>,
    leer(`/data/xrefs/${b}/${c}.json`) as Promise<Record<string, [string, number][]> | null>,
    leer(`/data/fichas/cap/${b}/${c}.json`) as Promise<[string, string, string, number[], string[]][] | null>,
    leer(`/data/diccionario-es/cap/${b}/${c}.json`) as Promise<Record<string, [string, string, string][]> | null>,
    leer(`/data/places/${b}/${c}.json`) as Promise<{ name: string; verses: number[] }[] | null>,
    ...LIBRES.map(([id]) => versos(leer, id, b, c)),
    ...COMENTARIOS.map(([id]) => leer(`/comentarios/${id}/${b}/${c}.json.gz`) as Promise<Seccion[] | null>),
  ]);
  const texto = textoDe(rv, v);
  if (!texto) return null;
  const versiones = otras.slice(0, LIBRES.length) as Versiculo[][];
  const comentarios = otras.slice(LIBRES.length) as (Seccion[] | null)[];
  const nombre = libro.name;
  const ref = `${nombre} ${c}:${v}`;
  const ruta = rutaVers(b, c, v);
  const ultimo = rv[rv.length - 1]?.[0] ?? v;

  let cuerpo = `<p><small><a href="${rutaVers(b, c)}">${esc(nombre)} ${c}</a></small></p>`;
  cuerpo += `<h1>${esc(ref)}</h1><blockquote><p>${esc(texto)}</p><footer>${esc(ref)}, Reina-Valera 1909</footer></blockquote>`;

  const enOtras = LIBRES.map(([id, n], i) => [id, n, textoDe(versiones[i], v)] as const).filter(([, , t]) => t);
  if (enOtras.length) {
    cuerpo += `<h2>${esc(ref)} en otras versiones</h2><dl>`;
    cuerpo += enOtras.map(([id, n, t]) => `<dt>${esc(n)} (${id.toUpperCase()})</dt><dd>${esc(t)}</dd>`).join('');
    cuerpo += '</dl>';
  }

  const palabras = inter?.[String(v)] ?? [];
  if (palabras.length) {
    const lengua = libro.testament === 'AT' ? 'hebreo' : 'griego';
    cuerpo += `<h2>${esc(ref)} en ${lengua}, palabra por palabra</h2><table><thead><tr><th>Original</th><th>Se lee</th><th>Español</th><th>Forma base</th><th>Strong</th></tr></thead><tbody>`;
    cuerpo += palabras
      .map(
        (p) =>
          `<tr><td lang="${lengua === 'griego' ? 'grc' : 'he'}">${esc(p[0])}</td><td>${esc(p[1])}</td><td>${esc(p[2])}</td>` +
          `<td lang="${lengua === 'griego' ? 'grc' : 'he'}">${esc(p[4])}</td><td><a href="/concordancia/${esc(p[6])}">${esc(p[6])}</a></td></tr>`,
      )
      .join('');
    cuerpo += '</tbody></table>';
  }

  const antes = textoDe(rv, v - 1);
  const despues = textoDe(rv, v + 1);
  if (antes || despues) {
    cuerpo += `<h2>Contexto</h2>`;
    if (antes) cuerpo += `<p><a href="${rutaVers(b, c, v - 1)}"><sup>${v - 1}</sup></a> ${esc(antes)}</p>`;
    cuerpo += `<p><sup>${v}</sup> <strong>${esc(texto)}</strong></p>`;
    if (despues) cuerpo += `<p><a href="${rutaVers(b, c, v + 1)}"><sup>${v + 1}</sup></a> ${esc(despues)}</p>`;
  }

  const refs = (xrefs?.[String(v)] ?? []).slice(0, 8);
  if (refs.length) {
    const textos = await Promise.all(
      refs.map(async ([r]) => {
        const p = partirRef(r);
        if (!p) return '';
        return textoDe(await versos(leer, 'rv1909', p[0], p[1]), p[2]);
      }),
    );
    cuerpo += `<h2>Referencias cruzadas de ${esc(ref)}</h2><ul>`;
    cuerpo += refs
      .map(([r], i) => {
        const p = partirRef(r);
        if (!p) return '';
        return `<li><a href="${rutaVers(p[0], p[1], p[2])}">${esc(citaTexto(ls, r))}</a>${textos[i] ? `: ${esc(textos[i])}` : ''}</li>`;
      })
      .join('');
    cuerpo += '</ul>';
  }

  const notas = COMENTARIOS.map(([id, n, credito], i) => {
    const partes = comentarioDel(comentarios[i] ?? [], b, c, v, id !== 'mhc');
    return partes.length ? `<h3>${esc(n)}</h3>${markdown(ls, recorte(partes.join('\n\n'), 2400))}<p><small>${esc(credito)}</small></p>` : '';
  }).filter(Boolean);
  if (notas.length) cuerpo += `<h2>Comentario de ${esc(ref)}</h2>${notas.join('')}`;

  const personas = (fichas ?? []).filter((f) => f[3].includes(v));
  const articulos = dicc?.[String(v)] ?? [];
  const sitios = (lugares ?? []).filter((l) => l.verses?.includes(v));
  if (personas.length || articulos.length || sitios.length) {
    cuerpo += '<h2>Personas, lugares y temas</h2><ul>';
    cuerpo += personas.map((f) => `<li><a href="${esc(fichaHref({ id: f[0], nombre: f[1] }))}">${esc(f[1])}</a> (${f[2] === 'l' ? 'lugar' : 'persona'})</li>`).join('');
    cuerpo += articulos.map((a) => `<li><a href="/diccionario/${esc(a[0])}">${esc(a[1])}</a> (diccionario bíblico)</li>`).join('');
    if (sitios.length) cuerpo += `<li><a href="/mapa/${BOOK_SLUGS[b] ?? b}/${c}">Mapa de ${esc(nombre)} ${c}</a>: ${sitios.map((l) => esc(l.name)).join(', ')}</li>`;
    cuerpo += '</ul>';
  }

  const nav: string[] = [];
  if (v > 1) nav.push(`<a href="${rutaVers(b, c, v - 1)}">‹ ${esc(nombre)} ${c}:${v - 1}</a>`);
  nav.push(`<a href="${rutaVers(b, c)}">${esc(nombre)} ${c} completo</a>`);
  if (v < ultimo) nav.push(`<a href="${rutaVers(b, c, v + 1)}">${esc(nombre)} ${c}:${v + 1} ›</a>`);
  cuerpo += `<nav>${nav.join(' ')}</nav>`;
  cuerpo += `<p><small>Texto bíblico: Reina-Valera 1909 y las versiones libres nombradas. Griego y hebreo: STEPBible (CC BY 4.0). Referencias: OpenBible.info (CC BY). En Zarza puedes leer ${esc(ref)} también en NBLA, NVI y otras versiones, escucharlo y estudiarlo con IA.</small></p>`;

  const ld = [
    migas([
      ['Zarza', '/'],
      [nombre, rutaVers(b, 1)],
      [`${nombre} ${c}`, rutaVers(b, c)],
      [ref, ruta],
    ]),
    {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: ref,
      url: SITIO + ruta,
      inLanguage: 'es',
      mainEntity: {
        '@type': 'Quotation',
        text: texto,
        isPartOf: { '@type': 'Book', name: 'La Santa Biblia, Reina-Valera 1909', inLanguage: 'es' },
      },
    },
  ];
  const inicio = recorte(texto, 70);
  return {
    titulo: `${ref} · ${inicio}`,
    descripcion: `${ref}: «${recorte(texto, 140)}» Compara versiones, mira el ${libro.testament === 'AT' ? 'hebreo' : 'griego'} palabra por palabra, referencias y comentario.`,
    ruta,
    cuerpo,
    ld,
    tipo: 'article',
  };
}

// ─── Palabra original (concordancia) ─────────────────────────────────────────────────────────────────────────────

type Concordancia = { lemma: string; meaning: string; translit: string; related: string[]; uses: [string, string, string][] };
type Lexico = { l: string; s: [string[], string, string, string, Record<string, string>][] }[];

export function strongDe(param: string) {
  // Los números llevan a veces una letra que distingue sentidos, en mayúscula (G3004G) o minúscula (H2148z)
  const m = /^([gGhH])0*(\d{1,5})([a-zA-Z]?)$/.exec(param.trim());
  return m ? `${m[1].toUpperCase()}${m[2].padStart(4, '0')}${m[3]}` : null;
}

export async function paginaPalabra(leer: Leer, param: string): Promise<Pagina | null> {
  const strong = strongDe(param);
  if (!strong) return null;
  const ls = await libros(leer);
  const [conc, lex] = await Promise.all([
    leer(`/data/concordance/${strong}.json`) as Promise<Concordancia | null>,
    leer(`/data/lexico/${strong.replace(/[A-Za-z]$/, '')}.json`) as Promise<Lexico | null>,
  ]);
  if (!conc || !conc.uses?.length) return null;
  const lengua = strong.startsWith('G') ? 'griego' : 'hebreo';
  const lang = lengua === 'griego' ? 'grc' : 'he';
  const lema = conc.lemma;
  const translit = conc.translit || conc.uses[0]?.[1] || '';
  // Otras formas de escribirla (katalyma, katályma…): la principal va en el título; todas, en el texto y en los datos
  const otras = grafias(lema, translit, lengua);
  const nombres = [translit, otras[0]].filter(Boolean).join(' o ');
  const ruta = `/concordancia/${strong}`;
  const numero = `${strong[0]}${parseInt(strong.slice(1), 10)}`;

  const glosas = new Map<string, number>();
  for (const [, , g] of conc.uses) glosas.set(g, (glosas.get(g) ?? 0) + 1);
  const principales = [...glosas.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12);

  let cuerpo = `<p><small>Palabra ${esc(lengua)} · Strong ${esc(numero)}</small></p>`;
  cuerpo += `<h1><span lang="${lang}">${esc(lema)}</span>${nombres ? ` (${esc(nombres)})` : ''}: significado en ${esc(lengua)}</h1>`;
  if (otras.length) cuerpo += `<p>También se escribe ${otras.map((o) => `<em>${esc(o)}</em>`).join(', ')}.</p>`;
  const sentidos = (lex ?? []).flatMap((e) => e.s.map((s) => ({ l: e.l, glosas: s[0], def: s[1], nota: s[2] })));
  if (sentidos.length) {
    cuerpo += '<h2>Qué significa</h2><ol>';
    cuerpo += sentidos
      .slice(0, 8)
      .map(
        (s) =>
          `<li><strong>${esc(s.glosas.join(', '))}</strong>: ${esc(s.def)}${s.nota ? `${markdown(ls, recorte(s.nota, 900))}` : ''}</li>`,
      )
      .join('');
    cuerpo += `</ol><p><small>Diccionario ${lengua === 'griego' ? 'del Nuevo Testamento griego' : 'de hebreo bíblico'} de las Sociedades Bíblicas Unidas (CC BY-SA 4.0).</small></p>`;
  } else if (conc.meaning) {
    cuerpo += `<p>Sentido básico: ${esc(conc.meaning)}.</p>`;
  }
  cuerpo += `<h2>Cómo se traduce</h2><p>Aparece ${conc.uses.length} ${conc.uses.length === 1 ? 'vez' : 'veces'} en la Biblia. Se traduce como: `;
  cuerpo += principales.map(([g, n]) => `«${esc(g)}» (${n})`).join(', ') + '.</p>';

  const muestra = conc.uses.slice(0, 120);
  const textos = await Promise.all(
    muestra.slice(0, 30).map(async ([r]) => {
      const p = partirRef(r);
      return p ? textoDe(await versos(leer, 'rv1909', p[0], p[1]), p[2]) : '';
    }),
  );
  cuerpo += `<h2>Dónde aparece</h2><ul>`;
  cuerpo += muestra
    .map(([r, forma, g], i) => {
      const p = partirRef(r);
      if (!p) return '';
      const t = textos[i] ? `: ${esc(textos[i])}` : '';
      return `<li><a href="${rutaVers(p[0], p[1], p[2])}">${esc(citaTexto(ls, r))}</a> <span lang="${lang}">${esc(forma)}</span> «${esc(g)}»${t}</li>`;
    })
    .join('');
  cuerpo += `</ul>${conc.uses.length > muestra.length ? `<p>Y ${conc.uses.length - muestra.length} más en Zarza.</p>` : ''}`;
  if (conc.related?.length) {
    cuerpo += `<h2>Palabras relacionadas</h2><p>${conc.related
      .map((r) => strongDe(r))
      .filter(Boolean)
      .map((r) => `<a href="/concordancia/${r}">${r}</a>`)
      .join(' ')}</p>`;
  }
  cuerpo += `<p><small>Texto original y glosas: STEPBible, Tyndale House (CC BY 4.0).</small></p>`;

  const sentido = sentidos[0]?.glosas.join(', ') || principales.map(([g]) => g).slice(0, 3).join(', ');
  return {
    titulo: `${lema}${nombres ? ` (${nombres})` : ''}: significado en ${lengua} · ${numero}`,
    descripcion: `Qué significa ${lema}${nombres ? ` (${nombres})` : ''} en el ${lengua} de la Biblia: ${recorte(sentido, 80)}. Aparece ${conc.uses.length} ${conc.uses.length === 1 ? 'vez' : 'veces'}; todos los versículos y cómo se traduce.${otras.length > 1 ? ` También se escribe ${otras.slice(1).join(', ')}.` : ''}`,
    ruta,
    cuerpo,
    ld: [
      migas([
        ['Zarza', '/'],
        [`${lema} (${numero})`, ruta],
      ]),
      {
        '@context': 'https://schema.org',
        '@type': 'DefinedTerm',
        name: lema,
        alternateName: [translit, ...otras].filter(Boolean).length ? [translit, ...otras].filter(Boolean) : undefined,
        termCode: numero,
        description: sentido,
        inLanguage: lang,
        url: SITIO + ruta,
        inDefinedTermSet: { '@type': 'DefinedTermSet', name: `Concordancia ${lengua} de Strong` },
      },
    ],
  };
}

// ─── Ficha de persona o lugar ────────────────────────────────────────────────────────────────────────────────────

type Ficha = {
  id: string;
  nombre: string;
  tipo: 'm' | 'f' | 'l' | string;
  otros?: string[];
  original?: [string, string][];
  citas?: [string, [number, number[]][]][];
  menciones?: number;
  claves?: [string, string][];
  es?: string;
  breve?: string;
  epoca?: string;
  rol?: string;
  tribu?: string;
  familia?: Partial<Record<'padres' | 'hermanos' | 'conyuges' | 'hijos', { id: string; nombre: string; tipo?: string }[]>>;
  lugares?: { id: string; nombre: string }[];
  junto?: { id: string; nombre: string }[];
  lecciones?: Record<'virtudes' | 'caidas' | 'aprender', { t: string; ref: string; v: string }[]>;
  aspecto?: { t: string; ref: string; v: string };
  retrato?: boolean;
};

const LECCIONES_TITULO = { virtudes: 'Virtudes', caidas: 'Caídas y consecuencias', aprender: 'Qué aprender' } as const;

/** «¿Quién fue David en la Biblia?» */
const preguntaQuienFue = (f: Ficha) => `¿${f.tipo === 'g' ? 'Quiénes fueron' : 'Quién fue'} ${f.nombre} en la Biblia?`;

/** param: «h1732-david» (la dirección que enlaza la app) o «h1732». La canónica lleva el nombre: api/pagina.ts lleva
 *  ahí con 301 cualquier otra forma, para que Google junte en una sola página lo que enlazan la app y las demás. */
export async function paginaFicha(leer: Leer, param: string): Promise<Pagina | null> {
  const id = fichaId(param);
  if (!/^[a-z]\d{4}[a-z]?$/.test(id)) return null;
  const ls = await libros(leer);
  const f = (await leer(`/data/fichas/f/${id}.json`)) as Ficha | null;
  if (!f) return null;
  const lugar = f.tipo === 'l';
  const ruta = fichaHref({ id, nombre: f.nombre });
  const persona = f.tipo === 'm' || f.tipo === 'f';
  let cuerpo = lugar
    ? `<p><small>Lugar de la Biblia</small></p><h1>${esc(f.nombre)}</h1>`
    : `<p><small><a href="/personajes">Personajes de la Biblia</a></small></p><h1>${esc(preguntaQuienFue(f))}</h1>`;
  if (f.breve) cuerpo += `<p><strong>${esc(f.breve)}</strong></p>`;
  if (f.retrato) cuerpo += `<p><img src="/retratos/${id}.webp" width="320" height="320" alt="Retrato en acuarela de ${esc(f.nombre)}" loading="lazy" /></p>`;
  if (f.aspecto) {
    const p = partirRef(f.aspecto.ref);
    const cita = p ? `<a href="${rutaVers(p[0], p[1], p[2])}">${esc(citaTexto(ls, f.aspecto.ref))}</a>` : esc(f.aspecto.ref);
    cuerpo += `<h2>Cómo era ${esc(f.nombre)} según la Biblia</h2><p>${esc(f.aspecto.t)} <small>(${cita}: «${esc(f.aspecto.v)}»)</small></p>`;
  }
  if (f.retrato) cuerpo += `<p><small>${f.aspecto ? 'El retrato es una acuarela imaginada a partir de este texto y de su época.' : 'La Biblia no describe su rostro: el retrato es una acuarela imaginada según su época y su historia.'}</small></p>`;
  const datos: string[] = [];
  if (f.otros?.length) datos.push(`<li>También llamado: ${esc(f.otros.join(', '))}</li>`);
  if (f.original?.length) datos.push(`<li>En el original: ${f.original.map(([o, en]) => `${esc(o)}${en ? ` (${esc(en)})` : ''}`).join(', ')}</li>`);
  if (f.rol) datos.push(`<li>Papel: ${esc(f.rol)}</li>`);
  if (f.epoca) datos.push(`<li>Época: ${esc(f.epoca)}</li>`);
  if (f.tribu) datos.push(`<li>Tribu: ${esc(f.tribu)}</li>`);
  if (f.menciones) datos.push(`<li>Se menciona en ${f.menciones} ${f.menciones === 1 ? 'versículo' : 'versículos'}</li>`);
  if (datos.length) cuerpo += `<ul>${datos.join('')}</ul>`;
  // Familia en frases: es lo que más se pregunta de los personajes conocidos («padre de Abraham», «de qué tribu era
  // David», «padres del rey David») y la app lo muestra en su pantalla, pero no estaba en esta página.
  const fam = !lugar && f.familia && !Array.isArray(f.familia) ? f.familia : null;
  const lista = (xs: { id: string; nombre: string }[], max = 12) =>
    xs.slice(0, max).map((x) => `<a href="${esc(fichaHref(x))}">${esc(x.nombre)}</a>`).join(', ') + (xs.length > max ? ` y ${xs.length - max} más` : '');
  const nombresDe = (xs: { nombre: string }[], max = 12) => {
    const n = xs.slice(0, max).map((x) => x.nombre);
    return n.length > 1 ? `${n.slice(0, -1).join(', ')} y ${n[n.length - 1]}` : (n[0] ?? '');
  };
  const familiaFaq: [string, string][] = [];
  if (fam && (fam.padres?.length || fam.conyuges?.length || fam.hijos?.length || fam.hermanos?.length)) {
    const filas: string[] = [];
    if (fam.padres?.length) {
      filas.push(`<li>${fam.padres.length > 1 ? 'Padres' : 'Padre o madre'}: ${lista(fam.padres)}</li>`);
      familiaFaq.push([`¿Quiénes fueron los padres de ${f.nombre}?`, `Según la Biblia, ${f.nombre} fue hijo${f.tipo === 'f' ? 'a' : ''} de ${nombresDe(fam.padres)}.`]);
    }
    if (fam.conyuges?.length) {
      filas.push(`<li>${fam.conyuges.length > 1 ? 'Esposas o esposos' : f.tipo === 'f' ? 'Esposo' : 'Esposa'}: ${lista(fam.conyuges)}</li>`);
      familiaFaq.push([`¿Con quién se casó ${f.nombre}?`, `La Biblia nombra como ${f.tipo === 'f' ? 'esposo' : fam.conyuges.length > 1 ? 'esposas' : 'esposa'} de ${f.nombre} a ${nombresDe(fam.conyuges)}.`]);
    }
    if (fam.hijos?.length) {
      filas.push(`<li>Hijos: ${lista(fam.hijos, 20)}</li>`);
      familiaFaq.push([`¿Quiénes fueron los hijos de ${f.nombre}?`, `La Biblia nombra ${fam.hijos.length === 1 ? 'a un hijo' : `${fam.hijos.length} hijos`} de ${f.nombre}: ${nombresDe(fam.hijos, 20)}${fam.hijos.length > 20 ? ' y otros' : ''}.`]);
    }
    if (fam.hermanos?.length) filas.push(`<li>Hermanos: ${lista(fam.hermanos)}</li>`);
    cuerpo += `<h2>La familia de ${esc(f.nombre)}</h2><ul>${filas.join('')}</ul>`;
  }
  if (!lugar && f.tribu && /^tribu de /i.test(f.tribu)) familiaFaq.push([`¿De qué tribu era ${f.nombre}?`, `${f.nombre} era de la ${f.tribu.charAt(0).toLowerCase()}${f.tribu.slice(1)}.`]);
  if (f.es) cuerpo += `<h2>${lugar ? 'Qué fue este lugar' : `${f.tipo === 'g' ? 'Quiénes fueron' : 'Quién fue'} ${esc(f.nombre)}`}</h2>${markdown(ls, f.es)}`;
  const lecciones = f.lecciones;
  if (lecciones) {
    cuerpo += `<h2>Lecciones de la vida de ${esc(f.nombre)}</h2>`;
    for (const k of ['virtudes', 'caidas', 'aprender'] as const) {
      if (!lecciones[k]?.length) continue;
      cuerpo += `<h3>${LECCIONES_TITULO[k]}</h3><ul>`;
      cuerpo += lecciones[k]
        .map((l) => {
          const p = partirRef(l.ref);
          const cita = p ? `<a href="${rutaVers(p[0], p[1], p[2])}">${esc(citaTexto(ls, l.ref))}</a>` : esc(l.ref);
          return `<li>${esc(l.t)} <small>(${cita}: «${esc(l.v)}»)</small></li>`;
        })
        .join('');
      cuerpo += '</ul>';
    }
  }
  if (f.claves?.length) {
    cuerpo += `<h2>Versículos clave</h2><ul>`;
    cuerpo += f.claves
      .map(([r, t]) => {
        const p = partirRef(r);
        return p ? `<li><a href="${rutaVers(p[0], p[1], p[2])}">${esc(citaTexto(ls, r))}</a>: ${esc(t)}</li>` : '';
      })
      .join('');
    cuerpo += '</ul>';
  }
  if (f.citas?.length) {
    cuerpo += `<h2>Dónde aparece</h2><p>`;
    cuerpo += f.citas
      .slice(0, 40)
      .map(([b, caps]) => `${esc(nombreDe(ls, b))} ${caps.map(([c]) => `<a href="${rutaVers(b, c)}">${c}</a>`).join(', ')}`)
      .join('; ');
    cuerpo += '</p>';
  }
  const relacionados = [...(f.junto ?? []).slice(0, 12), ...(f.lugares ?? []).slice(0, 8)];
  if (relacionados.length) {
    cuerpo += `<h2>${lugar ? 'Relacionado' : 'Personas y lugares relacionados'}</h2><p>`;
    cuerpo += relacionados.map((r) => `<a href="${esc(fichaHref(r))}">${esc(r.nombre)}</a>`).join(', ');
    cuerpo += '</p>';
  }
  cuerpo += `<p><small>Datos de STEPBible TIPNR (CC BY 4.0), Theographic y OpenBible.info. Descripción traducida por Zarza.</small></p>`;
  const desc = f.breve ? `${f.nombre}: ${f.breve}.` : `${f.nombre} en la Biblia.`;
  const plano = f.es ? f.es.replace(/⟦[^⟧]*⟧|[*#]/g, '').replace(/\(\s*\)/g, '').replace(/\s+([.,;])/g, '$1').replace(/\s+/g, ' ').trim() : '';
  // Preguntas frecuentes: quién fue (y, con lecciones, qué virtudes tuvo, en qué falló y qué enseña su vida)
  const faq: [string, string][] = [];
  if (!lugar && (plano || f.breve)) faq.push([preguntaQuienFue(f), recorte(`${f.breve ? `${f.breve}. ` : ''}${plano}`, 600)]);
  faq.push(...familiaFaq);
  if (lecciones?.virtudes?.length) faq.push([`¿Qué virtudes tuvo ${f.nombre}?`, lecciones.virtudes.map((l) => l.t).join(' ')]);
  if (lecciones?.caidas?.length) faq.push([`¿En qué falló ${f.nombre}?`, lecciones.caidas.map((l) => l.t).join(' ')]);
  if (lecciones?.aprender?.length) faq.push([`¿Qué nos enseña la vida de ${f.nombre}?`, lecciones.aprender.map((l) => l.t).join(' ')]);
  if (f.aspecto) faq.push([`¿Cómo era ${f.nombre} físicamente según la Biblia?`, `${f.aspecto.t} (${citaTexto(ls, f.aspecto.ref)})`]);
  return {
    ...(f.retrato ? { imagen: `/retratos/${id}.webp`, imagenTam: [640, 640] as [number, number] } : {}),
    titulo: lugar ? `${f.nombre}: dónde estaba y qué pasó allí según la Biblia` : preguntaQuienFue(f),
    descripcion: recorte(`${desc} ${plano}`, 158),
    ruta,
    cuerpo,
    ld: [
      migas(
        persona
          ? [
              ['Zarza', '/'],
              ['Personajes de la Biblia', '/personajes'],
              [f.nombre, ruta],
            ]
          : [
              ['Zarza', '/'],
              [f.nombre, ruta],
            ],
      ),
      ...(faq.length
        ? [
            {
              '@context': 'https://schema.org',
              '@type': 'FAQPage',
              mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
            },
          ]
        : []),
      {
        '@context': 'https://schema.org',
        '@type': lugar ? 'Place' : 'Person',
        name: f.nombre,
        alternateName: f.otros?.length ? f.otros : undefined,
        description: f.breve || undefined,
        image: f.retrato ? `${SITIO}/retratos/${id}.webp` : undefined,
        url: SITIO + ruta,
      },
    ],
  };
}

// ─── Diccionario bíblico en español ──────────────────────────────────────────────────────────────────────────────

export async function paginaDiccionario(leer: Leer, id: string): Promise<Pagina | null> {
  if (!/^[\w-]{1,40}$/.test(id)) return null;
  const ls = await libros(leer);
  const a = (await leer(`/data/diccionario-es/a/${id}.json`)) as { t: string; x: string; tipo?: string } | null;
  if (!a) return null;
  const ruta = `/diccionario/${id}`;
  const plano = a.x.replace(/⟦d:[^|⟧]+\|([^⟧]+)⟧/g, '$1').replace(/⟦[^⟧]*⟧|[*#]/g, '').replace(/\s+/g, ' ').trim();
  const cuerpo =
    `<p><small>Diccionario bíblico</small></p><h1>${esc(a.t)}</h1>${markdown(ls, a.x)}` +
    `<p><small>Diccionario bíblico Aquifer en español, adaptación del Tyndale Open Bible Dictionary (CC BY-SA 4.0).</small></p>`;
  return {
    titulo: `${a.t}: qué significa en la Biblia`,
    descripcion: recorte(plano, 158),
    ruta,
    cuerpo,
    ld: [
      migas([
        ['Zarza', '/'],
        ['Diccionario', '/diccionario'],
        [a.t, ruta],
      ]),
      {
        '@context': 'https://schema.org',
        '@type': 'DefinedTerm',
        name: a.t,
        description: recorte(plano, 300),
        url: SITIO + ruta,
        inDefinedTermSet: { '@type': 'DefinedTermSet', name: 'Diccionario bíblico Aquifer' },
      },
    ],
  };
}

// ─── Lugares de un capítulo (mapa) ───────────────────────────────────────────────────────────────────────────────

type Lugar = { id: string; name: string; type?: string; lon: number; lat: number; verses: number[] };
const TIPOS_LUGAR: Record<string, string> = {
  settlement: 'ciudad o pueblo',
  region: 'región',
  river: 'río',
  mountain: 'monte',
  'body of water': 'mar o lago',
  island: 'isla',
  valley: 'valle',
  spring: 'manantial',
  road: 'camino',
};

export async function paginaMapa(leer: Leer, libroParam: string, c: number): Promise<Pagina | null> {
  const ls = await libros(leer);
  const b = bookIdFromParam(libroParam);
  const libro = ls.find((x) => x.id === b);
  if (!libro) return null;
  const [lugares, rv, ids] = await Promise.all([
    leer(`/data/places/${b}/${c}.json`) as Promise<Lugar[] | null>,
    versos(leer, 'rv1909', b, c),
    leer('/data/fichas/openbible.json') as Promise<Record<string, string> | null>,
  ]);
  if (!lugares?.length) return null;
  const ref = `${libro.name} ${c}`;
  const ruta = `/mapa/${BOOK_SLUGS[b] ?? b}/${c}`;
  let cuerpo = `<p><small><a href="${rutaVers(b, c)}">${esc(ref)}</a></small></p><h1>Mapa de ${esc(ref)}: los lugares del capítulo</h1><ul>`;
  cuerpo += lugares
    .map((l) => {
      const ficha = ids?.[l.id];
      const nombre = ficha ? `<a href="/ficha/${esc(ficha)}">${esc(l.name)}</a>` : esc(l.name);
      const vs = (l.verses ?? [])
        .map((v) => `<a href="${rutaVers(b, c, v)}">${c}:${v}</a>${textoDe(rv, v) ? ` «${esc(recorte(textoDe(rv, v), 120))}»` : ''}`)
        .join('; ');
      return `<li><strong>${nombre}</strong>${l.type ? ` (${esc(TIPOS_LUGAR[l.type] ?? l.type)})` : ''}, coordenadas ${l.lat.toFixed(3)}, ${l.lon.toFixed(3)}. ${vs}</li>`;
    })
    .join('');
  cuerpo += `</ul><p><small>Ubicaciones de OpenBible.info Bible Geocoding Data (CC BY 4.0). En Zarza el mapa sigue la lectura y el audio.</small></p>`;
  return {
    titulo: `Mapa de ${ref}: ${recorte(lugares.map((l) => l.name).join(', '), 60)}`,
    descripcion: recorte(`Dónde ocurre ${ref}: ${lugares.map((l) => l.name).join(', ')}. Ubicación de cada lugar y los versículos que lo nombran.`, 158),
    ruta,
    cuerpo,
    ld: [
      migas([
        ['Zarza', '/'],
        [ref, rutaVers(b, c)],
        [`Mapa de ${ref}`, ruta],
      ]),
      {
        '@context': 'https://schema.org',
        '@type': 'ItemList',
        name: `Lugares de ${ref}`,
        itemListElement: lugares.map((l, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          item: { '@type': 'Place', name: l.name, geo: { '@type': 'GeoCoordinates', latitude: l.lat, longitude: l.lon } },
        })),
      },
    ],
  };
}

// ─── Armar el HTML ───────────────────────────────────────────────────────────────────────────────────────────────

const ESTILO = `<style id="seo">
.seo{max-width:720px;margin:0 auto;padding:24px;font-family:Georgia,serif;color:#1F1B16;background:#FBF8F3;line-height:1.7}
.seo h1{font-size:28px;font-weight:normal}.seo h2{font-size:21px;font-weight:normal;margin-top:28px}.seo sup{color:#8A4B2A;font-weight:700;font-size:.7em}
.seo a{color:#8A4B2A}.seo small{color:#6B6358}.seo blockquote{margin:0;padding:8px 16px;border-left:3px solid #8A4B2A;font-size:20px}
.seo table{border-collapse:collapse;font-size:15px}.seo td,.seo th{padding:4px 8px;border-bottom:1px solid #E3E0DB;text-align:left}
.seo dt{font-weight:700;margin-top:8px}.seo dd{margin:0}.seo nav a{margin-right:16px}
</style>`;

/** La app (app.html) con el título, las metas y el contenido de la página. El contenido va junto a #root, no dentro, para
 *  que siga en el HTML cuando la app pinta su pantalla. */
export function armar(shell: string, p: Pagina) {
  const url = SITIO + p.ruta;
  const ld = p.ld.map((x) => `<script type="application/ld+json">${JSON.stringify(x).replace(/</g, '\\u003c')}</script>`).join('\n    ');
  const head =
    `<title>${esc(p.titulo)} · Zarza</title>\n` +
    `    <meta name="description" content="${esc(p.descripcion)}" />\n` +
    `    <link rel="canonical" href="${url}" />\n` +
    (p.noindex ? '    <meta name="robots" content="noindex" />\n' : '') +
    `    <meta property="og:title" content="${esc(p.titulo)}" />\n` +
    `    <meta property="og:description" content="${esc(p.descripcion)}" />\n` +
    `    <meta property="og:url" content="${url}" />\n` +
    `    <meta property="og:type" content="${p.tipo ?? 'website'}" />\n` +
    `    <meta property="og:site_name" content="Zarza" />\n` +
    (p.imagen
      ? `    <meta property="og:image" content="${SITIO}${p.imagen}" />\n` +
        `    <meta property="og:image:width" content="${(p.imagenTam ?? [1200, 630])[0]}" />\n    <meta property="og:image:height" content="${(p.imagenTam ?? [1200, 630])[1]}" />\n` +
        `    <meta property="og:image:alt" content="${esc(p.titulo)}" />\n` +
        `    <meta name="twitter:card" content="${p.imagenTam ? 'summary' : 'summary_large_image'}" />\n` +
        `    <meta name="twitter:title" content="${esc(p.titulo)}" />\n` +
        `    <meta name="twitter:description" content="${esc(p.descripcion)}" />\n` +
        `    <meta name="twitter:image" content="${SITIO}${p.imagen}" />\n`
      : `    <meta property="og:image" content="${SITIO}/logo512.png" />\n`) +
    `    <meta property="og:locale" content="es_ES" />\n    ${ld}\n    ${ESTILO}`;
  return shell
    .replace(/<title>[\s\S]*?<\/title>/, () => head)
    .replace('<div id="root"></div>', () => `<div id="root"></div><main class="seo">${p.cuerpo}</main>`);
}

// ─── Estudio compartido (zarzabiblia.com/e/<id>) ─────────────────────────────────────────────────────────────────

/**
 * Un estudio o una conversación con la IA que alguien compartió (api/_compartidos.ts). Lo importante aquí es la vista
 * previa de WhatsApp e Instagram: el título es la pregunta o el pasaje, y la descripción, la primera idea de la
 * respuesta. No se deja guardar en Google: es algo que una persona compartió, no una página de Zarza.
 */
export function paginaEstudio(e: EstudioCompartido): Pagina {
  const etiqueta = ETIQUETA[e.tipo];
  const titulo = e.tipo === 'pregunta' ? e.titulo : `${etiqueta}: ${e.titulo}`;
  const desc = descripcion(e.turnos) || `${etiqueta} en Zarza, con la Biblia y sus fuentes.`;
  const parrafos = (md: string) =>
    md
      .split(/\n{2,}/)
      .map((b) => textoPlano(b))
      .filter(Boolean)
      .map((b) => `<p>${esc(b)}</p>`)
      .join('');
  const cuerpo =
    `<p><small>${esc(etiqueta)}${e.autor ? ` · compartido por ${esc(e.autor)}` : ''}</small></p>` +
    `<h1>${esc(e.titulo)}</h1>` +
    e.turnos.map((t) => (t.role === 'user' ? `<blockquote>${esc(t.text)}</blockquote>` : parrafos(t.text))).join('') +
    `<p><small>Generado con IA a partir de la Biblia y las fuentes de Zarza.</small></p>`;
  return { titulo, descripcion: desc, ruta: `/e/${e.id}`, cuerpo, ld: [], tipo: 'article', noindex: true, imagen: '/og-estudio.png' };
}

// ─── Invitaciones (zarzabiblia.com/unirse/<código> y /pareja/unirse/<código>) ──────────────────────────────────────

/**
 * La vista previa de una invitación a un grupo en WhatsApp: el nombre del grupo y cuántos ya leen, en vez de la portada
 * de Zarza. Solo lo que la invitación ya enseña en la app; no se guarda en Google.
 */
export function paginaGrupo(g: { codigo: string; nombre: string; miembros: number }): Pagina {
  const ya = g.miembros > 1 ? ` ${g.miembros} personas ya leen juntas.` : '';
  return {
    titulo: `Te invitan a leer la Biblia en «${g.nombre}»`,
    descripcion: `Un grupo para leer la Biblia en Zarza: el mismo pasaje cada día, lo comentan y oran unos por otros.${ya}`,
    ruta: `/unirse/${g.codigo}`,
    cuerpo: `<h1>Te invitan a «${esc(g.nombre)}»</h1><p>Un grupo para leer la Biblia juntos en Zarza.</p>`,
    ld: [],
    noindex: true,
  };
}

/** La vista previa de la invitación de pareja: quién invita (solo su primer nombre) y qué es. */
export function paginaPareja(p: { codigo: string; nombre: string | null }): Pagina {
  const quien = p.nombre?.trim().split(/\s+/)[0];
  return {
    titulo: quien ? `${quien} te invita a hacer devocionales en pareja` : 'Te invitan a hacer devocionales en pareja',
    descripcion: 'Cinco minutos al día en Zarza: el mismo pasaje, una pregunta que cada uno responde y oración del uno por el otro. Solo ustedes dos lo ven.',
    ruta: `/pareja/unirse/${p.codigo}`,
    cuerpo: '<h1>Devocionales en pareja</h1><p>Cinco minutos al día, solo para ustedes dos.</p>',
    ld: [],
    noindex: true,
  };
}
