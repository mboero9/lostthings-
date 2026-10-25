import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  Text,
  View,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import Explore from "./src/Explore";
import Publish from "./src/Publish";
import Inbox from "./src/Inbox";
import Benefits from "./src/Benefits";
import Account from "./src/Account";
import Moderation from "./src/Moderation";
import {
  Button,
  Card,
  Chip,
  Heading,
  Note,
  colors,
  s,
} from "./src/components/ui";
import { request, restoreToken, setUnauthorizedHandler } from "./src/lib/api";
import type { User } from "./src/lib/types";
import type { Runner } from "./src/lib/useTypes";

type Screen =
  "explore" | "publish" | "messages" | "benefits" | "account" | "moderation";
const tabs: { id: Screen; label: string }[] = [
  { id: "explore", label: "Explorar" },
  { id: "publish", label: "Publicar" },
  { id: "messages", label: "Mensajes" },
  { id: "benefits", label: "Beneficios" },
  { id: "account", label: "Cuenta" },
];
export default function App() {
  const [screen, setScreen] = useState<Screen>(() =>
    Platform.OS === "web" &&
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("screen") === "account"
      ? "account"
      : "explore",
  );
  const [user, setUser] = useState<User | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(
    null,
  );
  const pending = useRef(0);
  const run: Runner = useCallback(async (job) => {
    pending.current++;
    setBusy(true);
    try {
      const result = await job();
      if (typeof result === "string") setNotice({ text: result, error: false });
    } catch (error) {
      setNotice({
        text:
          error instanceof Error
            ? error.message
            : "No se pudo completar. Reintentá.",
        error: true,
      });
    } finally {
      pending.current--;
      setBusy(pending.current > 0);
    }
  }, []);
  const refreshUser = useCallback(async () => {
    try {
      setUser(await request<User>("/auth/me"));
    } catch {
      setUser(null);
    }
  }, []);
  useEffect(() => {
    setUnauthorizedHandler(() => setUser(null));
    void run(async () => {
      await restoreToken();
      await refreshUser();
    });
  }, []);
  const needsAccount =
    ["publish", "messages", "moderation"].includes(screen) && !user;
  const needsVerified =
    ["publish", "messages"].includes(screen) && !!user && !user.verified;
  const isMod = user?.role === "moderator" || user?.role === "admin";
  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.cream }}>
        <StatusBar style="dark" />
        <ScrollView
          contentContainerStyle={{
            paddingHorizontal: 20,
            paddingTop: 18,
            paddingBottom: 40,
          }}
          keyboardShouldPersistTaps="handled"
        >
          <View
            style={{
              width: "100%",
              maxWidth: 960,
              alignSelf: "center",
              gap: 14,
            }}
          >
            <View
              style={[
                s.row,
                { justifyContent: "space-between", marginBottom: 4 },
              ]}
            >
              <View style={s.row}>
                <View
                  style={{
                    width: 42,
                    height: 42,
                    borderRadius: 15,
                    backgroundColor: colors.green,
                    justifyContent: "center",
                    alignItems: "center",
                  }}
                >
                  <Text
                    style={{ color: "white", fontSize: 25, fontWeight: "700" }}
                  >
                    ↺
                  </Text>
                </View>
                <View>
                  <Text
                    style={{
                      color: colors.ink,
                      fontWeight: "900",
                      fontSize: 23,
                      letterSpacing: -0.8,
                    }}
                  >
                    Lost Things
                  </Text>
                  <Text style={{ color: colors.muted, fontSize: 12 }}>
                    Lo perdido puede volver.
                  </Text>
                </View>
              </View>
              {user && (
                <Text style={{ color: colors.green, fontWeight: "800" }}>
                  {user.points} puntos
                </Text>
              )}
            </View>
            <View style={s.row}>
              {[
                ...tabs,
                ...(isMod
                  ? [{ id: "moderation" as const, label: "Moderación" }]
                  : []),
              ].map((tab) => (
                <Chip
                  key={tab.id}
                  label={tab.label}
                  active={screen === tab.id}
                  onPress={() => {
                    setScreen(tab.id);
                    setNotice(null);
                  }}
                />
              ))}
            </View>
            {busy && (
              <ActivityIndicator
                color={colors.green}
                accessibilityLabel="Cargando"
              />
            )}
            {notice && (
              <View
                accessibilityRole="alert"
                style={{
                  padding: 15,
                  borderRadius: 12,
                  backgroundColor: notice.error ? "#fce8df" : "#e1efe8",
                }}
              >
                <Text style={{ color: colors.ink, lineHeight: 22 }}>
                  {notice.text}
                </Text>
                <Text
                  onPress={() => setNotice(null)}
                  style={{
                    color: colors.green,
                    marginTop: 8,
                    fontWeight: "700",
                  }}
                >
                  Cerrar aviso
                </Text>
              </View>
            )}
            {needsAccount ? (
              <Card>
                <Heading small>Ingresá para continuar</Heading>
                <Note>Para proteger los contactos necesitamos una cuenta.</Note>
                <Button
                  title="Ir a mi cuenta"
                  onPress={() => setScreen("account")}
                />
              </Card>
            ) : needsVerified ? (
              <Card>
                <Heading small>Falta verificar tu correo</Heading>
                <Button
                  title="Verificar desde Cuenta"
                  onPress={() => setScreen("account")}
                />
              </Card>
            ) : (
              <>
                {screen === "explore" && (
                  <Explore
                    user={user}
                    run={run}
                    busy={busy}
                    onLogin={() => setScreen("account")}
                  />
                )}
                {screen === "publish" && <Publish run={run} busy={busy} />}
                {screen === "messages" && user && (
                  <Inbox
                    user={user}
                    run={run}
                    busy={busy}
                    refreshUser={refreshUser}
                  />
                )}
                {screen === "benefits" && (
                  <Benefits
                    user={user}
                    run={run}
                    busy={busy}
                    refreshUser={refreshUser}
                  />
                )}
                {screen === "account" && (
                  <Account
                    user={user}
                    run={run}
                    busy={busy}
                    refreshUser={refreshUser}
                  />
                )}
                {screen === "moderation" && isMod && (
                  <Moderation run={run} busy={busy} />
                )}
              </>
            )}
            <View
              style={{
                borderTopWidth: 1,
                borderColor: colors.line,
                marginTop: 18,
                paddingTop: 16,
              }}
            >
              <Note>
                Lost Things · Buscar, publicar y contactar siempre es gratis.
              </Note>
              <Note>
                Base de prueba · No publiques información personal real hasta
                configurar el servicio y su política de privacidad.
              </Note>
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
