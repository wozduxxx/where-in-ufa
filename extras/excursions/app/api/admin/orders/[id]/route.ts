import { OrderError, getOrderForOwner, ownerUpdate, updateOrder } from "@/server/orders";
import { isOwner, json, sameOrigin } from "@/server/security";

export const runtime = "nodejs";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isOwner())) return json({ error: "Нужно войти" }, 401);
  const { id } = await params;
  const data = await getOrderForOwner(id);
  return data ? json(data) : json({ error: "Не найдено" }, 404);
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(req)) return json({ error: "Запрос пришёл не с сайта" }, 403);
  if (!(await isOwner())) return json({ error: "Нужно войти" }, 401);
  const { id } = await params;
  const parsed = ownerUpdate.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? "Проверьте поля" }, 422);
  try {
    const ok = await updateOrder(id, parsed.data);
    return ok ? json({ ok: true }) : json({ error: "Не найдено" }, 404);
  } catch (e) {
    if (e instanceof OrderError) return json({ error: e.message }, 422);
    throw e;
  }
}
