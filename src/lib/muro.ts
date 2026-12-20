// Cliente de los muros con candado (api/_muros.ts por /api/comunidades). Con o sin cuenta: sin cuenta, con el id del
// teléfono de los eventos. Las reglas y los textos están en src/lib/muroTexto.ts.

import { useCallback, useEffect, useState } from 'react';

import { api } from './comunidad';
import { participanteId } from './eventos';
import { type MuroVista, tipoDe } from './muroTexto';

const conTelefono = async (body: Record<string, unknown>) => ({ participante: await participanteId(), ...body });

/** Cuenta, sin saber quién, qué pasa en cada muro (src/lib/usoClaves.ts ACCIONES). */
export const contarMuro = (muro: string, que: 'ver' | 'tocar' | 'escribir' | 'leer') => {
  const t = tipoDe(muro);
  if (!t) return;
  void import('./medir').then((m) => m.contar(`funcion:muro-${t}-${que}`)).catch(() => {});
};

export const verMuro = async (muro: string) => (await api<{ vista: MuroVista }>('muroVer', await conTelefono({ muro }))).vista;
export const tocarMuro = async (muro: string, eleccion: string | null) =>
  (await api<{ vista: MuroVista }>('muroTocar', await conTelefono({ muro, eleccion }))).vista;
export const escribirMuro = async (muro: string, texto: string, anonima: boolean, eleccion?: string | null) =>
  (await api<{ vista: MuroVista }>('muroEscribir', await conTelefono({ muro, texto, anonima, ...(eleccion !== undefined && { eleccion }) }))).vista;
export const quitarDelMuro = async (muro: string) => (await api<{ vista: MuroVista }>('muroQuitar', await conTelefono({ muro }))).vista;
export const ocultarDelMuro = async (muro: string, id: number, oculta: boolean) =>
  (await api<{ vista: MuroVista }>('muroOcultar', await conTelefono({ muro, id, oculta }))).vista;

/** Reportar la línea de otra persona: deja de verla al instante. */
export const reportarDelMuro = async (muro: string, id: number) =>
  (await api<{ vista: MuroVista }>('muroReportar', await conTelefono({ muro, id }))).vista;

/** El estado de un muro: se carga al montar y cada acción lo reemplaza con lo que devuelve el servidor. */
export function useMuro(muro: string | null) {
  // Cada vista va con su muro: al cambiar de muro no se ve la del anterior mientras llega la nueva.
  const [estado, setEstado] = useState<{ muro: string; vista: MuroVista } | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<{ muro: string | null; texto: string } | null>(null);
  useEffect(() => {
    if (!muro) return;
    let vivo = true;
    verMuro(muro)
      .then((v) => vivo && setEstado({ muro, vista: v }))
      .catch(() => vivo && setError({ muro, texto: 'sin-red' }));
    return () => {
      vivo = false;
    };
  }, [muro]);
  const hacer = useCallback(
    async (fn: () => Promise<MuroVista>) => {
      setCargando(true);
      setError(null);
      try {
        const v = await fn();
        if (muro) setEstado({ muro, vista: v });
        return v;
      } catch (e) {
        setError({ muro, texto: (e as Error).message || 'No se pudo enviar' });
        return null;
      } finally {
        setCargando(false);
      }
    },
    [muro],
  );
  return {
    vista: estado && estado.muro === muro ? estado.vista : null,
    cargando,
    error: error && error.muro === muro ? error.texto : null,
    hacer,
  };
}
