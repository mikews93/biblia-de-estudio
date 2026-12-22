// Lo que /api/comunidades contesta sin despertar la base de datos (Mike, 2026-12-22: Neon se quedaba sin horas gratis).
//
// Neon apaga la base tras 5 minutos sin consultas y cobra cada minuto que está encendida. Con gente abriendo la app a
// toda hora, casi nunca pasaban 5 minutos quietos: cada visita sin cuenta la despertaba solo para contar cosas
// («Leyendo contigo» cada 90 s, las sumas de uso, los números de Hoy). Aquí eso vive en la memoria de la instancia:
// - quién lee qué capítulo ahora (nunca se guardó para siempre: duraba 3 minutos);
// - lo que ven todos igual (números de Hoy sin cuenta, cuántos van en cada plan, planes publicados, voces de un pasaje),
//   recordado unos minutos; si la base ya está despierta por otra cosa, se vuelve a leer sin costo.
// Vercel puede tener más de una instancia a la vez: cada una cuenta a sus lectores, y «Leyendo contigo» puede quedarse
// corto. Es una frase de compañía, no un dato: vale más que la base duerma.

/** Si la base se usó hace menos de esto, sigue encendida: leerla de nuevo no cuesta un despertar. */
export const DESPIERTA_MS = 4 * 60_000;

let usada = 0;

/** Lo llama db() cada vez que alguien va a consultar la base. */
export function marcarBaseUsada(ahora = Date.now()) {
  usada = ahora;
}

/** ¿La base está encendida ahora (según lo que vio esta instancia)? */
export function baseDespierta(ahora = Date.now()) {
  return ahora - usada < DESPIERTA_MS;
}

type Recuerdo = { t: number; valor: Promise<unknown> };
const recuerdos = new Map<string, Recuerdo>();
const MAX_RECUERDOS = 500;

/**
 * La respuesta de `leer`, recordada en esta instancia. Hasta `fresco` ms se da tal cual; después, hasta `maximo`, se da
 * también salvo que la base ya esté despierta, y entonces se vuelve a leer. Pasado `maximo` siempre se lee. Un error no
 * se recuerda.
 */
export function recordado<T>(clave: string, plazos: { fresco: number; maximo: number }, leer: () => Promise<T>, ahora = Date.now()): Promise<T> {
  const r = recuerdos.get(clave);
  if (r) {
    const edad = ahora - r.t;
    if (edad < plazos.fresco || (edad < plazos.maximo && !baseDespierta(ahora))) return r.valor as Promise<T>;
  }
  const valor = leer();
  recuerdos.delete(clave);
  recuerdos.set(clave, { t: ahora, valor });
  valor.catch(() => {
    if (recuerdos.get(clave)?.valor === valor) recuerdos.delete(clave);
  });
  while (recuerdos.size > MAX_RECUERDOS) recuerdos.delete(recuerdos.keys().next().value as string);
  return valor;
}

/** Para las pruebas: empieza de cero. */
export function olvidarTodo() {
  recuerdos.clear();
  lectores.clear();
  usada = 0;
}

/** «Leyendo contigo ahora»: cuenta como lector quien latió en los últimos 3 minutos (el teléfono late cada 90 s). */
export const LECTOR_MS = 3 * 60_000;

const lectores = new Map<string, Map<string, number>>();

/** Anota el latido (o la salida) de una visita y devuelve cuántas otras leen ese capítulo ahora. */
export function latir(clave: string, token: string, salir: boolean, ahora = Date.now()) {
  const sala = lectores.get(clave) ?? new Map<string, number>();
  if (salir) sala.delete(token);
  else sala.set(token, ahora);
  for (const [t, visto] of sala) if (ahora - visto > LECTOR_MS) sala.delete(t);
  if (sala.size) lectores.set(clave, sala);
  else lectores.delete(clave);
  // De vez en cuando se barren los capítulos que nadie volvió a abrir.
  if (Math.random() < 0.05) {
    for (const [c, s] of lectores) {
      for (const [t, visto] of s) if (ahora - visto > LECTOR_MS) s.delete(t);
      if (!s.size) lectores.delete(c);
    }
  }
  return salir ? 0 : sala.size - 1;
}
