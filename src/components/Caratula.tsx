import { useId } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

// Carátulas de la música de ambiente (Mike, 2026-12-18: «con carátulas y otras cosas»). Dibujadas aquí, sin imágenes:
// un degradado propio de cada pista y un motivo sencillo que dice cómo suena.

type Arte = { de: string; a: string; luz: string };

const ARTE: Record<string, Arte> = {
  quietud: { de: '#2C3E50', a: '#4C6A7A', luz: '#E2A868' },
  amanecer: { de: '#5A3A2E', a: '#D08A55', luz: '#FFE2B0' },
  noche: { de: '#0E1424', a: '#2A3354', luz: '#DCE3FF' },
  presencia: { de: '#2B2320', a: '#5C4632', luz: '#F2C47A' },
  piano: { de: '#1E1E1E', a: '#46423C', luz: '#ECEAE6' },
  cuerdas: { de: '#3A2238', a: '#8A5A6E', luz: '#F7D3C4' },
  lluvia: { de: '#1F2D33', a: '#4D6670', luz: '#BFD8E0' },
  guitarra: { de: '#3B2A1C', a: '#9A6B3F', luz: '#F4D3A0' },
  arpa: { de: '#26304A', a: '#7A86B0', luz: '#F4E7C2' },
  monte: { de: '#1C2A26', a: '#5E7D6E', luz: '#F2E1B8' },
  gracia: { de: '#2A1F2E', a: '#7A5A6A', luz: '#F6DDB6' },
  doxologia: { de: '#1E2630', a: '#5A6B7E', luz: '#F1E4C8' },
  penumbra: { de: '#161A22', a: '#3E4656', luz: '#D9C9A8' },
  orilla: { de: '#1D3440', a: '#6E9AA6', luz: '#F6E2BE' },
  rio: { de: '#14302C', a: '#4E8478', luz: '#D8F0E6' },
  viento: { de: '#2A3340', a: '#8494A8', luz: '#EEF2F6' },
  pajaros: { de: '#2E3A22', a: '#8DA05E', luz: '#FBEFC2' },
  rosa: { de: '#3A2630', a: '#9C7280', luz: '#F7DDE2' },
  marron: { de: '#24190F', a: '#6E5134', luz: '#E9CFA6' },
};

export const arteDe = (id: string): Arte => ARTE[id] ?? ARTE.quietud;

/** La carátula cuadrada de una pista, del tamaño que se pida (con esquinas redondeadas). */
export default function Caratula({ id, size, radius }: { id: string; size: number; radius?: number }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const a = arteDe(id);
  const r = radius ?? Math.round(size * 0.16);
  return (
    <View style={{ width: size, height: size, borderRadius: r, overflow: 'hidden' }}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <LinearGradient id={`f${uid}`} x1="0" y1="0" x2="0.4" y2="1">
            <Stop offset="0" stopColor={a.de} />
            <Stop offset="1" stopColor={a.a} />
          </LinearGradient>
          <RadialGradient id={`l${uid}`} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={a.luz} stopOpacity={0.85} />
            <Stop offset="1" stopColor={a.luz} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width="100" height="100" fill={`url(#f${uid})`} />
        <Motivo id={id} luz={a.luz} glow={`url(#l${uid})`} />
      </Svg>
    </View>
  );
}

function Motivo({ id, luz, glow }: { id: string; luz: string; glow: string }) {
  switch (id) {
    case 'amanecer':
      return (
        <G>
          <Circle cx="50" cy="72" r="34" fill={glow} />
          <Circle cx="50" cy="72" r="14" fill={luz} opacity={0.9} />
          <Rect x="0" y="72" width="100" height="28" fill="#000" opacity={0.25} />
        </G>
      );
    case 'noche':
      return (
        <G>
          <Circle cx="64" cy="36" r="13" fill={luz} opacity={0.9} />
          <Circle cx="70" cy="32" r="12" fill="#151B30" />
          {[
            [20, 22],
            [32, 48],
            [80, 64],
            [18, 70],
            [48, 18],
          ].map(([x, y], i) => (
            <Circle key={i} cx={x} cy={y} r={0.9} fill={luz} opacity={0.8} />
          ))}
        </G>
      );
    case 'presencia':
      return (
        <G>
          <Circle cx="50" cy="40" r="26" fill={glow} />
          <Path d="M50 26 C56 34 56 42 50 46 C44 42 44 34 50 26 Z" fill={luz} />
          <Rect x="45" y="48" width="10" height="30" rx="2" fill={luz} opacity={0.55} />
        </G>
      );
    case 'piano':
      return (
        <G>
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <Rect key={i} x={14 + i * 10.5} y="56" width="9.5" height="30" rx="1" fill={luz} opacity={0.85} />
          ))}
          {[0, 1, 3, 4, 5].map((i) => (
            <Rect key={i} x={21 + i * 10.5} y="56" width="6" height="18" rx="1" fill="#1E1E1E" />
          ))}
        </G>
      );
    case 'cuerdas':
      return (
        <G>
          {[0, 1, 2, 3].map((i) => (
            <Path
              key={i}
              d={`M8 ${40 + i * 8} C30 ${30 + i * 8} 70 ${50 + i * 8} 92 ${40 + i * 8}`}
              stroke={luz}
              strokeWidth={1.4}
              fill="none"
              opacity={0.85 - i * 0.15}
            />
          ))}
        </G>
      );
    case 'lluvia':
      return (
        <G>
          {Array.from({ length: 14 }, (_, i) => {
            const x = 8 + ((i * 37) % 86);
            const y = 10 + ((i * 23) % 60);
            return <Line key={i} x1={x} y1={y} x2={x - 3} y2={y + 12} stroke={luz} strokeWidth={1.2} strokeLinecap="round" opacity={0.7} />;
          })}
          <Path d="M10 84 L50 66 L90 84 Z" fill="#000" opacity={0.3} />
        </G>
      );
    case 'guitarra':
      return (
        <G>
          <Circle cx="50" cy="56" r="22" fill="none" stroke={luz} strokeWidth={1.4} opacity={0.6} />
          <Circle cx="50" cy="56" r="7" fill="#000" opacity={0.35} />
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Line key={i} x1={44 + i * 2.4} y1="8" x2={44 + i * 2.4} y2="92" stroke={luz} strokeWidth={0.7} opacity={0.85} />
          ))}
        </G>
      );
    case 'arpa':
      return (
        <G>
          <Path d="M24 86 L24 18 C46 16 70 30 80 58 L80 86 Z" fill="none" stroke={luz} strokeWidth={2} opacity={0.85} />
          {[0, 1, 2, 3, 4, 5, 6].map((i) => {
            const x = 30 + i * 7.5;
            const top = 20 + i * 4.2 + (i > 3 ? (i - 3) * 3 : 0);
            return <Line key={i} x1={x} y1={top} x2={x} y2="86" stroke={luz} strokeWidth={0.7} opacity={0.75} />;
          })}
        </G>
      );
    case 'monte':
      return (
        <G>
          <Circle cx="68" cy="34" r="22" fill={glow} />
          <Path d="M0 80 L30 46 L48 64 L66 38 L100 76 L100 100 L0 100 Z" fill="#0E1714" opacity={0.75} />
          <Path d="M0 90 L24 70 L46 84 L74 62 L100 86 L100 100 L0 100 Z" fill="#0A100E" opacity={0.85} />
        </G>
      );
    // Los himnos: un pentagrama con la luz detrás, y el motivo de cada uno.
    case 'gracia':
    case 'doxologia':
      return (
        <G>
          <Circle cx="50" cy={36} r={24} fill={glow} />
          {[0, 1, 2, 3, 4].map((i) => (
            <Line key={i} x1="10" y1={58 + i * 6} x2="90" y2={58 + i * 6} stroke={luz} strokeWidth={0.7} opacity={0.55} />
          ))}
          {(id === 'gracia' ? [70, 64, 58, 64, 61] : [64, 64, 67, 70, 73]).map((y, i) => (
            <G key={i}>
              <Circle cx={20 + i * 15} cy={y + 4} r={3.2} fill={luz} opacity={0.9} />
              <Line x1={23 + i * 15} y1={y + 4} x2={23 + i * 15} y2={y - 12} stroke={luz} strokeWidth={1} opacity={0.9} />
            </G>
          ))}
          {id === 'doxologia' && <Path d="M50 14 L50 34 M43 21 L57 21" stroke={luz} strokeWidth={1.6} strokeLinecap="round" opacity={0.85} />}
        </G>
      );
    // Las grabaciones libres y el ruido: un paisaje o una textura sencilla.
    case 'penumbra':
      return (
        <G>
          <Circle cx="50" cy="40" r="26" fill={glow} />
          <Path d="M22 90 L22 48 Q36 30 50 48 L50 90 M54 90 L54 56 Q66 42 78 56 L78 90" stroke={luz} strokeWidth={1.4} fill="none" opacity={0.6} />
          <Rect x="0" y="88" width="100" height="12" fill="#000" opacity={0.35} />
        </G>
      );
    case 'orilla':
      return (
        <G>
          <Circle cx="70" cy="34" r="20" fill={glow} />
          <Circle cx="70" cy="34" r="7" fill={luz} opacity={0.85} />
          <Path d="M0 64 Q25 58 50 64 T100 64 L100 100 L0 100 Z" fill="#0E1E26" opacity={0.55} />
          <Path d="M0 76 Q25 70 50 76 T100 76" stroke={luz} strokeWidth={0.9} fill="none" opacity={0.6} />
          <Path d="M0 86 Q25 80 50 86 T100 86" stroke={luz} strokeWidth={0.7} fill="none" opacity={0.4} />
        </G>
      );
    case 'rio':
      return (
        <G>
          <Circle cx="50" cy="26" r="22" fill={glow} />
          <Path d="M40 100 C40 78 62 70 56 52 C52 40 46 34 50 20" stroke={luz} strokeWidth={9} fill="none" opacity={0.25} strokeLinecap="round" />
          <Path d="M40 100 C40 78 62 70 56 52 C52 40 46 34 50 20" stroke={luz} strokeWidth={1.2} fill="none" opacity={0.8} strokeLinecap="round" />
          <Path d="M0 60 L18 40 L34 56 L0 90 Z M100 54 L80 38 L66 54 L100 92 Z" fill="#0B1A17" opacity={0.6} />
        </G>
      );
    case 'viento':
      return (
        <G>
          <Circle cx="66" cy="40" r="24" fill={glow} />
          {[34, 48, 62].map((y, i) => (
            <Path key={i} d={`M${12 + i * 6} ${y} H${66 - i * 4} a8 8 0 1 0 -8 -8`} stroke={luz} strokeWidth={1.3} fill="none" opacity={0.8 - i * 0.15} strokeLinecap="round" />
          ))}
        </G>
      );
    case 'pajaros':
      return (
        <G>
          <Circle cx="50" cy="70" r="30" fill={glow} />
          {[
            [30, 34, 1],
            [52, 26, 1.3],
            [70, 40, 0.9],
          ].map(([x, y, k], i) => (
            <Path key={i} d={`M${x - 7 * k} ${y} q${3.5 * k} ${-4 * k} ${7 * k} 0 q${3.5 * k} ${-4 * k} ${7 * k} 0`} stroke={luz} strokeWidth={1.3} fill="none" strokeLinecap="round" opacity={0.9} />
          ))}
          <Path d="M0 84 Q50 70 100 84 L100 100 L0 100 Z" fill="#141C0E" opacity={0.6} />
        </G>
      );
    case 'rosa':
    case 'marron':
      return (
        <G>
          <Circle cx="50" cy="50" r="34" fill={glow} />
          {Array.from({ length: 40 }, (_, i) => {
            const x = 8 + i * 2.15;
            const h = (id === 'rosa' ? 10 : 16) * (0.55 + 0.45 * Math.sin(i * 1.7) * Math.cos(i * 0.6));
            return <Line key={i} x1={x} y1={50 - h} x2={x} y2={50 + h} stroke={luz} strokeWidth={0.9} opacity={0.55} />;
          })}
        </G>
      );
    default:
      // Quietud: ondas suaves sobre una luz.
      return (
        <G>
          <Circle cx="50" cy="40" r="28" fill={glow} />
          {[0, 1, 2].map((i) => (
            <Path
              key={i}
              d={`M0 ${64 + i * 9} C20 ${58 + i * 9} 35 ${70 + i * 9} 50 ${64 + i * 9} C65 ${58 + i * 9} 80 ${70 + i * 9} 100 ${64 + i * 9}`}
              stroke={luz}
              strokeWidth={1.4}
              fill="none"
              opacity={0.8 - i * 0.2}
            />
          ))}
        </G>
      );
  }
}
