import { describe, expect, it } from "vitest";
import { readSupabaseConfig } from "./supabase";

describe("readSupabaseConfig", () => {
  it("returns null when both variables are missing", () => {
    expect(readSupabaseConfig({})).toBeNull();
  });

  it("returns null when one variable is missing", () => {
    expect(readSupabaseConfig({ VITE_SUPABASE_URL: "https://x.supabase.co" })).toBeNull();
    expect(readSupabaseConfig({ VITE_SUPABASE_ANON_KEY: "key" })).toBeNull();
  });

  it("returns null for empty or whitespace values", () => {
    expect(
      readSupabaseConfig({ VITE_SUPABASE_URL: "  ", VITE_SUPABASE_ANON_KEY: "key" }),
    ).toBeNull();
    expect(
      readSupabaseConfig({ VITE_SUPABASE_URL: "https://x.supabase.co", VITE_SUPABASE_ANON_KEY: "" }),
    ).toBeNull();
  });

  it("returns trimmed url and key when both are present", () => {
    expect(
      readSupabaseConfig({
        VITE_SUPABASE_URL: " https://x.supabase.co ",
        VITE_SUPABASE_ANON_KEY: " key ",
      }),
    ).toEqual({ url: "https://x.supabase.co", anonKey: "key" });
  });
});
