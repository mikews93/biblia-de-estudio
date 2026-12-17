import { ComponentRef, useEffect, useRef, useState } from 'react';
import { LayoutChangeEvent, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { Avatar, personaColor } from '@/components/Avatar';
import Retrato from '@/components/Retrato';

import { Persona, Personas, hermanosDe, relacion } from '@/lib/genealogia';
import { Colors, serif } from '@/lib/theme';

import { t } from '@/lib/i18n';
type Props = {
  persona: Persona;
  all: Personas;
  colors: Colors;
  onSelect: (id: number) => void;
  /** La ficha con retrato en acuarela de una persona, si la tiene: su medallón lleva el retrato. */
  retrato?: (id: number) => string | undefined;
};

// Cada persona es un medallón con su nombre debajo, como en un árbol ilustrado
const W = 104;
const H = 112;
const GX = 8;
const GY = 34;
const PAD = 10;
/** Centro vertical de los medallones dentro de su caja (el de la persona es más grande). */
const MC = 40;
const M = 56;
const MF = 80;
/** Máximo de hermanos, cónyuges e hijos que se dibujan (menos en el teléfono); el resto aparece como «+N» y en las listas. */
const LIMITS = { narrow: { sibs: 1, spouses: 1, kids: 3 }, wide: { sibs: 3, spouses: 2, kids: 5 } };

type Node = { key: string; x: number; row: number; label: string; persona?: Persona; focus?: boolean };

/** Árbol familiar centrado en una persona: abuelos, padres, hermanos, cónyuges e hijos. */
export default function FamilyTree({ persona, all, colors, onSelect, retrato }: Props) {
  const [width, setWidth] = useState(0);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const { sibs: MAX_SIBS, spouses: MAX_SPOUSES, kids: MAX_KIDS } = width && width < 560 ? LIMITS.narrow : LIMITS.wide;
  const get = (ids: number[]) => ids.map((id) => all.get(id)).filter((p): p is Persona => !!p);

  const parents = get([...persona.padres, ...persona.madres]).slice(0, 2);
  const sibs = get(hermanosDe(persona, all));
  // Primero los más nombrados en la Biblia (Sara antes que Cetura); la fuente no da el orden de nacimiento
  const byMentions = (a: Persona, b: Persona) => b.versiculos - a.versiculos;
  const spouses = get(persona.conyuges).sort(byMentions);
  const kids = get(persona.hijos).sort(byMentions);
  const grand = parents.map((p) => get([...p.padres, ...p.madres]).slice(0, 2));

  const hasGrand = grand.some((g) => g.length);
  const rowOf = { grand: 0, parents: hasGrand ? 1 : 0, focus: (hasGrand ? 1 : 0) + (parents.length ? 1 : 0) };
  const kidsRow = rowOf.focus + 1;
  const rows = kidsRow + (kids.length ? 1 : 0);

  const nodes: Node[] = [];
  const step = W + GX;
  const more = (n: number, key: string, x: number, row: number) =>
    nodes.push({ key, x, row, label: `+${n} más` });

  // Fila de la persona: hermanos a la izquierda, cónyuges a la derecha
  let x = 0;
  const shownSibs = sibs.slice(0, MAX_SIBS);
  if (sibs.length > MAX_SIBS) {
    more(sibs.length - MAX_SIBS, 'more-sibs', x, rowOf.focus);
    x += step;
  }
  const sibNodes = shownSibs.map((p) => {
    const n: Node = { key: `s${p.id}`, x, row: rowOf.focus, label: relacion.hermano(p), persona: p };
    x += step;
    return n;
  });
  const focusX = x;
  nodes.push(...sibNodes, { key: `f${persona.id}`, x: focusX, row: rowOf.focus, label: '', persona, focus: true });
  x += step;
  const spouseNodes = spouses.slice(0, MAX_SPOUSES).map((p) => {
    const n: Node = { key: `c${p.id}`, x, row: rowOf.focus, label: relacion.conyuge(p), persona: p };
    x += step;
    return n;
  });
  nodes.push(...spouseNodes);
  if (spouses.length > MAX_SPOUSES) more(spouses.length - MAX_SPOUSES, 'more-spouses', x, rowOf.focus);

  // Padres centrados sobre los hermanos y la persona
  const siblingsCenter = ((sibNodes[0]?.x ?? focusX) + focusX) / 2;
  const parentNodes = parents.map((p, i) => ({
    key: `p${p.id}`,
    x: siblingsCenter + (parents.length === 2 ? (i === 0 ? -step / 2 : step / 2) : 0),
    row: rowOf.parents,
    label: relacion.padre(p, persona),
    persona: p,
  }));
  nodes.push(...parentNodes);

  // Abuelos sobre cada padre
  const grandNodes = grand.map((g, i) =>
    g.map((p, j) => ({
      key: `g${p.id}-${i}`,
      x: parentNodes[i].x + (g.length === 2 ? (j === 0 ? -step / 2 : step / 2) : 0) + (parents.length === 2 ? (i === 0 ? -step / 2 : step / 2) : 0),
      row: rowOf.grand,
      label: relacion.abuelo(p),
      persona: p,
    })),
  );
  grandNodes.forEach((g) => nodes.push(...g));

  // Hijos debajo de la persona (y de su cónyuge, si consta)
  const kidsCenter = spouseNodes.length ? (focusX + spouseNodes[0].x) / 2 : focusX;
  const shownKids = kids.slice(0, MAX_KIDS);
  const kidCount = shownKids.length + (kids.length > MAX_KIDS ? 1 : 0);
  const kidNodes = shownKids.map((p, i) => ({
    key: `h${p.id}`,
    x: kidsCenter + (i - (kidCount - 1) / 2) * step,
    row: kidsRow,
    label: relacion.hijo(p),
    persona: p,
  }));
  nodes.push(...kidNodes);
  if (kids.length > MAX_KIDS) more(kids.length - MAX_KIDS, 'more-kids', kidsCenter + ((kidCount - 1) / 2) * step, kidsRow);

  // Se desplaza todo para que empiece en PAD y se centra si sobra ancho
  const minX = Math.min(...nodes.map((n) => n.x));
  const maxX = Math.max(...nodes.map((n) => n.x));
  const treeWidth = maxX - minX + W + PAD * 2;
  const canvas = Math.max(treeWidth, width);
  const dx = PAD - minX + (canvas - treeWidth) / 2;
  const height = rows * H + (rows - 1) * GY + PAD * 2;
  const top = (row: number) => PAD + row * (H + GY);
  const cx = (n: { x: number }) => n.x + dx + W / 2;

  // Ramas: el lazo entre esposos (con un nudo) y de ahí ramas curvas hasta cada hijo, como en un árbol dibujado
  const paths: string[] = [];
  const rings: { x: number; y: number }[] = [];
  const medalla = (n: { focus?: boolean }) => (n.focus ? MF : M);
  const marriage = (a: Node | { x: number; focus?: boolean }, b: Node, y: number) => {
    const ax = cx(a) + medalla(a) / 2 + 4;
    const bx = cx(b) - medalla(b) / 2 - 4;
    paths.push(`M${ax} ${y} H${bx}`);
    rings.push({ x: (cx(a) + medalla(a) / 2 + cx(b) - medalla(b) / 2) / 2, y });
  };
  const family = (couple: Node[], children: Node[], row: number) => {
    if (!couple.length || !children.length) return;
    const y = top(row) + MC;
    let trunk = cx(couple[0]);
    let startY = top(row) + H - 6;
    if (couple.length > 1) {
      marriage(couple[0], couple[couple.length - 1], y);
      trunk = (cx(couple[0]) + medalla(couple[0]) / 2 + cx(couple[1]) - medalla(couple[1]) / 2) / 2;
      // Del nudo baja un tronco recto entre los dos (sin cruzar sus nombres) y de ahí salen las ramas
      startY = top(row) + H - 6;
      paths.push(`M${trunk} ${y + 5} V${startY}`);
    }
    children.forEach((c) => {
      const end = top(row + 1) + MC - medalla(c) / 2 - 4;
      const mid = (startY + end) / 2;
      paths.push(`M${trunk} ${startY} C${trunk} ${mid} ${cx(c)} ${mid} ${cx(c)} ${end}`);
    });
  };
  const focusNode = nodes.find((n) => n.focus)!;
  grandNodes.forEach((g, i) => family(g, [parentNodes[i]], rowOf.grand));
  family(parentNodes, [...sibNodes, focusNode], rowOf.parents);
  if (spouseNodes.length) marriage(focusNode, spouseNodes[spouseNodes.length - 1], top(rowOf.focus) + MC);
  const kidTargets = [...kidNodes, ...(kids.length > MAX_KIDS ? [nodes[nodes.length - 1]] : [])];
  family([focusNode, ...spouseNodes.slice(0, 1)], kidTargets, rowOf.focus);

  // Si el árbol no cabe, se abre centrado en la persona
  const focusCenter = focusX + dx + W / 2;
  useEffect(() => {
    if (width && canvas > width) scroll.current?.scrollTo({ x: Math.max(0, focusCenter - width / 2), animated: false });
  }, [persona.id, width, canvas, focusCenter]);

  return (
    <View onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}>
      <ScrollView ref={scroll} horizontal showsHorizontalScrollIndicator={false}>
        <View style={{ width: canvas, height }}>
          <Svg width={canvas} height={height} style={StyleSheet.absoluteFill}>
            {paths.map((d, i) => (
              <Path key={i} d={d} stroke={colors.warm} strokeWidth={1.8} strokeLinecap="round" fill="none" opacity={0.5} />
            ))}
            {rings.map((r, i) => (
              <Circle key={`r${i}`} cx={r.x} cy={r.y} r={4.5} fill={colors.warmSoft} stroke={colors.warm} strokeWidth={1.5} />
            ))}
          </Svg>
          {nodes.map((n) => {
            const box = { left: n.x + dx, top: top(n.row) };
            if (!n.persona) {
              return (
                <View key={n.key} style={[styles.node, box]}>
                  <View style={[styles.mas, { width: M, height: M, borderRadius: M / 2, marginTop: MC - M / 2, borderColor: colors.warm }]}>
                    <Text style={{ color: colors.warm, fontFamily: serif, fontSize: 17, fontWeight: '700' }}>{n.label.replace(' más', '')}</Text>
                  </View>
                  <Text style={[styles.label, { color: colors.muted, marginTop: 8 }]}>{t('MÁS')}</Text>
                </View>
              );
            }
            const p = n.persona;
            const tint = personaColor(p, colors);
            const tam = n.focus ? MF : M;
            const fid = retrato?.(p.id);
            return (
              <Pressable
                key={n.key}
                onPress={() => !n.focus && onSelect(p.id)}
                disabled={n.focus}
                accessibilityLabel={n.label ? `${n.label}: ${p.nombre}` : p.nombre}
                style={({ pressed }) => [styles.node, box, pressed && { transform: [{ scale: 0.96 }] }]}
              >
                {({ hovered }: { pressed: boolean; hovered?: boolean }) => (
                  <>
                    <View
                      style={[
                        styles.medalla,
                        {
                          width: tam + 6,
                          height: tam + 6,
                          borderRadius: (tam + 6) / 2,
                          marginTop: MC - (tam + 6) / 2,
                          borderColor: n.focus ? colors.warm : hovered ? tint : colors.border,
                          borderWidth: n.focus ? 2 : 1.5,
                          backgroundColor: colors.background,
                        },
                      ]}
                    >
                      {fid ? (
                        <Retrato id={fid} tipo={p.sexo === 'f' ? 'f' : 'm'} nombre={p.nombre} colors={colors} size={tam} radio={tam / 2} />
                      ) : (
                        <Avatar persona={p} colors={colors} size={tam} solid={n.focus} />
                      )}
                    </View>
                    <Text numberOfLines={1} style={[styles.name, { color: colors.text, fontSize: n.focus ? 16 : 14, fontWeight: n.focus ? '700' : '600' }]}>
                      {p.nombre}
                    </Text>
                    {!!n.label && (
                      <Text numberOfLines={1} style={[styles.label, { color: tint }]}>
                        {n.label.toUpperCase()}
                      </Text>
                    )}
                  </>
                )}
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  node: { position: 'absolute', width: W, height: H, alignItems: 'center' },
  medalla: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  mas: { borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  name: { fontFamily: serif, marginTop: 6, maxWidth: W },
  label: { fontSize: 9, fontWeight: '800', letterSpacing: 1.2, marginTop: 1 },
});
