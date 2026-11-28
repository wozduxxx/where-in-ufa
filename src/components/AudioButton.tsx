"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./AudioButton.module.css";

type Status = "idle" | "loading" | "playing" | "paused" | "error";

const fmt = (s: number) => {
  if (!Number.isFinite(s)) return "0:00";
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  return `${m}:${String(r).padStart(2, "0")}`;
};

/**
 * Кнопка «Послушать» в карточке места. Озвучка заранее записана (mp3), поэтому работает без
 * внешних сервисов. Прогресс можно перематывать, клавиатурой тоже (стрелки по 5 секунд).
 */
export function AudioButton({ src, title, color }: { src: string; title: string; color: string }) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);

  useEffect(() => {
    const a = new Audio();
    a.preload = "none";
    a.src = src;
    audio.current = a;
    const ctrl = new AbortController();
    const on = (ev: string, fn: () => void) => a.addEventListener(ev, fn, { signal: ctrl.signal });
    on("playing", () => setStatus("playing"));
    on("pause", () => setStatus((s) => (s === "error" ? s : "paused")));
    on("waiting", () => setStatus("loading"));
    on("ended", () => {
      setStatus("idle");
      setTime(0);
    });
    on("timeupdate", () => setTime(a.currentTime));
    on("loadedmetadata", () => setDuration(a.duration));
    on("error", () => setStatus("error"));
    return () => {
      ctrl.abort(); // сначала снимаем слушатели, иначе очистка src выглядит как ошибка загрузки
      a.pause();
      a.removeAttribute("src");
      a.load();
      audio.current = null;
    };
  }, [src]);

  // озвучка останавливается, если запустили другую
  useEffect(() => {
    const stopOthers = (e: Event) => {
      if ((e as CustomEvent).detail !== src) audio.current?.pause();
    };
    window.addEventListener("ufa:audio", stopOthers);
    return () => window.removeEventListener("ufa:audio", stopOthers);
  }, [src]);

  const toggle = async () => {
    const a = audio.current;
    if (!a) return;
    if (status === "playing" || status === "loading") {
      a.pause();
      return;
    }
    if (status === "error") {
      a.load();
    }
    window.dispatchEvent(new CustomEvent("ufa:audio", { detail: src }));
    setStatus("loading");
    try {
      await a.play();
    } catch {
      setStatus("error");
    }
  };

  const seek = (ratio: number) => {
    const a = audio.current;
    if (!a || !duration) return;
    a.currentTime = Math.max(0, Math.min(duration, ratio * duration));
  };

  const playing = status === "playing" || status === "loading";
  const progress = duration ? time / duration : 0;
  const label =
    status === "error"
      ? "Повторить"
      : playing
        ? "Пауза"
        : status === "paused"
          ? "Продолжить"
          : "Послушать";

  return (
    <div className={styles.wrap} style={{ ["--accent" as string]: color }}>
      <button
        type="button"
        className={styles.btn}
        onClick={toggle}
        aria-label={`${label}: ${title}`}
        aria-pressed={playing}
        data-status={status}
      >
        <span className={styles.icon} aria-hidden>
          {playing ? (
            <svg viewBox="0 0 24 24" width="22" height="22"><rect x="6" y="5" width="4" height="14" rx="1.2" /><rect x="14" y="5" width="4" height="14" rx="1.2" /></svg>
          ) : (
            <svg viewBox="0 0 24 24" width="22" height="22"><path d="M8 5.6v12.8c0 .8.9 1.3 1.6.8l9.4-6.4a1 1 0 0 0 0-1.6L9.6 4.8C8.9 4.3 8 4.8 8 5.6Z" /></svg>
          )}
        </span>
        <span className={styles.text}>
          <span className={styles.label}>{label}</span>
          <span className={styles.sub}>
            {status === "error" ? "Не удалось загрузить запись" : duration ? `${fmt(time)} из ${fmt(duration)}` : "Озвучка текста"}
          </span>
        </span>
        {status === "loading" && <span className={styles.spinner} aria-hidden />}
      </button>
      <div
        className={styles.track}
        role="slider"
        tabIndex={duration ? 0 : -1}
        aria-label="Перемотка озвучки"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(time)}
        aria-valuetext={`${fmt(time)} из ${fmt(duration)}`}
        onPointerDown={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          seek((e.clientX - r.left) / r.width);
        }}
        onKeyDown={(e) => {
          if (!duration) return;
          if (e.key === "ArrowRight") seek((time + 5) / duration);
          if (e.key === "ArrowLeft") seek((time - 5) / duration);
        }}
        data-active={status !== "idle"}
      >
        <span className={styles.fill} style={{ transform: `scaleX(${progress})` }} />
      </div>
    </div>
  );
}
