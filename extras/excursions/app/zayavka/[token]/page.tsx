import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPublicOrder } from "@/server/orders";
import { OrderStatus } from "@/components/order/OrderStatus";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Заявка на экскурсию", robots: { index: false, follow: false } };

export default async function OrderPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ new?: string }> }) {
  const [{ token }, sp] = await Promise.all([params, searchParams]);
  let order;
  try {
    order = await getPublicOrder(token);
  } catch {
    return (
      <main className="page">
        <div className="page-inner">
          <h1>Заявка</h1>
          <p className="lead">Сервер сейчас не отвечает. Заявка не потерялась — обновите страницу через минуту.</p>
          <Link href="/">К карте</Link>
        </div>
      </main>
    );
  }
  if (!order) notFound();
  return (
    <main className="page">
      <div className="page-inner">
        <Link href="/" className="back-link">← К карте</Link>
        <h1>Ваша заявка</h1>
        <OrderStatus token={token} initial={order} isNew={sp.new === "1"} />
      </div>
    </main>
  );
}
