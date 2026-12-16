import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import "@/styles/article-content.css";
import { CATALOG_FILTER_HEADER } from "@/lib/catalog-filter-options";
import {
  generateRobloxDictionaryMetadata,
  loadAndRenderRobloxDictionaryPage,
  parseDictionaryFilters,
  type DictionarySearchParams
} from "../page-data";

// Private route. Visitors keep the /catalog/roblox-dictionary URL: the proxy marks requests that
// have a real filter and catalog-filter-rewrites.json sends them here. The proxy removes the mark
// from every other request, so this path is a 404.
export const dynamic = "force-dynamic";

type PageProps = { searchParams: Promise<DictionarySearchParams> };

async function requireFilteredRequest() {
  if ((await headers()).get(CATALOG_FILTER_HEADER) !== "1") notFound();
}

export async function generateMetadata(): Promise<Metadata> {
  await requireFilteredRequest();
  return { ...(await generateRobloxDictionaryMetadata()), robots: { index: false, follow: true } };
}

export default async function FilteredRobloxDictionaryPage({ searchParams }: PageProps) {
  await requireFilteredRequest();
  return loadAndRenderRobloxDictionaryPage(parseDictionaryFilters(await searchParams));
}
