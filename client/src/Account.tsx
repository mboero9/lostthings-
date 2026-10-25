import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import {
  Button,
  Card,
  Chip,
  Field,
  Heading,
  Note,
  colors,
  s,
} from "./components/ui";
import { request, setToken } from "./lib/api";
import type { User } from "./lib/types";
import type { Runner } from "./lib/useTypes";
import { privacySummary } from "./lib/legal";

export default function Account({
  user,
  run,
  busy,
  refreshUser,
}: {
  user: User | null;
  run: Runner;
  busy: boolean;
  refreshUser: () => Promise<void>;
}) {
  const [mode, setMode] = useState<"login" | "register" | "reset">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [token, setCode] = useState("");
  const [terms, setTerms] = useState(false);
  const [adult, setAdult] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState("");
  const [showPrivacy, setShowPrivacy] = useState(false);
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
            title="Leer información de privacidad del piloto"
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
            anonimizados; las copias de seguridad vencen según la política del
            despliegue.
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
        <Field
          label="Alias (evitá tu nombre completo)"
          value={name}
          onChangeText={setName}
        />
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
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: terms }}
            onPress={() => setTerms(!terms)}
            style={{ padding: 12 }}
          >
            <Text style={{ color: colors.ink }}>
              {terms ? "☑" : "☐"} Acepto las normas: sin datos sensibles,
              fraude, acoso ni cobros por devolver documentos. Mis avisos se
              moderan y mi correo no será público.
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: adult }}
            onPress={() => setAdult(!adult)}
            style={{ padding: 12 }}
          >
            <Text style={{ color: colors.ink }}>
              {adult ? "☑" : "☐"} Confirmo que tengo 18 años o más.
            </Text>
          </Pressable>
          <Note>
            Este piloto requiere términos y política de privacidad definitivos
            antes de abrirse al público.
          </Note>
          <Button
            title="Leer información de privacidad del piloto"
            subtle
            onPress={() => setShowPrivacy(!showPrivacy)}
          />
          {showPrivacy && <Note>{privacySummary}</Note>}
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
        disabled={
          busy ||
          !email ||
          !password ||
          (mode === "register" && (!terms || !adult))
        }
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
                email,
                password,
                display_name: name,
                terms_accepted: terms,
                adult_confirmed: adult,
              });
              setMode("login");
              setPassword("");
              return "Revisá tu correo. Ingresá y pegá el código en Cuenta para verificarlo.";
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
    </View>
  );
}
