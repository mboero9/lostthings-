import { useEffect, useRef, useState } from "react";
import {
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import * as Location from "expo-location";
import Map from "./components/Map";
import {
  CategoryIcon,
  LiftedText,
  SolidarityScene,
  UiIcon,
} from "./components/Brand";
import {
  Button,
  Card,
  Chip,
  Eyebrow,
  Field,
  Heading,
  Note,
  PillButton,
  s,
  colors,
  f,
  lift,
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
  initialPostId,
}: {
  user: User | null;
  run: Runner;
  busy: boolean;
  onLogin: () => void;
  initialPostId?: string | null;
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
  const { width } = useWindowDimensions();
  const wide = width >= 860;
  const cols = width >= 980 ? 3 : width >= 640 ? 2 : 1;
  const contentWidth = Math.min(width - 40, 1040);
  const cardWidth = Math.floor((contentWidth - 14 * (cols - 1)) / cols);
  const [showCoords, setShowCoords] = useState(false);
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
    if (!initialPostId) return;
    void run(async () => {
      const post = await request<Post>(`/posts/${initialPostId}`);
      choose(post);
    });
  }, [initialPostId]);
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
      <View
        style={{
          flexDirection: wide ? "row" : "column",
          alignItems: wide ? "center" : "flex-start",
          justifyContent: "space-between",
          gap: wide ? 24 : 8,
          paddingTop: wide ? 28 : 12,
          paddingBottom: wide ? 20 : 4,
        }}
      >
        <View style={{ flex: wide ? 1 : undefined, gap: 16, maxWidth: 560 }}>
          <Eyebrow>COSAS PERDIDAS Y ENCONTRADAS</Eyebrow>
          <LiftedText size={wide ? 58 : width < 400 ? 36 : 42}>
            Lo que perdiste puede volver.
          </LiftedText>
          <Note>
            Conectamos a quien pierde algo con quien lo encuentra. Sin exponer a
            nadie: los datos que prueban que es tuyo quedan en privado. Buscar y
            ayudar siempre es gratis.
          </Note>
        </View>
        <View style={{ alignSelf: "center" }}>
          <SolidarityScene size={wide ? 400 : Math.min(width - 50, 280)} />
        </View>
      </View>
      <View
        style={{
          borderWidth: 1,
          borderColor: colors.line,
          backgroundColor: colors.surface,
          ...lift(2),
          borderRadius: 26,
          padding: wide ? 18 : 14,
          gap: 14,
        }}
      >
        <View style={[s.row, { justifyContent: "space-between", gap: 12 }]}>
          <View style={s.row}>
            <Chip
              label="Todo"
              active={!kind}
              onPress={() => setKind(undefined)}
            />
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
          <View style={[s.row, { gap: 6 }]}>
            {[500, 2000, 5000, 10000].map((value) => (
              <Chip
                key={value}
                label={value < 1000 ? "500 m" : `${value / 1000} km`}
                active={radius === value}
                onPress={() => setRadius(value)}
              />
            ))}
          </View>
        </View>
        <Map
          center={center}
          posts={items}
          onPick={pick}
          onSelectPost={choose}
          label="Los marcadores indican zonas aproximadas. Tocá el mapa para cambiar el centro de búsqueda."
        />
        <View style={s.row}>
          <PillButton
            title="Usar mi ubicación"
            icon={(tint) => <UiIcon name="locate" color={tint} />}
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
          <PillButton
            title={
              showCoords ? "Ocultar coordenadas" : "Elegir por coordenadas"
            }
            icon={(tint) => <UiIcon name="pin" color={tint} />}
            onPress={() => setShowCoords(!showCoords)}
          />
        </View>
        {showCoords && (
          <View
            style={{
              flexDirection: wide ? "row" : "column",
              alignItems: wide ? "flex-end" : "stretch",
              gap: wide ? 12 : 0,
            }}
          >
            <View style={{ flex: wide ? 1 : undefined }}>
              <Field
                label="Latitud"
                value={latitude}
                onChangeText={setLatitude}
              />
            </View>
            <View style={{ flex: wide ? 1 : undefined }}>
              <Field
                label="Longitud"
                value={longitude}
                onChangeText={setLongitude}
              />
            </View>
            <View style={{ marginBottom: 6 }}>
              <Button
                title="Buscar acá"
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
                      throw new Error(
                        "Revisá las coordenadas. Usá punto decimal.",
                      );
                    pick({ latitude: lat, longitude: lng });
                  })
                }
              />
            </View>
          </View>
        )}
      </View>
      <View style={s.row}>
        <Chip
          label="Todas"
          active={!category}
          onPress={() => setCategory(undefined)}
        />
        {categories.map((cat) => (
          <Chip
            key={cat.id}
            label={cat.label}
            icon={(tint) => <CategoryIcon id={cat.id} color={tint} size={16} />}
            active={category === cat.id}
            onPress={() => setCategory(cat.id)}
          />
        ))}
      </View>
      <View
        style={[
          s.row,
          {
            justifyContent: "space-between",
            alignItems: "flex-end",
            marginTop: 8,
          },
        ]}
      >
        <View>
          <Heading small>Cerca de esta zona</Heading>
          <Text style={[f.regular, { color: colors.faint, fontSize: 13 }]}>
            {searched
              ? `${items.length} ${items.length === 1 ? "aviso" : "avisos"} en ${radius < 1000 ? "500 m" : `${radius / 1000} km`}`
              : "Buscando…"}
          </Text>
        </View>
        <PillButton
          title="Actualizar"
          icon={(tint) => <UiIcon name="refresh" color={tint} />}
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
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 14 }}>
        {items.map((post) => (
          <PostCard
            key={post.id}
            post={post}
            width={cardWidth}
            onPress={() => choose(post)}
          />
        ))}
      </View>
      <AiConnector wide={wide} />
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
              backgroundColor: colors.overlay,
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
              <Card solid>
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

function shortDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString("es-AR", {
    day: "numeric",
    month: "short",
  });
}

function PostCard({
  post,
  width,
  onPress,
}: {
  post: Post;
  width: number;
  onPress: () => void;
}) {
  const tone = post.kind === "found" ? colors.signal : colors.coral;
  const label = categories.find((c) => c.id === post.category)?.label ?? "";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${post.title}. Ver detalle`}
      onPress={onPress}
      style={(state) => {
        const hovered = (state as { hovered?: boolean }).hovered;
        return {
          width,
          overflow: "hidden",
          borderRadius: 22,
          borderWidth: 1,
          borderColor: hovered ? colors.lineStrong : colors.line,
          backgroundColor: hovered ? colors.surface2 : colors.surface,
          padding: 20,
          gap: 12,
          transform: [{ translateY: hovered ? -2 : 0 }],
        };
      }}
    >
      <View
        style={{
          position: "absolute",
          top: 0,
          left: 24,
          right: 24,
          height: 2,
          borderRadius: 2,
          backgroundColor: tone,
          opacity: 0.7,
        }}
      />
      <View style={[s.row, { justifyContent: "space-between" }]}>
        <View style={[s.row, { gap: 10 }]}>
          <View
            style={{
              width: 38,
              height: 38,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: tone + "55",
              backgroundColor: tone + "14",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <CategoryIcon id={post.category} color={tone} size={18} />
          </View>
          <View>
            <Text
              style={[
                f.semibold,
                { color: tone, fontSize: 11, letterSpacing: 1.6 },
              ]}
            >
              {post.kind === "found" ? "ENCONTRADO" : "PERDIDO"}
            </Text>
            <Text style={[f.regular, { color: colors.faint, fontSize: 12.5 }]}>
              {label}
            </Text>
          </View>
        </View>
        <Text style={[f.medium, { color: colors.muted, fontSize: 13 }]}>
          {shortDate(post.occurred_on)}
        </Text>
      </View>
      {post.photo_ids.slice(0, 1).map((id) => (
        <Image
          key={id}
          source={{ uri: `${API}/photos/${id}` }}
          accessibilityLabel="Foto del objeto"
          style={{ width: "100%", height: 170, borderRadius: 14 }}
          resizeMode="cover"
        />
      ))}
      <Text
        style={[
          f.displayMedium,
          { color: colors.ink, fontSize: 17, lineHeight: 24 },
        ]}
      >
        {post.title}
      </Text>
      <Text
        numberOfLines={3}
        style={[
          f.regular,
          { color: colors.muted, fontSize: 14.5, lineHeight: 21 },
        ]}
      >
        {post.description}
      </Text>
      <View
        style={[
          s.row,
          {
            justifyContent: "space-between",
            marginTop: "auto",
            paddingTop: 12,
            borderTopWidth: 1,
            borderColor: colors.line,
          },
        ]}
      >
        <Text style={[f.regular, { color: colors.faint, fontSize: 12.5 }]}>
          Zona aproximada
        </Text>
        <View style={[s.row, { gap: 6 }]}>
          <Text style={[f.semibold, { color: tone, fontSize: 13.5 }]}>
            Ver detalle
          </Text>
          <UiIcon name="arrow" color={tone} size={15} />
        </View>
      </View>
    </Pressable>
  );
}

const MCP_URL = "https://api.lostthings.us/mcp";

/** Presenta el conector MCP: la misma búsqueda, desde el asistente de IA de cada persona. */
function AiConnector({ wide }: { wide: boolean }) {
  const [copied, setCopied] = useState(false);
  const examples = [
    "Perdí la billetera en el colectivo 60, ¿alguien la encontró?",
    "Encontré unas llaves en la estación Callao, publicalo en Lost Things.",
    "Se me cayó una tarjeta en Plaza Moreno, La Plata. ¿Hay algún aviso?",
  ];
  return (
    <View
      style={{
        marginTop: 18,
        borderRadius: 26,
        borderWidth: 1,
        borderColor: colors.sunLine,
        backgroundColor: colors.sunSoft,
        padding: wide ? 28 : 20,
        flexDirection: wide ? "row" : "column",
        gap: wide ? 32 : 18,
      }}
    >
      <View style={{ flex: wide ? 1 : undefined, gap: 12 }}>
        <Eyebrow tone={colors.sunInk}>CONECTOR PARA IA</Eyebrow>
        <Text
          accessibilityRole="header"
          style={[
            f.display,
            {
              color: colors.ink,
              fontSize: wide ? 26 : 22,
              lineHeight: wide ? 33 : 29,
            },
          ]}
        >
          Buscá y publicá cosas perdidas desde tu asistente de IA.
        </Text>
        <Note>
          Agregá Lost Things como conector en Claude u otro asistente compatible
          con MCP. Le contás qué perdiste o encontraste, busca avisos cerca y te
          prepara el aviso. Vos lo revisás y lo publicás acá.
        </Note>
        <View
          style={[
            s.row,
            {
              alignSelf: "flex-start",
              gap: 10,
              paddingVertical: 8,
              paddingLeft: 14,
              paddingRight: 8,
              borderRadius: 14,
              borderWidth: 1,
              borderColor: colors.line,
              backgroundColor: colors.surface,
            },
          ]}
        >
          <Text
            selectable
            style={{
              fontFamily:
                Platform.OS === "web"
                  ? "ui-monospace, Menlo, monospace"
                  : "monospace",
              color: colors.signal,
              fontSize: 14,
            }}
          >
            {MCP_URL}
          </Text>
          {Platform.OS === "web" && (
            <PillButton
              title={copied ? "Copiado" : "Copiar"}
              onPress={() => {
                void navigator.clipboard?.writeText(MCP_URL).then(() => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                });
              }}
            />
          )}
        </View>
        <Text style={[f.regular, { color: colors.faint, fontSize: 13 }]}>
          Sin costo y sin contraseña: la IA nunca publica por su cuenta.
        </Text>
      </View>
      <View
        style={{
          flex: wide ? 1 : undefined,
          gap: 10,
          justifyContent: "center",
        }}
      >
        {examples.map((text) => (
          <View
            key={text}
            style={{
              alignSelf: "flex-start",
              maxWidth: "100%",
              borderRadius: 18,
              borderTopLeftRadius: 6,
              paddingVertical: 12,
              paddingHorizontal: 16,
              borderWidth: 1,
              borderColor: colors.line,
              backgroundColor: colors.surface,
            }}
          >
            <Text
              style={[
                f.regular,
                { color: colors.ink, fontSize: 14.5, lineHeight: 21 },
              ]}
            >
              “{text}”
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}
