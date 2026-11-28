import data from "@content/places.json";
import artManifest from "@content/art.json";
import type { CategoryId } from "@/map/palette";

export type Place = {
  slug: string;
  category: CategoryId;
  title: string;
  short: string;
  address: string;
  coords: [number, number];
  displayCoords?: [number, number];
  yandexOrg: string;
  text: string;
  audio: string;
};

export type Category = { id: CategoryId; title: string };

export const categories = data.categories as Category[];
export const places = data.places as Place[];
export const placeBySlug = new Map(places.map((p) => [p.slug, p]));

export const city = {
  name: "Уфа",
  brand: "Где в Уфе",
  tagline: "Рисованная карта города и 25 мест, которые стоит увидеть, услышать и попробовать",
  center: [55.985, 54.745] as [number, number],
  // карта не уезжает дальше окрестностей города
  bounds: [
    [55.7, 54.52],
    [56.34, 55.02],
  ] as [[number, number], [number, number]],
  startZoom: 11.6,
  centerZoomForCore: { center: [55.952, 54.728] as [number, number], zoom: 13.2 },
};

/** Иллюстрации, которые уже нарисованы. Остальные места показываются булавкой. */
export function artUrl(slug: string, size: 256 | 512 | 1024 = 512) {
  const v = (artManifest as Record<string, { v?: string }>)[slug]?.v;
  return `/art/${slug}-${size}.webp${v ? `?v=${v}` : ""}`;
}

export function yandexOrgUrl(p: Place) {
  return `https://yandex.ru/maps/org/${p.yandexOrg}/`;
}

export function yandexRouteUrl(p: Place) {
  const [lon, lat] = p.coords;
  return `https://yandex.ru/maps/?rtext=~${lat},${lon}&rtt=auto`;
}
