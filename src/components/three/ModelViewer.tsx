"use client";

import Image from "next/image";
import { Component, Suspense, lazy, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useReducedMotion } from "motion/react";
import type { SceneApi } from "./ModelScene";
import { models } from "./models";
import { artUrl } from "@/lib/content";
import styles from "./TulipViewer.module.css";

// Сцена грузится только когда человек сам попросил 3D: карточка остаётся лёгкой
const ModelCanvas = lazy(() => import("./ModelScene").then((m) => ({ default: m.ModelCanvas })));

function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    return Boolean(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

class Boundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

type Mode = "poster" | "loading" | "ready" | "error" | "nowebgl";

/** Вставка в карточку места: кнопка → настоящая 3D-модель. Без WebGL рисунок и текст остаются. */
export function ModelViewer({ slug }: { slug: string }) {
  const config = models[slug];
  const reduce = useReducedMotion();
  const [mode, setMode] = useState<Mode>("poster");
  const [attempt, setAttempt] = useState(0);
  const [visible, setVisible] = useState(true);
  const box = useRef<HTMLDivElement>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const api = useRef<SceneApi | null>(null);
  const onReady = useCallback(() => setMode("ready"), []);

  // при переходе на другое место — снова постер
  useEffect(() => setMode("poster"), [slug]);

  // за пределами экрана сцена не крутится и не тратит батарею
  useEffect(() => {
    if (!box.current) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.1 });
    io.observe(box.current);
    return () => io.disconnect();
  }, [mode]);

  // код сцены и модель подгружаются заранее, пока человек читает карточку
  useEffect(() => {
    const t = setTimeout(() => {
      void import("./ModelScene").then((m) => m.preloadModel(slug));
    }, 1200);
    return () => clearTimeout(t);
  }, [slug]);

  if (!config) return null;

  const start = () => setMode(hasWebGL() ? "loading" : "nowebgl");

  if (mode === "poster" || mode === "nowebgl") {
    return (
      <div className={styles.poster}>
        <button type="button" className={styles.open} onClick={start} disabled={mode === "nowebgl"}>
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden>
            <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3Z M12 12l8-4.5M12 12v9M12 12L4 7.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
          </svg>
          {mode === "nowebgl" ? "3D не поддерживается этим браузером" : "Покрутить в 3D"}
        </button>
        {mode === "nowebgl" && <p className={styles.note}>Рисунок и рассказ выше доступны полностью — 3D здесь только для удовольствия.</p>}
      </div>
    );
  }

  return (
    <div className={styles.viewer} ref={box} data-mode={mode}>
      {mode !== "error" && (
        <Boundary key={attempt} onError={() => setMode("error")}>
          <Suspense fallback={null}>
            <div className={styles.canvas} style={{ visibility: visible ? "visible" : "hidden" }}>
              <ModelCanvas config={config} autoRotate={!reduce && visible} bubble={bubble} apiRef={api} onReady={onReady} />
            </div>
          </Suspense>
        </Boundary>
      )}

      {mode === "loading" && (
        <div className={styles.state} role="status">
          <Image src={artUrl(slug, 256)} alt="" width={140} height={100} unoptimized className={styles.ghost} />
          Собираем модель…
        </div>
      )}
      {mode === "error" && (
        <div className={styles.state} role="alert">
          <p>Модель не загрузилась — возможно, пропала связь.</p>
          <button
            type="button"
            className={styles.retry}
            onClick={async () => {
              // загрузчик помнит неудачу — сбрасываем, чтобы повтор действительно скачал файл заново
              const { useGLTF } = await import("@react-three/drei");
              useGLTF.clear(config.url);
              setAttempt((a) => a + 1);
              setMode("loading");
            }}
          >
            Попробовать ещё раз
          </button>
        </div>
      )}

      {mode === "ready" && (
        <>
          <div ref={bubble} className={styles.bubble} aria-hidden>
            {config.bubble}
          </div>
          <div className={styles.tools}>
            <button type="button" onClick={() => api.current?.reset()}>Сбросить ракурс</button>
            <button type="button" onClick={() => setMode("poster")}>Закрыть 3D</button>
          </div>
          <p className="visually-hidden">Модель можно вращать пальцем или мышью, приближать щипком или колёсиком.</p>
        </>
      )}
    </div>
  );
}
