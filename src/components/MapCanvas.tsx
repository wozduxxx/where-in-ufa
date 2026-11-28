"use client";

import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import type { Map as MLMap, GeoJSONSource, MapLayerMouseEvent, ExpressionSpecification } from "maplibre-gl";
import type { Feature } from "geojson";
import { buildStyle, textureImages, FONT_HAND } from "@/map/style";
import { categoryColor, type CategoryId } from "@/map/palette";
import { drawDot, drawPin } from "@/map/pins";
import { artUrl, city, places, type Place } from "@/lib/content";
import artManifest from "@content/art.json";
import styles from "./MapCanvas.module.css";

export type MapHandle = {
  flyToPlace: (p: Place, opts?: { offsetY?: number }) => void;
  resetView: () => void;
  zoomBy: (d: number) => void;
  locate: () => void;
};

type Props = {
  ref?: Ref<MapHandle>;
  selected: string | null;
  visibleCategories: CategoryId[];
  route: string[];
  onSelect: (slug: string | null) => void;
  onReady?: () => void;
  onError?: (reason: "webgl" | "load") => void;
  onLocateError?: (msg: string) => void;
};

const art = artManifest as Record<string, { w: number; h: number }>;
// с этого зума у мест с рисунком сам рисунок служит меткой: булавка не закрывает здание
const ART_ZOOM = 13;
const reduceMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function placesGeoJSON() {
  return {
    type: "FeatureCollection" as const,
    features: places.map((p, i) => ({
      type: "Feature" as const,
      id: i + 1,
      geometry: { type: "Point" as const, coordinates: p.displayCoords ?? p.coords },
      properties: { slug: p.slug, category: p.category, name: p.short, hasArt: Boolean(art[p.slug]) },
    })),
  };
}

function supportsWebGL() {
  try {
    const c = document.createElement("canvas");
    return Boolean(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

export function MapCanvas({ ref, selected, visibleCategories, route, onSelect, onReady, onError, onLocateError }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const [ready, setReady] = useState(false);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  useEffect(() => {
    if (!box.current) return;
    if (!supportsWebGL()) {
      onError?.("webgl");
      return;
    }
    let cancelled = false;
    let map: MLMap | null = null;

    (async () => {
      const [mlgl, { Protocol }] = await Promise.all([import("maplibre-gl"), import("pmtiles")]);
      const maplibregl = mlgl;
      if (cancelled || !box.current) return;
      // воркер лежит в public: сборщик не умеет сам положить его рядом с модулем
      maplibregl.setWorkerUrl("/vendor/maplibre/maplibre-gl-worker.mjs");
      const protocol = new Protocol({ metadata: true });
      maplibregl.addProtocol("pmtiles", protocol.tile);
      const origin = window.location.origin;
      let created: MLMap;
      try {
        created = new maplibregl.Map({
          container: box.current,
          style: buildStyle(origin, `pmtiles://${origin}/tiles/ufa.pmtiles`),
          center: city.center,
          zoom: city.startZoom,
          minZoom: 10,
          maxZoom: 18.5,
          maxBounds: city.bounds,
          pitchWithRotate: false,
          dragRotate: false,
          touchPitch: false,
          attributionControl: false,
          // экономим батарею: на телефонах с DPR 3 рисуем не дороже чем 2x
          pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
          fadeDuration: 180,
          cancelPendingTileRequestsWhileZooming: true,
        });
      } catch {
        onError?.("webgl");
        return;
      }
      map = created;
      created.touchZoomRotate.disableRotation();
      created.keyboard.enable();
      created.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-right");
      mapRef.current = created;
      if (process.env.NODE_ENV !== "production") (window as unknown as { __map: MLMap }).__map = created;

      created.on("styleimagemissing", (e) => {
        // текстуры и иллюстрации подгружаются сами по имени, без ошибок в консоли
        const id = e.id;
        if (id in textureImages) return;
        if (id.startsWith("art-")) return;
      });

      created.once("error", (e) => {
        if (!created.loaded()) console.warn("map error", e?.error?.message);
      });

      created.on("load", async () => {
        const m = created;
        // текстуры
        await Promise.all(
          Object.entries(textureImages).map(async ([id, url]) => {
            try {
              const img = await m.loadImage(url);
              if (!m.hasImage(id)) m.addImage(id, img.data, { pixelRatio: 2 });
            } catch {
              /* без текстуры карта всё равно читается */
            }
          }),
        );
        // булавки
        for (const [cat, color] of Object.entries(categoryColor)) {
          m.addImage(`pin-${cat}`, drawPin(color, { seed: cat.length * 13 }), { pixelRatio: 2 });
          m.addImage(`pin-${cat}-on`, drawPin(color, { seed: cat.length * 13, selected: true }), { pixelRatio: 2 });
        }
        m.addImage("route-dot", drawDot("#FBFBF8", "#2F3237"), { pixelRatio: 2 });
        m.addImage("me-dot", drawDot("#3456B5", "#FFFFFF", 22), { pixelRatio: 2 });

        m.addSource("places", { type: "geojson", data: placesGeoJSON() });
        m.addSource("route", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        m.addSource("me", { type: "geojson", data: { type: "FeatureCollection", features: [] } });

        m.addLayer({
          id: "route-line",
          type: "line",
          source: "route",
          layout: { "line-cap": "round", "line-join": "round" },
          paint: {
            "line-color": "#2F3237",
            "line-width": ["interpolate", ["linear"], ["zoom"], 11, 2, 16, 3.5],
            "line-dasharray": [0.1, 2.2],
            "line-opacity": 0.85,
          },
        });

        // иллюстрации зданий: появляются по мере приближения
        m.addLayer({
          id: "place-art",
          type: "symbol",
          source: "places",
          minzoom: ART_ZOOM,
          filter: ["==", ["get", "hasArt"], true],
          layout: {
            "icon-image": ["concat", "art-", ["get", "slug"]],
            "icon-size": ["interpolate", ["exponential", 1.5], ["zoom"], 13, 0.26, 14, 0.38, 15, 0.56, 16, 0.8, 17, 1.05, 18.5, 1.5],
            "icon-anchor": "bottom",
            "icon-allow-overlap": true,
            "icon-ignore-placement": true,
            "symbol-sort-key": ["-", 0, ["get", "id"]],
            "symbol-z-order": "viewport-y",
          },
          paint: { "icon-opacity": ["interpolate", ["linear"], ["zoom"], ART_ZOOM, 0, ART_ZOOM + 0.4, 1] },
        });

        // цветная «печать» категории под рисунком
        m.addLayer({
          id: "place-ground",
          type: "circle",
          source: "places",
          minzoom: ART_ZOOM,
          filter: ["==", ["get", "hasArt"], true],
          paint: {
            "circle-radius": ["interpolate", ["linear"], ["zoom"], ART_ZOOM, 3, 17, 6],
            "circle-color": ["match", ["get", "category"], ...Object.entries(categoryColor).flat(), "#2F3237"] as unknown as ExpressionSpecification,
            "circle-stroke-color": "#FBFBF8",
            "circle-stroke-width": 2,
          },
        });
        m.moveLayer("place-ground", "place-art");

        // ореол выбранного места: мягкое пятно цвета категории под рисунком
        m.addLayer(
          {
            id: "place-selected-halo",
            type: "circle",
            source: "places",
            minzoom: ART_ZOOM,
            filter: ["==", ["get", "slug"], ""],
            paint: {
              "circle-radius": ["interpolate", ["linear"], ["zoom"], ART_ZOOM, 22, 16, 46, 18, 80],
              "circle-color": ["match", ["get", "category"], ...Object.entries(categoryColor).flat(), "#2F3237"] as unknown as ExpressionSpecification,
              "circle-opacity": 0.28,
              "circle-blur": 0.7,
              "circle-translate": [0, -10],
            },
          },
          "place-ground",
        );

        m.addLayer({
          id: "place-pin",
          type: "symbol",
          source: "places",
          layout: {
            // когда рисунок здания уже виден, булавка не нужна: само здание и есть метка
            "icon-image": [
              "step",
              ["zoom"],
              ["concat", "pin-", ["get", "category"]],
              ART_ZOOM,
              ["case", ["get", "hasArt"], "", ["concat", "pin-", ["get", "category"]]],
            ],
            "icon-size": ["interpolate", ["linear"], ["zoom"], 10, 0.72, 13, 0.92, 16, 1],
            "icon-anchor": "bottom",
            "icon-allow-overlap": true,
            "symbol-z-order": "viewport-y",
            "text-field": ["step", ["zoom"], "", 12.4, ["get", "name"]],
            "text-font": [FONT_HAND],
            "text-size": ["interpolate", ["linear"], ["zoom"], 12.4, 13, 16, 16],
            "text-anchor": "top",
            "text-offset": [0, 0.35],
            "text-max-width": 9,
            "text-optional": true,
          },
          paint: {
            "text-color": "#2F3237",
            "text-halo-color": "rgba(247,247,243,0.95)",
            "text-halo-width": 2,
            "icon-opacity": ["case", ["boolean", ["feature-state", "dim"], false], 0.35, 1],
            "text-opacity": ["case", ["boolean", ["feature-state", "dim"], false], 0.35, 1],
          },
        });

        m.addLayer({
          id: "place-pin-selected",
          type: "symbol",
          source: "places",
          filter: ["==", ["get", "slug"], ""],
          layout: {
            // у здания с рисунком выбор показывает ореол у основания, а не булавка поверх фасада
            "icon-image": [
              "step",
              ["zoom"],
              ["concat", "pin-", ["get", "category"], "-on"],
              ART_ZOOM,
              ["case", ["get", "hasArt"], "", ["concat", "pin-", ["get", "category"], "-on"]],
            ],
            "icon-size": 1.2,
            "icon-anchor": "bottom",
            "icon-allow-overlap": true,
            "icon-ignore-placement": true,
          },
        });

        m.addLayer({
          id: "route-stops",
          type: "symbol",
          source: "route",
          filter: ["==", ["geometry-type"], "Point"],
          layout: {
            "icon-image": "route-dot",
            "icon-allow-overlap": true,
            "text-field": ["to-string", ["get", "n"]],
            "text-font": [FONT_HAND],
            "text-size": 12,
            "text-allow-overlap": true,
          },
          paint: { "text-color": "#2F3237" },
        });

        m.addLayer({ id: "me", type: "symbol", source: "me", layout: { "icon-image": "me-dot", "icon-allow-overlap": true } });

        // иллюстрации грузятся после первого кадра: карта показывается сразу
        const loadArt = async () => {
          for (const slug of Object.keys(art)) {
            if (cancelled) return;
            try {
              const img = await m.loadImage(artUrl(slug, 512));
              if (!m.hasImage(`art-${slug}`)) m.addImage(`art-${slug}`, img.data, { pixelRatio: 2 });
            } catch {
              /* нет файла — останется только булавка */
            }
          }
        };
        // декор (деревья в парках, скамейки, фонари, фонтаны) — тоже после первого кадра
        const loadDecor = async () => {
          const kinds = ["tree-round", "tree-pine", "tree-birch", "bench", "lamp", "fountain"];
          await Promise.all(
            kinds.map(async (k) => {
              try {
                const img = await m.loadImage(`/map/icons/${k}.png`);
                if (!m.hasImage(`decor-${k}`)) m.addImage(`decor-${k}`, img.data, { pixelRatio: 2 });
              } catch {}
            }),
          );
          if (cancelled || m.getSource("decor")) return;
          m.addSource("decor", { type: "geojson", data: "/map/decor.geojson", buffer: 16, maxzoom: 16 });
          for (const z of [14, 15, 16]) {
            m.addLayer(
              {
                id: `decor-${z}`,
                type: "symbol",
                source: "decor",
                minzoom: z,
                filter: ["==", ["get", "z"], z],
                layout: {
                  "icon-image": ["concat", "decor-", ["get", "k"]],
                  "icon-size": ["interpolate", ["linear"], ["zoom"], 14, 0.55, 16, 0.8, 18, 1.15],
                  "icon-anchor": "bottom",
                  "icon-allow-overlap": true,
                  "icon-ignore-placement": true,
                  "symbol-z-order": "viewport-y",
                },
                paint: { "icon-opacity": ["interpolate", ["linear"], ["zoom"], z, 0, z + 0.4, 1] },
              },
              "label-water",
            );
          }
          // скамейки и фонари с дробным порогом
          m.addLayer(
            {
              id: "decor-small",
              type: "symbol",
              source: "decor",
              minzoom: 16.5,
              filter: ["==", ["get", "z"], 16.5],
              layout: {
                "icon-image": ["concat", "decor-", ["get", "k"]],
                "icon-size": ["interpolate", ["linear"], ["zoom"], 16.5, 0.7, 18, 1],
                "icon-anchor": "bottom",
                "icon-allow-overlap": true,
                "icon-ignore-placement": true,
              },
            },
            "label-water",
          );
        };
        const idle = (fn: () => void, t: number) =>
          "requestIdleCallback" in window ? requestIdleCallback(fn, { timeout: t }) : setTimeout(fn, t / 3);
        idle(() => void loadArt(), 1500);
        idle(() => void loadDecor(), 2500);

        const click = (e: MapLayerMouseEvent) => {
          const f = e.features?.[0];
          if (f) onSelectRef.current(String(f.properties?.slug));
        };
        for (const id of ["place-pin", "place-art"]) {
          m.on("click", id, click);
          m.on("mouseenter", id, () => (m.getCanvas().style.cursor = "pointer"));
          m.on("mouseleave", id, () => (m.getCanvas().style.cursor = ""));
        }
        m.on("click", (e) => {
          const hit = m.queryRenderedFeatures(e.point, { layers: ["place-pin", "place-art"] });
          if (!hit.length) onSelectRef.current(null);
        });

        setReady(true);
        onReady?.();
      });
    })().catch(() => onError?.("load"));

    return () => {
      cancelled = true;
      map?.remove();
      mapRef.current = null;
    };
    // карта создаётся один раз
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // выбранное место
  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m) return;
    m.setFilter("place-pin-selected", ["==", ["get", "slug"], selected ?? ""]);
    m.setFilter("place-selected-halo", ["all", ["==", ["get", "slug"], selected ?? ""], ["==", ["get", "hasArt"], true]]);
  }, [ready, selected]);

  // фильтр категорий: остальные булавки бледнеют, а не исчезают — так видно весь город
  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m) return;
    const all = visibleCategories.length === 0 || visibleCategories.length === 7;
    places.forEach((p, i) => {
      m.setFeatureState({ source: "places", id: i + 1 }, { dim: !all && !visibleCategories.includes(p.category) });
    });
    const filter: ExpressionSpecification = all
      ? ["==", ["get", "hasArt"], true]
      : ["all", ["==", ["get", "hasArt"], true], ["in", ["get", "category"], ["literal", visibleCategories]]];
    m.setFilter("place-art", filter);
  }, [ready, visibleCategories]);

  // маршрут
  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m) return;
    const pts = route.map((s) => places.find((p) => p.slug === s)).filter(Boolean) as Place[];
    const features: Feature[] = pts.map((p, i) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: p.coords },
      properties: { n: i + 1 },
    }));
    if (pts.length > 1) {
      features.unshift({ type: "Feature", geometry: { type: "LineString", coordinates: pts.map((p) => p.coords) }, properties: {} });
    }
    (m.getSource("route") as GeoJSONSource | undefined)?.setData({ type: "FeatureCollection", features });
  }, [ready, route]);

  useImperativeHandle(
    ref,
    () => ({
      flyToPlace(p, opts) {
        const m = mapRef.current;
        if (!m) return;
        const zoom = Math.max(m.getZoom(), 15.2);
        const offset: [number, number] = [0, opts?.offsetY ?? 0];
        const center = p.displayCoords ?? p.coords;
        if (reduceMotion()) m.jumpTo({ center, zoom });
        else m.flyTo({ center, zoom, offset, speed: 1.4, curve: 1.3, essential: true });
      },
      resetView() {
        const m = mapRef.current;
        if (!m) return;
        const opts = { center: city.center, zoom: city.startZoom, bearing: 0 };
        if (reduceMotion()) m.jumpTo(opts);
        else m.flyTo({ ...opts, speed: 1.6 });
      },
      zoomBy(d) {
        const m = mapRef.current;
        if (!m) return;
        m.easeTo({ zoom: m.getZoom() + d, duration: reduceMotion() ? 0 : 250 });
      },
      locate() {
        const m = mapRef.current;
        if (!m || !("geolocation" in navigator)) {
          onLocateError?.("Браузер не умеет определять местоположение.");
          return;
        }
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            const c: [number, number] = [pos.coords.longitude, pos.coords.latitude];
            const [[w, s], [e, n]] = city.bounds;
            if (c[0] < w || c[0] > e || c[1] < s || c[1] > n) {
              onLocateError?.("Вы сейчас не в Уфе — карта покажет город целиком.");
              return;
            }
            (m.getSource("me") as GeoJSONSource).setData({
              type: "FeatureCollection",
              features: [{ type: "Feature", geometry: { type: "Point", coordinates: c }, properties: {} }],
            });
            m.flyTo({ center: c, zoom: Math.max(m.getZoom(), 15), duration: reduceMotion() ? 0 : 1200 });
          },
          () => onLocateError?.("Не удалось узнать, где вы. Разрешите доступ к геопозиции в настройках браузера."),
          { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
        );
      },
    }),
    [onLocateError],
  );

  return <div ref={box} className={styles.map} role="application" aria-label="Рисованная карта Уфы" />;
}
