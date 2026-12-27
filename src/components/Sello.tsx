// El sello de «Mis sellos»: un medallón de borde festoneado, como un sello de lacre, con su dibujo de línea en el
// centro. Ganado se ve en el tono cálido (el ámbar solo en lo que se destaca); por ganar, en línea punteada con un
// arco que muestra cuánto falta.
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

import { STROKE } from './iconLine';
import type { Dibujo } from '@/lib/sellos';
import type { Colors } from '@/lib/theme';

/** Borde festoneado de 30 ondas alrededor de (50, 50). */
const FESTON = (() => {
  const n = 30;
  const R = 48;
  const r = 44.5;
  let d = '';
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    const m = ((i - 0.5) / n) * Math.PI * 2 - Math.PI / 2;
    const x = 50 + r * Math.cos(a);
    const y = 50 + r * Math.sin(a);
    if (i === 0) d += `M${x.toFixed(2)} ${y.toFixed(2)}`;
    else d += `Q${(50 + R * 1.06 * Math.cos(m)).toFixed(2)} ${(50 + R * 1.06 * Math.sin(m)).toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)}`;
  }
  return d + 'Z';
})();

type Props = {
  dibujo: Dibujo;
  colors: Colors;
  size?: number;
  ganado: boolean;
  /** 0 a 1: lo que lleva de un sello por ganar. */
  parte?: number;
};

export default function Sello({ dibujo, colors, size = 84, ganado, parte = 0 }: Props) {
  const tinta = ganado ? colors.warm : colors.muted;
  const arco = 2 * Math.PI * 40;
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {ganado ? (
        <>
          <Path d={FESTON} fill={colors.warmSoft} stroke={colors.warm} strokeWidth={1.6} strokeLinejoin="round" />
          <Circle cx={50} cy={50} r={37} fill="none" stroke={colors.warm} strokeWidth={1.2} strokeDasharray="1.5 3.2" strokeLinecap="round" />
        </>
      ) : (
        <>
          <Circle cx={50} cy={50} r={45} fill={colors.surface} stroke={colors.border} strokeWidth={1.4} strokeDasharray="3 4" />
          <Circle cx={50} cy={50} r={40} fill="none" stroke={colors.accentSoft} strokeWidth={3.5} />
          {parte > 0 && (
            <Circle
              cx={50}
              cy={50}
              r={40}
              fill="none"
              stroke={colors.accent}
              strokeWidth={3.5}
              strokeLinecap="round"
              strokeDasharray={`${Math.max(2, arco * parte)} ${arco}`}
              transform="rotate(-90 50 50)"
            />
          )}
        </>
      )}
      <G
        transform="translate(26 26) scale(2)"
        fill="none"
        stroke={tinta}
        strokeWidth={STROKE * (ganado ? 0.95 : 0.85)}
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity={ganado ? 1 : 0.55}
      >
        <SelloIcono dibujo={dibujo} color={tinta} />
      </G>
    </Svg>
  );
}

/** Los dibujos de los sellos, en la caja de 24 × 24 de los íconos de la app. */
export function SelloIcono({ dibujo, color }: { dibujo: Dibujo; color: string }) {
  switch (dibujo) {
    case 'tesoro': // cofre abierto con un brillo
      return (
        <>
          <Path d="M4 11h16v7.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5z" />
          <Path d="M4 11l1.5-4h13L20 11" />
          <Path d="M10.5 11v3h3v-3" />
          <Path d="M12 2.5v2M8.5 3.5l1 1.5M15.5 3.5l-1 1.5" />
        </>
      );
    case 'pico': // lingote con destellos: más que el oro
      return (
        <>
          <Path d="M5 18.5l2.5-6h9l2.5 6z" />
          <Path d="M9 12.5l1.5-4h3l1.5 4" />
          <Path d="M18.5 4.5v3M17 6h3M5.5 6.5v2M4.5 7.5h2" />
        </>
      );
    case 'pergamino':
      return (
        <>
          <Path d="M7 4.5h10.5a2 2 0 0 1 2 2 2 2 0 0 1-2 2H16" />
          <Path d="M7 4.5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V8.5" />
          <Path d="M7 4.5a2 2 0 0 1 2 2v13" />
          <Path d="M11.5 11.5h3.5M11.5 14.5h3.5" />
        </>
      );
    case 'libro': // libro abierto con una llama: palabra viva
      return (
        <>
          <Path d="M12 9.5c-2-1.5-5-2-8-1.5v10c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V8c-3-.5-6 0-8 1.5z" />
          <Path d="M12 9.5v10" />
          <Path d="M12 6.5c-1-1-1-2.5 0-4 1 1.5 1 3 0 4z" fill={color} />
        </>
      );
    case 'oido': // ondas que llegan a un oído
      return (
        <>
          <Path d="M9 19c1.5 1 3.5.5 4-1.5.4-1.6 1.6-2.4 2.4-3.5A5.5 5.5 0 1 0 6 10.5" />
          <Path d="M9.5 10.5a2 2 0 0 1 4 0c0 1.2-1 1.6-1.5 2.4" />
          <Path d="M18.5 4.5a8 8 0 0 1 1.5 4.5M20.5 2.5a11 11 0 0 1 2 6.5" />
        </>
      );
    case 'peregrino': // bastón y camino hacia el horizonte
      return (
        <>
          <Path d="M3.5 20.5c4-1 6-4 8.5-8.5" />
          <Path d="M20.5 20.5c-4-1-6-4-8.5-8.5" />
          <Path d="M9 9.5h6" />
          <Circle cx={12} cy={5.5} r={2.2} />
        </>
      );
    case 'camino': // camino que sube entre montes hacia el corazón
      return (
        <>
          <Path d="M2.5 18l5-7 3.5 4.5 3-3.5 7.5 6" />
          <Path d="M12 9c-1.7-1.6-3.5-2.8-3.5-4.4a1.8 1.8 0 0 1 3.5-.6 1.8 1.8 0 0 1 3.5.6C15.5 6.2 13.7 7.4 12 9z" />
        </>
      );
    case 'pisadas':
      return (
        <>
          <Path d="M7.5 20.5c-1.7 0-2.5-1.5-2.5-3.5s.9-4.5 2.5-4.5S10 15 10 17s-.8 3.5-2.5 3.5z" />
          <Path d="M16.5 11.5C14.8 11.5 14 10 14 8s.9-4.5 2.5-4.5S19 6 19 8s-.8 3.5-2.5 3.5z" />
          <Path d="M5.5 10.5v.01M8 9.5v.01M14.5 1.8v.01" />
        </>
      );
    case 'testigos': // tres cabezas en una nube
      return (
        <>
          <Path d="M6.5 13.5a3.5 3.5 0 0 1 0-7 4.5 4.5 0 0 1 8.5-1.5 3.8 3.8 0 0 1 2.5 7.2" />
          <Circle cx={8} cy={14.5} r={1.6} />
          <Circle cx={12} cy={13.5} r={1.6} />
          <Circle cx={16} cy={14.5} r={1.6} />
          <Path d="M5 20.5c.5-2 1.6-3 3-3s2.5 1 3 3M9 19.5c.6-2 1.7-3 3-3s2.4 1 3 3M13 20.5c.5-2 1.6-3 3-3s2.5 1 3 3" />
        </>
      );
    case 'familia': // casa con tres personas
      return (
        <>
          <Path d="M3.5 11L12 4l8.5 7" />
          <Path d="M5.5 9.5v10h13v-10" />
          <Circle cx={9.5} cy={12.5} r={1.4} />
          <Circle cx={14.5} cy={12.5} r={1.4} />
          <Path d="M7.5 19.5c0-2 1-3.5 2-3.5s2 1.5 2 3.5M12.5 19.5c0-2 1-3.5 2-3.5s2 1.5 2 3.5" />
        </>
      );
    case 'hilo': // un hilo que une promesa y cumplimiento
      return (
        <>
          <Path d="M4 17c2-8 4-11 8-11s6 3 8 11" />
          <Path d="M8 17c1-4 2-6 4-6s3 2 4 6" />
          <Circle cx={4} cy={18.5} r={1.5} />
          <Circle cx={20} cy={18.5} r={1.5} fill={color} />
        </>
      );
    case 'amen': // sello con una marca de «sí»
      return (
        <>
          <Path d="M5.5 16.5C6.5 9 9 6 12 6s5.5 3 6.5 10.5" />
          <Circle cx={5.5} cy={18} r={2} />
          <Circle cx={18.5} cy={18} r={2} fill={color} />
          <Path d="M9.5 12.5l2 2 3.5-4" />
        </>
      );
    case 'lupa': // lupa sobre un manuscrito
      return (
        <>
          <Path d="M4 4.5h9M4 8h6M4 11.5h4.5M4 15h4" />
          <Circle cx={14.5} cy={13} r={4.5} />
          <Path d="M17.8 16.3l3.2 3.2" />
        </>
      );
    case 'piedra': // piedra de memoria erguida
      return (
        <>
          <Path d="M8 20.5c-.5-4 0-9 1.2-12.5C10 5.5 11 4 12.5 4S15 5.5 15.6 8c.8 3.5 1 8.5.4 12.5" />
          <Path d="M4 20.5h16" />
          <Path d="M10.5 11h3.5M10.5 14h3" />
        </>
      );
    case 'cordon': // dos hilos que se cruzan alrededor de uno firme en el centro
      return (
        <>
          <Path d="M12 3v18" />
          <Path d="M7.5 3c0 4.5 9 4.5 9 9s-9 4.5-9 9" />
          <Path d="M16.5 3c0 4.5-9 4.5-9 9s9 4.5 9 9" />
        </>
      );
    case 'semilla': // un brote que sale de la tierra, con semillas esparcidas
      return (
        <>
          <Path d="M4 19.5h16" />
          <Path d="M12 19.5v-8" />
          <Path d="M12 13c-.6-2.8-2.6-4.3-5.5-4.3.2 2.9 2.2 4.4 5.5 4.3z" />
          <Path d="M12 11.5c.4-3 2.5-4.7 5.6-4.7-.1 3-2.3 4.7-5.6 4.7z" />
          <Circle cx={6} cy={16.8} r={0.6} fill={color} />
          <Circle cx={17.5} cy={16.5} r={0.6} fill={color} />
          <Circle cx={15} cy={17.6} r={0.6} fill={color} />
        </>
      );
    case 'pies': // pies sobre los montes: el que trae alegres nuevas
      return (
        <>
          <Path d="M2.5 20l5-7 3.5 4 3-3.5 7.5 6.5" />
          <Path d="M9 9.5c-1.1 0-1.8-1.4-1.8-3.2S7.9 3.5 9 3.5s1.8 1.1 1.8 2.8S10.1 9.5 9 9.5z" />
          <Path d="M15 11c-1.1 0-1.8-1.4-1.8-3.2S13.9 5 15 5s1.8 1.1 1.8 2.8S16.1 11 15 11z" />
        </>
      );
    case 'dos': // dos personas lado a lado
      return (
        <>
          <Circle cx={8.5} cy={8} r={2.6} />
          <Circle cx={15.5} cy={8} r={2.6} />
          <Path d="M3.5 19.5c.5-3.5 2.4-5.5 5-5.5 1.4 0 2.6.6 3.5 1.6.9-1 2.1-1.6 3.5-1.6 2.6 0 4.5 2 5 5.5" />
        </>
      );
    case 'pagina': // página que pasa para todos
      return (
        <>
          <Path d="M12 6.5C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5z" />
          <Path d="M12 6.5v13" />
          <Path d="M15 9.5l2 1.5-2 1.5" />
        </>
      );
    case 'templo':
      return (
        <>
          <Path d="M12 2.5v4M10.5 4h3" />
          <Path d="M5 11l7-4.5 7 4.5" />
          <Path d="M6.5 10v10h11V10" />
          <Path d="M10.5 20v-4a1.5 1.5 0 0 1 3 0v4" />
          <Path d="M3.5 20.5h17" />
        </>
      );
    case 'pulpito': // atril con un libro y unas manos (hacedores)
      return (
        <>
          <Path d="M6 9.5h12l-1.5 3.5h-9z" />
          <Path d="M12 13v7.5M8.5 20.5h7" />
          <Path d="M8 9.5c1.5-1.5 2.7-2 4-1.2 1.3-.8 2.5-.3 4 1.2" />
          <Path d="M12 3v2.5" />
        </>
      );
    case 'lampara': // lámpara de aceite encendida
      return (
        <>
          <Path d="M3.5 14c2 3 5 4 8.5 4s6.5-1 8.5-4c-3 0-5.5-1-8.5-1s-5.5 1-8.5 1z" />
          <Path d="M20.5 14l1.5-2" />
          <Path d="M9 20.5h6" />
          <Path d="M12 11c-1.4-1.3-1.6-3.2 0-5.5 1.6 2.3 1.4 4.2 0 5.5z" fill={color} />
        </>
      );
    case 'sol': // sol que sale: nuevas cada mañana
      return (
        <>
          <Path d="M7 17a5 5 0 0 1 10 0" />
          <Path d="M3 17h18M6 20.5h12" />
          <Path d="M12 6.5v3M5.5 9.5l2 2M18.5 9.5l-2 2M2.5 13.5h2M19.5 13.5h2" />
        </>
      );
    case 'cruz': // ¿Quién es Jesús?
      return <Path d="M12 3v18M7 8h10" />;
    case 'huella': // huella digital: ¿quién soy?
      return (
        <>
          <Path d="M7.5 18.5c-1-1.8-1.5-3.8-1.5-6a6 6 0 0 1 9.5-4.9" />
          <Path d="M18 10.5c.3.7.4 1.4.4 2.2 0 2.5-.4 4.6-1.2 6.3" />
          <Path d="M10 20c-.8-2-1.2-4.3-1.2-7.2a3.2 3.2 0 0 1 6.4 0c0 2.2-.3 4.3-.9 6.2" />
          <Path d="M12 12.8c0 2.6.3 5 1 7.2" />
        </>
      );
    case 'escudo': // valientes
      return (
        <>
          <Path d="M12 3.5 5 6v5.5c0 4.3 2.9 7.8 7 9 4.1-1.2 7-4.7 7-9V6z" />
          <Path d="m9 12 2.2 2.2L15.5 10" />
        </>
      );
    case 'ola': // agua tranquila bajo el sol: paz
      return (
        <>
          <Path d="M7.5 11a4.5 4.5 0 0 1 9 0" />
          <Path d="M12 3.5v1.6M5.6 6.1l1.1 1.1M18.4 6.1l-1.1 1.1" />
          <Path d="M3 14.5c1.5 0 1.5 1 3 1s1.5-1 3-1 1.5 1 3 1 1.5-1 3-1 1.5 1 3 1 1.5-1 3-1" />
          <Path d="M5 18.5c1.4 0 1.4.9 2.8.9s1.4-.9 2.8-.9 1.4.9 2.8.9 1.4-.9 2.8-.9 1.4.9 2.8.9" />
        </>
      );
    case 'amigos': // amigos y familia
      return (
        <>
          <Circle cx={9} cy={8.5} r={3} />
          <Path d="M3.5 19c.6-3 2.8-4.8 5.5-4.8s4.9 1.8 5.5 4.8" />
          <Circle cx={16.5} cy={9.5} r={2.4} />
          <Path d="M15.8 14.3c2.3.1 4 1.6 4.7 4.2" />
        </>
      );
    case 'ancla': // a fondo
      return (
        <>
          <Circle cx={12} cy={5.5} r={2} />
          <Path d="M12 7.5v13M8.5 11h7M4.5 13.5c0 3.8 3.4 7 7.5 7s7.5-3.2 7.5-7" />
        </>
      );
    case 'chispa': // estrella: el primer paso
      return (
        <>
          <Path d="M12 3.5c.6 4.3 2.2 5.9 6.5 6.5-4.3.6-5.9 2.2-6.5 6.5-.6-4.3-2.2-5.9-6.5-6.5 4.3-.6 5.9-2.2 6.5-6.5z" fill={color} />
          <Path d="M18 16.5v4M16 18.5h4" />
        </>
      );
    case 'arcoiris': // la promesa: la primera historia
      return (
        <>
          <Path d="M3 17.5a9 9 0 0 1 18 0" />
          <Path d="M6.5 17.5a5.5 5.5 0 0 1 11 0" />
          <Path d="M10 17.5a2 2 0 0 1 4 0" />
          <Path d="M2 20.5h20" />
        </>
      );
    case 'oveja': // el buen pastor conoce sus ovejas
      return (
        <>
          <Path d="M7 10.5a2.6 2.6 0 0 1 4-2.2 2.6 2.6 0 0 1 4.3.6 2.6 2.6 0 0 1 2.4 4 2.6 2.6 0 0 1-2 4.1H8.2a2.6 2.6 0 0 1-1.7-4.6A2.6 2.6 0 0 1 7 10.5z" />
          <Path d="M5.2 12.4 3.5 11.8M9 17v3M14.5 17v3" />
          <Circle cx={4} cy={13.2} r={1.4} fill={color} />
        </>
      );
    case 'corazon': // guardado en el corazón
      return (
        <>
          <Path d="M12 20s-7.5-4.6-7.5-10A4.2 4.2 0 0 1 12 7.6 4.2 4.2 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z" />
          <Path d="M9.5 12.5h5M9.5 15h3.5" />
        </>
      );
    case 'llama': // una llama encendida: la racha
      return (
        <>
          <Path d="M12 21c-3.8 0-6.5-2.7-6.5-6.3 0-2.5 1.4-4.3 2.9-5.9.3 1.5.9 2.6 1.9 3.2-.2-3.4 1.1-6.2 3.6-8.5.3 2.8 1.6 4.6 3 6.2 1 1.2 1.6 2.6 1.6 4.3 0 4-2.7 7-6.5 7z" />
          <Path d="M12 21c-1.6 0-2.7-1.1-2.7-2.7 0-1.4.9-2.4 2-3.4.3 1 .9 1.6 1.6 1.9.4-.8.6-1.6.5-2.6 1.3 1 2.2 2.3 2.2 4 0 1.6-1.2 2.8-3.6 2.8z" fill={color} />
        </>
      );
    case 'corona': // tú coronas el año
      return (
        <>
          <Path d="M4.5 17 3.5 8.5l4.8 3.6L12 6l3.7 6.1 4.8-3.6-1 8.5z" />
          <Path d="M5 20.5h14" />
          <Circle cx={12} cy={13.5} r={1.3} fill={color} />
        </>
      );
    case 'toalla': // lavar los pies los unos a los otros: la toalla sobre el lebrillo
      return (
        <>
          <Path d="M4 14.5h16l-1.8 5H5.8z" />
          <Path d="M7.5 14.5c0-3 1-5.5 2.2-7.5h4.6c1.2 2 2.2 4.5 2.2 7.5" />
          <Path d="M10 7v4.5M14 7v4.5" />
          <Path d="M8.5 17h7" />
        </>
      );
    case 'cayado': // apacienta mis ovejas
      return (
        <>
          <Path d="M10 21V8.5a4 4 0 1 1 8 0c0 1.6-1 2.6-2.3 2.6" />
          <Path d="M6.5 21h7" />
        </>
      );
    case 'estrella': // los que enseñan a justicia la multitud, como las estrellas
      return (
        <>
          <Path d="M12 3.5l2.3 5 5.4.6-4 3.7 1.1 5.3L12 15.4l-4.8 2.7 1.1-5.3-4-3.7 5.4-.6z" />
          <Circle cx={19} cy={19} r={1} fill={color} />
          <Circle cx={5} cy={19.5} r={0.8} fill={color} />
        </>
      );
    case 'gavilla': // volverá con regocijo trayendo sus gavillas: tres espigas atadas
      return (
        <>
          <Path d="M12 20.5V9" />
          <Path d="M12 13.5L8.2 20.5" />
          <Path d="M12 13.5l3.8 7" />
          <Path d="M9.6 14.6h4.8" />
          <Path d="M11 14.6l-.6-2.8" />
          <Path d="M13 14.6l.6-2.8" />
          <Path d="M12 9c-1.3-1-1.3-3.4 0-5.5 1.3 2.1 1.3 4.5 0 5.5z" />
          <Path d="M10.4 11.8c-1.5-.4-2.4-2.4-1.9-4.6 1.7 1.1 2.4 3 1.9 4.6z" />
          <Path d="M13.6 11.8c1.5-.4 2.4-2.4 1.9-4.6-1.7 1.1-2.4 3-1.9 4.6z" />
        </>
      );
    // ——— La Biblia en un año: las etapas de la historia ———
    case 'luz': // sea la luz: un punto que se abre en rayos sobre el horizonte
      return (
        <>
          <Circle cx={12} cy={14} r={2.6} fill={color} />
          <Path d="M12 4.5v3.2M5.3 7.3l2.2 2.2M18.7 7.3l-2.2 2.2M3 14h3M18 14h3" />
          <Path d="M3.5 19h17" />
        </>
      );
    case 'estrellas': // cuenta las estrellas: una grande y otras pequeñas
      return (
        <>
          <Path d="M10 4.5l1.6 3.6 3.9.4-2.9 2.6.8 3.8-3.4-2-3.4 2 .8-3.8-2.9-2.6 3.9-.4z" />
          <Circle cx={18.5} cy={5.5} r={0.9} fill={color} />
          <Circle cx={17.5} cy={14} r={0.9} fill={color} />
          <Circle cx={6} cy={18.5} r={0.9} fill={color} />
          <Circle cx={13} cy={19.5} r={0.9} fill={color} />
          <Circle cx={20} cy={10} r={0.7} fill={color} />
        </>
      );
    case 'mar': // las aguas como muro a un lado y al otro, y el camino seco en medio
      return (
        <>
          <Path d="M3.5 20V8.5c1.3-1 2.7-1 4 0V20" />
          <Path d="M16.5 20V8.5c1.3-1 2.7-1 4 0V20" />
          <Path d="M3.5 12c1.3-1 2.7-1 4 0M16.5 12c1.3-1 2.7-1 4 0" />
          <Path d="M10.2 20l1.3-8M13.8 20l-1.3-8" />
        </>
      );
    case 'tablas': // las dos tablas de la Ley
      return (
        <>
          <Path d="M3.5 20.5V8a3.5 3.5 0 0 1 7.5 0v12.5z" />
          <Path d="M13 20.5V8a3.5 3.5 0 0 1 7.5 0v12.5z" />
          <Path d="M5.5 10.5h3.5M5.5 13.5h3.5M5.5 16.5h3.5M15 10.5h3.5M15 13.5h3.5M15 16.5h3.5" />
        </>
      );
    case 'racimo': // el racimo de la tierra que fluye leche y miel
      return (
        <>
          <Path d="M12 3.5v3M12 5c1.5-1.5 3.5-1.6 5-.6" />
          <Circle cx={9.5} cy={9} r={2} />
          <Circle cx={14.5} cy={9} r={2} />
          <Circle cx={12} cy={12.5} r={2} />
          <Circle cx={7.5} cy={12.5} r={2} />
          <Circle cx={16.5} cy={12.5} r={2} />
          <Circle cx={9.8} cy={16.2} r={2} />
          <Circle cx={14.2} cy={16.2} r={2} />
          <Circle cx={12} cy={19.6} r={1.6} />
        </>
      );
    case 'arpa': // el arpa de David
      return (
        <>
          <Path d="M6 20.5V4.5c4 .3 7 2.6 8.5 6.2 1 2.4 2.6 3.9 4.5 4.5L6 20.5z" />
          <Path d="M9 19.3V6.2M12 18.1V8.3M15 16.8v-3.6" />
          <Path d="M4.5 20.5h3" />
        </>
      );
    case 'tumba': // la tumba vacía y la piedra removida
      return (
        <>
          <Path d="M2.5 20.5h19" />
          <Path d="M4 20.5V14a6 6 0 0 1 12 0v6.5" />
          <Path d="M7.5 20.5V15a2.5 2.5 0 0 1 5 0v5.5" />
          <Circle cx={18.5} cy={17.5} r={3} />
          <Path d="M18.5 4v4M16.5 6h4" />
        </>
      );
    case 'barco': // el barco de Pablo rumbo a Roma
      return (
        <>
          <Path d="M3.5 15h17l-2.5 4h-12z" />
          <Path d="M12 15V3.5" />
          <Path d="M12 4.5c3 1.6 4.8 4.3 5 8H12" />
          <Path d="M12 6.5c-2.2 1.2-3.6 3.2-4 6H12" />
          <Path d="M3 21.5c1.5-1 3-1 4.5 0s3 1 4.5 0 3-1 4.5 0 3 1 4.5 0" />
        </>
      );
    case 'alfaomega': // Alfa y Omega, principio y fin
      return (
        <>
          <Path d="M3 18.5 7 6.5l4 12M4.4 14.3h5.2" />
          <Path d="M13 18.5h2.5v-1.3a4.6 4.6 0 1 1 3 0v1.3H21" />
        </>
      );
    default:
      return <Rect x={6} y={6} width={12} height={12} rx={3} />;
  }
}
