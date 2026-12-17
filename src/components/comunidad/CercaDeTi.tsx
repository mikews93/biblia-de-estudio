import { router } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { CheckIcon, ChevronRightIcon, CommentIcon, InviteIcon, PrayIcon } from '@/components/icons';
import { type Cerca, orarPor } from '@/lib/cerca';
import { capitulosDe } from '@/lib/cercaTexto';
import { useAccount } from '@/lib/comunidad';
import { chapterHref } from '@/lib/routes';
import { serif, useColors } from '@/lib/theme';
import { useTranquila } from '@/lib/tranquila';
import { navigate } from '@/lib/transition';

import { Avatar, Card } from './ui';

import { t } from '@/lib/i18n';
/**
 * «Cerca de ti», lo primero de Comunidad (doc «Comunidad sana en Zarza», paso 3): tus amigos que leyeron hoy, los
 * capítulos que leyeron contigo (con su charla), quién necesita oración y tus peticiones de hace una semana. Lo que
 * hace volver de forma sana es una persona concreta, no un muro.
 */
export default function CercaDeTi({ cerca, onCambio }: { cerca: Cerca; onCambio: () => void }) {
  const colors = useColors();
  const tranquila = useTranquila();
  const { grupos } = useAccount();
  const [orado, setOrado] = useState<Set<string>>(new Set());
  const go = (href: string) => navigate(() => router.push(href as never), 'forward');

  const orar = (id: string) => {
    setOrado((s) => new Set(s).add(id));
    orarPor(id).then(onCambio, () => setOrado((s) => (s.delete(id), new Set(s))));
  };

  // Pedir oración: al grupo (si hay uno, directo; si hay varios, a elegir) o, sin grupos, en el diario.
  const pedirOracion = () =>
    grupos?.length === 1 ? go(`/grupos/${grupos[0].id}?tab=oracion`) : grupos?.length ? go('/grupos') : go('/diario?vista=oraciones');

  if (!cerca.amigos) {
    return (
      <Card style={styles.card}>
        <Text style={[styles.titulo, { color: colors.text }]}>{t('Tu círculo empieza con una persona')}</Text>
        <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 20 }}>
          {t('Lo que hace bien no es ver a todos, sino a los tuyos: quién leyó lo mismo que tú, quién oró por ti. Agrega a tu familia y a tus amigos de la iglesia.')}
        </Text>
        <View style={styles.fila}>
          <Boton label={t('Agregar amigos')} onPress={() => go('/comunidades/amigos')} primario />
          <Boton label={t('Invitar a Zarza')} onPress={() => go('/invitar')} icono={<InviteIcon color={colors.accent} size={16} />} />
        </View>
      </Card>
    );
  }

  const nada = !cerca.leyeron.length && !cerca.juntos.length && !cerca.oracion.length && !cerca.revisar.length;

  return (
    <Card style={styles.card}>
      <View style={styles.cabeza}>
        <Text style={[styles.titulo, { color: colors.text }]}>{t('Cerca de ti')}</Text>
        {!tranquila && cerca.semana.dias > 0 && (
          <View style={styles.semana} accessibilityLabel={`Esta semana leíste junto a tus amigos ${cerca.semana.dias} de 7 días`} testID="semana-juntos">
            {Array.from({ length: cerca.semana.de }, (_, i) => (
              <View key={i} style={[styles.punto, { backgroundColor: i < cerca.semana.dias ? colors.warm : colors.border }]} />
            ))}
          </View>
        )}
      </View>
      {!tranquila && cerca.semana.dias > 0 && (
        <Text style={{ color: colors.muted, fontSize: 12, marginTop: -6 }}>
          {t('Esta semana leíste junto a tus amigos {n} de 7 días', { n: cerca.semana.dias })}
        </Text>
      )}

      {cerca.leyeron.length > 0 && (
        <>
          <Text style={[styles.etiqueta, { color: colors.muted }]}>{t('LEYERON HOY')}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingRight: 8 }}>
            {cerca.leyeron.map((a) => (
              <Pressable
                key={a.id}
                onPress={() => go(chapterHref(a.libro, a.capitulos[a.capitulos.length - 1]))}
                style={styles.amigo}
                accessibilityRole="link"
                accessibilityLabel={`${a.nombre} leyó ${capitulosDe(a.libroNombre, a.capitulos)}`}
                testID="cerca-leyo"
              >
                <Avatar name={a.nombre} foto={a.foto} racha={a.racha} servicio={a.servicio} size={46} />
                <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }} numberOfLines={1}>
                  {a.nombre.split(' ')[0]}
                </Text>
                <Text style={{ color: colors.muted, fontSize: 11 }} numberOfLines={1}>
                  {capitulosDe(a.libroNombre, a.capitulos)}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </>
      )}

      {cerca.juntos.length > 0 && (
        <View style={{ gap: 8 }}>
          <Text style={[styles.etiqueta, { color: colors.muted }]}>{t('LEYERON CONTIGO')}</Text>
          {cerca.juntos.map((j) => (
            <Pressable
              key={`${j.libro}-${j.capitulo}`}
              onPress={() => go(`/comunidades/charla/${j.libro}/${j.capitulo}`)}
              style={({ pressed }) => [styles.renglon, { backgroundColor: colors.accentSoft }, pressed && { opacity: 0.8 }]}
              accessibilityRole="link"
              testID="cerca-juntos"
            >
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontFamily: serif, fontSize: 17, fontWeight: '700' }}>
                  {j.libroNombre} {j.capitulo}
                </Text>
                <Text style={{ color: colors.muted, fontSize: 13 }} numberOfLines={1}>
                  {conmigo(j.amigos)}
                </Text>
              </View>
              <CommentIcon color={colors.accent} size={17} />
              <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 13 }}>
                {j.mensajes ? `${j.mensajes} ${j.mensajes === 1 ? 'mensaje' : 'mensajes'}` : 'Conversar'}
              </Text>
            </Pressable>
          ))}
        </View>
      )}

      {cerca.revisar.map((p) => (
        <Pressable
          key={p.id}
          onPress={() => go(`/grupos/${p.grupoId}?tab=oracion`)}
          style={({ pressed }) => [styles.renglon, { backgroundColor: colors.warmSoft }, pressed && { opacity: 0.8 }]}
          accessibilityRole="link"
          testID="cerca-revisar"
        >
          <PrayIcon color={colors.warm} size={18} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontWeight: '700', fontSize: 14 }}>{t('¿Sigue vigente tu petición?')}</Text>
            <Text style={{ color: colors.muted, fontSize: 13 }} numberOfLines={1}>
              {p.orando ? `${p.orando} ${p.orando === 1 ? 'persona ora' : 'personas oran'} · ` : ''}
              {p.texto}
            </Text>
          </View>
          <ChevronRightIcon color={colors.warm} size={16} />
        </Pressable>
      ))}

      {cerca.oracion.length > 0 && (
        <View style={{ gap: 8 }}>
          <Text style={[styles.etiqueta, { color: colors.muted }]}>{t('NECESITAN ORACIÓN')}</Text>
          {cerca.oracion.map((p) => {
            const hecho = orado.has(p.id);
            return (
              <View key={p.id} style={[styles.pedido, { borderColor: colors.border }]} testID="cerca-oracion">
                <Pressable onPress={() => go(`/grupos/${p.grupoId}?tab=oracion`)} style={{ flex: 1 }} accessibilityRole="link">
                  <Text style={{ color: colors.text, fontSize: 14, lineHeight: 20 }} numberOfLines={2}>
                    {p.texto}
                  </Text>
                  <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }} numberOfLines={1}>
                    {p.autor ? p.autor.split(' ')[0] : t('Alguien')} · {p.grupo}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => !hecho && orar(p.id)}
                  accessibilityRole="button"
                  accessibilityLabel={hecho ? t('Estás orando') : t('Estoy orando')}
                  style={[styles.ore, hecho ? { backgroundColor: colors.warm } : { borderColor: colors.warm, borderWidth: 1.5 }]}
                >
                  {hecho ? <CheckIcon color="#FFFFFF" size={14} /> : <PrayIcon color={colors.warm} size={14} />}
                  <Text style={{ color: hecho ? '#FFFFFF' : colors.warm, fontWeight: '800', fontSize: 13 }}>{hecho ? 'Orando' : 'Orar'}</Text>
                </Pressable>
              </View>
            );
          })}
        </View>
      )}

      {nada && (
        <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 20 }}>
          {t('Hoy tus amigos aún no leen. Lo que tú leas también lo verán ellos, y si leen el mismo capítulo, podrán conversar.')}
        </Text>
      )}

      <Pressable onPress={pedirOracion} style={styles.pedir} accessibilityRole="button" testID="cerca-pedir">
        <PrayIcon color={colors.accent} size={16} />
        <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 14 }}>{t('Pedir oración a los míos')}</Text>
      </Pressable>
    </Card>
  );
}

/** «Tú y Laura», «Tú, Laura y Pablo», «Tú, Laura y 2 más». */
function conmigo(amigos: string[]) {
  const n = amigos.map((a) => a.split(' ')[0]);
  if (n.length === 1) return `Tú y ${n[0]}`;
  if (n.length === 2) return `Tú, ${n[0]} y ${n[1]}`;
  return `Tú, ${n[0]} y ${n.length - 1} más`;
}

function Boton({ label, onPress, primario, icono }: { label: string; onPress: () => void; primario?: boolean; icono?: ReactNode }) {
  const colors = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.boton,
        primario ? { backgroundColor: colors.accent } : { borderColor: colors.accent, borderWidth: 1.5 },
        pressed && { opacity: 0.8 },
      ]}
    >
      {icono}
      <Text style={{ color: primario ? colors.surface : colors.accent, fontWeight: '800', fontSize: 14 }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  cabeza: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  titulo: { fontFamily: serif, fontSize: 20, fontWeight: '700' },
  etiqueta: { fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  semana: { flexDirection: 'row', gap: 4 },
  punto: { width: 8, height: 8, borderRadius: 4 },
  amigo: { alignItems: 'center', width: 70, gap: 3 },
  renglon: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  pedido: { flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: StyleSheet.hairlineWidth, paddingBottom: 10 },
  ore: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  pedir: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
  fila: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  boton: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 10 },
});
