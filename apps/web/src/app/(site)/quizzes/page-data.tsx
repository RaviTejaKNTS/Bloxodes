import { pickThumbnail, summarize } from "@/lib/engagement/presentation";
import { GameDiscoverySidebar } from "@/components/game-sidebar/GameDiscoverySidebar";
import { MoreQuizzes } from "@/components/more-content";
import type { RailLink } from "@/components/RailLinkList";
import type { QuizTemplateData } from "@/lib/engagement/types";
import { QuizIndexPage } from "@/components/quizzes/QuizIndexPage";
import { DEFAULT_QUIZ_PROGRESS, GAME_QUIZZES, ROBLOX_QUIZZES } from "@/lib/engagement/config";
import { listPublishedNonRobloxQuizzes, type NonRobloxQuizSummary } from "@/lib/engagement/directory";
import { engagementProgressKey, type QuizCardData } from "@/lib/engagement/types";
import { getQuizPageByCode, loadQuizData, listPublishedQuizzes, type QuizPage, type QuizListEntry } from "@/lib/quizzes";
import { QUIZZES_DESCRIPTION } from "@/lib/seo";
import { formatUpdatedLabel } from "@/lib/updated-label";

const QUIZZES_SIDEBAR_LINKS: RailLink[] = [
  { href: "/games/roblox", title: "Roblox hub", description: "Roblox platform guide, game wikis, item collections and live activity." },
  { href: "/wiki", title: "Game wikis", description: "Items, characters, maps and progression across covered games." },
  { href: "/codes", title: "Roblox codes", description: "Active codes and rewards for popular Roblox games." },
  { href: "/articles", title: "Game guides & walkthroughs", description: "Step-by-step guides, tier lists, error fixes and patch notes." },
  { href: "/tools", title: "Game tools", description: "Calculators and planners for Roblox, Minecraft and more." },
  { href: "/checklists", title: "Game checklists", description: "Interactive 100% completion trackers across covered games." }
];

function timestampOf(value?: string | null): number {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function mapRowToCard(row: QuizListEntry): QuizCardData {
  const universeName = row.universe?.display_name ?? row.universe?.name ?? null;
  const thumb = pickThumbnail(row.universe?.thumbnail_urls);
  const coverImage = row.universe?.icon_url || thumb || null;
  const updatedAt = row.content_updated_at || row.updated_at || row.published_at || row.created_at || null;
  const summary = summarize(row.seo_description ?? row.description_md ?? null, QUIZZES_DESCRIPTION);

  return {
    code: row.code,
    progressKey: row.code,
    progressEndpoint: DEFAULT_QUIZ_PROGRESS.progressEndpoint,
    href: `${ROBLOX_QUIZZES.basePath}/${row.code}`,
    title: row.title,
    summary,
    gameName: universeName ?? "Roblox",
    gameLabel: "Roblox",
    coverImage,
    updatedAt,
    updatedLabel: formatUpdatedLabel(updatedAt)
  };
}

function mapNonRobloxRowToCard(row: NonRobloxQuizSummary): QuizCardData {
  const updatedAt = row.updatedAt;
  return {
    code: row.slug,
    progressKey: engagementProgressKey(row.namespace, row.slug),
    progressEndpoint: `/api/games/${row.namespace}/quizzes/progress`,
    href: row.href,
    title: row.title,
    summary: summarize(row.metaDescription ?? row.descriptionMd ?? null, QUIZZES_DESCRIPTION),
    gameName: row.gameName,
    gameLabel: row.gameLabel,
    coverImage: row.coverImage,
    updatedAt,
    updatedLabel: formatUpdatedLabel(updatedAt)
  };
}

async function loadQuizzes() {
  const [robloxQuizzes, nonRobloxQuizzes] = await Promise.all([
    listPublishedQuizzes(),
    listPublishedNonRobloxQuizzes()
  ]);

  const merged = new Map<string, QuizCardData>();
  for (const row of robloxQuizzes ?? []) {
    const card = mapRowToCard(row);
    merged.set(card.href, card);
  }
  for (const row of nonRobloxQuizzes ?? []) {
    const card = mapNonRobloxRowToCard(row);
    if (!merged.has(card.href)) {
      merged.set(card.href, card);
    }
  }

  const cards = [...merged.values()].sort(
    (a, b) => timestampOf(b.updatedAt) - timestampOf(a.updatedAt) || a.title.localeCompare(b.title)
  );
  return { cards, total: cards.length };
}

export async function loadQuizzesPageData() { return loadQuizzes(); }
export function renderQuizzesPage(props: Awaited<ReturnType<typeof loadQuizzesPageData>>) {
  return (
    <QuizIndexPage
      {...props}
      config={GAME_QUIZZES}
      relatedLinks={QUIZZES_SIDEBAR_LINKS}
      sidebarHeading="Popular pages"
      showSidebar
    />
  );
}

function mapQuizPage(page: QuizPage): QuizTemplateData["page"] {
  return {
    code: page.code, title: page.title, description_md: page.description_md,
    seo_title: page.seo_title, seo_description: page.seo_description,
    created_at: page.created_at, updated_at: page.updated_at,
    published_at: page.published_at, content_updated_at: page.content_updated_at,
    image: pickThumbnail(page.universe?.thumbnail_urls) || page.universe?.icon_url || null,
    gameName: page.universe?.display_name ?? page.universe?.name ?? page.title
  };
}
export async function loadQuizMetadataPage(code: string) {
  const page = await getQuizPageByCode(code);
  return page ? mapQuizPage(page) : null;
}
export async function loadQuizDetailPage(code: string) {
  const page = await getQuizPageByCode(code);
  if (!page) return null;
  const questions = await loadQuizData(page.code);
  if (!questions) return null;
  const viewPage = mapQuizPage(page);
  return {
    data: { page: viewPage, questions },
    sidebar: <GameDiscoverySidebar universeId={page.universe_id ?? null} universeName={viewPage.gameName} currentType="quiz" />,
    relatedContent: <MoreQuizzes excludeCode={page.code} />
  };
}
