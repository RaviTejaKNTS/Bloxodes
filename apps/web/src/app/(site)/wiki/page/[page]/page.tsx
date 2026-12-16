import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { buildAlternates, SITE_URL } from "@/lib/seo";
import {
  loadAllWikiIndexPageData,
  renderWikiDirectoryPage,
  WIKI_DIRECTORY_DESCRIPTION,
  WIKI_DIRECTORY_TITLE
} from "../../index-page-data";

export const revalidate = 21600;

export async function generateStaticParams() {
  return [];
}

type PageProps = { params: Promise<{ page: string }> };

function parsePage(value: string) {
  if (!/^[1-9]\d*$/.test(value)) notFound();
  const page = Number(value);
  if (!Number.isSafeInteger(page)) notFound();
  return page;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const page = parsePage((await params).page);
  const title = `${WIKI_DIRECTORY_TITLE} - Page ${page}`;
  const url = `${SITE_URL}${page === 1 ? "/wiki" : `/wiki/page/${page}`}`;
  return {
    title,
    description: WIKI_DIRECTORY_DESCRIPTION,
    alternates: buildAlternates(url),
    openGraph: {
      type: "website",
      title,
      description: WIKI_DIRECTORY_DESCRIPTION,
      url,
      images: [`${SITE_URL}/Bloxodes.png`]
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: WIKI_DIRECTORY_DESCRIPTION,
      images: [`${SITE_URL}/Bloxodes.png`]
    }
  };
}

export default async function WikiPaginatedPage({ params }: PageProps) {
  const page = parsePage((await params).page);
  // The proxy sends /page/1 to the hub before this runs, as ISR pages must not redirect.
  if (page === 1) permanentRedirect("/wiki");
  const data = await loadAllWikiIndexPageData(page);
  if (page > data.totalPages) notFound();
  return renderWikiDirectoryPage(data);
}
