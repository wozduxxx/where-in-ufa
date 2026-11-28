// Палитра карты и интерфейса. Цвета категорий взяты из самих иллюстраций:
// бирюза филармонии, кобальт русдрама, кирпич оперы, красный «Ляля-Тюльпан».
export const ink = {
  graphite: "#2F3237",
  graphiteSoft: "#62666D",
  pencil: "#8C8F94",
  paper: "#EEEFE9",
  paperLight: "#F7F7F3",
  halo: "#F3F3EE",
} as const;

export const map = {
  water: "#B5D3EA",
  waterInk: "#4A7CAB",
  waterLabel: "#3B6992",
  park: "#C6E2AE",
  parkInk: "#78AD62",
  forest: "#B0D49B",
  forestInk: "#5C9853",
  grass: "#D3E8C1",
  cemetery: "#DDE4D2",
  industrial: "#E5E2DA",
  pedestrian: "#F5F2E8",
  sand: "#EFE3C4",
  building: "#F9F8F3",
  buildingInk: "#8E9095",
  buildingShadow: "#D6D6CF",
  roadCasing: "#4B4F56",
  highway: "#F7D98B",
  major: "#FFFDF6",
  minor: "#FFFFFF",
  path: "#9A8F7E",
  rail: "#5B5F66",
} as const;

export type CategoryId = "listen" | "see" | "learn" | "feel" | "walk" | "taste" | "discover";

export const categoryColor: Record<CategoryId, string> = {
  listen: "#1E9E91", // бирюза филармонии
  see: "#3456B5", // кобальт русдрама
  learn: "#B97A12", // охра, старые музейные рамы
  feel: "#D2433B", // красный тюльпан
  walk: "#3F8E43", // зелень парков
  taste: "#DD6F28", // мёд и печёная корочка
  discover: "#8457BE", // сирень арт-кварталов
};
