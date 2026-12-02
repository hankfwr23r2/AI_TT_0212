import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export type UserRole = "student" | "admin";
export type BookingStatus = "active" | "cancelled";

export type Room = {
  id: string;
  name: string;
  capacity: number;
  location: string;
};

export type Profile = {
  id: string;
  email: string;
  role: UserRole;
};

export type Booking = {
  id: string;
  room_id: string;
  user_id: string;
  user_email: string;
  title: string;
  start_at: string;
  end_at: string;
  status: BookingStatus;
  cancelled_by: string | null;
  cancelled_at: string | null;
  created_at: string;
};

type SupabaseEnv = {
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_ANON_KEY?: string;
};

export function readSupabaseConfig(
  env: SupabaseEnv,
): { url: string; anonKey: string } | null {
  const url = env.VITE_SUPABASE_URL?.trim() ?? "";
  const anonKey = env.VITE_SUPABASE_ANON_KEY?.trim() ?? "";
  if (!url || !anonKey) return null;
  return { url, anonKey };
}

const config = readSupabaseConfig(import.meta.env as SupabaseEnv);

/** null khi thiếu biến môi trường — UI hiển thị thông báo cấu hình thay vì crash. */
export const supabase: SupabaseClient | null = config
  ? createClient(config.url, config.anonKey)
  : null;

export const isSupabaseConfigured = supabase !== null;
