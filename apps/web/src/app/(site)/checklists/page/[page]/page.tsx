import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GAME_CHECKLISTS } from "@/lib/engagement/config";
import { loadChecklistsPageData, renderChecklistsPage } from "../../page-data";
import { CHECKLISTS_DESCRIPTION, buildAlternates } from "@/lib/seo";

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
  const title = pageNumber > 1 ? `${GAME_CHECKLISTS.title} - Page ${pageNumber}` : GAME_CHECKLISTS.title;
  return {
    title,
    description: CHECKLISTS_DESCRIPTION,
    robots: { index: false, follow: true },
    alternates: buildAlternates(pageNumber === 1 ? "/checklists" : `/checklists/page/${pageNumber}`)
  };
}

export default async function ChecklistsPaginatedPage({ params }: PageProps) {
  const { page } = await params;
  const pageNumber = Number(page);
  if (!Number.isSafeInteger(pageNumber) || pageNumber < 1) {
    notFound();
  }

  const { cards, total, totalPages } = await loadChecklistsPageData(pageNumber);
  if (pageNumber > totalPages) {
    notFound();
  }

  return renderChecklistsPage({
    cards,
    total,
    totalPages,
    currentPage: pageNumber,
    showHero: pageNumber === 1
  });
}
