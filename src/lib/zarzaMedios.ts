// Videos, historias y carruseles de las redes de Zarza (Rvela) para la Comunidad: se suben desde /cuidar y Zarza
// los publica sola cada pocos días (api/_zarza.ts).

import { api } from './comunidad';
import type { FormaMedio } from './social';

export type TipoMedio = 'video' | 'historia' | 'carrusel';

export type MedioZarza = {
  id: string;
  tipo: TipoMedio;
  urls: string[];
  texto: string | null;
  formato: FormaMedio;
  publicado: string | null;
  veces: number;
  creado: string;
};

export const listarMedios = () => api<{ medios: MedioZarza[] }>('cuidarMedios').then((r) => r.medios);

export const subirMedio = (tipo: TipoMedio, enlaces: string, texto: string, formato: FormaMedio) =>
  api<{ id: string }>('cuidarSubirMedio', { tipo, enlaces, texto, formato });

export const quitarMedio = (id: string) => api('cuidarQuitarMedio', { id });
