import { createOrder, findByKey, OrderError, orderInput, readPhotos } from "@/server/orders";
import { ipHash, json, rateLimit, sameOrigin } from "@/server/security";

export const runtime = "nodejs";

/** Новая заявка. Принимает multipart: поле data (JSON) и до трёх фото в поле photos. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "Запрос пришёл не с сайта" }, 403);
  const who = ipHash(req);
  // грубый щит от потока запросов; повторы одной заявки сюда тоже входят, но с запасом
  if (!rateLimit(`order-burst:${who}`, 40, 10 * 60_000).ok) return json({ error: "Слишком много запросов. Подождите несколько минут." }, 429);
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > 20 * 1024 * 1024) return json({ error: "Слишком большой запрос: уменьшите фото" }, 413);

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return json({ error: "Не удалось прочитать заявку" }, 400);
  }
  let data: unknown;
  try {
    data = JSON.parse(String(form.get("data") ?? ""));
  } catch {
    return json({ error: "Не удалось прочитать заявку" }, 400);
  }
  const parsed = orderInput.safeParse(data);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return json({ error: first?.message ?? "Проверьте поля формы", field: first?.path.join(".") }, 422);
  }
  // повтор уже принятой заявки (обрыв связи, двойное нажатие) — отдаём её, лимит не тратим
  try {
    const existing = await findByKey(parsed.data.idempotencyKey);
    if (existing) return json({ token: existing, created: false }, 200);
  } catch (e) {
    console.error("order lookup failed", e);
    return json({ error: "Сервер не смог сохранить заявку. Она осталась в форме — отправьте ещё раз." }, 503);
  }
  const limit = rateLimit(`order:${who}`, 6, 10 * 60_000);
  if (!limit.ok) {
    return json(
      { error: `Слишком много новых заявок подряд. Попробуйте через ${Math.ceil(limit.retryAfter / 60)} мин.` },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    );
  }

  const files = form.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0);
  const { photos, error } = await readPhotos(files);
  if (error) return json({ error, field: "photos" }, 422);

  try {
    const res = await createOrder(parsed.data, photos, who);
    return json({ token: res.token, created: res.created }, res.created ? 201 : 200);
  } catch (e) {
    if (e instanceof OrderError) return json({ error: e.message }, 422);
    console.error("order create failed", e);
    return json({ error: "Сервер не смог сохранить заявку. Она осталась в форме — отправьте ещё раз." }, 503);
  }
}
