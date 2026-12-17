import React from 'react';
import {AbsoluteFill, Audio, OffthreadVideo, Sequence, staticFile, useCurrentFrame} from 'remotion';
import {Caption, k, out, Particles, rnd, S8, Snow, NARNIA_FRAMES} from './NarniaB';
import {c, fonts} from '../theme';

/**
 * Reel «Le cambiaron la voz al león» en acuarela cálida (prueba 2026-12-17).
 * Misma voz y tiempos que NarniaB; cada escena es una acuarela pintada (seedream 5.5, estilo «cálida»
 * de las portadas de planes) que se mueve despacio, con nieve, polvo o luz por delante y entra
 * «sangrando» como pintura mojada sobre la anterior.
 */
const FPS = 30;
const W = 1080;
const H = 1920;
export const ACUARELA_FRAMES = NARNIA_FRAMES;

type Fx = 'snow' | 'dust' | 'gold' | 'rays' | 'none';
type Escena = {
  img: string;
  a: number;
  b: number;
  /** encuadre al empezar y al terminar: escala y desplazamiento en px */
  from: [number, number, number];
  to: [number, number, number];
  fx: Fx[];
  /** de dónde nace la mancha de pintura que la descubre (0–1) */
  bleed: [number, number];
  title?: [string, string?];
  ta?: number;
  tb?: number;
  /** toma animada por IA (veo 3.1 lite desde la misma acuarela) en vez de la imagen quieta */
  clip?: string;
};

const ESCENAS: Escena[] = [
  {img: 's1-leon', clip: 'clip-leon.mp4', a: 0, b: 7.45, from: [1.04, 0, 0], to: [1.06, 0, 0], fx: [], bleed: [0.5, 0.4], title: ['Le cambiaron la voz al león', 'LA NUEVA NARNIA']},
  {img: 's2-cine', a: 7.45, b: 12.6, from: [1.05, 0, -40], to: [1.16, 0, 30], fx: ['dust'], bleed: [0.5, 0.3]},
  {img: 's3-voz', a: 12.6, b: 18.8, from: [1.02, 0, 0], to: [1.14, 0, 40], fx: ['gold'], bleed: [0.3, 0.6], title: ['Aslan, con la voz de Meryl Streep', 'NETFLIX · FEBRERO'], tb: 16.2},
  {img: 's4a-oxford', a: 18.8, b: 25.8, from: [1.14, 0, -70], to: [1.04, 0, 40], fx: ['dust'], bleed: [0.6, 0.55]},
  {img: 's4b-mesa', a: 25.8, b: 31.25, from: [1.16, 0, 40], to: [1.03, 0, 0], fx: ['rays', 'gold'], bleed: [0.5, 0.35], title: ['Así sería Cristo en un mundo como Narnia', 'C. S. LEWIS, OXFORD'], ta: 25.9},
  {img: 's5-juda', a: 31.25, b: 38.3, from: [1.03, 0, 30], to: [1.15, 0, -40], fx: ['gold'], bleed: [0.5, 0.7]},
  {img: 's6a-ropero', a: 38.3, b: 44.1, from: [1.02, 0, 0], to: [1.2, 0, 20], fx: ['snow'], bleed: [0.5, 0.5]},
  {img: 's6b-tumba', a: 44.1, b: 50.7, from: [1.04, 0, 0], to: [1.18, 0, 30], fx: ['rays', 'dust'], bleed: [0.5, 0.45], title: ['En nuestro mundo tiene otro nombre', 'LO QUE CASI NADIE DICE'], ta: 44.2},
  {img: 's7-cordero', clip: 'clip-cordero.mp4', a: 50.7, b: 55.95, from: [1.06, 0, 0], to: [1.04, 0, 0], fx: ['gold'], bleed: [0.5, 0.5], title: ['No puede cambiar quién es Él']},
];

const BLEED = 1.2; // segundos que tarda la pintura en cubrir

/** Rayos suaves de luz que bajan desde arriba y respiran. */
const Luz = ({t}: {t: number}) => (
  <g style={{mixBlendMode: 'screen'}}>
    {Array.from({length: 7}, (_, i) => {
      const x = 140 + i * 150 + Math.sin(t * 0.4 + i) * 30;
      const op = 0.08 + 0.07 * (0.5 + 0.5 * Math.sin(t * 0.9 + i * 1.7));
      return <polygon key={i} points={`${x - 30},-40 ${x + 30},-40 ${x + 260},${H} ${x - 60},${H}`} fill="url(#luzGrad)" opacity={op} />;
    })}
  </g>
);

/** Polvo que flota en el aire (motas pequeñas, lentas). */
const Polvo = ({t}: {t: number}) => (
  <g>
    {Array.from({length: 70}, (_, i) => {
      const x = (rnd(i) * W + Math.sin(t * 0.3 + i) * 50 + t * 8) % W;
      const y = ((rnd(i + 40) * H - t * (10 + rnd(i + 3) * 20)) % H + H) % H;
      return <circle key={i} cx={x} cy={y} r={1.2 + rnd(i + 5) * 2.8} fill="#FFE8C2" opacity={0.25 + 0.4 * (0.5 + 0.5 * Math.sin(t * 2 + i))} />;
    })}
  </g>
);

const Capa = ({e, t, i}: {e: Escena; t: number; i: number}) => {
  // movimiento continuo desde un poco antes de entrar hasta un poco después de salir
  const p = k(t, e.a - BLEED, e.b + BLEED, (x) => x);
  const s = e.from[0] + (e.to[0] - e.from[0]) * p;
  const x = e.from[1] + (e.to[1] - e.from[1]) * p;
  const y = e.from[2] + (e.to[2] - e.from[2]) * p;
  // la mancha que la descubre
  const r = i === 0 ? 3000 : 1900 * k(t, e.a - BLEED * 0.6, e.a + BLEED * 0.5);
  const lt = t - e.a;
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{position: 'absolute', inset: 0}}>
      <defs>
        <filter id={`borde${i}`} x="-30%" y="-30%" width="160%" height="160%">
          <feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves={3} seed={i * 7 + 1} />
          <feDisplacementMap in="SourceGraphic" scale={220} />
          <feGaussianBlur stdDeviation={6} />
        </filter>
        <mask id={`mancha${i}`}>
          <circle cx={e.bleed[0] * W} cy={e.bleed[1] * H} r={r} fill="#fff" filter={`url(#borde${i})`} />
        </mask>
        <linearGradient id="luzGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFE3A8" stopOpacity={1} />
          <stop offset="1" stopColor="#FFE3A8" stopOpacity={0} />
        </linearGradient>
        <filter id="soft">
          <feGaussianBlur stdDeviation={1.5} />
        </filter>
      </defs>
      <g mask={`url(#mancha${i})`}>
        <g transform={`translate(${W / 2 + x} ${H / 2 + y}) scale(${s}) translate(${-W / 2} ${-H / 2})`}>
          {e.clip ? (
            <foreignObject x={0} y={0} width={W} height={H}>
              <Sequence from={Math.max(0, Math.round((e.a - BLEED) * FPS))} layout="none">
                <OffthreadVideo src={staticFile(`acuarela/${e.clip}`)} muted playbackRate={0.92} style={{width: W, height: H, objectFit: 'cover'}} />
              </Sequence>
            </foreignObject>
          ) : (
            <image href={staticFile(`acuarela/${e.img}.jpg`)} x={0} y={0} width={W} height={H} preserveAspectRatio="xMidYMid slice" />
          )}
        </g>
        {/* parallax: lo de delante se mueve más rápido que la pintura */}
        {e.fx.includes('rays') && <Luz t={lt} />}
        {e.fx.includes('snow') && (
          <g opacity={0.85}>
            <Snow t={lt + 3} n={90} />
          </g>
        )}
        {e.fx.includes('dust') && <Polvo t={lt} />}
        {e.fx.includes('gold') && <Particles t={lt} n={34} rise={45} seed={i * 13} />}
      </g>
    </svg>
  );
};

/** Título sobre un velo oscuro cálido, para que se lea encima de cielos claros. */
const Title = ({t, a, b, kicker, text}: {t: number; a: number; b: number; kicker?: string; text: string}) => {
  const p = k(t, a, a + 0.5, out) * (1 - k(t, b - 0.4, b));
  return (
    <div style={{position: 'absolute', top: 170, left: 60, right: 60, display: 'flex', justifyContent: 'center', opacity: p, transform: `translateY(${(1 - p) * -20}px)`}}>
      <div style={{textAlign: 'center', padding: '26px 40px 30px', borderRadius: 34, background: 'rgba(24,14,6,0.58)', backdropFilter: 'blur(6px)'}}>
        {kicker && <div style={{fontFamily: fonts.sans, fontWeight: 700, fontSize: 30, letterSpacing: 2, color: c.flameHigh, marginBottom: 12}}>{kicker}</div>}
        <div style={{fontFamily: fonts.display, fontWeight: 600, fontSize: 70, lineHeight: 1.06, color: '#FFF6E6'}}>{text}</div>
      </div>
    </div>
  );
};

/** Grano de papel y viñeta muy suaves, iguales en todo el video. */
const Papel = () => (
  <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{position: 'absolute', inset: 0, pointerEvents: 'none'}}>
    <defs>
      <filter id="grano">
        <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves={2} seed={3} />
        <feColorMatrix values="0 0 0 0 0.45  0 0 0 0 0.35  0 0 0 0 0.25  0 0 0 0.55 0" />
      </filter>
      <linearGradient id="cielo" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#140C05" stopOpacity={0.7} />
        <stop offset="1" stopColor="#140C05" stopOpacity={0} />
      </linearGradient>
      <radialGradient id="vineta" cx="50%" cy="45%" r="75%">
        <stop offset="0.6" stopColor="#000" stopOpacity={0} />
        <stop offset="1" stopColor="#1A0F06" stopOpacity={0.45} />
      </radialGradient>
    </defs>
    <rect width={W} height={H} filter="url(#grano)" opacity={0.22} style={{mixBlendMode: 'multiply'}} />
    <rect width={W} height={H} fill="url(#vineta)" />
    {/* sombra arriba para que los títulos se lean sobre la acuarela clara */}
    <rect width={W} height={620} fill="url(#cielo)" />
  </svg>
);

export const NarniaAcuarela = () => {
  const f = useCurrentFrame();
  const t = f / FPS;
  return (
    <AbsoluteFill style={{background: '#1A120B'}}>
      <Audio src={staticFile('narnia/voz.m4a')} />
      {ESCENAS.map((e, i) => {
        const next = ESCENAS[i + 1];
        const fin = next ? next.a + BLEED : e.b + 0.6;
        if (t < e.a - BLEED || t > fin) return null;
        return (
          <AbsoluteFill key={i}>
            <Capa e={e} t={t} i={i} />
            {e.title && <Title t={t} a={e.ta ?? e.a + 0.1} b={e.tb ?? e.b} text={e.title[0]} kicker={e.title[1]} />}
          </AbsoluteFill>
        );
      })}
      {t < 55.9 && <Papel />}
      {t >= 55.6 && (
        <AbsoluteFill style={{opacity: k(t, 55.6, 56.1)}}>
          <S8 t={t} />
        </AbsoluteFill>
      )}
      {t < 55.9 && <Caption t={t} />}
    </AbsoluteFill>
  );
};
