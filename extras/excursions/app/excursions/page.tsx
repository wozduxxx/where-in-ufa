import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ExcursionForm } from "@/components/order/ExcursionForm";
import { MIN_ORDER, rub } from "@content/services";
import { contacts } from "@/lib/contacts";

export const metadata: Metadata = {
  title: "Экскурсии по Уфе",
  description: "Пешие, автомобильные и фотоэкскурсии по местам с рисованной карты. Предварительный расчёт сразу, цену и время подтверждает гид.",
  alternates: { canonical: "/excursions" },
};

export default function ExcursionsPage() {
  return (
    <main className="page">
      <div className="page-inner">
        <Link href="/" className="back-link">← К карте</Link>
        <h1>Экскурсии</h1>
        <p className="lead">
          Выберите формат и места — расчёт появится сразу. Гид ответит на странице заявки: подтвердит цену и время.
          Минимальная заявка — {rub(MIN_ORDER)}.
        </p>
        {contacts.length > 0 && (
          <p>
            Удобнее написать напрямую:{" "}
            {contacts.map((c, i) => (
              <span key={c.href}>
                {i > 0 && ", "}
                <a href={c.href} target="_blank" rel="noopener">{c.label}</a>
              </span>
            ))}
          </p>
        )}
        <Suspense>
          <ExcursionForm />
        </Suspense>
      </div>
    </main>
  );
}
