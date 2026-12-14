import { useEffect, useRef } from "react";
import MapView, { Circle, Marker, PROVIDER_GOOGLE } from "react-native-maps";
import { Text, View } from "react-native";
import type { MapProps } from "./Map.types";

export default function Map({
  center,
  selected,
  posts = [],
  onPick,
  onSelectPost,
  label,
}: MapProps) {
  const map = useRef<MapView>(null);
  useEffect(() => {
    map.current?.animateCamera({ center }, { duration: 250 });
  }, [center.latitude, center.longitude]);
  return (
    <View>
      <MapView
        ref={map}
        provider={PROVIDER_GOOGLE}
        style={{ height: 300, width: "100%", borderRadius: 20 }}
        initialRegion={{
          ...center,
          latitudeDelta: 0.055,
          longitudeDelta: 0.055,
        }}
        onPress={(event) => onPick?.(event.nativeEvent.coordinate)}
        showsUserLocation={false}
        showsMyLocationButton={false}
      >
        {selected && <Marker coordinate={selected} title="Tu punto privado" />}
        {posts.map((post) => (
          <Circle
            key={`c-${post.id}`}
            center={post}
            radius={400}
            fillColor="rgba(11,122,110,0.12)"
            strokeColor="#0B7A6E"
          />
        ))}
        {posts.map((post) => (
          <Marker
            key={post.id}
            coordinate={post}
            title={post.title}
            description="Zona aproximada"
            pinColor={post.kind === "found" ? "#0B7A6E" : "#C9502E"}
            onPress={(event) => {
              event.stopPropagation();
              onSelectPost?.(post);
            }}
          />
        ))}
      </MapView>
      {label && (
        <Text
          style={{
            color: "#8F7F74",
            marginTop: 8,
            fontFamily: "Inter_400Regular",
          }}
        >
          {label}
        </Text>
      )}
    </View>
  );
}
