import type { ExpressionSpecification, LayerSpecification, StyleSpecification } from "maplibre-gl";
import { ink, map as c } from "./palette";

/**
 * Рисованный стиль поверх векторных тайлов Protomaps (схема basemap v4, данные OpenStreetMap).
 * Приёмы «от руки»: бумажная подложка, заливки с карандашной текстурой, двойной сдвинутый контур
 * у дорог и берегов, штриховка обрывов, подписи рукописными шрифтами.
 */

const Z = (stops: [number, number][]): ExpressionSpecification =>
  ["interpolate", ["exponential", 1.6], ["zoom"], ...stops.flat()] as unknown as ExpressionSpecification;

const kind = (...k: string[]): ExpressionSpecification => ["in", ["get", "kind"], ["literal", k]];
const detail = (...k: string[]): ExpressionSpecification => ["in", ["get", "kind_detail"], ["literal", k]];

export const FONT_HAND = "Neucha";
export const FONT_TITLE = "Amatic SC Bold";

type Stops = [number, number][];
// ширина дорог по зумам; производные (обводка, сдвиг штриха) считаются по тем же точкам,
// потому что MapLibre разрешает только одно выражение от зума на верхнем уровне
const ZOOMS = [7, 9, 10, 12, 13, 14, 15, 16, 18];
function lerpStops(stops: Stops, z: number) {
  if (z <= stops[0][0]) return z < stops[0][0] - 0.01 ? 0 : stops[0][1];
  for (let i = 1; i < stops.length; i++) {
    const [z0, v0] = stops[i - 1];
    const [z1, v1] = stops[i];
    if (z <= z1) {
      const t = (z - z0) / (z1 - z0);
      return v0 * Math.pow(v1 / Math.max(v0, 0.0001), t);
    }
  }
  return stops[stops.length - 1][1];
}
const derive = (stops: Stops, fn: (w: number, z: number) => number): ExpressionSpecification =>
  Z(ZOOMS.filter((z) => z >= stops[0][0]).map((z) => [z, +fn(lerpStops(stops, z), z).toFixed(2)]));

const roadStops: Record<"highway" | "major" | "minor" | "path", Stops> = {
  highway: [[7, 1.2], [12, 3.2], [15, 9], [18, 26]],
  major: [[9, 0.6], [12, 2.2], [15, 7], [18, 22]],
  minor: [[12, 0.4], [14, 1.8], [16, 5], [18, 14]],
  path: [[14, 0.6], [16, 1.4], [18, 3]],
};
const roadWidth = {
  highway: Z(roadStops.highway),
  major: Z(roadStops.major),
  minor: Z(roadStops.minor),
  path: Z(roadStops.path),
};
const casingExtra = (z: number) => (z <= 10 ? 0.6 : z >= 16 ? 1.8 : 0.6 + ((z - 10) / 6) * 1.2);

function roads(): LayerSpecification[] {
  const groups: { id: keyof typeof roadWidth; filter: ExpressionSpecification; fill: string; min: number }[] = [
    { id: "minor", filter: ["any", kind("minor_road", "other")] as ExpressionSpecification, fill: c.minor, min: 12 },
    { id: "major", filter: kind("major_road"), fill: c.major, min: 9 },
    { id: "highway", filter: kind("highway"), fill: c.highway, min: 7 },
  ];
  const casing: LayerSpecification[] = [];
  const sketch: LayerSpecification[] = [];
  const fill: LayerSpecification[] = [];
  for (const g of groups) {
    const base = ["all", ["!", ["get", "is_tunnel"]], g.filter] as unknown as ExpressionSpecification;
    casing.push({
      id: `road-${g.id}-casing`,
      type: "line",
      source: "base",
      "source-layer": "roads",
      minzoom: g.min,
      filter: base,
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": c.roadCasing,
        "line-opacity": ["interpolate", ["linear"], ["zoom"], g.min, 0.4, 13, 0.8, 16, 0.9],
        "line-width": derive(roadStops[g.id], (w, z) => w + casingExtra(z)),
      },
    });
    // второй, чуть сдвинутый карандашный штрих: дорога выглядит обведённой рукой, а не вычерченной
    sketch.push({
      id: `road-${g.id}-sketch`,
      type: "line",
      source: "base",
      "source-layer": "roads",
      minzoom: Math.max(g.min, 13),
      filter: base,
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": c.roadCasing,
        "line-opacity": 0.4,
        "line-width": ["interpolate", ["linear"], ["zoom"], 13, 0.5, 18, 1.1],
        "line-offset": derive(roadStops[g.id], (w) => 0.5 * (w + 2.2)),
        "line-translate": [0.8, 0.6],
      },
    });
    fill.push({
      id: `road-${g.id}`,
      type: "line",
      source: "base",
      "source-layer": "roads",
      minzoom: g.min,
      filter: base,
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": g.fill, "line-width": roadWidth[g.id] },
    });
  }
  return [...casing, ...sketch, ...fill];
}

export function buildStyle(origin: string, tilesUrl: string): StyleSpecification {
  const font = (file: string) => `${origin}/fonts/${file}`;
  return {
    version: 8,
    name: "Где в Уфе",
    sources: {
      base: {
        type: "vector",
        url: tilesUrl,
        attribution:
          '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© участники OpenStreetMap</a>, <a href="https://protomaps.com" target="_blank" rel="noopener">Protomaps</a>',
      },
    },
    "font-faces": {
      [FONT_HAND]: [
        { url: font("neucha-cyrillic-400.woff2"), "unicode-range": ["U+0400-045F", "U+0490-0491", "U+04B0-04B1", "U+2116"] },
        { url: font("neucha-latin-400.woff2"), "unicode-range": ["U+0000-00FF", "U+2000-206F"] },
      ],
      [FONT_TITLE]: [
        { url: font("amatic-sc-cyrillic-700.woff2"), "unicode-range": ["U+0400-045F", "U+0490-0491", "U+04B0-04B1", "U+2116"] },
        { url: font("amatic-sc-latin-700.woff2"), "unicode-range": ["U+0000-00FF", "U+2000-206F"] },
      ],
    },
    transition: { duration: 250, delay: 0 },
    layers: [
      { id: "paper", type: "background", paint: { "background-color": ink.paper, "background-pattern": "tex-paper" } },

      // ——— Земля ———
      {
        id: "landuse-residential",
        type: "fill",
        source: "base",
        "source-layer": "landuse",
        filter: kind("residential"),
        paint: { "fill-color": "#E9E9E2", "fill-opacity": 0.6 },
      },
      {
        id: "landuse-industrial",
        type: "fill",
        source: "base",
        "source-layer": "landuse",
        filter: kind("industrial", "railway", "military", "commercial"),
        paint: { "fill-color": c.industrial },
      },
      {
        id: "landuse-industrial-hatch",
        type: "fill",
        source: "base",
        "source-layer": "landuse",
        minzoom: 12,
        filter: kind("industrial", "railway", "military"),
        paint: { "fill-pattern": "tex-hatch", "fill-opacity": 0.8 },
      },
      {
        id: "landuse-cemetery",
        type: "fill",
        source: "base",
        "source-layer": "landuse",
        filter: kind("cemetery", "grave_yard"),
        paint: { "fill-color": c.cemetery },
      },
      {
        id: "landuse-cemetery-hatch",
        type: "fill",
        source: "base",
        "source-layer": "landuse",
        minzoom: 12,
        filter: kind("cemetery", "grave_yard"),
        paint: { "fill-pattern": "tex-hatch-cross" },
      },
      {
        id: "landuse-sand",
        type: "fill",
        source: "base",
        "source-layer": "landuse",
        filter: kind("beach", "sand", "bare_rock", "scree"),
        paint: { "fill-color": c.sand },
      },
      {
        id: "landuse-sand-dots",
        type: "fill",
        source: "base",
        "source-layer": "landuse",
        minzoom: 13,
        filter: kind("beach", "sand"),
        paint: { "fill-pattern": "tex-sand" },
      },
      {
        id: "landuse-grass",
        type: "fill",
        source: "base",
        "source-layer": "landuse",
        filter: kind("grass", "grassland", "meadow", "garden", "allotments", "farmland", "village_green", "recreation_ground", "playground", "pitch", "golf_course", "zoo"),
        paint: { "fill-color": c.grass, "fill-opacity": 0.9 },
      },
      {
        id: "landcover",
        type: "fill",
        source: "base",
        "source-layer": "landcover",
        maxzoom: 8,
        paint: {
          "fill-color": ["match", ["get", "kind"], "forest", c.forest, "grassland", c.grass, "farmland", "#E3E7CF", ink.paper],
          "fill-opacity": 0.8,
        },
      },
      {
        id: "landuse-park",
        type: "fill",
        source: "base",
        "source-layer": "landuse",
        filter: kind("park", "nature_reserve", "national_park", "protected_area", "botanical_garden", "garden"),
        paint: { "fill-color": c.park },
      },
      {
        id: "landuse-park-grass",
        type: "fill",
        source: "base",
        "source-layer": "landuse",
        minzoom: 13,
        filter: kind("park", "botanical_garden", "garden", "grass", "village_green", "recreation_ground"),
        paint: { "fill-pattern": "tex-grass", "fill-opacity": 0.9 },
      },
      {
        id: "landuse-forest",
        type: "fill",
        source: "base",
        "source-layer": "landuse",
        filter: kind("forest", "wood"),
        paint: { "fill-color": c.forest },
      },
      {
        id: "landuse-forest-crowns",
        type: "fill",
        source: "base",
        "source-layer": "landuse",
        minzoom: 11,
        filter: kind("forest", "wood"),
        paint: { "fill-pattern": "tex-forest", "fill-opacity": ["interpolate", ["linear"], ["zoom"], 11, 0.45, 13, 0.95] },
      },
      {
        id: "landuse-green-edge",
        type: "line",
        source: "base",
        "source-layer": "landuse",
        minzoom: 12,
        filter: kind("park", "forest", "wood", "nature_reserve", "botanical_garden"),
        paint: {
          "line-color": ["match", ["get", "kind"], ["forest", "wood"], c.forestInk, c.parkInk],
          "line-width": ["interpolate", ["linear"], ["zoom"], 12, 0.5, 16, 1.4],
          "line-opacity": 0.7,
        },
      },
      {
        id: "landuse-pedestrian",
        type: "fill",
        source: "base",
        "source-layer": "landuse",
        minzoom: 13,
        filter: kind("pedestrian", "plaza"),
        paint: { "fill-color": c.pedestrian, "fill-outline-color": "#CFCAB9" },
      },

      // ——— Вода ———
      {
        id: "water",
        type: "fill",
        source: "base",
        "source-layer": "water",
        filter: ["all", ["==", ["geometry-type"], "Polygon"], ["!=", ["get", "kind"], "fountain"]],
        paint: { "fill-color": c.water },
      },
      {
        id: "water-ripples",
        type: "fill",
        source: "base",
        "source-layer": "water",
        minzoom: 11,
        filter: ["all", ["==", ["geometry-type"], "Polygon"], ["!=", ["get", "kind"], "fountain"]],
        paint: { "fill-pattern": "tex-water", "fill-opacity": ["interpolate", ["linear"], ["zoom"], 11, 0.4, 14, 0.9] },
      },
      {
        id: "water-shore",
        type: "line",
        source: "base",
        "source-layer": "water",
        filter: ["all", ["==", ["geometry-type"], "Polygon"], ["!=", ["get", "kind"], "fountain"]],
        paint: {
          "line-color": c.waterInk,
          "line-width": ["interpolate", ["linear"], ["zoom"], 8, 0.6, 12, 1.3, 16, 2.2],
          "line-opacity": 0.9,
        },
      },
      {
        // внутренняя «волна» вдоль берега, как обводка акварелью
        id: "water-shore-inner",
        type: "line",
        source: "base",
        "source-layer": "water",
        minzoom: 12,
        filter: ["all", ["==", ["geometry-type"], "Polygon"], ["!=", ["get", "kind"], "fountain"]],
        paint: {
          "line-color": "#FFFFFF",
          "line-width": ["interpolate", ["linear"], ["zoom"], 12, 1, 16, 2.4],
          "line-offset": ["interpolate", ["linear"], ["zoom"], 12, 2.2, 16, 5],
          "line-opacity": 0.55,
        },
      },
      {
        id: "waterway",
        type: "line",
        source: "base",
        "source-layer": "water",
        minzoom: 10,
        filter: ["all", ["==", ["geometry-type"], "LineString"], kind("river", "stream", "canal", "ditch", "drain")],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": c.waterInk,
          "line-width": ["match", ["get", "kind"], "river", 1.6, 0.9],
          "line-opacity": 0.75,
        },
      },

      // ——— Рельеф: обрывы высокого берега Белой штрихуются бергштрихами ———
      {
        id: "cliff-hachures",
        type: "line",
        source: "base",
        "source-layer": "earth",
        minzoom: 11,
        filter: kind("cliff"),
        paint: {
          "line-color": "#8B7F6B",
          "line-width": ["interpolate", ["linear"], ["zoom"], 11, 3, 16, 8],
          "line-dasharray": [0.18, 0.5],
          "line-offset": ["interpolate", ["linear"], ["zoom"], 11, 1.5, 16, 4],
          "line-opacity": 0.55,
        },
      },
      {
        id: "cliff-edge",
        type: "line",
        source: "base",
        "source-layer": "earth",
        minzoom: 11,
        filter: kind("cliff"),
        paint: { "line-color": "#7A6E5B", "line-width": 0.8, "line-opacity": 0.6 },
      },

      // ——— Дома ———
      {
        id: "building-shadow",
        type: "fill",
        source: "base",
        "source-layer": "buildings",
        minzoom: 14,
        paint: {
          "fill-color": c.buildingShadow,
          "fill-translate": ["interpolate", ["linear"], ["zoom"], 14, ["literal", [0.6, 0.8]], 18, ["literal", [2.5, 3.5]]],
          "fill-opacity": ["interpolate", ["linear"], ["zoom"], 14, 0, 15, 0.9],
        },
      },
      {
        id: "building",
        type: "fill",
        source: "base",
        "source-layer": "buildings",
        minzoom: 13,
        paint: {
          "fill-color": c.building,
          "fill-opacity": ["interpolate", ["linear"], ["zoom"], 13, 0.4, 14.5, 1],
        },
      },
      {
        id: "building-ink",
        type: "line",
        source: "base",
        "source-layer": "buildings",
        minzoom: 14,
        paint: {
          "line-color": c.buildingInk,
          "line-width": ["interpolate", ["linear"], ["zoom"], 14, 0.35, 18, 1.1],
          "line-opacity": ["interpolate", ["linear"], ["zoom"], 14, 0.3, 15.5, 0.85],
        },
      },

      // ——— Пути и дороги ———
      {
        id: "path",
        type: "line",
        source: "base",
        "source-layer": "roads",
        minzoom: 14,
        filter: kind("path"),
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": c.path,
          "line-width": roadWidth.path,
          "line-dasharray": [1.6, 1.4],
          "line-opacity": 0.85,
        },
      },
      {
        id: "rail",
        type: "line",
        source: "base",
        "source-layer": "roads",
        minzoom: 10,
        filter: ["all", kind("rail"), ["!", detail("tram", "subway", "light_rail")], ["!=", ["get", "service"], "yard"]],
        paint: { "line-color": c.rail, "line-width": ["interpolate", ["linear"], ["zoom"], 10, 0.8, 16, 1.6] },
      },
      {
        id: "rail-ties",
        type: "line",
        source: "base",
        "source-layer": "roads",
        minzoom: 13,
        filter: ["all", kind("rail"), ["!", detail("tram", "subway", "light_rail")], ["!=", ["get", "service"], "yard"]],
        paint: {
          "line-color": c.rail,
          "line-width": ["interpolate", ["linear"], ["zoom"], 13, 4, 17, 9],
          "line-dasharray": [0.15, 1.6],
        },
      },
      ...roads(),
      {
        id: "bridge-rails",
        type: "line",
        source: "base",
        "source-layer": "roads",
        minzoom: 13,
        filter: ["all", ["get", "is_bridge"], kind("highway", "major_road", "minor_road")],
        layout: { "line-cap": "butt" },
        paint: {
          "line-color": ink.graphite,
          "line-width": ["interpolate", ["linear"], ["zoom"], 13, 0.8, 17, 1.6],
          "line-gap-width": derive(roadStops.major, (w) => w + 3),
          "line-opacity": 0.8,
        },
      },

      // ——— Подписи ———
      {
        id: "label-water",
        type: "symbol",
        source: "base",
        "source-layer": "water",
        minzoom: 11,
        filter: ["all", ["==", ["geometry-type"], "LineString"], kind("river"), ["has", "name"]],
        layout: {
          "symbol-placement": "line",
          "symbol-spacing": 420,
          "text-field": ["coalesce", ["get", "name:ru"], ["get", "name"]],
          "text-font": [FONT_HAND],
          "text-size": ["interpolate", ["linear"], ["zoom"], 11, 14, 16, 22],
          "text-letter-spacing": 0.12,
          "text-max-angle": 30,
        },
        paint: { "text-color": c.waterLabel, "text-halo-color": "rgba(181,211,234,0.7)", "text-halo-width": 1.2 },
      },
      {
        id: "label-road",
        type: "symbol",
        source: "base",
        "source-layer": "roads",
        minzoom: 13,
        filter: ["all", ["has", "name"], kind("highway", "major_road", "minor_road", "other")],
        layout: {
          "symbol-placement": "line",
          "symbol-spacing": 320,
          "text-field": ["coalesce", ["get", "name:ru"], ["get", "name"]],
          "text-font": [FONT_HAND],
          "text-size": ["interpolate", ["linear"], ["zoom"], 13, 11, 16, 14.5, 18, 17],
          "text-max-angle": 28,
          "text-padding": 6,
        },
        paint: { "text-color": "#41454C", "text-halo-color": ink.halo, "text-halo-width": 1.6, "text-halo-blur": 0.4 },
      },
      {
        id: "label-park",
        type: "symbol",
        source: "base",
        "source-layer": "pois",
        minzoom: 13,
        filter: ["all", kind("park", "forest", "nature_reserve", "garden"), ["has", "name"]],
        layout: {
          "text-field": ["coalesce", ["get", "name:ru"], ["get", "name"]],
          "text-font": [FONT_HAND],
          "text-size": 13,
          "text-max-width": 8,
          "text-padding": 8,
        },
        paint: { "text-color": "#3E7A3B", "text-halo-color": "rgba(198,226,174,0.85)", "text-halo-width": 1.4 },
      },
      {
        id: "label-district",
        type: "symbol",
        source: "base",
        "source-layer": "places",
        minzoom: 10,
        maxzoom: 15,
        // «Вход "Убежище Советов"» в OSM размечен как place — на карте города он не нужен
        filter: ["all", kind("neighbourhood", "macrohood", "locality"), ["!", ["in", "Убежище", ["coalesce", ["get", "name:ru"], ["get", "name"], ""]]]],
        layout: {
          "text-field": ["coalesce", ["get", "name:ru"], ["get", "name"]],
          "text-font": [FONT_TITLE],
          "text-size": ["interpolate", ["linear"], ["zoom"], 10, ["match", ["get", "kind"], "locality", 30, 18], 14, ["match", ["get", "kind"], "locality", 40, 26]],
          "text-letter-spacing": 0.08,
          "text-max-width": 7,
          "text-padding": 20,
        },
        paint: {
          "text-color": "#585C63",
          "text-opacity": 0.85,
          "text-halo-color": ink.halo,
          "text-halo-width": 2,
        },
      },
    ],
  };
}

export const textureImages: Record<string, string> = {
  "tex-paper": "/map/tex/paper.png",
  "tex-water": "/map/tex/water.png",
  "tex-grass": "/map/tex/grass.png",
  "tex-forest": "/map/tex/forest.png",
  "tex-hatch": "/map/tex/hatch.png",
  "tex-hatch-cross": "/map/tex/hatch-cross.png",
  "tex-sand": "/map/tex/sand.png",
};
