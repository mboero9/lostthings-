import type { ExpoConfig } from "expo/config";

const config: ExpoConfig = {
  name: "Lost Things",
  slug: "lost-things",
  version: "0.1.0",
  orientation: "portrait",
  scheme: "lostthings",
  userInterfaceStyle: "light",
  icon: "./assets/icon.png",
  backgroundColor: "#FFF8F0",
  android: {
    package: "org.lostthings.app",
    adaptiveIcon: {
      foregroundImage: "./assets/adaptive-icon.png",
      backgroundColor: "#FFF8F0",
    },
    permissions: ["ACCESS_COARSE_LOCATION", "ACCESS_FINE_LOCATION"],
    blockedPermissions: [
      "android.permission.RECORD_AUDIO",
      "android.permission.READ_CONTACTS",
      "android.permission.ACCESS_BACKGROUND_LOCATION",
    ],
  },
  web: {
    bundler: "metro",
    name: "Lost Things · Cosas perdidas y encontradas",
    shortName: "Lost Things",
    lang: "es",
    output: "single",
    favicon: "./assets/favicon.png",
    themeColor: "#FFF8F0",
    backgroundColor: "#FFF8F0",
    description:
      "Cosas perdidas y encontradas: buscá lo que perdiste, publicá lo que encontraste y coordiná la devolución sin exponer tus datos. Red comunitaria y gratuita.",
  },
  plugins: [
    "expo-secure-store",
    [
      "expo-image-picker",
      {
        photosPermission:
          "Elegí una foto del objeto, sin documentos ni datos personales.",
        microphonePermission: false,
      },
    ],
    [
      "expo-location",
      {
        locationWhenInUsePermission:
          "Usamos tu ubicación sólo para buscar objetos cercanos cuando lo pedís.",
      },
    ],
    [
      "react-native-maps",
      {
        androidGoogleMapsApiKey: process.env.GOOGLE_MAPS_ANDROID_API_KEY ?? "",
      },
    ],
  ],
};

export default config;
