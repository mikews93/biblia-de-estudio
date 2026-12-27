import { Stack, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import Guides from '@/components/comunidad/Guides';
import Invite from '@/components/comunidad/Invite';
import Meeting from '@/components/comunidad/Meeting';
import Notes from '@/components/comunidad/Notes';
import Prayer from '@/components/comunidad/Prayer';
import Welcome from '@/components/comunidad/Welcome';
import { confirm } from '@/components/comunidad/confirm';
import EnVivoGrupo from '@/components/vivo/EnVivoGrupo';
import { Avatar, Button, Card, ErrorText, Meter, SectionTitle, text, useAction } from '@/components/comunidad/ui';
import { BellIcon, BellOffIcon, CameraIcon, ChevronRightIcon } from '@/components/icons';
import { GroupAvatar } from '@/components/comunidad/MisGrupos';
import { Grupo, Miembro, api, chapterHref, refreshGroups, setGroupAlerts, tipoLabel, useAccount } from '@/lib/comunidad';
import { Book, getBooks } from '@/lib/data';
import { planById } from '@/lib/planesCatalogo';
import { seasonTint } from '@/lib/retos';
import { parseRetoId, todayKey } from '@/lib/temporadas';
import { huella, semanasConMeta } from '@/lib/sellos';
import { pickGroupPhoto, removeGroupPhoto } from '@/lib/perfil';
import { serif, useColors } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t } from '@/lib/i18n';
import { planJuntos } from '@/lib/planesJuntos';
import { RecordarLectura } from '@/components/reto/Acompanados';
import { Aviso } from '@/components/ds';
type Tab = 'notas' | 'oracion' | 'reunion';
const TABS: Tab[] = ['notas', 'oracion', 'reunion'];

const longDate = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('es', { day: 'numeric', month: 'long' });

export default function GroupScreen() {
  const { id, nuevo, tab: tabParam } = useLocalSearchParams<{ id: string; nuevo?: string; tab?: string }>();
  const colors = useColors();
  const { ready, usuario } = useAccount();
  const [group, setGroup] = useState<Grupo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [books, setBooks] = useState<Book[]>([]);
  // Un aviso abre la pestaña de lo que llegó: una nota, una petición o una guía para la reunión.
  const [tab, setTab] = useState<Tab>(TABS.includes(tabParam as Tab) ? (tabParam as Tab) : 'notas');
  const alertsAction = useAction();
  const photoAction = useAction();

  useEffect(() => {
    getBooks().then(setBooks).catch(() => {});
  }, []);

  const load = useCallback(() => {
    if (!usuario) return;
    api<{ grupo: Grupo }>('grupo', { grupo: id })
      .then((r) => setGroup(r.grupo))
      .catch((e) => setError(e.message));
  }, [id, usuario]);

  // Al volver del lector (o de editar el grupo) se actualiza quién leyó.
  useFocusEffect(load);

  // La meta de la semana cumplida entre todos es un sello de Mis sellos (uno por grupo y semana)
  const metaCumplida = !!group && group.semana.meta > 0 && group.semana.dias >= group.semana.meta;
  useEffect(() => {
    if (metaCumplida) huella('grupo', `${id}.${semanasConMeta([todayKey()], 1)[0]}`);
  }, [metaCumplida, id]);

  const leave = async (m?: Miembro) => {
    const self = !m || m.soyYo;
    const ok = await confirm(
      self ? t('¿Salir del grupo?') : `¿Quitar a ${m!.nombre}?`,
      self ? t('Podrás volver a entrar con el enlace de invitación.') : t('Podrá volver a entrar solo si recibe el enlace nuevo.'),
      self ? t('Salir') : t('Quitar'),
    );
    if (!ok) return;
    await api('salir', { grupo: id, usuario: self ? undefined : m!.id }).catch((e) => setError(e.message));
    if (self) {
      await refreshGroups().catch(() => {});
      navigate(() => router.replace('/grupos'), 'back');
    } else load();
  };

  const newCode = async () => {
    const ok = await confirm(
      t('¿Cambiar el código de invitación?'),
      t('El enlace anterior dejará de funcionar. Quienes ya están en el grupo siguen dentro.'),
      t('Cambiar'),
    );
    if (!ok) return;
    await api('nuevoCodigo', { grupo: id }).catch((e) => setError(e.message));
    load();
  };

  // La foto del grupo: quien lo administra toca el cuadro para elegirla (o quitarla, si ya hay una).
  const choosePhoto = () =>
    photoAction.run(async () => {
      const foto = await pickGroupPhoto(id);
      if (foto) setGroup((g) => (g ? { ...g, foto } : g));
    });
  const dropPhoto = async () => {
    if (!(await confirm(t('¿Quitar la foto del grupo?'), t('Se verá el ícono del grupo en su lugar.'), t('Quitar foto')))) return;
    photoAction.run(async () => {
      await removeGroupPhoto(id);
      setGroup((g) => (g ? { ...g, foto: null } : g));
    });
  };

  const makeAdmin = async (m: Miembro) => {
    await api('hacerAdmin', { grupo: id, usuario: m.id }).catch((e) => setError(e.message));
    load();
  };

  if (ready && !usuario) {
    return (
      <ScrollView contentContainerStyle={styles.page}>
        <Stack.Screen options={{ title: t('Grupo') }} />
        <Welcome intro={t('Entra con tu cuenta para ver este grupo.')} />
      </ScrollView>
    );
  }
  if (error && !group) {
    return (
      <View style={styles.page}>
        <Stack.Screen options={{ title: t('Grupo') }} />
        <Text style={[text.body, { color: colors.text }]}>{error}</Text>
        <Button label={t('Ver mis grupos')} kind="outline" onPress={() => router.replace('/grupos')} style={{ marginTop: 16 }} />
      </View>
    );
  }
  if (!group) return <ActivityIndicator color={colors.accent} style={{ marginTop: 60 }} />;

  const reading = group.lectura;
  const readCount = group.miembros.filter((m) => m.leyoHoy).length;
  const firstChapter = reading?.capitulos[0];
  const weekDone = group.semana.dias >= group.semana.meta && group.semana.meta > 0;
  const retoDef = reading?.reto ? planById(parseRetoId(reading.reto)?.def ?? '') : undefined;
  const reto = retoDef?.season ? { def: retoDef, tint: seasonTint(retoDef.season, colors) } : null;

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <Stack.Screen
        options={{
          title: group.nombre,
          headerRight: () =>
            group.soyAdmin ? (
              <Pressable onPress={() => navigate(() => router.push(`/grupos/nuevo?editar=${group.id}`), 'forward')} hitSlop={8} style={{ marginRight: 16 }}>
                <Text style={{ color: colors.accent, fontWeight: '600' }}>{t('Editar')}</Text>
              </Pressable>
            ) : null,
        }}
      />
      <View style={styles.cabecera}>
        {group.soyAdmin ? (
          <Pressable
            onPress={choosePhoto}
            disabled={photoAction.busy}
            accessibilityRole="button"
            accessibilityLabel={group.foto ? t('Cambiar la foto del grupo') : t('Poner una foto al grupo')}
            testID="foto-grupo"
            style={({ pressed }) => [pressed && { opacity: 0.8 }]}
          >
            <GroupAvatar foto={group.foto} tipo={group.tipo} size={72} colors={colors} />
            <View style={[styles.camara, { backgroundColor: colors.text, borderColor: colors.background }]}>
              {photoAction.busy ? <ActivityIndicator color={colors.surface} size="small" /> : <CameraIcon color={colors.surface} size={14} />}
            </View>
          </Pressable>
        ) : (
          <GroupAvatar foto={group.foto} tipo={group.tipo} size={72} colors={colors} />
        )}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: colors.muted, fontSize: 12, fontWeight: '700', letterSpacing: 0.6 }}>
            {group.abierto ? t('ABIERTO · LA BIBLIA EN UN AÑO') : tipoLabel(group.tipo).toUpperCase()}
          </Text>
          <Text style={[text.title, { color: colors.text }]}>{group.nombre}</Text>
          {group.soyAdmin && (
            <Pressable onPress={group.foto ? dropPhoto : choosePhoto} disabled={photoAction.busy} accessibilityRole="button" hitSlop={6}>
              <Text style={{ color: colors.muted, fontSize: 13, fontWeight: '600', marginTop: 2 }}>
                {group.foto ? t('Quitar la foto') : t('Ponle una foto al grupo')}
              </Text>
            </Pressable>
          )}
        </View>
      </View>
      <ErrorText>{photoAction.error}</ErrorText>

      {group.abierto && (
        <Aviso titulo={t('Gente que no se conoce, leyendo junta')} style={{ marginTop: 20 }}>
          {t('Leen aquí personas que también hacen La Biblia en un año, aunque no se conozcan. Cuida tus datos: no compartas tu teléfono ni tu dirección. Si alguien no respeta, puedes bloquearlo o salir cuando quieras.')}
        </Aviso>
      )}

      {nuevo && (
        <View style={{ marginTop: 20 }}>
          <Invite name={group.nombre} code={group.codigo} lectura={group.lectura} inicio={group.plan.inicio} highlight />
        </View>
      )}

      {/* La lectura de hoy y quién ya la leyó */}
      <Card style={{ marginTop: 20, overflow: 'hidden' }}>
        {reto && <View style={[styles.stripe, { backgroundColor: reto.tint.accent }]} />}
        {reto && reading ? (
          <RetoReading reading={reading} reto={reto} start={group.plan.inicio} admin={group.soyAdmin} />
        ) : reading?.estado === 'activo' && firstChapter ? (
          <>
            <Text style={{ color: colors.muted, fontSize: 12, fontWeight: '700', letterSpacing: 0.6 }}>
              LECTURA DE HOY · DÍA {reading.dia} DE {reading.total}
            </Text>
            {reading.propio?.dia ? <Text style={[styles.reading, { color: colors.text }]}>{reading.propio.dia}</Text> : null}
            <Text style={reading.propio?.dia ? { color: colors.muted, marginTop: 2 } : [styles.reading, { color: colors.text }]}>
              {reading.nombre} {reading.capitulos.join('–')}
            </Text>
            <Button
              label={`Leer ${reading.nombre} ${firstChapter}`}
              onPress={() => navigate(() => router.push(chapterHref(reading.libro, firstChapter)), 'forward')}
              style={{ marginTop: 12 }}
            />
            {reading.propio && <PlanPropioDelGrupo propio={reading.propio} />}
          </>
        ) : reading?.estado === 'pronto' && group.plan.inicio ? (
          <Text style={[text.body, { color: colors.text }]}>
            El plan {reading.propio ? `«${reading.propio.titulo}» ` : ''}empieza el {longDate(group.plan.inicio)} con {reading.nombre}{' '}
            {reading.siguiente ?? 1}.
          </Text>
        ) : reading?.estado === 'terminado' ? (
          <>
            <Text style={[styles.reading, { color: colors.accent }]}>¡Terminaron {reading.nombre} juntos!</Text>
            <Text style={[text.body, { color: colors.text, marginTop: 6 }]}>
              {group.soyAdmin ? t('Elige el siguiente libro en «Editar».') : t('Quien administra el grupo puede elegir el siguiente libro.')}
            </Text>
          </>
        ) : (
          <Text style={[text.body, { color: colors.text }]}>{t('El grupo no tiene plan: cuenta cualquier capítulo que lean hoy.')}</Text>
        )}

        <View style={styles.members}>
          {group.miembros.map((m) => (
            <View key={m.id} style={styles.member}>
              <Avatar name={m.nombre} foto={m.foto} racha={m.racha} servicio={m.servicio} camino={m.camino} filled={m.leyoHoy} />
              <Text style={{ color: colors.muted, fontSize: 11, marginTop: 4 }} numberOfLines={1}>
                {m.soyYo ? t('Tú') : m.nombre.split(' ')[0]}
              </Text>
            </View>
          ))}
        </View>
        <Text style={{ color: colors.muted, fontSize: 13 }}>
          {readCount === 0
            ? t('Nadie ha leído todavía hoy.')
            : readCount === group.miembros.length
              ? t('Hoy leyeron todos.')
              : t('{readCount} de {length} ya leyeron hoy.', { readCount, length: group.miembros.length })}
        </Text>
        {reading?.estado === 'activo' && group.miembros.length > 1 && (
          <RecordarLectura grupo={group.id} faltan={group.miembros.length - readCount} style={{ marginTop: 8 }} />
        )}
      </Card>

      {/* La lectura en vivo de la reunión: entrar si ya empezó, o empezarla */}
      <EnVivoGrupo
        group={group.id}
        books={books}
        passage={reading?.estado === 'activo' && firstChapter ? { book: reading.libro, chapter: firstChapter } : undefined}
      />

      <Pressable
        accessibilityRole="button"
        onPress={() => navigate(() => router.push(`/reto/nuevo?grupo=${group.id}` as never), 'forward')}
        style={({ pressed }) => [styles.retoFila, { backgroundColor: colors.warmSoft }, pressed && { opacity: 0.85 }]}
      >
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }}>{t('Reto de preguntas para el grupo')}</Text>
          <Text style={{ color: colors.muted, fontSize: 13, marginTop: 2 }}>{t('Sobre un capítulo, para hacerlo en la semana. Sin puntajes.')}</Text>
        </View>
        <ChevronRightIcon color={colors.text} size={18} />
      </Pressable>

      {/* Meta compartida de la semana: compañía, no competencia */}
      <SectionTitle>{t('Semana en compañía')}</SectionTitle>
      <Meter value={group.semana.dias} max={group.semana.meta} colors={colors} />
      <Text style={[text.small, { color: colors.text, marginTop: 8 }]}>
        {weekDone
          ? t('¡Meta de la semana cumplida entre todos! {dias} días con la Palabra.', { dias: group.semana.dias })
          : t('Entre todos llevan {dias} de {meta} días de lectura esta semana (5 por persona).', { dias: group.semana.dias, meta: group.semana.meta })}
      </Text>

      <View style={[styles.tabs, { borderColor: colors.border }]}>
        {(
          [
            ['notas', t('Notas')],
            ['oracion', t('Oración')],
            ['reunion', t('Reunión')],
          ] as [Tab, string][]
        ).map(([key, label]) => (
          <Pressable
            key={key}
            onPress={() => setTab(key)}
            accessibilityRole="tab"
            aria-selected={tab === key}
            style={[styles.tab, tab === key && { borderBottomColor: colors.accent }]}
          >
            <Text style={{ color: tab === key ? colors.text : colors.muted, fontWeight: '700' }}>{label}</Text>
          </Pressable>
        ))}
      </View>
      <View style={{ paddingTop: 16 }}>
        {tab === 'notas' && (
          <Notes
            books={books}
            group={group.id}
            writeTo={[{ id: group.id, nombre: group.nombre }]}
            passage={reading?.estado === 'activo' && firstChapter ? { book: reading.libro, chapter: firstChapter } : undefined}
          />
        )}
        {tab === 'oracion' && <Prayer group={group.id} />}
        {tab === 'reunion' && <Guides group={group.id} admin={group.soyAdmin} />}
        {tab === 'reunion' && (
          <Meeting
            group={group.id}
            books={books}
            suggested={
              reading?.libro
                ? {
                    book: reading.libro,
                    chapters: reading.capitulos.length ? reading.capitulos : [reading.estado === 'terminado' ? reading.total : 1],
                  }
                : undefined
            }
          />
        )}
      </View>

      {!nuevo && (
        <View style={{ marginTop: 36 }}>
          <Invite name={group.nombre} code={group.codigo} lectura={group.lectura} inicio={group.plan.inicio} />
        </View>
      )}

      <SectionTitle>{t('Personas')}</SectionTitle>
      {group.miembros.map((m) => (
        <View key={m.id} style={[styles.personRow, { borderColor: colors.border }]}>
          <Pressable
            onPress={() => navigate(() => router.push(`/comunidades/persona/${m.id}`), 'forward')}
            accessibilityRole="link"
            accessibilityLabel={t('Ver el perfil de {nombre}', { nombre: m.nombre })}
            style={({ pressed }) => [styles.personLink, pressed && { opacity: 0.7 }]}
          >
            <Avatar name={m.nombre} foto={m.foto} racha={m.racha} servicio={m.servicio} camino={m.camino} size={32} />
            <Text style={{ color: colors.text, flex: 1 }}>
              {m.nombre}
              {m.soyYo ? ' (tú)' : ''}
              {m.rol === 'admin' ? <Text style={{ color: colors.muted }}> {t('· administra')}</Text> : null}
            </Text>
            {!group.soyAdmin || m.soyYo ? <ChevronRightIcon color={colors.muted} size={16} /> : null}
          </Pressable>
          {group.soyAdmin && !m.soyYo && (
            <>
              {m.rol !== 'admin' && (
                <Pressable onPress={() => makeAdmin(m)} hitSlop={8}>
                  <Text style={{ color: colors.accent, fontSize: 13 }}>{t('Hacer admin')}</Text>
                </Pressable>
              )}
              <Pressable onPress={() => leave(m)} hitSlop={8}>
                <Text style={{ color: colors.muted, fontSize: 13 }}>{t('Quitar')}</Text>
              </Pressable>
            </>
          )}
        </View>
      ))}
      {/* Avisos de este grupo: se pueden silenciar sin salir */}
      <Pressable
        onPress={() =>
          alertsAction.run(async () => {
            const avisos = await setGroupAlerts(group.id, group.avisos === false);
            setGroup({ ...group, avisos });
          })
        }
        disabled={alertsAction.busy}
        accessibilityRole="switch"
        aria-checked={group.avisos !== false}
        style={({ pressed }) => [styles.alerts, { backgroundColor: colors.surface, borderColor: colors.border }, pressed && { opacity: 0.8 }]}
      >
        <View style={[styles.alertsIcon, { backgroundColor: group.avisos === false ? colors.accentSoft : colors.warmSoft }]}>
          {group.avisos === false ? <BellOffIcon color={colors.muted} size={19} /> : <BellIcon color={colors.warm} size={19} />}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }}>
            {group.avisos === false ? 'Avisos silenciados' : 'Te avisamos de este grupo'}
          </Text>
          <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 18, marginTop: 2 }}>
            {group.avisos === false
              ? t('No te llegan sus notas, peticiones ni lo que empieza en vivo. Toca para volver a recibirlos.')
              : t('Notas, peticiones de oración, guías para la reunión y cuando algo empieza en vivo. Toca para silenciarlo.')}
          </Text>
        </View>
      </Pressable>
      <ErrorText>{alertsAction.error}</ErrorText>

      <View style={styles.footer}>
        {group.soyAdmin && <Button label={t('Cambiar el código de invitación')} kind="quiet" onPress={newCode} />}
        <Button label={t('Salir del grupo')} kind="quiet" onPress={() => leave()} />
      </View>
      {error && <Text style={{ color: '#B3412E' }}>{error}</Text>}
    </ScrollView>
  );
}

/** En un plan de la comunidad: la pregunta del día para conversar y el plan completo, con la reflexión de su autor. */
function PlanPropioDelGrupo({ propio }: { propio: NonNullable<NonNullable<Grupo['lectura']>['propio']> }) {
  const colors = useColors();
  return (
    <>
      {propio.pregunta ? (
        <View style={[styles.talk, { backgroundColor: colors.accentSoft }]}>
          <Text style={{ color: colors.accent, fontSize: 11, fontWeight: '800', letterSpacing: 0.8 }}>{t('PARA CONVERSAR')}</Text>
          <Text style={{ color: colors.text, fontFamily: serif, fontSize: 17, lineHeight: 25, marginTop: 4 }}>{propio.pregunta}</Text>
        </View>
      ) : null}
      <Pressable onPress={() => navigate(() => router.push((planJuntos(propio.codigo) ? `/planes/${planJuntos(propio.codigo)!.id}` : `/planes/c-${propio.codigo}`) as never), 'forward')} style={{ marginTop: 12 }} accessibilityRole="link">
        <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 14 }}>{planJuntos(propio.codigo) ? `Ver «${propio.titulo}»` : `Ver «${propio.titulo}» y la reflexión del día`}</Text>
      </Pressable>
    </>
  );
}

/** La lectura de hoy cuando el grupo sigue un reto de temporada: el título del día y la pregunta para conversar. */
function RetoReading({
  reading,
  reto,
  start,
  admin,
}: {
  reading: NonNullable<Grupo['lectura']>;
  reto: { def: NonNullable<ReturnType<typeof planById>>; tint: ReturnType<typeof seasonTint> };
  start: string | null;
  admin: boolean;
}) {
  const colors = useColors();
  const { def, tint } = reto;
  const i = reading.dia - 1;
  const open = (chapter: number) => navigate(() => router.push(chapterHref(reading.libro, chapter)), 'forward');
  // La Biblia en un año lleva varios capítulos por día y no tiene títulos: el título es el pasaje
  const kicker = (def.porDia ? tint.name : t('Reto de {name}', { name: tint.name })).toUpperCase();
  const caps = reading.capitulos;
  const pasaje = `${reading.nombre} ${caps[0]}${caps.length > 1 ? `–${caps[caps.length - 1]}` : ''}`;
  if (reading.estado === 'activo' && reading.capitulos[0]) {
    return (
      <>
        <Text style={[styles.kicker, { color: tint.accent }]}>
          {kicker} · DÍA {reading.dia} DE {reading.total}
        </Text>
        <Text style={[styles.reading, { color: colors.text }]}>{def.days?.[i] ?? pasaje}</Text>
        {def.days?.[i] ? <Text style={{ color: colors.muted, marginTop: 2 }}>{pasaje}</Text> : null}
        <Pressable
          onPress={() => open(reading.capitulos[0])}
          style={({ pressed }) => [styles.retoButton, { backgroundColor: tint.accent }, pressed && { opacity: 0.85 }]}
          accessibilityRole="button"
        >
          <Text style={{ color: tint.soft, fontWeight: '700', fontSize: 15 }}>Leer {pasaje}</Text>
        </Pressable>
        {def.questions?.[i] && (
          <View style={[styles.talk, { backgroundColor: tint.soft }]}>
            <Text style={{ color: tint.accent, fontSize: 11, fontWeight: '800', letterSpacing: 0.8 }}>{t('PARA CONVERSAR')}</Text>
            <Text style={{ color: colors.text, fontFamily: serif, fontSize: 17, lineHeight: 25, marginTop: 4 }}>{def.questions[i]}</Text>
          </View>
        )}
      </>
    );
  }
  if (reading.estado === 'pronto') {
    return (
      <>
        <Text style={[styles.kicker, { color: tint.accent }]}>{kicker}</Text>
        <Text style={[styles.reading, { color: colors.text }]}>{def.title}</Text>
        <Text style={[text.body, { color: colors.text, marginTop: 6 }]}>
          Empieza el {start ? longDate(start) : 'pronto'} con {reading.nombre} {reading.siguiente}. Mientras tanto cuenta cualquier capítulo que lean.
        </Text>
      </>
    );
  }
  if (reading.estado === 'descanso') {
    return (
      <>
        <Text style={[styles.kicker, { color: tint.accent }]}>{kicker} · DÍA DE DESCANSO</Text>
        <Text style={[styles.reading, { color: colors.text }]}>{t('Hoy no hay lectura nueva')}</Text>
        <Text style={[text.body, { color: colors.text, marginTop: 6 }]}>
          Es día para descansar o ponerse al día. {def.porDia ? 'El lunes' : 'Mañana'} siguen con {reading.nombre} {reading.siguiente}.
        </Text>
      </>
    );
  }
  return (
    <>
      <Text style={[styles.kicker, { color: tint.accent }]}>{kicker}</Text>
      <Text style={[styles.reading, { color: tint.accent }]}>{t('¡Terminaron el reto juntos!')}</Text>
      <Text style={[text.body, { color: colors.text, marginTop: 6 }]}>
        {admin ? t('Elijan el siguiente plan en «Editar».') : t('Quien administra el grupo puede elegir el siguiente plan.')}
      </Text>
    </>
  );
}

const styles = StyleSheet.create({
  cabecera: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  camara: {
    position: 'absolute',
    right: -6,
    bottom: -6,
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retoFila: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, padding: 14, marginTop: 14 },
  stripe: { position: 'absolute', top: 0, left: 0, right: 0, height: 4 },
  kicker: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6 },
  retoButton: { borderRadius: 24, paddingVertical: 12, alignItems: 'center', marginTop: 12 },
  talk: { borderRadius: 14, padding: 14, marginTop: 14 },
  page: { padding: 20, paddingBottom: 80, maxWidth: 640, width: '100%', alignSelf: 'center' },
  reading: { fontFamily: serif, fontSize: 24, fontWeight: '700', marginTop: 4 },
  members: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 18, marginBottom: 10 },
  member: { alignItems: 'center', width: 52 },
  tabs: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth, marginTop: 32 },
  tab: { paddingVertical: 10, marginRight: 24, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  personRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  personLink: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  alerts: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, padding: 14, marginTop: 24 },
  alertsIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  footer: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginTop: 20 },
});
