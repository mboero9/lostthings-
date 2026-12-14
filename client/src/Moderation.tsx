import { useEffect, useState } from "react";
import { Image, Text, View } from "react-native";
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
import { moderationImage, request } from "./lib/api";
import type { Message, Post } from "./lib/types";
import type { Runner } from "./lib/useTypes";

type Report = {
  id: string;
  post_id: string;
  claim_id?: string;
  reason: string;
  detail: string;
};
type Return = {
  id: string;
  title: string;
  prior_pair_rewards: number;
  owner_id: string;
  finder_id: string;
};
function ProtectedPhoto({ id, run }: { id: string; run: Runner }) {
  const [uri, setUri] = useState<string>();
  return uri ? (
    <Image
      source={{ uri }}
      style={{ height: 240, width: "100%", borderRadius: 12 }}
      accessibilityLabel="Foto pendiente de revisión"
    />
  ) : (
    <Button
      title="Inspeccionar foto privada"
      subtle
      onPress={() =>
        void run(async () => {
          setUri(await moderationImage(id));
        })
      }
    />
  );
}

export default function Moderation({
  run,
  busy,
}: {
  run: Runner;
  busy: boolean;
}) {
  const [posts, setPosts] = useState<Post[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [returns, setReturns] = useState<Return[]>([]);
  const [reason, setReason] = useState("");
  const [evidence, setEvidence] = useState<Message[]>([]);
  async function load() {
    const [p, r, ret] = await Promise.all([
      request<Post[]>("/moderation/posts"),
      request<Report[]>("/moderation/reports"),
      request<Return[]>("/moderation/returns"),
    ]);
    setPosts(p);
    setReports(r);
    setReturns(ret);
  }
  useEffect(() => {
    void run(load);
  }, []);
  return (
    <View style={{ gap: 12 }}>
      <Heading>Moderación</Heading>
      <Note>
        Revisá texto y todas las fotos. Ocultá números de documentos, nombres
        completos, firmas, direcciones, teléfonos, códigos y contenido abusivo.
        Si faltan elementos para decidir, mantené el aviso pendiente.
      </Note>
      <Field
        label="Motivo de la decisión (sin datos personales)"
        value={reason}
        onChangeText={setReason}
      />
      <Button
        title="Actualizar cola"
        subtle
        disabled={busy}
        onPress={() => void run(load)}
      />
      <Heading small>Publicaciones para revisar</Heading>
      {posts.length === 0 && <Note>No hay publicaciones pendientes.</Note>}
      {posts.map((post) => (
        <Card key={post.id}>
          <Heading small>{post.title}</Heading>
          <Note>{post.description}</Note>
          <Note>
            {post.category} · {post.status} · {post.occurred_on}
          </Note>
          {post.photo_ids.map((id) => (
            <ProtectedPhoto key={id} id={id} run={run} />
          ))}
          <View style={s.row}>
            {(["approve", "hide"] as const).map((action) => (
              <Button
                key={action}
                title={
                  action === "approve"
                    ? "Aprobar publicación"
                    : "Ocultar publicación"
                }
                subtle={action === "hide"}
                disabled={busy || reason.length < 5}
                onPress={() =>
                  void run(async () => {
                    await request(`/moderation/posts/${post.id}`, "POST", {
                      action,
                      reason,
                    });
                    await load();
                  })
                }
              />
            ))}
          </View>
        </Card>
      ))}
      <Heading small>Reportes abiertos</Heading>
      {reports.length === 0 && <Note>No hay reportes abiertos.</Note>}
      {reports.map((report) => (
        <Card key={report.id}>
          <Text style={[f.semibold, { color: colors.ink }]}>
            {report.reason}
          </Text>
          <Note>{report.detail}</Note>
          <Note>Aviso: {report.post_id}</Note>
          {report.claim_id && (
            <Button
              title="Revisar mensajes reportados (queda auditado)"
              subtle
              disabled={busy}
              onPress={() =>
                void run(async () => {
                  setEvidence(
                    await request<Message[]>(
                      `/moderation/reports/${report.id}/evidence`,
                    ),
                  );
                })
              }
            />
          )}
        </Card>
      ))}
      {evidence.map((message) => (
        <Card key={message.id}>
          <Note>{message.created_at}</Note>
          <Text style={[f.regular, { color: colors.ink }]}>{message.body}</Text>
        </Card>
      ))}
      <Heading small>Devoluciones pendientes de puntos</Heading>
      {returns.length === 0 && <Note>No hay devoluciones por revisar.</Note>}
      {returns.map((record) => (
        <Card key={record.id}>
          <Heading small>{record.title}</Heading>
          <Note>
            Premios anteriores entre esta pareja: {record.prior_pair_rewards}
          </Note>
          <Note>
            Revisá indicios de cuentas coordinadas, avisos duplicados y
            confirmaciones ficticias. El sistema limita los premios por semana y
            por pareja.
          </Note>
          <View style={s.row}>
            {(["approve", "reject"] as const).map((action) => (
              <Button
                key={action}
                title={
                  action === "approve"
                    ? "Acreditar 100 puntos"
                    : "Rechazar premio"
                }
                subtle={action === "reject"}
                disabled={busy || reason.length < 5}
                onPress={() =>
                  void run(async () => {
                    await request(`/moderation/returns/${record.id}`, "POST", {
                      action,
                      reason,
                    });
                    await load();
                  })
                }
              />
            ))}
          </View>
        </Card>
      ))}
    </View>
  );
}
