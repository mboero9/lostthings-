import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";

export const API = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:8000";
let token: string | null = null;
let onUnauthorized: (() => void) | undefined;

export function setUnauthorizedHandler(handler: () => void) {
  onUnauthorized = handler;
}
export async function restoreToken() {
  // Browser sessions live in memory. No tokens in localStorage, URLs or cookies.
  if (Platform.OS !== "web")
    token = await SecureStore.getItemAsync("lost-things-session");
}
export async function setToken(value: string | null) {
  token = value;
  if (Platform.OS !== "web") {
    if (value) await SecureStore.setItemAsync("lost-things-session", value);
    else await SecureStore.deleteItemAsync("lost-things-session");
  }
}

export async function request<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  const form = body instanceof FormData;
  if (body && !form) headers["Content-Type"] = "application/json";
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  let response: Response;
  try {
    response = await fetch(API + path, {
      method,
      headers,
      signal: controller.signal,
      body: body
        ? ((form ? body : JSON.stringify(body)) as BodyInit)
        : undefined,
    });
  } finally {
    clearTimeout(timeout);
  }
  if (response.status === 401) {
    await setToken(null);
    onUnauthorized?.();
  }
  if (!response.ok) {
    const data = (await response.json().catch(() => ({}))) as {
      detail?: string | { msg: string }[];
    };
    const detail = Array.isArray(data.detail)
      ? data.detail.map((x) => x.msg).join(". ")
      : data.detail;
    throw new Error(
      detail ?? `No se pudo completar la operación (${response.status})`,
    );
  }
  return response.status === 204
    ? (undefined as T)
    : ((await response.json()) as T);
}

export async function moderationImage(id: string): Promise<string> {
  const response = await fetch(`${API}/moderation/photos/${id}`, {
    headers: { Authorization: `Bearer ${token ?? ""}` },
  });
  if (!response.ok) throw new Error("No se pudo cargar la foto protegida");
  const bytes = new Uint8Array(await response.arrayBuffer());
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return `data:image/jpeg;base64,${btoa(binary)}`;
}
