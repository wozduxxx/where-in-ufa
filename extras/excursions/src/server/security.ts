import "server-only";
import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

/* ——— Origin: формы принимаются только со своего сайта ——— */
export function sameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  const allowed = new Set<string>();
  const site = process.env.NEXT_PUBLIC_SITE_URL;
  if (site) allowed.add(new URL(site).origin);
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  const proto = req.headers.get("x-forwarded-proto") ?? (process.env.NODE_ENV === "production" ? "https" : "http");
  if (host) allowed.add(`${proto}://${host}`);
  return allowed.has(origin);
}

export function clientIp(req: Request) {
  return (req.headers.get("x-forwarded-for")?.split(",")[0] ?? req.headers.get("x-real-ip") ?? "local").trim();
}

/** Хеш IP с солью: для ограничения частоты, сам адрес не храним. */
export function ipHash(req: Request) {
  return createHash("sha256").update(`${process.env.SESSION_SECRET ?? "dev"}:${clientIp(req)}`).digest("hex").slice(0, 32);
}

/* ——— Ограничение частоты: окно в памяти процесса (одна копия сервиса) ——— */
const buckets = new Map<string, number[]>();
export function rateLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  const hits = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (hits.length >= limit) {
    buckets.set(key, hits);
    return { ok: false, retryAfter: Math.ceil((windowMs - (now - hits[0])) / 1000) };
  }
  hits.push(now);
  buckets.set(key, hits);
  if (buckets.size > 5000) for (const [k, v] of buckets) if (!v.some((t) => now - t < windowMs)) buckets.delete(k);
  return { ok: true, retryAfter: 0 };
}

/* ——— Токены ——— */
export const newToken = (bytes = 18) => randomBytes(bytes).toString("base64url");

/* ——— Пароль владельца: scrypt-хеш в OWNER_PASSWORD_HASH ——— */
export function hashPassword(password: string) {
  const salt = randomBytes(16);
  const key = scryptSync(password, salt, 32, { N: 16384, r: 8, p: 1 });
  return `scrypt:${salt.toString("base64url")}:${key.toString("base64url")}`;
}

export function verifyPassword(password: string, stored: string | undefined) {
  if (!stored) return false;
  // разделитель «:» — знак доллара в .env раскрывается как переменная
  const [kind, saltB64, keyB64] = stored.split(":");
  if (kind !== "scrypt" || !saltB64 || !keyB64) return false;
  const expected = Buffer.from(keyB64, "base64url");
  const actual = scryptSync(password, Buffer.from(saltB64, "base64url"), expected.length, { N: 16384, r: 8, p: 1 });
  return timingSafeEqual(actual, expected);
}

/* ——— Сессия владельца: подписанная кука, без хранения на сервере ——— */
const COOKIE = "ufa_owner";
const TTL = 60 * 60 * 12; // 12 часов

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) {
    if (process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET должен быть не короче 32 символов");
    return "dev-only-secret-dev-only-secret-dev";
  }
  return s;
}

function sign(payload: string) {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

export async function createOwnerSession() {
  const exp = Math.floor(Date.now() / 1000) + TTL;
  const payload = `owner.${exp}.${newToken(9)}`;
  const jar = await cookies();
  jar.set(COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: TTL,
  });
}

export async function clearOwnerSession() {
  (await cookies()).delete(COOKIE);
}

export async function isOwner() {
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return false;
  const i = raw.lastIndexOf(".");
  const payload = raw.slice(0, i);
  const sig = raw.slice(i + 1);
  const good = sign(payload);
  if (sig.length !== good.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(good))) return false;
  const exp = Number(payload.split(".")[1]);
  return Number.isFinite(exp) && exp > Date.now() / 1000;
}

export function json(data: unknown, init?: number | ResponseInit) {
  const base = typeof init === "number" ? { status: init } : init ?? {};
  return Response.json(data, { ...base, headers: { "Cache-Control": "no-store", ...(base.headers ?? {}) } });
}
