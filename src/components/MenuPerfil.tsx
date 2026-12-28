import { router } from 'expo-router';
import { Text, View } from 'react-native';

import ElegirTipo from '@/components/ElegirTipo';
import { Aparecer, FilaEnlace, MenuAnclado, Separador, espacio, tipo, type Caja } from '@/components/ds';
import { PersonIcon, SparkIcon } from '@/components/icons';
import { useAccount } from '@/lib/comunidad';
import { t } from '@/lib/i18n';
import { useColors, useSettings } from '@/lib/theme';
import { infoTipo, type TipoPersona } from '@/lib/tipoPersona';
import { tocar } from '@/lib/toques';
import { navigate } from '@/lib/transition';

/**
 * El menú de la foto en Hoy (Mike, 2026-12-28: «reubicar el selector como un chevron integrado con el avatar»): arriba
 * tu perfil y debajo cómo usas Zarza, para cambiarlo con un toque. Al elegir, la app se acomoda al instante y aquí
 * mismo se dice qué cambió.
 */
export default function MenuPerfil({ caja, onClose }: { caja: Caja | null; onClose: () => void }) {
  const colors = useColors();
  const { usuario } = useAccount();
  const { settings, update } = useSettings();
  const actual = settings.persona ?? 'todo';

  const ir = (href: string) => {
    onClose();
    navigate(() => router.push(href as never), 'forward');
  };
  const elegir = (p: TipoPersona) => {
    if (p === actual) return;
    update({ persona: p });
    tocar('persona', p);
  };

  return (
    <MenuAnclado caja={caja} onClose={onClose}>
      <View testID="menu-perfil">
        <FilaEnlace
          icono={PersonIcon}
          titulo={usuario ? usuario.nombre : t('Tu perfil')}
          detalle={usuario ? t('Ver tu perfil y tus ajustes') : t('Entra o crea tu cuenta')}
          onPress={() => {
            tocar('hoy', 'perfil');
            ir('/cuenta');
          }}
        />
        <Separador style={{ marginVertical: espacio.xs }} />
        <Text style={[tipo.sobretitulo, { color: colors.muted, paddingHorizontal: espacio.s, paddingBottom: espacio.xxs }]}>{t('Usas Zarza para')}</Text>
        <ElegirTipo valor={actual} onChange={elegir} forma="compacta" />
        <Aparecer key={actual} style={{ paddingHorizontal: espacio.s, paddingTop: espacio.xs }}>
          <Text style={[tipo.nota, { color: colors.muted }]} testID="menu-perfil-cambia">
            {t(infoTipo(actual).cambia)}
          </Text>
        </Aparecer>
        <Separador style={{ marginTop: espacio.s, marginBottom: espacio.xxs }} />
        <FilaEnlace icono={SparkIcon} titulo={t('Ver qué cambia en cada una')} onPress={() => ir('/para-ti')} />
      </View>
    </MenuAnclado>
  );
}
