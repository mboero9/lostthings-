import { useEffect } from "react";
import {
  APIProvider,
  Map as GoogleMap,
  Marker,
  useMap,
} from "@vis.gl/react-google-maps";
import { Text, View } from "react-native";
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
          backgroundColor: "#e8efdf",
          borderRadius: 20,
          justifyContent: "center",
          padding: 24,
        }}
      >
        <Text style={{ fontWeight: "700", color: "#184a41", fontSize: 18 }}>
          Google Maps pendiente de configuración
        </Text>
        <Text style={{ marginTop: 10, color: "#38574d" }}>
          Agregá la clave web restringida. Mientras tanto podés ingresar
          coordenadas y probar la búsqueda.
        </Text>
      </View>
    );
  return (
    <View>
      <APIProvider apiKey={key}>
        <GoogleMap
          style={{
            height: 300,
            width: "100%",
            borderRadius: 20,
            overflow: "hidden",
          }}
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
      {label && <Text style={{ color: "#66756f", marginTop: 8 }}>{label}</Text>}
    </View>
  );
}
