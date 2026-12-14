import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TOOLS_DIRECTORY_TITLE, loadToolsPageData, renderToolsPage } from "../../page-data";
import { TOOLS_DESCRIPTION, buildAlternates } from "@/lib/seo";

export const revalidate = 21600;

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
  const title = pageNumber > 1 ? `${TOOLS_DIRECTORY_TITLE} - Page ${pageNumber}` : TOOLS_DIRECTORY_TITLE;
  return {
    title,
    description: TOOLS_DESCRIPTION,
    robots: { index: false, follow: true },
    alternates: buildAlternates(pageNumber === 1 ? "/tools" : `/tools/page/${pageNumber}`)
  };
}

export default async function ToolsPaginatedPage({ params }: PageProps) {
  const { page } = await params;
  const pageNumber = Number(page);
  if (!Number.isSafeInteger(pageNumber) || pageNumber < 1) {
    notFound();
  }

  const { tools, total, totalPages, latestUpdatedAt } = await loadToolsPageData(pageNumber);
  if (pageNumber > totalPages) {
    notFound();
  }

  return renderToolsPage({
    tools,
    total,
    totalPages,
    currentPage: pageNumber,
    showHero: pageNumber === 1,
    latestUpdatedAt
  });
}
