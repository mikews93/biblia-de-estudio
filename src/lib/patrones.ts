// «Descubrir»: análisis que abarcan toda la Biblia (pedido de Mike, 2026-12-13). La regla es que la app cuenta y la
// IA explica: las cifras salen de los datos que prepara pipeline/descubrir.py (edades y números de la RV1909,
// comprobados contra el texto) o de buscar en toda la RV1909, nunca de lo que la IA recuerde.
//
// La IA pide los datos con sus herramientas (api/_investigar.ts) y, para enseñar una gráfica, escribe en su propia
// línea la marca que la herramienta le dio, como ⦅edades:antes,despues|vida⦆. La app (components/Patron.tsx) dibuja
// la gráfica con los mismos datos, cada barra o parada con su versículo para tocarlo. El servidor quita las marcas que
// no salieron de una herramienta en esa respuesta.
//
// Este archivo lo usan la app y el servidor: no importa nada de React ni de Node.

export type Cifra = [number, string];
export type Persona = {
  id: string;
  nombre: string;
  grupo: Grupo;
  hijo?: Cifra;
  despues?: Cifra;
  /** [años, ref] o, si se calcula (Génesis 11: hijo + después), [años, ref del hijo, ref de después]. */
  vida?: [number, string] | [number, string, string];
  calculada?: boolean;
  nota?: string;
};
export type Grupo = "antes" | "despues" | "patriarcas" | "exodo" | "reyes";
export type Edades = { grupos: Record<Grupo, string>; personas: Persona[] };
/** [ref, valor, palabra que sigue a la cifra («años», «codos»)]. */
export type Numero = [string, number, string];

export const GRUPOS: Grupo[] = [
  "antes",
  "despues",
  "patriarcas",
  "exodo",
  "reyes",
];
export type Medida = "vida" | "hijo";

// ---------------------------------------------------------------- Marcas de gráfica

export type Grafica =
  | { tipo: "edades"; grupos: Grupo[]; medida: Medida }
  | { tipo: "contar"; palabras: string }
  | { tipo: "numero"; valor: number }
  | { tipo: "terminaciones"; desde: string; hasta: string }
  | { tipo: "recorrido"; tema: string; paradas: Parada[] };
export type Parada = { ref: string; nota: string };

/** Una marca sola en su línea: ⦅tipo:datos⦆. */
export const MARCA_GRAFICA = /^⦅([a-z]+):([^⦆\n]{1,1500})⦆$/;
const REF = /^[1-3]?[a-z]{2,3}\.\d{1,3}\.\d{1,3}$/;
const CAP = /^[1-3]?[a-z]{2,3}\.\d{1,3}$/;

/** Lo que va dentro de una nota o un tema: sin los signos que separan las partes de la marca. */
const limpio = (t: string, max: number) =>
  t
    .replace(/[⦅⦆|;~\n]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

export function marca(g: Grafica): string {
  switch (g.tipo) {
    case "edades":
      return `⦅edades:${g.grupos.join(",")}|${g.medida}⦆`;
    case "contar":
      return `⦅contar:${limpio(g.palabras, 80)}⦆`;
    case "numero":
      return `⦅numero:${g.valor}⦆`;
    case "terminaciones":
      return `⦅terminaciones:${g.desde}${g.hasta !== g.desde ? `-${g.hasta}` : ""}⦆`;
    case "recorrido":
      return `⦅recorrido:${limpio(g.tema, 60)}|${g.paradas.map((p) => `${p.ref}~${limpio(p.nota, 70)}`).join(";")}⦆`;
  }
}

/** La gráfica de una marca, o null si no es una marca válida. */
export function leerMarca(linea: string): Grafica | null {
  const m = linea.trim().match(MARCA_GRAFICA);
  if (!m) return null;
  const [, tipo, datos] = m;
  if (tipo === "edades") {
    const [g, medida] = datos.split("|");
    const grupos = g
      .split(",")
      .filter((x): x is Grupo => (GRUPOS as string[]).includes(x));
    if (!grupos.length || (medida !== "vida" && medida !== "hijo")) return null;
    return { tipo, grupos, medida };
  }
  if (tipo === "contar")
    return datos.trim() ? { tipo, palabras: datos.trim() } : null;
  if (tipo === "numero") {
    const valor = Number(datos);
    return Number.isInteger(valor) && valor > 1 ? { tipo, valor } : null;
  }
  if (tipo === "terminaciones") {
    const [desde, hasta = desde] = datos.split("-");
    return CAP.test(desde) && CAP.test(hasta) ? { tipo, desde, hasta } : null;
  }
  if (tipo === "recorrido") {
    const [tema, lista = ""] = datos.split("|");
    const paradas = lista
      .split(";")
      .map((p) => {
        const [ref, nota = ""] = p.split("~");
        return { ref: ref.trim(), nota: nota.trim() };
      })
      .filter((p) => REF.test(p.ref));
    return tema.trim() && paradas.length >= 2
      ? { tipo, tema: tema.trim(), paradas: paradas.slice(0, 12) }
      : null;
  }
  return null;
}

// ---------------------------------------------------------------- Imágenes como cita

/** Una acuarela de la app (pipeline/acuarelas) en su propia línea: ⦅imagen:flora-2.8⦆. La app la enseña como una cita,
 * con su nombre y su crédito (components/ImagenCita.tsx). */
export const MARCA_IMAGEN = /^⦅imagen:([a-z0-9][a-z0-9.-]{2,60})⦆$/;

export const marcaImagen = (id: string) => `⦅imagen:${id}⦆`;

/** El id de la acuarela de una marca, o null. */
export function leerImagen(linea: string): string | null {
  return linea.trim().match(MARCA_IMAGEN)?.[1] ?? null;
}

/** Quita del texto de la IA las marcas que no dio una herramienta en esta respuesta ni estaban ya en la conversación:
 * así ninguna gráfica sale de cifras inventadas. Las de imagen se quedan si la acuarela existe («imagenes»), y como
 * mucho tres por respuesta. */
export function soloMarcasDadas(
  texto: string,
  dadas: Set<string>,
  antes: string,
  imagenes?: Set<string>,
): string {
  if (!texto.includes("⦅")) return texto;
  const vistas = new Set<string>();
  return texto
    .replace(/⦅[^⦆\n]*⦆/g, (m) => {
      const img = leerImagen(m);
      if (img) {
        if (!(imagenes?.has(img) || dadas.has(m)) || vistas.has(img) || vistas.size >= 3) return "";
        vistas.add(img);
        return m;
      }
      return leerMarca(m) && (dadas.has(m) || antes.includes(m)) ? m : "";
    })
    .replace(/\n{3,}/g, "\n\n")
    .replace(/\n{2,}$/, "");
}

// ---------------------------------------------------------------- Series para las gráficas

export type Barra = {
  etiqueta: string;
  valor: number;
  ref: string;
  detalle: string;
  tenue?: boolean;
  nota?: string;
};

/** Las personas de esos grupos con su edad al morir o al tener al hijo de la línea, en el orden de la Biblia. */
export function serieEdades(
  d: Edades,
  grupos: Grupo[],
  medida: Medida,
): Barra[] {
  return d.personas
    .filter((p) => grupos.includes(p.grupo))
    .flatMap((p): Barra[] => {
      const c = medida === "vida" ? p.vida : p.hijo;
      if (!c) return [];
      const [valor, ref] = c;
      const detalle =
        medida === "hijo"
          ? `${valor} años al tener a su hijo`
          : p.calculada
            ? `${valor} años (${p.hijo?.[0]} + ${p.despues?.[0]})`
            : `${valor} años`;
      return [
        {
          etiqueta: p.nombre,
          valor,
          ref,
          detalle,
          tenue: p.id === "enoc" && medida === "vida",
          nota: p.nota,
        },
      ];
    });
}

/** Texto para la IA: cada persona con sus cifras y versículos. */
export function tablaEdades(
  d: Edades,
  grupos: Grupo[],
  etiqueta: (ref: string) => string,
): string {
  return d.personas
    .filter((p) => grupos.includes(p.grupo))
    .map((p) => {
      const partes = [
        p.hijo &&
          `tuvo al hijo de la línea a los ${p.hijo[0]} (${etiqueta(p.hijo[1])})`,
        p.despues &&
          `vivió ${p.despues[0]} años después (${etiqueta(p.despues[1])})`,
        p.vida &&
          `${p.calculada ? "en total" : "murió a los"} ${p.vida[0]} años${p.calculada ? " (suma de las dos cifras)" : ` (${etiqueta(p.vida[1])})`}`,
        p.nota,
      ].filter(Boolean);
      return `- ${p.nombre} [${d.grupos[p.grupo]}]: ${partes.join("; ")}`;
    })
    .join("\n");
}

const [libroDe, capituloDe, versiculoDe] = [
  (r: string) => r.split(".")[0],
  (r: string) => Number(r.split(".")[1]),
  (r: string) => Number(r.split(".")[2]),
];

/** Por libro, en el orden de la Biblia: cuántas veces y el primer versículo. */
export function porLibro(
  refs: string[],
  orden: string[],
): { libro: string; n: number; primera: string }[] {
  const m = new Map<string, { n: number; primera: string }>();
  for (const r of refs) {
    const b = libroDe(r);
    const e = m.get(b);
    if (e) e.n++;
    else m.set(b, { n: 1, primera: r });
  }
  return orden
    .filter((b) => m.has(b))
    .map((libro) => ({ libro, ...m.get(libro)! }));
}

/** Las cifras de un tramo de capítulos del mismo libro («gen.5» a «gen.11»), en orden. */
export function cifrasDelTramo(
  numeros: Numero[],
  desde: string,
  hasta: string,
): Numero[] {
  const [b, c1] = [libroDe(desde), capituloDe(desde)];
  const c2 = libroDe(hasta) === b ? capituloDe(hasta) : c1;
  return numeros
    .filter(
      ([r]) => libroDe(r) === b && capituloDe(r) >= c1 && capituloDe(r) <= c2,
    )
    .sort(
      (x, y) =>
        capituloDe(x[0]) - capituloDe(y[0]) ||
        versiculoDe(x[0]) - versiculoDe(y[0]),
    );
}

/** Cuántas cifras terminan en cada dígito, del 0 al 9. */
export function terminaciones(cifras: Numero[]): number[] {
  const t = Array(10).fill(0) as number[];
  for (const [, v] of cifras) t[v % 10]++;
  return t;
}

// ---------------------------------------------------------------- Lo que casi nadie nota

export type Hallazgo = {
  id: string;
  /** Lo que se ve grande en la tarjeta. */
  cifra: string;
  titulo: string;
  /** Lo que dice el texto, en dos o tres frases, sin interpretar. */
  texto: string;
  /** La gráfica tocable; las figuras de un solo pasaje no la necesitan. */
  grafica?: Grafica;
  /** Qué clase de hallazgo es: un patrón contado por la app, una figura que vieron los Padres, un versículo que se
   * debatió en un concilio o un número que explicaron. Da el rótulo de la fila. */
  clase?: "patron" | "figura" | "concilio" | "numero";
  /** Para clase 'concilio': la herejía de /herejias bajo la que se muestra (por defecto, arrianismo). */
  herejia?: string;
  /** Las palabras de quien lo notó, traducidas de la edición de Schaff (dominio público). */
  cita?: { texto: string; quien: string };
  citas: string[];
  /** Quién lo notó antes: solo testigos comprobados, con dónde abrirlo. */
  notado?: { quien: string; donde: string; href?: string }[];
  /** Una lectura prudente, desde la fe evangélica: lo que sí y lo que no se puede decir. */
  lectura: string;
  /** Capítulos donde se ofrece al leer («¿Te diste cuenta?»), como «gen.5». */
  capitulos: string[];
  /** Etapas de la línea de tiempo (src/lib/historia.ts, PERIODOS) donde se ofrece. */
  periodos: string[];
  pregunta: string;
};

export const HALLAZGOS: Hallazgo[] = [
  {
    id: "vidas-se-acortan",
    cifra: "969 → 120",
    titulo: "Las vidas se acortan después del diluvio",
    texto:
      "Antes del diluvio casi todos pasan de 900 años. Después, cada generación vive menos: Sem 600, Arfaxad 438, Peleg 239, Taré 205. Con los patriarcas ya son menos de 200, y Moisés muere a los 120.",
    grafica: {
      tipo: "edades",
      grupos: ["antes", "despues", "patriarcas", "exodo"],
      medida: "vida",
    },
    citas: [
      "gen.5.27",
      "gen.11.10-gen.11.32",
      "gen.25.7",
      "deu.34.7",
      "psa.90.10",
    ],
    notado: [
      {
        quien: "Agustín de Hipona",
        donde: "La ciudad de Dios, libro XV, capítulos 9 a 15",
      },
      {
        quien: "Flavio Josefo",
        donde: "Antigüedades de los judíos, libro I, capítulo 3",
      },
    ],
    lectura:
      "Muchos lo leen junto a Génesis 6:3 («serán sus días ciento veinte años») y ven en el descenso el peso del pecado sobre la creación; otros entienden ese versículo como el plazo antes del diluvio. El texto muestra la caída de las edades, pero no da una fórmula.",
    capitulos: ["gen.5", "gen.11"],
    periodos: ["origenes", "abraham", "isaac-jacob"],
    pregunta:
      "¿Por qué las personas vivían tanto antes del diluvio y después cada vez menos?",
  },
  {
    id: "cifras-genesis-5",
    cifra: "0 2 5 7 9",
    titulo: "Las 28 edades de Génesis 5 solo terminan en estos cinco números",
    texto:
      "Génesis 5 da 28 edades: cuándo tuvo cada uno a su hijo, cuánto vivió después y cuántos años vivió en total. Ninguna termina en 1, 3, 4, 6 u 8. Lo contó la app en el texto.",
    grafica: { tipo: "terminaciones", desde: "gen.5", hasta: "gen.5" },
    citas: ["gen.5.3-gen.5.32"],
    lectura:
      "Es un dato del texto, y algunos estudiosos evangélicos modernos lo han señalado. Lo que significa no está claro, y la Biblia no esconde códigos: lo que importa del capítulo es la línea de la promesa, de Adán a Noé, y el estribillo «y murió», que solo se rompe con Enoc.",
    capitulos: ["gen.5"],
    periodos: ["origenes"],
    pregunta:
      "¿Por qué las edades de Génesis 5 terminan solo en 0, 2, 5, 7 o 9?",
  },
  {
    id: "setenta-veces-siete",
    cifra: "70 × 7",
    titulo:
      "Lamec pide venganza «setenta veces siete»; Jesús manda perdonar «setenta veces siete»",
    texto:
      "El descendiente de Caín presume de vengarse sin medida (Génesis 4:24). Cuando Pedro pregunta cuántas veces perdonar, Jesús responde con la misma cifra (Mateo 18:22). En el hebreo, Lamec dice «setenta y siete».",
    grafica: {
      tipo: "recorrido",
      tema: "De la venganza al perdón",
      paradas: [
        { ref: "gen.4.15", nota: "Siete veces será vengado Caín" },
        { ref: "gen.4.24", nota: "Lamec: setenta veces siete" },
        { ref: "mat.18.21", nota: "Pedro: ¿hasta siete?" },
        { ref: "mat.18.22", nota: "Jesús: setenta veces siete" },
      ],
    },
    citas: ["gen.4.24", "mat.18.22"],
    notado: [
      { quien: "Tertuliano", donde: "Sobre la oración (hacia el año 200)" },
      { quien: "Basilio de Cesarea", donde: "Carta 260, 3 y 5" },
      { quien: "Gregorio Nacianceno", donde: "Discurso 41, 3" },
    ],
    cita: {
      texto:
        "Pedro preguntó si había que perdonar siete veces, y Él dijo: «setenta y siete veces», para rehacer la ley para bien; porque en el Génesis la venganza se fijó en «siete veces» para Caín, y para Lamec en «setenta y siete veces».",
      quien: "Tertuliano, Sobre la oración",
    },
    lectura:
      "Muchos comentaristas ven aquí un contraste a propósito: la venganza sin límite del hombre caído frente al perdón sin límite del reino. Jesús no fija un número: enseña a no llevar la cuenta.",
    capitulos: ["gen.4", "mat.18"],
    periodos: ["origenes"],
    pregunta:
      "¿Qué relación hay entre el «setenta veces siete» de Lamec y el de Jesús?",
  },
  // ---- Figuras que vieron los Padres: cada una con su testigo comprobado en la edición de Schaff (pipeline/build_padres.py).
  {
    id: "isaac-lena",
    clase: "figura",
    cifra: "Gn 22 → Jn 19",
    titulo: "Isaac carga la leña; Jesús carga su cruz",
    texto:
      "Abraham pone la leña sobre su hijo Isaac y suben juntos al monte (Génesis 22:6). Siglos después, Jesús sale cargando su cruz hacia el Calvario (Juan 19:17). Y Abraham había dicho: «Dios se proveerá de cordero».",
    grafica: {
      tipo: "recorrido",
      tema: "La leña y la cruz",
      paradas: [
        { ref: "gen.22.6", nota: "Isaac carga la leña" },
        { ref: "gen.22.8", nota: "Dios se proveerá de cordero" },
        { ref: "gen.22.13", nota: "Un carnero en lugar del hijo" },
        { ref: "jhn.19.17", nota: "Jesús carga su cruz" },
      ],
    },
    citas: ["gen.22.6", "jhn.19.17"],
    notado: [
      { quien: "Tertuliano", donde: "Respuesta a los judíos, 10" },
      { quien: "Clemente de Alejandría", donde: "El pedagogo, libro I" },
      { quien: "Juan Crisóstomo", donde: "Homilías sobre Juan, 85" },
      { quien: "Agustín de Hipona", donde: "La ciudad de Dios, XVI, 32" },
    ],
    cita: {
      texto:
        "Isaac, llevado por su padre como víctima y cargando él mismo su leña, ya señalaba la muerte de Cristo, entregado como víctima por el Padre y cargando la leña de su propia pasión.",
      quien: "Tertuliano, Respuesta a los judíos, 10",
    },
    lectura:
      "Hebreos 11:17-19 ya lee a Isaac como figura de muerte y resurrección. Los Padres vieron además la leña y la cruz; también notaron la diferencia: Isaac no murió, y Dios proveyó otro sacrificio.",
    capitulos: ["gen.22", "jhn.19"],
    periodos: ["abraham"],
    pregunta:
      "¿Por qué los padres de la Iglesia vieron a Jesús en Isaac cargando la leña?",
  },
  {
    id: "cordon-rahab",
    clase: "figura",
    cifra: "Hilo de grana",
    titulo: "El cordón rojo de Rahab y la sangre que salva",
    texto:
      "Para salvarse cuando cayera Jericó, Rahab debía atar a su ventana un cordón de grana (Josué 2:18). Toda su familia quedaba a salvo dentro de la casa. Rahab aparece después en la genealogía de Jesús (Mateo 1:5).",
    grafica: {
      tipo: "recorrido",
      tema: "Una señal roja",
      paradas: [
        { ref: "exo.12.13", nota: "La sangre en las puertas" },
        { ref: "jos.2.18", nota: "El cordón de grana" },
        { ref: "jos.6.25", nota: "Rahab y su casa, salvas" },
        { ref: "mat.1.5", nota: "Rahab en la línea de Jesús" },
        { ref: "heb.11.31", nota: "Por la fe" },
      ],
    },
    citas: ["jos.2.18", "jos.6.25", "heb.11.31"],
    notado: [
      {
        quien: "Clemente de Roma",
        donde: "Carta a los corintios, 12 (hacia el año 96)",
      },
      { quien: "Ambrosio de Milán", donde: "Exposición de la fe, V, 10" },
      { quien: "Jerónimo", donde: "Carta 52, 3" },
      { quien: "Agustín de Hipona", donde: "Comentario al Salmo 87" },
    ],
    cita: {
      texto:
        "Le dieron una señal: que colgara de su casa un cordón de grana. Así dejaron ver que la redención vendría por la sangre del Señor a todos los que creen y esperan en Dios.",
      quien: "Clemente de Roma, Carta a los corintios, 12",
    },
    lectura:
      "Es de las figuras más antiguas: Clemente escribió casi en tiempos de los apóstoles. Hebreos y Santiago ponen a Rahab como ejemplo de fe; el cordón es una lectura de los Padres, no algo que el texto explique.",
    capitulos: ["jos.2", "jos.6"],
    periodos: ["conquista"],
    pregunta: "¿Qué vieron los primeros cristianos en el cordón rojo de Rahab?",
  },
  {
    id: "arca-bautismo",
    clase: "figura",
    cifra: "8 personas",
    titulo: "El arca de Noé y el bautismo",
    texto:
      "En el arca se salvaron ocho personas «por agua». Pedro dice que el bautismo es la figura que corresponde a eso (1 Pedro 3:20-21): no quitar las inmundicias de la carne, sino la demanda de una buena conciencia hacia Dios.",
    grafica: {
      tipo: "recorrido",
      tema: "Salvados por agua",
      paradas: [
        { ref: "gen.7.1", nota: "Entra en el arca" },
        { ref: "gen.7.23", nota: "Solo quedó Noé y los suyos" },
        { ref: "exo.14.22", nota: "Por en medio del mar" },
        { ref: "1pe.3.20", nota: "Ocho personas salvadas por agua" },
        { ref: "1pe.3.21", nota: "La figura del bautismo" },
      ],
    },
    citas: ["gen.7.23", "1pe.3.20", "1pe.3.21"],
    notado: [
      { quien: "Agustín de Hipona", donde: "Carta 164" },
      { quien: "Cipriano de Cartago", donde: "Carta 75" },
    ],
    cita: {
      texto:
        "Los que han creído y son salvos por el bautismo pueden compararse con los que entonces, estando en el arca, fueron salvados por el agua.",
      quien: "Agustín de Hipona, Carta 164",
    },
    lectura:
      "Aquí la figura la da la misma Escritura. Pedro aclara que lo que salva no es el agua, sino Cristo resucitado; el bautismo es la demanda de una buena conciencia hacia Dios.",
    capitulos: ["gen.7", "1pe.3"],
    periodos: ["origenes"],
    pregunta:
      "¿Qué tiene que ver el arca de Noé con el bautismo, según 1 Pedro 3?",
  },
  {
    id: "costado",
    clase: "figura",
    cifra: "Gn 2 → Jn 19",
    titulo: "Del costado de Adán, Eva; del costado de Cristo, sangre y agua",
    texto:
      "Dios hace dormir a Adán, toma una de sus costillas (en hebreo, la palabra también es «costado») y forma a la mujer (Génesis 2:21-22). En la cruz, un soldado abre el costado de Jesús y sale sangre y agua (Juan 19:34). Pablo llama a la unión de Cristo y la Iglesia un «gran misterio» (Efesios 5:32).",
    grafica: {
      tipo: "recorrido",
      tema: "Del costado",
      paradas: [
        { ref: "gen.2.21", nota: "Adán duerme; Dios toma una costilla" },
        { ref: "gen.2.23", nota: "Hueso de mis huesos" },
        { ref: "jhn.19.34", nota: "Sangre y agua del costado" },
        { ref: "eph.5.32", nota: "Cristo y la Iglesia" },
      ],
    },
    citas: ["gen.2.21", "jhn.19.34", "eph.5.32"],
    notado: [{ quien: "Tertuliano", donde: "Sobre el alma, 43" }],
    cita: {
      texto:
        "Como Adán fue figura de Cristo, el sueño de Adán anunciaba la muerte de Cristo, para que de la herida de su costado fuera figurada, como Eva, la Iglesia, la verdadera madre de los vivientes.",
      quien: "Tertuliano, Sobre el alma, 43",
    },
    lectura:
      "Pablo une a Adán con Cristo (Romanos 5:14) y el matrimonio con Cristo y la Iglesia (Efesios 5). Que el costado abierto sea esa figura es una lectura de los Padres, no una enseñanza explícita del texto.",
    capitulos: ["gen.2", "jhn.19"],
    periodos: ["origenes"],
    pregunta:
      "¿Por qué los padres de la Iglesia relacionaron el costado de Adán con el costado de Cristo en la cruz?",
  },
  // ---- Pozos y bodas: la escena que se repite de Génesis a Juan 4 (pedido 2026-12-21, a partir de un reel que Mike
  // pasó). Las citas de Agustín están comprobadas en padres-citas (Tratados sobre Juan 15; Comentario al Salmo 68 (69)).
  {
    id: "pozos-boda",
    clase: "figura",
    cifra: "3 pozos, 3 bodas",
    titulo: "Rebeca, Raquel y Séfora… y Jesús junto al pozo de Jacob",
    texto:
      "Rebeca (Génesis 24), Raquel (Génesis 29) y Séfora (Éxodo 2) conocen a su esposo junto a un pozo, y la escena sigue los mismos pasos: un forastero, una mujer que viene por agua, ella corre a casa, una comida y una boda. En Juan 4, Jesús se sienta junto a la fuente de Jacob y le pide de beber a una samaritana, justo después de que Juan el Bautista lo llamara «el esposo» (Juan 3:29).",
    grafica: {
      tipo: "recorrido",
      tema: "Junto al pozo",
      paradas: [
        { ref: "gen.24.11", nota: "El siervo de Abraham junto al pozo" },
        { ref: "gen.24.67", nota: "Isaac toma a Rebeca, y la ama" },
        { ref: "gen.29.10", nota: "Jacob quita la piedra por Raquel" },
        { ref: "exo.2.21", nota: "Moisés recibe a Séfora" },
        { ref: "jhn.3.29", nota: "El que tiene la esposa es el esposo" },
        { ref: "jhn.4.7", nota: "Dame de beber" },
        { ref: "rev.22.17", nota: "El Espíritu y la Esposa dicen: Ven" },
      ],
    },
    citas: ["gen.24.11", "gen.29.10", "exo.2.16", "jhn.3.29", "jhn.4.6"],
    notado: [
      { quien: "Agustín de Hipona", donde: "Tratados sobre el Evangelio de Juan, 15" },
      { quien: "Matthew Henry", donde: "Comentario a Juan 4" },
      { quien: "Robert Alter", donde: "El arte de la narrativa bíblica (1981), «escena tipo»" },
    ],
    cita: {
      texto:
        "Y vino una mujer: figura de la Iglesia, todavía no justificada, pero que ya está por serlo. Viene sin saber, lo encuentra a él, y él trata con ella.",
      quien: "Agustín de Hipona, Tratados sobre el Evangelio de Juan, 15",
    },
    lectura:
      "Que el pozo anuncie una boda es un patrón del relato que han notado comentaristas antiguos y modernos; Juan no lo dice en voz alta. Lo que sí enseña el Nuevo Testamento es que Cristo es el esposo y la Iglesia su esposa (Juan 3:29; Efesios 5:25-32; Apocalipsis 19:7). Que Jesús sea «el séptimo» después de los seis hombres de la samaritana es una lectura posible, no algo que el texto afirme.",
    capitulos: ["gen.24", "gen.29", "exo.2", "jhn.4"],
    periodos: ["abraham", "isaac-jacob", "moises", "ministerio"],
    pregunta:
      "¿Por qué en la Biblia tantos conocen a su esposa junto a un pozo, y qué tiene que ver con Jesús y la samaritana?",
  },
  {
    id: "hora-sexta",
    clase: "patron",
    cifra: "Jn 4:6 · Jn 19:14",
    titulo: "«Como la hora de sexta»: junto al pozo y ante Pilato",
    texto:
      "Juan anota la hora en muy pocas escenas. «Como la hora de sexta» (en griego, las mismas palabras) aparece dos veces: cuando Jesús, cansado, se sienta junto al pozo y pide de beber (Juan 4:6-7), y cuando Pilato lo presenta a la multitud y lo entrega para ser crucificado (Juan 19:14-16). En la cruz, Jesús vuelve a tener sed: «Sed tengo» (Juan 19:28).",
    grafica: {
      tipo: "recorrido",
      tema: "La misma sed",
      paradas: [
        { ref: "jhn.4.6", nota: "Cansado, como la hora de sexta" },
        { ref: "jhn.4.7", nota: "Dame de beber" },
        { ref: "jhn.4.14", nota: "El agua que yo le daré" },
        { ref: "jhn.19.14", nota: "Como la hora de sexta: He aquí vuestro Rey" },
        { ref: "jhn.19.28", nota: "Sed tengo" },
        { ref: "jhn.19.34", nota: "Salió sangre y agua" },
        { ref: "rev.22.17", nota: "El que tiene sed, venga" },
      ],
    },
    citas: ["jhn.4.6", "jhn.19.14", "jhn.19.28"],
    notado: [
      { quien: "Agustín de Hipona", donde: "Comentario al Salmo 68 (69)" },
      { quien: "Agustín de Hipona", donde: "Comentario al Salmo 61 (62)" },
    ],
    cita: {
      texto:
        "Su sed era cuando dijo a la mujer: “Dame de beber”; tenía sed de la fe de ella. Y desde la cruz, cuando decía “Sed tengo”, buscaba la fe de aquellos por quienes había dicho: “Padre, perdónalos”.",
      quien: "Agustín de Hipona, Comentario al Salmo 68 (69)",
    },
    lectura:
      "Juan anota la hora sin explicar por qué. Que el pozo y la cruz se respondan es una lectura de quienes estudian el texto; lo que Juan sí une es el agua viva que Jesús promete (4:14; 7:37-39) y su sed en la cruz, «para que la Escritura se cumpliese» (19:28). Marcos dice que lo crucificaron a la hora tercera (Marcos 15:25); ya Agustín explicó cómo encajan los dos relatos.",
    capitulos: ["jhn.4", "jhn.19"],
    periodos: ["ministerio", "pasion"],
    pregunta:
      "¿Por qué Juan anota «como la hora de sexta» junto al pozo y otra vez ante Pilato?",
  },
  // ---- Versículos que se debatieron en los concilios (src/lib/herejias.ts).
  {
    id: "serpiente-bronce",
    clase: "figura",
    cifra: "Nm 21 → Jn 3",
    titulo: "La serpiente levantada y el Hijo levantado",
    texto:
      "Mordidos por serpientes en el desierto, los israelitas vivían con solo mirar la serpiente de metal que Moisés puso en alto (Números 21:9). Jesús mismo tomó esa escena para hablar de su cruz: «así es necesario que el Hijo del hombre sea levantado» (Juan 3:14).",
    grafica: {
      tipo: "recorrido",
      tema: "Mirar y vivir",
      paradas: [
        { ref: "num.21.8", nota: "El que mirare, vivirá" },
        { ref: "num.21.9", nota: "Miraba y vivía" },
        { ref: "jhn.3.14", nota: "Así será levantado el Hijo" },
        { ref: "jhn.3.15", nota: "Todo aquel que en él creyere" },
      ],
    },
    citas: ["num.21.8", "num.21.9", "jhn.3.14", "jhn.3.15"],
    notado: [
      { quien: "Justino Mártir", donde: "Diálogo con Trifón, 91 y 94" },
      { quien: "Gregorio Nacianceno", donde: "Discurso 45, 22" },
      {
        quien: "Agustín de Hipona",
        donde: "Tratados sobre el Evangelio de Juan, 12",
      },
    ],
    cita: {
      texto:
        "¿Qué son las serpientes que muerden? Los pecados. ¿Qué es la serpiente levantada? La muerte del Señor en la cruz. La mordida de la serpiente era mortal; la muerte del Señor da vida.",
      quien: "Agustín, Tratados sobre el Evangelio de Juan, 12",
    },
    lectura:
      "Aquí no hace falta adivinar: Jesús mismo hizo la comparación. Lo que salvaba no era el metal, y por eso Ezequías destruyó después esa serpiente cuando el pueblo la adoraba (2 Reyes 18:4). Salvaba mirar con fe a lo que Dios había provisto.",
    capitulos: ["num.21", "jhn.3"],
    periodos: ["desierto"],
    pregunta: "¿Por qué Jesús se comparó con la serpiente de metal de Moisés?",
  },
  {
    id: "brazos-moises",
    clase: "figura",
    cifra: "Éx 17",
    titulo: "Los brazos de Moisés, extendidos hasta la puesta del sol",
    texto:
      "Mientras Josué peleaba contra Amalec, Israel ganaba cuando Moisés alzaba las manos. Cansado, se sentó y Aarón y Hur le sostuvieron los brazos «hasta que se puso el sol» (Éxodo 17:12).",
    citas: ["exo.17.11", "exo.17.12"],
    notado: [
      { quien: "Justino Mártir", donde: "Diálogo con Trifón, 90 y 97" },
      { quien: "Tertuliano", donde: "Respuesta a los judíos, 10" },
      { quien: "Gregorio Nacianceno", donde: "Discurso 12, 2" },
      { quien: "Juan Crisóstomo", donde: "Homilías sobre Juan, 14" },
    ],
    cita: {
      texto:
        "No sin propósito el profeta Moisés, con las manos sostenidas por Hur y Aarón, permaneció así hasta la tarde. Porque el Señor permaneció en el madero casi hasta la tarde, y lo sepultaron al anochecer.",
      quien: "Justino Mártir, Diálogo con Trifón, 97",
    },
    lectura:
      "El texto no lo llama figura; es una lectura de los Padres. Crisóstomo marcó la diferencia: a Moisés otros le sostenían los brazos, mientras que Cristo extendió los suyos en la cruz por sí mismo. Y el que ganó la batalla se llamaba Josué, el mismo nombre que Jesús.",
    capitulos: ["exo.17"],
    periodos: ["sinai"],
    pregunta:
      "¿Por qué los padres de la Iglesia vieron la cruz en los brazos extendidos de Moisés?",
  },
  {
    id: "roca-agua",
    clase: "figura",
    cifra: "Éx 17 → 1 Co 10",
    titulo: "«La piedra era Cristo»",
    texto:
      "En el desierto Dios mandó a Moisés herir la peña en Horeb, y de ella salió agua para todo el pueblo (Éxodo 17:6). Pablo lo dice sin rodeos: «bebían de la piedra espiritual que los seguía, y la piedra era Cristo» (1 Corintios 10:4).",
    grafica: {
      tipo: "recorrido",
      tema: "Agua de la roca",
      paradas: [
        { ref: "exo.17.6", nota: "Herirás la peña y saldrán aguas" },
        { ref: "1co.10.4", nota: "La piedra era Cristo" },
        { ref: "jhn.7.37", nota: "Si alguno tiene sed, venga a mí" },
      ],
    },
    citas: ["exo.17.6", "1co.10.4", "jhn.7.37"],
    notado: [
      { quien: "Basilio de Cesarea", donde: "Sobre el Espíritu Santo, 14" },
      { quien: "Juan Crisóstomo", donde: "Homilías sobre 1 Corintios, 23" },
      {
        quien: "Agustín de Hipona",
        donde: "Tratados sobre el Evangelio de Juan, 28",
      },
      { quien: "Tertuliano", donde: "Contra Marción, V" },
    ],
    cita: {
      texto:
        "En figura, «la piedra era Cristo»; y el agua, figura del poder vivificante de la palabra, como Él dice: «Si alguno tiene sed, venga a mí y beba».",
      quien: "Basilio, Sobre el Espíritu Santo, 14",
    },
    lectura:
      "Esta figura la da el mismo Nuevo Testamento, así que es de las más seguras. Los Padres la unieron a la invitación de Jesús en la fiesta: el agua que sacia de verdad viene de Él.",
    capitulos: ["exo.17", "1co.10"],
    periodos: ["sinai"],
    pregunta: "¿Qué quiso decir Pablo con «la piedra era Cristo»?",
  },
  {
    id: "jonas-tres-dias",
    clase: "figura",
    cifra: "3 días",
    titulo: "Tres días en el pez, tres días en la tierra",
    texto:
      "Jonás estuvo «en el vientre del pez tres días y tres noches» (Jonás 2:1) y salió vivo a tierra. Cuando le pidieron una señal, Jesús dio solo esta: «así estará el Hijo del hombre en el corazón de la tierra tres días y tres noches» (Mateo 12:40).",
    grafica: {
      tipo: "recorrido",
      tema: "La señal de Jonás",
      paradas: [
        { ref: "jon.2.1", nota: "Tres días en el pez" },
        { ref: "jon.2.10", nota: "Vomitó a Jonás en tierra" },
        { ref: "mat.12.40", nota: "Tres días en el corazón de la tierra" },
        { ref: "1co.15.4", nota: "Resucitó al tercer día" },
      ],
    },
    citas: ["jon.2.1", "jon.2.10", "mat.12.40", "1co.15.4"],
    notado: [
      { quien: "Ireneo de Lyon", donde: "Contra las herejías, V, 31" },
      { quien: "Juan Crisóstomo", donde: "Homilías sobre 1 Corintios, 38" },
      {
        quien: "Agustín de Hipona",
        donde: "Concordancia de los evangelistas, III, 24",
      },
    ],
    cita: {
      texto:
        "¿Dónde dijeron las Escrituras que sería sepultado y que resucitaría al tercer día? En la figura de Jonás, que Él mismo cita.",
      quien: "Juan Crisóstomo, Homilías sobre 1 Corintios, 38",
    },
    lectura:
      "Pablo dice que Cristo resucitó al tercer día «conforme a las Escrituras», y los Padres señalaban a Jonás como una de ellas. Agustín explicó que «tres días y tres noches» es una forma judía de contar días en parte, no setenta y dos horas exactas.",
    capitulos: ["jon.2", "mat.12"],
    periodos: ["jonas"],
    pregunta: "¿Por qué Jesús dijo que la única señal sería la de Jonás?",
  },
  {
    id: "piedra-daniel",
    clase: "figura",
    cifra: "Dn 2",
    titulo: "La piedra cortada «no con mano»",
    texto:
      "Nabucodonosor soñó con una estatua de oro, plata, metal, hierro y barro. Una piedra cortada «no con mano» la hirió en los pies, la desmenuzó y se hizo «un gran monte, que hinchió toda la tierra» (Daniel 2:34-35).",
    grafica: {
      tipo: "recorrido",
      tema: "La piedra que llena la tierra",
      paradas: [
        { ref: "dan.2.34", nota: "Una piedra cortada no con mano" },
        { ref: "dan.2.35", nota: "Se hizo un gran monte" },
        { ref: "dan.2.44", nota: "Un reino que nunca se corromperá" },
      ],
    },
    citas: ["dan.2.34", "dan.2.35", "dan.2.44"],
    notado: [
      { quien: "Ireneo de Lyon", donde: "Contra las herejías, V, 26, 2" },
      { quien: "Hipólito de Roma", donde: "Escolios sobre Daniel" },
      { quien: "Afraates", donde: "Demostración 1, 8" },
      {
        quien: "Agustín de Hipona",
        donde: "Tratados sobre el Evangelio de Juan, 4 y 9",
      },
    ],
    cita: {
      texto:
        "Cristo es la piedra cortada sin mano, que destruirá los reinos temporales e introducirá uno eterno.",
      quien: "Ireneo, Contra las herejías, V, 26, 2",
    },
    lectura:
      "Daniel mismo explica que la piedra es un reino que Dios levanta y que permanece para siempre (Daniel 2:44). Los Padres vieron en ese reino a Cristo, y en «no con mano» un reino que no levantan los hombres. Agustín añadió que la piedra empieza pequeña y crece hasta llenar la tierra, como el evangelio.",
    capitulos: ["dan.2"],
    periodos: ["daniel"],
    pregunta:
      "¿Quién es la piedra que derriba la estatua en el sueño de Daniel 2?",
  },
  {
    id: "jose-vendido",
    clase: "figura",
    cifra: "20 → 30",
    titulo: "José vendido por sus hermanos",
    texto:
      "Por envidia, los hermanos de José lo vendieron «por veinte piezas de plata» (Génesis 37:28). Por Jesús, Judas recibió «treinta piezas de plata» (Mateo 26:15). José terminó salvando a los mismos que lo vendieron.",
    grafica: {
      tipo: "recorrido",
      tema: "Del pozo al trono",
      paradas: [
        { ref: "gen.37.28", nota: "Vendido por veinte piezas de plata" },
        { ref: "gen.45.5", nota: "Para preservación de vida me envió Dios" },
        { ref: "gen.50.20", nota: "Dios lo encaminó a bien" },
        { ref: "act.7.9", nota: "Movidos de envidia… mas Dios era con él" },
        { ref: "mat.26.15", nota: "Treinta piezas de plata" },
      ],
    },
    citas: ["gen.37.28", "gen.45.5", "gen.50.20", "act.7.9", "mat.26.15"],
    notado: [
      { quien: "Clemente de Roma", donde: "Primera carta a los Corintios, 4" },
      { quien: "Agustín de Hipona", donde: "Comentario al Salmo 77 (78)" },
    ],
    cita: {
      texto:
        "José, a quien sus hermanos envidiaron y vendieron a Egipto, allí trabajó y fue humillado; y cuando fue reconocido y exaltado, floreció y reinó. ¿Qué significó con todo esto sino a Cristo, vendido por sus hermanos?",
      quien: "Agustín, Comentario al Salmo 77 (78)",
    },
    lectura:
      "Esteban ya cuenta la historia de José en Hechos 7 como anticipo de cómo Israel rechazó a los que Dios enviaba. El patrón es el mismo: rechazado por los suyos, humillado y luego exaltado para salvar a muchos.",
    capitulos: ["gen.37", "gen.45", "gen.50"],
    periodos: ["jose"],
    pregunta: "¿En qué se parece la historia de José a la de Jesús?",
  },
  {
    id: "proverbios-8-22",
    clase: "concilio",
    cifra: "Pr 8:22",
    titulo: "«Jehová me poseía»: el versículo que usó Arrio",
    texto:
      "Proverbios 8 hace hablar a la Sabiduría: «Jehová me poseía en el principio de su camino» (8:22). La traducción griega decía «me creó», y Arrio lo leyó del Hijo para enseñar que era una criatura. El concilio de Nicea confesó al Hijo «engendrado, no creado».",
    citas: ["pro.8.22", "pro.8.30", "jhn.1.1", "col.1.16"],
    notado: [
      {
        quien: "Atanasio de Alejandría",
        donde: "Carta a los obispos de Egipto, 17",
      },
      { quien: "Hilario de Poitiers", donde: "Sobre la Trinidad, I, 35" },
    ],
    cita: {
      texto:
        "Pero está escrito, dicen ellos: «El Señor me creó al principio de sus caminos». ¡Oh, ignorantes! También lo llaman las Escrituras siervo, cordero y oveja, y dicen que padeció cansancio y sed.",
      quien: "Atanasio, Carta a los obispos de Egipto, 17",
    },
    lectura:
      "Atanasio respondió que esas palabras hablan de lo que el Hijo tomó al hacerse hombre, no de su ser eterno. Juan 1:1-3 dice que todo fue hecho por medio del Verbo: Él no está entre lo creado.",
    capitulos: ["pro.8"],
    periodos: [],
    pregunta:
      "¿Por qué Proverbios 8:22 fue tan importante en la discusión con Arrio y en el concilio de Nicea?",
  },
  {
    id: "juan-1-1",
    clase: "concilio",
    cifra: "Jn 1:1",
    titulo: "«Era el Verbo»: una frase contra dos errores",
    texto:
      "Juan 1:1 dice tres cosas: el Verbo ya «era» en el principio, estaba «con Dios» y «era Dios». Los Padres vieron ahí la respuesta a Arrio, que decía que el Hijo había empezado a existir, y a Sabelio, que decía que el Padre y el Hijo son la misma persona.",
    citas: ["jhn.1.1", "jhn.1.2", "jhn.1.3", "jhn.1.14"],
    notado: [
      { quien: "Ambrosio de Milán", donde: "Exposición de la fe, I, 8, 57" },
      {
        quien: "Agustín de Hipona",
        donde: "Tratados sobre el Evangelio de Juan, 1",
      },
      { quien: "Atanasio de Alejandría", donde: "Carta festal 11" },
    ],
    cita: {
      texto:
        "Lo que era «en el principio» no está encerrado en el tiempo: que calle, pues, Arrio. Lo que estaba «con Dios» no se confunde con Él: que calle también Sabelio.",
      quien: "Ambrosio, Exposición de la fe, I, 8, 57",
    },
    lectura:
      "Las tres frases se sostienen juntas: eterno, distinto del Padre y Dios. Así lo confesó Nicea y así lo confiesan las iglesias evangélicas.",
    capitulos: ["jhn.1"],
    periodos: [],
    pregunta:
      "¿Cómo usaron los padres de la Iglesia Juan 1:1 contra Arrio y contra Sabelio?",
  },
  {
    id: "filipenses-2-6",
    clase: "concilio",
    cifra: "Fil 2:6",
    titulo: "«En forma de Dios»: Dios de verdad y hombre de verdad",
    texto:
      "Filipenses 2:6-7 dice que Cristo, «siendo en forma de Dios», se despojó y tomó «forma de siervo». Los Padres razonaron: si la forma de siervo es ser hombre de verdad, la forma de Dios es ser Dios de verdad.",
    citas: ["php.2.6", "php.2.7", "php.2.11"],
    notado: [
      { quien: "Juan Crisóstomo", donde: "Homilías sobre Filipenses, 6 y 7" },
      { quien: "Atanasio de Alejandría", donde: "Carta 60, a Adelfio, 4" },
    ],
    cita: {
      texto:
        "¿Qué diremos contra Arrio, que dice que el Hijo es de otra sustancia? «Tomó forma de siervo» quiere decir que se hizo hombre; por eso «siendo en forma de Dios» quiere decir que era Dios.",
      quien: "Juan Crisóstomo, Homilías sobre Filipenses, 6",
    },
    lectura:
      "El himno no dice que Cristo dejara de ser Dios, sino que no se aferró a su gloria y se humilló hasta la cruz. Por eso Pablo lo pone como ejemplo de humildad para la iglesia.",
    capitulos: ["php.2"],
    periodos: [],
    pregunta:
      "¿Qué significa que Cristo era «en forma de Dios» y tomó «forma de siervo», y cómo lo usaron contra Arrio?",
  },
  // ---- Números que explicaron los Padres: lo que vieron, sin numerología.
  {
    id: "juan-14-28",
    clase: "concilio",
    cifra: "Jn 14:28",
    titulo: "«El Padre mayor es que yo»",
    texto:
      "Arrio y los suyos repetían Juan 14:28 para decir que el Hijo es inferior por naturaleza. Los Padres respondieron que el mismo evangelio dice que el Hijo es igual al Padre (Juan 5:18; Filipenses 2:6), así que «mayor» no puede hablar de su naturaleza.",
    citas: ["jhn.14.28", "jhn.5.18", "php.2.6"],
    notado: [
      {
        quien: "Alejandro de Alejandría",
        donde: "Cartas sobre la herejía arriana, I, 12",
      },
      { quien: "Basilio de Cesarea", donde: "Carta 8, 5" },
      { quien: "Gregorio Nacianceno", donde: "Discurso 30, 7" },
      { quien: "Hilario de Poitiers", donde: "Sobre la Trinidad, IX, 56" },
      {
        quien: "Agustín de Hipona",
        donde: "Tratados sobre el Evangelio de Juan, 78",
      },
    ],
    cita: {
      texto:
        "El Padre es mayor porque es Padre; pero el Hijo, porque es Hijo, no es menor.",
      quien: "Hilario, Sobre la Trinidad, IX, 56",
    },
    lectura:
      "Hubo dos respuestas que se complementan. Agustín: Jesús habla como hombre, en «forma de siervo». Gregorio: «mayor» se refiere a que el Hijo viene del Padre, e «igual» a la naturaleza. Ninguna niega lo que el versículo dice.",
    capitulos: ["jhn.14"],
    periodos: [],
    pregunta: "Si Jesús es Dios, ¿por qué dijo «el Padre mayor es que yo»?",
  },
  {
    id: "marcos-13-32",
    clase: "concilio",
    cifra: "Mr 13:32",
    titulo: "«Ni aun el Hijo» sabe el día",
    texto:
      "Jesús dijo que del día y la hora «nadie sabe; ni aun los ángeles… ni el Hijo, sino el Padre» (Marcos 13:32). Los anomeos, arrianos extremos, lo usaban para decir que el Hijo no puede ser de la misma naturaleza que el Padre.",
    citas: ["mrk.13.32", "col.2.3", "jhn.16.30"],
    notado: [
      { quien: "Basilio de Cesarea", donde: "Cartas 8 y 236" },
      { quien: "Gregorio Nacianceno", donde: "Discurso 30, 15-16" },
      { quien: "Hilario de Poitiers", donde: "Sobre la Trinidad, IX, 58-62" },
      { quien: "Agustín de Hipona", donde: "Sobre la Trinidad, I, 12, 23" },
    ],
    cita: {
      texto:
        "¿Cómo puede ignorar algo la Sabiduría que hizo los mundos, que los lleva a su fin y los renueva?",
      quien: "Gregorio Nacianceno, Discurso 30, 15",
    },
    lectura:
      "La respuesta más común de los Padres fue que Jesús habla según su humanidad, que de verdad crecía en sabiduría (Lucas 2:52). Basilio añadió una razón pastoral: no saber el día nos mantiene velando. El versículo muestra que la encarnación fue real, no que el Hijo sea menos Dios.",
    capitulos: ["mrk.13"],
    periodos: [],
    pregunta: "¿Por qué Jesús dijo que ni el Hijo sabe el día de su venida?",
  },
  {
    id: "colosenses-1-15",
    clase: "concilio",
    cifra: "Col 1:15",
    titulo: "«Primogénito», no primer creado",
    texto:
      "Colosenses 1:15 llama a Cristo «el primogénito de toda criatura». Los arrianos concluían que entonces es la primera criatura. Pero el versículo siguiente dice que «todo fué criado por él», y el otro que «él es antes de todas las cosas».",
    citas: ["col.1.15", "col.1.16", "col.1.17"],
    notado: [
      {
        quien: "Atanasio de Alejandría",
        donde: "Discursos contra los arrianos, II, 63",
      },
      { quien: "Basilio de Cesarea", donde: "Carta 38, 8" },
      { quien: "Gregorio Nacianceno", donde: "Discurso 30, 20" },
      { quien: "Ambrosio de Milán", donde: "Exposición de la fe, I" },
    ],
    cita: {
      texto:
        "Primogénito, fíjate, no primer creado; para que se crea que es engendrado, por su naturaleza, y primero, por su eternidad.",
      quien: "Ambrosio, Exposición de la fe, I",
    },
    lectura:
      "En la Biblia «primogénito» también es un título de rango y herencia: Dios llama a David «primogénito» aunque era el menor de sus hermanos (Salmo 89:27). Pablo lo explica enseguida: todo fue creado por Él, así que Él no está entre lo creado.",
    capitulos: ["col.1"],
    periodos: [],
    pregunta: "Si Cristo es «el primogénito de toda criatura», ¿fue creado?",
  },
  {
    id: "juan-10-30",
    clase: "concilio",
    cifra: "Jn 10:30",
    titulo: "«Yo y el Padre una cosa somos»",
    texto:
      "Cuando Jesús dijo «Yo y el Padre una cosa somos» (Juan 10:30), sus oyentes tomaron piedras: «porque tú, siendo hombre, te haces Dios» (Juan 10:33). Siglos después, el versículo sirvió contra dos errores a la vez.",
    citas: ["jhn.10.30", "jhn.10.31", "jhn.10.33"],
    notado: [
      {
        quien: "Alejandro de Alejandría",
        donde: "Cartas sobre la herejía arriana, I, 9",
      },
      { quien: "Hilario de Poitiers", donde: "Sobre la Trinidad, VIII" },
      { quien: "Gregorio Nacianceno", donde: "Discurso 34, 13" },
      {
        quien: "Agustín de Hipona",
        donde: "Tratados sobre el Evangelio de Juan, 48",
      },
    ],
    cita: {
      texto:
        "Cuando leas «Yo y el Padre una cosa somos», piensa en la unidad de sustancia; pero cuando leas «vendremos a él y haremos morada con él», recuerda la distinción de personas.",
      quien: "Gregorio Nacianceno, Discurso 34, 13",
    },
    lectura:
      "Jesús dice «una cosa», no «una persona», y dice «somos», en plural. Contra Arrio, son una sola naturaleza; contra Sabelio, son dos personas. Los que querían apedrearlo entendieron que no hablaba solo de estar de acuerdo.",
    capitulos: ["jhn.10"],
    periodos: [],
    pregunta: "¿Qué quiso decir Jesús con «Yo y el Padre una cosa somos»?",
  },
  {
    id: "hechos-5-4",
    clase: "concilio",
    herejia: "pneumatomacos",
    cifra: "Hch 5:3-4",
    titulo: "Mentir al Espíritu Santo es mentir a Dios",
    texto:
      "Pedro le dice a Ananías: «¿por qué ha llenado Satanás tu corazón á que mintieses al Espíritu Santo?», y luego: «No has mentido á los hombres, sino á Dios» (Hechos 5:3-4). Los que negaban que el Espíritu fuera Dios tenían aquí una respuesta directa.",
    citas: ["act.5.3", "act.5.4"],
    notado: [
      { quien: "Basilio de Cesarea", donde: "Sobre el Espíritu Santo, 16" },
      { quien: "Ambrosio de Milán", donde: "Sobre el Espíritu Santo, III" },
      { quien: "Gregorio Nacianceno", donde: "Discurso 34, 14" },
    ],
    cita: {
      texto:
        "O entiendes la unidad de la divinidad en el Espíritu Santo, pues cuando se tienta al Espíritu se le miente a Dios; o, si intentas excluir esa unidad, tú mismo, según las palabras de la Escritura, lo crees Dios.",
      quien: "Ambrosio, Sobre el Espíritu Santo, III",
    },
    lectura:
      "El debate sobre el Espíritu Santo llegó después del de Arrio, y lo cerró el concilio de Constantinopla (381), que lo confesó «Señor y dador de vida». Pedro dice lo mismo en dos frases seguidas, sin explicarlo, como algo que ya se sabía.",
    capitulos: ["act.5"],
    periodos: [],
    pregunta: "¿Cómo muestra Hechos 5 que el Espíritu Santo es Dios?",
  },
  {
    id: "peces-153",
    clase: "numero",
    cifra: "153",
    titulo: "Los 153 peces de la última pesca",
    texto:
      "Después de resucitar, Jesús manda echar la red a la derecha y sacan «ciento cincuenta y tres peces grandes; y siendo tantos, la red no se rompió» (Juan 21:11). Juan anota la cifra exacta, como quien los contó.",
    citas: ["jhn.21.6", "jhn.21.11", "luk.5.6"],
    notado: [
      {
        quien: "Agustín de Hipona",
        donde: "Tratados sobre el Evangelio de Juan, 122 y 123",
      },
      { quien: "Agustín de Hipona", donde: "Comentario al Salmo 50" },
    ],
    cita: {
      texto:
        "Si al diez de la ley añadimos el Espíritu Santo, figurado por el siete, tenemos diecisiete; y si se suman todos los números del uno al diecisiete, el total es ciento cincuenta y tres.",
      quien: "Agustín, Tratados sobre Juan, 122",
    },
    lectura:
      "Es cierto que 153 es la suma de 1 a 17. Agustín lo leyó como la Iglesia completa de los salvados; otros solo ven a un testigo que recuerda lo que contó. El texto no lo explica: lo seguro es la abundancia y que la red no se rompió, al revés que en Lucas 5:6.",
    capitulos: ["jhn.21"],
    periodos: [],
    pregunta:
      "¿Por qué Juan dice que eran 153 peces y qué vieron en ese número los padres de la Iglesia?",
  },
  {
    id: "cuarenta",
    clase: "numero",
    cifra: "40",
    titulo: "Cuarenta: los tiempos de prueba y de preparación",
    texto:
      "Cuarenta días de lluvia en el diluvio, cuarenta días de Moisés en el monte, cuarenta años en el desierto, cuarenta días de Elías hasta Horeb y cuarenta días de Jesús en el desierto. Toca una barra para ver dónde aparece.",
    grafica: { tipo: "numero", valor: 40 },
    citas: [
      "gen.7.12",
      "exo.24.18",
      "num.14.33",
      "1ki.19.8",
      "mat.4.2",
      "act.1.3",
    ],
    notado: [
      { quien: "Atanasio de Alejandría", donde: "Cartas festales 1 y 3" },
      { quien: "Agustín de Hipona", donde: "Comentario al Salmo 50" },
    ],
    cita: {
      texto:
        "No se dice que Moisés ayunara más de cuarenta días, los que pasó hablando con Dios: mientras hablaba con Dios ayunaba en el cuerpo, pero se alimentaba de palabras divinas.",
      quien: "Atanasio, Carta festal 1",
    },
    lectura:
      "El cuarenta acompaña tiempos de prueba, espera y preparación, y Jesús repite en el desierto los cuarenta de Israel, pero sin caer. No es una clave escondida: es el ritmo con que Dios forma a su pueblo.",
    capitulos: ["mat.4", "exo.34"],
    periodos: ["desierto"],
    pregunta:
      "¿Qué tienen en común los cuarenta días y los cuarenta años de la Biblia?",
  },
];

/** Los hallazgos de una etapa de la línea de tiempo y los que se ofrecen al leer un capítulo. */
export const hallazgosDelPeriodo = (periodo: string) =>
  HALLAZGOS.filter((h) => h.periodos.includes(periodo));
export const hallazgosDe = (libro: string, capitulo: number) =>
  HALLAZGOS.filter((h) => h.capitulos.includes(`${libro}.${capitulo}`));
/** El hallazgo que se ofrece hoy al final de un capítulo: si el capítulo tiene varios (Juan 4, Juan 19), se turnan
 * un día cada uno, para que todos lleguen a verse. */
export function hallazgoDelDia(libro: string, capitulo: number, hoy = new Date()) {
  const lista = hallazgosDe(libro, capitulo);
  if (!lista.length) return undefined;
  const dia = Math.floor(Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()) / 86_400_000);
  return lista[dia % lista.length];
}

// ---------------------------------------------------------------- Recorridos de Génesis a Apocalipsis

export type Recorrido = {
  id: string;
  tema: string;
  intro: string;
  paradas: Parada[];
  pregunta: string;
};

export const RECORRIDOS: Recorrido[] = [
  {
    id: "cordero",
    tema: "El cordero",
    intro: "De la pregunta de Isaac al Cordero en el trono.",
    paradas: [
      { ref: "gen.22.8", nota: "Dios se proveerá de cordero" },
      { ref: "exo.12.13", nota: "La sangre en las puertas" },
      { ref: "isa.53.7", nota: "Como cordero al matadero" },
      { ref: "jhn.1.29", nota: "He aquí el Cordero de Dios" },
      { ref: "1pe.1.19", nota: "Rescatados con sangre preciosa" },
      { ref: "rev.5.6", nota: "Un Cordero como inmolado" },
    ],
    pregunta: "Sigue al cordero de Génesis a Apocalipsis",
  },
  {
    id: "arbol-de-vida",
    tema: "El árbol de la vida",
    intro: "Del huerto perdido a la ciudad que viene.",
    paradas: [
      { ref: "gen.2.9", nota: "En medio del huerto" },
      { ref: "gen.3.24", nota: "Querubines guardan el camino" },
      { ref: "pro.3.18", nota: "La sabiduría es árbol de vida" },
      { ref: "rev.2.7", nota: "Al que venciere, le daré a comer" },
      { ref: "rev.22.2", nota: "Sus hojas sanan a las naciones" },
    ],
    pregunta: "Sigue el árbol de la vida de Génesis a Apocalipsis",
  },
  {
    id: "lenguas",
    tema: "Las lenguas",
    intro: "Babel divide; Pentecostés une; el cielo canta junto.",
    paradas: [
      { ref: "gen.11.7", nota: "Confundamos su lengua" },
      { ref: "gen.11.9", nota: "Por eso se llamó Babel" },
      { ref: "act.2.4", nota: "Comenzaron a hablar en otras lenguas" },
      { ref: "act.2.8", nota: "Cada uno los oye en su lengua" },
      { ref: "rev.7.9", nota: "De todas naciones y lenguas" },
    ],
    pregunta: "Sigue las lenguas de Babel a Apocalipsis",
  },
];
