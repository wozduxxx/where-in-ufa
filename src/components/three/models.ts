// Настройки 3D-моделей мест. Чтобы добавить модель: GLB в public/models, запись сюда — карточка покажет кнопку сама.
// Координаты в осях glTF (Y вверх); якорь реплики берётся из скрипта Blender: (x, z, −y).
export type ModelConfig = {
  url: string;
  title: string;
  poster: string;
  camera: [number, number, number];
  target: [number, number, number];
  minDistance: number;
  maxDistance: number;
  anchor: [number, number, number];
  bubble: string;
  shadowScale: number;
};

export const models: Record<string, ModelConfig> = {
  "lala-tulpan": {
    url: "/models/lala-tulpan.glb",
    title: "мечети «Ляля-Тюльпан»",
    poster: "/art/lala-tulpan-256.webp",
    camera: [9.6, 6.4, 12.4],
    target: [0, 2.7, 0],
    minDistance: 7,
    maxDistance: 20,
    anchor: [1.75, 6.14, 1.35], // верх правого минарета
    bubble: "Минареты по 53 метра — как бутоны тюльпана",
    shadowScale: 14,
  },
  rusdram: {
    url: "/models/rusdram.glb",
    title: "Русского драматического театра",
    poster: "/art/rusdram-256.webp",
    camera: [14.5, 9.5, 18.5],
    target: [0.3, 1.4, 0.4],
    minDistance: 10,
    maxDistance: 30,
    anchor: [5.15, 3.6, 2.75], // правый угол козырька
    bubble: "Огромный синий козырёк видно издалека",
    shadowScale: 16,
  },
  kirkha: {
    url: "/models/kirkha.glb",
    title: "лютеранской кирхи",
    poster: "/art/kirkha-256.webp",
    camera: [11, 7.5, 14.5],
    target: [0, 3.6, 0.6],
    minDistance: 8,
    maxDistance: 24,
    anchor: [0, 8.3, 1.55], // крест на шпиле
    bubble: "Кирху построили в 1910 году",
    shadowScale: 12,
  },
};
