import { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import {
  Button,
  Card,
  Field,
  Heading,
  Note,
  colors,
  f,
  s,
} from "./components/ui";
import { request } from "./lib/api";
import type { Claim, Message, User } from "./lib/types";
import type { Runner } from "./lib/useTypes";

export default function Inbox({
  user,
  run,
  busy,
  refreshUser,
}: {
  user: User;
  run: Runner;
  busy: boolean;
  refreshUser: () => Promise<void>;
}) {
  const [claims, setClaims] = useState<Claim[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [body, setBody] = useState("");
  const [report, setReport] = useState("");
  const activeRef = useRef<string | null>(null);
  const lastRef = useRef<string | null>(null);
  async function loadClaims() {
    setClaims(await request<Claim[]>("/me/claims"));
  }
  async function loadMessages(id: string) {
    const after = lastRef.current;
    const rows = await request<Message[]>(
      `/claims/${id}/messages?take=100${after ? `&after=${after}` : ""}`,
    );
    if (activeRef.current !== id) return;
    if (rows.length) {
      lastRef.current = rows[rows.length - 1]!.id;
      setMessages((old) => [
        ...old,
        ...rows.filter((row) => !old.some((m) => m.id === row.id)),
      ]);
    }
  }
  useEffect(() => {
    void run(loadClaims);
  }, []);
  useEffect(() => {
    activeRef.current = active;
    lastRef.current = null;
    setMessages([]);
    if (!active) return;
    void run(() => loadMessages(active));
    const timer = setInterval(() => {
      void run(() => loadMessages(active));
    }, 12000);
    return () => {
      clearInterval(timer);
      activeRef.current = null;
    };
  }, [active]);
  const selected = claims.find((claim) => claim.id === active);
  return (
    <View style={{ gap: 12 }}>
      <Heading>Una conversación,{"\n"}un reencuentro.</Heading>
      <Note>
        El chat y las pruebas de pertenencia son privados. Moderación puede
        revisar mensajes reportados; esa consulta queda registrada.
      </Note>
      <Button
        title="Actualizar reclamos"
        subtle
        disabled={busy}
        onPress={() => void run(loadClaims)}
      />
      {claims.length === 0 && (
        <Card>
          <Note>
            No tenés reclamos todavía. Cuando contactes un aviso o alguien
            reclame el tuyo aparecerá acá.
          </Note>
        </Card>
      )}
      {claims.map((claim) => (
        <Card key={claim.id}>
          <Heading small>{claim.title}</Heading>
          <Note>
            {claim.publisher_id === user.id ? "Reclamo recibido" : "Tu reclamo"}{" "}
            · {claim.status}
          </Note>
          <Button
            title={
              claim.id === active
                ? "Conversación abierta"
                : "Abrir conversación"
            }
            subtle
            onPress={() => setActive(claim.id)}
          />
        </Card>
      ))}
      {selected && (
        <Card>
          <Heading small>{selected.title}</Heading>
          <Note>Prueba privada: {selected.proof}</Note>
          {selected.publisher_id === user.id &&
            selected.status === "pending" && (
              <>
                <Note>
                  Pedí un detalle que no sea público. Verificar el correo no
                  acredita identidad legal ni propiedad.
                </Note>
                <View style={s.row}>
                  <Button
                    title="Aceptar reclamo"
                    disabled={busy}
                    onPress={() =>
                      void run(async () => {
                        await request(`/claims/${selected.id}/accept`, "POST");
                        await loadClaims();
                      })
                    }
                  />
                  <Button
                    title="Rechazar"
                    subtle
                    disabled={busy}
                    onPress={() =>
                      void run(async () => {
                        await request(`/claims/${selected.id}/reject`, "POST");
                        await loadClaims();
                      })
                    }
                  />
                </View>
              </>
            )}
          {messages.map((message) => (
            <View
              key={message.id}
              style={{
                padding: 14,
                borderRadius: 16,
                borderWidth: 1,
                borderColor:
                  message.sender_id === user.id
                    ? "rgba(91,245,200,0.3)"
                    : colors.line,
                backgroundColor:
                  message.sender_id === user.id
                    ? "rgba(91,245,200,0.07)"
                    : colors.surface,
                alignSelf:
                  message.sender_id === user.id ? "flex-end" : "flex-start",
                maxWidth: "88%",
              }}
            >
              <Text style={[f.semibold, { color: colors.ink, fontSize: 13 }]}>
                {message.sender_id === user.id ? "Vos" : "La otra persona"}
              </Text>
              <Text style={[f.regular, { color: colors.ink, lineHeight: 22 }]}>
                {message.body}
              </Text>
              <Note>
                {new Date(message.created_at).toLocaleString("es-AR")}
              </Note>
            </View>
          ))}
          <Button
            title="Actualizar / cargar más mensajes"
            subtle
            disabled={busy}
            onPress={() => void run(() => loadMessages(selected.id))}
          />
          <Field
            label="Mensaje privado"
            value={body}
            onChangeText={setBody}
            multiline
            placeholder="Coordiná un punto público de entrega. No envíes DNI completo ni números de tarjetas."
          />
          <Button
            title="Enviar mensaje"
            disabled={busy || !body.trim() || selected.status === "rejected"}
            onPress={() =>
              void run(async () => {
                await request(`/claims/${selected.id}/messages`, "POST", {
                  body,
                });
                setBody("");
                await loadMessages(selected.id);
              })
            }
          />
          {selected.return_id && (
            <>
              <Note>
                Dueño confirmó: {selected.owner_confirmed ? "sí" : "no"} · Quien
                devuelve confirmó: {selected.finder_confirmed ? "sí" : "no"}
              </Note>
              <Button
                title="Confirmar que el objeto fue devuelto"
                disabled={busy}
                onPress={() =>
                  void run(async () => {
                    await request(
                      `/returns/${selected.return_id}/confirm`,
                      "POST",
                    );
                    await loadClaims();
                    await refreshUser();
                  })
                }
              />
              <Note>
                Puntos: {selected.reward_status}. Se revisan después de ambas
                confirmaciones.
              </Note>
            </>
          )}
          <Field
            label="Reportar esta conversación"
            value={report}
            onChangeText={setReport}
          />
          <Button
            title="Reportar mensajes"
            subtle
            disabled={busy || report.length < 5}
            onPress={() =>
              void run(async () => {
                await request(`/claims/${selected.id}/reports`, "POST", {
                  reason: "abuse",
                  detail: report,
                });
                setReport("");
                return "Reporte recibido. Moderación revisará la conversación.";
              })
            }
          />
          <Button
            title="Bloquear a esta persona"
            subtle
            disabled={busy}
            onPress={() =>
              void run(async () => {
                const other =
                  user.id === selected.publisher_id
                    ? selected.claimant_id
                    : selected.publisher_id;
                await request(`/users/${other}/block`, "POST");
                setActive(null);
                await loadClaims();
              })
            }
          />
        </Card>
      )}
    </View>
  );
}
