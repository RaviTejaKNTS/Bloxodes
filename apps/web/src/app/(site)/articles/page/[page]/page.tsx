import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { loadArticlesPageData, renderArticlesPage } from "../../page-data";
import { ARTICLES_DESCRIPTION, buildAlternates } from "@/lib/seo";
import { buildPageParams } from "@/lib/static-params";

export const revalidate = 86400;
const MAX_STATIC_PAGES = 15;

type PageProps = {
  params: Promise<{ page: string }>;
};

export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { page } = await params;
  const pageNumber = Number(page);
  if (!Number.isSafeInteger(pageNumber) || pageNumber < 1) return {};
  const title =
    pageNumber > 1
      ? `Game Guides, Patch Notes & Walkthroughs - Page ${pageNumber}`
      : "Game Guides, Patch Notes & Walkthroughs";
  return {
    title,
    description: ARTICLES_DESCRIPTION,
    robots: { index: false, follow: true },
    alternates: buildAlternates(pageNumber === 1 ? "/articles" : `/articles/page/${pageNumber}`)
  };
}

export default async function ArticlesPaginatedPage({ params }: PageProps) {
  const { page } = await params;
  const pageNumber = Number(page);
  if (!Number.isSafeInteger(pageNumber) || pageNumber < 1) {
    notFound();
  }

  const { articles, total, totalPages } = await loadArticlesPageData(pageNumber);
  if (pageNumber > totalPages) {
    notFound();
  }

  return renderArticlesPage({
    articles,
    totalArticles: total,
    totalPages,
    currentPage: pageNumber,
    showHero: pageNumber === 1
  });
}
