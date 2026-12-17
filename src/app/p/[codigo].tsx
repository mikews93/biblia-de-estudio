import { Redirect, useLocalSearchParams } from 'expo-router';

import { limpiarCodigoPlan, planUsuarioId } from '@/lib/planUsuario';

/** El enlace corto de un plan de la comunidad, zarzabiblia.com/p/CODIGO. */
export default function PlanCorto() {
  const { codigo } = useLocalSearchParams<{ codigo: string }>();
  return <Redirect href={`/planes/${planUsuarioId(limpiarCodigoPlan(codigo ?? ''))}` as never} />;
}
