import { Children, cloneElement, isValidElement, useCallback, useState, type ReactElement, type ReactNode } from 'react';
import { type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { Colors } from '@/lib/theme';

import { t as tr } from '@/lib/i18n';
/** Lo que asoma de la tarjeta siguiente, para que se note que se desliza. */
const ASOMA = 36;
const GAP = 12;

/** Lo que recibe cada tarjeta del carrusel: un estilo para estirarse a la altura de la más alta. */
export type EnCarrusel = { estilo?: object };

/**
 * «Hoy en Zarza» (Mike, 2026-12-15: Hoy menos cargado): lo que hay para descubrir hoy (Para ti, la comunidad, la
 * palabra y el sermón del día, el próximo reto) en un carrusel de una tarjeta a la vez, en vez de una tarjeta debajo de
 * otra. En pantallas anchas (`columna`) van una debajo de otra, porque ahí sobra lugar a la derecha.
 *
 * Cada tarjeta decide sola si hoy tiene algo (devuelve null o espera a la red): la diapositiva que queda vacía se
 * encoge a cero, así no deja huecos ni cuenta en los puntos.
 */
export default function HoyEnZarza({ colors, columna, children }: { colors: Colors; columna?: boolean; children: ReactNode }) {
  const tarjetas = Children.toArray(children).filter(isValidElement) as ReactElement[];
  const [ancho, setAncho] = useState(0);
  const [llenas, setLlenas] = useState<Record<string, boolean>>({});
  const [actual, setActual] = useState(0);

  const marcar = useCallback((key: string, llena: boolean) => setLlenas((m) => (m[key] === llena ? m : { ...m, [key]: llena })), []);
  const conAlgo = tarjetas.filter((t) => llenas[String(t.key)]);
  const ninguna = Object.keys(llenas).length === tarjetas.length && conAlgo.length === 0;
  const paso = Math.max(0, ancho - ASOMA) + GAP;
  // Una sola tarjeta: a todo el ancho, sin asomar nada.
  const sola = conAlgo.length <= 1;
  const anchoTarjeta = sola ? ancho : Math.max(0, ancho - ASOMA);

  const alDeslizar = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (paso > GAP) setActual(Math.round(e.nativeEvent.contentOffset.x / paso));
  };

  if (columna) {
    return (
      <View style={[s.columna, ninguna && s.oculto]} pointerEvents={ninguna ? 'none' : 'auto'} testID="hoy-en-zarza">
        {conAlgo.length > 0 && <Text style={[s.kicker, { color: colors.muted }]}>{tr('Hoy en Zarza')}</Text>}
        {tarjetas.map((t) => (
          <Diapositiva key={t.key} id={String(t.key)} marcar={marcar} llena={!!llenas[String(t.key)]}>
            {t}
          </Diapositiva>
        ))}
      </View>
    );
  }

  return (
    <View
      style={[ninguna && s.oculto]}
      pointerEvents={ninguna ? 'none' : 'auto'}
      onLayout={(e: LayoutChangeEvent) => setAncho(Math.round(e.nativeEvent.layout.width))}
      testID="hoy-en-zarza"
    >
      {conAlgo.length > 0 && (
        <View style={s.head}>
          <Text style={[s.kicker, { color: colors.muted }]}>{tr('Hoy en Zarza')}</Text>
          {!sola && <Text style={{ color: colors.muted, fontSize: 12 }}>{tr('Desliza →')}</Text>}
        </View>
      )}
      {ancho > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={paso}
          decelerationRate="fast"
          disableIntervalMomentum
          onScroll={alDeslizar}
          scrollEventThrottle={32}
          // Hasta el borde de la pantalla: la tarjeta siguiente asoma por la derecha.
          style={{ marginRight: -20 }}
          contentContainerStyle={{ paddingRight: 20, alignItems: 'stretch' }}
        >
          {tarjetas.map((t) => {
            const llena = !!llenas[String(t.key)];
            return (
              <View key={t.key} style={llena ? { width: anchoTarjeta, marginRight: GAP } : [s.fuera, { width: anchoTarjeta || ancho }]} pointerEvents={llena ? 'auto' : 'none'}>
                <Diapositiva id={String(t.key)} marcar={marcar} llena={llena}>
                  {/* Las tarjetas se estiran para que todas midan lo mismo que la más alta. */}
                  {cloneElement(t as ReactElement<{ estilo?: object }>, { estilo: s.estirar })}
                </Diapositiva>
              </View>
            );
          })}
        </ScrollView>
      )}
      {conAlgo.length > 1 && (
        <View style={s.puntos} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {conAlgo.map((t, i) => (
            <View
              key={t.key}
              style={[s.punto, i === Math.min(actual, conAlgo.length - 1) ? { width: 18, backgroundColor: colors.text } : { backgroundColor: colors.border }]}
            />
          ))}
        </View>
      )}
    </View>
  );
}

/** Mide lo que dibuja la tarjeta: si no dibuja nada, avisa para que no ocupe lugar. */
function Diapositiva({ id, marcar, llena, children }: { id: string; marcar: (id: string, llena: boolean) => void; llena: boolean; children: ReactNode }) {
  return (
    <View style={[s.diapositiva, !llena && s.fuera]} onLayout={(e) => marcar(id, e.nativeEvent.layout.height > 1)}>
      {children}
    </View>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  kicker: { fontSize: 11, fontWeight: '700', letterSpacing: 1.2, textTransform: 'uppercase' },
  columna: { gap: 16 },
  diapositiva: { flexGrow: 1 },
  estirar: { flexGrow: 1 },
  // Fuera del flujo (no suma huecos ni corre el carrusel) pero dibujada, para poder medir si la tarjeta trae algo.
  fuera: { position: 'absolute', left: 0, top: 0, right: 0, opacity: 0 },
  oculto: { position: 'absolute', left: 0, right: 0, opacity: 0 },
  puntos: { flexDirection: 'row', gap: 5, justifyContent: 'center', marginTop: 12 },
  punto: { width: 6, height: 6, borderRadius: 3 },
});
