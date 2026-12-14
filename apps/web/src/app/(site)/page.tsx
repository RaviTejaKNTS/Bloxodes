import type { Metadata } from "next";
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL, buildAlternates } from "@/lib/seo";
import { loadHomePageData } from "@/lib/home-page-data";
import {
  HomeCatalog,
  HomeGuides,
  HomeHero,
  HomeNewCodes,
  HomeToolsAndMore,
  HomeWikis
} from "@/components/home/HomeBlocks";
import { HomeRecent } from "@/components/home/HomeRecent";
import { HomeSuggestions } from "@/components/home/HomeSuggestions";
import "@/styles/ads-hubs.css";

export const revalidate = 3600;

const PAGE_TITLE = `${SITE_NAME} | Game wikis, Roblox codes, catalogs, stats & tools`;
const PAGE_DESCRIPTION = SITE_DESCRIPTION;

export const metadata: Metadata = {
  title: PAGE_TITLE,
  description: PAGE_DESCRIPTION,
  alternates: buildAlternates(SITE_URL),
  openGraph: {
    title: PAGE_TITLE,
    description: PAGE_DESCRIPTION,
    url: SITE_URL,
    siteName: SITE_NAME,
    type: "website",
    images: [{ url: `${SITE_URL}/Bloxodes.png`, width: 1200, height: 675, alt: PAGE_TITLE }]
  },
  twitter: {
    card: "summary_large_image",
    title: PAGE_TITLE,
    description: PAGE_DESCRIPTION,
    images: [`${SITE_URL}/Bloxodes.png`]
  }
};

export default async function HomePage() {
  const data = await loadHomePageData();

  const structuredData = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: PAGE_TITLE,
    description: PAGE_DESCRIPTION,
    url: SITE_URL,
    isPartOf: { "@type": "WebSite", name: SITE_NAME, url: SITE_URL },
    hasPart: [
      {
        "@type": "ItemList",
        name: "Featured game wikis on Bloxodes",
        itemListElement: data.featuredWikis.map((wiki, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: wiki.title,
          url: `${SITE_URL}${wiki.href}`
        }))
      }
    ]
  }).replace(/</g, "\\u003c");

  return (
    <div className="space-y-10 md:space-y-12">
      <HomeHero />
      <HomeRecent checklistTotals={data.checklistTotals} />

      {/* Mediavine places full-width in-content ads cleanly between the direct children of #article-body. */}
      <div id="article-body" className="home-stream pt-1">
        <HomeSuggestions groups={data.suggestions} />
        <HomeWikis data={data} />
        <HomeCatalog data={data} />
        <HomeGuides data={data} />
        <HomeNewCodes data={data} />
        <HomeToolsAndMore data={data} />
      </div>

      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structuredData }} />
    </div>
  );
}
