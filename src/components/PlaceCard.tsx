"use client";

import Image from "next/image";
import { AudioButton } from "./AudioButton";
import { categoryColor } from "@/map/palette";
import { artUrl, categories, yandexOrgUrl, yandexRouteUrl, type Place } from "@/lib/content";
import artManifest from "@content/art.json";
import styles from "./PlaceCard.module.css";

const art = artManifest as Record<string, { w: number; h: number }>;

type Props = {
  place: Place;
  inRoute: boolean;
  onToggleRoute: () => void;
  onClose: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  extra?: React.ReactNode;
};

export function PlaceCard({ place, inRoute, onToggleRoute, onClose, onPrev, onNext, extra }: Props) {
  const color = categoryColor[place.category];
  const cat = categories.find((c) => c.id === place.category)!;
  const a = art[place.slug];
  return (
    <article className={styles.card} aria-labelledby={`t-${place.slug}`} style={{ ["--accent" as string]: color }}>
      <header className={styles.head}>
        <span className={styles.cat}>
          <span className={styles.dot} aria-hidden />
          {cat.title}
        </span>
        <div className={styles.headActions}>
          {onPrev && (
            <button type="button" className={styles.iconBtn} onClick={onPrev} aria-label="Предыдущее место">
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
          )}
          {onNext && (
            <button type="button" className={styles.iconBtn} onClick={onNext} aria-label="Следующее место">
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
          )}
          <button type="button" className={styles.iconBtn} onClick={onClose} aria-label="Закрыть карточку">
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
          </button>
        </div>
      </header>

      {a ? (
        <div className={styles.art}>
          <Image
            src={artUrl(place.slug, 1024)}
            alt={`Рисунок: ${place.title}`}
            width={a.w}
            height={a.h}
            sizes="(max-width: 700px) 86vw, 380px"
            unoptimized
            priority
          />
        </div>
      ) : (
        <div className={styles.artEmpty} aria-hidden>
          <span>Рисунок скоро появится</span>
        </div>
      )}

      <h2 id={`t-${place.slug}`} className={styles.title}>{place.title}</h2>
      <p className={styles.address}>{place.address}</p>

      <AudioButton src={place.audio} title={place.title} color={color} />

      <p className={styles.text}>{place.text}</p>

      {extra}

      <div className={styles.actions}>
        <button type="button" className={styles.secondary} onClick={onToggleRoute} aria-pressed={inRoute}>
          {inRoute ? "Убрать из маршрута" : "Добавить в маршрут"}
        </button>
        <a className={styles.secondary} href={yandexRouteUrl(place)} target="_blank" rel="noopener">
          Как добраться
        </a>
        <a className={styles.link} href={yandexOrgUrl(place)} target="_blank" rel="noopener">
          Часы работы и отзывы в Яндекс Картах
        </a>
      </div>
    </article>
  );
}
