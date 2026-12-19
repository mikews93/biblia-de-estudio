// El estudio profundo por capítulos (Mike, 2026-12-18): la respuesta de la IA trae títulos «## …»; cada uno es un
// capítulo que se pasa como historia. Lo que va antes del primer título es la entrada.

export type CapituloEstudio = { titulo: string; texto: string };

export function capitulosDe(texto: string): { entrada: string; capitulos: CapituloEstudio[] } {
  const lineas = texto.split('\n');
  const capitulos: CapituloEstudio[] = [];
  const entrada: string[] = [];
  let actual: CapituloEstudio | null = null;
  for (const l of lineas) {
    const m = /^##\s+(.+?)\s*#*\s*$/.exec(l);
    if (m) {
      actual = { titulo: m[1].replace(/\*\*/g, '').trim(), texto: '' };
      capitulos.push(actual);
    } else if (actual) actual.texto += (actual.texto ? '\n' : '') + l;
    else entrada.push(l);
  }
  for (const c of capitulos) c.texto = c.texto.trim();
  return { entrada: entrada.join('\n').trim(), capitulos };
}
