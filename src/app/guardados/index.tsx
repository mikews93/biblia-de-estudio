// /guardados: «Mis estudios guardados». Lo que la persona guardó desde la hoja de compartir o desde un enlace que le
// mandaron (src/lib/compartirEstudio.ts). Se guardan en el dispositivo y, con cuenta, en ella.
import { Stack, router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import Appear from '@/components/Appear';
import { BookmarkIcon, ChevronRightIcon, LinkIcon, SearchIcon } from '@/components/icons';
import { fechaLarga } from '@/components/VistaCompartida';
import { paraLeer, useGuardados } from '@/lib/compartirEstudio';
import { ETIQUETA, textoPlano } from '@/lib/estudioCompartidoTexto';
import { serif, useColors } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t as tr } from '@/lib/i18n';
export default function Guardados() {
  const colors = useColors();
  const guardados = useGuardados();
  const go = (href: string) => navigate(() => router.push(href as never), 'forward');

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.pagina}>
      <Stack.Screen options={{ title: tr('Mis estudios guardados') , headerTitle: '' }} />
      <Appear style={{ gap: 6 }}>
        <Text style={[styles.titulo, { color: colors.text, fontFamily: serif }]} accessibilityRole="header">
          {tr('Mis estudios guardados')}
        </Text>
        <Text style={{ color: colors.muted, fontSize: 15, lineHeight: 22 }}>
          {tr('Las respuestas y los estudios que guardaste o que te compartieron, para volver a leerlos cuando quieras.')}
        </Text>
      </Appear>

      {guardados.length === 0 ? (
        <Appear delay={60} style={[styles.vacio, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={[styles.sello, { backgroundColor: colors.warmSoft }]}>
            <BookmarkIcon color={colors.warm} size={24} />
          </View>
          <Text style={{ color: colors.text, fontWeight: '700', fontSize: 16, textAlign: 'center' }}>{tr('Aún no guardaste nada')}</Text>
          <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 20, textAlign: 'center' }}>
            {tr('En un estudio o en una respuesta de «Pregúntale a la Biblia», toca Compartir y luego «Guardar en Mis estudios».')}
          </Text>
          <Pressable onPress={() => go('/preguntar')} accessibilityRole="button" style={[styles.boton, { backgroundColor: colors.warm }]}>
            <SearchIcon color={colors.background} size={17} />
            <Text style={{ color: colors.background, fontWeight: '800', fontSize: 14 }}>{tr('Haz una pregunta')}</Text>
          </Pressable>
        </Appear>
      ) : (
        <View style={[styles.lista, { borderColor: colors.border, backgroundColor: colors.surface }]}>
          {guardados.map(([clave, g], k) => {
            const respuesta = paraLeer(g).find((t) => t.role === 'assistant');
            const resumen = respuesta ? textoPlano(respuesta.text).slice(0, 140) : '';
            const preguntas = g.turnos.filter((t) => t.role === 'user').length - (g.tipo === 'pregunta' ? 1 : 0);
            return (
              <Pressable
                key={clave}
                onPress={() => go(`/guardados/${clave}`)}
                accessibilityRole="button"
                style={({ pressed }) => [styles.fila, k > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }, pressed && { opacity: 0.7 }]}
              >
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={[styles.kicker, { color: colors.warm }]}>{ETIQUETA[g.tipo].toUpperCase()}</Text>
                  <Text style={{ color: colors.text, fontSize: 17, lineHeight: 22, fontFamily: serif }} numberOfLines={2}>
                    {g.titulo}
                  </Text>
                  {!!resumen && (
                    <Text style={{ color: colors.muted, fontSize: 13.5, lineHeight: 19 }} numberOfLines={2}>
                      {resumen}
                    </Text>
                  )}
                  <View style={styles.meta}>
                    <Text style={{ color: colors.muted, fontSize: 12 }}>
                      {[fechaLarga(g.guardado), g.forma === 'corto' ? 'En corto' : null, preguntas > 0 ? `${preguntas} ${preguntas === 1 ? 'pregunta' : 'preguntas'}` : null]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                    {!!g.enlace && <LinkIcon color={colors.muted} size={13} />}
                  </View>
                </View>
                <ChevronRightIcon color={colors.muted} size={18} />
              </Pressable>
            );
          })}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  pagina: { padding: 20, paddingTop: 12, paddingBottom: 48, gap: 20, maxWidth: 720, width: '100%', alignSelf: 'center' },
  titulo: { fontSize: 32, lineHeight: 39 },
  kicker: { fontSize: 11, fontWeight: '800', letterSpacing: 0.8 },
  vacio: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 22, padding: 24, alignItems: 'center', gap: 10 },
  sello: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  boton: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 999, paddingHorizontal: 18, paddingVertical: 11, marginTop: 6 },
  lista: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 20, overflow: 'hidden' },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
});
