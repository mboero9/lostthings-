import { useState } from "react";
import { Linking, Text, View } from "react-native";
import {
  Button,
  Card,
  Check,
  Chip,
  Field,
  Heading,
  Note,
  PillButton,
  colors,
  f,
  s,
} from "./components/ui";
import { request, setToken } from "./lib/api";
import type { User } from "./lib/types";
import type { Runner } from "./lib/useTypes";
import { SITE, privacySummary } from "./lib/legal";

export default function Account({
  user,
  run,
  busy,
  refreshUser,
  resetToken,
}: {
  user: User | null;
  run: Runner;
  busy: boolean;
  refreshUser: () => Promise<void>;
  resetToken?: string | null;
}) {
  const [mode, setMode] = useState<"login" | "register" | "reset">(
    resetToken ? "reset" : "login",
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [token, setCode] = useState(resetToken ?? "");
  const [terms, setTerms] = useState(false);
  const [adult, setAdult] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState("");
  const [showPrivacy, setShowPrivacy] = useState(false);
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
  // Mismo filtro que la API: el alias es público y no puede parecer un documento,
  // un teléfono, un correo ni un enlace.
  const aliasBlocked =
    /(?:\d[\s.\-]*){6,}|[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}|https?:\/\/|www\./i.test(
      name,
    );
  const missing =
    mode === "register"
      ? [
          !emailOk && "un correo válido",
          name.trim().length < 2 && "un alias de al menos 2 letras",
          aliasBlocked && "un alias sin 6 números seguidos, correos ni enlaces",
          password.length < 12 && "una contraseña de 12 caracteres o más",
          !terms && "aceptar los términos",
          !adult && "confirmar que sos mayor de edad",
        ].filter((x): x is string => Boolean(x))
      : mode === "reset"
        ? [
            !token.trim() && "el código o el enlace del correo",
            password.length < 12 &&
              "una contraseña nueva de 12 caracteres o más",
          ].filter((x): x is string => Boolean(x))
        : [!emailOk && "tu correo", !password && "tu contraseña"].filter(
            (x): x is string => Boolean(x),
          );
  if (user)
    return (
      <View style={{ gap: 14 }}>
        <Heading>Hola, {user.display_name}.</Heading>
        <Card>
          <Note>{user.email}</Note>
          <Note>
            {user.verified ? "✓ Correo verificado" : "Correo sin verificar"}
          </Note>
          <Note>
            El correo verificado habilita publicaciones y reclamos. No
            representa una verificación estatal de identidad.
          </Note>
        </Card>
        {!user.verified && (
          <Card>
            <Heading small>Verificá tu correo</Heading>
            <Field
              label="Código recibido por correo"
              value={token}
              onChangeText={setCode}
            />
            <Button
              title="Verificar correo"
              disabled={busy || !token}
              onPress={() =>
                void run(async () => {
                  await request("/auth/verify", "POST", { token });
                  setCode("");
                  await refreshUser();
                })
              }
            />
            <Button
              title="Reenviar código"
              subtle
              disabled={busy}
              onPress={() =>
                void run(async () => {
                  await request("/auth/resend", "POST", { email: user.email });
                  return "Si corresponde, recibirás un nuevo correo.";
                })
              }
            />
          </Card>
        )}
        <Button
          title="Cerrar sesión"
          subtle
          disabled={busy}
          onPress={() =>
            void run(async () => {
              await request("/auth/logout", "POST");
              await setToken(null);
              await refreshUser();
            })
          }
        />
        <Card>
          <Heading small>Privacidad y seguridad</Heading>
          <Note>
            No publicamos correo, teléfono, DNI, prueba de pertenencia ni
            ubicación exacta. Tu GPS se usa únicamente cuando tocás “Usar mi
            ubicación”.
          </Note>
          <Note>
            Las publicaciones y fotos pasan por revisión humana. Nunca envíes
            información bancaria ni pagues para recuperar documentos.
          </Note>
          <Button
            title="Leer el resumen de privacidad"
            subtle
            onPress={() => setShowPrivacy(!showPrivacy)}
          />
          {showPrivacy && <Note>{privacySummary}</Note>}
        </Card>
        <Card>
          <Heading small>Eliminar mi cuenta y mis datos</Heading>
          <Note>
            Se eliminan tus avisos, fotos, conversaciones y pruebas. Los cupones
            sin usar se cancelan. Se conservan sólo registros de transacciones
            anonimizados, como explica la política de privacidad.
          </Note>
          <Field
            label="Contraseña para eliminar"
            value={password}
            onChangeText={setPassword}
            secret
          />
          <Field
            label="Escribí ELIMINAR para continuar"
            value={confirmDelete}
            onChangeText={setConfirmDelete}
          />
          <Button
            title="Eliminar mi cuenta definitivamente"
            danger
            disabled={busy || !password || confirmDelete !== "ELIMINAR"}
            onPress={() =>
              void run(async () => {
                await request("/auth/me", "DELETE", { password });
                await setToken(null);
                setPassword("");
                await refreshUser();
                return "Cuenta y datos personales eliminados.";
              })
            }
          />
        </Card>
      </View>
    );
  return (
    <View style={{ gap: 12 }}>
      <Heading>Entrá para ayudar.</Heading>
      <Note>
        Podés buscar sin cuenta. Para publicar o contactar necesitamos tu correo
        verificado.
      </Note>
      <View style={s.row}>
        {(["login", "register", "reset"] as const).map((option) => (
          <Chip
            key={option}
            label={
              option === "login"
                ? "Ingresar"
                : option === "register"
                  ? "Crear cuenta"
                  : "Recuperar acceso"
            }
            active={mode === option}
            onPress={() => setMode(option)}
          />
        ))}
      </View>
      <Field
        label="Correo electrónico"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
      />
      {mode === "register" && (
        <>
          <Field
            label="Alias (evitá tu nombre completo)"
            value={name}
            onChangeText={setName}
          />
          {aliasBlocked ? (
            <Text
              style={[
                f.regular,
                { color: colors.coral, fontSize: 13.5, lineHeight: 20 },
              ]}
            >
              El alias lo ven otras personas, así que no puede tener 6 o más
              números seguidos (parecen un documento o un teléfono), correos ni
              enlaces. Probá con letras o con menos números.
            </Text>
          ) : (
            <Text style={[f.regular, { color: colors.faint, fontSize: 13 }]}>
              Lo ven otras personas. Sin nombre completo ni 6 números seguidos.
            </Text>
          )}
        </>
      )}
      <Field
        label={
          mode === "reset"
            ? "Nueva contraseña (mínimo 12 caracteres)"
            : "Contraseña (mínimo 12 caracteres)"
        }
        value={password}
        onChangeText={setPassword}
        secret
      />
      {mode === "register" && (
        <>
          <Check checked={terms} onToggle={() => setTerms(!terms)}>
            Acepto los Términos y condiciones y la Política de privacidad: sin
            datos sensibles, fraude, acoso ni cobros por devolver objetos. Mis
            avisos se moderan y mi correo no será público.
          </Check>
          <View style={[s.row, { marginLeft: 34 }]}>
            <PillButton
              title="Ver términos"
              onPress={() => void Linking.openURL(`${SITE}/terms.html`)}
            />
            <PillButton
              title="Ver privacidad"
              onPress={() => void Linking.openURL(`${SITE}/privacy.html`)}
            />
          </View>
          <Check checked={adult} onToggle={() => setAdult(!adult)}>
            Confirmo que tengo 18 años o más.
          </Check>
        </>
      )}
      {mode === "reset" && (
        <>
          <Button
            title="Enviar código de recuperación"
            subtle
            disabled={busy || !email}
            onPress={() =>
              void run(async () => {
                await request("/auth/forgot", "POST", { email });
                return "Si corresponde, recibirás un correo con un código de recuperación.";
              })
            }
          />
          <Field
            label="Código recibido por correo"
            value={token}
            onChangeText={setCode}
          />
        </>
      )}
      <Button
        title={
          mode === "login"
            ? "Ingresar"
            : mode === "register"
              ? "Crear mi cuenta"
              : "Restablecer contraseña"
        }
        disabled={busy || missing.length > 0}
        onPress={() =>
          void run(async () => {
            if (mode === "login") {
              const response = await request<{ access_token: string }>(
                "/auth/login",
                "POST",
                { email, password },
              );
              await setToken(response.access_token);
              setPassword("");
              await refreshUser();
            } else if (mode === "register") {
              await request("/auth/register", "POST", {
                email: email.trim(),
                password,
                display_name: name,
                terms_accepted: terms,
                adult_confirmed: adult,
              });
              setMode("login");
              setPassword("");
              return `Te enviamos un correo a ${email.trim()}. Tocá el enlace para verificar tu cuenta y después ingresá. Si no lo ves, revisá la carpeta de spam.`;
            } else {
              await request("/auth/reset", "POST", { token, password });
              setMode("login");
              setCode("");
              setPassword("");
              return "Contraseña actualizada. Ya podés ingresar.";
            }
          })
        }
      />
      {missing.length > 0 && (email || password || name) && (
        <Note>Para continuar falta: {missing.join(", ")}.</Note>
      )}
    </View>
  );
}
