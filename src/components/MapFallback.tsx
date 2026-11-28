"use client";

import Image from "next/image";
import styles from "./MapApp.module.css";

/** Если WebGL недоступен или карта не загрузилась: рисованный постер вместо карты, список мест работает. */
export function MapFallback({ reason, onRetry }: { reason: "webgl" | "load"; onRetry: () => void; onOpen: (slug: string) => void }) {
  return (
    <div className={styles.fallback}>
      <Image src="/poster.webp" alt="Рисованная карта центра Уфы" fill sizes="100vw" priority unoptimized style={{ objectFit: "cover" }} />
      <div className={styles.fallbackNote} role="alert">
        <p>
          {reason === "webgl"
            ? "Этот браузер не умеет показывать живую карту. Ниже — рисованный план центра, а все места и озвучка доступны в списке."
            : "Карта не загрузилась: похоже, пропала связь. Места и озвучка доступны в списке."}
        </p>
        <button type="button" onClick={onRetry}>Попробовать ещё раз</button>
      </div>
    </div>
  );
}
