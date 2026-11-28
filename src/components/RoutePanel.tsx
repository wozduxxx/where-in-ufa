"use client";

import { placeBySlug } from "@/lib/content";
import { categoryColor } from "@/map/palette";
import type { RouteState } from "@/lib/useRoute";
import { routeDistanceKm, walkMinutes } from "@/lib/geo";
import styles from "./RoutePanel.module.css";

// пешеходный маршрут через все точки по порядку
const yandexMultiRoute = (pts: [number, number][]) =>
  `https://yandex.ru/maps/?rtext=${pts.map(([lon, lat]) => `${lat},${lon}`).join("~")}&rtt=pd`;

export function RoutePanel({ route, onOpen, onBack }: { route: RouteState; onOpen: (slug: string) => void; onBack: () => void }) {
  const pts = route.items.map((s) => placeBySlug.get(s)!).filter(Boolean);
  const km = routeDistanceKm(pts.map((p) => p.coords));
  return (
    <div className={styles.wrap}>
      <div className={styles.head}>
        <button type="button" className={styles.back} onClick={onBack} aria-label="Назад к списку мест">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        <h2 className={styles.title}>Мой маршрут</h2>
      </div>
      {pts.length === 0 ? (
        <p className={styles.note}>Добавляйте места кнопкой «Добавить в маршрут» в карточке — здесь соберётся прогулка.</p>
      ) : (
        <>
          <p className={styles.note}>
            {pts.length} {pts.length === 1 ? "место" : pts.length < 5 ? "места" : "мест"}
            {pts.length > 1 && <> · по прямой около {km.toFixed(1).replace(".", ",")} км, пешком примерно {walkMinutes(km)} мин</>}
          </p>
          <ol className={styles.list}>
            {pts.map((p, i) => (
              <li key={p.slug} className={styles.item} style={{ ["--c" as string]: categoryColor[p.category] }}>
                <span className={styles.n} aria-hidden>{i + 1}</span>
                <button type="button" className={styles.name} onClick={() => onOpen(p.slug)}>
                  {p.short}
                  <span className={styles.addr}>{p.address}</span>
                </button>
                <span className={styles.tools}>
                  <button type="button" onClick={() => route.move(p.slug, -1)} disabled={i === 0} aria-label={`Поднять «${p.short}» выше`}>↑</button>
                  <button type="button" onClick={() => route.move(p.slug, 1)} disabled={i === pts.length - 1} aria-label={`Опустить «${p.short}» ниже`}>↓</button>
                  <button type="button" onClick={() => route.remove(p.slug)} aria-label={`Убрать «${p.short}» из маршрута`}>✕</button>
                </span>
              </li>
            ))}
          </ol>
          <a className={styles.cta} href={yandexMultiRoute(pts.map((p) => p.coords))} target="_blank" rel="noopener">
            Построить путь в Яндекс Картах
          </a>
          <button type="button" className={styles.clear} onClick={route.clear}>Очистить маршрут</button>
        </>
      )}
    </div>
  );
}
