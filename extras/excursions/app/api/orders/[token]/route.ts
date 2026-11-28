import { getPublicOrder } from "@/server/orders";
import { ipHash, json, rateLimit } from "@/server/security";

export const runtime = "nodejs";

export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!rateLimit(`status:${ipHash(req)}`, 120, 60_000).ok) return json({ error: "Слишком часто" }, 429);
  try {
    const order = await getPublicOrder(token);
    if (!order) return json({ error: "Заявка не найдена" }, 404);
    return json(order);
  } catch (e) {
    console.error("status failed", e);
    return json({ error: "Сервер недоступен" }, 503);
  }
}
