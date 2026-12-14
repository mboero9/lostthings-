import { useEffect, useState } from "react";
import { Platform, Text, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import Map from "./components/Map";
import {
  Button,
  Card,
  Chip,
  Eyebrow,
  Field,
  Heading,
  Note,
  colors,
  f,
  s,
} from "./components/ui";
import { CategoryIcon } from "./components/Brand";
import { request } from "./lib/api";
import {
  BA,
  categories,
  type Category,
  type Point,
  type Post,
} from "./lib/types";
import type { Runner } from "./lib/useTypes";

type Draft = {
  kind: "lost" | "found";
  category: Category;
  title: string;
  description: string;
  occurred_on: string;
  place: string;
  latitude: number | null;
  longitude: number | null;
};

export default function Publish({
  run,
  busy,
  draftToken,
  onDraftUsed,
}: {
  run: Runner;
  busy: boolean;
  draftToken?: string | null;
  onDraftUsed?: () => void;
}) {
  const [draftPlace, setDraftPlace] = useState<string | null>(null);
  const [kind, setKind] = useState<"lost" | "found">("found");
  const [category, setCategory] = useState<Category>("keys");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [point, setPoint] = useState<Point | undefined>();
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [photos, setPhotos] = useState<ImagePicker.ImagePickerAsset[]>([]);
  const [own, setOwn] = useState<Post[]>([]);
  async function load() {
    setOwn(await request<Post[]>("/me/posts"));
  }
  useEffect(() => {
    void run(load);
  }, []);
  useEffect(() => {
    if (!draftToken) return;
    void run(async () => {
      const draft = await request<Draft>(`/drafts/${draftToken}`);
      setKind(draft.kind);
      setCategory(draft.category);
      setTitle(draft.title);
      setDescription(draft.description);
      setDate(draft.occurred_on);
      setDraftPlace(draft.place);
      if (draft.latitude !== null && draft.longitude !== null)
        pick({ latitude: draft.latitude, longitude: draft.longitude });
      onDraftUsed?.();
    });
  }, [draftToken]);
  function pick(value: Point) {
    setPoint(value);
    setLat(String(value.latitude));
    setLng(String(value.longitude));
  }
  return (
    <View style={{ gap: 12 }}>
      <Heading>Cada aviso puede ayudar.</Heading>
      {draftPlace && (
        <View
          style={{
            borderRadius: 18,
            borderWidth: 1,
            borderColor: "rgba(139,123,255,0.45)",
            backgroundColor: "rgba(139,123,255,0.08)",
            padding: 16,
            gap: 6,
          }}
        >
          <Eyebrow tone={colors.violet}>BORRADOR PREPARADO CON IA</Eyebrow>
          <Note>
            Revisá el texto antes de enviarlo. Lugar indicado: {draftPlace}.
            Ajustá el punto en el mapa: el punto exacto queda privado. Guardá
            para vos un detalle que no esté en el aviso, para verificar a quien
            responda.
          </Note>
        </View>
      )}
      <Note>
        Escribí lo necesario para reconocer el objeto. Reservá al menos un
        detalle para verificar a quien lo reclame.
      </Note>
      <View style={s.row}>
        <Chip
          label="Encontré algo"
          active={kind === "found"}
          onPress={() => setKind("found")}
        />
        <Chip
          label="Perdí algo"
          active={kind === "lost"}
          onPress={() => setKind("lost")}
        />
      </View>
      <View style={s.row}>
        {categories.map((cat) => (
          <Chip
            key={cat.id}
            label={cat.label}
            icon={(tint) => <CategoryIcon id={cat.id} color={tint} size={16} />}
            active={category === cat.id}
            onPress={() => {
              setCategory(cat.id);
              if (cat.id === "documents") setPhotos([]);
            }}
          />
        ))}
      </View>
      <Field
        label="Título"
        value={title}
        onChangeText={setTitle}
        placeholder="Por ejemplo: llaves con llavero verde"
      />
      <Field
        label="Descripción pública"
        value={description}
        onChangeText={setDescription}
        multiline
        placeholder="Sin nombre completo, teléfono, dirección exacta ni número de documento."
      />
      <Field
        label="Fecha de pérdida o hallazgo (AAAA-MM-DD)"
        value={date}
        onChangeText={setDate}
      />
      <Heading small>¿En qué lugar pasó?</Heading>
      <Map
        center={point ?? BA}
        selected={point}
        onPick={pick}
        label="Tocá para fijar un punto. El punto exacto queda privado; los demás verán una zona aproximada."
      />
      <Field label="Latitud exacta privada" value={lat} onChangeText={setLat} />
      <Field
        label="Longitud exacta privada"
        value={lng}
        onChangeText={setLng}
      />
      <Button
        title="Fijar estas coordenadas"
        subtle
        disabled={busy}
        onPress={() =>
          void run(async () => {
            const latitude = Number(lat),
              longitude = Number(lng);
            if (
              !lat.trim() ||
              !lng.trim() ||
              !Number.isFinite(latitude) ||
              !Number.isFinite(longitude) ||
              Math.abs(latitude) > 80 ||
              Math.abs(longitude) > 180
            )
              throw new Error("Revisá las coordenadas. Usá punto decimal.");
            pick({ latitude, longitude });
          })
        }
      />
      <Note>
        {point
          ? "✓ Punto seleccionado"
          : "Falta seleccionar el punto del hallazgo o pérdida."}
      </Note>
      {category === "documents" ? (
        <Card>
          <Note>
            Documentos: las fotos están deshabilitadas para proteger números,
            firmas, rostros y códigos QR. Publicá sólo el tipo de documento y
            una descripción general.
          </Note>
        </Card>
      ) : (
        <>
          <Button
            title={`Agregar fotos opcionales (${photos.length}/3)`}
            subtle
            disabled={busy || photos.length >= 3}
            onPress={() =>
              void run(async () => {
                const result = await ImagePicker.launchImageLibraryAsync({
                  mediaTypes: ["images"],
                  quality: 0.8,
                });
                const asset = result.assets?.[0];
                if (!result.canceled && asset)
                  setPhotos((old) => [...old, asset].slice(0, 3));
              })
            }
          />
          <Note>
            Revisá que no se vean nombres, tarjetas, caras ni direcciones. Todas
            las fotos se moderan antes de aparecer.
          </Note>
          {photos.length > 0 && (
            <Button
              title="Quitar las fotos"
              subtle
              onPress={() => setPhotos([])}
            />
          )}
        </>
      )}
      <Button
        title="Enviar aviso a revisión"
        disabled={busy || !point || title.length < 4 || description.length < 10}
        onPress={() =>
          void run(async () => {
            if (!point) return;
            const post = await request<{ id: string }>("/posts", "POST", {
              kind,
              category,
              title,
              description,
              occurred_on: date,
              ...point,
            });
            // Clear before upload to prevent accidentally publishing the post again if a photo fails.
            const selectedPhotos = photos;
            setTitle("");
            setDescription("");
            setPhotos([]);
            setPoint(undefined);
            setLat("");
            setLng("");
            try {
              for (const asset of selectedPhotos) {
                const form = new FormData();
                if (Platform.OS === "web")
                  form.append(
                    "file",
                    asset.file ?? (await (await fetch(asset.uri)).blob()),
                    "photo.jpg",
                  );
                else
                  form.append("file", {
                    uri: asset.uri,
                    name: "photo.jpg",
                    type: asset.mimeType ?? "image/jpeg",
                  } as unknown as Blob);
                await request(`/posts/${post.id}/photos`, "POST", form);
              }
            } catch (error) {
              await load();
              throw new Error(
                `Aviso creado, pero una foto no se pudo agregar. ${error instanceof Error ? error.message : ""}`,
              );
            }
            await load();
            return "Aviso enviado. Aparecerá después de la revisión de moderación.";
          })
        }
      />
      <Heading small>Mis avisos</Heading>
      {own.length === 0 && <Note>Tus avisos aparecerán acá.</Note>}
      {own.map((post) => (
        <Card key={post.id}>
          <Text style={[f.semibold, { color: colors.ink }]}>{post.title}</Text>
          <Note>Estado: {post.status}</Note>
          <Button
            title="Eliminar este aviso"
            subtle
            disabled={busy}
            onPress={() =>
              void run(async () => {
                await request(`/posts/${post.id}`, "DELETE");
                await load();
              })
            }
          />
        </Card>
      ))}
    </View>
  );
}
