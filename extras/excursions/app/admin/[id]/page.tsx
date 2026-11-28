import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { isOwner } from "@/server/security";
import { getOrderForOwner, STATUS_LABEL, type Status } from "@/server/orders";
import { rub, serviceById } from "@content/services";
import { placeBySlug } from "@/lib/content";
import { OrderEditor } from "@/components/admin/OrderEditor";
import styles from "@/components/admin/Admin.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Заявка — кабинет гида", robots: { index: false, follow: false } };

const fmt = (d: Date) => d.toLocaleString("ru-RU", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Yekaterinburg" });

export default async function AdminOrder({ params }: { params: Promise<{ id: string }> }) {
  if (!(await isOwner())) redirect("/admin");
  const { id } = await params;
  const data = await getOrderForOwner(id);
  if (!data) notFound();
  const { order: o, photos, events } = data;
  const wishDate = o.wish_date ? new Date(o.wish_date).toLocaleDateString("ru-RU", { day: "numeric", month: "long", weekday: "short" }) : "любой день";
  return (
    <main className="page">
      <div className="page-inner">
        <Link href="/admin" className="back-link">← Все заявки</Link>
        <h1>{o.name}</h1>
        <section className={styles.card}>
          <dl className={styles.dl}>
            <dt>Статус</dt>
            <dd>{STATUS_LABEL[o.status as Status]}</dd>
            <dt>Контакт</dt>
            <dd>{o.contact}</dd>
            <dt>Услуги</dt>
            <dd>{(o.services as string[]).map((s) => serviceById.get(s)?.title ?? s).join(", ")}</dd>
            <dt>Людей</dt>
            <dd>{o.people}</dd>
            <dt>Пожелание</dt>
            <dd>
              {wishDate}, {o.wish_time}
            </dd>
            {(o.route as string[]).length > 0 && (
              <>
                <dt>Маршрут</dt>
                <dd>{(o.route as string[]).map((s) => placeBySlug.get(s)?.short ?? s).join(" → ")}</dd>
              </>
            )}
            {o.comment && (
              <>
                <dt>Комментарий</dt>
                <dd>{o.comment}</dd>
              </>
            )}
            <dt>Расчёт сайта</dt>
            <dd>{rub(o.estimate)}</dd>
            <dt>Отправлена</dt>
            <dd>{fmt(o.created_at)}</dd>
            <dt>Ссылка клиента</dt>
            <dd>
              <Link href={`/zayavka/${o.public_token}`} target="_blank">
                /zayavka/{o.public_token}
              </Link>
            </dd>
          </dl>
          {photos.length > 0 && (
            <div className={styles.photos}>
              {photos.map((p) => (
                <a key={p.id} href={`/api/admin/photos/${p.id}`} target="_blank" rel="noopener">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/admin/photos/${p.id}`} alt="Фото клиента" loading="lazy" />
                </a>
              ))}
            </div>
          )}
        </section>
        <section className={styles.card}>
          <OrderEditor
            id={o.id}
            status={o.status}
            agreedPrice={o.agreed_price}
            agreedAt={o.agreed_at ? new Date(o.agreed_at).toISOString() : null}
            ownerNote={o.owner_note}
            estimate={o.estimate}
          />
        </section>
        <section className={styles.card}>
          <h2 style={{ margin: 0, fontSize: 18 }}>История</h2>
          <ol className={styles.events}>
            {events.map((e, i) => (
              <li key={i}>
                {fmt(e.at)} — {e.actor === "client" ? "клиент отправил заявку" : `гид: ${STATUS_LABEL[(e.data?.status as Status) ?? "new"] ?? "изменения"}`}
              </li>
            ))}
          </ol>
        </section>
      </div>
    </main>
  );
}
