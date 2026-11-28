// Публичный адрес сайта: для метаданных, sitemap и проверки Origin у форм.
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
