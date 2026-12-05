// El versículo de las publicaciones de Zarza en la versión que lee cada quien. El servidor las guarda con la RV1909
// (dominio público, la misma para todos); al mostrarlas se cambia por la versión elegida en la app. Si esa versión no
// se puede cargar (sin conexión una con derechos, sin licencia), se queda en la RV1909.

import { useCapitulo } from './enVersion';
import type { Publicacion } from './social';

export function useCitaZarza(post: Publicacion): { cita: string | null; version: string | null } {
  const propia = !!post.autorOficial && !!post.libro && !!post.capitulo && !!post.versiculo && !!post.cita;
  const leido = useCapitulo(propia ? post.libro! : undefined, propia ? post.capitulo! : undefined);
  const texto = propia ? leido?.verses.find(([n]) => n === post.versiculo)?.[1] : undefined;
  return texto ? { cita: texto, version: leido!.sigla } : { cita: post.cita, version: post.version };
}
