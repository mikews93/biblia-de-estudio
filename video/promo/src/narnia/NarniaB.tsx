import React from 'react';
import {AbsoluteFill, Audio, interpolate, staticFile, useCurrentFrame, Easing} from 'remotion';
import {c, fonts} from '../theme';
import {Llama} from '../components/Llama';
import cuesJson from './cues.json';

/**
 * Reel «Le cambiaron la voz al león» dibujado a mano en SVG (prueba contra Rvela, 2026-12-16).
 * La voz y la música salen del video de Rvela (job 1971b708736d); cada escena sigue los tiempos de sus frases.
 */
const FPS = 30;
export const NARNIA_FRAMES = Math.ceil(58 * FPS);
const cues = cuesJson as [number, number, string][];

const W = 1080;
const H = 1920;
const cl = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
const io = Easing.bezier(0.45, 0, 0.2, 1);
export const out = Easing.bezier(0.16, 1, 0.3, 1);
/** 0→1 entre a y b (segundos), con curva suave. */
export const k = (t: number, a: number, b: number, e = io) => interpolate(t, [a, b], [0, 1], {...cl, easing: e});
export const rnd = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/* ───────────────────────── piezas ───────────────────────── */

const Stars = ({t, n = 90, top = 1100}: {t: number; n?: number; top?: number}) => (
  <g>
    {Array.from({length: n}, (_, i) => {
      const x = rnd(i) * W;
      const y = rnd(i + 99) * top;
      const r = 1 + rnd(i + 7) * 2.6;
      const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * (1 + rnd(i + 3) * 2) + i));
      return <circle key={i} cx={x} cy={y} r={r} fill="#FFF4D6" opacity={tw} />;
    })}
  </g>
);

export const Particles = ({t, n = 40, color = '#FFD27A', rise = 60, seed = 0}: {t: number; n?: number; color?: string; rise?: number; seed?: number}) => (
  <g>
    {Array.from({length: n}, (_, i) => {
      const s = i + seed;
      const x = rnd(s) * W + Math.sin(t * 0.7 + s) * 30;
      const y = ((rnd(s + 50) * H - t * rise * (0.5 + rnd(s + 9))) % H + H) % H;
      const r = 2 + rnd(s + 4) * 5;
      return <circle key={i} cx={x} cy={y} r={r} fill={color} opacity={0.25 + 0.5 * rnd(s + 2)} filter="url(#soft)" />;
    })}
  </g>
);

export const Snow = ({t, n = 120}: {t: number; n?: number}) => (
  <g>
    {Array.from({length: n}, (_, i) => {
      const x = (rnd(i) * W + Math.sin(t * 1.3 + i) * 40 + t * 25) % W;
      const y = (rnd(i + 30) * H + t * (80 + rnd(i + 8) * 120)) % H;
      return <circle key={i} cx={x} cy={y} r={2 + rnd(i + 2) * 5} fill="#fff" opacity={0.5 + rnd(i + 6) * 0.5} />;
    })}
  </g>
);

/** Rayos de luz que giran despacio desde (cx, cy). */
const Rays = ({t, cx, cy, n = 18, len = 1500, color = '#FFD27A', op = 0.25}: {t: number; cx: number; cy: number; n?: number; len?: number; color?: string; op?: number}) => (
  <g opacity={op} style={{mixBlendMode: 'screen'}}>
    {Array.from({length: n}, (_, i) => {
      const a = (i / n) * Math.PI * 2 + t * 0.08;
      const w = 0.07;
      const p = (d: number) => `${cx + Math.cos(a + d) * len},${cy + Math.sin(a + d) * len}`;
      return <polygon key={i} points={`${cx},${cy} ${p(-w)} ${p(w)}`} fill="url(#rayGrad)" />;
    })}
  </g>
);

/**
 * El león: melena en tres coronas de mechones que se mecen, cara con hocico, nariz y ojos dorados.
 * `breath` hace que respire; `roar` abre un poco la boca.
 */
const Lion = ({t, x, y, s = 1, roar = 0, glow = 1, body = false}: {t: number; x: number; y: number; s?: number; roar?: number; glow?: number; body?: boolean}) => {
  const breath = 1 + Math.sin(t * 1.6) * 0.012;
  const ring = (n: number, r0: number, r1: number, wid: number, fill: string, ph: number) =>
    Array.from({length: n}, (_, i) => {
      const a = (i / n) * 360 + Math.sin(t * 1.2 + i * 0.7 + ph) * 3;
      const len = r1 * (0.9 + 0.15 * rnd(i + ph * 10));
      return (
        <path
          key={i}
          d={`M0 ${-r0} C ${wid} ${-r0 - len * 0.35} ${wid * 0.6} ${-len * 0.85} 0 ${-len} C ${-wid * 0.6} ${-len * 0.85} ${-wid} ${-r0 - len * 0.35} 0 ${-r0} Z`}
          fill={fill}
          transform={`rotate(${a})`}
        />
      );
    });
  return (
    <g transform={`translate(${x} ${y}) scale(${s * breath})`}>
      <circle r={430} fill="url(#lionGlow)" opacity={glow} />
      {body && (
        <g>
          <path d={`M 230 560 C 420 ${560 - Math.sin(t * 1.4) * 40} 430 ${360 - Math.sin(t * 1.4) * 30} 470 ${330 - Math.sin(t * 1.4) * 30}`} stroke="#B87532" strokeWidth={26} fill="none" strokeLinecap="round" />
          <circle cx={470} cy={330 - Math.sin(t * 1.4) * 30} r={30} fill="#6E3A12" />
          <path d="M-250 600 C -300 380 -210 200 0 170 C 210 200 300 380 250 600 Z" fill="url(#face)" />
          <path d="M-60 260 C -30 400 30 400 60 260 C 30 330 -30 330 -60 260 Z" fill="#F3C98A" opacity={0.5} />
          {[-1, 1].map((d) => (
            <g key={d}>
              <path d={`M${d * 70} 300 L ${d * 80} 590 L ${d * 170} 590 L ${d * 160} 300 Z`} fill="#C98A3E" />
              <ellipse cx={d * 125} cy={600} rx={72} ry={34} fill="#D99A50" />
              {[-1, 0, 1].map((j) => <line key={j} x1={d * 125 + j * 22} x2={d * 125 + j * 22} y1={585} y2={625} stroke="#8A5320" strokeWidth={5} />)}
            </g>
          ))}
        </g>
      )}
      <g>{ring(26, 80, 330, 95, 'url(#maneDeep)', 1)}</g>
      <g transform="rotate(7)">{ring(22, 80, 270, 90, 'url(#maneMid)', 2)}</g>
      <g transform="rotate(-5)">{ring(18, 80, 210, 80, 'url(#maneLight)', 3)}</g>
      {/* orejas */}
      <ellipse cx={-118} cy={-120} rx={42} ry={50} fill="#C98A3E" />
      <ellipse cx={118} cy={-120} rx={42} ry={50} fill="#C98A3E" />
      <ellipse cx={-118} cy={-116} rx={22} ry={28} fill="#7A4A1E" />
      <ellipse cx={118} cy={-116} rx={22} ry={28} fill="#7A4A1E" />
      {/* cara */}
      <path d="M0 -175 C 110 -175 160 -90 155 10 C 150 110 90 190 0 200 C -90 190 -150 110 -155 10 C -160 -90 -110 -175 0 -175 Z" fill="url(#face)" />
      <path d="M0 -150 C 30 -60 28 30 0 70 C -28 30 -30 -60 0 -150 Z" fill="#F3C98A" opacity={0.55} />
      {/* ojos */}
      {[-1, 1].map((d) => (
        <g key={d} transform={`translate(${d * 62} -30)`}>
          <path d="M-34 0 Q 0 -24 34 0 Q 0 18 -34 0 Z" fill="#2A1606" />
          <circle cx={0} cy={-2} r={12} fill="#F5B740" />
          <circle cx={0} cy={-2} r={6} fill="#1A0D03" />
          <circle cx={4} cy={-6} r={3} fill="#FFF" />
          <path d={`M-40 ${-18} Q 0 -40 40 ${-18}`} stroke="#8A5320" strokeWidth={7} fill="none" strokeLinecap="round" />
        </g>
      ))}
      {/* hocico */}
      <ellipse cx={-38} cy={95} rx={52} ry={42} fill="#F6E1BC" />
      <ellipse cx={38} cy={95} rx={52} ry={42} fill="#F6E1BC" />
      <path d="M-40 40 Q 0 25 40 40 L 14 78 Q 0 86 -14 78 Z" fill="#3B1D0A" />
      <path d={`M-30 ${128 + roar * 6} Q 0 ${150 + roar * 40} 30 ${128 + roar * 6}`} fill={roar > 0.05 ? '#5A1E10' : 'none'} stroke="#3B1D0A" strokeWidth={6} strokeLinecap="round" />
      {[-1, 1].map((d) =>
        [0, 1, 2].map((j) => <circle key={`${d}${j}`} cx={d * (30 + j * 16)} cy={92 + j * 8} r={4} fill="#9C6A36" />),
      )}
    </g>
  );
};

/** Persona en contraluz, de perfil o de espaldas, con abrigo y bufanda (nunca rasgos de cara). */
const Kid = ({x, y, s = 1, hair = '#2B1A10', coat = '#7B2E22', t, bob = 0}: {x: number; y: number; s?: number; hair?: string; coat?: string; t: number; bob?: number}) => (
  <g transform={`translate(${x} ${y + Math.sin(t * 3 + bob) * 3}) scale(${s})`}>
    <ellipse cx={0} cy={6} rx={70} ry={12} fill="#000" opacity={0.25} />
    <rect x={-26} y={-110} width={20} height={112} rx={9} fill="#1E1712" />
    <rect x={6} y={-110} width={20} height={112} rx={9} fill="#1E1712" />
    <path d="M-62 -100 C -66 -220 -48 -290 0 -300 C 48 -290 66 -220 62 -100 Z" fill={coat} />
    <path d="M-62 -100 C -66 -220 -48 -290 0 -300 L 0 -100 Z" fill="#000" opacity={0.18} />
    <path d="M-44 -290 Q 0 -270 44 -290 L 40 -262 Q 0 -246 -40 -262 Z" fill="#E8C26A" />
    <circle cx={0} cy={-340} r={50} fill="#3A2A20" />
    <path d="M-52 -340 C -56 -410 56 -410 52 -340 C 40 -300 30 -360 0 -365 C -30 -360 -40 -300 -52 -340 Z" fill={hair} />
  </g>
);

export const Caption = ({t}: {t: number}) => {
  const i = cues.findIndex(([a, b]) => t >= a - 0.05 && t < b + 0.25);
  if (i < 0) return null;
  // muestra la frase corta actual y la anterior si es de la misma oración
  const text = cues[i][2];
  const p = k(t, cues[i][0] - 0.05, cues[i][0] + 0.15, out);
  return (
    <div style={{position: 'absolute', left: 60, right: 60, top: 1500, textAlign: 'center'}}>
      <span
        style={{
          display: 'inline-block',
          fontFamily: fonts.sans,
          fontWeight: 800,
          fontSize: 78,
          lineHeight: 1.1,
          color: '#FFFFFF',
          padding: '10px 26px',
          borderRadius: 22,
          background: 'rgba(10,8,6,0.55)',
          transform: `translateY(${(1 - p) * 18}px) scale(${0.94 + 0.06 * p})`,
          opacity: p,
          textShadow: '0 4px 18px rgba(0,0,0,.6)',
        }}
      >
        {text}
      </span>
    </div>
  );
};

export const Title = ({t, a, b, kicker, text}: {t: number; a: number; b: number; kicker?: string; text: string}) => {
  const p = k(t, a, a + 0.5, out) * (1 - k(t, b - 0.4, b));
  return (
    <div style={{position: 'absolute', top: 190, left: 70, right: 70, textAlign: 'center', opacity: p, transform: `translateY(${(1 - p) * -20}px)`}}>
      {kicker && <div style={{fontFamily: fonts.sans, fontWeight: 700, fontSize: 30, letterSpacing: 1, color: c.flameHigh, marginBottom: 12, textShadow: '0 2px 10px rgba(0,0,0,.8)'}}>{kicker}</div>}
      <div style={{fontFamily: fonts.display, fontWeight: 600, fontSize: 74, lineHeight: 1.05, color: '#FFF6E6', textShadow: '0 6px 30px rgba(0,0,0,.55)'}}>{text}</div>
    </div>
  );
};

const Defs = () => (
  <defs>
    <filter id="soft"><feGaussianBlur stdDeviation="3" /></filter>
    <filter id="blur20"><feGaussianBlur stdDeviation="20" /></filter>
    <filter id="blur8"><feGaussianBlur stdDeviation="8" /></filter>
    <radialGradient id="rayGrad" cx="0" cy="0" r="1"><stop offset="0" stopColor="#FFE6A8" /><stop offset="1" stopColor="#FFE6A8" stopOpacity="0" /></radialGradient>
    <radialGradient id="lionGlow"><stop offset="0" stopColor="#FFC867" stopOpacity="0.6" /><stop offset="0.55" stopColor="#F08A2C" stopOpacity="0.18" /><stop offset="1" stopColor="#F08A2C" stopOpacity="0" /></radialGradient>
    <radialGradient id="maneDeep" cx="0.5" cy="1" r="1"><stop offset="0" stopColor="#5E2C0C" /><stop offset="1" stopColor="#A2501A" /></radialGradient>
    <radialGradient id="maneMid" cx="0.5" cy="1" r="1"><stop offset="0" stopColor="#8E4515" /><stop offset="1" stopColor="#D2782A" /></radialGradient>
    <radialGradient id="maneLight" cx="0.5" cy="1" r="1"><stop offset="0" stopColor="#C26A24" /><stop offset="1" stopColor="#F2A54A" /></radialGradient>
    <radialGradient id="face" cx="0.5" cy="0.35" r="0.75"><stop offset="0" stopColor="#E9B06A" /><stop offset="1" stopColor="#B87532" /></radialGradient>
    <linearGradient id="night" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#050913" /><stop offset="0.6" stopColor="#14203A" /><stop offset="1" stopColor="#2C2340" /></linearGradient>
    <linearGradient id="dawn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1B2350" /><stop offset="0.5" stopColor="#C2577A" /><stop offset="0.8" stopColor="#F4A259" /><stop offset="1" stopColor="#FFD9A0" /></linearGradient>
    <linearGradient id="curtain" x1="0" y1="0" x2="1" y2="0">
      {Array.from({length: 9}, (_, i) => <stop key={i} offset={i / 8} stopColor={i % 2 ? '#5C0E14' : '#A31F28'} />)}
    </linearGradient>
    <linearGradient id="chrome" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#5D6470" /><stop offset="0.35" stopColor="#E9EDF2" /><stop offset="0.6" stopColor="#9AA3AF" /><stop offset="1" stopColor="#3D434C" /></linearGradient>
    <linearGradient id="parch" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#F3E2BA" /><stop offset="1" stopColor="#D9BE88" /></linearGradient>
    <linearGradient id="wood" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#3B2112" /><stop offset="0.5" stopColor="#6B3D1F" /><stop offset="1" stopColor="#3B2112" /></linearGradient>
    <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#FFE9A8" /><stop offset="0.5" stopColor="#E6A93A" /><stop offset="1" stopColor="#9A5E12" /></linearGradient>
    <linearGradient id="fadeDown" x1="0" y1="0" x2="0" y2="1"><stop offset="0.55" stopColor="#000" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity="0.85" /></linearGradient>
  </defs>
);

/* ───────────────────────── escenas ───────────────────────── */

/** 0 – 7.4 s: el león en la noche; su voz sale distorsionada y la gente protesta; luego la luz crece. */
const S1 = ({t}: {t: number}) => {
  const reveal = k(t, 0, 1.4, out);
  const waves = k(t, 0.8, 1.3);
  const crowd = k(t, 1.9, 2.6, out);
  const big = k(t, 4.3, 7.2);
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
      <Defs />
      <rect width={W} height={H} fill="url(#night)" />
      <Stars t={t} />
      <g opacity={big}><Rays t={t} cx={540} cy={820} op={0.35 * big} /></g>
      <path d={`M0 1250 C 250 1180 420 1230 600 1190 C 800 1150 950 1210 1080 1180 L1080 1920 L0 1920 Z`} fill="#0D1426" />
      <g transform={`translate(0 ${(1 - reveal) * 80})`} opacity={reveal}>
        <Lion t={t} x={540} y={850} s={0.95 + big * 0.18} roar={k(t, 0.7, 1.0) * (1 - k(t, 2.2, 2.6))} glow={0.6 + big * 0.8} />
      </g>
      {/* ondas de voz rojas y cortadas */}
      {[0, 1, 2, 3].map((i) => {
        const p = ((t - 0.8) * 0.9 + i * 0.25) % 1;
        if (t < 0.8 || t > 4.4) return null;
        return (
          <path
            key={i}
            d={Array.from({length: 24}, (_, j) => {
              const a = Math.PI * 0.15 + (j / 23) * Math.PI * 0.7;
              const r = 180 + p * 420 + (j % 2 ? 18 : -18);
              return `${j ? 'L' : 'M'}${540 + Math.cos(a) * r} ${990 + Math.sin(a) * r * 0.6}`;
            }).join(' ')}
            stroke="#FF4B3A"
            strokeWidth={8}
            fill="none"
            opacity={(1 - p) * waves * (1 - big)}
          />
        );
      })}
      {/* gente que protesta */}
      <g opacity={crowd * (1 - big * 0.8)} transform={`translate(0 ${(1 - crowd) * 120})`}>
        {Array.from({length: 9}, (_, i) => {
          const x = 70 + i * 118;
          const y = 1440 + (i % 2) * 40;
          return (
            <g key={i} transform={`translate(${x} ${y})`}>
              <circle cx={0} cy={-120} r={38} fill="#0A0E1A" />
              <path d="M-60 0 C -60 -70 -40 -85 0 -85 C 40 -85 60 -70 60 0 Z" fill="#0A0E1A" />
            </g>
          );
        })}
        {[
          [190, 1240, '¿Esa es su voz?', 2.1],
          [820, 1190, '¡No suena a Aslan!', 2.7],
          [500, 1300, '¿Qué hicieron?', 3.3],
        ].map(([x, y, s, a], i) => {
          const p = k(t, a as number, (a as number) + 0.35, out);
          return (
            <g key={i} transform={`translate(${x} ${y}) scale(${p})`} opacity={p * (1 - big)}>
              <rect x={-190} y={-52} width={380} height={96} rx={48} fill="#FFFFFF" />
              <path d="M-20 42 L 0 78 L 20 42 Z" fill="#FFFFFF" />
              <text x={0} y={14} textAnchor="middle" fontFamily={fonts.sans} fontWeight={800} fontSize={40} fill="#1B1B1B">{s as string}</text>
            </g>
          );
        })}
      </g>
      <rect width={W} height={H} fill="url(#fadeDown)" />
    </svg>
  );
};

/** 7.4 – 12.6 s: sala de cine; se abre el telón y el proyector pinta al león; cartel con el título. */
const S2 = ({t}: {t: number}) => {
  const lt = t - 7.4;
  const open = k(lt, 0.2, 1.8);
  const marquee = k(lt, 2.2, 2.8, out);
  const feb = k(lt, 4.3, 4.8, out);
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
      <Defs />
      <rect width={W} height={H} fill="#0B0708" />
      {/* pantalla */}
      <rect x={110} y={520} width={860} height={620} rx={10} fill="#1A1C2A" />
      <g opacity={open}>
        <rect x={110} y={520} width={860} height={620} rx={10} fill="#2B2A44" />
        <svg x={110} y={520} width={860} height={620} viewBox="0 0 860 620">
          <rect width={860} height={620} fill="url(#night)" />
          <Stars t={t} n={40} top={620} />
          <Lion t={t} x={430} y={360} s={0.62} glow={0.8} />
        </svg>
      </g>
      {/* haz del proyector */}
      <polygon points={`540,1920 140,560 940,560`} fill="#FFF3D0" opacity={0.08 * open} />
      <Particles t={t} n={30} color="#FFF3D0" rise={8} seed={20} />
      {/* telón */}
      <rect x={-20 - open * 470} y={420} width={580} height={820} fill="url(#curtain)" />
      <rect x={520 + open * 470} y={420} width={580} height={820} fill="url(#curtain)" />
      <rect x={0} y={380} width={W} height={80} fill="#7A141C" />
      <path d={Array.from({length: 13}, (_, i) => `${i ? 'Q' : 'M'} ${i ? `${i * 90 - 45} 500 ${i * 90} 460` : '0 460'}`).join(' ')} fill="none" stroke="#5C0E14" strokeWidth={14} />
      {/* cartel con focos */}
      <g transform={`translate(540 ${250 - (1 - marquee) * 200})`} opacity={marquee}>
        <rect x={-440} y={-90} width={880} height={180} rx={20} fill="#1D140C" stroke="#E6A93A" strokeWidth={6} />
        {Array.from({length: 22}, (_, i) => {
          const on = Math.floor(t * 8 + i) % 3 !== 0;
          const x = -420 + i * 40;
          return (
            <g key={i}>
              <circle cx={x} cy={-74} r={8} fill={on ? '#FFE39A' : '#6A5320'} />
              <circle cx={x} cy={74} r={8} fill={on ? '#6A5320' : '#FFE39A'} />
            </g>
          );
        })}
        <text x={0} y={-6} textAnchor="middle" fontFamily={fonts.display} fontWeight={700} fontSize={62} fill="#FFE9B8">El sobrino del mago</text>
        <text x={0} y={52} textAnchor="middle" fontFamily={fonts.sans} fontWeight={700} fontSize={30} fill="#E6A93A">GRETA GERWIG · NETFLIX</text>
      </g>
      {/* butacas */}
      {Array.from({length: 2}, (_, r) =>
        Array.from({length: 8}, (_, i) => (
          <g key={`${r}-${i}`} transform={`translate(${40 + i * 140 + r * 70} ${1330 + r * 120})`}>
            <circle cx={0} cy={-60} r={40} fill={r ? '#050304' : '#0E0909'} />
            <rect x={-62} y={-24} width={124} height={140} rx={30} fill={r ? '#050304' : '#0E0909'} />
          </g>
        )),
      )}
      {/* etiqueta de fecha */}
      <g transform={`translate(840 1180) rotate(-8) scale(${feb})`}>
        <rect x={-150} y={-60} width={300} height={120} rx={18} fill="#E6A93A" />
        <text x={0} y={-8} textAnchor="middle" fontFamily={fonts.sans} fontWeight={800} fontSize={30} fill="#2A1606">EN CINES</text>
        <text x={0} y={40} textAnchor="middle" fontFamily={fonts.sans} fontWeight={900} fontSize={46} fill="#2A1606">FEBRERO</text>
      </g>
    </svg>
  );
};

/** 12.6 – 18.8 s: estudio de grabación; el micrófono y la onda que se vuelve roja; comentarios. */
const S3 = ({t}: {t: number}) => {
  const lt = t - 12.6;
  const red = k(lt, 3.7, 4.4);
  const shake = red * Math.sin(t * 40) * 4;
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
      <Defs />
      <rect width={W} height={H} fill={red > 0.5 ? '#12060A' : '#0A0C14'} />
      <rect width={W} height={H} fill="#3A0A0A" opacity={red * 0.5} />
      {/* paneles acústicos */}
      {Array.from({length: 6}, (_, r) =>
        Array.from({length: 4}, (_, i) => <rect key={`${r}${i}`} x={30 + i * 260} y={60 + r * 250} width={240} height={230} rx={14} fill="#111522" opacity={0.9} />),
      )}
      {/* silueta del león detrás */}
      <g opacity={0.35 + red * 0.2}>
        <Lion t={t} x={540} y={720} s={1.05} glow={0.4 + red} />
      </g>
      <rect width={W} height={H} fill="#05070D" opacity={0.45} />
      {/* micrófono */}
      <g transform={`translate(${540 + shake} 960)`}>
        <rect x={-14} y={240} width={28} height={460} fill="url(#chrome)" />
        <path d="M-150 60 C -150 260 150 260 150 60" stroke="url(#chrome)" strokeWidth={22} fill="none" />
        <rect x={-110} y={-210} width={220} height={330} rx={110} fill="url(#chrome)" />
        {Array.from({length: 11}, (_, i) => <line key={i} x1={-96} x2={96} y1={-170 + i * 28} y2={-170 + i * 28} stroke="#2B3038" strokeWidth={5} />)}
        {Array.from({length: 7}, (_, i) => <line key={i} y1={-200} y2={110} x1={-84 + i * 28} x2={-84 + i * 28} stroke="#2B3038" strokeWidth={4} />)}
        <rect x={-120} y={-30} width={240} height={40} rx={10} fill="#C7A048" />
        <circle cx={0} cy={-10} r={10} fill={red > 0.3 ? '#FF3B30' : '#4CD964'} />
      </g>
      {/* onda de audio */}
      <g transform="translate(0 1330)">
        {Array.from({length: 54}, (_, i) => {
          const x = 30 + i * 19.5;
          const calm = 20 + 60 * Math.abs(Math.sin(t * 6 + i * 0.5)) * (0.6 + 0.4 * Math.sin(i * 0.3));
          const wild = 40 + 140 * Math.abs(Math.sin(t * 17 + i * 1.7));
          const h = calm * (1 - red) + wild * red;
          return <rect key={i} x={x} y={-h / 2} width={11} height={h} rx={5} fill={red > 0.4 ? '#FF4B3A' : '#F2A54A'} />;
        })}
      </g>
      {/* humo oscuro */}
      <g opacity={red * 0.8} filter="url(#blur20)">
        {Array.from({length: 7}, (_, i) => (
          <circle key={i} cx={200 + i * 120 + Math.sin(t + i) * 40} cy={1150 - ((t * 120 + i * 90) % 500)} r={90} fill="#2A0507" />
        ))}
      </g>
      {/* tarjetas de comentarios */}
      {[
        ['«Suena a la voz que le ponen a los demonios»', 'Larry Sanger, cofundador de Wikipedia', 16.2, 280],
        ['«Un gran error de la película»', 'Diseñador de The Gospel Coalition', 17.1, 470],
      ].map(([q, who, a, y], i) => {
        const p = k(t, a as number, (a as number) + 0.4, out);
        return (
          <g key={i} transform={`translate(${(1 - p) * (i ? -700 : 700)} ${y})`} opacity={p}>
            <rect x={70} y={0} width={940} height={160} rx={30} fill="#FFFFFF" />
            <circle cx={150} cy={80} r={46} fill="#D9D3C8" />
            <text x={220} y={70} fontFamily={fonts.sans} fontWeight={800} fontSize={33} fill="#1B1B1B">{q as string}</text>
            <text x={220} y={118} fontFamily={fonts.sans} fontWeight={500} fontSize={27} fill="#6B655C">{who as string}</text>
          </g>
        );
      })}
    </svg>
  );
};

/** 18.8 – 31.2 s: el estudio de Lewis en Oxford; su tinta dibuja al león; luego la cruz y el amanecer. */
const S4 = ({t}: {t: number}) => {
  const lt = t - 18.8;
  const ink = k(lt, 4.6, 7.0);
  const toCross = k(lt, 9.4, 10.1);
  const sunrise = k(lt, 11.2, 12.4, out);
  const lionPath =
    'M540 640 C 400 640 330 560 340 470 C 350 380 440 330 540 330 C 640 330 730 380 740 470 C 750 560 680 640 540 640 Z M 470 470 Q 500 455 520 470 M 560 470 Q 580 455 610 470 M 500 545 Q 540 575 580 545 M 520 510 L 560 510 L 540 530 Z';
  const mane = Array.from({length: 22}, (_, i) => {
    const a = (i / 22) * Math.PI * 2;
    return `M ${540 + Math.cos(a) * 200} ${485 + Math.sin(a) * 190} Q ${540 + Math.cos(a + 0.12) * 300} ${485 + Math.sin(a + 0.12) * 280} ${540 + Math.cos(a + 0.05) * 330} ${485 + Math.sin(a + 0.05) * 310}`;
  }).join(' ');
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
      <Defs />
      <g opacity={1 - toCross}>
        <rect width={W} height={H} fill="#1A1008" />
        {/* ventana gótica con Oxford de noche */}
        <g transform="translate(560 150)">
          <path d="M0 700 L0 220 Q 0 0 230 0 Q 460 0 460 220 L460 700 Z" fill="url(#night)" />
          <Stars t={t} n={25} top={300} />
          <circle cx={330} cy={150} r={46} fill="#FFF3D6" />
          <path d="M0 700 L0 520 L40 520 L40 430 L70 380 L100 430 L100 520 L180 520 L180 470 L230 330 L280 470 L280 520 L360 520 L360 440 L400 400 L440 440 L460 450 L460 700 Z" fill="#090B14" />
          <path d="M0 700 L0 220 Q 0 0 230 0 Q 460 0 460 220 L460 700" fill="none" stroke="#3A2414" strokeWidth={28} />
          <line x1={230} y1={0} x2={230} y2={700} stroke="#3A2414" strokeWidth={14} />
          <line x1={0} y1={350} x2={460} y2={350} stroke="#3A2414" strokeWidth={14} />
        </g>
        {/* estantería */}
        {Array.from({length: 5}, (_, r) => (
          <g key={r} transform={`translate(30 ${140 + r * 170})`}>
            <rect x={0} y={150} width={480} height={16} fill="#3A2414" />
            {Array.from({length: 11}, (_, i) => (
              <rect key={i} x={10 + i * 42} y={20 + rnd(r * 11 + i) * 40} width={34} height={130 - rnd(r * 11 + i) * 40} rx={4} fill={['#6B2A1E', '#2E4A3A', '#7A5A2A', '#2A3550', '#5A3A2A'][(i + r) % 5]} />
            ))}
          </g>
        ))}
        {/* lámpara y escritorio */}
        <circle cx={300} cy={1050} r={420} fill="#FFB858" opacity={0.18} filter="url(#blur20)" />
        <rect x={0} y={1180} width={W} height={760} fill="url(#wood)" />
        <path d="M260 1180 L 280 1010 L 330 1010 L 350 1180 Z" fill="#2B4A3A" />
        <path d="M200 1020 L 410 1020 L 360 940 L 250 940 Z" fill="#3D6B52" />
        {/* papel y tinta */}
        <g transform="translate(540 1260) rotate(-4)">
          <rect x={-200} y={-70} width={400} height={260} fill="#F2E6CC" />
          {Array.from({length: 6}, (_, i) => <line key={i} x1={-170} x2={-170 + 340 * Math.min(1, Math.max(0, lt * 0.3 - i * 0.4))} y1={-30 + i * 36} y2={-30 + i * 36} stroke="#3A2A1A" strokeWidth={4} />)}
        </g>
        {/* Lewis de perfil en contraluz */}
        <g transform={`translate(800 1190)`}>
          <path d="M-170 0 C -180 -220 -120 -330 10 -340 C 140 -330 180 -220 170 0 Z" fill="#0F0A07" />
          <circle cx={0} cy={-420} r={92} fill="#0F0A07" />
          <path d="M-88 -420 C -84 -500 84 -510 92 -430 C 60 -470 -40 -480 -88 -420 Z" fill="#1E1510" />
          {/* pipa */}
          <path d="M-84 -380 L -150 -372 L -150 -350 Q -170 -350 -170 -330 L -140 -330 L -140 -372" stroke="#0F0A07" strokeWidth={16} fill="#0F0A07" />
          {/* brazo que escribe */}
          <path d={`M-120 -200 Q -260 -140 ${-300 + Math.sin(t * 6) * 10} -70`} stroke="#0F0A07" strokeWidth={46} fill="none" strokeLinecap="round" />
          {/* humo */}
          {Array.from({length: 5}, (_, i) => {
            const p = (lt * 0.35 + i * 0.2) % 1;
            return <circle key={i} cx={-160 + Math.sin(p * 6 + i) * 30} cy={-360 - p * 420} r={20 + p * 40} fill="#D8D0C4" opacity={(1 - p) * 0.25} filter="url(#blur8)" />;
          })}
        </g>
        {/* la tinta dibuja al león y se eleva */}
        <g opacity={ink} transform={`translate(0 ${-ink * 60})`}>
          <circle cx={540} cy={485} r={360} fill="#FFC867" opacity={0.12 * ink} filter="url(#blur20)" />
          <path d={lionPath} stroke="#FFD27A" strokeWidth={10} fill="none" strokeLinecap="round" strokeDasharray={3000} strokeDashoffset={3000 * (1 - ink)} />
          <path d={mane} stroke="#FFB24A" strokeWidth={8} fill="none" strokeLinecap="round" strokeDasharray={9000} strokeDashoffset={9000 * (1 - k(lt, 5.4, 7.4))} />
          <Particles t={t} n={20} seed={40} rise={30} />
        </g>
        <rect width={W} height={H} fill="#000" opacity={0.15} />
      </g>
      {/* la colina con la cruz y el amanecer */}
      <g opacity={toCross}>
        <rect width={W} height={H} fill={sunrise > 0 ? 'url(#dawn)' : '#0E1020'} />
        <rect width={W} height={H} fill="#0E1020" opacity={1 - sunrise} />
        <Stars t={t} n={50} top={700} />
        <g opacity={sunrise}>
          <Rays t={t} cx={540} cy={1180} op={0.5} />
          <circle cx={540} cy={1180 - sunrise * 120} r={170} fill="#FFE6A8" />
        </g>
        <path d="M0 1280 C 250 1100 420 1060 540 1060 C 660 1060 830 1100 1080 1280 L1080 1920 L0 1920 Z" fill="#120C14" />
        <g transform="translate(540 1060)">
          <rect x={-16} y={-360} width={32} height={370} fill="#120C14" />
          <rect x={-130} y={-280} width={260} height={30} fill="#120C14" />
        </g>
        {/* tumba vacía con luz */}
        <g transform="translate(840 1380)" opacity={sunrise}>
          <path d="M-150 0 C -150 -170 150 -170 150 0 Z" fill="#2A2028" />
          <path d="M-80 0 C -80 -90 80 -90 80 0 Z" fill="#FFE6A8" />
          <circle cx={-200} cy={-50} r={80} fill="#3A2E36" />
        </g>
      </g>
    </svg>
  );
};

/** 31.2 – 38.3 s: el rollo de Apocalipsis 5:5 y el escudo dorado del León; luego la corona del que venció. */
const S5 = ({t}: {t: number}) => {
  const lt = t - 31.2;
  const unroll = k(lt, 1.6, 3.0);
  const win = k(lt, 6.0, 6.8, out);
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
      <Defs />
      <rect width={W} height={H} fill="#140C05" />
      <Rays t={t} cx={540} cy={640} op={0.25 + win * 0.35} />
      <Particles t={t} n={45} rise={40} seed={70} />
      {/* escudo con el león */}
      <g transform={`translate(540 640) scale(${0.9 + win * 0.08})`}>
        <path d="M0 -330 L 280 -230 C 280 50 180 230 0 330 C -180 230 -280 50 -280 -230 Z" fill="url(#gold)" />
        <path d="M0 -300 L 250 -212 C 250 40 160 205 0 296 C -160 205 -250 40 -250 -212 Z" fill="#2A1606" />
        <Lion t={t} x={0} y={10} s={0.5} glow={0.3} />
      </g>
      {/* corona */}
      <g transform={`translate(540 ${250 - (1 - win) * 100}) scale(${win})`} opacity={win}>
        <path d="M-150 60 L -170 -60 L -85 0 L 0 -90 L 85 0 L 170 -60 L 150 60 Z" fill="url(#gold)" />
        <rect x={-155} y={55} width={310} height={30} rx={6} fill="#C98A2A" />
        {[-110, 0, 110].map((x) => <circle key={x} cx={x} cy={70} r={10} fill="#B3261E" />)}
      </g>
      {/* rollo */}
      <g transform="translate(540 1220)">
        <rect x={-460 * unroll} y={-150} width={920 * unroll} height={300} fill="url(#parch)" />
        <rect x={-480 - (1 - unroll) * -480 * 0 - 460 * unroll - 20} y={-175} width={40} height={350} rx={20} fill="#7A4A1E" />
        <rect x={460 * unroll - 20} y={-175} width={40} height={350} rx={20} fill="#7A4A1E" />
        <g opacity={k(lt, 2.6, 3.2)}>
          <text x={0} y={-50} textAnchor="middle" fontFamily={fonts.display} fontStyle="italic" fontWeight={600} fontSize={56} fill="#3A220C">«El León de la tribu</text>
          <text x={0} y={22} textAnchor="middle" fontFamily={fonts.display} fontStyle="italic" fontWeight={600} fontSize={56} fill="#3A220C">de Judá… ha vencido»</text>
          <text x={0} y={100} textAnchor="middle" fontFamily={fonts.sans} fontWeight={700} fontSize={32} fill="#7A4A1E">Apocalipsis 5:5</text>
        </g>
      </g>
    </svg>
  );
};

/** 38.3 – 50.7 s: el ropero se abre a la nieve; los niños ante el león; luego vuelven a nuestro mundo al amanecer. */
const S6 = ({t}: {t: number}) => {
  const lt = t - 38.3;
  const doors = k(lt, 0.3, 2.4);
  const meet = k(lt, 5.6, 6.6);
  const home = k(lt, 9.0, 10.0);
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
      <Defs />
      {/* el ropero */}
      <g opacity={1 - meet}>
        <rect width={W} height={H} fill="#120B08" />
        <rect x={0} y={1500} width={W} height={420} fill="#22150D" />
        <g transform="translate(540 960)">
          <rect x={-360} y={-640} width={720} height={1180} rx={24} fill="url(#wood)" />
          <path d="M-380 -640 Q 0 -760 380 -640 L 360 -600 L -360 -600 Z" fill="#4A2A16" />
          {/* interior: bosque nevado */}
          <svg x={-320} y={-580} width={640} height={1080} viewBox="0 0 640 1080">
            <rect width={640} height={1080} fill="#BFD4E6" />
            <rect width={640} height={1080} fill="#FFFFFF" opacity={0.25} />
            {Array.from({length: 7}, (_, i) => (
              <path key={i} d={`M${i * 100 - 20} 900 L ${i * 100 + 40} ${520 - (i % 3) * 60} L ${i * 100 + 100} 900 Z`} fill={i % 2 ? '#6C8BA3' : '#8BA6BA'} />
            ))}
            <rect x={300} y={520} width={14} height={420} fill="#2A2A2A" />
            <rect x={286} y={490} width={42} height={50} rx={6} fill="#FFD27A" />
            <circle cx={307} cy={515} r={70} fill="#FFD27A" opacity={0.35} filter="url(#blur20)" />
            <rect y={900} width={640} height={180} fill="#F4F8FC" />
          </svg>
          {/* puertas */}
          <g transform={`translate(-320 0) scale(${1 - doors * 0.85} 1)`}>
            <rect x={0} y={-580} width={320} height={1080} fill="url(#wood)" stroke="#2A170B" strokeWidth={8} />
            <rect x={40} y={-520} width={240} height={420} rx={20} fill="none" stroke="#2A170B" strokeWidth={8} />
            <rect x={40} y={-40} width={240} height={480} rx={20} fill="none" stroke="#2A170B" strokeWidth={8} />
            <circle cx={290} cy={-60} r={14} fill="#C98A2A" />
          </g>
          <g transform={`translate(320 0) scale(${-(1 - doors * 0.85)} 1)`}>
            <rect x={0} y={-580} width={320} height={1080} fill="url(#wood)" stroke="#2A170B" strokeWidth={8} />
            <rect x={40} y={-520} width={240} height={420} rx={20} fill="none" stroke="#2A170B" strokeWidth={8} />
            <rect x={40} y={-40} width={240} height={480} rx={20} fill="none" stroke="#2A170B" strokeWidth={8} />
            <circle cx={290} cy={-60} r={14} fill="#C98A2A" />
          </g>
        </g>
        <g opacity={doors}><Snow t={t} n={70} /></g>
      </g>
      {/* los niños ante el león en la nieve */}
      <g opacity={meet * (1 - home)}>
        <rect width={W} height={H} fill="#AFC6DA" />
        <circle cx={540} cy={700} r={500} fill="#FFE9B8" opacity={0.45} filter="url(#blur20)" />
        {Array.from({length: 9}, (_, i) => (
          <path key={i} d={`M${i * 140 - 80} 1250 L ${i * 140} ${760 - (i % 3) * 90} L ${i * 140 + 80} 1250 Z`} fill={i % 2 ? '#6C8BA3' : '#56748C'} />
        ))}
        <path d="M0 1200 C 300 1150 700 1170 1080 1210 L1080 1920 L0 1920 Z" fill="#F4F8FC" />
        <Lion t={t} x={540} y={760} s={0.62} glow={1.1} body />
        <Kid t={t} x={360} y={1430} s={0.95} coat="#8E2F25" />
        <Kid t={t} x={700} y={1450} s={0.82} coat="#2F4E7A" hair="#C58B4E" bob={1} />
        <Snow t={t} n={90} />
      </g>
      {/* de vuelta en nuestro mundo */}
      <g opacity={home}>
        <rect width={W} height={H} fill="url(#dawn)" />
        <Rays t={t} cx={540} cy={1050} op={0.4} />
        <circle cx={540} cy={1050} r={150} fill="#FFE6A8" />
        {Array.from({length: 14}, (_, i) => {
          const h = 180 + rnd(i + 200) * 360;
          return <rect key={i} x={i * 80 - 10} y={1240 - h} width={74} height={h + 40} fill="#2A1E36" />;
        })}
        {Array.from({length: 40}, (_, i) => <rect key={i} x={10 + (i % 14) * 80} y={1100 + Math.floor(i / 14) * 50} width={14} height={20} fill="#FFD27A" opacity={rnd(i + 300) > 0.5 ? 0.8 : 0} />)}
        <path d="M0 1260 C 300 1220 700 1230 1080 1270 L1080 1920 L0 1920 Z" fill="#1A1222" />
        <Kid t={t} x={400} y={1430} s={0.95} coat="#8E2F25" />
        <Kid t={t} x={680} y={1450} s={0.92} coat="#2F4E7A" hair="#C58B4E" bob={1} />
      </g>
    </svg>
  );
};

/** 50.7 – 55.9 s: la cinta de la película pasa y se deshace; queda el león, brillante. */
const S7 = ({t}: {t: number}) => {
  const lt = t - 50.7;
  const burn = k(lt, 2.6, 3.4);
  const shine = k(lt, 2.8, 4.2, out);
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
      <Defs />
      <rect width={W} height={H} fill="#07050A" />
      <g opacity={shine}>
        <Rays t={t} cx={540} cy={860} op={0.5} n={24} />
        <Lion t={t} x={540} y={760} s={0.82 + shine * 0.05} glow={1.4} body />
        <Particles t={t} n={50} rise={50} seed={90} />
      </g>
      {/* cinta */}
      <g opacity={1 - burn} transform={`translate(${-((lt * 380) % 300)} 0)`}>
        <rect x={-100} y={620} width={1500} height={460} fill="#111" />
        {Array.from({length: 26}, (_, i) => (
          <g key={i}>
            <rect x={-80 + i * 60} y={640} width={30} height={30} rx={6} fill="#2A2A2A" />
            <rect x={-80 + i * 60} y={1030} width={30} height={30} rx={6} fill="#2A2A2A" />
          </g>
        ))}
        {Array.from({length: 5}, (_, i) => (
          <g key={i} transform={`translate(${-60 + i * 300} 690)`}>
            <rect width={270} height={320} fill="#2B2238" />
            <g transform="translate(135 170) scale(0.28)">
              <Lion t={t} x={0} y={0} glow={0} />
            </g>
            <rect width={270} height={320} fill="#6A4A8A" opacity={0.25} />
          </g>
        ))}
      </g>
    </svg>
  );
};

/** 55.9 – 58 s: cierre con la llama de Zarza. */
export const S8 = ({t}: {t: number}) => {
  const p = k(t, 55.9, 56.5, out);
  return (
    <AbsoluteFill style={{background: c.night, alignItems: 'center', justifyContent: 'center', opacity: p}}>
      <div style={{transform: `scale(${0.9 + 0.1 * p})`, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 30}}>
        <Llama size={300} start={Math.round(55.9 * FPS)} />
        <div style={{fontFamily: fonts.display, fontWeight: 600, fontSize: 84, color: c.text, textAlign: 'center', lineHeight: 1.05}}>
          Envíaselo a quien
          <br />
          va a verla
        </div>
        <div style={{fontFamily: fonts.sans, fontWeight: 700, fontSize: 40, color: c.warm}}>Apocalipsis 5 en Zarza</div>
      </div>
    </AbsoluteFill>
  );
};

const SCENES: {a: number; b: number; C: (p: {t: number}) => React.ReactElement; title?: [string, string?]; ta?: number; tb?: number}[] = [
  {a: 0, b: 7.45, C: S1, title: ['Le cambiaron la voz al león', 'LA NUEVA NARNIA']},
  {a: 7.45, b: 12.6, C: S2},
  {a: 12.6, b: 18.8, C: S3, title: ['Aslan, con la voz de Meryl Streep', 'NETFLIX · FEBRERO'], tb: 16.2},
  {a: 18.8, b: 31.25, C: S4, title: ['Así sería Cristo en un mundo como Narnia', 'C. S. LEWIS, OXFORD'], ta: 25.8},
  {a: 31.25, b: 38.3, C: S5},
  {a: 38.3, b: 50.7, C: S6, title: ['En nuestro mundo tiene otro nombre', 'LO QUE CASI NADIE DICE'], ta: 44.1},
  {a: 50.7, b: 55.9, C: S7, title: ['No puede cambiar quién es Él']},
  {a: 55.9, b: 58.5, C: S8},
];

export const NarniaB = () => {
  const f = useCurrentFrame();
  const t = f / FPS;
  const X = 0.35;
  return (
    <AbsoluteFill style={{background: '#000'}}>
      <Audio src={staticFile('narnia/voz.m4a')} />
      {SCENES.map(({a, b, C, title, ta, tb}, i) => {
        if (t < a - X || t > b + X) return null;
        const op = Math.min(k(t, a - X, a + 0.05), 1 - k(t, b - 0.05, b + X));
        const zoom = 1 + 0.04 * k(t, a, b, (x) => x);
        return (
          <AbsoluteFill key={i} style={{opacity: i === 0 ? Math.min(1, 1 - k(t, b - 0.05, b + X)) : op, transform: `scale(${zoom})`}}>
            <C t={t} />
            {title && <Title t={t} a={ta ?? a + 0.1} b={tb ?? b} text={title[0]} kicker={title[1]} />}
          </AbsoluteFill>
        );
      })}
      {t < 55.9 && <Caption t={t} />}
    </AbsoluteFill>
  );
};
