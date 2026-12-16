import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { CATALOG_FILTER_HEADER } from "@/lib/catalog-filter-options";
import { MusicChartsPage } from "../../../../charts-page";
import { generateMetadata as numberedMetadata } from "../page";

// Private route, like charts/filtered: the proxy marks monthly and yearly requests and
// catalog-filter-rewrites.json sends them here. Opened directly, this path is a 404.
export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ page: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

async function requireFilteredRequest() {
  if ((await headers()).get(CATALOG_FILTER_HEADER) !== "1") notFound();
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  await requireFilteredRequest();
  return { ...(await numberedMetadata({ params })), robots: { index: false, follow: true } };
}

export default async function FilteredMusicChartsPaginatedPage({ params, searchParams }: PageProps) {
  await requireFilteredRequest();
  const { page } = await params;
  return <MusicChartsPage pageNumber={Number(page)} searchParams={searchParams} />;
}
