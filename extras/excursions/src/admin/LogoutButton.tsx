"use client";
import { useRouter } from "next/navigation";
import styles from "./Admin.module.css";

export function LogoutButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      className={styles.ghost}
      onClick={async () => {
        await fetch("/api/admin/logout", { method: "POST" }).catch(() => {});
        router.refresh();
      }}
    >
      Выйти
    </button>
  );
}
