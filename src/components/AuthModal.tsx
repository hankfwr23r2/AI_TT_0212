import { useEffect, useRef, useState, type FormEvent } from "react";
import type { AuthState } from "../hooks/useAuth";

type Mode = "signIn" | "signUp";

type Props = {
  open: boolean;
  onClose(): void;
  signIn: AuthState["signIn"];
  signUp: AuthState["signUp"];
};

export function AuthModal({ open, onClose, signIn, signUp }: Props) {
  const [mode, setMode] = useState<Mode>("signIn");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const emailRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    emailRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);
    const result = mode === "signIn" ? await signIn(email, password) : await signUp(email, password);
    setPending(false);
    if (result) {
      setError(result);
      return;
    }
    setPassword("");
    onClose();
  }

  function switchMode(next: Mode) {
    setMode(next);
    setError(null);
  }

  return (
    <div className="rb-modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="rb-modal" role="dialog" aria-modal="true" aria-labelledby="rb-auth-title">
        <div className="rb-modal-head">
          <h2 id="rb-auth-title">{mode === "signIn" ? "Đăng nhập" : "Tạo tài khoản"}</h2>
          <button type="button" className="rb-modal-close" aria-label="Đóng" onClick={onClose}>
            ×
          </button>
        </div>

        <div className="rb-tabs" role="tablist" aria-label="Chế độ xác thực">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "signIn"}
            className={`rb-chip ${mode === "signIn" ? "active" : ""}`}
            onClick={() => switchMode("signIn")}
          >
            Đăng nhập
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "signUp"}
            className={`rb-chip ${mode === "signUp" ? "active" : ""}`}
            onClick={() => switchMode("signUp")}
          >
            Đăng ký
          </button>
        </div>

        <form className="rb-form" onSubmit={handleSubmit}>
          <label className="rb-field">
            <span>Email</span>
            <input
              ref={emailRef}
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label className="rb-field">
            <span>Mật khẩu</span>
            <input
              type="password"
              autoComplete={mode === "signIn" ? "current-password" : "new-password"}
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>

          {error && (
            <p className="rb-form-error" role="alert">
              {error}
            </p>
          )}

          <button type="submit" className="rb-btn rb-btn-navy rb-btn-block" disabled={pending}>
            {pending ? "Đang xử lý…" : mode === "signIn" ? "Đăng nhập" : "Tạo tài khoản"}
          </button>
        </form>
      </div>
    </div>
  );
}
