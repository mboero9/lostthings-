import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

/** Paleta: noche profunda, superficies de vidrio y dos señales (hallado / perdido). */
export const colors = {
  bg: "#05070D",
  bg2: "#0A0F1E",
  surface: "rgba(255,255,255,0.035)",
  surface2: "rgba(255,255,255,0.07)",
  line: "rgba(255,255,255,0.10)",
  lineStrong: "rgba(255,255,255,0.20)",
  ink: "#EEF2FF",
  muted: "#98A2C0",
  faint: "#646E8F",
  signal: "#5BF5C8",
  coral: "#FF7A5C",
  violet: "#8B7BFF",
  onSignal: "#03140E",
  // Alias que usan las pantallas
  green: "#5BF5C8",
  orange: "#FF7A5C",
  cream: "#05070D",
  white: "rgba(255,255,255,0.035)",
};

/** Familias cargadas con expo-font. Nunca combinar con fontWeight (el navegador simula negrita). */
export const f = {
  regular: { fontFamily: "Inter_400Regular" },
  medium: { fontFamily: "Inter_500Medium" },
  semibold: { fontFamily: "Inter_600SemiBold" },
  bold: { fontFamily: "Inter_700Bold" },
  display: { fontFamily: "Unbounded_700Bold" },
  displayMedium: { fontFamily: "Unbounded_500Medium" },
} as const;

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
        solid && {
          backgroundColor: colors.bg2,
          borderColor: colors.lineStrong,
          shadowColor: "#000",
          shadowOpacity: 0.6,
          shadowRadius: 40,
          shadowOffset: { width: 0, height: 20 },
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
          fontSize: small ? 18 : 30,
          lineHeight: small ? 26 : 38,
          letterSpacing: small ? -0.2 : -0.8,
          marginBottom: 6,
        },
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
          shadowOpacity: 0.9,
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
        borderColor: active ? "rgba(91,245,200,0.55)" : colors.line,
        backgroundColor: active
          ? "rgba(91,245,200,0.10)"
          : pressed
            ? colors.surface2
            : "transparent",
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
    backgroundColor: "rgba(255,255,255,0.03)",
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 14,
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
  },
});
