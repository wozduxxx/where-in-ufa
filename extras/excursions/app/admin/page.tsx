import type { Metadata } from "next";
import Link from "next/link";
import { isOwner } from "@/server/security";
import { listOrders, STATUS_LABEL, type Status } from "@/server/orders";
import { rub, serviceById } from "@content/services";
import { LoginForm } from "@/components/admin/LoginForm";
import { LogoutButton } from "@/components/admin/LogoutButton";
import styles from "@/components/admin/Admin.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Кабинет гида", robots: { index: false, follow: false } };

const fmt = (d: Date) => d.toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Yekaterinburg" });

export default async function AdminPage() {
  if (!(await isOwner())) {
    return (
      <main className="page">
        <div className="page-inner">
          <Link href="/" className="back-link">← К карте</Link>
          <h1>Кабинет гида</h1>
          <p className="lead">Здесь гид видит заявки, фото клиентов и согласует цену и время.</p>
          <LoginForm />
        </div>
      </main>
    );
  }
  let orders: Awaited<ReturnType<typeof listOrders>> = [] as never;
  let dbError = false;
  try {
    orders = await listOrders();
  } catch (e) {
    console.error(e);
    dbError = true;
  }
  return (
    <main className="page">
      <div className="page-inner">
        <div className={styles.bar}>
          <Link href="/" className="back-link">← К карте</Link>
          <LogoutButton />
        </div>
        <h1>Заявки</h1>
        {dbError ? (
          <p className={styles.error}>База данных не отвечает. Проверьте контейнер базы и обновите страницу.</p>
        ) : orders.length === 0 ? (
          <p className={styles.empty}>Заявок пока нет. Как только клиент отправит форму на странице «Экскурсии», она появится здесь.</p>
        ) : (
          <ul className={styles.list}>
            {orders.map((o) => (
              <li key={o.id}>
                <Link href={`/admin/${o.id}`} className={styles.row}>
                  <span className={styles.rowTitle}>
                    {o.name} · {o.people} чел.
                  </span>
                  <span className={styles.badge} data-s={o.status}>
                    {STATUS_LABEL[o.status as Status]}
                  </span>
                  <span className={styles.rowMeta}>
                    {(o.services as string[]).map((s) => serviceById.get(s)?.title ?? s).join(", ")} ·{" "}
                    {o.agreed_price != null ? `согласовано ${rub(o.agreed_price)}` : `оценка ${rub(o.estimate)}`}
                    {o.photos_count ? ` · фото: ${o.photos_count}` : ""} · {fmt(o.created_at)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
