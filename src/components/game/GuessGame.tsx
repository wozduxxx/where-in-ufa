"use client";

import Image from "next/image";
import { useMemo, useState } from "react";
import { artUrl, placeBySlug } from "@/lib/content";
import artManifest from "@content/art.json";
import styles from "./GuessGame.module.css";

const art = artManifest as Record<string, { w: number; h: number }>;
const ROUNDS = 5;

function shuffle<T>(a: T[]) {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

/** Мини-игра: узнать место по рисунку. */
export function GuessGame() {
  const pool = useMemo(() => Object.keys(art).filter((s) => placeBySlug.has(s)), []);
  const [open, setOpen] = useState(false);
  const [seed, setSeed] = useState(0);
  const rounds = useMemo(() => {
    const picks = shuffle(pool).slice(0, Math.min(ROUNDS, pool.length));
    return picks.map((answer) => ({ answer, options: shuffle([answer, ...shuffle(pool.filter((p) => p !== answer)).slice(0, 2)]) }));
    // seed меняется при «Сыграть ещё»
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pool, seed]);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState(0);

  if (pool.length < 3) return null;

  if (!open) {
    return (
      <section className={styles.invite}>
        <p>Узнаете места по рисункам? Пять картинок, минута времени.</p>
        <button type="button" onClick={() => setOpen(true)}>Сыграть</button>
      </section>
    );
  }

  const done = i >= rounds.length;
  if (done) {
    return (
      <section className={styles.game} aria-live="polite">
        <p className={styles.result}>
          {score} из {rounds.length}. {score === rounds.length ? "Вы знаете Уфу как свои пять пальцев." : score >= 3 ? "Почти всё узнали!" : "Самое время прогуляться с гидом."}
        </p>
        <button
          type="button"
          className={styles.again}
          onClick={() => {
            setSeed((s) => s + 1);
            setI(0);
            setScore(0);
            setPicked(null);
          }}
        >
          Сыграть ещё
        </button>
      </section>
    );
  }

  const r = rounds[i];
  const a = art[r.answer];
  return (
    <section className={styles.game} aria-label="Угадайте место по рисунку">
      <div className={styles.progress}>
        Рисунок {i + 1} из {rounds.length} · угадано {score}
      </div>
      <div className={styles.art}>
        <Image src={artUrl(r.answer, 512)} alt="Рисунок места — угадайте, что это" width={a.w} height={a.h} unoptimized />
      </div>
      <div className={styles.options}>
        {r.options.map((o) => {
          const state = picked ? (o === r.answer ? "right" : o === picked ? "wrong" : "idle") : "idle";
          return (
            <button
              key={o}
              type="button"
              data-state={state}
              disabled={Boolean(picked)}
              onClick={() => {
                setPicked(o);
                if (o === r.answer) setScore((s) => s + 1);
                setTimeout(() => {
                  setPicked(null);
                  setI((x) => x + 1);
                }, 900);
              }}
            >
              {placeBySlug.get(o)?.short}
            </button>
          );
        })}
      </div>
    </section>
  );
}
