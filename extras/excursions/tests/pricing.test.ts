import { test } from "node:test";
import assert from "node:assert/strict";
import { MIN_ORDER, quote, services } from "../content/services.ts";

const svc = (id: string) => services.find((s) => s.id === id)!;

test("формула: база + за человека × людей + за место × мест", () => {
  const s = svc("route");
  const q = quote({ services: ["route"], people: 3, places: 4 });
  assert.equal(q.lines[0].amount, s.base + s.perPerson * 3 + s.perPlace * 4);
  assert.equal(q.errors.length, 0);
});

test("минимальная сумма заявки поднимает маленький заказ до минимума", () => {
  const walk = svc("walk");
  const subtotal = walk.base + walk.perPerson * 1;
  assert.ok(subtotal < MIN_ORDER, "предусловие: один человек на прогулке дешевле минимума");
  const q = quote({ services: ["walk"], people: 1, places: 0 });
  assert.equal(q.subtotal, subtotal);
  assert.equal(q.total, MIN_ORDER);
  assert.equal(q.minApplied, true);
});

test("смешанный заказ: сумма всех услуг, места считаются только там, где есть ставка за место", () => {
  const q = quote({ services: ["walk", "photo", "car"], people: 4, places: 3 });
  const expected =
    svc("walk").base + svc("walk").perPerson * 4 +
    svc("photo").base + svc("photo").perPerson * 4 +
    svc("car").base + svc("car").perPlace * 3;
  assert.equal(q.lines.length, 3);
  assert.equal(q.subtotal, expected);
  assert.equal(q.total, Math.max(expected, MIN_ORDER));
  assert.equal(q.minApplied, false);
});

test("повтор услуги в списке не удваивает цену", () => {
  const a = quote({ services: ["walk"], people: 5, places: 0 });
  const b = quote({ services: ["walk", "walk"], people: 5, places: 0 });
  assert.equal(a.total, b.total);
});

test("экскурсия по маршруту без мест — ошибка", () => {
  const q = quote({ services: ["route"], people: 2, places: 0 });
  assert.ok(q.errors.some((e) => e.includes("маршрут")));
});

test("лимит людей у услуги", () => {
  const q = quote({ services: ["car"], people: 5, places: 2 });
  assert.ok(q.errors.some((e) => e.includes("не больше 4")));
});

test("без услуг итог 0 и ошибка", () => {
  const q = quote({ services: [], people: 2, places: 0 });
  assert.equal(q.total, 0);
  assert.ok(q.errors.length > 0);
});

test("неизвестная услуга не считается", () => {
  const q = quote({ services: ["hack"], people: 2, places: 0 });
  assert.equal(q.lines.length, 0);
  assert.ok(q.errors.includes("Неизвестная услуга"));
});
