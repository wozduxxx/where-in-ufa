"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import styles from "./Admin.module.css";

export function LoginForm() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className={styles.login}
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
          const res = await fetch("/api/admin/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ password }),
          });
          const out = await res.json().catch(() => ({}));
          if (!res.ok) setError(out.error ?? "Не получилось войти");
          else router.refresh();
        } catch {
          setError("Нет связи с сервером");
        } finally {
          setBusy(false);
        }
      }}
    >
      <label className={styles.field}>
        <span>Пароль владельца</span>
        <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      </label>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <button className={styles.primary} disabled={busy}>
        {busy ? "Проверяем…" : "Войти"}
      </button>
    </form>
  );
}
