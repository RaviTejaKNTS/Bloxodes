import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { generateWikiCollectionMetadata, renderWikiCollectionPage } from "../../page";

// Same as the collection page (`../../page.tsx`).
export const revalidate = 21600;

// An empty list makes Next cache each page for `revalidate` seconds the first
// time it's requested. Without it, Next renders the page on every request and
// sends `private, no-store`, so Cloudflare never caches it either.
export async function generateStaticParams() {
  return [];
}

type PageProps = {
  params: Promise<{ slug: string; collection: string; page: string }>;
};

function parsePage(value: string): number | null {
  const page = Number(value);
  if (!Number.isInteger(page) || page < 2) return null;
  return page;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug, collection, page } = await params;
  const currentPage = parsePage(page);
  if (!currentPage) {
    return generateWikiCollectionMetadata({ slug, collection, currentPage: 1 });
  }
  return generateWikiCollectionMetadata({ slug, collection, currentPage });
}

export default async function WikiCollectionPaginatedPage({ params }: PageProps) {
  const { slug, collection, page } = await params;
  const currentPage = parsePage(page);
  if (!currentPage) notFound();
  return renderWikiCollectionPage({ slug, collection, currentPage });
}
