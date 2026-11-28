import "server-only";
import { z } from "zod";
import { MAX_PEOPLE, MAX_PHOTO_BYTES, MAX_PHOTOS, quote, serviceById } from "@content/services";
import { placeBySlug } from "@/lib/content";
import { ensureSchema, sql } from "./db";
import { newToken } from "./security";

export const STATUS_LABEL = {
  new: "Заявка получена",
  agreed: "Цена и время согласованы",
  declined: "Не получится провести",
  done: "Экскурсия состоялась",
  cancelled: "Заявка отменена",
} as const;
export type Status = keyof typeof STATUS_LABEL;

const trimmed = (max: number) => z.string().trim().max(max);

export const orderInput = z.object({
  idempotencyKey: z.string().uuid(),
  name: trimmed(80).min(2, "Как к вам обращаться?"),
  contact: trimmed(120).min(5, "Телефон, Telegram или почта, чтобы гид мог ответить"),
  people: z.coerce.number().int().min(1).max(MAX_PEOPLE),
  wishDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  wishTime: z.enum(["утро", "день", "вечер", "любое"]).default("любое"),
  comment: trimmed(1000).optional().default(""),
  services: z.array(z.string()).min(1, "Выберите хотя бы одну услугу").max(4),
  route: z.array(z.string()).max(12).default([]),
  consent: z.literal(true, { message: "Нужно согласие на обработку данных" }),
});
export type OrderInput = z.infer<typeof orderInput>;

const IMAGE_SIGS: { mime: string; test: (b: Uint8Array) => boolean }[] = [
  { mime: "image/jpeg", test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { mime: "image/png", test: (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 },
  {
    mime: "image/webp",
    test: (b) => b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50,
  },
];

export type Photo = { mime: string; bytes: Buffer };

/** Фото проверяются по содержимому, а не по расширению. */
export async function readPhotos(files: File[]): Promise<{ photos: Photo[]; error?: string }> {
  if (files.length > MAX_PHOTOS) return { photos: [], error: `Не больше ${MAX_PHOTOS} фото` };
  const photos: Photo[] = [];
  for (const f of files) {
    if (f.size > MAX_PHOTO_BYTES) return { photos: [], error: "Фото больше 6 МБ — уменьшите его и прикрепите снова" };
    const bytes = Buffer.from(await f.arrayBuffer());
    const sig = IMAGE_SIGS.find((s) => s.test(bytes));
    if (!sig) return { photos: [], error: "Можно прикрепить только JPEG, PNG или WebP" };
    photos.push({ mime: sig.mime, bytes });
  }
  return { photos };
}

export function checkOrder(input: OrderInput) {
  const route = input.route.filter((s) => placeBySlug.has(s));
  const q = quote({ services: input.services, people: input.people, places: route.length });
  if (input.services.some((s) => !serviceById.has(s))) q.errors.push("Неизвестная услуга");
  if (input.wishDate) {
    const d = new Date(input.wishDate + "T12:00:00Z");
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    if (Number.isNaN(d.getTime()) || d < today) q.errors.push("Дата уже прошла — выберите сегодня или позже");
    const max = new Date(today);
    max.setUTCFullYear(max.getUTCFullYear() + 1);
    if (d > max) q.errors.push("Заявки принимаются не дальше чем на год вперёд");
  }
  return { route, quote: q };
}

export async function findByKey(key: string) {
  await ensureSchema();
  const rows = await sql<{ public_token: string }[]>`select public_token from orders where idempotency_key = ${key}`;
  return rows[0]?.public_token ?? null;
}

export type CreateResult = { token: string; created: boolean };

/** Создаёт заявку. Повтор с тем же ключом возвращает уже созданную заявку — дубля не будет. */
export async function createOrder(input: OrderInput, photos: Photo[], clientHash: string): Promise<CreateResult> {
  await ensureSchema();
  const { route, quote: q } = checkOrder(input);
  if (q.errors.length) throw new OrderError(q.errors[0]);

  const existing = await sql<{ public_token: string }[]>`select public_token from orders where idempotency_key = ${input.idempotencyKey}`;
  if (existing.length) return { token: existing[0].public_token, created: false };

  const token = newToken();
  try {
    await sql.begin(async (tx) => {
      const [row] = await tx<{ id: string }[]>`
        insert into orders (public_token, idempotency_key, name, contact, people, wish_date, wish_time, comment, services, route, estimate, photos_count, client_hash)
        values (${token}, ${input.idempotencyKey}, ${input.name}, ${input.contact}, ${input.people}, ${input.wishDate ?? null},
                ${input.wishTime}, ${input.comment || null}, ${tx.json(input.services)}, ${tx.json(route)}, ${q.total}, ${photos.length}, ${clientHash})
        returning id`;
      for (const p of photos) {
        await tx`insert into order_photos (order_id, mime, size, bytes) values (${row.id}, ${p.mime}, ${p.bytes.length}, ${p.bytes})`;
      }
      await tx`insert into order_events (order_id, actor, kind, data) values (${row.id}, 'client', 'created', ${tx.json({ estimate: q.total })})`;
    });
    return { token, created: true };
  } catch (e) {
    // два одинаковых запроса пришли одновременно: второй упирается в уникальный ключ
    if (e instanceof Error && "code" in e && (e as { code: string }).code === "23505") {
      const again = await sql<{ public_token: string }[]>`select public_token from orders where idempotency_key = ${input.idempotencyKey}`;
      if (again.length) return { token: again[0].public_token, created: false };
    }
    throw e;
  }
}

export class OrderError extends Error {}

export type PublicOrder = {
  status: Status;
  statusLabel: string;
  createdAt: string;
  updatedAt: string;
  name: string;
  people: number;
  wishDate: string | null;
  wishTime: string | null;
  services: string[];
  route: string[];
  estimate: number;
  agreedPrice: number | null;
  agreedAt: string | null;
  ownerNote: string | null;
  photosCount: number;
};

export async function getPublicOrder(token: string): Promise<PublicOrder | null> {
  if (!/^[A-Za-z0-9_-]{16,40}$/.test(token)) return null;
  await ensureSchema();
  const rows = await sql`
    select status, created_at, updated_at, name, people, wish_date, wish_time, services, route, estimate, agreed_price, agreed_at, owner_note, photos_count
    from orders where public_token = ${token}`;
  if (!rows.length) return null;
  const r = rows[0];
  return {
    status: r.status,
    statusLabel: STATUS_LABEL[r.status as Status],
    createdAt: r.created_at.toISOString(),
    updatedAt: r.updated_at.toISOString(),
    name: r.name,
    people: r.people,
    wishDate: r.wish_date ? toDateString(r.wish_date) : null,
    wishTime: r.wish_time,
    services: r.services,
    route: r.route,
    estimate: r.estimate,
    agreedPrice: r.agreed_price,
    agreedAt: r.agreed_at ? r.agreed_at.toISOString() : null,
    ownerNote: r.owner_note,
    photosCount: r.photos_count,
  };
}

function toDateString(d: Date | string) {
  if (typeof d === "string") return d.slice(0, 10);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/* ——— Кабинет владельца ——— */

export async function listOrders() {
  await ensureSchema();
  return sql`
    select id, status, created_at, name, contact, people, wish_date, wish_time, services, estimate, agreed_price, agreed_at, photos_count
    from orders order by created_at desc limit 200`;
}

export async function getOrderForOwner(id: string) {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  await ensureSchema();
  const rows = await sql`select * from orders where id = ${id}`;
  if (!rows.length) return null;
  const photos = await sql`select id, mime, size from order_photos where order_id = ${id} order by created_at`;
  const events = await sql`select at, actor, kind, data from order_events where order_id = ${id} order by at`;
  return { order: rows[0], photos, events };
}

export const ownerUpdate = z.object({
  status: z.enum(["new", "agreed", "declined", "done", "cancelled"]),
  agreedPrice: z.coerce.number().int().min(0).max(1_000_000).nullable().optional(),
  agreedAt: z.string().datetime({ offset: true }).nullable().optional(),
  ownerNote: z.string().trim().max(1000).nullable().optional(),
});

export async function updateOrder(id: string, patch: z.infer<typeof ownerUpdate>) {
  await ensureSchema();
  if (patch.status === "agreed" && (patch.agreedPrice == null || !patch.agreedAt)) {
    throw new OrderError("Чтобы согласовать, укажите цену и время экскурсии");
  }
  const rows = await sql`
    update orders set
      status = ${patch.status},
      agreed_price = ${patch.agreedPrice ?? null},
      agreed_at = ${patch.agreedAt ?? null},
      owner_note = ${patch.ownerNote ?? null},
      updated_at = now()
    where id = ${id}
    returning id`;
  if (!rows.length) return false;
  await sql`insert into order_events (order_id, actor, kind, data) values (${id}, 'owner', 'updated', ${sql.json(patch as never)})`;
  return true;
}

export async function getPhoto(id: string) {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  await ensureSchema();
  const rows = await sql<{ mime: string; bytes: Buffer }[]>`select mime, bytes from order_photos where id = ${id}`;
  return rows[0] ?? null;
}
