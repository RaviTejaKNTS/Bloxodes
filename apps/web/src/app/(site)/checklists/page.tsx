import { GAME_CHECKLISTS } from "@/lib/engagement/config";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SITE_NAME, SITE_URL, buildAlternates } from "@/lib/seo";
import { loadChecklistsPageData, renderChecklistsPage } from "./page-data";

export const revalidate = 21600;

export const metadata: Metadata = {
  title: `${GAME_CHECKLISTS.title} | ${SITE_NAME}`,
  description: GAME_CHECKLISTS.description,
  alternates: buildAlternates(`${SITE_URL}${GAME_CHECKLISTS.basePath}`),
  openGraph: {
    type: "website",
    url: `${SITE_URL}${GAME_CHECKLISTS.basePath}`,
    title: `${GAME_CHECKLISTS.title} | ${SITE_NAME}`,
    description: GAME_CHECKLISTS.description,
    siteName: SITE_NAME
  },
  twitter: {
    card: "summary_large_image",
    title: `${GAME_CHECKLISTS.title} | ${SITE_NAME}`,
    description: GAME_CHECKLISTS.description
  }
};

export default async function ChecklistsPage() {
  const { cards, total, totalPages } = await loadChecklistsPageData(1);
  if (!cards) {
    notFound();
  }

  return renderChecklistsPage({
    cards,
    total,
    totalPages,
    currentPage: 1,
    showHero: true
  });
}
