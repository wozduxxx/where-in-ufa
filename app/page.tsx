import { MapApp } from "@/components/MapApp";
import { SeoPlaces } from "@/components/SeoPlaces";

export default function Home() {
  return (
    <main>
      <h1 className="visually-hidden">Где в Уфе — рисованная карта Уфы</h1>
      <MapApp />
      <SeoPlaces />
    </main>
  );
}
