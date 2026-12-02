import { describe, expect, it } from "vitest";
import { mapAuthError } from "./authErrors";

describe("mapAuthError", () => {
  it("maps known Supabase Auth codes to Vietnamese", () => {
    expect(mapAuthError({ code: "invalid_credentials" })).toBe("Email hoặc mật khẩu không đúng.");
    expect(mapAuthError({ code: "user_already_exists" })).toBe("Email đã được đăng ký. Hãy đăng nhập.");
    expect(mapAuthError({ code: "weak_password" })).toMatch(/Mật khẩu/);
    expect(mapAuthError({ code: "email_not_confirmed" })).toMatch(/xác nhận/);
    expect(mapAuthError({ code: "email_address_invalid" })).toMatch(/Email/);
  });

  it("falls back to a generic message for unknown or missing errors", () => {
    expect(mapAuthError({ code: "something_else", message: "boom" })).toBe(
      "Không thể xác thực lúc này. Vui lòng thử lại.",
    );
    expect(mapAuthError(null)).toBe("Không thể xác thực lúc này. Vui lòng thử lại.");
  });
});
