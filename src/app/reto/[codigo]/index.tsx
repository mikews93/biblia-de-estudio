import { Stack, useLocalSearchParams } from 'expo-router';

import RetoFlujo from '@/components/reto/RetoFlujo';
import { limpiarCodigoReto } from '@/lib/retoTexto';

import { t } from '@/lib/i18n';
/** Un reto de preguntas (src/components/reto/RetoFlujo.tsx). El enlace corto es zarzabiblia.com/r/CODIGO. */
export default function RetoPantalla() {
  const { codigo, repaso, por } = useLocalSearchParams<{ codigo: string; repaso?: string; por?: string }>();
  return (
    <>
      <Stack.Screen options={{ headerShown: false, title: t('Reto de preguntas') }} />
      <RetoFlujo codigo={limpiarCodigoReto(codigo ?? '')} repaso={repaso === '1'} por={por} />
    </>
  );
}
