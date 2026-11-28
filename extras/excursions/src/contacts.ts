// Каналы связи показываются, только если владелец задал их в окружении.
// Выдуманных номеров на сайте нет: пустые переменные — значит, связь только через заявку.
export const contacts = [
  process.env.NEXT_PUBLIC_CONTACT_TELEGRAM && {
    label: `Telegram @${process.env.NEXT_PUBLIC_CONTACT_TELEGRAM.replace(/^@/, "")}`,
    href: `https://t.me/${process.env.NEXT_PUBLIC_CONTACT_TELEGRAM.replace(/^@/, "")}`,
  },
  process.env.NEXT_PUBLIC_CONTACT_EMAIL && {
    label: process.env.NEXT_PUBLIC_CONTACT_EMAIL,
    href: `mailto:${process.env.NEXT_PUBLIC_CONTACT_EMAIL}`,
  },
  process.env.NEXT_PUBLIC_CONTACT_PHONE && {
    label: process.env.NEXT_PUBLIC_CONTACT_PHONE,
    href: `tel:${process.env.NEXT_PUBLIC_CONTACT_PHONE.replace(/[^\d+]/g, "")}`,
  },
].filter(Boolean) as { label: string; href: string }[];
