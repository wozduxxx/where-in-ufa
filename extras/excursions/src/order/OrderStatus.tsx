"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { rub, serviceById } from "@content/services";
import { placeBySlug } from "@/lib/content";
import type { PublicOrder } from "@/server/orders";
import { GuessGame } from "@/components/game/GuessGame";
import styles from "./OrderStatus.module.css";

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleString("ru-RU", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Yekaterinburg" });
const fmtDay = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("ru-RU", { day: "numeric", month: "long", weekday: "long" });

const STEPS: { key: PublicOrder["status"][]; title: string }[] = [
  { key: ["new", "agreed", "done", "declined", "cancelled"], title: "Заявка получена" },
  { key: ["agreed", "done"], title: "Цена и время согласованы" },
  { key: ["done"], title: "Экскурсия состоялась" },
];

export function OrderStatus({ token, initial, isNew }: { token: string; initial: PublicOrder; isNew: boolean }) {
  const [order, setOrder] = useState(initial);
  const [offline, setOffline] = useState(false);
  const [checkedAt, setCheckedAt] = useState<number>(Date.now());
  const [changed, setChanged] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(`/api/orders/${token}`, { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const next: PublicOrder = await res.json();
      setOrder((prev) => {
        if (prev.updatedAt !== next.updatedAt) setChanged(true);
        return next;
      });
      setOffline(false);
      setCheckedAt(Date.now());
    } catch {
      setOffline(true);
    }
  }, [token]);

  // ответ гида подтягивается сам: раз в 20 секунд и при возвращении на вкладку
  useEffect(() => {
    const t = setInterval(() => document.visibilityState === "visible" && refresh(), 20000);
    const onVis = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("online", refresh);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("online", refresh);
    };
  }, [refresh]);

  const negative = order.status === "declined" || order.status === "cancelled";

  return (
    <div className={styles.wrap}>
      {isNew && (
        <div className={styles.thanks} role="status">
          <b>Заявка отправлена.</b> Сохраните ссылку на эту страницу — здесь появится ответ гида. Мы запомнили её и в этом браузере.
        </div>
      )}
      {changed && (
        <div className={styles.changed} role="status">
          Гид обновил заявку.
        </div>
      )}

      <section className={styles.card} aria-labelledby="st">
        <h2 id="st" className={styles.status} data-status={order.status}>{order.statusLabel}</h2>
        {!negative && (
          <ol className={styles.steps}>
            {STEPS.map((s) => (
              <li key={s.title} data-done={s.key.includes(order.status)}>
                {s.title}
              </li>
            ))}
          </ol>
        )}

        {order.status === "agreed" || order.status === "done" ? (
          <div className={styles.agreed}>
            <div>
              <span>Цена</span>
              <b>{order.agreedPrice != null ? rub(order.agreedPrice) : "—"}</b>
            </div>
            <div>
              <span>Когда</span>
              <b>{order.agreedAt ? fmtDate(order.agreedAt) : "—"}</b>
            </div>
          </div>
        ) : order.status === "new" ? (
          <p className={styles.muted}>Гид посмотрит заявку и предложит цену и время. Обычно это занимает несколько часов днём.</p>
        ) : null}

        {order.ownerNote && (
          <blockquote className={styles.note}>
            <span>Сообщение гида</span>
            {order.ownerNote}
          </blockquote>
        )}
      </section>

      <section className={styles.card} aria-labelledby="det">
        <h2 id="det" className={styles.h}>Что в заявке</h2>
        <dl className={styles.dl}>
          <dt>Имя</dt>
          <dd>{order.name}</dd>
          <dt>Услуги</dt>
          <dd>{order.services.map((s) => serviceById.get(s)?.title ?? s).join(", ")}</dd>
          <dt>Людей</dt>
          <dd>{order.people}</dd>
          <dt>Пожелание по дате</dt>
          <dd>
            {order.wishDate ? fmtDay(order.wishDate) : "любой день"}, {order.wishTime === "любое" ? "любое время" : order.wishTime}
          </dd>
          {order.route.length > 0 && (
            <>
              <dt>Маршрут</dt>
              <dd>{order.route.map((s) => placeBySlug.get(s)?.short ?? s).join(" → ")}</dd>
            </>
          )}
          {order.photosCount > 0 && (
            <>
              <dt>Фото</dt>
              <dd>{order.photosCount} шт., видит только гид</dd>
            </>
          )}
          <dt>Предварительно</dt>
          <dd>{rub(order.estimate)}</dd>
        </dl>
        <p className={styles.muted}>
          Отправлена {fmtDate(order.createdAt)}.{" "}
          {offline ? (
            <>
              Нет связи — покажем ответ, когда она вернётся.{" "}
              <button type="button" className={styles.linkBtn} onClick={refresh}>
                Проверить сейчас
              </button>
            </>
          ) : (
            <>Проверено в {new Date(checkedAt).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}.</>
          )}
        </p>
      </section>

      {isNew && <GuessGame />}

      <Link href="/" className={styles.back}>Вернуться к карте</Link>
    </div>
  );
}
