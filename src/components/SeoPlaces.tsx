import Link from "next/link";
import { categories, places } from "@/lib/content";

/** Серверный список ссылок на все места: для поисковиков, читалок экрана и работы без JavaScript. */
export function SeoPlaces() {
  return (
    <nav aria-label="Все места на карте" className="visually-hidden">
      {categories.map((c) => (
        <section key={c.id}>
          <h2>{c.title}</h2>
          <ul>
            {places
              .filter((p) => p.category === c.id)
              .map((p) => (
                <li key={p.slug}>
                  <Link href={`/place/${p.slug}`}>{p.title}</Link>, {p.address}
                </li>
              ))}
          </ul>
        </section>
      ))}
    </nav>
  );
}
