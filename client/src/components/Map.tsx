// TypeScript fallback. Metro resolves Map.native.tsx on Android and Map.web.tsx on web.
import { Text } from "react-native";
import type { MapProps } from "./Map.types";
export default function Map(_props: MapProps) {
  return <Text>Mapa no disponible en esta plataforma</Text>;
}
