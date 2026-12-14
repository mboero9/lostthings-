import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

/** Paleta cálida y solidaria: crema, verde azulado (encontrado y acciones), coral (perdido) y ámbar. */
export const colors = {
  bg: "#FFF8F0",
  bg2: "#FFFFFF",
  surface: "#FFFFFF",
  surface2: "#FFF1E4",
  line: "#EFE1D2",
  lineStrong: "#E0C9B3",
  ink: "#2B1D14",
  muted: "#6E5F55",
  faint: "#8F7F74",
  signal: "#0B7A6E",
  coral: "#C9502E",
  sun: "#F2A33A",
  sunInk: "#9A5A12",
  violet: "#9A5A12",
  onSignal: "#FFFFFF",
  signalSoft: "rgba(11,122,110,0.08)",
  signalLine: "rgba(11,122,110,0.35)",
  coralSoft: "rgba(201,80,46,0.07)",
  coralLine: "rgba(201,80,46,0.35)",
  sunSoft: "rgba(242,163,58,0.12)",
  sunLine: "rgba(242,163,58,0.5)",
  overlay: "rgba(43,29,20,0.45)",
  // Alias que usan las pantallas
  green: "#0B7A6E",
  orange: "#C9502E",
  cream: "#FFF8F0",
  white: "#FFFFFF",
};

/** Sombra cálida y suave para dar elevación a tarjetas y paneles. */
export function lift(level: 1 | 2 | 3 = 1) {
  return {
    shadowColor: "#7A4B2A",
    shadowOpacity: [0, 0.07, 0.1, 0.16][level],
    shadowRadius: [0, 10, 18, 32][level],
    shadowOffset: { width: 0, height: [0, 3, 8, 16][level] ?? 3 },
    elevation: [0, 2, 4, 8][level],
  };
}

/** Familias cargadas con expo-font. Nunca combinar con fontWeight (el navegador simula negrita). */
export const f = {
  regular: { fontFamily: "Inter_400Regular" },
  medium: { fontFamily: "Inter_500Medium" },
  semibold: { fontFamily: "Inter_600SemiBold" },
  bold: { fontFamily: "Inter_700Bold" },
  display: { fontFamily: "Nunito_800ExtraBold" },
  displayMedium: { fontFamily: "Nunito_700Bold" },
} as const;

/** Elevación suave de títulos: la letra parece levantarse apenas del papel. */
export const titleLift = {
  textShadowColor: "rgba(122,75,42,0.22)",
  textShadowOffset: { width: 0, height: 3 },
  textShadowRadius: 6,
};

export function Button({
  title,
  onPress,
  disabled,
  subtle,
  danger,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  subtle?: boolean;
  danger?: boolean;
}) {
  const fill = disabled
    ? colors.surface2
    : subtle
      ? colors.surface2
      : danger
        ? colors.coral
        : colors.signal;
  const plain = subtle || disabled;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        {
          backgroundColor: fill,
          borderColor: plain ? colors.line : fill,
          opacity: pressed ? 0.82 : 1,
          transform: [{ scale: pressed ? 0.985 : 1 }],
        },
        !subtle &&
          !disabled && {
            shadowColor: fill,
            shadowOpacity: 0.35,
            shadowRadius: 18,
            shadowOffset: { width: 0, height: 6 },
          },
      ]}
    >
      <Text
        style={[
          f.semibold,
          {
            color: disabled
              ? colors.faint
              : subtle
                ? colors.ink
                : colors.onSignal,
            textAlign: "center",
            fontSize: 15,
            letterSpacing: 0.1,
          },
        ]}
      >
        {title}
      </Text>
    </Pressable>
  );
}

export function Field({
  label,
  value,
  onChangeText,
  secret,
  multiline,
  placeholder,
  keyboardType,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  secret?: boolean;
  multiline?: boolean;
  placeholder?: string;
  keyboardType?: "default" | "email-address" | "decimal-pad";
}) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 8, marginVertical: 6 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        secureTextEntry={secret}
        autoCapitalize="none"
        autoCorrect={false}
        multiline={multiline}
        placeholder={placeholder}
        keyboardType={keyboardType}
        placeholderTextColor={colors.faint}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[
          s.input,
          focused && {
            borderColor: colors.signal,
            backgroundColor: "rgba(91,245,200,0.05)",
          },
          multiline && { minHeight: 100, textAlignVertical: "top" },
        ]}
      />
    </View>
  );
}

export function Card({
  children,
  solid,
}: {
  children: ReactNode;
  /** Fondo opaco, para ventanas que se superponen al contenido. */
  solid?: boolean;
}) {
  return (
    <View
      style={[
        s.card,
        lift(solid ? 3 : 1),
        solid && {
          backgroundColor: colors.bg2,
          borderColor: colors.lineStrong,
        },
      ]}
    >
      {children}
    </View>
  );
}

export function Heading({
  children,
  small,
}: {
  children: ReactNode;
  small?: boolean;
}) {
  return (
    <Text
      accessibilityRole="header"
      style={[
        small ? f.displayMedium : f.display,
        {
          color: colors.ink,
          fontSize: small ? 19 : 32,
          lineHeight: small ? 26 : 40,
          letterSpacing: small ? -0.1 : -0.6,
          marginBottom: 6,
        },
        !small && titleLift,
      ]}
    >
      {children}
    </Text>
  );
}

export function Note({ children }: { children: ReactNode }) {
  return (
    <Text
      style={[
        f.regular,
        {
          color: colors.muted,
          lineHeight: 22,
          fontSize: 15,
          marginVertical: 4,
        },
      ]}
    >
      {children}
    </Text>
  );
}

/** Etiqueta pequeña en mayúsculas, con un punto de color. */
export function Eyebrow({
  children,
  tone = colors.signal,
}: {
  children: ReactNode;
  tone?: string;
}) {
  return (
    <View style={[s.row, { gap: 8 }]}>
      <View
        style={{
          width: 6,
          height: 6,
          borderRadius: 3,
          backgroundColor: tone,
          shadowColor: tone,
          shadowOpacity: 0.45,
          shadowRadius: 6,
          shadowOffset: { width: 0, height: 0 },
        }}
      />
      <Text
        style={[
          f.semibold,
          { color: tone, fontSize: 11.5, letterSpacing: 2.2 },
        ]}
      >
        {children}
      </Text>
    </View>
  );
}

export function Chip({
  label,
  active,
  onPress,
  icon,
}: {
  label: string;
  active?: boolean;
  onPress: () => void;
  icon?: (color: string) => ReactNode;
}) {
  const tint = active ? colors.signal : colors.muted;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 7,
        borderRadius: 999,
        paddingVertical: 9,
        paddingHorizontal: 15,
        borderWidth: 1,
        borderColor: active ? colors.signalLine : colors.line,
        backgroundColor: active
          ? colors.signalSoft
          : pressed
            ? colors.surface2
            : colors.surface,
      })}
    >
      {icon?.(tint)}
      <Text
        style={[
          active ? f.semibold : f.medium,
          { color: active ? colors.signal : colors.ink, fontSize: 14 },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/** Botón compacto, para acciones secundarias dentro de un panel. */
export function PillButton({
  title,
  onPress,
  disabled,
  icon,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  icon?: (color: string) => ReactNode;
}) {
  const tint = disabled ? colors.faint : colors.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingVertical: 9,
        paddingHorizontal: 14,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: colors.line,
        backgroundColor: pressed ? colors.surface2 : colors.surface,
      })}
    >
      {icon?.(tint)}
      <Text style={[f.medium, { color: tint, fontSize: 14 }]}>{title}</Text>
    </Pressable>
  );
}

/** Casilla de verificación con el texto al lado. */
export function Check({
  checked,
  onToggle,
  children,
}: {
  checked: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      onPress={onToggle}
      style={{
        flexDirection: "row",
        gap: 12,
        paddingVertical: 10,
        alignItems: "flex-start",
      }}
    >
      <View
        style={{
          width: 22,
          height: 22,
          marginTop: 1,
          borderRadius: 7,
          borderWidth: 1.5,
          borderColor: checked ? colors.signal : colors.lineStrong,
          backgroundColor: checked ? colors.signal : "transparent",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {checked && (
          <View
            style={{
              width: 10,
              height: 6,
              borderLeftWidth: 2,
              borderBottomWidth: 2,
              borderColor: colors.onSignal,
              transform: [{ rotate: "-45deg" }, { translateY: -1 }],
            }}
          />
        )}
      </View>
      <Text
        style={[
          f.regular,
          { flex: 1, color: colors.ink, lineHeight: 22, fontSize: 15 },
        ]}
      >
        {children}
      </Text>
    </Pressable>
  );
}

export const s = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" },
  card: {
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    borderRadius: 22,
    padding: 22,
    gap: 8,
    marginVertical: 6,
  },
  button: {
    paddingHorizontal: 20,
    paddingVertical: 14,
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    justifyContent: "center",
  },
  label: {
    fontFamily: "Inter_600SemiBold",
    color: colors.muted,
    fontSize: 11.5,
    letterSpacing: 1.4,
    textTransform: "uppercase",
  },
  input: {
    fontFamily: "Inter_400Regular",
    color: colors.ink,
    backgroundColor: colors.bg2,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    borderRadius: 14,
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
  },
});
