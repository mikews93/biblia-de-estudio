import { Redirect, useLocalSearchParams } from 'expo-router';

import { limpiarCodigoReto } from '@/lib/retoTexto';

/** El enlace corto de un reto, zarzabiblia.com/r/CODIGO (el del QR al terminar de presentar). */
export default function RetoCorto() {
  const { codigo } = useLocalSearchParams<{ codigo: string }>();
  return <Redirect href={`/reto/${limpiarCodigoReto(codigo ?? '')}` as never} />;
}
