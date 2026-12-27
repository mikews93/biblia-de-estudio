// «Léela acompañado» en La Biblia en un año (Mike, 2026-12-27; reglas en src/lib/juntosAnio.ts): los grupos con el
// plan y quién leyó hoy, recordar la lectura a quien le falta, invitar con un enlace que deja empezar donde vas,
// entrar a un grupo abierto con gente que hace el plan, y a quiénes invitaste con lo que regalan.
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, type StyleProp, StyleSheet, Text, View, type ViewStyle } from 'react-native';

import { Aviso, Boton, FilaBotones, Tarjeta, TextoError, espacio, radio, tipo } from '@/components/ds';
import { BellIcon, ChevronRightIcon, GlobeIcon, InviteIcon, PeopleIcon } from '@/components/icons';
import { Avatar } from '@/components/comunidad/ui';
import Sello from '@/components/Sello';
import { shareMessage } from '@/lib/compartir';
import { type ResumenGrupo, useAccount } from '@/lib/comunidad';
import { t } from '@/lib/i18n';
import { type Compania, compania, grupoAbierto, recordarGrupo } from '@/lib/juntos';
import { DIAS_INVITADO_ACTIVO, INVITADOS_CON_REGALO, enlacePlan, invitadoActivo, mensajeInvitarPlan } from '@/lib/juntosAnio';
import type { MyPlan } from '@/lib/planes';
import type { Tint } from '@/lib/retos';
import { huellaJuntos, huellasInvitados } from '@/lib/sellosJuntosAnio';
import { origenCompartir } from '@/lib/sitio';
import { todayKey } from '@/lib/temporadas';
import type { Colors } from '@/lib/theme';
import { navigate } from '@/lib/transition';

export default function Acompanados({ plan, defId, tint, colors }: { plan: MyPlan; defId: string; tint: Tint; colors: Colors }) {
  const { usuario, grupos } = useAccount();
  const together = (grupos ?? []).filter((g) => g.lectura?.reto === plan.id);
  const [datos, setDatos] = useState<Compania | null>(null);
  const [abriendo, setAbriendo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const tinta = { ...colors, warm: tint.accent, warmSoft: tint.soft };

  useEffect(() => {
    if (!usuario) return;
    compania(plan.id)
      .then((d) => {
        setDatos(d);
        huellasInvitados(d.invitados.filter((i) => invitadoActivo(i.hechos)).map((i) => i.id)).catch(() => {});
      })
      .catch(() => {});
  }, [usuario?.id, plan.id]);

  // Un día en que leyó todo el grupo deja su huella (sellos «Hierro con hierro» y «Cordón de tres dobleces»)
  useEffect(() => {
    for (const g of together) huellaJuntos({ ...g, activa: g.lectura?.estado === 'activo' }, todayKey()).catch(() => {});
  }, [together.map((g) => `${g.id}:${g.leyeronHoy}/${g.miembros}`).join(',')]);

  const invitar = async () => {
    const url = enlacePlan(origenCompartir(), defId, datos?.codigo ?? null);
    const mensaje = mensajeInvitarPlan(url);
    if (Platform.OS !== 'web' || (typeof navigator !== 'undefined' && 'share' in navigator)) return shareMessage(mensaje);
    await Clipboard.setStringAsync(mensaje);
    setCopiado(true);
    setTimeout(() => setCopiado(false), 1800);
  };

  const abierto = async () => {
    setAbriendo(true);
    setError(null);
    try {
      const r = await grupoAbierto(plan.id);
      navigate(() => router.push(`/grupos/${r.grupo}`), 'forward');
    } catch (e) {
      setError(e instanceof Error ? e.message : t('No se pudo entrar al grupo'));
    } finally {
      setAbriendo(false);
    }
  };

  if (!usuario) {
    return (
      <Tarjeta testID="acompanados">
        <Text style={[tipo.cuerpo, { color: colors.text }]}>
          {t('Con tu cuenta puedes leer en grupo, invitar a otros a empezar donde vas y ganar regalos por leer acompañado.')}
        </Text>
        <Boton label={t('Entrar o crear mi cuenta')} variante="contorno" rol="link" style={{ alignSelf: 'flex-start', marginTop: espacio.m }} onPress={() => navigate(() => router.push('/comunidades'), 'forward')} />
      </Tarjeta>
    );
  }

  const invitados = datos?.invitados ?? [];
  const regalos = datos?.regalos ?? 0;
  return (
    <View style={{ gap: espacio.m }} testID="acompanados">
      {together.length > 0 && (
        <Tarjeta>
          {together.map((g, i) => (
            <FilaGrupo key={g.id} grupo={g} tint={tint} colors={colors} primera={i === 0} />
          ))}
        </Tarjeta>
      )}

      <Tarjeta style={{ borderColor: tint.accent + '44' }}>
        <View style={styles.cabeza}>
          <Sello dibujo="amigos" colors={tinta} size={48} ganado={regalos > 0} />
          <View style={{ flex: 1 }}>
            <Text style={[tipo.etiqueta, { color: colors.text }]}>{t('Invita a alguien a leer contigo')}</Text>
            <Text style={[tipo.nota, { color: colors.muted }]}>
              {t('Con tu enlace puede empezar donde vas y leen juntos en tu grupo. Por cada persona que lleve una semana, un dramatizado de regalo (hasta {n}).', { n: INVITADOS_CON_REGALO })}
            </Text>
          </View>
        </View>
        {invitados.length > 0 && (
          <View style={styles.invitados} testID="mis-invitados">
            {invitados.map((p) => (
              <View key={p.id} style={styles.invitado}>
                <Avatar name={p.nombre} foto={p.foto} size={36} filled={invitadoActivo(p.hechos)} />
                <Text style={[tipo.nota, { color: colors.text }]} numberOfLines={1}>
                  {p.nombre.split(' ')[0]}
                </Text>
                <Text style={{ color: colors.muted, fontSize: 11 }}>
                  {invitadoActivo(p.hechos) ? t('ya lee') : t('{n} de {m} días', { n: p.hechos, m: DIAS_INVITADO_ACTIVO })}
                </Text>
              </View>
            ))}
          </View>
        )}
        {regalos > 0 && (
          <Text style={[tipo.nota, { color: tint.accent, fontWeight: '700', marginTop: espacio.s }]}>
            {regalos === 1 ? t('Ganaste 1 dramatizado por invitar') : t('Ganaste {n} dramatizados por invitar', { n: regalos })}
          </Text>
        )}
        <FilaBotones style={{ marginTop: espacio.m }}>
          <Boton label={copiado ? t('Invitación copiada') : t('Invitar a alguien')} icono={InviteIcon} hecho={copiado} onPress={invitar} testID="invitar-plan" />
          <Boton label={t('Crear un grupo')} variante="contorno" icono={PeopleIcon} rol="link" onPress={() => navigate(() => router.push(`/grupos/nuevo?reto=${defId}` as never), 'forward')} />
        </FilaBotones>
      </Tarjeta>

      <Tarjeta>
        <View style={styles.cabeza}>
          <View style={[styles.icono, { backgroundColor: tint.soft }]}>
            <GlobeIcon color={tint.accent} size={22} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[tipo.etiqueta, { color: colors.text }]}>{t('Un grupo abierto')}</Text>
            <Text style={[tipo.nota, { color: colors.muted }]}>
              {t('Lee con hasta 11 personas que también hacen el plan, aunque no se conozcan. Cuando quieras, sales.')}
            </Text>
          </View>
        </View>
        <Boton label={t('Unirme a un grupo abierto')} variante="contorno" ocupado={abriendo} style={{ alignSelf: 'flex-start', marginTop: espacio.m }} onPress={abierto} testID="grupo-abierto" />
        <TextoError>{error}</TextoError>
      </Tarjeta>
    </View>
  );
}

/** Un grupo con el plan: quién leyó hoy y, si a alguien le falta, recordárselo con un toque. */
function FilaGrupo({ grupo: g, tint, colors, primera }: { grupo: ResumenGrupo; tint: Tint; colors: Colors; primera: boolean }) {
  const activa = g.lectura?.estado === 'activo';
  const faltan = g.miembros - g.leyeronHoy;
  return (
    <View style={[styles.grupo, !primera && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border }]}>
      <Tarjeta suave onPress={() => navigate(() => router.push(`/grupos/${g.id}`), 'forward')} accessibilityLabel={g.nombre} style={styles.filaGrupo}>
        <View style={[styles.icono, { backgroundColor: tint.soft }]}>
          {g.abierto ? <GlobeIcon color={tint.accent} size={18} /> : <PeopleIcon color={tint.accent} size={18} />}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[tipo.etiqueta, { color: colors.text }]}>{g.nombre}</Text>
          <Text style={[tipo.nota, { color: colors.muted }]}>
            {activa
              ? faltan === 0
                ? t('Hoy leyeron todos')
                : t('{leyeronHoy} de {miembros} leyeron hoy', { leyeronHoy: g.leyeronHoy, miembros: g.miembros })
              : t('{miembros} en el plan', { miembros: g.miembros })}
          </Text>
        </View>
        <ChevronRightIcon color={colors.muted} size={18} />
      </Tarjeta>
      {activa && g.miembros > 1 && <RecordarLectura grupo={g.id} faltan={faltan} />}
    </View>
  );
}

/**
 * «Recordarles a los que faltan»: un aviso a quienes del grupo no han leído lo de hoy (una vez al día por persona que
 * recuerda; a cada quien le llega a lo más uno por grupo al día). También en la pantalla del grupo.
 */
export function RecordarLectura({ grupo, faltan, style }: { grupo: string; faltan: number; style?: StyleProp<ViewStyle> }) {
  const [estado, setEstado] = useState<{ ocupado?: boolean; hecho?: string; error?: string }>({});
  if (faltan <= 0) return null;
  const recordar = async () => {
    setEstado({ ocupado: true });
    try {
      const n = await recordarGrupo(grupo);
      setEstado({ hecho: n === 0 ? t('Ya les llegó un recordatorio hoy') : n === 1 ? t('Le recordamos a 1 persona') : t('Les recordamos a {n}', { n }) });
    } catch (e) {
      setEstado({ error: e instanceof Error ? e.message : t('No se pudo avisar') });
    }
  };
  return (
    <View style={style}>
      <Boton
        label={estado.hecho ?? (faltan === 1 ? t('Recordarle a quien falta') : t('Recordarles a los {n} que faltan', { n: faltan }))}
        variante="quieto"
        tamano="chico"
        icono={BellIcon}
        ocupado={estado.ocupado}
        hecho={!!estado.hecho}
        disabled={!!estado.hecho}
        style={{ alignSelf: 'flex-start', marginTop: espacio.xs }}
        onPress={recordar}
        testID="recordar-grupo"
      />
      {estado.error && <Aviso tono="atencion" style={{ marginTop: espacio.xs }}>{estado.error}</Aviso>}
    </View>
  );
}

const styles = StyleSheet.create({
  cabeza: { flexDirection: 'row', gap: espacio.m, alignItems: 'center' },
  icono: { width: 40, height: 40, borderRadius: radio.redondo, alignItems: 'center', justifyContent: 'center' },
  invitados: { flexDirection: 'row', flexWrap: 'wrap', gap: espacio.m, marginTop: espacio.m },
  invitado: { alignItems: 'center', width: 64, gap: 2 },
  grupo: { paddingVertical: espacio.s },
  filaGrupo: { flexDirection: 'row', alignItems: 'center', gap: espacio.m, padding: espacio.m },
});
