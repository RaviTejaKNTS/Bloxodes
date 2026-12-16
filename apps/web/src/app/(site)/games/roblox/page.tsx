import type { Metadata } from "next";
import { buildAlternates, SITE_NAME, SITE_URL } from "@/lib/seo";
import { WIKI_INDEX_DESCRIPTION, WIKI_INDEX_TITLE } from "../../wiki/index-content";
import { loadWikiIndexPageData, renderWikiIndexPage } from "../../wiki/index-page-data";

export const revalidate = 21600;

export const metadata: Metadata = {
  title: WIKI_INDEX_TITLE,
  description: WIKI_INDEX_DESCRIPTION,
  alternates: buildAlternates(`${SITE_URL}/games/roblox`),
  openGraph: {
    type: "website",
    title: WIKI_INDEX_TITLE,
    description: WIKI_INDEX_DESCRIPTION,
    url: `${SITE_URL}/games/roblox`,
    siteName: SITE_NAME,
    images: [`${SITE_URL}/Bloxodes.png`]
  },
  twitter: {
    card: "summary_large_image",
    title: WIKI_INDEX_TITLE,
    description: WIKI_INDEX_DESCRIPTION,
    images: [`${SITE_URL}/Bloxodes.png`]
  }
};

// Reading the query here turns off caching for this page. Filtered views have
// their own route in page/[page]/filtered.
export default async function RobloxGamePage() {
  return renderWikiIndexPage(await loadWikiIndexPageData(1), "/games/roblox");
}
