import { useCallback, useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { mapAuthError } from "../lib/authErrors";
import { supabase, type Profile } from "../lib/supabase";

const NOT_CONFIGURED = "Chưa cấu hình Supabase (thiếu VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).";

export type AuthState = {
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  /** null = thành công, string = lỗi tiếng Việt */
  signIn(email: string, password: string): Promise<string | null>;
  signUp(email: string, password: string): Promise<string | null>;
  signOut(): Promise<void>;
};

export function useAuth(): AuthState {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(supabase !== null);

  useEffect(() => {
    const client = supabase;
    if (!client) return;
    let cancelled = false;

    async function loadProfile(next: User | null) {
      if (!client) return;
      if (!next) {
        setProfile(null);
        return;
      }
      const { data } = await client
        .from("profiles")
        .select("id, email, role")
        .eq("id", next.id)
        .maybeSingle();
      if (!cancelled) setProfile((data as Profile | null) ?? null);
    }

    void client.auth.getSession().then(async ({ data }) => {
      if (cancelled) return;
      const current = data.session?.user ?? null;
      setUser(current);
      await loadProfile(current);
      if (!cancelled) setLoading(false);
    });

    const { data: sub } = client.auth.onAuthStateChange((_event, session) => {
      const next = session?.user ?? null;
      setUser(next);
      // Không gọi Supabase trực tiếp trong callback (tránh deadlock của auth-js).
      setTimeout(() => void loadProfile(next), 0);
    });

    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) return NOT_CONFIGURED;
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    return error ? mapAuthError(error) : null;
  }, []);

  const signUp = useCallback(async (email: string, password: string) => {
    if (!supabase) return NOT_CONFIGURED;
    const { data, error } = await supabase.auth.signUp({ email: email.trim(), password });
    if (error) return mapAuthError(error);
    if (!data.session) {
      // Dự án đang bật "Confirm email": tài khoản tạo xong nhưng chưa đăng nhập được.
      return "Đã tạo tài khoản nhưng cần xác nhận email trước khi đăng nhập.";
    }
    return null;
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
  }, []);

  return { user, profile, loading, signIn, signUp, signOut };
}
