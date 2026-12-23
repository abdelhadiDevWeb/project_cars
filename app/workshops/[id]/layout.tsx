import type { Metadata } from "next";
import { SITE_NAME, SITE_URL, absoluteImage, fetchApi, isObjectId, truncate } from "../../../lib/seo";

type WorkshopResponse = { workshop?: { name?: string; adr?: string; profileImage?: string; locationCity?: string } };

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const url = `${SITE_URL}/workshops/${id}`;
  const data = isObjectId(id) ? await fetchApi<WorkshopResponse>(`/api/workshop/${id}`) : null;
  const w = data?.workshop;
  if (!w?.name) return { title: `Atelier | ${SITE_NAME}`, alternates: { canonical: url } };
  const title = `${w.name} – Atelier agréé | ${SITE_NAME}`;
  const description = truncate(`${w.name}${w.locationCity ? `, ${w.locationCity}` : ""} : prise de rendez-vous et inspection de véhicules sur ${SITE_NAME}.`);
  const image = absoluteImage(w.profileImage);
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { type: "website", url, title, description, siteName: SITE_NAME, images: image ? [{ url: image }] : undefined },
  };
}

export default function WorkshopLayout({ children }: { children: React.ReactNode }) {
  return children;
}
