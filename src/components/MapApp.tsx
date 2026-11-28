"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { MapCanvas, type MapHandle } from "./MapCanvas";
import { PlaceCard } from "./PlaceCard";
import { PlaceList } from "./PlaceList";
import { Sheet, type Snap } from "./Sheet";
import { RoutePanel } from "./RoutePanel";
import { MapFallback } from "./MapFallback";
import { categories, city, placeBySlug, places, type Place } from "@/lib/content";
import { categoryColor, type CategoryId } from "@/map/palette";
import { useRoute } from "@/lib/useRoute";
import { models } from "./three/models";
import styles from "./MapApp.module.css";

const ModelViewer = dynamic(() => import("./three/ModelViewer").then((m) => m.ModelViewer), { ssr: false });

type View = { kind: "list" } | { kind: "place"; slug: string } | { kind: "route" };

const mq = "(min-width: 900px)";
const subscribe = (cb: () => void) => {
  const m = window.matchMedia(mq);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};
const useDesktop = () =>
  useSyncExternalStore(subscribe, () => window.matchMedia(mq).matches, () => true);

// на телефоне точка места встаёт чуть выше края шторки, рисунок растёт вверх
const sheetOffset = () => -(window.innerHeight * 0.06 + 34);
// режим определяется в момент вызова: замыкания с гидратации помнят серверное значение
const isDesktopNow = () => window.matchMedia(mq).matches;
const flyOffset = () => (isDesktopNow() ? 0 : sheetOffset());

export function MapApp({ initialSlug }: { initialSlug?: string }) {
  const desktop = useDesktop();
  const reduce = useReducedMotion();
  const mapRef = useRef<MapHandle>(null);
  const [view, setView] = useState<View>(initialSlug ? { kind: "place", slug: initialSlug } : { kind: "list" });
  const [snap, setSnap] = useState<Snap>(initialSlug ? "half" : "peek");
  const [cats, setCats] = useState<CategoryId[]>([]);
  const [query, setQuery] = useState("");
  const [mapState, setMapState] = useState<"loading" | "ready" | "webgl" | "load">("loading");
  const [toast, setToast] = useState<string | null>(null);
  const route = useRoute();

  const selected = view.kind === "place" ? view.slug : null;
  const place = selected ? placeBySlug.get(selected) ?? null : null;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return places.filter(
      (p) =>
        (cats.length === 0 || cats.includes(p.category)) &&
        (!q || p.title.toLowerCase().includes(q) || p.short.toLowerCase().includes(q) || p.address.toLowerCase().includes(q)),
    );
  }, [cats, query]);

  // адрес страницы отражает выбранное место: ссылкой можно поделиться
  useEffect(() => {
    const path = selected ? `/place/${selected}` : "/";
    if (window.location.pathname !== path) window.history.replaceState(null, "", path);
    document.title = place ? `${place.short} — ${city.brand}` : `${city.brand} — рисованная карта Уфы`;
  }, [selected, place]);

  const openPlace = useCallback(
    (slug: string | null, from: "map" | "list" = "list") => {
      if (!slug) {
        if (view.kind === "place") setView({ kind: "list" });
        if (!desktop) setSnap("peek");
        return;
      }
      const p = placeBySlug.get(slug);
      if (!p) return;
      setView({ kind: "place", slug });
      if (!desktop) setSnap("half");
      // на телефоне место должно оказаться над шторкой, а не под ней
      mapRef.current?.flyToPlace(p, { offsetY: flyOffset() });
      void from;
    },
    [desktop, view.kind],
  );

  const neighbours = (p: Place) => {
    const list = filtered.length ? filtered : places;
    const i = list.findIndex((x) => x.slug === p.slug);
    return {
      prev: i > 0 ? list[i - 1] : undefined,
      next: i >= 0 && i < list.length - 1 ? list[i + 1] : undefined,
    };
  };

  const toggleCat = (id: CategoryId) => setCats((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && view.kind !== "list") setView({ kind: "list" });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [view.kind]);

  const panelContent = (
    <AnimatePresence mode="popLayout" initial={false}>
      {view.kind === "place" && place ? (
        <motion.div
          key={place.slug}
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, y: -8 }}
          transition={{ type: "spring", bounce: 0, duration: 0.32 }}
        >
          <PlaceCard
            place={place}
            inRoute={route.items.includes(place.slug)}
            onToggleRoute={() => {
              const added = route.toggle(place.slug);
              setToast(added ? `«${place.short}» в маршруте` : `«${place.short}» убрано из маршрута`);
            }}
            onClose={() => openPlace(null)}
            onPrev={neighbours(place).prev ? () => openPlace(neighbours(place).prev!.slug) : undefined}
            onNext={neighbours(place).next ? () => openPlace(neighbours(place).next!.slug) : undefined}
            extra={place.slug in models ? <ModelViewer slug={place.slug} /> : null}
          />
        </motion.div>
      ) : view.kind === "route" ? (
        <motion.div key="route" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <RoutePanel route={route} onOpen={(s) => openPlace(s)} onBack={() => setView({ kind: "list" })} />
        </motion.div>
      ) : (
        <motion.div key="list" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <PlaceList
            items={filtered}
            query={query}
            onQuery={setQuery}
            onOpen={(s) => openPlace(s)}
            onFocusSearch={() => !desktop && setSnap("full")}
            routeItems={route.items}
            onResetFilters={() => {
              setCats([]);
              setQuery("");
            }}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );

  const sheetHeader =
    view.kind === "list" ? (
      <div className={styles.sheetTitle}>
        <span>{filtered.length === places.length ? `${places.length} мест на карте` : `Найдено: ${filtered.length}`}</span>
      </div>
    ) : null;

  return (
    <div className={styles.app}>
      {mapState === "webgl" || mapState === "load" ? (
        <MapFallback reason={mapState} onRetry={() => window.location.reload()} onOpen={(s) => openPlace(s)} />
      ) : (
        <MapCanvas
          ref={mapRef}
          selected={selected}
          visibleCategories={cats}
          route={route.items}
          onSelect={(s) => openPlace(s, "map")}
          onReady={() => {
            setMapState("ready");
            // открыли ссылку на место — сразу показываем его на карте
            if (initialSlug) {
              const p = placeBySlug.get(initialSlug);
              if (p) setTimeout(() => mapRef.current?.flyToPlace(p, { offsetY: flyOffset() }), 150);
            }
          }}
          onError={(r) => setMapState(r)}
          onLocateError={setToast}
        />
      )}

      {mapState === "loading" && (
        <div className={styles.loading} role="status">
          <span className={styles.pencil} aria-hidden />
          Рисуем карту…
        </div>
      )}

      <header className={styles.top}>
        <Link href="/" className={styles.brand} aria-label={`${city.brand}, на главную`} onClick={() => openPlace(null)}>
          <span className={styles.brandMark} aria-hidden>
            <svg viewBox="0 0 40 40" width="34" height="34">
              <path d="M20 4c-6 7-9 12-9 17a9 9 0 0 0 18 0c0-5-3-10-9-17Z" fill="#D2433B" stroke="#2F3237" strokeWidth="1.6" strokeLinejoin="round" />
              <path d="M20 13v22M14 24c3 0 6 2 6 5M26 24c-3 0-6 2-6 5" fill="none" stroke="#FBFBF8" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </span>
          <span className={styles.brandText}>{city.brand}</span>
        </Link>
        <nav className={styles.nav} aria-label="Разделы">
          <Link href="/about" className={styles.navLink}>О проекте</Link>
        </nav>
      </header>

      <div className={styles.chips} role="toolbar" aria-label="Категории мест">
        {categories.map((c) => {
          const on = cats.includes(c.id);
          return (
            <button
              key={c.id}
              type="button"
              className={styles.chip}
              aria-pressed={on}
              onClick={() => toggleCat(c.id)}
              style={{ ["--c" as string]: categoryColor[c.id] }}
            >
              <span className={styles.chipDot} aria-hidden />
              {c.title}
            </button>
          );
        })}
        {cats.length > 0 && (
          <button type="button" className={styles.chipClear} onClick={() => setCats([])}>
            Все места
          </button>
        )}
      </div>

      <div className={styles.controls} data-shift={!desktop && snap !== "peek"}>
        <button type="button" className={styles.ctrl} onClick={() => mapRef.current?.zoomBy(1)} aria-label="Приблизить">
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden><path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
        </button>
        <button type="button" className={styles.ctrl} onClick={() => mapRef.current?.zoomBy(-1)} aria-label="Отдалить">
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden><path d="M5 12h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
        </button>
        <button type="button" className={styles.ctrl} onClick={() => mapRef.current?.locate()} aria-label="Показать, где я">
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden><path d="M12 2v3M12 19v3M2 12h3M19 12h3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /><circle cx="12" cy="12" r="6" fill="none" stroke="currentColor" strokeWidth="1.8" /><circle cx="12" cy="12" r="2" fill="currentColor" /></svg>
        </button>
        <button type="button" className={styles.ctrl} onClick={() => mapRef.current?.resetView()} aria-label="Показать весь город">
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden><path d="M4 8V4h4M20 8V4h-4M4 16v4h4M20 16v4h-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      </div>

      {route.items.length > 0 && view.kind !== "route" && (
        <button type="button" className={styles.routePill} data-shift={!desktop && snap !== "peek"} onClick={() => { setView({ kind: "route" }); if (!desktop) setSnap("half"); }}>
          <span className={styles.routeCount}>{route.items.length}</span>
          Мой маршрут
        </button>
      )}

      {desktop ? (
        <aside className={styles.panel} aria-label="Места на карте">
          {panelContent}
        </aside>
      ) : (
        <Sheet snap={snap} onSnapChange={setSnap} header={sheetHeader} label="Места на карте">
          {panelContent}
        </Sheet>
      )}

      <div className={styles.toastWrap} aria-live="polite">
        <AnimatePresence>
          {toast && (
            <motion.div
              className={styles.toast}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              transition={{ duration: 0.2 }}
            >
              {toast}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
