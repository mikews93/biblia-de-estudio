// «Que no se apague tu racha» en Notificaciones: qué rachas avisan, el aviso a la hora de siempre, el último antes
// de dormir (con su hora), cómo se verían, y cómo proteger la racha (el día libre de cada semana y la pausa).
// La lógica está en src/lib/rachaTexto.ts; los avisos los manda el servidor (o el teléfono, en la app nativa).

import { ReactNode, useState } from 'react';
import { Platform, Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { CheckIcon, ClockIcon, FlameIcon, MoonIcon, ShieldIcon } from '@/components/icons';
import { PAUSA_MAXIMA, pausar, reanudar } from '@/lib/actividad';
import { cambiar, useAvisos } from '@/lib/avisos';
import { enSilencio, horaLabel } from '@/lib/avisosTexto';
import { Rachas, useRachas } from '@/lib/racha';
import {
  diasLabel,
  EstadoRacha,
  FINAL_MAXIMO,
  FINAL_MINIMO,
  fechaLocal,
  horaDelAviso,
  MomentoRacha,
  NOMBRE_RACHA,
  rachaMessage,
  sumarDias,
  TipoRacha,
  TIPOS_RACHA,
} from '@/lib/rachaTexto';
import { Colors, isDark, sans, serif } from '@/lib/theme';

import { t as tr } from '@/lib/i18n';
const horaCorta = (m: number) => {
  const { hora, parte } = horaLabel(m);
  return `${hora} ${parte}`;
};

const nombreDia = (fecha: string) => {
  const [y, m, d] = fecha.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('es', { weekday: 'long', day: 'numeric' });
};

const CORTO: Record<TipoRacha, string> = { devocional: 'Devocional', lectura: 'Lectura', visita: 'En Zarza' };

const QUE: Record<TipoRacha, string> = {
  devocional: 'Terminar el devocional',
  lectura: 'Leer un capítulo',
  visita: 'Entrar a Zarza',
};

type Props = { colors: Colors; onError: (e: string | null) => void };

/** Los avisos de la racha (sección de Notificaciones). */
export function RachasAvisos({ colors, onError }: Props) {
  const avisos = useAvisos();
  const r = useRachas();
  const prefs = avisos.rachas;
  const on = avisos.avisos.racha;
  const final = prefs.final.activo ? prefs.final.hora : null;
  const horaAviso = horaDelAviso(r.habitual, final);
  const update = (patch: Parameters<typeof cambiar>[0]) =>
    cambiar(patch)
      .then(() => onError(null))
      .catch((e: Error) => onError(e.message));
  const silencio = avisos.silencio;
  const callado = (m: number) => silencio.activo && enSilencio(m, silencio.desde, silencio.hasta);

  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]} testID="avisos-racha">
      <Fila
        colors={colors}
        icon={<FlameIcon color={colors.warm} size={20} filled={on} />}
        tono="warm"
        title={tr('Avisos de racha')}
        detail="Solo el día en que una racha está por perderse y si aún no la cuidaste. Como mucho, dos avisos ese día."
      >
        <Interruptor colors={colors} value={on} onChange={(v) => update({ avisos: { racha: v } })} label={tr('Avisos de racha')} />
      </Fila>

      {on && (
        <>
          <View style={[styles.bloque, { borderColor: colors.border }]}>
            <Text style={[styles.kicker, { color: colors.muted }]}>{tr('QUÉ RACHAS')}</Text>
            <View style={styles.rachas}>
              {TIPOS_RACHA.map((t) => (
                <RachaOpcion
                  key={t}
                  tipo={t}
                  dias={r[t].actual}
                  activa={prefs.tipos[t]}
                  colors={colors}
                  onPress={() => update({ rachas: { tipos: { [t]: !prefs.tipos[t] } } })}
                />
              ))}
            </View>
            <Text style={[styles.nota, { color: colors.muted }]}>
              {tr('Una cabe dentro de otra: el devocional cuida las tres, y leer un capítulo cuida también tus días en Zarza.')}
            </Text>
          </View>

          <Fila
            colors={colors}
            borde
            icon={<ClockIcon color={colors.accent} size={20} />}
            title={tr('A tu hora de siempre')}
            detail={
              r.habitual != null
                ? tr('Sueles abrir la Biblia cerca de las {horaCorta}. Si ese día aún no lo hiciste, te escribimos a las {horaCorta2}.', { horaCorta: horaCorta(r.habitual), horaCorta2: horaCorta(horaAviso) })
                : tr('Cuando sepamos a qué hora sueles leer, te escribiremos un rato después. Mientras tanto, a las {horaCorta}.', { horaCorta: horaCorta(horaAviso) })
            }
            aviso={prefs.habitual && callado(horaAviso) ? tr('Esa hora cae en tu horario de silencio: este aviso no llegará.') : undefined}
            colorsAviso={colors.warm}
          >
            <Interruptor colors={colors} value={prefs.habitual} onChange={(v) => update({ rachas: { habitual: v } })} label={tr('A tu hora de siempre')} />
          </Fila>

          <Fila
            colors={colors}
            borde
            icon={<MoonIcon color={colors.accent} size={20} />}
            title={tr('Último aviso antes de dormir')}
            detail={
              prefs.final.activo
                ? tr('Una última invitación, con tiempo para un devocional corto antes de medianoche.')
                : tr('Apagado: ese día solo llega el aviso de tu hora de siempre.')
            }
            aviso={prefs.final.activo && callado(prefs.final.hora) ? tr('Esa hora cae en tu horario de silencio: este aviso no llegará.') : undefined}
            colorsAviso={colors.warm}
          >
            <Interruptor
              colors={colors}
              value={prefs.final.activo}
              onChange={(v) => update({ rachas: { final: { activo: v } } })}
              label={tr('Último aviso antes de dormir')}
            />
          </Fila>
          {prefs.final.activo && (
            <View style={styles.reloj}>
              <Redondo
                label="−"
                a11y="Media hora antes"
                colors={colors}
                disabled={prefs.final.hora <= FINAL_MINIMO}
                onPress={() => update({ rachas: { final: { hora: Math.max(FINAL_MINIMO, prefs.final.hora - 30) } } })}
              />
              <View style={{ alignItems: 'center', minWidth: 130 }}>
                <Text style={[styles.hora, { color: colors.text }]} testID="hora-ultimo-aviso">
                  {horaLabel(prefs.final.hora).hora}
                </Text>
                <Text style={{ color: colors.muted, fontSize: 13 }}>{horaLabel(prefs.final.hora).parte}</Text>
              </View>
              <Redondo
                label="+"
                a11y="Media hora después"
                colors={colors}
                disabled={prefs.final.hora >= FINAL_MAXIMO}
                onPress={() => update({ rachas: { final: { hora: Math.min(FINAL_MAXIMO, prefs.final.hora + 30) } } })}
              />
            </View>
          )}

          <Ejemplos colors={colors} r={r} tipos={prefs.tipos} momentos={[...(prefs.habitual ? (['habitual'] as const) : []), ...(prefs.final.activo ? (['final'] as const) : [])]} horas={{ habitual: horaAviso, final: prefs.final.hora }} />
        </>
      )}
    </View>
  );
}

/** Proteger la racha: el día libre de cada semana y la pausa de hasta dos semanas. */
export function ProtegerRacha({ colors }: { colors: Colors }) {
  const r = useRachas();
  const [busy, setBusy] = useState(false);
  const hoy = fechaLocal();
  const dev = r.devocional;
  const ultimoLibre = dev.descansos.filter((d) => d > sumarDias(hoy, -7)).at(-1);
  const libreTexto =
    dev.actual === 0
      ? tr('Cuando tengas una racha, un día sin abrir la Biblia no la rompe: tienes un día libre cada semana.')
      : ultimoLibre
        ? tr('Usaste tu día libre el {nombreDia}. Vuelve a estar libre el {nombreDia2}.', { nombreDia: nombreDia(ultimoLibre), nombreDia2: nombreDia(sumarDias(ultimoLibre, 7)) })
        : tr('Tu día libre de esta semana está disponible. Si un día no puedes, tu racha sigue.');
  const hacer = (fn: () => Promise<void>) => {
    setBusy(true);
    fn().finally(() => setBusy(false));
  };

  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]} testID="proteger-racha">
      <Fila colors={colors} icon={<MoonIcon color={colors.accent} size={20} />} title={tr('Un día libre cada semana')} detail={libreTexto} />

      <View style={[styles.bloque, { borderColor: colors.border }]}>
        <View style={styles.filaTop}>
          <View style={[styles.icono, { backgroundColor: r.pausa ? colors.warmSoft : colors.accentSoft }]}>
            <ShieldIcon color={r.pausa ? colors.warm : colors.accent} size={20} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.titulo, { color: colors.text }]}>{r.pausa ? 'Tus rachas están en pausa' : 'Pausar mis rachas'}</Text>
            <Text style={[styles.detalle, { color: colors.muted }]}>
              {r.pausa
                ? tr('Hasta el {nombreDia}. No suman, no se pierden y no te escribimos. Descansa: aquí te esperan.', { nombreDia: nombreDia(r.pausa.hasta) })
                : tr('¿Un viaje, una enfermedad, una semana difícil? Pausa tus rachas hasta {PAUSA_MAXIMA} días: no suman, no se pierden y no te escribimos.', { PAUSA_MAXIMA })}
            </Text>
          </View>
        </View>
        {r.pausa ? (
          <Pressable
            onPress={() => hacer(reanudar)}
            disabled={busy}
            accessibilityRole="button"
            style={({ pressed }) => [styles.reanudar, { backgroundColor: colors.accent }, (pressed || busy) && { opacity: 0.8 }]}
          >
            <Text style={{ color: colors.surface, fontWeight: '700', fontSize: 15 }}>{tr('Reanudar desde hoy')}</Text>
          </Pressable>
        ) : (
          <View style={styles.pausas}>
            {[
              { dias: 3, label: tr('3 días') },
              { dias: 7, label: tr('1 semana') },
              { dias: 14, label: tr('2 semanas') },
            ].map((o) => (
              <Pressable
                key={o.dias}
                onPress={() => hacer(() => pausar(o.dias))}
                disabled={busy}
                accessibilityRole="button"
                accessibilityLabel={`Pausar ${o.label}`}
                style={({ pressed }) => [styles.pausa, { borderColor: colors.border, backgroundColor: colors.background }, pressed && { opacity: 0.75 }]}
              >
                <Text style={{ color: colors.text, fontWeight: '700', fontSize: 14 }}>{o.label}</Text>
                <Text style={{ color: colors.muted, fontSize: 12, marginTop: 1 }}>hasta el {nombreDia(sumarDias(hoy, o.dias - 1)).split(' ').pop()}</Text>
              </Pressable>
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

function RachaOpcion({ tipo, dias, activa, colors, onPress }: { tipo: TipoRacha; dias: number; activa: boolean; colors: Colors; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      aria-checked={activa}
      accessibilityLabel={`${NOMBRE_RACHA[tipo]}: ${diasLabel(dias)}`}
      style={({ pressed }) => [
        styles.opcion,
        { borderColor: activa ? colors.warm : colors.border, backgroundColor: activa ? colors.warmSoft : 'transparent' },
        pressed && { opacity: 0.8 },
      ]}
      testID={`racha-${tipo}`}
    >
      <View style={styles.opcionTop}>
        <Text style={[styles.opcionCifra, { color: activa ? colors.warm : colors.muted }]}>{dias}</Text>
        <View style={[styles.check, activa ? { backgroundColor: colors.warm, borderColor: colors.warm } : { borderColor: colors.border }]}>
          {activa && <CheckIcon color={colors.surface} size={12} />}
        </View>
      </View>
      <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }} numberOfLines={1}>
        {CORTO[tipo]}
      </Text>
      <Text style={{ color: colors.muted, fontSize: 11, lineHeight: 15, marginTop: 1 }} numberOfLines={2}>
        {QUE[tipo]}
      </Text>
    </Pressable>
  );
}

/** Cómo se verían los avisos el último día de la racha (con la racha real, o una de ejemplo). */
function Ejemplos({
  colors,
  r,
  tipos,
  momentos,
  horas,
}: {
  colors: Colors;
  r: Rachas;
  tipos: Record<TipoRacha, boolean>;
  momentos: MomentoRacha[];
  horas: Record<MomentoRacha, number>;
}) {
  if (!momentos.length) return null;
  const tipo = TIPOS_RACHA.find((t) => tipos[t]);
  if (!tipo) return null;
  const hoy = fechaLocal();
  const dias = Math.max(r[tipo].actual, 6);
  const rachas: EstadoRacha[] = [{ dias, vence: hoy, tipo }];
  const dark = isDark(colors);
  return (
    <View style={{ marginTop: 18 }} testID="ejemplos-racha">
      <Text style={{ color: colors.muted, fontSize: 13, marginBottom: 8 }}>
        Así se verían el último día de tu racha{r[tipo].actual < 2 ? ' (con una de ejemplo)' : ''}:
      </Text>
      <View style={{ gap: 10 }}>
        {momentos.map((m) => {
          const aviso = rachaMessage(rachas, m, hoy)!;
          return (
            <View
              key={m}
              style={[
                styles.burbuja,
                { backgroundColor: dark ? '#2A2622' : '#FFFFFFEE', borderColor: colors.border },
                Platform.OS === 'web' && ({ boxShadow: dark ? '0 6px 24px rgba(0,0,0,.45)' : '0 6px 24px rgba(60,40,20,.10)' } as object),
              ]}
            >
              <View style={[styles.appIcono, { backgroundColor: colors.warm }]}>
                <FlameIcon color="#FBF8F3" size={20} filled />
              </View>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={{ color: colors.muted, fontSize: 11, fontWeight: '700', letterSpacing: 0.6 }}>{tr('ZARZA')}</Text>
                  <Text style={{ color: colors.muted, fontSize: 11 }}>{horaLabel(horas[m]).hora}</Text>
                </View>
                <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15, marginTop: 3, fontFamily: sans }}>{aviso.title}</Text>
                <Text style={{ color: colors.text, fontSize: 14, lineHeight: 19, marginTop: 1 }}>{aviso.body}</Text>
              </View>
            </View>
          );
        })}
      </View>
      <Text style={[styles.nota, { color: colors.muted, marginTop: 10 }]}>{tr('Cada día cambian las palabras. Si ya cuidaste tu racha, no llega nada.')}</Text>
    </View>
  );
}

function Fila({
  colors,
  icon,
  tono,
  title,
  detail,
  aviso,
  colorsAviso,
  borde,
  children,
}: {
  colors: Colors;
  icon: ReactNode;
  tono?: 'warm';
  title: string;
  detail: string;
  aviso?: string;
  colorsAviso?: string;
  borde?: boolean;
  children?: ReactNode;
}) {
  return (
    <View style={[styles.fila, borde && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border }]}>
      <View style={[styles.icono, { backgroundColor: tono === 'warm' ? colors.warmSoft : colors.accentSoft }]}>{icon}</View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.titulo, { color: colors.text }]}>{title}</Text>
        <Text style={[styles.detalle, { color: colors.muted }]}>{detail}</Text>
        {aviso && <Text style={[styles.detalle, { color: colorsAviso, fontWeight: '600' }]}>{aviso}</Text>}
      </View>
      {children}
    </View>
  );
}

function Interruptor({ colors, value, onChange, label }: { colors: Colors; value: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <Switch
      value={value}
      onValueChange={onChange}
      trackColor={{ false: colors.border, true: colors.accent }}
      thumbColor={colors.surface}
      {...(Platform.OS === 'web' ? ({ activeThumbColor: colors.surface } as object) : {})}
      accessibilityLabel={label}
    />
  );
}

function Redondo({ label, a11y, colors, onPress, disabled }: { label: string; a11y: string; colors: Colors; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      style={({ pressed }) => [
        styles.redondo,
        { borderColor: colors.border, backgroundColor: colors.background },
        disabled && { opacity: 0.35 },
        pressed && { transform: [{ scale: 0.92 }] },
      ]}
    >
      <Text style={{ color: colors.accent, fontSize: 22, fontWeight: '600', lineHeight: 24 }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 18, paddingVertical: 4, paddingBottom: 18 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  filaTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  icono: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  titulo: { fontWeight: '700', fontSize: 15 },
  detalle: { fontSize: 13, lineHeight: 18, marginTop: 2 },
  kicker: { fontSize: 11, fontWeight: '700', letterSpacing: 1.2, marginBottom: 10 },
  bloque: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 14, paddingBottom: 4 },
  rachas: { flexDirection: 'row', gap: 8 },
  opcion: { flex: 1, borderWidth: 1, borderRadius: 14, padding: 10, minWidth: 0 },
  opcionTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  opcionCifra: { fontFamily: serif, fontSize: 26, lineHeight: 30, fontVariant: ['tabular-nums'] },
  check: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  nota: { fontSize: 12, lineHeight: 17, marginTop: 10 },
  reloj: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 18, paddingBottom: 6 },
  hora: { fontFamily: serif, fontSize: 38, lineHeight: 44, fontVariant: ['tabular-nums'] },
  redondo: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  burbuja: { flexDirection: 'row', gap: 12, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, padding: 14 },
  appIcono: { width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  pausas: { flexDirection: 'row', gap: 8, marginTop: 14 },
  pausa: { flex: 1, borderWidth: 1, borderRadius: 14, paddingVertical: 10, alignItems: 'center' },
  reanudar: { marginTop: 14, borderRadius: 14, paddingVertical: 13, alignItems: 'center' },
});
