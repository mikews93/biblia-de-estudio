import { router } from 'expo-router';
import { Children, cloneElement, isValidElement, useState, type ReactElement, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import PlanIcon from '@/components/PlanIcon';
import PortadaPlan from '@/components/PortadaPlan';
import { ArrowRightIcon, ChevronDownIcon, ChevronRightIcon } from '@/components/icons';
import type { Book } from '@/lib/data';
import { fraseEnPlan, useEnPlan } from '@/lib/enPlanes';
import { type MyPlan, type Words, parseDate, planDays, planDef, planStatus, todayKey } from '@/lib/planes';
import { seasonTint } from '@/lib/retos';
import { chapterHref } from '@/lib/routes';
import { type Colors, serif } from '@/lib/theme';
import { tocar } from '@/lib/toques';
import { navigate } from '@/lib/transition';
import { readingsLabel } from '@/components/PlanCard';
import { filasVisibles } from '@/lib/sigueFilas';

import { t } from '@/lib/i18n';
/**
 * «Sigue donde ibas» (Mike, 2026-12-15: Hoy menos cargado): todo lo que la persona dejó a medias en una sola tarjeta de
 * filas, en vez de una tarjeta por cosa: seguir leyendo, sus planes y retos, la semana del sermón, el repaso. Lo nuevo
 * que quiera estar aquí entra como una fila más (<FilaHoy>), no como otra tarjeta.
 */
export default function SigueDondeIbas({ colors, children }: { colors: Colors; children: ReactNode }) {
  const [abierta, setAbierta] = useState(false);
  const filas = Children.toArray(children).filter(isValidElement) as ReactElement<{ primera?: boolean }>[];
  if (!filas.length) return null;
  const { visibles, escondidas } = filasVisibles(filas.length, abierta);
  return (
    <View style={[s.card, { backgroundColor: colors.surface, borderColor: colors.border }]} testID="sigue-donde-ibas">
      <View style={s.head}>
        <Text style={[s.kicker, { color: colors.muted }]}>{t('Sigue donde ibas')}</Text>
        {filas.length > 1 && (
          <Text style={{ color: colors.muted, fontSize: 12 }}>
            {filas.length} {filas.length === 1 ? 'cosa' : 'cosas'}
          </Text>
        )}
      </View>
      {filas.slice(0, visibles).map((f, i) => cloneElement(f, { primera: i === 0 }))}
      {escondidas > 0 && (
        <Pressable
          onPress={() => setAbierta(true)}
          style={({ pressed }) => [s.mas, { borderColor: colors.border }, pressed && { opacity: 0.6 }]}
          accessibilityRole="button"
          testID="sigue-ver-mas"
        >
          <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>
            Ver {escondidas} más
          </Text>
          <ChevronDownIcon color={colors.muted} size={16} />
        </Pressable>
      )}
    </View>
  );
}

type FilaProps = {
  colors: Colors;
  icono: ReactNode;
  kicker: string;
  titulo: string;
  detalle?: ReactNode;
  /** 0 a 1; sin él no hay barra. */
  avance?: number;
  /** El color del kicker y de la barra (los retos de temporada llevan el de su tiempo). */
  acento?: string;
  onPress: () => void;
  label: string;
  testID?: string;
  primera?: boolean;
  /** La fila principal (seguir leyendo): título grande y la flecha oscura de siempre. */
  destacada?: boolean;
  /** Una acción propia de la fila, sin entrar (p. ej. «Reta a alguien» en el reto de la semana). */
  accion?: { label: string; onPress: () => void; testID?: string; icono?: ReactNode };
  /** Fondo cálido para lo que espera a la persona (un reto sin hacer). */
  calida?: boolean;
  /** El id de un plan con portada en acuarela: se ve en lugar del ícono. */
  portada?: string;
};

/** Una fila de «Sigue donde ibas»: ícono, qué es, el título en serif, una línea de detalle y, si hay, el avance. */
export function FilaHoy({ colors, icono, kicker, titulo, detalle, avance, acento, onPress, label, testID, primera, destacada, accion, calida, portada }: FilaProps) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [s.fila, !primera && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border }, pressed && { opacity: 0.65 }]}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
    >
      <PortadaPlan id={portada ?? ''} mini colors={colors} style={[s.icono, destacada && s.iconoGrande, { backgroundColor: calida ? colors.warmSoft : colors.accentSoft }]}>
        {icono}
      </PortadaPlan>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ color: acento ?? colors.muted, fontSize: 12, fontWeight: '600' }} numberOfLines={1}>
          {kicker}
        </Text>
        <Text style={[s.titulo, destacada && s.tituloGrande, { color: colors.text, fontFamily: serif }]} numberOfLines={1}>
          {titulo}
        </Text>
        {!!detalle && (
          <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 18 }} numberOfLines={2}>
            {detalle}
          </Text>
        )}
        {avance !== undefined && (
          <View style={[s.barra, { backgroundColor: colors.accentSoft }]}>
            <View style={[s.lleno, { backgroundColor: acento ?? colors.text, width: `${Math.max(4, Math.min(100, Math.round(avance * 100)))}%` }]} />
          </View>
        )}
        {accion && (
          <Pressable
            onPress={accion.onPress}
            style={({ pressed }) => [s.accion, { backgroundColor: colors.warmSoft }, pressed && { opacity: 0.7 }]}
            accessibilityRole="button"
            testID={accion.testID}
          >
            {accion.icono}
            <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>{accion.label}</Text>
          </Pressable>
        )}
      </View>
      {destacada ? (
        <View style={[s.ir, { backgroundColor: colors.text }]}>
          <ArrowRightIcon color={colors.background} size={20} />
        </View>
      ) : (
        <ChevronRightIcon color={colors.muted} size={18} />
      )}
    </Pressable>
  );
}

const fecha = (s: string) => parseDate(s).toLocaleDateString('es', { day: 'numeric', month: 'long' });

/** Un plan o reto en curso como fila: lo que toca hoy y cuántos días van. Abre la lectura que toca. */
export function PlanFila({ plan, books, words, colors, primera }: { plan: MyPlan; books: Book[]; words: Words | null; colors: Colors; primera?: boolean }) {
  const def = planDef(plan.def, books);
  const days = planDays(plan, def, words);
  const status = planStatus(plan, days);
  const juntos = fraseEnPlan(useEnPlan(plan.def), !!def?.season);
  const tint = def?.season ? seasonTint(def.season, colors) : null;
  const esperando = plan.started > todayKey();
  const dia = status.next !== null ? days[status.next] : null;
  const pendiente = dia?.readings.find((i) => !plan.done[i]);
  const hoy = dia ? readingsLabel(plan, dia.readings, books) : '';
  const kicker = tint ? t('Reto de {name}', { name: tint.name }) : 'Tu plan';
  const detalle = esperando
    ? t('Empieza el {fecha}', { fecha: fecha(plan.started) })
    : [dia ? `Hoy: ${hoy}` : null, days.length ? t('día {Math} de {length}', { Math: Math.min(status.doneDays + 1, days.length), length: days.length }) : null, juntos].filter(Boolean).join(' · ');
  const abrir = () => {
    tocar('hoy', 'plan');
    if (esperando || pendiente === undefined) return navigate(() => router.push(`/planes/${plan.def}`), 'forward');
    const [b, c] = plan.readings[pendiente];
    navigate(() => router.push(chapterHref(b, c)), 'forward');
  };
  return (
    <FilaHoy
      colors={colors}
      primera={primera}
      icono={<PlanIcon icono={def?.icono ?? 'libro'} color={tint?.accent ?? colors.text} size={22} />}
      portada={plan.def}
      kicker={kicker}
      titulo={plan.title}
      detalle={detalle}
      avance={days.length ? status.doneDays / days.length : undefined}
      acento={tint?.accent}
      onPress={abrir}
      label={`${kicker}: ${plan.title}. ${detalle}`}
      testID={`hoy-plan-${plan.id}`}
    />
  );
}

const s = StyleSheet.create({
  card: { borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 18, paddingTop: 16 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  kicker: { fontSize: 11, fontWeight: '700', letterSpacing: 1.2, textTransform: 'uppercase' },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, minHeight: 64 },
  icono: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  titulo: { fontSize: 18, lineHeight: 24 },
  tituloGrande: { fontSize: 22, lineHeight: 28 },
  iconoGrande: { width: 48, height: 48, borderRadius: 16 },
  accion: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', borderRadius: 16, paddingHorizontal: 12, minHeight: 34, marginTop: 8 },
  ir: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  barra: { height: 4, borderRadius: 2, marginTop: 7, overflow: 'hidden' },
  lleno: { height: 4, borderRadius: 2 },
  mas: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 48, borderTopWidth: StyleSheet.hairlineWidth },
});
