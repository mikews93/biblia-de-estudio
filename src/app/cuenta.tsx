import { Stack, router } from 'expo-router';
import { Children, isValidElement, ReactNode, useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import Appear from '@/components/Appear';
import { ProgresoCuenta } from '@/components/Sincronia';
import MisGrupos from '@/components/comunidad/MisGrupos';
import Welcome from '@/components/comunidad/Welcome';
import { confirm } from '@/components/comunidad/confirm';
import { Avatar, Button, Chips, ErrorText, Field, text, useAction } from '@/components/comunidad/ui';
import { ProviderLogo } from '@/components/comunidad/ProviderButtons';
import { BellIcon, CameraIcon, ChevronDownIcon, ChevronRightIcon, ChevronUpIcon, ChurchIcon, DocumentIcon, FlagIcon, FlameIcon, KeyIcon, LampIcon, LockIcon, PencilIcon, PeopleIcon, PinIcon } from '@/components/icons';
import { deleteAccount, protectAccount, signOut, updateUser, useAccount } from '@/lib/comunidad';
import { firstName, greeting } from '@/lib/daily';
import { useRacha } from '@/lib/racha';
import { ICONO_TIPO } from '@/components/ElegirTipo';
import { infoTipo } from '@/lib/tipoPersona';
import { MAX_APODO, MAX_BIO, MAX_PLACE, pickPhoto, removePhoto, saveProfile } from '@/lib/perfil';
import { desconectar, entrarCon, NOMBRE, Proveedor, proveedoresDisponibles, useViajePendiente } from '@/lib/proveedores';
import { useServicio } from '@/lib/servicioUso';
import { useCaminoPropio } from '@/lib/sellosBibliaAnio';
import { HAY_SOSTENER } from '@/lib/sostener';
import { ETAPAS, type Etapa } from '@/lib/circulo';
import { cambiarEtapa } from '@/lib/circuloApi';
import { Colors, isDark, serif, useColors, useSettings } from '@/lib/theme';
import { navigate } from '@/lib/transition';
import { compilacion, etiqueta } from '@/lib/version';

import { t } from '@/lib/i18n';
/** Tu perfil: la foto, cómo te ven los demás, las cuentas conectadas, cómo entrar y la sesión. */
export default function AccountScreen() {
  const colors = useColors();
  const { ready, usuario, iglesia: anfitriona, cuidador } = useAccount();
  const racha = useRacha();
  const { modo, persona = 'todo' } = useSettings().settings;
  const etapaAction = useAction();
  const servicio = useServicio();
  const camino = useCaminoPropio();
  const version = compilacion();
  const [name, setName] = useState('');
  const [bio, setBio] = useState('');
  const [church, setChurch] = useState('');
  const [city, setCity] = useState('');
  const [nick, setNick] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [saved, setSaved] = useState<string | null>(null);
  const [proveedores, setProveedores] = useState<Proveedor[]>([]);
  const [viaje, setViaje] = useState<Proveedor | null>(null);
  const profileAction = useAction();
  const photoAction = useAction();
  const extAction = useAction();
  const loginAction = useAction();
  const deleteAction = useAction();
  const [editando, setEditando] = useState(false);
  const [clave, setClave] = useState(false);
  const ancho = useWindowDimensions().width >= 1024;

  const flash = (msg: string) => {
    setSaved(msg);
    setTimeout(() => setSaved(null), 2500);
  };

  useEffect(() => {
    if (usuario) {
      setName(usuario.nombre);
      setBio(usuario.bio ?? '');
      setChurch(usuario.iglesia ?? '');
      setCity(usuario.ciudad ?? '');
      setNick(usuario.apodo ?? '');
      setEmail(usuario.correo ?? '');
    }
    // También cuando llegan del servidor datos más nuevos que los guardados en el dispositivo.
  }, [usuario?.id, usuario?.nombre, usuario?.bio, usuario?.iglesia, usuario?.ciudad, usuario?.apodo, usuario?.correo]);

  useEffect(() => {
    proveedoresDisponibles().then(setProveedores);
  }, []);
  // Si se fue al proveedor en esta misma pestaña, o el teléfono pausó la app, al volver se termina de conectar.
  useViajePendiente(extAction.run, () => flash(t('Cuenta conectada')));

  if (ready && !usuario) {
    return (
      <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.page}>
        <Stack.Screen options={{ title: t('Tu perfil') }} />
        <Welcome />
      </ScrollView>
    );
  }
  if (!usuario) {
    return (
      <View style={[styles.loading, { backgroundColor: colors.background }]}>
        <Stack.Screen options={{ title: t('Tu perfil') }} />
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  const dirty =
    name.trim() !== usuario.nombre ||
    bio.trim() !== (usuario.bio ?? '') ||
    church.trim() !== (usuario.iglesia ?? '') ||
    city.trim() !== (usuario.ciudad ?? '') ||
    nick.trim() !== (usuario.apodo ?? '');
  const hasPassword = usuario.conClave ?? Boolean(usuario.correo);
  const place = [usuario.iglesia, usuario.ciudad].filter(Boolean).join(' · ');

  const save = () =>
    profileAction
      .run(() => saveProfile({ nombre: name, bio, iglesia: church, ciudad: city, apodo: nick }))
      .then((ok) => {
        if (ok) {
          setEditando(false);
          flash(t('Perfil guardado'));
        }
      });

  const changeEtapa = (v: Etapa | 'nada') =>
    etapaAction
      .run(async () => {
        const r = await cambiarEtapa(v === 'nada' ? null : v);
        updateUser({ ...usuario, etapa: r.etapa });
      })
      .then((ok) => ok && flash(t('Etapa guardada')));

  const choosePhoto = () => photoAction.run(pickPhoto).then((ok) => ok && flash(t('Foto actualizada')));

  const dropPhoto = async () => {
    if (!(await confirm(t('¿Quitar tu foto?'), t('Se verán tus iniciales en su lugar.'), t('Quitar foto')))) return;
    photoAction.run(removePhoto);
  };

  const cuentas = usuario.cuentas ?? [];
  const conectada = (p: Proveedor) => cuentas.find((c) => c.proveedor === p);
  // Los que se pueden conectar aquí y los ya conectados (aunque en este dispositivo no se ofrezcan).
  const filas = [...proveedores, ...cuentas.map((c) => c.proveedor).filter((p) => !proveedores.includes(p))];

  const connect = (p: Proveedor) => {
    setViaje(p);
    extAction.run(async () => (await entrarCon(p, 'conectar')) && flash(t('{p} quedó conectado', { p: NOMBRE[p] }))).finally(() => setViaje(null));
  };

  const disconnect = async (p: Proveedor) => {
    const msg = t('Ya no podrás entrar con {p}. Tu foto y tu nombre se quedan como están.', { p: NOMBRE[p] });
    if (!(await confirm(`¿Desconectar ${NOMBRE[p]}?`, msg, t('Desconectar')))) return;
    setViaje(p);
    extAction.run(() => desconectar(p)).finally(() => setViaje(null));
  };

  const out = async () => {
    const msg = hasPassword
      ? t('Tu progreso queda guardado en tu cuenta. Podrás volver a entrar con tu correo y tu contraseña.')
      : cuentas.length
        ? t('Tu progreso queda guardado en tu cuenta. Podrás volver a entrar con {proveedor}.', { proveedor: NOMBRE[cuentas[0].proveedor] })
        : t('Tu cuenta no tiene correo: si sales, no podrás volver a entrar en ella.');
    if (!(await confirm(t('¿Cerrar sesión en este dispositivo?'), msg, t('Cerrar sesión')))) return;
    await signOut();
    navigate(() => router.replace('/comunidades'), 'back');
  };

  const remove = async () => {
    const ok = await confirm(
      t('¿Borrar tu cuenta?'),
      t('Se borran tu nombre, tu foto, el progreso guardado en la cuenta, tus notas, tus peticiones, tus publicaciones, tus comentarios y tus amistades, y sales de todos tus grupos. No se puede deshacer.'),
      t('Borrar cuenta'),
    );
    if (!ok) return;
    if (await deleteAction.run(deleteAccount)) navigate(() => router.replace('/comunidades'), 'back');
  };

  const go = (href: string) => navigate(() => router.push(href as never), 'forward');

  const pie = (
    <>
      <Appear delay={120}>
        <Lista colors={colors} titulo={t('Cómo entras')} testID="como-entras">
          {filas.map((p) => {
            const c = conectada(p);
            return (
              <View key={p} style={styles.fila}>
                <View style={[styles.serviceLogo, { backgroundColor: colors.background, borderColor: colors.border }]}>
                  <ProviderLogo proveedor={p} size={18} color={colors.text} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.filaTitulo, { color: colors.text }]}>{NOMBRE[p]}</Text>
                  <Text style={[styles.filaDetalle, { color: colors.muted }]} numberOfLines={1}>
                    {c ? (c.nombre ? t('Conectado como {nombre}', { nombre: c.nombre }) : t('Conectado')) : t('Sin conectar')}
                  </Text>
                </View>
                {c ? (
                  <Button label={t('Desconectar')} kind="quiet" onPress={() => disconnect(p)} busy={extAction.busy && viaje === p} style={styles.small} />
                ) : (
                  <Button
                    label={t('Conectar')}
                    kind="outline"
                    onPress={() => connect(p)}
                    busy={extAction.busy && viaje === p}
                    disabled={!proveedores.includes(p)}
                    style={styles.small}
                  />
                )}
              </View>
            );
          })}
          <View>
            <Pressable
              onPress={() => setClave(!clave)}
              accessibilityRole="button"
              aria-expanded={clave}
              accessibilityLabel={t('Correo y contraseña')}
              style={({ pressed }) => [styles.fila, pressed && styles.pressed]}
            >
              <View style={[styles.serviceLogo, { backgroundColor: colors.background, borderColor: colors.border }]}>
                <KeyIcon color={colors.text} size={18} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.filaTitulo, { color: colors.text }]}>{t('Correo y contraseña')}</Text>
                <Text style={[styles.filaDetalle, { color: colors.muted }]} numberOfLines={1}>
                  {hasPassword ? usuario.correo : usuario.correo ? t('{correo} · sin contraseña', { correo: usuario.correo }) : t('Para entrar desde otro dispositivo')}
                </Text>
              </View>
              {clave ? <ChevronUpIcon color={colors.muted} size={18} /> : <ChevronDownIcon color={colors.muted} size={18} />}
            </Pressable>
            {clave && (
              <View style={styles.desplegado}>
                <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 20 }}>
                  {hasPassword
                    ? t('Puedes cambiar el correo o la contraseña.')
                    : t('Elige una contraseña para abrir tu cuenta en otro teléfono o en el navegador.')}
                </Text>
                <Field label={t('Correo')} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
                <Field
                  label={hasPassword ? t('Contraseña nueva') : t('Contraseña')}
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                  autoComplete="new-password"
                  placeholder={t('Al menos 8 caracteres')}
                />
                <Button
                  label={t('Guardar correo y contraseña')}
                  kind="outline"
                  onPress={() =>
                    loginAction.run(() => protectAccount(email, password)).then((ok) => {
                      if (ok) {
                        setPassword('');
                        setClave(false);
                        flash(t('Listo: ya puedes entrar desde otro dispositivo'));
                      }
                    })
                  }
                  busy={loginAction.busy}
                  disabled={!email.trim() || password.length < 8}
                />
                <ErrorText>{loginAction.error}</ErrorText>
              </View>
            )}
          </View>
          <ErrorText>{extAction.error}</ErrorText>
        </Lista>
      </Appear>

      <Appear delay={160}>
        <Lista colors={colors} titulo={t('Tu Zarza')}>
          {modo === 'general' && (
            <Fila
              colors={colors}
              Icon={ICONO_TIPO[persona]}
              titulo={t('Zarza para ti')}
              detalle={persona === 'todo' ? t('Acomódala a cómo la usas: leer, estudiar, predicar o guiar') : t('Para {uso}', { uso: t(infoTipo(persona).corto) })}
              onPress={() => go('/para-ti')}
            />
          )}
          <Fila colors={colors} Icon={BellIcon} titulo={t('Notificaciones')} detalle={t('Recordatorio diario y avisos de tus amigos')} onPress={() => go('/notificaciones')} />
          <Fila
            colors={colors}
            Icon={ChurchIcon}
            titulo={anfitriona ? anfitriona.nombre : t('Iglesia anfitriona')}
            detalle={anfitriona ? t('Anfitriona · {lampara} preguntas al día', { lampara: anfitriona.lampara }) : t('Entra con el código de tu iglesia')}
            onPress={() => go('/iglesia')}
          />
          {modo !== 'jovenes' && (
            <Fila colors={colors} Icon={PeopleIcon} titulo={t('Círculo de solteros')} detalle={t('Solteros de tu iglesia, con la Palabra')} onPress={() => go('/circulo')} />
          )}
          {cuidador && <Fila colors={colors} Icon={FlagIcon} titulo={t('Cuidar Zarza')} detalle={t('Avisos, preguntas e iglesias')} onPress={() => go('/cuidar')} />}
          {HAY_SOSTENER && (
            <Fila
              colors={colors}
              Icon={LampIcon}
              titulo={t('Sostén Zarza')}
              detalle={t('Mantén la app gratis para otros')}
              onPress={() => go('/sostener')}
            />
          )}
        </Lista>
      </Appear>

      <Appear delay={200}>
        <Lista colors={colors}>
          <Fila colors={colors} Icon={LockIcon} titulo={t('Privacidad')} detalle={t('Qué guardamos y cómo borrarlo')} onPress={() => go('/privacidad')} quieta />
          <Fila colors={colors} Icon={DocumentIcon} titulo={t('Términos')} detalle={t('Las reglas, en palabras sencillas')} onPress={() => go('/terminos')} quieta />
          <Fila colors={colors} Icon={FlameIcon} titulo={t('Acerca de Zarza')} detalle={t('Versión {etiqueta} · reportar un fallo', { etiqueta: etiqueta(version) })} onPress={() => go('/acerca')} quieta />
        </Lista>
      </Appear>

      <View style={styles.session}>
        <Button label={t('Cerrar sesión')} kind="quiet" onPress={out} />
        <Button label={t('Borrar mi cuenta')} kind="quiet" onPress={remove} busy={deleteAction.busy} />
      </View>
      <ErrorText>{deleteAction.error}</ErrorText>
    </>
  );

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={[styles.page, ancho && styles.pageAncho]} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: t('Tu perfil') }} />

      <View style={ancho ? styles.columnas : styles.pila}>
        <View style={ancho ? styles.izquierda : styles.pila}>
          <Appear>
            <View style={[styles.hero, shadow(colors), { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <View style={[styles.cover, { backgroundColor: colors.accentSoft }]} />
              <View style={styles.photoWrap}>
                <Pressable
                  onPress={choosePhoto}
                  disabled={photoAction.busy}
                  accessibilityRole="button"
                  accessibilityLabel={usuario.foto ? t('Cambiar la foto') : t('Poner una foto')}
                  style={[styles.photo, { borderColor: colors.surface, backgroundColor: colors.surface }]}
                >
                  <Avatar name={usuario.nombre} foto={usuario.foto} racha={racha.actual} servicio={servicio.total} camino={camino} size={104} filled />
                  {photoAction.busy && (
                    <View style={[styles.photoBusy, { backgroundColor: 'rgba(0,0,0,0.35)' }]}>
                      <ActivityIndicator color="#fff" />
                    </View>
                  )}
                  <View style={[styles.camera, { backgroundColor: colors.accent, borderColor: colors.surface }]}>
                    <CameraIcon color={colors.surface} size={17} />
                  </View>
                </Pressable>
              </View>
              <Text style={[styles.name, { color: colors.text }]}>{usuario.nombre}</Text>
              {place ? <Text style={[styles.place, { color: colors.muted }]}>{place}</Text> : null}
              {usuario.bio ? <Text style={[styles.bio, { color: colors.text }]}>{usuario.bio}</Text> : null}
              <View style={styles.heroBotones}>
                <Pressable
                  onPress={() => setEditando(!editando)}
                  accessibilityRole="button"
                  aria-expanded={editando}
                  style={({ pressed }) => [styles.pildora, { backgroundColor: editando ? colors.accentSoft : colors.text }, pressed && styles.pressed]}
                >
                  <PencilIcon color={editando ? colors.text : colors.background} size={15} />
                  <Text style={[styles.pildoraTexto, { color: editando ? colors.text : colors.background }]}>{t('Editar perfil')}</Text>
                </Pressable>
                <Pressable
                  onPress={() => go(`/comunidades/persona/${usuario.id}`)}
                  accessibilityRole="link"
                  style={({ pressed }) => [styles.pildora, { borderWidth: 1, borderColor: colors.border }, pressed && styles.pressed]}
                >
                  <Text style={[styles.pildoraTexto, { color: colors.text }]}>{t('Ver cómo te ven')}</Text>
                </Pressable>
              </View>
              <ErrorText>{photoAction.error}</ErrorText>
              <View style={[styles.heroProgreso, { borderTopColor: colors.border }]}>
                <ProgresoCuenta compacto />
              </View>
            </View>
          </Appear>

          {editando && (
            <View style={[styles.card, shadow(colors), { backgroundColor: colors.surface, borderColor: colors.border }]} testID="editar-perfil">
              <View style={styles.cardHead}>
                <Text style={[styles.cardTitle, { color: colors.text, flex: 1 }]}>{t('Editar perfil')}</Text>
                <View style={styles.fotoLinks}>
                  <Pressable onPress={choosePhoto} hitSlop={6} accessibilityRole="button">
                    <Text style={[styles.link, { color: colors.accent }]}>{usuario.foto ? 'Cambiar foto' : 'Poner foto'}</Text>
                  </Pressable>
                  {usuario.foto ? (
                    <>
                      <Text style={{ color: colors.border }}>·</Text>
                      <Pressable onPress={dropPhoto} hitSlop={6} accessibilityRole="button">
                        <Text style={[styles.link, { color: colors.muted }]}>{t('Quitar')}</Text>
                      </Pressable>
                    </>
                  ) : null}
                </View>
              </View>
              <Text style={[text.body, { color: colors.muted, marginTop: -6 }]}>{t('Lo ven tus amigos, tus grupos y la comunidad.')}</Text>
              <Field label={t('Tu nombre')} value={name} onChangeText={setName} maxLength={40} autoComplete="name" />
              <View>
                <Field
                  label={t('Cómo te saludamos')}
                  value={nick}
                  onChangeText={setNick}
                  maxLength={MAX_APODO}
                  autoComplete="nickname"
                  placeholder={firstName(name) || t('Tu apodo')}
                />
                <Text style={[styles.counter, styles.preview, { color: colors.muted }]}>
                  En Hoy: «{greeting()}, {nick.trim() || firstName(name) || 'amigo'}»
                </Text>
              </View>
              <View>
                <Field
                  label={t('Unas líneas sobre ti')}
                  value={bio}
                  onChangeText={setBio}
                  maxLength={MAX_BIO}
                  multiline
                  placeholder={t('Por ejemplo: aprendiendo a leer la Biblia con mi familia')}
                />
                <Text style={[styles.counter, { color: bio.length > MAX_BIO - 20 ? colors.accent : colors.muted }]}>
                  {bio.length}/{MAX_BIO}
                </Text>
              </View>
              <View style={styles.pair}>
                <View style={styles.pairItem}>
                  <IconLabel colors={colors} Icon={ChurchIcon} label={t('Tu iglesia')} />
                  <Field value={church} onChangeText={setChurch} maxLength={MAX_PLACE} placeholder={t('Opcional')} />
                </View>
                <View style={styles.pairItem}>
                  <IconLabel colors={colors} Icon={PinIcon} label={t('Tu ciudad')} />
                  <Field value={city} onChangeText={setCity} maxLength={MAX_PLACE} placeholder={t('Opcional')} autoComplete="address-line2" />
                </View>
              </View>
              {modo !== 'jovenes' && (
                <View style={{ gap: 8 }}>
                  <Text style={[styles.label, { color: colors.muted }]}>{t('Tu etapa')}</Text>
                  <Chips options={ETAPAS_PERFIL} value={usuario.etapa ?? 'nada'} onChange={changeEtapa} />
                  <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 18 }}>{t('Solo la ven las personas de tu círculo de solteros, si entras a uno.')}</Text>
                  <ErrorText>{etapaAction.error}</ErrorText>
                </View>
              )}
              <View style={styles.editarBotones}>
                <Button label={t('Listo')} kind="quiet" onPress={() => setEditando(false)} />
                <Button label={t('Guardar cambios')} onPress={save} busy={profileAction.busy} disabled={!dirty || !name.trim()} style={{ flexGrow: 1 }} />
              </View>
              <ErrorText>{profileAction.error}</ErrorText>
            </View>
          )}

          <Appear delay={60}>
            <MisGrupos compacto />
          </Appear>

        </View>
        {ancho ? <View style={styles.derecha}>{pie}</View> : pie}
      </View>

      {saved && (
        <View pointerEvents="none" style={styles.toastWrap}>
          <View style={[styles.toast, { backgroundColor: colors.text }]} accessibilityLiveRegion="polite">
            <Text style={{ color: colors.background, fontWeight: '700' }}>{saved}</Text>
          </View>
        </View>
      )}
    </ScrollView>
  );
}

/** Una tarjeta con filas separadas por una línea fina, con un título pequeño encima (opcional). */
function Lista({ colors, titulo, testID, children }: { colors: Colors; titulo?: string; testID?: string; children: ReactNode }) {
  const hijos = Children.toArray(children).filter(isValidElement);
  return (
    <View style={{ gap: 8 }} testID={testID}>
      {titulo && <Text style={[styles.label, { color: colors.muted, paddingHorizontal: 6 }]}>{titulo}</Text>}
      <View style={[styles.lista, shadow(colors), { backgroundColor: colors.surface, borderColor: colors.border }]}>
        {hijos.map((h, i) => (
          <View key={h.key ?? i} style={i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }}>
            {h}
          </View>
        ))}
      </View>
    </View>
  );
}

function Fila({
  colors,
  Icon,
  titulo,
  detalle,
  onPress,
  quieta,
}: {
  colors: Colors;
  Icon: (p: { color: string; size?: number }) => ReactNode;
  titulo: string;
  detalle: string;
  onPress: () => void;
  /** Las de información: el ícono sin fondo de color. */
  quieta?: boolean;
}) {
  return (
    <Pressable onPress={onPress} accessibilityRole="link" accessibilityLabel={titulo} style={({ pressed }) => [styles.fila, pressed && styles.pressed]}>
      <View style={[styles.rowIcon, { backgroundColor: quieta ? colors.background : colors.accentSoft }]}>
        <Icon color={quieta ? colors.muted : colors.accent} size={18} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[styles.filaTitulo, { color: colors.text }]}>{titulo}</Text>
        <Text style={[styles.filaDetalle, { color: colors.muted }]} numberOfLines={1}>
          {detalle}
        </Text>
      </View>
      <ChevronRightIcon color={colors.muted} size={18} />
    </Pressable>
  );
}

function IconLabel({ colors, Icon, label }: { colors: Colors; Icon: (p: { color: string; size?: number }) => ReactNode; label: string }) {
  return (
    <View style={styles.iconLabel}>
      <Icon color={colors.muted} size={15} />
      <Text style={[styles.label, { color: colors.muted }]}>{label}</Text>
    </View>
  );
}

const ETAPAS_PERFIL: { value: Etapa | 'nada'; label: string }[] = [
  ...ETAPAS.map((e) => ({ value: e.value, label: e.label })),
  { value: 'nada', label: 'Prefiero no decir' },
];

const shadow = (colors: Colors) =>
  isDark(colors) ? null : { boxShadow: '0 1px 2px rgba(60, 40, 20, 0.06), 0 8px 24px rgba(60, 40, 20, 0.06)' };

const styles = StyleSheet.create({
  page: { padding: 16, paddingBottom: 64, maxWidth: 600, width: '100%', alignSelf: 'center', gap: 16 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  hero: { borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden', alignItems: 'center', paddingBottom: 16 },
  cover: { alignSelf: 'stretch', height: 84 },
  photoWrap: { marginTop: -56 },
  photo: { borderRadius: 60, borderWidth: 4 },
  photoBusy: { ...StyleSheet.absoluteFill, borderRadius: 52, alignItems: 'center', justifyContent: 'center' },
  camera: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { fontFamily: serif, fontSize: 26, fontWeight: '700', marginTop: 12, paddingHorizontal: 20, textAlign: 'center' },
  place: { fontSize: 14, marginTop: 4, paddingHorizontal: 20, textAlign: 'center' },
  bio: {
    fontFamily: serif,
    fontStyle: 'italic',
    fontSize: 16,
    lineHeight: 23,
    marginTop: 10,
    paddingHorizontal: 28,
    textAlign: 'center',
    maxWidth: 440,
  },
  heroBotones: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 16, paddingHorizontal: 16 },
  pildora: { flexDirection: 'row', alignItems: 'center', gap: 7, borderRadius: 999, paddingHorizontal: 16, minHeight: 40 },
  pildoraTexto: { fontWeight: '700', fontSize: 14 },
  heroProgreso: { alignSelf: 'stretch', borderTopWidth: StyleSheet.hairlineWidth, marginTop: 18, paddingTop: 14, paddingHorizontal: 18 },
  fotoLinks: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  editarBotones: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  pageAncho: { maxWidth: 1040 },
  pila: { gap: 16 },
  columnas: { flexDirection: 'row', alignItems: 'flex-start', gap: 20 },
  izquierda: { flex: 1.1, gap: 16 },
  derecha: { flex: 1, gap: 16 },
  lista: { borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12, minHeight: 60 },
  filaTitulo: { fontWeight: '700', fontSize: 15 },
  filaDetalle: { fontSize: 13, marginTop: 2 },
  desplegado: { paddingHorizontal: 14, paddingBottom: 16, gap: 12 },
  pressed: { opacity: 0.75 },
  link: { fontWeight: '700', fontSize: 14 },
  card: { borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, padding: 18, gap: 14 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardTitle: { fontFamily: serif, fontSize: 19, fontWeight: '700' },
  counter: { fontSize: 12, textAlign: 'right', marginTop: 4 },
  preview: { textAlign: 'left' },
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  pairItem: { flexGrow: 1, flexBasis: 200 },
  iconLabel: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 6 },
  label: { fontSize: 12, fontWeight: '700', letterSpacing: 0.5, textTransform: 'uppercase' },
  services: { borderTopWidth: StyleSheet.hairlineWidth, marginTop: -4 },
  service: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  serviceLogo: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  small: { paddingVertical: 8, paddingHorizontal: 16, minHeight: 38 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, padding: 14 },
  rowIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  session: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4 },
  toastWrap: {
    position: Platform.OS === 'web' ? ('fixed' as 'absolute') : 'absolute',
    left: 0,
    right: 0,
    bottom: 28,
    alignItems: 'center',
  },
  toast: { borderRadius: 22, paddingHorizontal: 18, paddingVertical: 11 },
});
