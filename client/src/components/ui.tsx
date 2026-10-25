import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

export const colors = {
  ink: "#193b34",
  muted: "#61736a",
  green: "#167765",
  orange: "#bc5637",
  cream: "#f7f8f2",
  line: "#dce5dc",
  white: "#ffffff",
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
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        {
          backgroundColor: subtle
            ? "#e8efe7"
            : danger
              ? colors.orange
              : colors.green,
          opacity: disabled ? 0.45 : pressed ? 0.8 : 1,
        },
      ]}
    >
      <Text
        style={{
          color: subtle ? colors.ink : "white",
          fontWeight: "700",
          textAlign: "center",
        }}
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
  return (
    <View style={{ gap: 6, marginVertical: 5 }}>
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
        placeholderTextColor="#829286"
        style={[
          s.input,
          multiline && { minHeight: 92, textAlignVertical: "top" },
        ]}
      />
    </View>
  );
}
export function Card({ children }: { children: ReactNode }) {
  return <View style={s.card}>{children}</View>;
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
      style={{
        color: colors.ink,
        fontSize: small ? 20 : 30,
        lineHeight: small ? 27 : 36,
        fontWeight: "800",
        letterSpacing: -0.6,
        marginBottom: 8,
      }}
    >
      {children}
    </Text>
  );
}
export function Note({ children }: { children: ReactNode }) {
  return (
    <Text style={{ color: colors.muted, lineHeight: 21, marginVertical: 5 }}>
      {children}
    </Text>
  );
}
export function Chip({
  label,
  active,
  onPress,
}: {
  label: string;
  active?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={{
        borderRadius: 30,
        paddingVertical: 10,
        paddingHorizontal: 15,
        backgroundColor: active ? colors.ink : "#e8eee5",
      }}
    >
      <Text style={{ color: active ? "white" : colors.ink, fontWeight: "600" }}>
        {label}
      </Text>
    </Pressable>
  );
}
export const s = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" },
  card: {
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    borderRadius: 20,
    padding: 20,
    gap: 8,
    marginVertical: 7,
  },
  button: {
    paddingHorizontal: 18,
    paddingVertical: 14,
    minHeight: 46,
    borderRadius: 12,
    justifyContent: "center",
  },
  label: { color: colors.ink, fontWeight: "600" },
  input: {
    color: colors.ink,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    minHeight: 46,
    paddingHorizontal: 13,
    paddingVertical: 12,
    fontSize: 16,
  },
});
