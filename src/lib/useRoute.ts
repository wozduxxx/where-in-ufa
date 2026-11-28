"use client";

import { useCallback, useEffect, useState } from "react";
import { placeBySlug } from "./content";

const KEY = "ufa.route.v1";
const MAX = 12;

export type RouteState = {
  items: string[];
  toggle: (slug: string) => boolean;
  remove: (slug: string) => void;
  move: (slug: string, dir: -1 | 1) => void;
  clear: () => void;
};

function read(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(raw) ? raw.filter((s) => typeof s === "string" && placeBySlug.has(s)).slice(0, MAX) : [];
  } catch {
    return [];
  }
}

/** Маршрут гостя хранится в браузере: вход не нужен, между визитами не теряется. */
export function useRoute(): RouteState {
  const [items, setItems] = useState<string[]>([]);

  useEffect(() => {
    setItems(read());
    const onStorage = (e: StorageEvent) => e.key === KEY && setItems(read());
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const save = (next: string[]) => {
    setItems(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* приватный режим — маршрут живёт до закрытия вкладки */
    }
  };

  const toggle = useCallback(
    (slug: string) => {
      if (items.includes(slug)) {
        save(items.filter((s) => s !== slug));
        return false;
      }
      save([...items, slug].slice(0, MAX));
      return true;
    },
    [items],
  );

  return {
    items,
    toggle,
    remove: (slug) => save(items.filter((s) => s !== slug)),
    move: (slug, dir) => {
      const i = items.indexOf(slug);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= items.length) return;
      const next = [...items];
      [next[i], next[j]] = [next[j], next[i]];
      save(next);
    },
    clear: () => save([]),
  };
}
