import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { CATALOG_FILTER_HEADER } from "@/lib/catalog-filter-options";
import { MusicChartsPage, buildMusicChartsMetadata } from "../../charts-page";

// Private route. Visitors keep the /catalog/roblox-music-ids/charts URL: the proxy marks monthly
// and yearly requests and catalog-filter-rewrites.json sends them here. The proxy removes the mark
// from every other request, so this path is a 404.
export const dynamic = "force-dynamic";

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

async function requireFilteredRequest() {
  if ((await headers()).get(CATALOG_FILTER_HEADER) !== "1") notFound();
}

export async function generateMetadata(): Promise<Metadata> {
  await requireFilteredRequest();
  return { ...(await buildMusicChartsMetadata()), robots: { index: false, follow: true } };
}

export default async function FilteredMusicChartsPage({ searchParams }: PageProps) {
  await requireFilteredRequest();
  return <MusicChartsPage searchParams={searchParams} />;
}
