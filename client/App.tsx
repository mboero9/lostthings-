import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { useFonts } from "expo-font";
import { Inter_400Regular } from "@expo-google-fonts/inter/400Regular";
import { Inter_500Medium } from "@expo-google-fonts/inter/500Medium";
import { Inter_600SemiBold } from "@expo-google-fonts/inter/600SemiBold";
import { Inter_700Bold } from "@expo-google-fonts/inter/700Bold";
import { Unbounded_500Medium } from "@expo-google-fonts/unbounded/500Medium";
import { Unbounded_700Bold } from "@expo-google-fonts/unbounded/700Bold";
import { Backdrop, LogoMark, Wordmark } from "./src/components/Brand";
import Explore from "./src/Explore";
import Publish from "./src/Publish";
import Inbox from "./src/Inbox";
import Benefits from "./src/Benefits";
import Account from "./src/Account";
import Moderation from "./src/Moderation";
import { Button, Card, Heading, Note, colors, f, s } from "./src/components/ui";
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
const webCss = `
html, body, #root { background: ${colors.bg}; }
body { -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale; }
::selection { background: rgba(91,245,200,0.28); color: #fff; }
:focus-visible { outline: 2px solid ${colors.signal}; outline-offset: 3px; }
input, textarea { caret-color: ${colors.signal}; }
input:-webkit-autofill { -webkit-box-shadow: 0 0 0 40px #0c1222 inset; -webkit-text-fill-color: ${colors.ink}; }
::-webkit-scrollbar { width: 10px; height: 10px; }
::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.12); border-radius: 10px; }
::-webkit-scrollbar-track { background: transparent; }
`;

function useWebChrome() {
  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    const style = document.createElement("style");
    style.textContent = webCss;
    document.head.appendChild(style);
    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement("meta");
      meta.setAttribute("name", "theme-color");
      document.head.appendChild(meta);
    }
    meta.setAttribute("content", colors.bg);
    document.title = "Lost Things · Cosas perdidas y encontradas";
    return () => style.remove();
  }, []);
}

/** Enlaces que llegan desde el conector de IA: ?draft=<token> (borrador) y ?post=<id> (aviso). */
function readLinks() {
  if (Platform.OS !== "web" || typeof window === "undefined")
    return { draft: null, post: null };
  const params = new URLSearchParams(window.location.search);
  const draft = params.get("draft");
  const post = params.get("post");
  if (draft || post) {
    // Sacar el token de la barra de direcciones: no queda en capturas ni en el historial.
    params.delete("draft");
    params.delete("post");
    const rest = params.toString();
    window.history.replaceState(
      null,
      "",
      window.location.pathname + (rest ? `?${rest}` : ""),
    );
  }
  return {
    draft: draft && /^[A-Za-z0-9_-]{20,64}$/.test(draft) ? draft : null,
    post: post && /^[0-9a-f-]{36}$/i.test(post) ? post : null,
  };
}
const links = readLinks();

export default function App() {
  useWebChrome();
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Unbounded_500Medium,
    Unbounded_700Bold,
  });
  const [draftToken, setDraftToken] = useState<string | null>(links.draft);
  const [screen, setScreen] = useState<Screen>(() =>
    links.draft
      ? "publish"
      : Platform.OS === "web" &&
          typeof window !== "undefined" &&
          new URLSearchParams(window.location.search).get("screen") ===
            "account"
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
  // Si llegó un borrador y la persona acaba de ingresar, volver a Publicar.
  useEffect(() => {
    if (draftToken && user?.verified && screen === "account")
      setScreen("publish");
  }, [user?.id, user?.verified]);
  if (!fontsLoaded && !fontError)
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: colors.bg,
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <ActivityIndicator
          color={colors.signal}
          accessibilityLabel="Cargando"
        />
      </View>
    );
  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        <StatusBar style="light" />
        <ScrollView
          contentContainerStyle={{
            paddingHorizontal: 20,
            paddingTop: 18,
            paddingBottom: 48,
          }}
          keyboardShouldPersistTaps="handled"
        >
          <Backdrop />
          <View
            style={{
              width: "100%",
              maxWidth: 1040,
              alignSelf: "center",
              gap: 16,
            }}
          >
            <View
              style={[
                s.row,
                {
                  justifyContent: "space-between",
                  paddingVertical: 6,
                },
              ]}
            >
              <View style={[s.row, { gap: 12 }]}>
                <LogoMark size={40} />
                <Wordmark />
              </View>
              {user && (
                <View
                  style={[
                    s.row,
                    {
                      gap: 6,
                      paddingVertical: 7,
                      paddingHorizontal: 13,
                      borderRadius: 999,
                      borderWidth: 1,
                      borderColor: "rgba(91,245,200,0.35)",
                      backgroundColor: "rgba(91,245,200,0.07)",
                    },
                  ]}
                >
                  <Text
                    style={[f.bold, { color: colors.signal, fontSize: 14 }]}
                  >
                    {user.points}
                  </Text>
                  <Text
                    style={[f.medium, { color: colors.muted, fontSize: 13 }]}
                  >
                    puntos
                  </Text>
                </View>
              )}
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ flexGrow: 0, marginHorizontal: -20 }}
              contentContainerStyle={{ paddingHorizontal: 20 }}
            >
              <View
                accessibilityRole="tablist"
                style={[
                  s.row,
                  {
                    flexWrap: "nowrap",
                    alignSelf: "flex-start",
                    gap: 4,
                    padding: 5,
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor: colors.line,
                    backgroundColor: "rgba(10,15,30,0.7)",
                  },
                ]}
              >
                {[
                  ...tabs,
                  ...(isMod
                    ? [{ id: "moderation" as const, label: "Moderación" }]
                    : []),
                ].map((tab) => {
                  const active = screen === tab.id;
                  return (
                    <Pressable
                      key={tab.id}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: active }}
                      onPress={() => {
                        setScreen(tab.id);
                        setNotice(null);
                      }}
                      style={({ pressed }) => ({
                        paddingVertical: 9,
                        paddingHorizontal: 16,
                        borderRadius: 999,
                        backgroundColor: active
                          ? colors.ink
                          : pressed
                            ? colors.surface2
                            : "transparent",
                      })}
                    >
                      <Text
                        style={[
                          active ? f.semibold : f.medium,
                          {
                            fontSize: 14,
                            color: active ? colors.bg : colors.muted,
                          },
                        ]}
                      >
                        {tab.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>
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
                  padding: 16,
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: notice.error
                    ? "rgba(255,122,92,0.45)"
                    : "rgba(91,245,200,0.4)",
                  backgroundColor: notice.error
                    ? "rgba(255,122,92,0.08)"
                    : "rgba(91,245,200,0.07)",
                }}
              >
                <Text
                  style={[f.regular, { color: colors.ink, lineHeight: 22 }]}
                >
                  {notice.text}
                </Text>
                <Text
                  onPress={() => setNotice(null)}
                  style={[
                    f.semibold,
                    {
                      color: notice.error ? colors.coral : colors.signal,
                      marginTop: 8,
                    },
                  ]}
                >
                  Cerrar aviso
                </Text>
              </View>
            )}
            <View
              style={
                screen === "explore"
                  ? undefined
                  : {
                      width: "100%",
                      maxWidth: 680,
                      paddingTop: 18,
                      gap: 14,
                    }
              }
            >
              {needsAccount ? (
                <Card>
                  <Heading small>
                    {draftToken && screen === "publish"
                      ? "Tu aviso está listo para revisar"
                      : "Ingresá para continuar"}
                  </Heading>
                  <Note>
                    {draftToken && screen === "publish"
                      ? "Tu asistente de IA preparó un borrador. Ingresá o creá tu cuenta y te lo mostramos para que lo revises y lo publiques."
                      : "Para proteger los contactos necesitamos una cuenta."}
                  </Note>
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
                      initialPostId={links.post}
                    />
                  )}
                  {screen === "publish" && (
                    <Publish
                      run={run}
                      busy={busy}
                      draftToken={draftToken}
                      onDraftUsed={() => setDraftToken(null)}
                    />
                  )}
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
            </View>
            <View
              style={{
                borderTopWidth: 1,
                borderColor: colors.line,
                marginTop: 28,
                paddingTop: 20,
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
