import type { Metadata } from "next";
import { loadAllWikiIndexPageData, renderWikiDirectoryPage, wikiDirectoryMetadata } from "./index-page-data";

export const revalidate = 21600;

export const metadata: Metadata = wikiDirectoryMetadata;

export default async function WikiIndexPage() {
  const data = await loadAllWikiIndexPageData(1);
  return renderWikiDirectoryPage(data);
}
