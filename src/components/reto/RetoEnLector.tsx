// El reto que se está respondiendo, dentro del lector normal (/salmos/1?reto=CODIGO): la persona lee con todas las
// herramientas del lector (interlineal, comentarios, estudio, audio) sin perder el camino de vuelta a las preguntas.
// Arriba del capítulo va la franja del reto; al bajar, queda una píldora flotante; al final, «Ya lo leí».
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Boton } from '@/components/ds/Boton';
import { Tarjeta } from '@/components/ds/Formas';
import { ChevronLeftIcon, ChevronRightIcon } from '@/components/icons';
import { sombras } from '@/lib/diseno';
import { t } from '@/lib/i18n';
import { markChapterRead } from '@/lib/progress';
import { type Colors } from '@/lib/theme';
import { navigate } from '@/lib/transition';

/** De vuelta al reto, a la pregunta donde iba (el reto quedó abierto detrás del lector). */
export function volverAlReto(codigo: string) {
  navigate(() => (router.canGoBack() ? router.back() : router.replace(`/r/${codigo}` as never)), 'back');
}

/** La franja al inicio del capítulo. */
export function FranjaReto({ codigo, colors }: { codigo: string; colors: Colors }) {
  return (
    <Tarjeta suave style={styles.franja} testID="reto-franja">
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[styles.kicker, { color: colors.warm }]}>{t('Estás en un reto')}</Text>
        <Text style={{ color: colors.text, fontSize: 14, lineHeight: 20 }}>{t('Lee con todas las herramientas. Las preguntas te esperan.')}</Text>
      </View>
      <Boton colors={colors} variante="primario" tamano="chico" icono={ChevronLeftIcon} label={t('Preguntas')} onPress={() => volverAlReto(codigo)} testID="reto-volver" />
    </Tarjeta>
  );
}

/**
 * Al bajar por el capítulo, la franja se vuelve una píldora flotante. El lector la pone encima de su píldora de
 * capítulos y la baja a su sitio cuando esa se esconde, para que siempre se vea.
 */
export function PildoraReto({ codigo, colors }: { codigo: string; colors: Colors }) {
  return (
    <Boton
      colors={colors}
      variante="primario"
      icono={ChevronLeftIcon}
      label={t('Volver a las preguntas')}
      onPress={() => volverAlReto(codigo)}
      style={sombras(colors).flota}
      testID="reto-volver-flota"
    />
  );
}

/** Al terminar el capítulo: cuenta como leído y sigue con las preguntas. */
export function FinReto({ codigo, book, chapter, colors }: { codigo: string; book: string; chapter: number; colors: Colors }) {
  return (
    <Tarjeta suave style={styles.fin} testID="reto-fin-lectura">
      <Text style={[styles.kicker, { color: colors.warm, textAlign: 'center' }]}>{t('Listo el capítulo')}</Text>
      <Boton
        colors={colors}
        label={t('Ya lo leí · Ir a las preguntas')}
        icono={ChevronRightIcon}
        iconoDespues
        ancho
        onPress={() => {
          void markChapterRead(book, chapter);
          volverAlReto(codigo);
        }}
        testID="reto-leido"
      />
    </Tarjeta>
  );
}

const styles = StyleSheet.create({
  franja: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  kicker: { fontSize: 13, fontWeight: '700' },
  fin: { gap: 12, marginTop: 24 },
});
