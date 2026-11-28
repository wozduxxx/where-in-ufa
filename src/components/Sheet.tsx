"use client";

import { animate, motion, useMotionValue, useReducedMotion, useTransform, type AnimationPlaybackControls } from "motion/react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import styles from "./Sheet.module.css";

export type Snap = "peek" | "half" | "full";

type Props = {
  snap: Snap;
  onSnapChange: (s: Snap) => void;
  header: React.ReactNode;
  children: React.ReactNode;
  label: string;
};

const PEEK = 136;
// прогноз точки остановки по скорости (затухание как у прокрутки iOS)
const project = (v: number, rate = 0.995) => ((v / 1000) * rate) / (1 - rate);
const rubber = (over: number, dim: number, k = 0.55) => (over * dim * k) / (dim + k * Math.abs(over));

/**
 * Шторка для телефона. Тянется пальцем 1:1 за шапку, при отпускании учитывает скорость,
 * прогнозирует точку остановки и пружинит к ближайшей. Анимацию можно перехватить в любой момент.
 */
export function Sheet({ snap, onSnapChange, header, children, label }: Props) {
  const reduce = useReducedMotion();
  const [vh, setVh] = useState(0);
  const y = useMotionValue(typeof window === "undefined" ? 2000 : window.innerHeight);
  const anim = useRef<AnimationPlaybackControls | null>(null);
  // шторка выше экрана на величину своего сдвига: распорка той же высоты внизу
  // даёт долистать текст до конца в любом положении
  const spacer = useTransform(y, (v) => Math.max(0, v));
  const drag = useRef<{ startY: number; startSheet: number; hist: { t: number; y: number }[] } | null>(null);

  useLayoutEffect(() => {
    const update = () => setVh(window.innerHeight);
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  const points = useCallback(
    (): Record<Snap, number> => ({
      full: 76, // ниже шапки с названием
      half: Math.round(vh * 0.44),
      peek: vh - PEEK,
    }),
    [vh],
  );

  const go = useCallback(
    (target: number, velocity = 0) => {
      anim.current?.stop();
      if (reduce) {
        y.set(target);
        return;
      }
      anim.current = animate(y, target, {
        type: "spring",
        bounce: Math.abs(velocity) > 900 ? 0.12 : 0,
        duration: 0.42,
        velocity,
      });
    },
    [reduce, y],
  );

  useEffect(() => {
    if (!vh) return;
    go(points()[snap]);
  }, [snap, vh, points, go]);

  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest("button, a, input")) return;
    anim.current?.stop();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { startY: e.clientY, startSheet: y.get(), hist: [{ t: e.timeStamp, y: e.clientY }] };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const p = points();
    let next = d.startSheet + (e.clientY - d.startY);
    if (next < p.full) next = p.full - rubber(p.full - next, vh);
    if (next > p.peek) next = p.peek + rubber(next - p.peek, vh);
    y.set(next);
    d.hist.push({ t: e.timeStamp, y: e.clientY });
    if (d.hist.length > 6) d.hist.shift();
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    const first = d.hist[0];
    const last = d.hist[d.hist.length - 1];
    const dt = Math.max(1, last.t - first.t);
    const velocity = ((last.y - first.y) / dt) * 1000;
    const moved = Math.abs(e.clientY - d.startY);
    const p = points();
    if (moved < 6) return; // это был тап — пусть сработает кнопка
    const projected = y.get() + project(velocity);
    const order: Snap[] = ["full", "half", "peek"];
    const best = order.reduce((a, b) => (Math.abs(p[b] - projected) < Math.abs(p[a] - projected) ? b : a));
    go(p[best], velocity);
    if (best !== snap) onSnapChange(best);
  };

  return (
    <motion.section className={styles.sheet} style={{ y, height: vh || "100dvh" }} aria-label={label}>
      <div
        className={styles.grab}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <button
          type="button"
          className={styles.handle}
          aria-label={snap === "full" ? "Свернуть панель" : "Развернуть панель"}
          onClick={() => onSnapChange(snap === "peek" ? "half" : snap === "half" ? "full" : "half")}
        />
        {header}
      </div>
      <div className={styles.body} data-snap={snap}>
        {children}
        <motion.div aria-hidden style={{ height: spacer }} />
      </div>
    </motion.section>
  );
}
