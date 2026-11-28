/**
 * Услуги и цены. Это ДЕМО-значения: владелец задаёт свои цены здесь, код считать не надо.
 * Формула для каждой выбранной услуги:  база + за человека × людей + за место × мест маршрута.
 * Итог заявки — сумма услуг, но не меньше MIN_ORDER. Окончательную цену согласует владелец.
 */
export type Service = {
  id: string;
  title: string;
  description: string;
  duration: string;
  base: number; // ₽ за выезд
  perPerson: number; // ₽ за каждого участника
  perPlace: number; // ₽ за каждое место маршрута
  needsRoute?: boolean; // без мест в маршруте услуга не имеет смысла
  maxPeople: number;
};

export const MIN_ORDER = 3000;
export const MAX_PEOPLE = 30;
export const MAX_PHOTOS = 3;
export const MAX_PHOTO_BYTES = 6 * 1024 * 1024;

export const services: Service[] = [
  {
    id: "walk",
    title: "Пешая прогулка по центру",
    description: "Гид ведёт по старой Уфе: Театральный сквер, Арт-КВАДРАТ, Ленина, Советская площадь. Около 4 км по ровным улицам.",
    duration: "2 часа",
    base: 1500,
    perPerson: 700,
    perPlace: 0,
    maxPeople: 20,
  },
  {
    id: "route",
    title: "Экскурсия по вашему маршруту",
    description: "Гид проведёт по местам, которые вы собрали на карте, и расскажет больше, чем в карточках. Время зависит от маршрута.",
    duration: "от 2 часов",
    base: 2500,
    perPerson: 500,
    perPlace: 350,
    needsRoute: true,
    maxPeople: 15,
  },
  {
    id: "car",
    title: "Автомобильная экскурсия",
    description: "Для мест, далёких друг от друга: Монумент Дружбы, «Ляля-Тюльпан», Парк Победы, Кашкадан. Машина до 4 человек вместе с гидом.",
    duration: "3 часа",
    base: 6500,
    perPerson: 0,
    perPlace: 300,
    maxPeople: 4,
  },
  {
    id: "photo",
    title: "Фотопрогулка",
    description: "Фотограф снимает вас на фоне города; можно приложить фото-референсы кадров, которые хочется получить. 30+ обработанных снимков.",
    duration: "1,5 часа",
    base: 4000,
    perPerson: 500,
    perPlace: 0,
    maxPeople: 6,
  },
];

export const serviceById = new Map(services.map((s) => [s.id, s]));

export type QuoteInput = { services: string[]; people: number; places: number };
export type QuoteLine = { id: string; title: string; amount: number; parts: string };
export type Quote = { lines: QuoteLine[]; subtotal: number; total: number; minApplied: boolean; errors: string[] };

const rub = (n: number) => `${n.toLocaleString("ru-RU")} ₽`;

/** Предварительный расчёт. Используется и в браузере, и на сервере — сервер не верит цене клиента. */
export function quote({ services: ids, people, places }: QuoteInput): Quote {
  const errors: string[] = [];
  const lines: QuoteLine[] = [];
  const uniq = [...new Set(ids)];
  if (uniq.length === 0) errors.push("Выберите хотя бы одну услугу");
  if (!Number.isInteger(people) || people < 1) errors.push("Укажите, сколько будет человек");
  if (people > MAX_PEOPLE) errors.push(`Не больше ${MAX_PEOPLE} человек в одной заявке`);
  for (const id of uniq) {
    const s = serviceById.get(id);
    if (!s) {
      errors.push("Неизвестная услуга");
      continue;
    }
    if (s.needsRoute && places < 1) errors.push(`«${s.title}»: добавьте в маршрут хотя бы одно место`);
    if (people > s.maxPeople) errors.push(`«${s.title}»: не больше ${s.maxPeople} человек`);
    const p = Math.max(0, people);
    const k = s.perPlace ? Math.max(0, places) : 0;
    const amount = s.base + s.perPerson * p + s.perPlace * k;
    const parts = [
      rub(s.base),
      s.perPerson ? `${rub(s.perPerson)} × ${p} чел.` : "",
      s.perPlace && k ? `${rub(s.perPlace)} × ${k} мест` : "",
    ]
      .filter(Boolean)
      .join(" + ");
    lines.push({ id: s.id, title: s.title, amount, parts });
  }
  const subtotal = lines.reduce((a, l) => a + l.amount, 0);
  const total = lines.length ? Math.max(subtotal, MIN_ORDER) : 0;
  return { lines, subtotal, total, minApplied: lines.length > 0 && subtotal < MIN_ORDER, errors };
}

export { rub };
