import { GAME_QUIZZES } from "@/lib/engagement/config";
import type { Metadata } from "next";
import { SITE_NAME, SITE_URL, buildAlternates } from "@/lib/seo";
import { loadQuizzesPageData, renderQuizzesPage } from "./page-data";

export const revalidate = 21600;

export const metadata: Metadata = {
  title: `${GAME_QUIZZES.title} | ${SITE_NAME}`,
  description: GAME_QUIZZES.description,
  alternates: buildAlternates(`${SITE_URL}${GAME_QUIZZES.basePath}`),
  openGraph: {
    type: "website",
    url: `${SITE_URL}${GAME_QUIZZES.basePath}`,
    title: `${GAME_QUIZZES.title} | ${SITE_NAME}`,
    description: GAME_QUIZZES.description,
    siteName: SITE_NAME
  },
  twitter: {
    card: "summary_large_image",
    title: `${GAME_QUIZZES.title} | ${SITE_NAME}`,
    description: GAME_QUIZZES.description
  }
};

export default async function QuizzesPage() {
  const { cards, total } = await loadQuizzesPageData();
  return renderQuizzesPage({ cards, total });
}
