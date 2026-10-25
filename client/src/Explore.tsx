import { useEffect, useRef, useState } from "react";
import { Image, Modal, ScrollView, Text, View } from "react-native";
import * as Location from "expo-location";
import Map from "./components/Map";
import {
  Button,
  Card,
  Chip,
  Field,
  Heading,
  Note,
  s,
  colors,
} from "./components/ui";
import { API, request } from "./lib/api";
import {
  BA,
  categories,
  type Category,
  type Point,
  type Post,
  type User,
} from "./lib/types";
import type { Runner } from "./lib/useTypes";

export default function Explore({
  user,
  run,
  busy,
  onLogin,
}: {
  user: User | null;
  run: Runner;
  busy: boolean;
  onLogin: () => void;
}) {
  const [center, setCenter] = useState<Point>(BA);
  const [latitude, setLatitude] = useState(String(BA.latitude));
  const [longitude, setLongitude] = useState(String(BA.longitude));
  const [radius, setRadius] = useState(2000);
  const [category, setCategory] = useState<Category | undefined>();
  const [kind, setKind] = useState<"found" | "lost" | undefined>();
  const [items, setItems] = useState<Post[]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [selected, setSelected] = useState<Post | null>(null);
  const [proof, setProof] = useState("");
  const [report, setReport] = useState("");
  const [searched, setSearched] = useState(false);
  const searchSequence = useRef(0);
  async function search(offset = 0) {
    const sequence = ++searchSequence.current;
    const query =
      `latitude=${center.latitude}&longitude=${center.longitude}&radius_m=${radius}&offset=${offset}` +
      (category ? `&category=${category}` : "") +
      (kind ? `&kind=${kind}` : "");
    const data = await request<{ items: Post[]; next_offset: number | null }>(
      `/posts?${query}`,
    );
    if (sequence !== searchSequence.current) return;
    setItems((old) => (offset ? [...old, ...data.items] : data.items));
    setNext(data.next_offset);
    setSearched(true);
  }
  useEffect(() => {
    void run(() => search());
  }, [center.latitude, center.longitude, radius, category, kind]);
  function pick(point: Point) {
    setCenter(point);
    setLatitude(String(point.latitude));
    setLongitude(String(point.longitude));
  }
  function choose(post: Post) {
    setSelected(post);
    setProof("");
    setReport("");
  }
  return (
    <View style={{ gap: 14 }}>
      <View style={{ paddingVertical: 12 }}>
        <Text
          style={{
            color: colors.green,
            fontWeight: "800",
            letterSpacing: 1.6,
            marginBottom: 9,
          }}
        >
          UN PEQUEÑO GESTO. UNA GRAN AYUDA.
        </Text>
        <Heading>Lo que perdiste,{"\n"}puede estar cerca.</Heading>
        <Note>
          Conectamos a quienes pierden algo con quienes pueden devolverlo.
          Buscar y ayudar siempre es gratis.
        </Note>
      </View>
      <View style={s.row}>
        <Chip label="Todo" active={!kind} onPress={() => setKind(undefined)} />
        <Chip
          label="Encontrados"
          active={kind === "found"}
          onPress={() => setKind("found")}
        />
        <Chip
          label="Perdidos"
          active={kind === "lost"}
          onPress={() => setKind("lost")}
        />
      </View>
      <Map
        center={center}
        posts={items}
        onPick={pick}
        onSelectPost={choose}
        label="Los marcadores indican zonas aproximadas. Tocá el mapa para cambiar el centro de búsqueda."
      />
      <View style={s.row}>
        {[500, 2000, 5000, 10000].map((value) => (
          <Chip
            key={value}
            label={value < 1000 ? "500 m" : `${value / 1000} km`}
            active={radius === value}
            onPress={() => setRadius(value)}
          />
        ))}
      </View>
      <Button
        title="Usar mi ubicación ahora"
        subtle
        disabled={busy}
        onPress={() =>
          void run(async () => {
            const permission =
              await Location.requestForegroundPermissionsAsync();
            if (!permission.granted)
              throw new Error(
                "Podés elegir la zona en el mapa sin habilitar la ubicación.",
              );
            const position = await Location.getCurrentPositionAsync({
              accuracy: Location.Accuracy.Balanced,
            });
            pick(position.coords);
          })
        }
      />
      <Card>
        <Note>
          También podés elegir el centro por coordenadas (útil antes de
          configurar Maps).
        </Note>
        <Field
          label="Latitud de búsqueda"
          value={latitude}
          onChangeText={setLatitude}
        />
        <Field
          label="Longitud de búsqueda"
          value={longitude}
          onChangeText={setLongitude}
        />
        <Button
          title="Buscar en estas coordenadas"
          subtle
          disabled={busy}
          onPress={() =>
            void run(async () => {
              const lat = Number(latitude),
                lng = Number(longitude);
              if (
                !latitude.trim() ||
                !longitude.trim() ||
                !Number.isFinite(lat) ||
                !Number.isFinite(lng) ||
                Math.abs(lat) > 80 ||
                Math.abs(lng) > 180
              )
                throw new Error("Revisá las coordenadas. Usá punto decimal.");
              pick({ latitude: lat, longitude: lng });
            })
          }
        />
      </Card>
      <View style={s.row}>
        <Chip
          label="Todas"
          active={!category}
          onPress={() => setCategory(undefined)}
        />
        {categories.map((cat) => (
          <Chip
            key={cat.id}
            label={`${cat.icon} ${cat.label}`}
            active={category === cat.id}
            onPress={() => setCategory(cat.id)}
          />
        ))}
      </View>
      <View style={[s.row, { justifyContent: "space-between" }]}>
        <Heading small>Cerca de esta zona</Heading>
        <Button
          title="Actualizar"
          subtle
          disabled={busy}
          onPress={() => void run(() => search())}
        />
      </View>
      {searched && items.length === 0 && (
        <Card>
          <Heading small>Todavía no hay avisos en esta zona</Heading>
          <Note>
            Ampliá el radio o publicá un aviso. Las publicaciones nuevas
            aparecen después de una revisión.
          </Note>
        </Card>
      )}
      {items.map((post) => (
        <Card key={post.id}>
          <Text
            style={{
              fontWeight: "800",
              color: post.kind === "found" ? colors.green : colors.orange,
            }}
          >
            {post.kind === "found" ? "ENCONTRADO" : "PERDIDO"} ·{" "}
            {categories.find((c) => c.id === post.category)?.label}
          </Text>
          <Heading small>{post.title}</Heading>
          <Note>{post.description}</Note>
          <Note>{post.occurred_on} · Zona aproximada</Note>
          {post.photo_ids.slice(0, 1).map((id) => (
            <Image
              key={id}
              source={{ uri: `${API}/photos/${id}` }}
              accessibilityLabel="Foto del objeto"
              style={{ width: "100%", height: 180, borderRadius: 12 }}
              resizeMode="cover"
            />
          ))}
          <Button title="Ver y contactar" subtle onPress={() => choose(post)} />
        </Card>
      ))}
      {next !== null && (
        <Button
          title="Cargar más"
          disabled={busy}
          onPress={() => void run(() => search(next))}
        />
      )}
      {selected && (
        <Modal
          visible
          transparent
          animationType="slide"
          onRequestClose={() => setSelected(null)}
        >
          <View
            style={{
              flex: 1,
              backgroundColor: "rgba(25,59,52,0.35)",
              padding: 20,
            }}
          >
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{
                paddingVertical: 28,
                width: "100%",
                maxWidth: 720,
                alignSelf: "center",
              }}
            >
              <Card>
                <Heading small>{selected.title}</Heading>
                <Note>{selected.description}</Note>
                <Note>
                  Coordiná la devolución en un lugar público. Nunca pagues para
                  recibir un documento ni compartas códigos bancarios.
                </Note>
                {selected.photo_ids.map((id) => (
                  <Image
                    key={id}
                    source={{ uri: `${API}/photos/${id}` }}
                    style={{ height: 210, width: "100%", borderRadius: 12 }}
                  />
                ))}
                {user && user.id !== selected.publisher_id ? (
                  <>
                    <Field
                      label={
                        selected.kind === "found"
                          ? "Prueba privada de pertenencia"
                          : "Contá en privado qué encontraste"
                      }
                      value={proof}
                      onChangeText={setProof}
                      multiline
                      placeholder="Un detalle que no aparezca en el aviso. Sin DNI completo ni fotos de documentos."
                    />
                    <Button
                      title="Iniciar reclamo y conversación"
                      disabled={busy || !user.verified}
                      onPress={() =>
                        void run(async () => {
                          await request(
                            `/posts/${selected.id}/claims`,
                            "POST",
                            { proof },
                          );
                          setProof("");
                          return "Reclamo creado. Podés seguirlo desde Mensajes.";
                        })
                      }
                    />
                    <Field
                      label="Reportar un problema"
                      value={report}
                      onChangeText={setReport}
                      placeholder="Explicá el motivo"
                    />
                    <Button
                      title="Enviar reporte"
                      subtle
                      disabled={busy || report.length < 5}
                      onPress={() =>
                        void run(async () => {
                          await request(
                            `/posts/${selected.id}/reports`,
                            "POST",
                            { reason: "other", detail: report },
                          );
                          setReport("");
                          return "Reporte recibido. Moderación lo revisará.";
                        })
                      }
                    />
                    <Button
                      title="Bloquear a esta persona"
                      subtle
                      disabled={busy}
                      onPress={() =>
                        void run(async () => {
                          await request(
                            `/users/${selected.publisher_id}/block`,
                            "POST",
                          );
                          setSelected(null);
                          return "Interacciones bloqueadas. Podés reportar el aviso a moderación.";
                        })
                      }
                    />
                  </>
                ) : !user ? (
                  <Button
                    title="Ingresar para contactar"
                    onPress={() => {
                      setSelected(null);
                      onLogin();
                    }}
                  />
                ) : (
                  <Note>
                    Este aviso es tuyo. Los reclamos aparecerán en Mensajes.
                  </Note>
                )}
                <Button
                  title="Cerrar detalle"
                  subtle
                  onPress={() => setSelected(null)}
                />
              </Card>
            </ScrollView>
          </View>
        </Modal>
      )}
    </View>
  );
}
