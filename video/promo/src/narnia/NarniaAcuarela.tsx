import React from 'react';
import {AbsoluteFill, Audio, Easing, OffthreadVideo, Sequence, staticFile, useCurrentFrame} from 'remotion';
import {Caption, k, out, Particles, rnd, S8, Snow, NARNIA_FRAMES} from './NarniaB';
import {c, fonts} from '../theme';
import o2 from './objetos/s2.json';
import o3 from './objetos/s3.json';
import o4a from './objetos/s4a.json';
import o4b from './objetos/s4b.json';
import o5 from './objetos/s5.json';
import o6a from './objetos/s6a.json';
import o6b from './objetos/s6b.json';

/** Objetos recortados con SAM 2.1: cada uno con su plano de profundidad y su movimiento. */
type Obj = {id: string; anim: string; pivote?: number[]; archivo: string; x: number; y: number; w: number; h: number; capa: number};
const OBJETOS: Record<string, Obj[]> = {s2: o2, s3: o3, s4a: o4a, s4b: o4b, s5: o5, s6a: o6a, s6b: o6b};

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
  /** fondo sin el sujeto (relleno) y sujeto recortado que se mueve por delante */
  fondo?: string;
  frente?: string;
  /** animación propia de la escena: dentro del encuadre (lt = segundos desde que empieza) */
  Vida?: (p: {lt: number; t: number}) => React.ReactElement | null;
  /** cuánto más rápido se mueve el frente que el fondo (profundidad) */
  prof?: number;
  /** plano de profundidad que queda quieto (0 lejos – 1 cerca); el resto gira alrededor */
  foco?: number;
  /** profundidad del sujeto recortado (0–1) */
  zFrente?: number;
  /** toma animada por IA (veo 3.1 lite desde la misma acuarela) en vez de la imagen quieta */
  clip?: string;
};



/* ───────────── vida propia de cada escena (coordenadas de la pintura 1080×1920) ───────────── */

const img = (f: string) => staticFile(`acuarela/${f}`);
const pulso = (t: number, v = 1, fase = 0) => 0.5 + 0.5 * Math.sin(t * v + fase);

/** Cine: la pantalla parpadea como película, el haz del proyector tiembla y la sala se enciende. */
const VidaCine = ({lt}: {lt: number; t: number}) => {
  const parpadeo = 0.55 + 0.25 * pulso(lt, 23) * pulso(lt, 7, 1) + 0.2 * pulso(lt, 3);
  return (
    <g>
      <rect x={300} y={470} width={390} height={330} fill="#FFF3D6" opacity={0.35 * parpadeo} style={{mixBlendMode: 'screen'}} filter="url(#soft)" />
      <polygon points="930,330 300,480 300,800 930,345" fill="url(#luzGrad)" opacity={0.18 + 0.12 * parpadeo} style={{mixBlendMode: 'screen'}} />
      <circle cx={930} cy={335} r={40 + 8 * parpadeo} fill="url(#bBlanco)" opacity={0.6} style={{mixBlendMode: 'screen'}} />
      {/* motas dentro del haz */}
      {Array.from({length: 40}, (_, i) => {
        const u = (rnd(i) + lt * 0.05 * (0.5 + rnd(i + 3))) % 1;
        const x = 930 - u * 630;
        const y = 335 + u * (150 + rnd(i + 9) * 300) + Math.sin(lt + i) * 8;
        return <circle key={i} cx={x} cy={y} r={1.5 + rnd(i + 1) * 2.5} fill="#FFF1C9" opacity={0.5 * pulso(lt, 2, i)} />;
      })}
    </g>
  );
};

/** Estudio: humo de pipa que sube, lámpara que respira, ventanas que titilan y tinta que escribe. */
const VidaOxford = ({lt}: {lt: number; t: number}) => (
  <g>
    <circle cx={620} cy={760} r={190 + 15 * pulso(lt, 2.2)} fill="url(#bCalido)" opacity={0.22 + 0.08 * pulso(lt, 3.1)} style={{mixBlendMode: 'screen'}} />
    {[0, 1, 2].map((j) => (
      <circle key={j} cx={150 + j * 70} cy={660} r={22} fill="url(#bCalido)" opacity={0.25 + 0.25 * pulso(lt, 1.3 + j * 0.4, j * 2)} style={{mixBlendMode: 'screen'}} />
    ))}
    {/* humo */}
    {Array.from({length: 14}, (_, i) => {
      const u = (lt * 0.22 + i / 14) % 1;
      const x = 612 + Math.sin(u * 7 + i) * 30 * u + u * 40;
      const y = 1110 - u * 420;
      return <circle key={i} cx={x} cy={y} r={10 + u * 45} fill="#F4EDE2" opacity={0.28 * (1 - u) * Math.min(1, u * 6)} filter="url(#humo)" />;
    })}
    {/* renglón que se escribe sobre la hoja */}
    <path d="M330 1235 q 20 -14 40 0 t 40 0 t 40 0 t 40 0 t 40 0 t 40 0" fill="none" stroke="#3B2A1C" strokeWidth={3} strokeLinecap="round" opacity={0.7}
      strokeDasharray={260} strokeDashoffset={260 * (1 - k(lt, 1.2, 5.5, (x) => x))} transform="rotate(14 430 1235)" />
  </g>
);

/** Mesa de piedra: unida, tiembla en «morir» y se parte en «resucitar», con un golpe de luz. */
const VidaMesa = ({lt, t}: {lt: number; t: number}) => {
  const temblor = k(t, 29.3, 29.6) * (1 - k(t, 30.2, 30.4)) * Math.sin(t * 70) * 6;
  const abre = k(t, 30.25, 30.9, out);
  const luz = k(t, 30.2, 30.6) * (1 - 0.6 * k(t, 31.0, 32.0));
  const izq = `polygon(0 0, 580px 0, 575px 800px, 665px 1060px, 575px 1100px, 575px 1920px, 0 1920px)`;
  const der = `polygon(580px 0, 1080px 0, 1080px 1920px, 575px 1920px, 575px 1100px, 665px 1060px, 575px 800px)`;
  return (
    <g>
      <g style={{mixBlendMode: 'screen'}} opacity={luz}>
        <circle cx={620} cy={900} r={160 + 400 * abre} fill="url(#bBlanco)" opacity={0.9} />
        <Rayos cx={620} cy={900} op={0.6} t={lt} />
      </g>
      <g transform={`translate(${22 * (1 - abre) - 34 * abre + temblor} ${6 * abre}) rotate(${-3 * abre} 330 1100)`}>
        <image href={img('s4b-mesa-frente.png')} x={0} y={0} width={W} height={H} style={{clipPath: izq}} />
      </g>
      <g transform={`translate(${-22 * (1 - abre) + 40 * abre - temblor} ${-4 * abre}) rotate(${3 * abre} 820 1100)`}>
        <image href={img('s4b-mesa-frente.png')} x={0} y={0} width={W} height={H} style={{clipPath: der}} />
      </g>
    </g>
  );
};

/** León de Judá: sube a la cima, con un halo de sol detrás que gira despacio. */
const VidaJuda = ({lt}: {lt: number; t: number}) => {
  const sube = k(lt, -0.6, 1.8, out);
  return (
    <g>
      <g style={{mixBlendMode: 'screen'}}>
        <circle cx={760} cy={470} r={220 + 20 * pulso(lt, 1.5)} fill="url(#bSol)" opacity={0.35 * sube} />
        <Rayos cx={760} cy={470} op={0.35 * sube} t={lt} />
      </g>
      <g transform={`translate(0 ${18 * (1 - sube)}) scale(1 ${1 + 0.008 * Math.sin(lt * 2.4)})`} style={{transformOrigin: '760px 740px'}} >
        <image href={img('s5-juda-frente.png')} x={0} y={0} width={W} height={H} />
      </g>
    </g>
  );
};

/** Ropero: luz fría que respira adentro y nieve que sale hacia nosotros. */
const VidaRopero = ({lt}: {lt: number; t: number}) => (
  <g>
    <image href={img('s6a-ropero-frente.png')} x={0} y={0} width={W} height={H} />
    <ellipse cx={700} cy={880} rx={170} ry={330} fill="url(#bFrio)" opacity={0.18 + 0.12 * pulso(lt, 1.7)} style={{mixBlendMode: 'screen'}} />
    {Array.from({length: 70}, (_, i) => {
      const u = (lt * 0.35 + rnd(i)) % 1;
      const ang = -2.4 + rnd(i + 4) * 3.2;
      const d = u * u * 1100;
      const x = 700 + Math.cos(ang) * d * 0.8 + Math.sin(lt * 2 + i) * 12;
      const y = 900 + Math.sin(ang) * d * 0.5 + d * 0.35;
      return <circle key={i} cx={x} cy={y} r={2 + u * 9} fill="#FFFFFF" opacity={0.85 * Math.min(1, u * 5) * (1 - u * 0.5)} />;
    })}
  </g>
);

/** Tumba: la piedra rueda y se aparta; sale la luz de la entrada. */
const VidaTumba = ({lt, t}: {lt: number; t: number}) => {
  const rueda = k(t, 44.6, 46.4, Easing.bezier(0.5, 0, 0.3, 1));
  const dx = -150 * (1 - rueda);
  const dy = -260 * (1 - rueda);
  const giro = 28 * rueda;
  const luz = k(t, 45.4, 47.2);
  return (
    <g>
      <g style={{mixBlendMode: 'screen'}} opacity={luz}>
        <ellipse cx={725} cy={640} rx={110 + 30 * pulso(lt, 1.6)} ry={260} fill="url(#bBlanco)" opacity={0.85} />
        <Rayos cx={725} cy={640} op={0.45} t={lt} />
      </g>
      <g transform={`translate(${dx} ${dy}) rotate(${giro} 793 1062)`}>
        <image href={img('s6b-tumba-frente.png')} x={0} y={0} width={W} height={H} />
      </g>
    </g>
  );
};

/** Micrófono por delante; la sombra del león respira en la pared y tiembla en «demonio». */
const VidaVoz = ({lt, t}: {lt: number; t: number}) => {
  const golpe = k(t, 17.85, 18.0) * (1 - k(t, 18.4, 18.9));
  return (
    <g transform={`translate(${Math.sin(t * 60) * 5 * golpe} 0)`}>
      <image href={img('s3-voz-frente.png')} x={0} y={0} width={W} height={H} />
      <rect width={W} height={H} fill="#5A0E06" opacity={0.28 * golpe} style={{mixBlendMode: 'multiply'}} />
      <circle cx={130} cy={130} r={150 + 20 * pulso(lt, 9) * pulso(lt, 3)} fill="url(#bCalido)" opacity={0.25} style={{mixBlendMode: 'screen'}} />
    </g>
  );
};

/** Rayos que salen de un punto y giran despacio. */
const Rayos = ({cx, cy, op, t}: {cx: number; cy: number; op: number; t: number}) => (
  <g opacity={op}>
    {Array.from({length: 16}, (_, i) => {
      const a = (i / 16) * Math.PI * 2 + t * 0.12;
      const p = (d: number) => `${cx + Math.cos(a + d) * 1400},${cy + Math.sin(a + d) * 1400}`;
      return <polygon key={i} points={`${cx},${cy} ${p(-0.06)} ${p(0.06)}`} fill="#FFE7B0" opacity={0.35} />;
    })}
  </g>
);

const ESCENAS: Escena[] = [
  {img: 's1-leon', clip: 'clip-leon.mp4', a: 0, b: 7.45, from: [1.04, 0, 0], to: [1.06, 0, 0], fx: [], bleed: [0.5, 0.4], title: ['Le cambiaron la voz al león', 'LA NUEVA NARNIA']},
  {img: 's2-cine', foco: 0.35, a: 7.45, b: 12.6, from: [1.02, 0, -40], to: [1.26, -40, 60], fx: ['dust'], Vida: VidaCine, bleed: [0.5, 0.3]},
  {img: 's3-voz', fondo: 's3-voz-fondo.jpg', frente: 's3-voz-frente.png', foco: 0.6, zFrente: 0.85, Vida: VidaVoz, a: 12.6, b: 18.8, from: [1.04, 20, 0], to: [1.16, -20, 40], fx: ['gold'], bleed: [0.3, 0.6], title: ['Aslan, con la voz de Meryl Streep', 'NETFLIX · FEBRERO'], tb: 16.2},
  {img: 's4a-oxford', foco: 0.6, Vida: VidaOxford, a: 18.8, b: 25.8, from: [1.22, 0, -110], to: [1.04, 0, 60], fx: ['dust'], bleed: [0.6, 0.55]},
  {img: 's4b-mesa', fondo: 's4b-mesa-fondo.jpg', frente: 's4b-mesa-frente.png', foco: 0.5, zFrente: 0.6, Vida: VidaMesa, a: 25.8, b: 31.25, from: [1.14, 0, 50], to: [1.03, 0, 0], fx: ['gold'], bleed: [0.5, 0.35], title: ['Así sería Cristo en un mundo como Narnia', 'C. S. LEWIS, OXFORD'], ta: 25.9},
  {img: 's5-juda', fondo: 's5-juda-fondo.jpg', frente: 's5-juda-frente.png', foco: 0.4, zFrente: 0.4, Vida: VidaJuda, a: 31.25, b: 38.3, from: [1.03, 0, 30], to: [1.15, 0, -40], fx: ['gold'], bleed: [0.5, 0.7]},
  {img: 's6a-ropero', fondo: 's6a-ropero-fondo.jpg', frente: 's6a-ropero-frente.png', foco: 0.5, zFrente: 0.6, Vida: VidaRopero, a: 38.3, b: 44.1, from: [1.02, 0, 0], to: [1.2, 0, 20], fx: [], bleed: [0.5, 0.5]},
  {img: 's6b-tumba', fondo: 's6b-tumba-fondo.jpg', frente: 's6b-tumba-frente.png', foco: 0.5, zFrente: 0.65, Vida: VidaTumba, a: 44.1, b: 50.7, from: [1.04, 0, 0], to: [1.16, 0, 30], fx: ['dust'], bleed: [0.5, 0.45], title: ['En nuestro mundo tiene otro nombre', 'LO QUE CASI NADIE DICE'], ta: 44.2},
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

const CAPAS = 6;

/** Un plano de profundidad z (0 lejos, 1 cerca) con su propio paralaje, acercamiento y respiración. */
const Plano = ({z, s, x, y, foco, cx, cy, t, children}: {z: number; s: number; x: number; y: number; foco: number; cx: number; cy: number; t: number; children: React.ReactNode}) => {
  const d = z - foco;
  // lo cercano se acerca más rápido que lo lejano (travelling hacia dentro) y todo lleva un margen para no ver bordes
  const sc = s + (s - 1) * d * 1.8 + 0.09 + d * 0.05;
  const tx = x * (1 + d * 1.4) + cx * d + Math.sin(t * 0.7 + z * 4) * 4 * z;
  const ty = y * (1 + d * 1.4) + cy * d + Math.sin(t * 0.9 + z * 6) * 5 * z;
  return <g transform={`translate(${W / 2 + tx} ${H / 2 + ty}) scale(${sc}) translate(${-W / 2} ${-H / 2})`}>{children}</g>;
};

const fase = (id: string) => [...id].reduce((a, ch) => a + ch.charCodeAt(0), 0) * 0.37;

const Objeto = ({o, esc, t}: {o: Obj; esc: string; t: number}) => {
  const ph = fase(o.id);
  const [pa, pb] = o.pivote ?? [0.5, 1];
  const px = o.x + o.w * pa;
  const py = o.y + o.h * pb;
  const img = <image href={staticFile(`acuarela/obj/${o.archivo}`)} x={o.x} y={o.y} width={o.w} height={o.h} />;
  const giro = (deg: number) => `rotate(${deg} ${px} ${py})`;
  const sesgo = (sx: number, sy = 1) => `translate(${px} ${py}) skewX(${sx}) scale(1 ${sy}) translate(${-px} ${-py})`;
  const brilloCirc = (col: string, r: number, op: number) => <circle cx={o.x + o.w / 2} cy={o.y + o.h / 2} r={r} fill={`url(#${col})`} opacity={op} style={{mixBlendMode: 'screen'}} />;
  switch (o.anim) {
    case 'mecer':
      return <g transform={giro(Math.sin(t * 1.1 + ph) * 2.2 + Math.sin(t * 2.7 + ph) * 0.6)}>{img}</g>;
    case 'pendulo':
      return <g transform={giro(Math.sin(t * 1.3 + ph) * 1.6)}>{img}</g>;
    case 'pasto':
      return <g transform={sesgo(Math.sin(t * 1.7 + ph) * 3.5 + Math.sin(t * 3.1 + ph) * 1.2)}>{img}</g>;
    case 'papel':
      return <g transform={`${giro(Math.sin(t * 0.9 + ph) * 0.8)} ${sesgo(0, 1 + Math.sin(t * 1.3 + ph) * 0.01)}`}>{img}</g>;
    case 'tela':
      return <g transform={sesgo(Math.sin(t * 0.8 + ph) * 1.4, 1 + Math.sin(t * 1.1 + ph) * 0.012)}>{img}</g>;
    case 'rodar':
      return <g transform={`translate(${Math.sin(t * 0.6 + ph) * 10} 0) ${giro(Math.sin(t * 0.6 + ph) * 2)}`}>{img}</g>;
    case 'respirar': {
      const sc = 1 + Math.sin(t * 1.5 + ph) * 0.006;
      return <g transform={`translate(${px} ${py}) scale(${sc}) translate(${-px} ${-py})`}>{img}</g>;
    }
    case 'vibrar': {
      const f = Math.floor(t * 24);
      return <g transform={`translate(${(rnd(f) - 0.5) * 2.4} ${(rnd(f + 99) - 0.5) * 2.4})`}>{img}</g>;
    }
    case 'titilar':
      return (
        <g>
          {img}
          {brilloCirc('bCalido', o.w * 1.6, 0.35 + 0.25 * Math.sin(t * 7 + ph) * Math.sin(t * 2.3 + ph))}
        </g>
      );
    case 'brillo':
      return (
        <g>
          {img}
          {brilloCirc('bBlanco', o.w * 1.3, 0.3 + 0.2 * Math.sin(t * 1.2 + ph))}
        </g>
      );
    default:
      return img;
  }
};

const Capa = ({e, t, i}: {e: Escena; t: number; i: number}) => {
  // movimiento continuo desde un poco antes de entrar hasta un poco después de salir
  const p = k(t, e.a - BLEED, e.b + BLEED, (x) => x);
  const s = e.from[0] + (e.to[0] - e.from[0]) * p;
  const x = e.from[1] + (e.to[1] - e.from[1]) * p;
  const y = e.from[2] + (e.to[2] - e.from[2]) * p;
  // la mancha que la descubre
  const r = i === 0 ? 3000 : 1900 * k(t, e.a - BLEED * 0.6, e.a + BLEED * 0.5);
  const lt = t - e.a;
  // vaivén de cámara en mano, muy leve
  const rot = Math.sin(t * 0.35 + i) * 0.5;
  // la cámara orbita despacio: lo cercano y lo lejano se cruzan alrededor del foco
  const foco = e.foco ?? 0.5;
  const cam = {s, x, y, foco, cx: 60 * Math.sin(t * 0.42 + i * 1.3), cy: 24 * Math.sin(t * 0.31 + i), t};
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
        {[['bCalido', '#FFE2A0'], ['bBlanco', '#FFF1C9'], ['bFrio', '#DCEBFF'], ['bSol', '#FFE7B0']].map(([id, col]) => (
          <radialGradient key={id} id={id}>
            <stop offset="0" stopColor={col} stopOpacity={1} />
            <stop offset="0.45" stopColor={col} stopOpacity={0.55} />
            <stop offset="1" stopColor={col} stopOpacity={0} />
          </radialGradient>
        ))}
        <filter id="humo" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation={14} />
        </filter>
        <filter id="soft">
          <feGaussianBlur stdDeviation={1.5} />
        </filter>
      </defs>
      <g mask={`url(#mancha${i})`} transform={`rotate(${rot} ${W / 2} ${H / 2})`}>
        <g transform={`translate(${W / 2 + x} ${H / 2 + y}) scale(${s}) translate(${-W / 2} ${-H / 2})`}>
          {e.clip && (
            <foreignObject x={0} y={0} width={W} height={H}>
              <Sequence from={Math.max(0, Math.round((e.a - BLEED) * FPS))} layout="none">
                <OffthreadVideo src={staticFile(`acuarela/${e.clip}`)} muted playbackRate={0.92} style={{width: W, height: H, objectFit: 'cover'}} />
              </Sequence>
            </foreignObject>
          )}
        </g>
        {/* seis planos por profundidad: cada uno se mueve a su ritmo alrededor del plano en foco */}
        {!e.clip &&
          Array.from({length: CAPAS}, (_, j) => (
            <Plano key={j} z={j / (CAPAS - 1)} {...cam}>
              <image href={staticFile(`acuarela/capas/${e.img.split('-')[0]}-c${j}.webp`)} x={0} y={0} width={W} height={H} preserveAspectRatio="none" />
              {(OBJETOS[e.img.split('-')[0]] ?? []).filter((o) => o.capa === j).map((o) => (
                <Objeto key={o.id} o={o} esc={e.img} t={t} />
              ))}
            </Plano>
          ))}
        {/* sin recorte, la vida de la escena va pegada al plano en foco, encima de todo */}
        {e.Vida && !e.frente && !e.clip && (
          <Plano z={foco} {...cam}>
            <e.Vida lt={lt} t={t} />
          </Plano>
        )}
        {e.frente && (
          <Plano z={e.zFrente ?? 0.8} {...cam}>
            {e.Vida ? <e.Vida lt={lt} t={t} /> : <image href={staticFile(`acuarela/${e.frente}`)} x={0} y={0} width={W} height={H} />}
          </Plano>
        )}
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
