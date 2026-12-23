import type { Metadata } from "next";
import { SITE_NAME, SITE_URL, absoluteImage, fetchApi, isObjectId, truncate } from "../../../lib/seo";

type CarResponse = {
  car?: {
    brand?: string;
    model?: string;
    year?: number;
    price?: number;
    description?: string;
    images?: string[];
    locationWilaya?: string;
  };
};

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const url = `${SITE_URL}/cars/${id}`;
  const data = isObjectId(id) ? await fetchApi<CarResponse>(`/api/car/${id}`) : null;
  const car = data?.car;
  if (!car) {
    return { title: `Véhicule | ${SITE_NAME}`, alternates: { canonical: url } };
  }
  const name = [car.brand, car.model, car.year].filter(Boolean).join(" ");
  const price = typeof car.price === "number" ? `${car.price.toLocaleString("fr-DZ")} DA` : "";
  const title = `${name}${price ? ` – ${price}` : ""} | ${SITE_NAME}`;
  const description = truncate(
    car.description || `${name} à vendre${car.locationWilaya ? ` à ${car.locationWilaya}` : ""} sur ${SITE_NAME}.`,
  );
  const image = absoluteImage(car.images?.[0]);
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { type: "website", url, title, description, siteName: SITE_NAME, images: image ? [{ url: image }] : undefined },
    twitter: { card: image ? "summary_large_image" : "summary", title, description, images: image ? [image] : undefined },
  };
}

export default function CarLayout({ children }: { children: React.ReactNode }) {
  return children;
}
