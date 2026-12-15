import { Redirect, useLocalSearchParams } from 'expo-router';

import { limpiarCodigoReto } from '@/lib/retoTexto';

/** El enlace corto de un reto, zarzabiblia.com/r/CODIGO (el del QR al terminar de presentar). */
export default function RetoCorto() {
  const { codigo, por } = useLocalSearchParams<{ codigo: string; por?: string }>();
  const de = por && /^[A-Za-z0-9]{4,12}$/.test(por) ? `?por=${por}` : '';
  return <Redirect href={`/reto/${limpiarCodigoReto(codigo ?? '')}${de}` as never} />;
}
