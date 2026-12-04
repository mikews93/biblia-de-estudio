// Íconos del reproductor (base común en iconLine.tsx).
import Svg, { Path, Text as SvgText } from 'react-native-svg';

import { Line, STROKE, type IconProps as Props } from './iconLine';

/** El triángulo tiene su centro de gravedad en el centro de la caja: así se ve centrado en un botón redondo. */
export const PlayIcon = ({ size = 22, color }: Props) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path d="M8 5.2v13.6c0 .8.9 1.3 1.6.9l10.6-6.8c.6-.4.6-1.4 0-1.8L9.6 4.3C8.9 3.9 8 4.4 8 5.2z" fill={color} />
  </Svg>
);

export const PauseIcon = ({ size = 22, color }: Props) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path d="M7 4.5h3.2v15H7zM13.8 4.5H17v15h-3.2z" fill={color} />
  </Svg>
);

/** Flecha en círculo hacia atrás (atrás 10 s o la intervención anterior). */
export const BackIcon = (p: Props) => (
  <Line {...p}>
    <Path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3" />
    <Path d="M4.5 3.8v3.4h3.4" />
  </Line>
);

export const ForwardIcon = (p: Props) => (
  <Line {...p}>
    <Path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" />
    <Path d="M19.5 3.8v3.4h-3.4" />
  </Line>
);

/**
 * Atrás o adelante unos segundos: la flecha en círculo con el número dentro, dibujado en el mismo SVG para que
 * quede centrado en cualquier tamaño y tipo de letra.
 */
const Skip = ({ size = 26, color, seconds, forward }: Props & { seconds: number; forward?: boolean }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      d={forward ? 'M19.4 9.2A8 8 0 1 1 15.6 4.8' : 'M4.6 9.2A8 8 0 1 0 8.4 4.8'}
      stroke={color}
      strokeWidth={STROKE}
      strokeLinecap="round"
    />
    <Path d={forward ? 'M15.4 2.2l.6 3.1-3.1.8' : 'M8.6 2.2 8 5.3l3.1.8'} stroke={color} strokeWidth={STROKE} strokeLinecap="round" strokeLinejoin="round" />
    <SvgText x={12} y={15.6} fill={color} fontSize={8} fontWeight="700" textAnchor="middle">
      {seconds}
    </SvgText>
  </Svg>
);

export const SkipBackIcon = (p: Props & { seconds?: number }) => <Skip {...p} seconds={p.seconds ?? 10} />;
export const SkipForwardIcon = (p: Props & { seconds?: number }) => <Skip {...p} seconds={p.seconds ?? 10} forward />;

/** Al capítulo anterior o al siguiente: la barra y el triángulo de «pista» de cualquier reproductor. */
export const PrevChapterIcon = (p: Props) => (
  <Line {...p}>
    <Path d="M6 5.5v13" />
    <Path d="M18 6.2v11.6c0 .5-.6.8-1 .5l-8.2-5.8a.6.6 0 0 1 0-1L17 5.7c.4-.3 1 0 1 .5z" />
  </Line>
);

export const NextChapterIcon = (p: Props) => (
  <Line {...p}>
    <Path d="M18 5.5v13" />
    <Path d="M6 6.2v11.6c0 .5.6.8 1 .5l8.2-5.8a.6.6 0 0 0 0-1L7 5.7c-.4-.3-1 0-1 .5z" />
  </Line>
);

export const CloseIcon = (p: Props) => (
  <Line {...p}>
    <Path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
  </Line>
);

/** Auriculares: la lectura del capítulo. */
export const ListenIcon = (p: Props) => (
  <Line {...p}>
    <Path d="M4.5 15v-3a7.5 7.5 0 0 1 15 0v3" />
    <Path d="M4.5 14.5h2.2c.6 0 1 .4 1 1v3c0 .6-.4 1-1 1H5.5a1 1 0 0 1-1-1zM19.5 14.5h-2.2c-.6 0-1 .4-1 1v3c0 .6.4 1 1 1h1.2a1 1 0 0 0 1-1z" />
  </Line>
);

/** Ondas de sonido sobre una escena: el audio dramatizado, con voces, efectos y música. */
export const DramaIcon = (p: Props) => (
  <Line {...p}>
    <Path d="M3.5 12h1.5M7.5 8.5v7M11 5.5v13M14.5 8v8M18 10.5v3M20.5 12h0" />
  </Line>
);

/** La escucha completa: ondas del capítulo que siguen en un globo de diálogo (la conversación). */
export const CompletaIcon = (p: Props) => (
  <Line {...p}>
    <Path d="M2.5 12h1M5.5 9v6M8.5 6.5v11M11.5 9.5v5" />
    <Path d="M15.5 7.5h4.5a1.5 1.5 0 0 1 1.5 1.5v4.5a1.5 1.5 0 0 1-1.5 1.5h-1V18l-3-3h-.5A1.5 1.5 0 0 1 14 13.5V9a1.5 1.5 0 0 1 1.5-1.5z" />
  </Line>
);

/** Dos globos de diálogo: el pódcast de Ana y Tomás. */
export const TalkIcon = (p: Props) => (
  <Line {...p}>
    <Path d="M4 5.5h10a1.5 1.5 0 0 1 1.5 1.5v5a1.5 1.5 0 0 1-1.5 1.5H9l-3.5 3v-3H4A1.5 1.5 0 0 1 2.5 12V7A1.5 1.5 0 0 1 4 5.5z" />
    <Path d="M18 9h1.5A1.5 1.5 0 0 1 21 10.5v5a1.5 1.5 0 0 1-1.5 1.5H19v3l-3.5-3H12" />
  </Line>
);

/** La lectura en la lengua original: la letra (α o א) con dos ondas de sonido. */
export const OriginalIcon = ({ size = 22, color, letter = 'α' }: Props & { letter?: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <SvgText x={8.5} y={letter === 'α' ? 16.5 : 17} fill={color} fontSize={letter === 'α' ? 15 : 14} fontWeight="600" textAnchor="middle">
      {letter}
    </SvgText>
    <Path d="M16 9.2a4 4 0 0 1 0 5.6M19 6.6a7.6 7.6 0 0 1 0 10.8" fill="none" stroke={color} strokeWidth={STROKE} strokeLinecap="round" />
  </Svg>
);

/** Auricular de teléfono con ondas: otra app (una llamada) tiene el sonido. */
export const CallIcon = (p: Props) => (
  <Line {...p}>
    <Path d="M5.2 4.5h3l1.4 3.6-1.9 1.2a10.5 10.5 0 0 0 4.9 4.9l1.2-1.9 3.6 1.4v3c0 .9-.7 1.6-1.6 1.6C9.9 18.3 3.6 12 3.6 6.1c0-.9.7-1.6 1.6-1.6z" />
    <Path d="M15 4.2a5.5 5.5 0 0 1 4.8 4.8M14.6 7.4a2.6 2.6 0 0 1 2 2" />
  </Line>
);
