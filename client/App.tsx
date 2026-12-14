import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Linking,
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
import { Nunito_700Bold } from "@expo-google-fonts/nunito/700Bold";
import { Nunito_800ExtraBold } from "@expo-google-fonts/nunito/800ExtraBold";
import { Backdrop, LogoMark, Wordmark } from "./src/components/Brand";
import Explore from "./src/Explore";
import Publish from "./src/Publish";
import Inbox from "./src/Inbox";
import Benefits from "./src/Benefits";
import Account from "./src/Account";
import Moderation from "./src/Moderation";
import {
  Button,
  Card,
  Heading,
  Note,
  colors,
  f,
  lift,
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
const SITE = "https://lostthings.us";

const webCss = `
html, body, #root { background: ${colors.bg}; }
body { -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale; }
::selection { background: rgba(11,122,110,0.18); color: ${colors.ink}; }
:focus-visible { outline: 2px solid ${colors.signal}; outline-offset: 3px; }
input, textarea { caret-color: ${colors.signal}; }
input:-webkit-autofill { -webkit-box-shadow: 0 0 0 40px #ffffff inset; -webkit-text-fill-color: ${colors.ink}; }
::-webkit-scrollbar { width: 10px; height: 10px; }
::-webkit-scrollbar-thumb { background: rgba(43,29,20,0.18); border-radius: 10px; }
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
    return { draft: null, post: null, verify: null, reset: null };
  const params = new URLSearchParams(window.location.search);
  const draft = params.get("draft");
  const post = params.get("post");
  const verify = params.get("verify");
  const reset = params.get("reset");
  if (draft || post || verify || reset) {
    // Sacar los tokens de la barra de direcciones: no quedan en capturas ni en el historial.
    for (const key of ["draft", "post", "verify", "reset"]) params.delete(key);
    const rest = params.toString();
    window.history.replaceState(
      null,
      "",
      window.location.pathname + (rest ? `?${rest}` : ""),
    );
  }
  const token = (value: string | null) =>
    value && /^[A-Za-z0-9_-]{20,200}$/.test(value) ? value : null;
  return {
    draft: token(draft),
    post: post && /^[0-9a-f-]{36}$/i.test(post) ? post : null,
    verify: token(verify),
    reset: token(reset),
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
    Nunito_700Bold,
    Nunito_800ExtraBold,
  });
  const [draftToken, setDraftToken] = useState<string | null>(links.draft);
  const [screen, setScreen] = useState<Screen>(() =>
    links.draft
      ? "publish"
      : links.verify || links.reset
        ? "account"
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
    if (links.verify)
      void run(async () => {
        await request("/auth/verify", "POST", { token: links.verify });
        await refreshUser();
        return "Tu correo quedó verificado. Ingresá con tu correo y contraseña para publicar y responder avisos.";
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
        <StatusBar style="dark" />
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
                      borderColor: colors.signalLine,
                      backgroundColor: colors.signalSoft,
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
                    backgroundColor: colors.surface,
                    ...lift(1),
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
                          ? colors.signal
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
                            color: active ? colors.onSignal : colors.muted,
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
                    ? colors.coralLine
                    : colors.signalLine,
                  backgroundColor: notice.error
                    ? colors.coralSoft
                    : colors.signalSoft,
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
                      resetToken={links.reset}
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
                paddingTop: 22,
                gap: 14,
              }}
            >
              <View
                style={[s.row, { justifyContent: "space-between", gap: 16 }]}
              >
                <View style={[s.row, { gap: 10 }]}>
                  <LogoMark size={26} />
                  <Wordmark size={15} />
                </View>
                <View style={[s.row, { gap: 18 }]}>
                  {[
                    {
                      label: "Términos y condiciones",
                      url: `${SITE}/terms.html`,
                    },
                    { label: "Privacidad", url: `${SITE}/privacy.html` },
                    {
                      label: "Eliminar cuenta",
                      url: `${SITE}/delete-account.html`,
                    },
                    {
                      label: "contacto@lostthings.us",
                      url: "mailto:contacto@lostthings.us",
                    },
                  ].map((item) => (
                    <Text
                      key={item.label}
                      accessibilityRole="link"
                      onPress={() => void Linking.openURL(item.url)}
                      style={[
                        f.medium,
                        { color: colors.muted, fontSize: 13.5 },
                      ]}
                    >
                      {item.label}
                    </Text>
                  ))}
                </View>
              </View>
              <Text
                style={[
                  f.regular,
                  { color: colors.faint, fontSize: 13, lineHeight: 20 },
                ]}
              >
                Lost Things es una plataforma gratuita que pone en contacto a
                quien pierde un objeto con quien lo encuentra. No custodia
                objetos, no garantiza su recuperación ni responde por los
                acuerdos, entregas o conductas entre usuarios. Coordiná siempre
                en lugares públicos y nunca pagues por adelantado.
              </Text>
              <View
                style={[s.row, { justifyContent: "space-between", gap: 8 }]}
              >
                <Text
                  style={[f.regular, { color: colors.faint, fontSize: 13 }]}
                >
                  © {new Date().getFullYear()} Lost Things. Todos los derechos
                  reservados.
                </Text>
                <Text
                  accessibilityRole="link"
                  onPress={() => void Linking.openURL("https://mbdevs.xyz")}
                  style={[f.regular, { color: colors.faint, fontSize: 13 }]}
                >
                  Hecho con <Text style={{ color: colors.coral }}>♥</Text> por{" "}
                  <Text style={[f.semibold, { color: colors.signal }]}>
                    mbdevs.xyz
                  </Text>
                </Text>
              </View>
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
