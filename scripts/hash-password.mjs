// Хеш пароля владельца для OWNER_PASSWORD_HASH: node scripts/hash-password.mjs 'пароль'
import { randomBytes, scryptSync } from "node:crypto";

const pw = process.argv[2];
if (!pw || pw.length < 10) {
  console.error("Пароль не короче 10 символов: node scripts/hash-password.mjs 'пароль'");
  process.exit(1);
}
const salt = randomBytes(16);
const key = scryptSync(pw, salt, 32, { N: 16384, r: 8, p: 1 });
console.log(`scrypt:${salt.toString("base64url")}:${key.toString("base64url")}`);
