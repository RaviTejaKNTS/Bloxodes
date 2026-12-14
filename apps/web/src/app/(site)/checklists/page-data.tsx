import { pickThumbnail, summarize } from "@/lib/engagement/presentation";
import { ChecklistIndexPage } from "@/components/checklists/ChecklistIndexPage";
import type { ChecklistRelatedLink } from "@/components/checklists/ChecklistRelatedList";
import { GAME_CHECKLISTS, ROBLOX_CHECKLISTS } from "@/lib/engagement/config";
import { listPublishedNonRobloxChecklists, type NonRobloxChecklistSummary } from "@/lib/engagement/directory";
import { engagementProgressKey, type ChecklistCardData } from "@/lib/engagement/types";
import { listPublishedChecklists, type ChecklistSummaryRow } from "@/lib/db";
import { CHECKLISTS_DESCRIPTION } from "@/lib/seo";
import { formatUpdatedLabel } from "@/lib/updated-label";

export const PAGE_SIZE = 21;

const CHECKLISTS_SIDEBAR_LINKS: ChecklistRelatedLink[] = [
  { href: "/games/roblox", title: "Roblox hub", description: "Roblox platform guide, game wikis, item collections and live activity." },
  { href: "/wiki", title: "Game wikis", description: "Items, characters, maps and progression across covered games." },
  { href: "/codes", title: "Roblox codes", description: "Active codes and rewards for popular Roblox games." },
  { href: "/articles", title: "Game guides & walkthroughs", description: "Step-by-step guides, tier lists, error fixes and patch notes." },
  { href: "/tools", title: "Game tools", description: "Calculators and planners for Roblox, Minecraft and more." },
  { href: "/quizzes", title: "Game quizzes", description: "15-question trivia runs across covered games." }
];

function timestampOf(value?: string | null): number {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function mapRowToCard(row: ChecklistSummaryRow): ChecklistCardData {
  const universeName = row.universe?.display_name ?? row.universe?.name ?? null;
  const thumb = pickThumbnail((row as { universe?: { thumbnail_urls?: unknown } }).universe?.thumbnail_urls);
  const coverImage =
    (row as { cover_image?: string | null }).cover_image ||
    row.universe?.icon_url ||
    thumb ||
    null;
  const updatedAt = row.content_updated_at || row.updated_at || row.published_at || row.created_at || null;
  const itemsCount =
    typeof row.leaf_item_count === "number"
      ? row.leaf_item_count
      : typeof row.item_count === "number"
        ? row.item_count
        : null;
  const summary = summarize(row.seo_description ?? row.description_md ?? null, CHECKLISTS_DESCRIPTION);

  return {
    id: row.id,
    slug: row.slug,
    progressKey: row.slug,
    href: `${ROBLOX_CHECKLISTS.basePath}/${row.slug}`,
    title: row.title,
    summary,
    gameName: universeName,
    gameLabel: "Roblox",
    coverImage,
    updatedAt,
    updatedLabel: formatUpdatedLabel(updatedAt),
    itemsCount
  };
}

function mapNonRobloxRowToCard(row: NonRobloxChecklistSummary): ChecklistCardData {
  const updatedAt = row.updatedAt;
  return {
    id: row.id,
    slug: row.slug,
    progressKey: engagementProgressKey(row.namespace, row.slug),
    href: row.href,
    title: row.title,
    summary: summarize(row.seoDescription ?? row.descriptionMd ?? null, CHECKLISTS_DESCRIPTION),
    gameName: row.gameName,
    gameLabel: row.gameLabel,
    coverImage: row.coverImage,
    updatedAt,
    updatedLabel: formatUpdatedLabel(updatedAt),
    itemsCount: row.itemsCount
  };
}

async function listAllRobloxChecklists(): Promise<ChecklistSummaryRow[]> {
  const rows: ChecklistSummaryRow[] = [];
  for (let offset = 0;; offset += 500) {
    const batch = await listPublishedChecklists(500, offset);
    rows.push(...batch);
    if (batch.length < 500) break;
  }
  return rows;
}

async function loadPage(pageNumber: number) {
  const [robloxRows, nonRobloxRows] = await Promise.all([
    listAllRobloxChecklists(),
    listPublishedNonRobloxChecklists()
  ]);

  const merged = new Map<string, ChecklistCardData>();
  for (const row of robloxRows) {
    const card = mapRowToCard(row);
    merged.set(card.href, card);
  }
  for (const row of nonRobloxRows) {
    const card = mapNonRobloxRowToCard(row);
    if (!merged.has(card.href)) {
      merged.set(card.href, card);
    }
  }

  const allCards = [...merged.values()].sort(
    (a, b) => timestampOf(b.updatedAt) - timestampOf(a.updatedAt) || a.title.localeCompare(b.title)
  );
  const total = allCards.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const safePage = Number.isFinite(pageNumber) && pageNumber > 0 ? Math.floor(pageNumber) : 1;
  const cards = allCards.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  return { cards, total, totalPages };
}

export async function loadChecklistsPageData(page: number) { return loadPage(page); }
export function renderChecklistsPage(props: Awaited<ReturnType<typeof loadChecklistsPageData>> & { currentPage: number; showHero: boolean }) {
  return (
    <ChecklistIndexPage
      {...props}
      config={GAME_CHECKLISTS}
      relatedLinks={CHECKLISTS_SIDEBAR_LINKS}
      sidebarHeading="Popular pages"
      showSidebar
    />
  );
}
