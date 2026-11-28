"use client";

import Image from "next/image";
import { categories, artUrl, type Place } from "@/lib/content";
import { categoryColor } from "@/map/palette";
import artManifest from "@content/art.json";
import { GuessGame } from "./game/GuessGame";
import styles from "./PlaceList.module.css";

const art = artManifest as Record<string, { w: number; h: number }>;

type Props = {
  items: Place[];
  query: string;
  onQuery: (q: string) => void;
  onOpen: (slug: string) => void;
  onFocusSearch: () => void;
  onResetFilters: () => void;
  routeItems: string[];
};

export function PlaceList({ items, query, onQuery, onOpen, onFocusSearch, onResetFilters, routeItems }: Props) {
  const grouped = categories
    .map((c) => ({ cat: c, list: items.filter((p) => p.category === c.id) }))
    .filter((g) => g.list.length > 0);

  return (
    <div className={styles.wrap}>
      <label className={styles.search}>
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden>
          <circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
          <path d="M16 16l4 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
        <span className="visually-hidden">Поиск места</span>
        <input
          type="search"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          placeholder="Театр, парк, музей или адрес"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          onFocus={onFocusSearch}
        />
      </label>

      {grouped.length === 0 ? (
        <div className={styles.empty}>
          <p>Под этот запрос мест нет. Попробуйте другое слово или покажите все места.</p>
          <button type="button" className={styles.reset} onClick={onResetFilters}>
            Показать все места
          </button>
        </div>
      ) : (
        grouped.map(({ cat, list }) => (
          <section key={cat.id} className={styles.group} aria-labelledby={`g-${cat.id}`} style={{ ["--c" as string]: categoryColor[cat.id] }}>
            <h3 id={`g-${cat.id}`} className={styles.groupTitle}>{cat.title}</h3>
            <ul className={styles.list}>
              {list.map((p) => (
                <li key={p.slug}>
                  <button type="button" className={styles.item} onClick={() => onOpen(p.slug)}>
                    <span className={styles.thumb} aria-hidden>
                      {art[p.slug] ? (
                        <Image src={artUrl(p.slug, 256)} alt="" width={art[p.slug].w / 4} height={art[p.slug].h / 4} unoptimized />
                      ) : (
                        <span className={styles.thumbDot} />
                      )}
                    </span>
                    <span className={styles.meta}>
                      <span className={styles.name}>{p.title}</span>
                      <span className={styles.addr}>{p.address}</span>
                    </span>
                    {routeItems.includes(p.slug) && <span className={styles.inRoute}>в маршруте</span>}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
      {grouped.length > 0 && !query && (
        <div className={styles.game}>
          <GuessGame />
        </div>
      )}
    </div>
  );
}
