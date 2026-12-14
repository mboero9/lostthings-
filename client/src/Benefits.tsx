import { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { Button, Card, Field, Heading, Note, colors, f } from "./components/ui";
import { request } from "./lib/api";
import type { Coupon, Redemption, User } from "./lib/types";
import type { Runner } from "./lib/useTypes";

export default function Benefits({
  user,
  run,
  busy,
  refreshUser,
}: {
  user: User | null;
  run: Runner;
  busy: boolean;
  refreshUser: () => Promise<void>;
}) {
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [mine, setMine] = useState<Redemption[]>([]);
  const [code, setCode] = useState("");
  const keys = useRef<Record<string, string>>({});
  async function load() {
    setCoupons(await request<Coupon[]>("/coupons"));
    if (user?.verified) setMine(await request<Redemption[]>("/me/redemptions"));
  }
  useEffect(() => {
    void run(load);
  }, [user?.id]);
  return (
    <View style={{ gap: 12 }}>
      <Heading>Ayudar tiene valor.</Heading>
      <Card>
        <Text style={[f.display, { color: colors.signal, fontSize: 44 }]}>
          {user?.points ?? "—"}
        </Text>
        <Note>
          Puntos disponibles · Cada devolución aprobada suma 100 puntos a quien
          devuelve el objeto.
        </Note>
        <Note>
          No se compran, no se transfieren y no son dinero. Los beneficios
          dependen de empresas que se sumen al programa.
        </Note>
      </Card>
      <Heading small>Beneficios de empresas aliadas</Heading>
      {coupons.length === 0 && (
        <Card>
          <Note>
            Todavía no hay beneficios activos. Los cupones sólo aparecen cuando
            una empresa real confirma las condiciones y el stock.
          </Note>
        </Card>
      )}
      {coupons.map((coupon) => (
        <Card key={coupon.id}>
          <Note>{coupon.partner}</Note>
          <Heading small>{coupon.title}</Heading>
          <Note>{coupon.terms}</Note>
          <Note>
            {coupon.points_cost} puntos · Vence{" "}
            {new Date(coupon.expires_at).toLocaleDateString("es-AR")}
          </Note>
          <Button
            title={`Canjear por ${coupon.points_cost} puntos`}
            disabled={
              busy || !user?.verified || user.points < coupon.points_cost
            }
            onPress={() =>
              void run(async () => {
                // Reuse this key on network retries. It is an identifier, not a security token.
                const key =
                  keys.current[coupon.id] ??
                  `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
                keys.current[coupon.id] = key;
                await request(`/coupons/${coupon.id}/redeem`, "POST", {
                  idempotency_key: key,
                });
                await load();
                await refreshUser();
                return "Cupón emitido. Mostrá el código privado en el comercio.";
              })
            }
          />
        </Card>
      ))}
      {mine.length > 0 && <Heading small>Mis cupones</Heading>}
      {mine.map((item) => (
        <Card key={item.id}>
          <Heading small>{item.title}</Heading>
          <Note>
            {item.partner} · {item.status}
          </Note>
          <Note>{item.terms}</Note>
          <Text
            selectable
            style={[f.bold, { color: colors.ink, letterSpacing: 2 }]}
          >
            {item.code}
          </Text>
          <Note>
            Mostralo sólo en el comercio. Tiene un único uso y vence{" "}
            {new Date(item.expires_at).toLocaleDateString("es-AR")}.
          </Note>
        </Card>
      ))}
      {user?.role === "partner" && (
        <Card>
          <Heading small>Validar un beneficio</Heading>
          <Field label="Código de canje" value={code} onChangeText={setCode} />
          <Button
            title="Validar y marcar como utilizado"
            disabled={busy || !code}
            onPress={() =>
              void run(async () => {
                await request("/partner/consume", "POST", { code });
                setCode("");
                return "Beneficio validado. Aplicá la promoción en el comercio.";
              })
            }
          />
        </Card>
      )}
    </View>
  );
}
