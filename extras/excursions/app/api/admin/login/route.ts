import { z } from "zod";
import { createOwnerSession, ipHash, json, rateLimit, sameOrigin, verifyPassword } from "@/server/security";

export const runtime = "nodejs";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "Запрос пришёл не с сайта" }, 403);
  const limit = rateLimit(`login:${ipHash(req)}`, 5, 15 * 60_000);
  if (!limit.ok) return json({ error: `Слишком много попыток. Подождите ${Math.ceil(limit.retryAfter / 60)} мин.` }, 429);
  const body = z.object({ password: z.string().min(1).max(200) }).safeParse(await req.json().catch(() => null));
  if (!body.success) return json({ error: "Введите пароль" }, 422);
  if (!verifyPassword(body.data.password, process.env.OWNER_PASSWORD_HASH)) {
    await new Promise((r) => setTimeout(r, 400));
    return json({ error: "Пароль не подошёл" }, 401);
  }
  await createOwnerSession();
  return json({ ok: true });
}
