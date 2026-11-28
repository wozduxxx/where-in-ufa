import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MapApp } from "@/components/MapApp";
import { SeoPlaces } from "@/components/SeoPlaces";
import { artUrl, categories, placeBySlug, places } from "@/lib/content";
import artManifest from "@content/art.json";

const art = artManifest as Record<string, { w: number; h: number }>;

export function generateStaticParams() {
  return places.map((p) => ({ slug: p.slug }));
}

export const dynamicParams = false;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const p = placeBySlug.get(slug);
  if (!p) return {};
  const description = p.text.length > 180 ? p.text.slice(0, 177).replace(/\s+\S*$/, "") + "…" : p.text;
  return {
    title: p.short,
    description,
    alternates: { canonical: `/place/${p.slug}` },
    openGraph: {
      title: p.title,
      description,
      images: art[p.slug] ? [{ url: artUrl(p.slug, 1024), alt: `Рисунок: ${p.title}` }] : undefined,
    },
  };
}

export default async function PlacePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = placeBySlug.get(slug);
  if (!p) notFound();
  const cat = categories.find((c) => c.id === p.category)!;
  const ld = {
    "@context": "https://schema.org",
    "@type": "TouristAttraction",
    name: p.title,
    description: p.text,
    address: { "@type": "PostalAddress", streetAddress: p.address, addressLocality: "Уфа", addressCountry: "RU" },
    geo: { "@type": "GeoCoordinates", latitude: p.coords[1], longitude: p.coords[0] },
    touristType: cat.title,
  };
  return (
    <main>
      <h1 className="visually-hidden">{p.title}</h1>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\u003c") }} />
      <MapApp initialSlug={p.slug} />
      <SeoPlaces />
    </main>
  );
}
