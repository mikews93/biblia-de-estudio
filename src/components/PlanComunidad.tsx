// Piezas de la pantalla de un plan (/planes/[id]) para los planes que escribe la gente: quién lo escribió, guardar,
// compartir y reportar, lo que ve su autor (compartir, publicar en Descubrir, cambiarlo) y la reflexión del día.

import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import Appear from '@/components/Appear';
import { confirm } from '@/components/comunidad/confirm';
import { Avatar, Button, ErrorText, useAction } from '@/components/comunidad/ui';
import { BookmarkIcon, CheckIcon, CompassIcon, EyeIcon, FlagIcon, PencilIcon, PeopleIcon, ShareIcon } from '@/components/icons';
import { useAccount } from '@/lib/comunidad';
import { SITE, shareMessage } from '@/lib/compartir';
import { type PlanUsuario, ESTADO_TEXTO, faltasParaPublicar, nombreCategoria } from '@/lib/planUsuario';
import { alternarGuardado, despublicarPlan, enlacePlan, publicarPlan, reportarPlan, retirarPlan, useGuardados } from '@/lib/planesComunidad';
import { type Colors, serif } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t } from '@/lib/i18n';
/** «Por Ana Gómez · Iglesia Vida Nueva» y los temas del plan. */
export function AutorPlan({ plan, colors }: { plan: PlanUsuario; colors: Colors }) {
  return (
    <View style={{ marginTop: 14, gap: 10 }}>
      <View style={styles.autor}>
        <Avatar name={plan.autor.nombre} foto={plan.autor.foto} size={30} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.text, fontSize: 14, fontWeight: '600' }} numberOfLines={1}>
            Por {plan.autor.nombre}
          </Text>
          {plan.autor.iglesia && (
            <Text style={{ color: colors.muted, fontSize: 12 }} numberOfLines={1}>
              {plan.autor.iglesia}
            </Text>
          )}
        </View>
      </View>
      {plan.categorias.length > 0 && (
        <View style={styles.temas}>
          {plan.categorias.map((c) => (
            <View key={c} style={[styles.tema, { borderColor: colors.border }]}>
              <Text style={{ color: colors.muted, fontSize: 12, fontWeight: '600' }}>{nombreCategoria(c)}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

/** Guardar para después, compartir y (en los de la comunidad) reportar. Sirve también para los planes de Zarza. */
export function AccionesPlan({ id, titulo, codigo, colors }: { id: string; titulo: string; codigo?: string; colors: Colors }) {
  const guardados = useGuardados();
  const guardado = !!guardados[id];
  const [reportando, setReportando] = useState(false);
  const enlace = codigo ? enlacePlan(codigo) : `${SITE}/planes/${id}`;
  return (
    <>
      <View style={styles.acciones}>
        <Accion
          label={guardado ? t('Guardado') : t('Guardar')}
          on={guardado}
          onPress={() => alternarGuardado(id)}
          icon={<BookmarkIcon color={guardado ? colors.surface : colors.accent} size={16} lleno={guardado} />}
          colors={colors}
        />
        <Accion
          label={t('Compartir')}
          onPress={() => shareMessage(`Te invito a leer conmigo «${titulo}» en Zarza:\n${enlace}`)}
          icon={<ShareIcon color={colors.accent} size={16} />}
          colors={colors}
        />
        {codigo && (
          <Accion
            label={t('Reportar')}
            quiet
            onPress={() => setReportando(!reportando)}
            icon={<FlagIcon color={colors.muted} size={15} />}
            colors={colors}
          />
        )}
      </View>
      {reportando && codigo && <Reportar codigo={codigo} colors={colors} onDone={() => setReportando(false)} />}
    </>
  );
}

function Accion({ label, icon, on, quiet, onPress, colors }: { label: string; icon: React.ReactNode; on?: boolean; quiet?: boolean; onPress: () => void; colors: Colors }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={on !== undefined ? { selected: on } : undefined}
      style={({ pressed }) => [
        styles.accion,
        { borderColor: on ? colors.accent : quiet ? 'transparent' : colors.border, backgroundColor: on ? colors.accent : quiet ? 'transparent' : colors.surface },
        pressed && { opacity: 0.7 },
      ]}
    >
      {icon}
      <Text style={{ color: on ? colors.surface : quiet ? colors.muted : colors.accent, fontWeight: '700', fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}

const MOTIVOS = ['Enseña algo que no es bíblico', 'Es ofensivo o irrespetuoso', 'Es publicidad o pide dinero', 'Otra cosa'];

function Reportar({ codigo, colors, onDone }: { codigo: string; colors: Colors; onDone: () => void }) {
  const { usuario } = useAccount();
  const { busy, error, run } = useAction();
  const [hecho, setHecho] = useState(false);
  if (!usuario) {
    return (
      <Appear>
        <View style={[styles.reporte, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={{ color: colors.text, fontSize: 14 }}>{t('Para reportar un plan necesitas una cuenta.')}</Text>
          <Button label={t('Entrar')} kind="outline" onPress={() => navigate(() => router.push('/entrar' as never), 'forward')} style={{ marginTop: 10 }} />
        </View>
      </Appear>
    );
  }
  if (hecho) {
    return (
      <Appear>
        <View style={[styles.reporte, { backgroundColor: colors.surface, borderColor: colors.border, flexDirection: 'row', gap: 10, alignItems: 'center' }]}>
          <CheckIcon color={colors.accent} size={18} />
          <Text style={{ color: colors.text, fontSize: 14, flex: 1 }}>{t('Gracias. Quienes cuidan Zarza lo van a revisar.')}</Text>
        </View>
      </Appear>
    );
  }
  return (
    <Appear>
      <View style={[styles.reporte, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={{ color: colors.text, fontWeight: '700', fontSize: 14, marginBottom: 8 }}>{t('¿Qué pasa con este plan?')}</Text>
        {MOTIVOS.map((m) => (
          <Pressable
            key={m}
            disabled={busy}
            onPress={() => run(() => reportarPlan(codigo, m)).then((ok) => ok && setHecho(true))}
            style={({ pressed }) => [styles.motivo, { borderColor: colors.border }, pressed && { opacity: 0.6 }]}
          >
            <Text style={{ color: colors.text, fontSize: 14 }}>{m}</Text>
          </Pressable>
        ))}
        {error && <ErrorText>{error}</ErrorText>}
        <Button label={t('Cancelar')} kind="quiet" onPress={onDone} />
      </View>
    </Appear>
  );
}

/**
 * Lo que ve quien escribió el plan: con quién está (solo con enlace, en revisión, en Descubrir), compartirlo, pedir que
 * salga en Descubrir, cambiarlo o retirarlo.
 */
export function MiPlan({ plan, colors, onCambio, recienRevision }: { plan: PlanUsuario; colors: Colors; onCambio: (p: PlanUsuario | null) => void; recienRevision?: boolean }) {
  const { busy, error, run } = useAction();
  const faltas = faltasParaPublicar(plan);
  const enlace = enlacePlan(plan.codigo);
  const estado = plan.estado;

  const tono = estado === 'publicado' ? colors.accent : estado === 'rechazado' ? colors.warm : colors.muted;
  const retirar = async () => {
    if (!(await confirm(t('¿Retirar el plan?'), t('Ya no se podrá abrir con su enlace ni saldrá en Descubrir. Quienes ya lo empezaron lo conservan.'), t('Retirar'))))
      return;
    if (await run(() => retirarPlan(plan.codigo))) onCambio(null);
  };

  return (
    <View style={[styles.mio, { backgroundColor: colors.surface, borderColor: colors.border }]} testID="plan-mio">
      <View style={styles.estadoFila}>
        <View style={[styles.punto, { backgroundColor: tono }]} />
        <Text style={{ color: tono, fontWeight: '700', fontSize: 13, letterSpacing: 0.3 }}>{ESTADO_TEXTO[estado].toUpperCase()}</Text>
        {plan.leyendo ? <Text style={{ color: colors.muted, fontSize: 13 }}>· {plan.leyendo} lo están leyendo</Text> : null}
      </View>

      <Text style={{ color: colors.text, fontSize: 14, lineHeight: 20, marginTop: 8 }}>
        {estado === 'borrador' &&
          t('Solo lo ven quienes tienen el enlace. Compártelo con tu grupo o tus amigos, o pide que salga en Descubrir para que cualquiera lo encuentre.')}
        {estado === 'revision' &&
          (recienRevision
            ? t('Guardamos tus cambios. Como el plan está en Descubrir, vuelve a revisión antes de que otros los vean. Mientras tanto, el enlace sigue funcionando.')
            : t('Quienes cuidan Zarza lo están leyendo. Te avisamos cuando salga en Descubrir. Mientras tanto, el enlace ya funciona.'))}
        {estado === 'publicado' && 'Cualquiera lo puede encontrar en Descubrir. Si lo cambias, vuelve a revisión.'}
        {estado === 'rechazado' && 'No salió en Descubrir. Puedes cambiarlo y volver a pedirlo; el enlace sigue funcionando.'}
      </Text>
      {estado === 'rechazado' && plan.motivo && (
        <View style={[styles.motivoRechazo, { backgroundColor: colors.background }]}>
          <Text style={{ color: colors.text, fontSize: 14, lineHeight: 20 }}>«{plan.motivo}»</Text>
        </View>
      )}

      <View style={styles.mioBotones}>
        <Button label={t('Compartir el enlace')} icon={ShareIcon} onPress={() => shareMessage(`Te invito a leer conmigo «${plan.titulo}» en Zarza:\n${enlace}`)} style={{ flexGrow: 1 }} />
        <Button
          label={t('Cambiar')}
          icon={PencilIcon}
          kind="outline"
          onPress={() => navigate(() => router.push(`/planes/crear?editar=${plan.codigo}` as never), 'forward')}
          style={{ flexGrow: 1 }}
        />
      </View>
      <Button
        label={t('Leerlo con mi grupo')}
        icon={PeopleIcon}
        kind="quiet"
        onPress={() => navigate(() => router.push(`/grupos/nuevo?plan=${plan.codigo}` as never), 'forward')}
      />

      {(estado === 'borrador' || estado === 'rechazado') && (
        <View style={[styles.publicar, { borderColor: colors.border }]}>
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            <CompassIcon color={colors.accent} size={20} />
            <Text style={{ color: colors.text, fontFamily: serif, fontSize: 18, flex: 1 }}>{t('Que otros lo encuentren')}</Text>
          </View>
          <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 6 }}>
            Para salir en Descubrir, quienes cuidan Zarza leen cada plan antes. Se publica con tu nombre{plan.autor.iglesia ? ' y tu iglesia' : ''}.
            Nadie ve quién lo lee: tú solo verás cuántos lo empezaron.
          </Text>
          {faltas.map((f) => (
            <Text key={f} style={{ color: colors.warm, fontSize: 13, marginTop: 6 }}>
              · {f}
            </Text>
          ))}
          <Button
            label={t('Pedir que salga en Descubrir')}
            onPress={() => run(async () => onCambio(await publicarPlan(plan.codigo)))}
            busy={busy}
            disabled={faltas.length > 0}
            style={{ marginTop: 12 }}
          />
        </View>
      )}
      {(estado === 'revision' || estado === 'publicado') && (
        <Button
          label={estado === 'publicado' ? 'Quitar de Descubrir' : 'Cancelar la revisión'}
          icon={EyeIcon}
          kind="quiet"
          busy={busy}
          onPress={() => run(async () => onCambio(await despublicarPlan(plan.codigo)))}
        />
      )}
      {error && <ErrorText>{error}</ErrorText>}
      <Button label={t('Retirar el plan')} kind="quiet" onPress={retirar} />
    </View>
  );
}

/** La reflexión que escribió el autor para un día: título, su texto y la pregunta. */
export function ReflexionDelDia({
  n,
  titulo,
  nota,
  pregunta,
  autor,
  colors,
}: {
  n: number;
  titulo?: string;
  nota?: string;
  pregunta?: string;
  autor?: string;
  colors: Colors;
}) {
  if (!nota && !pregunta) return null;
  return (
    <View style={[styles.reflexion, { backgroundColor: colors.accentSoft }]} testID="plan-reflexion">
      <Text style={{ color: colors.accent, fontSize: 12, fontWeight: '700', letterSpacing: 0.6 }}>DÍA {n + 1}</Text>
      {titulo ? <Text style={{ color: colors.text, fontFamily: serif, fontSize: 20, marginTop: 4 }}>{titulo}</Text> : null}
      {nota ? <Text style={{ color: colors.text, fontSize: 15, lineHeight: 23, marginTop: 10 }}>{nota}</Text> : null}
      {nota && autor ? <Text style={{ color: colors.muted, fontSize: 13, marginTop: 8 }}>— {autor}</Text> : null}
      {pregunta ? (
        <View style={[styles.pregunta, { backgroundColor: colors.surface }]}>
          <Text style={{ color: colors.muted, fontSize: 11, fontWeight: '700', letterSpacing: 0.6 }}>{t('PARA PENSAR')}</Text>
          <Text style={{ color: colors.text, fontFamily: serif, fontSize: 16, lineHeight: 22, marginTop: 4 }}>{pregunta}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  autor: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  temas: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tema: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 },
  acciones: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  accion: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 18, paddingHorizontal: 13, paddingVertical: 8 },
  reporte: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, padding: 14, marginTop: 10 },
  motivo: { borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 11 },
  mio: { borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, padding: 16, marginTop: 18, gap: 4 },
  estadoFila: { flexDirection: 'row', alignItems: 'center', gap: 7, flexWrap: 'wrap' },
  punto: { width: 8, height: 8, borderRadius: 4 },
  motivoRechazo: { borderRadius: 12, padding: 12, marginTop: 10 },
  mioBotones: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 },
  publicar: { borderTopWidth: StyleSheet.hairlineWidth, marginTop: 10, paddingTop: 14 },
  reflexion: { borderRadius: 20, padding: 18, marginTop: 18 },
  pregunta: { borderRadius: 14, padding: 12, marginTop: 14 },
});
