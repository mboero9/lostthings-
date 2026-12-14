import { useEffect } from "react";
import {
  APIProvider,
  Map as GoogleMap,
  Marker,
  useMap,
} from "@vis.gl/react-google-maps";
import { Text, View } from "react-native";
import { colors, f } from "./ui";
import type { MapProps } from "./Map.types";

function Recenter({ center }: Pick<MapProps, "center">) {
  const map = useMap();
  useEffect(() => {
    map?.panTo({ lat: center.latitude, lng: center.longitude });
  }, [map, center.latitude, center.longitude]);
  return null;
}

export default function Map({
  center,
  selected,
  posts = [],
  onPick,
  onSelectPost,
  label,
}: MapProps) {
  const key = process.env.EXPO_PUBLIC_GOOGLE_MAPS_WEB_API_KEY;
  if (!key)
    return (
      <View
        style={{
          height: 220,
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderStyle: "dashed",
          borderColor: colors.lineStrong,
          borderRadius: 22,
          justifyContent: "center",
          padding: 24,
        }}
      >
        <Text style={[f.semibold, { color: colors.ink, fontSize: 17 }]}>
          Google Maps pendiente de configuración
        </Text>
        <Text
          style={[
            f.regular,
            { marginTop: 10, color: colors.muted, lineHeight: 22 },
          ]}
        >
          Agregá la clave web restringida. Mientras tanto podés ingresar
          coordenadas y probar la búsqueda.
        </Text>
      </View>
    );
  return (
    <View>
      <View
        style={{
          borderRadius: 22,
          overflow: "hidden",
          borderWidth: 1,
          borderColor: colors.line,
        }}
      >
        <APIProvider apiKey={key}>
          <GoogleMap
            style={{
              height: 300,
              width: "100%",
            }}
            colorScheme="LIGHT"
            defaultCenter={{ lat: center.latitude, lng: center.longitude }}
            defaultZoom={13}
            gestureHandling="greedy"
            disableDefaultUI={false}
            onClick={(event) => {
              if (event.detail.latLng)
                onPick?.({
                  latitude: event.detail.latLng.lat,
                  longitude: event.detail.latLng.lng,
                });
            }}
          >
            {selected && (
              <Marker
                position={{ lat: selected.latitude, lng: selected.longitude }}
                title="Tu punto privado"
              />
            )}
            {posts.map((post) => (
              <Marker
                key={post.id}
                position={{ lat: post.latitude, lng: post.longitude }}
                title={`${post.title} · Zona aproximada`}
                onClick={() => onSelectPost?.(post)}
              />
            ))}
            <Recenter center={center} />
          </GoogleMap>
        </APIProvider>
      </View>
      {label && (
        <Text
          style={[
            f.regular,
            { color: colors.faint, marginTop: 10, fontSize: 13 },
          ]}
        >
          {label}
        </Text>
      )}
    </View>
  );
}
