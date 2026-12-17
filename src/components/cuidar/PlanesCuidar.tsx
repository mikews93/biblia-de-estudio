import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import Appear from '@/components/Appear';
import PortadaPlan, { conPortada } from '@/components/PortadaPlan';
import { Button, ErrorText, Field, useAction } from '@/components/comunidad/ui';
import { portadaDeZarza } from '@/lib/planUsuario';
import { ChevronDownIcon, ChevronRightIcon, StarIcon } from '@/components/icons';
import { type Book, getBooks } from '@/lib/data';
import { diasTexto, nombreCategoria, planUsuarioId } from '@/lib/planUsuario';
import { type PlanCuidar, cuidarPlan, cuidarPlanes } from '@/lib/planesComunidad';
import { type Colors, isDark, serif } from '@/lib/theme';
import { navigate } from '@/lib/transition';

/**
 * /cuidar → Planes: los planes de la comunidad que piden salir en Descubrir (con lo que vio la IA al leerlos), los que
 * se ocultaron por reportes y los ya publicados (para destacarlos o retirarlos). Aprobar avisa a quien lo escribió;
 * no publicarlo pide un motivo, que le llega tal cual.
 */
export default function PlanesCuidar({ colors, onCuenta }: { colors: Colors; onCuenta?: (n: number) => void }) {
  const [planes, setPlanes] = useState<PlanCuidar[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [books, setBooks] = useState<Book[]>([]);
  const cargar = () =>
    cuidarPlanes()
      .then((p) => {
        setPlanes(p);
        onCuenta?.(p.filter((x) => x.estado === 'revision' || x.oculto).length);
      })
      .catch((e: Error) => setError(e.message));
  useEffect(() => {
    cargar();
    getBooks().then(setBooks).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!planes) return error ? <ErrorText>{error}</ErrorText> : <ActivityIndicator color={colors.accent} style={{ alignSelf: 'flex-start' }} />;
  const pendientes = planes.filter((p) => p.estado === 'revision' || p.oculto);
  const publicados = planes.filter((p) => p.estado === 'publicado' && !p.oculto);
  return (
    <View style={{ gap: 12 }} testID="cuidar-planes">
      <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 19 }}>
        Cada plan de la comunidad pasa por aquí antes de salir en Descubrir. La IA lo lee primero y señala lo dudoso; la
        decisión es tuya.
      </Text>
      <Text style={[styles.seccion, { color: colors.text }]}>Esperan revisión · {pendientes.length}</Text>
      {pendientes.length ? (
        pendientes.map((p, i) => (
          <Appear key={p.codigo} delay={i * 30}>
            <Tarjeta plan={p} books={books} colors={colors} onDone={cargar} abierto={i === 0} />
          </Appear>
        ))
      ) : (
        <Text style={{ color: colors.muted, fontSize: 14 }}>Nada pendiente.</Text>
      )}
      {publicados.length > 0 && (
        <>
          <Text style={[styles.seccion, { color: colors.text }]}>En Descubrir · {publicados.length}</Text>
          {publicados.map((p) => (
            <Tarjeta key={p.codigo} plan={p} books={books} colors={colors} onDone={cargar} />
          ))}
        </>
      )}
    </View>
  );
}

function Tarjeta({ plan, books, colors, onDone, abierto }: { plan: PlanCuidar; books: Book[]; colors: Colors; onDone: () => void; abierto?: boolean }) {
  const [ver, setVer] = useState(!!abierto);
  const [motivo, setMotivo] = useState('');
  const [rechazando, setRechazando] = useState(false);
  const { busy, error, run } = useAction();
  const nombre = (id: string) => books.find((b) => b.id === id)?.name ?? id;
  const ia = plan.revisionIA;
  const tonoIA = ia?.veredicto === 'no' ? colors.warm : ia?.veredicto === 'revisar' ? colors.accent : colors.muted;
  const pendiente = plan.estado === 'revision' || plan.oculto;

  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, !isDark(colors) && styles.sombra]}>
      <Pressable onPress={() => setVer(!ver)} style={styles.head} accessibilityRole="button">
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.muted, fontSize: 11, fontWeight: '800', letterSpacing: 0.6 }}>
            {(plan.oculto ? `OCULTO POR ${plan.reportes.length || 3} REPORTES` : plan.estado === 'revision' ? 'PIDE SALIR EN DESCUBRIR' : 'PUBLICADO') +
              ` · ${diasTexto(plan.dias.length).toUpperCase()}`}
          </Text>
          <Text style={{ color: colors.text, fontFamily: serif, fontSize: 19, marginTop: 4 }}>{plan.titulo}</Text>
          <Text style={{ color: colors.muted, fontSize: 13, marginTop: 2 }}>
            Por {plan.autor.nombre}
            {plan.autor.iglesia ? ` · ${plan.autor.iglesia}` : ''}
            {plan.categorias.length ? ` · ${plan.categorias.map(nombreCategoria).join(', ')}` : ''}
          </Text>
        </View>
        {plan.destacado && <StarIcon color={colors.accent} size={16} filled />}
        {ver ? <ChevronDownIcon color={colors.muted} size={18} /> : <ChevronRightIcon color={colors.muted} size={18} />}
      </Pressable>

      {pendiente && ia && (
        <View style={[styles.ia, { borderColor: tonoIA }]}>
          <Text style={{ color: tonoIA, fontSize: 12, fontWeight: '800', letterSpacing: 0.5 }}>
            LA IA: {ia.veredicto === 'bien' ? 'NADA RARO' : ia.veredicto === 'revisar' ? 'MÍRALO CON CUIDADO' : 'NO DEBERÍA SALIR'}
          </Text>
          {ia.resumen ? <Text style={{ color: colors.text, fontSize: 13, marginTop: 4 }}>{ia.resumen}</Text> : null}
          {ia.motivos.map((m) => (
            <Text key={m} style={{ color: colors.text, fontSize: 13, marginTop: 3 }}>
              · {m}
            </Text>
          ))}
        </View>
      )}
      {plan.reportes.length > 0 && (
        <View style={{ marginTop: 8 }}>
          {plan.reportes.map((r, i) => (
            <Text key={i} style={{ color: colors.warm, fontSize: 13 }}>
              Reporte: {r}
            </Text>
          ))}
        </View>
      )}

      {ver && conPortada('', plan.portada ?? null) && (
        <View style={{ marginTop: 12 }}>
          <PortadaPlan id="" portada={plan.portada ?? null} colors={colors} style={[styles.portada, { backgroundColor: colors.accentSoft }]} />
          <Text style={{ color: colors.muted, fontSize: 12, marginTop: 6 }}>
            {portadaDeZarza(plan.portada) ? 'Portada de Zarza' : 'Portada que subió o pintó con IA: mírala también.'}
          </Text>
        </View>
      )}
      {ver && (
        <View style={{ marginTop: 12, gap: 10 }}>
          <Text style={{ color: colors.text, fontSize: 14, lineHeight: 20 }}>{plan.descripcion}</Text>
          {plan.dias.map((d, i) => (
            <View key={i} style={[styles.dia, { borderColor: colors.border }]}>
              <Text style={{ color: colors.accent, fontSize: 12, fontWeight: '700' }}>
                DÍA {i + 1} · {d.lecturas.map(([b, c]) => `${nombre(b)} ${c}`).join(', ')}
              </Text>
              {d.titulo ? <Text style={{ color: colors.text, fontFamily: serif, fontSize: 16, marginTop: 2 }}>{d.titulo}</Text> : null}
              {d.nota ? <Text style={{ color: colors.text, fontSize: 14, lineHeight: 20, marginTop: 4 }} selectable>{d.nota}</Text> : null}
              {d.pregunta ? <Text style={{ color: colors.muted, fontSize: 14, fontStyle: 'italic', marginTop: 4 }}>{d.pregunta}</Text> : null}
            </View>
          ))}
          <Pressable onPress={() => navigate(() => router.push(`/planes/${planUsuarioId(plan.codigo)}` as never), 'forward')}>
            <Text style={{ color: colors.accent, fontWeight: '700' }}>Abrirlo como lo verá la gente</Text>
          </Pressable>
        </View>
      )}

      {rechazando && (
        <View style={{ marginTop: 12 }}>
          <Field
            label="Motivo (le llega a quien lo escribió)"
            value={motivo}
            onChangeText={setMotivo}
            placeholder="Con cariño: qué cambiar para que pueda salir."
            multiline
            maxLength={500}
          />
        </View>
      )}
      {error && <ErrorText>{error}</ErrorText>}
      <View style={styles.botones}>
        {pendiente && !rechazando && (
          <Button label={plan.oculto && plan.estado === 'publicado' ? 'Devolverlo' : 'Aprobar'} onPress={() => run(() => cuidarPlan(plan.codigo, 'aprobar')).then((ok) => ok && onDone())} busy={busy} style={{ flexGrow: 1 }} />
        )}
        {rechazando ? (
          <>
            <Button label="No publicar" onPress={() => run(() => cuidarPlan(plan.codigo, 'rechazar', { motivo })).then((ok) => ok && onDone())} busy={busy} disabled={!motivo.trim()} style={{ flexGrow: 1 }} />
            <Button label="Cancelar" kind="quiet" onPress={() => setRechazando(false)} />
          </>
        ) : (
          <Button label={pendiente ? 'No publicar' : 'Retirar de Descubrir'} kind="outline" onPress={() => setRechazando(true)} style={{ flexGrow: 1 }} />
        )}
        {plan.estado === 'publicado' && !rechazando && (
          <Button
            label={plan.destacado ? 'Quitar destacado' : 'Destacar'}
            icon={StarIcon}
            kind="quiet"
            onPress={() => run(() => cuidarPlan(plan.codigo, 'destacar', { destacado: !plan.destacado })).then((ok) => ok && onDone())}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  portada: { width: '100%', aspectRatio: 3 / 2, maxHeight: 260, borderRadius: 14 },
  seccion: { fontFamily: serif, fontSize: 19, marginTop: 8 },
  card: { borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, padding: 16 },
  sombra: { boxShadow: '0 1px 3px rgba(0,0,0,0.06)' } as object,
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  ia: { borderLeftWidth: 3, paddingLeft: 10, marginTop: 12 },
  dia: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8 },
  botones: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 },
});
