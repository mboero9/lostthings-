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
  Ellipse,
  G,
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

const HEART =
  "M32 42C20 34 12 27 16 19.5C19.5 13 27.5 13.5 32 20C36.5 13.5 44.5 13 48 19.5C52 27 44 34 32 42Z";

/** Gradientes del logo. `id` evita choques cuando hay varios en la misma página. */
function MarkGradients({ id }: { id: string }) {
  return (
    <>
      <LinearGradient id={`${id}-heart`} x1="0" y1="0" x2="1" y2="1">
        <Stop offset="0" stopColor="#FF8A5B" />
        <Stop offset="1" stopColor="#F2A33A" />
      </LinearGradient>
      <LinearGradient id={`${id}-hands`} x1="0" y1="0" x2="1" y2="0">
        <Stop offset="0" stopColor="#12A08F" />
        <Stop offset="1" stopColor="#0B7A6E" />
      </LinearGradient>
    </>
  );
}

/** Dibujo del logo en una grilla de 64: un corazón que flota sobre dos manos abiertas. */
function MarkShapes({ id }: { id: string }) {
  return (
    <G>
      <Ellipse
        cx={32}
        cy={47.5}
        rx={9}
        ry={2.2}
        fill="#7A4B2A"
        fillOpacity={0.14}
      />
      <Path
        d="M8.5 31.5C8.5 45.5 19 53.5 32 53.5M55.5 31.5C55.5 45.5 45 53.5 32 53.5"
        stroke={`url(#${id}-hands)`}
        strokeWidth={6}
        strokeLinecap="round"
        fill="none"
      />
      <Path d={HEART} fill={`url(#${id}-heart)`} />
      <Ellipse
        cx={23.5}
        cy={21.5}
        rx={4}
        ry={2.6}
        fill="#FFFFFF"
        fillOpacity={0.45}
        transform="rotate(-30 23.5 21.5)"
      />
    </G>
  );
}

/** Logo: lo que se pierde vuelve a las manos de alguien. Solidario, sin cruces ni rojo. */
export function LogoMark({ size = 40 }: { size?: number }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      accessibilityLabel="Lost Things"
    >
      <Defs>
        <MarkGradients id="lm" />
      </Defs>
      <MarkShapes id="lm" />
    </Svg>
  );
}

export function Wordmark({ size = 20 }: { size?: number }) {
  return (
    <Text
      style={[
        f.display,
        { fontSize: size, color: colors.ink, letterSpacing: -0.4 },
      ]}
    >
      lost
      <Text style={{ color: colors.signal }}> things</Text>
    </Text>
  );
}

/**
 * Título con elevación: una capa de sombra cálida apenas desplazada y una sombra suave,
 * para que las letras parezcan levantarse del fondo. Las capas no las lee el lector de pantalla.
 */
export function LiftedText({
  children,
  size,
  face = colors.ink,
  style,
}: {
  children: ReactNode;
  size: number;
  face?: string;
  style?: TextStyle;
}) {
  const base: TextStyle = {
    ...f.display,
    fontSize: size,
    lineHeight: size * 1.12,
    letterSpacing: -size * 0.02,
    ...style,
  };
  const step = Math.max(1.5, size / 22);
  return (
    <View style={{ position: "relative", paddingBottom: step * 2 }}>
      <Text
        aria-hidden
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[
          base,
          {
            position: "absolute",
            left: 0,
            right: 0,
            top: step * 1.6,
            color: "#F7D2B4",
          },
        ]}
      >
        {children}
      </Text>
      <Text
        accessibilityRole="header"
        style={[
          base,
          {
            color: face,
            textShadowColor: "rgba(122,75,42,0.25)",
            textShadowOffset: { width: 0, height: step * 2.2 },
            textShadowRadius: step * 4,
          },
        ]}
      >
        {children}
      </Text>
    </View>
  );
}

/** Fondo: manchas de luz cálida y una trama de puntos que se desvanece. */
export function Backdrop() {
  return (
    <View
      pointerEvents="none"
      style={{ position: "absolute", top: 0, left: 0, right: 0, height: 900 }}
    >
      <Svg width="100%" height="100%">
        <Defs>
          <RadialGradient id="bd-peach" cx="8%" cy="0%" r="65%">
            <Stop offset="0" stopColor="#FFB98C" stopOpacity="0.45" />
            <Stop offset="1" stopColor="#FFB98C" stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id="bd-mint" cx="95%" cy="25%" r="45%">
            <Stop offset="0" stopColor="#7FD6C6" stopOpacity="0.35" />
            <Stop offset="1" stopColor="#7FD6C6" stopOpacity="0" />
          </RadialGradient>
          <Pattern
            id="bd-dots"
            width="28"
            height="28"
            patternUnits="userSpaceOnUse"
          >
            <Circle cx="2" cy="2" r="1.3" fill="#7A4B2A" fillOpacity="0.09" />
          </Pattern>
          <LinearGradient id="bd-fade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity="1" />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
          </LinearGradient>
          <Mask id="bd-mask">
            <Rect width="100%" height="100%" fill="url(#bd-fade)" />
          </Mask>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#bd-peach)" />
        <Rect width="100%" height="100%" fill="url(#bd-mint)" />
        <Rect
          width="100%"
          height="100%"
          fill="url(#bd-dots)"
          mask="url(#bd-mask)"
        />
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

/** Ilustración del inicio: el corazón en manos y tres objetos que vuelven hacia ellas. */
export function SolidarityScene({ size = 320 }: { size?: number }) {
  const reduced = useReducedMotion();
  const float = useLoop(5200, !reduced, Easing.inOut(Easing.sin));
  const bob = useLoop(7000, !reduced, Easing.inOut(Easing.sin));
  const c = size / 2;
  const nodes: { id: Category; x: number; y: number; tone: string }[] = [
    { id: "keys", x: c + size * 0.34, y: c - size * 0.26, tone: colors.signal },
    {
      id: "wallets",
      x: c - size * 0.36,
      y: c - size * 0.12,
      tone: colors.coral,
    },
    {
      id: "electronics",
      x: c + size * 0.36,
      y: c + size * 0.2,
      tone: colors.sunInk,
    },
  ];
  const n = size * 0.15;
  const mark = size * 0.46;
  return (
    <View
      accessibilityLabel="Ilustración: un corazón sostenido por dos manos y objetos que vuelven a su dueño"
      style={{ width: size, height: size }}
    >
      <Svg width={size} height={size} style={{ position: "absolute" }}>
        <Defs>
          <RadialGradient id="sc-sun" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#FFE3CC" stopOpacity="1" />
            <Stop offset="0.7" stopColor="#FFEBDD" stopOpacity="0.9" />
            <Stop offset="1" stopColor="#FFF8F0" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Circle cx={c} cy={c} r={c * 0.98} fill="url(#sc-sun)" />
        <Circle cx={c} cy={c} r={size * 0.3} fill="#FFFFFF" fillOpacity={0.7} />
        {nodes.map((node) => (
          <Path
            key={node.id}
            d={`M${node.x} ${node.y}Q${(node.x + c) / 2} ${Math.min(node.y, c) - size * 0.08} ${c} ${c + size * 0.02}`}
            stroke={node.tone}
            strokeOpacity={0.45}
            strokeWidth={1.6}
            strokeDasharray="2 6"
            strokeLinecap="round"
            fill="none"
          />
        ))}
        {[
          [0.16, 0.22],
          [0.82, 0.62],
          [0.22, 0.78],
          [0.66, 0.12],
        ].map(([x, y], i) => (
          <Circle
            key={i}
            cx={size * (x ?? 0)}
            cy={size * (y ?? 0)}
            r={i % 2 ? 3 : 4.5}
            fill={i % 2 ? colors.signal : colors.sun}
            fillOpacity={0.55}
          />
        ))}
      </Svg>
      <Animated.View
        style={{
          position: "absolute",
          left: c - mark / 2,
          top: c - mark / 2 + size * 0.02,
          transform: [
            {
              translateY: float.interpolate({
                inputRange: [0, 0.5, 1],
                outputRange: [0, -size * 0.018, 0],
              }),
            },
          ],
        }}
      >
        <LogoMark size={mark} />
      </Animated.View>
      <Animated.View
        style={{
          position: "absolute",
          width: size,
          height: size,
          transform: [
            {
              translateY: bob.interpolate({
                inputRange: [0, 0.5, 1],
                outputRange: [0, size * 0.015, 0],
              }),
            },
          ],
        }}
      >
        <Svg width={size} height={size}>
          {nodes.map((node) => (
            <G key={node.id}>
              <Rect
                x={node.x - n / 2}
                y={node.y - n / 2 + 4}
                width={n}
                height={n}
                rx={n * 0.32}
                fill="#7A4B2A"
                fillOpacity={0.1}
              />
              <Rect
                x={node.x - n / 2}
                y={node.y - n / 2}
                width={n}
                height={n}
                rx={n * 0.32}
                fill="#FFFFFF"
                stroke={colors.line}
                strokeWidth={1}
              />
              <G
                transform={`translate(${node.x - n * 0.3} ${node.y - n * 0.3}) scale(${(n * 0.6) / 24})`}
              >
                {iconPaths(node.id, node.tone, 1.9)}
              </G>
            </G>
          ))}
        </Svg>
      </Animated.View>
    </View>
  );
}
