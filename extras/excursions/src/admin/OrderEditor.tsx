"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import styles from "./Admin.module.css";

type Props = { id: string; status: string; agreedPrice: number | null; agreedAt: string | null; ownerNote: string | null; estimate: number };

// datetime-local хранит время без пояса; гид вводит уфимское время (UTC+5)
const toLocal = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(new Date(iso).getTime() + 5 * 3600_000);
  return d.toISOString().slice(0, 16);
};
const fromLocal = (v: string) => (v ? new Date(v + ":00+05:00").toISOString() : null);

export function OrderEditor(p: Props) {
  const router = useRouter();
  const [status, setStatus] = useState(p.status);
  const [price, setPrice] = useState(p.agreedPrice?.toString() ?? String(p.estimate));
  const [when, setWhen] = useState(toLocal(p.agreedAt));
  const [note, setNote] = useState(p.ownerNote ?? "");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async (nextStatus = status) => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/orders/${p.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: nextStatus,
          agreedPrice: price === "" ? null : Number(price),
          agreedAt: fromLocal(when),
          ownerNote: note || null,
        }),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) setMsg({ ok: false, text: out.error ?? "Не сохранилось" });
      else {
        setStatus(nextStatus);
        setMsg({ ok: true, text: "Сохранено — клиент увидит это на странице заявки" });
        router.refresh();
      }
    } catch {
      setMsg({ ok: false, text: "Нет связи с сервером" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.editor}>
      <div className={styles.grid2}>
        <label className={styles.field}>
          <span>Цена, ₽</span>
          <input type="number" inputMode="numeric" min={0} step={100} value={price} onChange={(e) => setPrice(e.target.value)} />
        </label>
        <label className={styles.field}>
          <span>Дата и время (по Уфе)</span>
          <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
        </label>
      </div>
      <label className={styles.field}>
        <span>Сообщение клиенту</span>
        <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} placeholder="Место встречи, что взять с собой" />
      </label>
      {msg && (
        <p className={msg.ok ? styles.ok : styles.error} role="status">
          {msg.text}
        </p>
      )}
      <div className={styles.actions}>
        <button type="button" className={styles.primary} disabled={busy} onClick={() => save("agreed")}>
          Согласовать цену и время
        </button>
        <button type="button" className={styles.ghost} disabled={busy} onClick={() => save(status)}>
          Сохранить без смены статуса
        </button>
        <button type="button" className={styles.ghost} disabled={busy} onClick={() => save("done")}>
          Экскурсия состоялась
        </button>
        <button type="button" className={styles.danger} disabled={busy} onClick={() => save("declined")}>
          Отказать
        </button>
      </div>
    </div>
  );
}
