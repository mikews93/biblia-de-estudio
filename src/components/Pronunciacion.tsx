import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { ListenIcon, PauseIcon } from '@/components/icons';
import { Boton, FilaBotones } from '@/components/ds';
import { t } from '@/lib/i18n';
import { type TiemposOriginal, sonarTramo, tiemposOriginal, tramoPalabra, tramoVersiculo, usePronunciacion } from '@/lib/pronunciar';
import { useColors } from '@/lib/theme';

type Props = { book: string; chapter: number; verse: number; index: number };

/**
 * «Escuchar» en la ficha de una palabra hebrea o griega: suena la palabra tal como la lee la grabación del capítulo
 * y, si se quiere, su versículo entero. Si esa palabra no se lee en la grabación (en el NT, las que solo trae el
 * texto tradicional), no aparece nada.
 */
export default function Pronunciacion({ book, chapter, verse, index }: Props) {
  const colors = useColors();
  const { sonando, cargando, error } = usePronunciacion();
  const [tiempos, setTiempos] = useState<{ id: string; t: TiemposOriginal | null } | null>(null);
  const id = `${book}.${chapter}`;
  useEffect(() => {
    let vivo = true;
    tiemposOriginal(book, chapter).then((t) => vivo && setTiempos({ id, t }));
    return () => {
      vivo = false;
    };
  }, [book, chapter, id]);
  const t0 = tiempos?.id === id ? tiempos.t : null;
  const palabra = t0 && tramoPalabra(t0, verse, index);
  const versiculo = t0 && tramoVersiculo(t0, verse);
  if (!palabra) return null;
  const clavePalabra = `${id}.${verse}.${index}`;
  const claveVersiculo = `${id}.${verse}`;
  const oyendo = sonando === clavePalabra || sonando === claveVersiculo;
  return (
    <View style={styles.caja}>
      <FilaBotones style={styles.fila}>
        <Boton
          label={sonando === clavePalabra ? t('Parar') : t('Escuchar')}
          icono={sonando === clavePalabra ? PauseIcon : ListenIcon}
          variante="contorno"
          tamano="chico"
          ocupado={cargando === clavePalabra}
          onPress={() => sonarTramo(clavePalabra, palabra)}
          accessibilityLabel={t('Escuchar cómo se pronuncia')}
          testID="pronunciar-palabra"
        />
        {versiculo && (
          <Boton
            label={sonando === claveVersiculo ? t('Parar') : t('En su versículo')}
            icono={sonando === claveVersiculo ? PauseIcon : undefined}
            variante="quieto"
            tamano="chico"
            ocupado={cargando === claveVersiculo}
            onPress={() => sonarTramo(claveVersiculo, versiculo)}
            accessibilityLabel={t('Escuchar el versículo en {idioma}', { idioma: t(palabra.idioma) })}
            testID="pronunciar-versiculo"
          />
        )}
      </FilaBotones>
      {error ? (
        <Text style={[styles.nota, { color: colors.danger }]}>{t(error)}</Text>
      ) : (
        <Text style={[styles.nota, { color: colors.muted }]} numberOfLines={2}>
          {oyendo ? palabra.credito : t('Lectura en {idioma} de {lector}', { idioma: t(palabra.idioma), lector: palabra.lector })}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  caja: { alignItems: 'center', marginTop: 10, alignSelf: 'stretch' },
  fila: { justifyContent: 'center' },
  nota: { fontSize: 11.5, marginTop: 6, textAlign: 'center' },
});
