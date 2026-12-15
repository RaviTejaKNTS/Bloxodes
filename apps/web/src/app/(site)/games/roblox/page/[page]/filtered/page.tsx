import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { WIKI_FILTER_HEADER, type WikiSearchParams } from "@/lib/wiki-index-options";
import { loadWikiIndexPageData, renderWikiIndexPage } from "../../../../../wiki/index-page-data";
import { metadata as hubMetadata } from "../../../page";
import { generateMetadata as numberedMetadata } from "../page";

// Private route. Visitors keep the /games/roblox URL: the proxy marks requests that have a real
// filter and roblox-hub-rewrites.json sends them here. The unfiltered pages never read the query,
// so they stay cached. The proxy removes the mark from every other request, so this path is a 404.
export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ page: string }>; searchParams: Promise<WikiSearchParams> };

async function requireFilteredRequest() {
  if ((await headers()).get(WIKI_FILTER_HEADER) !== "1") notFound();
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  await requireFilteredRequest();
  const metadata = (await params).page === "1" ? hubMetadata : await numberedMetadata({ params });
  return { ...metadata, robots: { index: false, follow: true } };
}

export default async function FilteredRobloxGamePage({ params, searchParams }: PageProps) {
  await requireFilteredRequest();
  const data = await loadWikiIndexPageData(Number((await params).page), await searchParams);
  if (data.currentPage > data.totalPages) notFound();
  return renderWikiIndexPage(data, "/games/roblox");
}
