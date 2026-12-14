import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  Text,
  View,
  type TextStyle,
} from "react-native";
import Svg, {
  Circle,
  Defs,
  G,
  Line,
  LinearGradient,
  Mask,
  Path,
  Pattern,
  RadialGradient,
  Rect,
  Stop,
} from "react-native-svg";
import { colors, f } from "./ui";
import type { Category } from "../lib/types";

const nativeDriver = Platform.OS !== "web";

/** El objeto: un cubo isométrico con tres caras de luz. */
function Cube({
  cx,
  cy,
  edge,
  id,
}: {
  cx: number;
  cy: number;
  edge: number;
  id: string;
}) {
  const w = edge * 0.866;
  const h = edge / 2;
  const top = `M${cx} ${cy - edge}L${cx + w} ${cy - h}L${cx} ${cy}L${cx - w} ${cy - h}Z`;
  const left = `M${cx - w} ${cy - h}L${cx} ${cy}L${cx} ${cy + edge}L${cx - w} ${cy + h}Z`;
  const right = `M${cx + w} ${cy - h}L${cx} ${cy}L${cx} ${cy + edge}L${cx + w} ${cy + h}Z`;
  return (
    <G>
      <Path d={left} fill={`url(#${id}-left)`} />
      <Path d={right} fill={`url(#${id}-right)`} />
      <Path d={top} fill={`url(#${id}-top)`} />
    </G>
  );
}

function CubeGradients({ id }: { id: string }) {
  return (
    <>
      <LinearGradient id={`${id}-top`} x1="0" y1="0" x2="1" y2="1">
        <Stop offset="0" stopColor="#B8FFF0" />
        <Stop offset="1" stopColor="#5BF5C8" />
      </LinearGradient>
      <LinearGradient id={`${id}-left`} x1="0" y1="0" x2="0" y2="1">
        <Stop offset="0" stopColor="#8B7BFF" />
        <Stop offset="1" stopColor="#5A48F0" />
      </LinearGradient>
      <LinearGradient id={`${id}-right`} x1="0" y1="0" x2="0" y2="1">
        <Stop offset="0" stopColor="#3A2BC4" />
        <Stop offset="1" stopColor="#1C1670" />
      </LinearGradient>
    </>
  );
}

/** Logo: un objeto rodeado por una órbita que vuelve a su punto de partida. */
export function LogoMark({ size = 40 }: { size?: number }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      accessibilityLabel="Lost Things"
    >
      <Defs>
        <LinearGradient id="lm-ring" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#5BF5C8" />
          <Stop offset="1" stopColor="#8B7BFF" />
        </LinearGradient>
        <CubeGradients id="lm" />
      </Defs>
      <Path
        d="M45.5 8.6A27 27 0 1 1 11.94 13.93"
        stroke="url(#lm-ring)"
        strokeWidth={3.4}
        strokeLinecap="round"
        fill="none"
      />
      <Circle cx={18.5} cy={8.6} r={5.2} fill="#5BF5C8" fillOpacity={0.22} />
      <Circle cx={18.5} cy={8.6} r={3.3} fill="#5BF5C8" />
      <Cube cx={32} cy={33} edge={12} id="lm" />
    </Svg>
  );
}

export function Wordmark({ size = 19 }: { size?: number }) {
  return (
    <Text
      style={[
        f.display,
        { fontSize: size, color: colors.ink, letterSpacing: -0.6 },
      ]}
    >
      lost
      <Text style={[f.displayMedium, { color: colors.muted }]}> things</Text>
    </Text>
  );
}

function mix(a: string, b: string, t: number) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return `rgb(${pa.map((v, i) => Math.round(v + ((pb[i] ?? 0) - v) * t)).join(",")})`;
}

/** Tipografía con volumen: capas desplazadas que forman la extrusión debajo de la cara. */
export function Text3D({
  children,
  size,
  depth = 7,
  face = colors.ink,
  style,
}: {
  children: ReactNode;
  size: number;
  depth?: number;
  face?: string;
  style?: TextStyle;
}) {
  const base: TextStyle = {
    ...f.display,
    fontSize: size,
    lineHeight: size * 1.12,
    letterSpacing: -size * 0.035,
    ...style,
  };
  const step = Math.max(0.8, size / 40);
  return (
    <View
      style={{
        position: "relative",
        paddingRight: depth * step,
        paddingBottom: depth * step,
      }}
    >
      {Array.from({ length: depth }, (_, k) => depth - k).map((i) => (
        <Text
          key={i}
          aria-hidden
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[
            base,
            {
              position: "absolute",
              left: i * step,
              right: depth * step - i * step,
              top: i * step,
              color: mix(
                "#7A6AFF",
                "#0E0B2A",
                (i - 1) / Math.max(1, depth - 1),
              ),
            },
          ]}
        >
          {children}
        </Text>
      ))}
      <Text accessibilityRole="header" style={[base, { color: face }]}>
        {children}
      </Text>
    </View>
  );
}

/** Fondo: dos halos de color y una retícula que se desvanece hacia abajo. */
export function Backdrop() {
  return (
    <View
      pointerEvents="none"
      style={{ position: "absolute", top: 0, left: 0, right: 0, height: 900 }}
    >
      <Svg width="100%" height="100%">
        <Defs>
          <RadialGradient id="bd-violet" cx="12%" cy="0%" r="60%">
            <Stop offset="0" stopColor="#6B5BFF" stopOpacity="0.30" />
            <Stop offset="1" stopColor="#6B5BFF" stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id="bd-mint" cx="92%" cy="22%" r="45%">
            <Stop offset="0" stopColor="#5BF5C8" stopOpacity="0.14" />
            <Stop offset="1" stopColor="#5BF5C8" stopOpacity="0" />
          </RadialGradient>
          <Pattern
            id="bd-grid"
            width="44"
            height="44"
            patternUnits="userSpaceOnUse"
          >
            <Path
              d="M44 0H0V44"
              stroke="#FFFFFF"
              strokeOpacity="0.05"
              strokeWidth="1"
              fill="none"
            />
          </Pattern>
          <LinearGradient id="bd-fade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity="1" />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
          </LinearGradient>
          <Mask id="bd-mask">
            <Rect width="100%" height="100%" fill="url(#bd-fade)" />
          </Mask>
        </Defs>
        <Rect
          width="100%"
          height="100%"
          fill="url(#bd-grid)"
          mask="url(#bd-mask)"
        />
        <Rect width="100%" height="100%" fill="url(#bd-violet)" />
        <Rect width="100%" height="100%" fill="url(#bd-mint)" />
      </Svg>
    </View>
  );
}

/** Trazos de los íconos de categoría, en una grilla de 24. */
function iconPaths(id: Category, color: string, width = 1.7) {
  const p = {
    stroke: color,
    strokeWidth: width,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    fill: "none",
  };
  switch (id) {
    case "documents":
      return (
        <>
          <Path d="M6 3h8.5L19 7.5V21H6Z" {...p} />
          <Path d="M14 3v5h5M9 12.5h7M9 16.5h5" {...p} />
        </>
      );
    case "wallets":
      return (
        <>
          <Rect x="3" y="6" width="18" height="13" rx="3" {...p} />
          <Path d="M3 10h13M16.5 14h1.5" {...p} />
        </>
      );
    case "keys":
      return (
        <>
          <Circle cx="8" cy="15.5" r="4" {...p} />
          <Path d="M11 12.5L19.5 4M16 7.5l2.2 2.2M13.8 9.7l1.8 1.8" {...p} />
        </>
      );
    case "electronics":
      return (
        <>
          <Rect x="7" y="2.5" width="10" height="19" rx="2.5" {...p} />
          <Path d="M10.8 18.2h2.4" {...p} />
        </>
      );
    case "pets":
      return (
        <>
          <Circle cx="6.5" cy="10" r="1.6" {...p} />
          <Circle cx="10" cy="6.2" r="1.6" {...p} />
          <Circle cx="14.5" cy="6.2" r="1.6" {...p} />
          <Circle cx="18" cy="10" r="1.6" {...p} />
          <Path
            d="M8 17.5c0-3 2-5.2 4.2-5.2s4.3 2.2 4.3 5.2c0 1.8-1.7 2.8-4.3 2.8S8 19.3 8 17.5Z"
            {...p}
          />
        </>
      );
    default:
      return (
        <Path
          d="M12 3l2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4Z"
          {...p}
        />
      );
  }
}

export function CategoryIcon({
  id,
  color = colors.ink,
  size = 18,
}: {
  id: Category;
  color?: string;
  size?: number;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {iconPaths(id, color)}
    </Svg>
  );
}

/** Íconos de interfaz, en la misma grilla de 24. */
export function UiIcon({
  name,
  color = colors.ink,
  size = 16,
}: {
  name: "locate" | "pin" | "refresh" | "arrow";
  color?: string;
  size?: number;
}) {
  const p = {
    stroke: color,
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    fill: "none",
  };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === "locate" && (
        <>
          <Circle cx="12" cy="12" r="6.5" {...p} />
          <Circle cx="12" cy="12" r="2" fill={color} />
          <Path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" {...p} />
        </>
      )}
      {name === "pin" && (
        <>
          <Path
            d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z"
            {...p}
          />
          <Circle cx="12" cy="10" r="2.3" {...p} />
        </>
      )}
      {name === "refresh" && (
        <Path d="M20 11.5A8 8 0 1 0 17.7 17.4M20 5v6.5h-6.5" {...p} />
      )}
      {name === "arrow" && <Path d="M5 12h14M13.5 6.5 19 12l-5.5 5.5" {...p} />}
    </Svg>
  );
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduced);
    const sub = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      setReduced,
    );
    return () => sub.remove();
  }, []);
  return reduced;
}

function useLoop(duration: number, enabled: boolean, easing = Easing.linear) {
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!enabled) return;
    const loop = Animated.loop(
      Animated.timing(value, {
        toValue: 1,
        duration,
        easing,
        useNativeDriver: nativeDriver,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [enabled]);
  return value;
}

/** Ilustración del hero: el objeto en el centro, órbitas y tres objetos que buscan volver. */
export function SignalOrb({ size = 320 }: { size?: number }) {
  const reduced = useReducedMotion();
  const spin = useLoop(48000, !reduced);
  const ping = useLoop(3600, !reduced, Easing.out(Easing.quad));
  const float = useLoop(6000, !reduced, Easing.inOut(Easing.sin));
  const c = size / 2;
  const nodes: { id: Category; x: number; y: number; tone: string }[] = [
    { id: "keys", x: c + size * 0.36, y: c - size * 0.2, tone: colors.signal },
    {
      id: "wallets",
      x: c - size * 0.38,
      y: c + size * 0.08,
      tone: colors.violet,
    },
    {
      id: "electronics",
      x: c + size * 0.16,
      y: c + size * 0.37,
      tone: colors.coral,
    },
  ];
  const n = size * 0.13;
  return (
    <View
      accessibilityLabel="Ilustración: un objeto en el centro y otros que vuelven a su dueño"
      style={{ width: size, height: size }}
    >
      <Svg width={size} height={size} style={{ position: "absolute" }}>
        <Defs>
          <RadialGradient id="orb-glow" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#7B6BFF" stopOpacity="0.45" />
            <Stop offset="0.55" stopColor="#5BF5C8" stopOpacity="0.06" />
            <Stop offset="1" stopColor="#5BF5C8" stopOpacity="0" />
          </RadialGradient>
          <LinearGradient id="orb-link" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#5BF5C8" stopOpacity="0" />
            <Stop offset="1" stopColor="#5BF5C8" stopOpacity="0.9" />
          </LinearGradient>
        </Defs>
        <Circle cx={c} cy={c} r={c} fill="url(#orb-glow)" />
        {[0.2, 0.31, 0.42].map((r, i) => (
          <Circle
            key={r}
            cx={c}
            cy={c}
            r={size * r}
            stroke="#FFFFFF"
            strokeOpacity={0.14 - i * 0.035}
            strokeWidth={1}
            fill="none"
          />
        ))}
        <Line
          x1={nodes[0]!.x}
          y1={nodes[0]!.y}
          x2={c + size * 0.07}
          y2={c - size * 0.04}
          stroke={colors.signal}
          strokeOpacity={0.7}
          strokeWidth={1.2}
          strokeDasharray="3 5"
        />
      </Svg>
      <Animated.View
        style={{
          position: "absolute",
          width: size,
          height: size,
          transform: [
            {
              rotate: spin.interpolate({
                inputRange: [0, 1],
                outputRange: ["0deg", "360deg"],
              }),
            },
          ],
        }}
      >
        <Svg width={size} height={size}>
          <Circle
            cx={c}
            cy={c}
            r={size * 0.47}
            stroke={colors.violet}
            strokeOpacity={0.5}
            strokeWidth={1.2}
            strokeDasharray="1.5 9"
            strokeLinecap="round"
            fill="none"
          />
          <Circle cx={c} cy={c - size * 0.47} r={3} fill={colors.signal} />
        </Svg>
      </Animated.View>
      <Animated.View
        style={{
          position: "absolute",
          left: c - size * 0.2,
          top: c - size * 0.2,
          width: size * 0.4,
          height: size * 0.4,
          borderRadius: size,
          borderWidth: 1.5,
          borderColor: colors.signal,
          opacity: ping.interpolate({
            inputRange: [0, 1],
            outputRange: [0.55, 0],
          }),
          transform: [
            {
              scale: ping.interpolate({
                inputRange: [0, 1],
                outputRange: [0.6, 1.9],
              }),
            },
          ],
        }}
      />
      <Animated.View
        style={{
          position: "absolute",
          width: size,
          height: size,
          transform: [
            {
              translateY: float.interpolate({
                inputRange: [0, 0.5, 1],
                outputRange: [0, -size * 0.02, 0],
              }),
            },
          ],
        }}
      >
        <Svg width={size} height={size}>
          <Defs>
            <CubeGradients id="orb2" />
          </Defs>
          <Cube cx={c} cy={c + size * 0.01} edge={size * 0.13} id="orb2" />
          {nodes.map((node) => (
            <G key={node.id}>
              <Rect
                x={node.x - n / 2}
                y={node.y - n / 2}
                width={n}
                height={n}
                rx={n * 0.3}
                fill="#0D1224"
                stroke={node.tone}
                strokeOpacity={0.55}
                strokeWidth={1.2}
              />
              <G
                transform={`translate(${node.x - n * 0.3} ${node.y - n * 0.3}) scale(${(n * 0.6) / 24})`}
              >
                {iconPaths(node.id, node.tone, 1.8)}
              </G>
            </G>
          ))}
        </Svg>
      </Animated.View>
    </View>
  );
}
