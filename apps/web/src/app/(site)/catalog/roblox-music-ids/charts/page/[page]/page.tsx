import { finalizeCatalogMetadata } from "@/lib/catalog-metadata";
import type { Metadata } from "next";
import { MusicChartsPage, buildMusicChartsMetadata } from "../../../charts-page";

// Cached weekly chart. The proxy sends the monthly and yearly ranges to ./filtered.
export const revalidate = 21600;

type PageProps = {
  params: Promise<{ page: string }>;
};

export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { page } = await params;
  const pageNumber = Number(page);
  if (!Number.isFinite(pageNumber) || pageNumber < 1) return finalizeCatalogMetadata({});
  return buildMusicChartsMetadata(pageNumber);
}

export default async function RobloxMusicIdsChartsPaginatedPage({ params }: PageProps) {
  const { page } = await params;
  return <MusicChartsPage pageNumber={Number(page)} />;
}
