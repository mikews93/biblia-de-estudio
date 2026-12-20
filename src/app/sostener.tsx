import { Redirect, Stack, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient as SvgGradient, Rect, Stop } from 'react-native-svg';

import Appear from '@/components/Appear';
import SembrarPlay from '@/components/SembrarPlay';
import { text } from '@/components/comunidad/ui';
import {
  ChurchIcon,
  ExternalIcon,
  FlagIcon,
  HeartIcon,
  InviteIcon,
  ListenIcon,
  MusicIcon,
  PrayIcon,
  SparkIcon,
  type IconProps,
} from '@/components/icons';
import Brasa, { Llamita } from '@/components/sembrar/Brasa';
import Noche, { NOCHE } from '@/components/sembrar/Noche';
import {
  CARTA,
  CORREO_SOSTENER,
  ENLACE_CANCELAR,
  ENLACE_GITHUB,
  ENLACE_IGLESIAS,
  FONDO,
  HAY_APORTE_IGLESIAS,
  HAY_SOSTENER,
  PAGO_PLAY,
  STRIPE_MENSUAL,
  STRIPE_UNA_VEZ,
  TEXTO_BENEFICIO,
  conCuenta,
  cubierta,
  mesCubierto,
} from '@/lib/sostener';
import { useAccount } from '@/lib/comunidad';
import { contarSembrar } from '@/lib/sembrar';
import { SIEMBRAS } from '@/lib/sembrarTexto';
import { Colors, isDark, serif, useColors } from '@/lib/theme';

import { t } from '@/lib/i18n';
type Forma = {
  icon: (p: IconProps) => React.ReactNode;
  titulo: string;
  detalle: string;
  puntos: string[];
  boton: string;
  enlace: string | null;
  /** El botón abre una pantalla de la app en vez de un enlace externo. */
  ruta?: string;
  /** Un enlace dentro de la app debajo del botón. */
  extra?: { texto: string; accion: string; ruta: string };
  /** Montos al mes y otras formas de pagar en vez de un solo botón. */
  pagos?: Pago[];
};

type Pago = { boton: string; nota: string; enlace: string | null };

/** Formas de sostener sin dinero: para que nadie sienta que vale menos por no poder dar (Marcos 12:42-44). */
const SIN_DINERO: {
  icon: (p: IconProps) => React.ReactNode;
  titulo: string;
  detalle: string;
  ruta?: string;
}[] = [
  {
    icon: PrayIcon,
    titulo: 'Ora por Zarza',
    detalle: 'Por quienes la usan, por sabiduría al hacerla y por quien la necesita y aún no la conoce.',
  },
  {
    icon: InviteIcon,
    titulo: 'Invita a un amigo',
    detalle: 'Con tu enlace, para que estudie contigo.',
    ruta: '/invitar',
  },
  {
    icon: FlagIcon,
    titulo: 'Cuéntanos qué falla o qué falta',
    detalle: 'Cada reporte hace la app mejor para todos.',
    ruta: '/acerca',
  },
  {
    icon: ChurchIcon,
    titulo: 'Cuéntale a tu pastor',
    detalle: 'Si a tu iglesia le sirve, puede ser anfitriona.',
    ruta: '/iglesia/postular',
  },
];

const TODAS = (): Forma[] => [
  {
    icon: HeartIcon,
    titulo: t('Círculo de sembradores'),
    detalle: PAGO_PLAY
      ? t('Un aporte pequeño, cada mes o una vez, mantiene encendida la lámpara de otros.')
      : t('Un aporte pequeño cada mes, de 1, 3 o 5 dólares, mantiene encendida la lámpara de otros.'),
    puntos: [
      t(TEXTO_BENEFICIO),
      t('La Biblia, los estudios ya preparados y todo lo demás siguen gratis para todos.'),
      t('Ves en qué se gasta cada dólar, factura por factura.'),
    ],
    boton: t('Sembrar'),
    enlace: null,
    pagos: [
      {
        boton: t('Una sola vez, lo que quieras'),
        nota: t('Con tarjeta, Apple Pay o Google Pay'),
        enlace: STRIPE_UNA_VEZ,
      },
      {
        boton: t('Patrocinar en GitHub'),
        nota: t('Para quien ya usa GitHub · sin comisión'),
        enlace: ENLACE_GITHUB,
      },
    ],
  },
  {
    icon: ChurchIcon,
    titulo: t('Zarza para Iglesias'),
    detalle: t('Tu iglesia aporta de 15 a 50 dólares al mes y su gente estudia con más preguntas al día.'),
    puntos: [
      t('Un espacio para el grupo: planes de lectura, célula en vivo y eventos.'),
      t('Un código QR para que los miembros entren sin pasos técnicos.'),
      t('Su nombre como iglesia anfitriona, con discreción.'),
    ],
    boton: t('Postular mi iglesia'),
    enlace: ENLACE_IGLESIAS,
    // La iglesia se postula en la app; el aporte se arregla después de aprobarla.
    ruta: '/iglesia/postular',
    extra: {
      texto: t('¿Tu iglesia ya es anfitriona?'),
      accion: t('Entra con su código'),
      ruta: '/iglesia',
    },
  },
  {
    icon: ListenIcon,
    titulo: t('Padrinos de un libro'),
    detalle: t('Una familia o una iglesia hace posible el audio dramatizado de un libro de la Biblia.'),
    puntos: [t('Cada capítulo cuesta unos 5.000 créditos de voz.'), t('Una línea en los créditos del audio, nunca en el texto.')],
    boton: t('Apadrinar un libro'),
    enlace: ENLACE_IGLESIAS,
  },
];

/** En Android solo el Círculo, pagado con Google Play: iglesias y padrinos se arreglan fuera de la app. */
const FORMAS = () => (HAY_APORTE_IGLESIAS ? TODAS() : TODAS().slice(0, 1));

/** Sostén Zarza: cuánto cuesta el mes, cuánto cubrió la comunidad y las formas de ayudar. En la web y en Android. */
export default function Sostener() {
  const colors = useColors();
  useEffect(() => {
    if (HAY_SOSTENER) contarSembrar('paso:sembrar:2-abrio');
  }, []);
  if (!HAY_SOSTENER) return <Redirect href="/" />;
  const parte = FONDO ? cubierta(FONDO) : null;
  const cubierto = mesCubierto();

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: t('Sostén Zarza') }} />
      <Appear>
        <Noche style={styles.hero} testID="sostener-hero">
          <Brasa size={96} />
          <Text style={[styles.kicker, { color: NOCHE.fuego }]}>{t('Sostén Zarza')}</Text>
          <Text style={[styles.heroTitle, { color: NOCHE.text }]}>{t('Que la zarza siga ardiendo')}</Text>
          <Text style={[styles.heroBody, { color: NOCHE.muted }]}>
            {t(
              'Zarza es gratis, sin anuncios y sin vender datos. Las voces y la IA cuestan cada mes, y personas como tú lo sostienen para que nadie tenga que pagar por estudiar la Biblia.',
            )}
          </Text>
          <Text style={[styles.cita, { color: NOCHE.muted }]}>{t('«La zarza ardía en fuego, y la zarza no se consumía.» Éxodo 3:2')}</Text>
          {FONDO && parte !== null && (
            <View style={styles.fondo}>
              <View style={[styles.bar, { backgroundColor: NOCHE.border }]}>
                <View
                  style={[
                    styles.barFill,
                    {
                      width: `${Math.round(parte * 100)}%`,
                      backgroundColor: NOCHE.fuego,
                    },
                  ]}
                />
              </View>
              <Text style={[text.small, { color: NOCHE.text, fontWeight: '700' }]}>
                En {FONDO.mes} la comunidad mantiene encendida la lámpara: {Math.round(parte * 100)} %
              </Text>
              <Text style={[text.small, { color: NOCHE.muted }]}>
                {usd(FONDO.cubierto)} de {usd(FONDO.gasto)} entre IA, voces y servidores
                {FONDO.sembradores ? ` · ${FONDO.sembradores} ${FONDO.sembradores === 1 ? 'sembrador' : 'sembradores'}` : ''}
              </Text>
              {!!FONDO.partidas?.length && (
                <View style={[styles.partidas, { borderColor: NOCHE.border }]} testID="partidas">
                  {FONDO.partidas.map((p) => (
                    <View key={p.concepto} style={styles.partida}>
                      <Text style={[text.small, { color: NOCHE.muted, flex: 1 }]}>{p.concepto}</Text>
                      <Text style={[text.small, { color: NOCHE.text, fontWeight: '600' }]}>{usd(p.monto)}</Text>
                    </View>
                  ))}
                </View>
              )}
              {FONDO.logro && (
                <Text style={[text.small, { color: NOCHE.text, textAlign: 'center' }]}>
                  <Text style={{ fontWeight: '700' }}>Lo que hizo posible: </Text>
                  {FONDO.logro}
                </Text>
              )}
            </View>
          )}
          {cubierto && (
            <View style={[styles.cubierto, { backgroundColor: NOCHE.accentSoft }]} testID="mes-cubierto">
              <Text style={[text.body, { color: NOCHE.text, textAlign: 'center', fontWeight: '700' }]}>
                {t('Este mes ya está cubierto')}
              </Text>
              <Text style={[text.small, { color: NOCHE.text, textAlign: 'center', lineHeight: 19 }]}>
                Gracias
                {FONDO?.sembradores ? ` a ${FONDO.sembradores} sembradores` : ''}: Zarza sigue gratis para todos. Como en Éxodo 36, ya hay
                lo suficiente, así que no hace falta dar más este mes.
              </Text>
            </View>
          )}
        </Noche>
      </Appear>

      <Appear delay={40}>
        <Carta colors={colors} />
      </Appear>

      <Appear delay={60}>
        <Elegir colors={colors} cubierto={cubierto} />
      </Appear>

      {FORMAS()
        .slice(1)
        .map((f, i) => (
          <Appear key={f.titulo} delay={100 + i * 40}>
            <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, shadow(colors)]}>
              <View style={styles.cardHead}>
                <View style={[styles.icon, { backgroundColor: colors.accentSoft }]}>
                  <f.icon color={colors.accent} size={20} />
                </View>
                <Text style={[styles.cardTitle, { color: colors.text }]}>{f.titulo}</Text>
              </View>
              <Text style={[text.body, { color: colors.text, marginTop: 10 }]}>{f.detalle}</Text>
              <View style={{ gap: 6, marginTop: 10 }}>
                {f.puntos.map((p) => (
                  <View key={p} style={styles.point}>
                    <View style={[styles.dot, { backgroundColor: colors.accent }]} />
                    <Text style={[text.small, { color: colors.muted, flex: 1 }]}>{p}</Text>
                  </View>
                ))}
              </View>
              <Pressable
                onPress={() => (f.ruta ? router.push(f.ruta as never) : f.enlace && Linking.openURL(f.enlace))}
                disabled={!f.enlace && !f.ruta}
                accessibilityRole="link"
                style={({ pressed }) => [
                  styles.button,
                  f.enlace || f.ruta ? { backgroundColor: colors.accent } : { borderColor: colors.border, borderWidth: 1 },
                  pressed && { opacity: 0.8 },
                ]}
              >
                <Text
                  style={{
                    color: f.enlace || f.ruta ? colors.background : colors.muted,
                    fontWeight: '700',
                    fontSize: 15,
                  }}
                >
                  {f.enlace || f.ruta ? f.boton : t('Muy pronto')}
                </Text>
              </Pressable>
              {f.extra && (
                <Pressable onPress={() => router.push(f.extra!.ruta as never)} accessibilityRole="link" style={styles.extra}>
                  <Text style={[text.small, { color: colors.muted, textAlign: 'center' }]}>
                    {f.extra.texto} <Text style={{ color: colors.accent, fontWeight: '700' }}>{f.extra.accion}</Text>
                  </Text>
                </Pressable>
              )}
            </View>
          </Appear>
        ))}

      <Appear delay={190}>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, shadow(colors)]} testID="sin-dinero">
          <Text style={[styles.cardTitle, { color: colors.text }]}>{t('No todo se sostiene con dinero')}</Text>
          <Text style={[text.body, { color: colors.muted, marginTop: 6 }]}>
            {t('Zarza también se sostiene con oración, con amigos que llegan y con quien avisa cuando algo falla. Todo cuenta igual.')}
          </Text>
          <View style={{ marginTop: 12 }}>
            {SIN_DINERO.map((f, i) => {
              const contenido = (
                <>
                  <View style={[styles.icon, { backgroundColor: colors.accentSoft }]}>
                    <f.icon color={colors.accent} size={18} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text
                      style={{
                        color: colors.text,
                        fontWeight: '700',
                        fontSize: 15,
                      }}
                    >
                      {t(f.titulo)}
                    </Text>
                    <Text style={[text.small, { color: colors.muted, marginTop: 2, lineHeight: 18 }]}>{t(f.detalle)}</Text>
                  </View>
                  {f.ruta && <Text style={{ color: colors.accent, fontSize: 18 }}>›</Text>}
                </>
              );
              const borde = i > 0 && {
                borderTopWidth: StyleSheet.hairlineWidth,
                borderColor: colors.border,
              };
              return f.ruta ? (
                <Pressable
                  key={f.titulo}
                  onPress={() => router.push(f.ruta as never)}
                  accessibilityRole="link"
                  style={({ pressed }) => [styles.sinDinero, borde, pressed && { opacity: 0.7 }]}
                >
                  {contenido}
                </Pressable>
              ) : (
                <View key={f.titulo} style={[styles.sinDinero, borde]}>
                  {contenido}
                </View>
              );
            })}
          </View>
        </View>
      </Appear>

      <Appear delay={210}>
        <View style={[styles.note, { borderColor: colors.border }]}>
          <SparkIcon color={colors.muted} size={16} />
          <Text style={[text.small, { color: colors.muted, flex: 1 }]}>
            {t(
              'Si un mes no alcanza, solo se pausan las preguntas nuevas a la IA. La Biblia, los estudios ya preparados, los planes y el audio siguen abiertos para todos.',
            )}
          </Text>
        </View>
      </Appear>
    </ScrollView>
  );
}

/**
 * Si su aporte vale, hasta cuándo tiene el doble; sin sesión, que entre antes de sembrar para que el beneficio quede en
 * su cuenta (el aporte sin cuenta igual se agradece).
 */
function EstadoSembrador({ colors, hasta, conSesion, listo }: { colors: Colors; hasta?: string; conSesion: boolean; listo: boolean }) {
  if (!listo) return null;
  if (hasta) {
    const fecha = new Date(hasta).toLocaleDateString('es', {
      day: 'numeric',
      month: 'long',
    });
    return (
      <View style={[styles.estado, { backgroundColor: colors.accentSoft }]} testID="estado-sembrador">
        <HeartIcon color={colors.accent} size={18} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }}>{t('Eres sembrador')}</Text>
          <Text style={[text.small, { color: colors.muted, marginTop: 2, lineHeight: 18 }]}>
            Tienes el doble de IA y voces hasta el {fecha}. Si es mensual, se renueva solo.
          </Text>
        </View>
      </View>
    );
  }
  if (conSesion) return null;
  return (
    <Pressable
      onPress={() => router.push('/cuenta' as never)}
      accessibilityRole="link"
      style={({ pressed }) => [styles.estado, { borderColor: colors.border, borderWidth: 1 }, pressed && { opacity: 0.75 }]}
      testID="entrar-para-sembrar"
    >
      <Text style={[text.small, { color: colors.muted, flex: 1, lineHeight: 18 }]}>
        {t('Entra con tu cuenta antes de sembrar para que el doble quede en ella.')}{' '}
        <Text style={{ color: colors.accent, fontWeight: '700' }}>{t('Entrar')}</Text>
      </Text>
    </Pressable>
  );
}

/** Que lo pida una persona: su cara, su nombre y unas líneas suyas, como una carta en papel. */
function Carta({ colors }: { colors: Colors }) {
  const oscuro = isDark(colors);
  const papel = oscuro ? '#211A14' : '#FBF5EA';
  const tinta = oscuro ? '#F1E6D4' : '#3A2A1C';
  const borde = oscuro ? '#3A2E24' : '#EADCC4';
  return (
    <View style={[styles.carta, { backgroundColor: papel, borderColor: borde }, shadow(colors)]} testID="carta">
      <Text style={[styles.cartaTexto, { color: tinta }]}>{t(CARTA.texto)}</Text>
      <View style={[styles.firmaFila, { borderColor: borde }]}>
        {CARTA.foto ? (
          <Image source={{ uri: CARTA.foto }} style={styles.foto} accessibilityIgnoresInvertColors />
        ) : (
          <View
            style={[
              styles.foto,
              {
                backgroundColor: colors.warmSoft,
                alignItems: 'center',
                justifyContent: 'center',
              },
            ]}
          >
            <Text
              style={{
                color: colors.warm,
                fontFamily: serif,
                fontSize: 22,
                fontWeight: '700',
              }}
            >
              {CARTA.nombre[0]}
            </Text>
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Text
            style={{
              color: tinta,
              fontFamily: serif,
              fontStyle: 'italic',
              fontSize: 19,
            }}
          >
            — {CARTA.nombre}
          </Text>
          <Text style={[text.small, { color: colors.muted }]}>{t(CARTA.firma)}</Text>
        </View>
      </View>
    </View>
  );
}

const ICONO_SIEMBRA: Record<number, (p: IconProps) => React.ReactNode> = {
  1: ListenIcon,
  3: MusicIcon,
  5: SparkIcon,
};

/**
 * Elegir qué sembrar: cada monto es algo que se puede imaginar (dos pódcasts, un dramatizado, un mes de preguntas), el
 * del medio ya elegido, y un solo botón grande. Debajo, una sola vez o GitHub, y lo que recibe quien siembra.
 */
function Elegir({ colors, cubierto }: { colors: Colors; cubierto: boolean }) {
  const cuenta = useAccount();
  const circulo = TODAS()[0];
  const opciones = SIEMBRAS.flatMap((s) => {
    const m = STRIPE_MENSUAL.find((x) => x.monto === s.monto);
    return PAGO_PLAY || m ? [{ ...s, enlace: m?.enlace ?? null }] : [];
  });
  const [elegido, setElegido] = useState<number>(opciones[Math.floor(opciones.length / 2)]?.monto ?? 0);
  const opcion = opciones.find((o) => o.monto === elegido);
  const sembrarAhora = () => {
    if (!opcion?.enlace) return;
    contarSembrar('paso:sembrar:3-eligio');
    Linking.openURL(conCuenta(opcion.enlace, cuenta.usuario?.id));
  };

  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, shadow(colors)]} testID="elegir-siembra">
      <Text style={[styles.kicker, { color: colors.warm }]}>{circulo.titulo}</Text>
      <Text style={[styles.elegirTitulo, { color: colors.text }]}>{t('Elige qué sembrar')}</Text>
      <Text style={[text.small, { color: colors.muted, marginTop: 4, lineHeight: 19 }]}>
        {t('Cada mes, para alguien que todavía no conoces.')}
      </Text>
      {cubierto && (
        <Text style={[text.small, { color: colors.muted, marginTop: 8 }]}>
          {t('Este mes no hace falta. Si quieres sembrar para los meses que vienen, aquí está.')}
        </Text>
      )}

      <View style={{ gap: 10, marginTop: 16 }} accessibilityRole={PAGO_PLAY ? undefined : 'radiogroup'}>
        {opciones.map((o) => {
          const Icono = ICONO_SIEMBRA[o.monto] ?? SparkIcon;
          const activo = !PAGO_PLAY && o.monto === elegido;
          const contenido = (
            <>
              <View style={[styles.siembraIcono, { backgroundColor: activo ? colors.warm : colors.warmSoft }]}>
                <Icono color={activo ? colors.background : colors.warm} size={20} />
              </View>
              <View style={{ flex: 1 }}>
                <Text
                  style={{
                    color: colors.text,
                    fontWeight: '700',
                    fontSize: 16,
                  }}
                >
                  {t(o.titulo)}
                </Text>
                <Text style={[text.small, { color: colors.muted, marginTop: 2, lineHeight: 18 }]}>{t(o.detalle)}</Text>
              </View>
              {!PAGO_PLAY && (
                <View style={{ alignItems: 'flex-end', gap: 6 }}>
                  <Text
                    style={{
                      color: activo ? colors.warm : colors.text,
                      fontWeight: '800',
                      fontSize: 17,
                    }}
                  >
                    {o.monto} USD
                  </Text>
                  <View style={[styles.radio, { borderColor: activo ? colors.warm : colors.border }]}>
                    {activo && <View style={[styles.radioPunto, { backgroundColor: colors.warm }]} />}
                  </View>
                </View>
              )}
            </>
          );
          return PAGO_PLAY ? (
            <View key={o.monto} style={[styles.siembra, { borderColor: colors.border }]}>
              {contenido}
            </View>
          ) : (
            <Pressable
              key={o.monto}
              onPress={() => setElegido(o.monto)}
              accessibilityRole="radio"
              accessibilityState={{ checked: activo }}
              accessibilityLabel={`${t(o.titulo)}, ${t('{monto} USD al mes', { monto: o.monto })}`}
              testID={`sembrar-opcion-${o.monto}`}
              style={({ pressed }) => [
                styles.siembra,
                {
                  borderColor: activo ? colors.warm : colors.border,
                  backgroundColor: activo ? colors.warmSoft : 'transparent',
                },
                pressed && { opacity: 0.85 },
              ]}
            >
              {contenido}
            </Pressable>
          );
        })}
      </View>

      <View style={{ marginTop: 16, gap: 14 }}>
        {PAGO_PLAY ? (
          <>
            <EstadoSembrador colors={colors} hasta={cuenta.sembrador?.hasta} conSesion={!!cuenta.llave} listo={cuenta.ready} />
            <SembrarPlay colors={colors} />
          </>
        ) : (
          opcion && (
            <>
              <Pressable
                onPress={sembrarAhora}
                accessibilityRole="link"
                testID={`sembrar-mes-${opcion.monto}`}
                style={({ pressed }) => [styles.cta, pressed && { opacity: 0.88, transform: [{ scale: 0.99 }] }]}
              >
                <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none">
                  <Defs>
                    <SvgGradient id="cta-fuego" x1="0" y1="0" x2="1" y2="1">
                      <Stop offset="0" stopColor="#F6C26C" />
                      <Stop offset="1" stopColor="#E07B2E" />
                    </SvgGradient>
                  </Defs>
                  <Rect x="0" y="0" width="100%" height="100%" fill="url(#cta-fuego)" />
                </Svg>
                <View>
                  <Llamita size={20} color="#7A3410" centro="#FFE7B8" />
                </View>
                <Text style={styles.ctaTexto}>{t('Sembrar {monto} USD al mes', { monto: opcion.monto })}</Text>
              </Pressable>
              <Text style={[text.small, { color: colors.muted, textAlign: 'center', lineHeight: 19 }]}>
                {t('Tarjeta o billetera digital · cancelas cuando quieras, sin explicar nada.')}{' '}
                <Text
                  onPress={() =>
                    Linking.openURL(
                      ENLACE_CANCELAR ?? `mailto:${CORREO_SOSTENER}?subject=${encodeURIComponent('Cambiar mi aporte a Zarza')}`,
                    )
                  }
                  accessibilityRole="link"
                  style={{ color: colors.warm, fontWeight: '600' }}
                >
                  {ENLACE_CANCELAR ? t('Cambiar mi aporte') : t('Escríbenos')}
                </Text>
              </Text>
              <EstadoSembrador colors={colors} hasta={cuenta.sembrador?.hasta} conSesion={!!cuenta.llave} listo={cuenta.ready} />
              <View style={styles.o}>
                <View style={[styles.oLinea, { backgroundColor: colors.border }]} />
                <Text style={[text.small, { color: colors.muted }]}>{t('o también')}</Text>
                <View style={[styles.oLinea, { backgroundColor: colors.border }]} />
              </View>
              {circulo.pagos?.map((p) => (
                <BotonPago
                  key={p.boton}
                  pago={{
                    ...p,
                    enlace: p.enlace && conCuenta(p.enlace, cuenta.usuario?.id),
                  }}
                  colors={colors}
                />
              ))}
            </>
          )
        )}
      </View>

      <View style={[styles.recibes, { borderColor: colors.border }]}>
        <Text style={[styles.label, { color: colors.muted, textAlign: 'left' }]}>{t('QUIEN SIEMBRA')}</Text>
        {circulo.puntos.map((p) => (
          <View key={p} style={styles.point}>
            <Text style={{ color: colors.warm, fontWeight: '800' }}>✓</Text>
            <Text style={[text.small, { color: colors.muted, flex: 1, lineHeight: 19 }]}>{p}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/** Un botón de pago con su nota debajo. Sin enlace queda apagado y dice «Muy pronto». */
function BotonPago({ pago, colors }: { pago: Pago; colors: Colors }) {
  const abierto = !!pago.enlace;
  return (
    <View style={{ gap: 6 }}>
      <Pressable
        onPress={() => pago.enlace && Linking.openURL(pago.enlace)}
        disabled={!abierto}
        accessibilityRole="link"
        accessibilityLabel={abierto ? pago.boton : t('{boton}: muy pronto', { boton: pago.boton })}
        style={({ pressed }) => [
          styles.button,
          styles.pago,
          {
            borderColor: abierto ? colors.accent : colors.border,
            borderWidth: 1,
          },
          pressed && { opacity: 0.8 },
        ]}
      >
        <Text
          style={{
            color: abierto ? colors.accent : colors.muted,
            fontWeight: '700',
            fontSize: 15,
          }}
        >
          {pago.boton}
        </Text>
        {abierto ? (
          <ExternalIcon color={colors.accent} size={15} />
        ) : (
          <Text style={[styles.pronto, { color: colors.muted, borderColor: colors.border }]}>{t('Muy pronto')}</Text>
        )}
      </Pressable>
      <Text style={[text.small, { color: colors.muted, textAlign: 'center' }]}>{pago.nota}</Text>
    </View>
  );
}

const usd = (n: number) => `${n.toLocaleString('es', { maximumFractionDigits: 0 })} USD`;

const shadow = (colors: Colors) =>
  isDark(colors)
    ? null
    : {
        boxShadow: '0 1px 2px rgba(60, 40, 20, 0.05), 0 6px 20px rgba(60, 40, 20, 0.05)',
      };

const styles = StyleSheet.create({
  content: {
    padding: 20,
    paddingBottom: 64,
    gap: 12,
    maxWidth: 680,
    width: '100%',
    alignSelf: 'center',
  },
  hero: {
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 26,
  },
  kicker: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
  },
  heroTitle: {
    fontFamily: serif,
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '700',
    textAlign: 'center',
    maxWidth: 420,
  },
  heroBody: {
    fontSize: 16,
    lineHeight: 24,
    textAlign: 'center',
    maxWidth: 460,
    marginTop: 2,
  },
  cita: {
    fontFamily: serif,
    fontStyle: 'italic',
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: 6,
    maxWidth: 400,
  },
  elegirTitulo: {
    fontFamily: serif,
    fontSize: 25,
    fontWeight: '700',
    marginTop: 4,
  },
  siembra: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 18,
    borderWidth: 1.5,
    padding: 14,
  },
  siembraIcono: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioPunto: { width: 10, height: 10, borderRadius: 5 },
  cta: {
    minHeight: 58,
    borderRadius: 29,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    boxShadow: '0 6px 18px rgba(224, 123, 46, 0.35)',
  },
  ctaTexto: { color: '#2A1405', fontWeight: '800', fontSize: 17 },
  o: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  oLinea: { flex: 1, height: StyleSheet.hairlineWidth },
  recibes: {
    marginTop: 18,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  cartaTexto: { fontFamily: serif, fontSize: 18, lineHeight: 28 },
  firmaFila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 14,
  },
  fondo: { alignSelf: 'stretch', gap: 6, marginTop: 8, alignItems: 'center' },
  bar: {
    alignSelf: 'stretch',
    height: 10,
    borderRadius: 5,
    overflow: 'hidden',
  },
  barFill: { height: 10, borderRadius: 5 },
  card: {
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 18,
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  icon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { fontFamily: serif, fontSize: 21, flex: 1 },
  point: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  dot: { width: 5, height: 5, borderRadius: 3, marginTop: 7 },
  button: {
    marginTop: 16,
    borderRadius: 24,
    paddingVertical: 12,
    alignItems: 'center',
  },
  extra: { marginTop: 10, paddingVertical: 4 },
  pagos: { marginTop: 16, gap: 14 },
  label: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1,
    textAlign: 'center',
  },
  montos: { flexDirection: 'row', gap: 10 },
  opcion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 16,
    paddingHorizontal: 16,
    minHeight: 52,
  },
  carta: {
    gap: 16,
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 22,
    paddingVertical: 22,
  },
  foto: { width: 48, height: 48, borderRadius: 24 },
  monto: {
    flex: 1,
    borderRadius: 18,
    paddingVertical: 12,
    alignItems: 'center',
  },
  montoValor: { fontSize: 17, fontWeight: '800' },
  montoMes: { fontSize: 12, fontWeight: '600', marginTop: 1 },
  pago: {
    marginTop: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  pronto: {
    fontSize: 11,
    fontWeight: '600',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 1,
    overflow: 'hidden',
  },
  partidas: {
    alignSelf: 'stretch',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 8,
    marginTop: 4,
    gap: 4,
  },
  partida: { flexDirection: 'row', gap: 10 },
  cubierto: {
    alignSelf: 'stretch',
    borderRadius: 16,
    padding: 14,
    gap: 4,
    marginTop: 6,
  },
  estado: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    borderRadius: 16,
    padding: 14,
  },
  sinDinero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
  },
  note: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 16,
    padding: 14,
  },
});
