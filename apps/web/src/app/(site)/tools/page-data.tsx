import { formatDistanceToNow } from "date-fns";
import { ToolCard } from "@/components/ToolCard";
import { listAllPublishedToolsPage, type ToolDirectoryEntry } from "@/lib/tools";
import { SITE_NAME, SITE_URL, TOOLS_DESCRIPTION } from "@/lib/seo";
import { IndexPageStats } from "@/components/IndexPageStats";
import { PagePagination } from "@/components/PagePagination";
import { PageSidebar } from "@/components/PageSidebar";
import { RailLinkList, type RailLink } from "@/components/RailLinkList";
import { SocialShare } from "@/components/SocialShare";

export const TOOLS_PAGE_SIZE = 20;
export const TOOLS_DIRECTORY_TITLE = "Game Tools & Calculators";

const TOOLS_SIDEBAR_LINKS: RailLink[] = [
  { href: "/games/roblox", title: "Roblox hub", description: "Roblox platform guide, game wikis, item collections and live activity." },
  { href: "/wiki", title: "Game wikis", description: "Items, characters, maps and progression across covered games." },
  { href: "/codes", title: "Roblox codes", description: "Active codes and rewards for popular Roblox games." },
  { href: "/articles", title: "Game guides & walkthroughs", description: "Step-by-step guides, tier lists, error fixes and patch notes." },
  { href: "/stats", title: "Live Roblox stats", description: "See which Roblox games players are in right now." },
  { href: "/catalog", title: "Roblox catalogs", description: "Free items, music IDs, decal IDs, color codes and admin commands." }
];

type PageData = {
  tools: ToolDirectoryEntry[];
  total: number;
  totalPages: number;
  latestUpdatedAt: string | null;
};

async function loadPage(pageNumber: number): Promise<PageData> {
  return listAllPublishedToolsPage(pageNumber, TOOLS_PAGE_SIZE);
}

function ToolsPageView({
  tools,
  total,
  totalPages,
  currentPage,
  showHero,
  latestUpdatedAt
}: {
  tools: ToolDirectoryEntry[];
  total: number;
  totalPages: number;
  currentPage: number;
  showHero: boolean;
  latestUpdatedAt: string | null;
}) {
  const latestDate = latestUpdatedAt ? new Date(latestUpdatedAt) : null;
  const refreshedLabel =
    latestDate && !Number.isNaN(latestDate.getTime())
      ? formatDistanceToNow(latestDate, { addSuffix: true })
      : null;
  const canonicalPath = currentPage > 1 ? `/tools/page/${currentPage}` : "/tools";
  const canonicalUrl = `${SITE_URL}${canonicalPath}`;

  return (
    <div className="grid gap-8 content-sidebar-grid">
      <div className="min-w-0 space-y-8">
        {showHero ? (
          <header className="space-y-3 border-b border-border/60 pb-6">
            <h1 className="text-3xl font-semibold leading-tight tracking-[-0.025em] text-foreground md:text-4xl">
              {TOOLS_DIRECTORY_TITLE}
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-muted md:text-base">
              {TOOLS_DESCRIPTION}
            </p>
            <IndexPageStats
              items={[
                { label: `${total.toLocaleString("en-US")} tools published`, icon: "tools", tone: "accent" },
                ...(refreshedLabel ? [{ label: `Updated ${refreshedLabel}`, icon: "clock" as const }] : [])
              ]}
            />
          </header>
        ) : (
          <header className="space-y-2 border-b border-border/60 pb-5">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent/80">Game Tools</p>
            <h1 className="text-3xl font-semibold tracking-[-0.02em] text-foreground">{TOOLS_DIRECTORY_TITLE}</h1>
            <p className="text-sm text-muted">
              {total.toLocaleString("en-US")} tools published · Page {currentPage} of {totalPages}
            </p>
          </header>
        )}

        <section
          id="article-body"
          aria-label="Game tools"
          itemProp="articleBody"
          role="list"
          className="journey-content-stream journey-content-stream--tools-index"
        >
          {tools.length ? (
            tools.map((tool, index) => {
              const href = tool.href ?? `/tools/${tool.code}`;
              return (
                <div
                  key={tool.id ?? href}
                  role="listitem"
                  data-journey-item
                  className="h-full"
                  data-analytics-event="select_item"
                  data-analytics-item-list-name="tools_index"
                  data-analytics-item-id={tool.code}
                  data-analytics-item-name={tool.title}
                  data-analytics-position={(currentPage - 1) * TOOLS_PAGE_SIZE + index + 1}
                  data-analytics-content-type="tool"
                >
                  <ToolCard tool={tool} href={href} eyebrow={tool.gameLabel} titleAs="h2" />
                </div>
              );
            })
          ) : (
            <div className="rounded-lg border border-dashed border-border/60 bg-surface/60 p-8 text-center text-sm text-muted">
              No tools have been published yet. Check back soon.
            </div>
          )}

          <PagePagination basePath="/tools" currentPage={currentPage} totalPages={totalPages} />
        </section>

        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "CollectionPage",
              name: currentPage === 1 ? TOOLS_DIRECTORY_TITLE : `${TOOLS_DIRECTORY_TITLE} - Page ${currentPage}`,
              description: TOOLS_DESCRIPTION,
              url: canonicalUrl,
              inLanguage: "en-US",
              isPartOf: { "@type": "WebSite", name: SITE_NAME, url: SITE_URL },
              mainEntity: {
                "@type": "ItemList",
                numberOfItems: tools.length,
                itemListElement: tools.map((tool, index) => ({
                  "@type": "ListItem",
                  position: (currentPage - 1) * TOOLS_PAGE_SIZE + index + 1,
                  name: tool.title,
                  url: `${SITE_URL}${tool.href ?? `/tools/${tool.code}`}`
                }))
              }
            }).replace(/</g, "\\u003c")
          }}
        />
      </div>

      <PageSidebar className="hidden lg:block">
        <SocialShare
          url={canonicalUrl}
          title={TOOLS_DIRECTORY_TITLE}
          heading="Share this page"
          analytics={{ contentType: "tools_index", itemId: currentPage > 1 ? `page-${currentPage}` : "index" }}
        />
        <RailLinkList heading="Popular pages" links={TOOLS_SIDEBAR_LINKS} />
      </PageSidebar>
    </div>
  );
}

export async function loadToolsPageData(page: number) {
  return loadPage(page);
}

export function renderToolsPage(props: Parameters<typeof ToolsPageView>[0]) {
  return <ToolsPageView {...props} />;
}
