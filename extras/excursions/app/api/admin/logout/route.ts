import { clearOwnerSession, json, sameOrigin } from "@/server/security";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "Запрос пришёл не с сайта" }, 403);
  await clearOwnerSession();
  return json({ ok: true });
}
