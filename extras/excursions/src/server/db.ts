import "server-only";
import postgres from "postgres";

/**
 * Подключение к PostgreSQL. Схема создаётся при первом обращении (идемпотентно),
 * поэтому отдельный шаг миграции при деплое не нужен.
 */
declare global {
  var __ufaSql: ReturnType<typeof postgres> | undefined;
  var __ufaSchema: Promise<void> | undefined;
}

function connect() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL не задан");
  return postgres(url, { max: 5, idle_timeout: 30, connect_timeout: 10, prepare: true });
}

export const sql = globalThis.__ufaSql ?? (globalThis.__ufaSql = connect());

const SCHEMA = `
create table if not exists orders (
  id uuid primary key default gen_random_uuid(),
  public_token text not null unique,
  idempotency_key text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  status text not null default 'new' check (status in ('new','agreed','declined','done','cancelled')),
  name text not null,
  contact text not null,
  people int not null check (people between 1 and 30),
  wish_date date,
  wish_time text,
  comment text,
  services jsonb not null,
  route jsonb not null default '[]',
  estimate int not null,
  agreed_price int,
  agreed_at timestamptz,
  owner_note text,
  photos_count int not null default 0,
  client_hash text
);
create index if not exists orders_created_idx on orders (created_at desc);
create table if not exists order_photos (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  mime text not null,
  size int not null,
  bytes bytea not null,
  created_at timestamptz not null default now()
);
create index if not exists order_photos_order_idx on order_photos (order_id);
create table if not exists order_events (
  id bigserial primary key,
  order_id uuid not null references orders(id) on delete cascade,
  at timestamptz not null default now(),
  actor text not null,
  kind text not null,
  data jsonb
);
`;

export function ensureSchema() {
  globalThis.__ufaSchema ??= sql
    .unsafe(SCHEMA)
    .then(() => undefined)
    .catch((e) => {
      globalThis.__ufaSchema = undefined; // повторим при следующем запросе
      throw e;
    });
  return globalThis.__ufaSchema;
}
