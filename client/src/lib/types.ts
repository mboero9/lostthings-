export type Category =
  "documents" | "wallets" | "keys" | "electronics" | "pets" | "other";
export const categories: { id: Category; label: string; icon: string }[] = [
  { id: "documents", label: "Documentos", icon: "▤" },
  { id: "wallets", label: "Billeteras", icon: "▣" },
  { id: "keys", label: "Llaves", icon: "⚿" },
  { id: "electronics", label: "Electrónicos", icon: "▯" },
  { id: "pets", label: "Mascotas", icon: "♡" },
  { id: "other", label: "Otros", icon: "◈" },
];
export type Point = { latitude: number; longitude: number };
export type Post = Point & {
  id: string;
  publisher_id: string;
  kind: "lost" | "found";
  category: Category;
  title: string;
  description: string;
  occurred_on: string;
  status: string;
  photo_ids: string[];
};
export type User = {
  id: string;
  display_name: string;
  email: string;
  verified: boolean;
  role: string;
  points: number;
};
export type Claim = {
  id: string;
  post_id: string;
  publisher_id: string;
  claimant_id: string;
  title: string;
  status: string;
  proof: string;
  return_id?: string;
  owner_confirmed?: boolean;
  finder_confirmed?: boolean;
  reward_status?: string;
};
export type Coupon = {
  id: string;
  title: string;
  terms: string;
  points_cost: number;
  partner: string;
  expires_at: string;
};
export type Redemption = {
  id: string;
  code: string;
  status: string;
  title: string;
  partner: string;
  expires_at: string;
  terms: string;
};
export type Message = {
  id: string;
  sender_id: string;
  body: string;
  created_at: string;
};
export const BA: Point = { latitude: -34.6037, longitude: -58.3816 };
