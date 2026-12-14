import { Platform } from "react-native";

// ID de medición de Google Analytics 4. Lo inyecta Expo en el build web
// (variable EXPO_PUBLIC_GA_ID de Railway). Sin ID no se carga nada.
const GA_ID = process.env.EXPO_PUBLIC_GA_ID ?? "";

type GtagWindow = Window & {
  dataLayer: unknown[];
  gtag: (...args: unknown[]) => void;
};

export function initAnalytics(): void {
  if (Platform.OS !== "web" || typeof document === "undefined") return;
  if (!/^G-[A-Z0-9]{4,20}$/.test(GA_ID)) return;
  if (
    location.hostname !== "lostthings.us" &&
    location.hostname !== "www.lostthings.us"
  )
    return;

  const w = window as unknown as GtagWindow;
  w.dataLayer = w.dataLayer || [];
  w.gtag = function gtag() {
    // gtag.js espera el objeto `arguments`, no un array.
    // eslint-disable-next-line prefer-rest-params
    w.dataLayer.push(arguments);
  };
  w.gtag("js", new Date());
  w.gtag("config", GA_ID, {
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
  });

  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
  document.head.appendChild(script);
}
