// Сквозная проверка цепочки заявки на живом сервере.
// Запуск: BASE=http://localhost:3000 OWNER_PASSWORD=... node tests/e2e-orders.mjs
// Данные вымышленные: «Тестовый Клиент», контакт test@example.invalid.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const BASE = process.env.BASE || "http://localhost:3000";
const PASSWORD = process.env.OWNER_PASSWORD;
const origin = new URL(BASE).origin;
const log = (ok, msg) => console.log(`${ok ? "✔" : "✘"} ${msg}`);

// 1×1 PNG
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

function orderForm(data, photos = []) {
  const fd = new FormData();
  fd.set("data", JSON.stringify(data));
  for (const p of photos) fd.append("photos", new Blob([p.bytes], { type: p.type }), p.name);
  return fd;
}

const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
const base = {
  idempotencyKey: randomUUID(),
  name: "Тестовый Клиент",
  contact: "test@example.invalid",
  people: 3,
  wishDate: tomorrow,
  wishTime: "день",
  comment: "Проверочная заявка",
  services: ["route", "photo"],
  route: ["opera", "lala-tulpan", "friendship"],
  consent: true,
};

let failures = 0;
async function step(name, fn) {
  try {
    await fn();
    log(true, name);
  } catch (e) {
    failures++;
    log(false, `${name}: ${e.message}`);
  }
}

let token;
let cookie;
let orderId;
let photoId;

await step("чужой Origin отклоняется (403)", async () => {
  const r = await fetch(`${BASE}/api/orders`, { method: "POST", headers: { Origin: "https://evil.example" }, body: orderForm(base) });
  assert.equal(r.status, 403);
});

await step("неверные данные отклоняются с понятной ошибкой (422)", async () => {
  const r = await fetch(`${BASE}/api/orders`, { method: "POST", headers: { Origin: origin }, body: orderForm({ ...base, idempotencyKey: randomUUID(), contact: "1" }) });
  assert.equal(r.status, 422);
  const j = await r.json();
  assert.ok(j.error.length > 3);
});

await step("файл не-картинка отклоняется", async () => {
  const r = await fetch(`${BASE}/api/orders`, {
    method: "POST",
    headers: { Origin: origin },
    body: orderForm({ ...base, idempotencyKey: randomUUID() }, [{ bytes: Buffer.from("<script>alert(1)</script>"), type: "image/png", name: "x.png" }]),
  });
  assert.equal(r.status, 422);
});

await step("смешанная заявка с фото создаётся (201)", async () => {
  const r = await fetch(`${BASE}/api/orders`, { method: "POST", headers: { Origin: origin }, body: orderForm(base, [{ bytes: PNG, type: "image/png", name: "ref.png" }]) });
  assert.equal(r.status, 201, await r.clone().text());
  const j = await r.json();
  assert.ok(j.token);
  token = j.token;
});

await step("повтор с тем же ключом не создаёт дубль (200, тот же токен)", async () => {
  const r = await fetch(`${BASE}/api/orders`, { method: "POST", headers: { Origin: origin }, body: orderForm(base, [{ bytes: PNG, type: "image/png", name: "ref.png" }]) });
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.equal(j.token, token);
});

await step("одновременные повторы тоже без дублей", async () => {
  const key = randomUUID();
  const rs = await Promise.all([1, 2, 3].map(() => fetch(`${BASE}/api/orders`, { method: "POST", headers: { Origin: origin }, body: orderForm({ ...base, idempotencyKey: key, services: ["walk"], route: [] }) })));
  const out = await Promise.all(rs.map((r) => r.json().then((j) => ({ status: r.status, token: j.token, error: j.error }))));
  assert.ok(out.every((o) => o.token), "все ответы с токеном: " + JSON.stringify(out));
  assert.equal(new Set(out.map((o) => o.token)).size, 1);
  assert.equal(out.filter((o) => o.status === 201).length, 1, "создана ровно одна");
});

await step("клиент видит статус «получена» и сервер пересчитал цену сам", async () => {
  const r = await fetch(`${BASE}/api/orders/${token}`);
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.equal(j.status, "new");
  assert.equal(j.photosCount, 1);
  // route: 2500 + 500×3 + 350×3 = 5050; photo: 4000 + 500×3 = 5500 → 10550
  assert.equal(j.estimate, 10550);
  assert.equal(j.contact, undefined, "контакт не должен уходить на публичную страницу");
});

await step("несуществующая заявка — 404", async () => {
  const r = await fetch(`${BASE}/api/orders/AAAAAAAAAAAAAAAAAAAAAAAA`);
  assert.equal(r.status, 404);
});

await step("кабинет закрыт без входа", async () => {
  const r = await fetch(`${BASE}/api/admin/orders/00000000-0000-0000-0000-000000000000`);
  assert.equal(r.status, 401);
});

await step("неверный пароль не пускает", async () => {
  const r = await fetch(`${BASE}/api/admin/login`, { method: "POST", headers: { Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify({ password: "wrong-password" }) });
  assert.equal(r.status, 401);
});

if (!PASSWORD) {
  console.log("OWNER_PASSWORD не задан — шаги кабинета пропущены");
} else {
  await step("гид входит", async () => {
    const r = await fetch(`${BASE}/api/admin/login`, { method: "POST", headers: { Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify({ password: PASSWORD }) });
    assert.equal(r.status, 200);
    cookie = r.headers.get("set-cookie").split(";")[0];
    assert.match(r.headers.get("set-cookie"), /HttpOnly/i);
  });

  await step("гид открывает заявку и видит контакт и фото", async () => {
    const page = await fetch(`${BASE}/admin`, { headers: { Cookie: cookie } }).then((r) => r.text());
    const m = page.match(/\/admin\/([0-9a-f-]{36})/);
    assert.ok(m, "заявка есть в списке");
    // ищем именно нашу по токену
    for (const id of [...page.matchAll(/\/admin\/([0-9a-f-]{36})/g)].map((x) => x[1])) {
      const j = await fetch(`${BASE}/api/admin/orders/${id}`, { headers: { Cookie: cookie } }).then((r) => r.json());
      if (j.order?.public_token === token) {
        orderId = id;
        assert.equal(j.order.contact, "test@example.invalid");
        assert.equal(j.photos.length, 1);
        photoId = j.photos[0].id;
        break;
      }
    }
    assert.ok(orderId, "наша заявка найдена");
  });

  await step("фото доступно гиду и закрыто для остальных", async () => {
    const own = await fetch(`${BASE}/api/admin/photos/${photoId}`, { headers: { Cookie: cookie } });
    assert.equal(own.status, 200);
    assert.equal(own.headers.get("content-type"), "image/png");
    const anon = await fetch(`${BASE}/api/admin/photos/${photoId}`);
    assert.equal(anon.status, 401);
  });

  await step("согласование без цены и времени не проходит", async () => {
    const r = await fetch(`${BASE}/api/admin/orders/${orderId}`, { method: "PATCH", headers: { Origin: origin, Cookie: cookie, "Content-Type": "application/json" }, body: JSON.stringify({ status: "agreed", agreedPrice: null, agreedAt: null }) });
    assert.equal(r.status, 422);
  });

  const when = new Date(Date.now() + 2 * 86400000);
  when.setUTCHours(6, 0, 0, 0); // 11:00 по Уфе
  await step("гид согласует цену и время", async () => {
    const r = await fetch(`${BASE}/api/admin/orders/${orderId}`, {
      method: "PATCH",
      headers: { Origin: origin, Cookie: cookie, "Content-Type": "application/json" },
      body: JSON.stringify({ status: "agreed", agreedPrice: 9800, agreedAt: when.toISOString(), ownerNote: "Встречаемся у входа в театр оперы и балета" }),
    });
    assert.equal(r.status, 200, await r.clone().text());
  });

  await step("клиент видит обновление: цена, время и сообщение", async () => {
    const j = await fetch(`${BASE}/api/orders/${token}`).then((r) => r.json());
    assert.equal(j.status, "agreed");
    assert.equal(j.agreedPrice, 9800);
    assert.equal(new Date(j.agreedAt).toISOString(), when.toISOString());
    assert.match(j.ownerNote, /театр оперы/);
  });

  await step("изменение статуса с чужого Origin отклоняется", async () => {
    const r = await fetch(`${BASE}/api/admin/orders/${orderId}`, { method: "PATCH", headers: { Origin: "https://evil.example", Cookie: cookie, "Content-Type": "application/json" }, body: JSON.stringify({ status: "declined" }) });
    assert.equal(r.status, 403);
  });
}

await step("закрытые страницы не индексируются и не кэшируются", async () => {
  const r = await fetch(`${BASE}/zayavka/${token}`);
  assert.equal(r.status, 200);
  assert.match(r.headers.get("cache-control") ?? "", /no-store/);
  assert.match(r.headers.get("x-robots-tag") ?? "", /noindex/);
});

console.log(failures ? `\n${failures} проверок не прошли` : "\nВсе проверки прошли");
process.exit(failures ? 1 : 0);
