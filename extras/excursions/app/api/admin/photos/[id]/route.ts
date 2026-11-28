import { getPhoto } from "@/server/orders";
import { isOwner } from "@/server/security";

export const runtime = "nodejs";

/** Фото из заявок видит только владелец: без входа — 401, кэш запрещён. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isOwner())) return new Response("Нужно войти", { status: 401 });
  const { id } = await params;
  const photo = await getPhoto(id);
  if (!photo) return new Response("Не найдено", { status: 404 });
  return new Response(new Uint8Array(photo.bytes), {
    headers: {
      "Content-Type": photo.mime,
      "Cache-Control": "private, no-store",
      "Content-Disposition": "inline",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; sandbox",
    },
  });
}
