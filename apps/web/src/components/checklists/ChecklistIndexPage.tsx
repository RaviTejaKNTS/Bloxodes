import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import "@/styles/ads-checklists.css";
import { SITE_NAME, SITE_URL } from "@/lib/seo";
import { ChecklistCard } from "@/components/ChecklistCard";
import { ChecklistRelatedList, type ChecklistRelatedLink } from "@/components/checklists/ChecklistRelatedList";
import { PageSidebar } from "@/components/PageSidebar";
import { SocialShare } from "@/components/SocialShare";
import { IndexPageStats } from "@/components/IndexPageStats";
import { PagePagination } from "@/components/PagePagination";
import { engagementProgressKey, type ChecklistCardData, type ChecklistConfig } from "@/lib/engagement/types";

export function ChecklistIndexPage({
  cards,
  total,
  totalPages,
  currentPage,
  showHero,
  config,
  relatedLinks = [],
  sidebarHeading = "Popular pages",
  showSidebar = true
}: {
  cards: ChecklistCardData[];
  total: number;
  totalPages: number;
  currentPage: number;
  showHero: boolean;
  config: ChecklistConfig;
  /** Short list of related or popular links in the right sidebar. */
  relatedLinks?: ChecklistRelatedLink[];
  sidebarHeading?: string;
  showSidebar?: boolean;
}) {
  const latest = cards.reduce<Date | null>((latestDate, card) => {
    if (!card.updatedAt) return latestDate;
    const candidate = new Date(card.updatedAt);
    if (!latestDate || candidate > latestDate) return candidate;
    return latestDate;
  }, null);
  const refreshedLabel = latest ? formatDistanceToNow(latest, { addSuffix: true }) : null;

  const pageUrl = `${SITE_URL}${config.basePath}${currentPage > 1 ? `/page/${currentPage}` : ""}`;

  return (
    <div className={showSidebar ? "grid gap-8 content-sidebar-grid" : "min-w-0"}>
      <article className={showSidebar ? "checklists-index-main space-y-8" : "min-w-0 space-y-8"}>
        {showHero ? (
          <header className="space-y-3 border-b border-border/60 pb-6">
            <h1 className="text-3xl font-semibold leading-tight tracking-[-0.025em] text-foreground md:text-4xl">
              {config.heading}
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-muted md:text-base">
              {config.intro}
            </p>
            <IndexPageStats
              items={[
                { label: `${total.toLocaleString("en-US")} checklists published`, icon: "checklists", tone: "accent" },
                ...(refreshedLabel ? [{ label: `Updated ${refreshedLabel}`, icon: "clock" as const }] : [])
              ]}
            />
          </header>
        ) : (
          <header className="space-y-2 border-b border-border/60 pb-5">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent/80">{config.title}</p>
            <h1 className="text-3xl font-semibold tracking-[-0.02em] text-foreground">{config.heading}</h1>
            <p className="text-sm text-muted">
              {total.toLocaleString("en-US")} checklists published · Page {currentPage} of {totalPages}
            </p>
          </header>
        )}

        <section
          id="article-body"
          itemProp="articleBody"
          className="journey-content-stream journey-content-stream--index checklists-index-stream"
        >
          {cards.length ? (
            cards.map((card, index) => (
              <div
                key={card.id}
                data-journey-item
                className="h-full"
                data-analytics-event="select_item"
                data-analytics-item-list-name="checklists_index"
                data-analytics-item-id={card.slug}
                data-analytics-item-name={card.title}
                data-analytics-position={index + 1}
                data-analytics-content-type="checklist"
              >
                <ChecklistCard
                  {...card}
                  progressKey={card.progressKey ?? engagementProgressKey(config.progressNamespace, card.slug)}
                  titleAs="h2"
                />
              </div>
            ))
          ) : (
            <div className="rounded-lg border border-dashed border-border/60 bg-surface/60 p-8 text-center text-sm text-muted">
              No public checklists yet. Check back soon.
            </div>
          )}

          <PagePagination basePath={config.basePath} currentPage={currentPage} totalPages={totalPages} />

          <div className="rounded-lg border border-border/60 bg-surface/60 p-4 text-xs text-muted">
            Want a checklist added? <Link href="/contact" className="text-accent underline-offset-4 hover:underline">Tell us</Link> which
            game you want a guided rundown for.
          </div>
        </section>

        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "CollectionPage",
              name: currentPage === 1 ? config.title : `${config.title} - Page ${currentPage}`,
              description: config.description,
              url: pageUrl,
              inLanguage: "en-US",
              isPartOf: { "@type": "WebSite", name: SITE_NAME, url: SITE_URL },
              mainEntity: {
                "@type": "ItemList",
                numberOfItems: cards.length,
                itemListElement: cards.map((card, index) => ({
                  "@type": "ListItem",
                  position: index + 1,
                  name: card.title,
                  url: `${SITE_URL}${card.href}`
                }))
              }
            }).replace(/</g, "\\u003c")
          }}
        />
      </article>
      {showSidebar ? (
        <PageSidebar className="hidden lg:block">
          <SocialShare
            url={pageUrl}
            title={config.title}
            heading="Share these checklists"
            analytics={{ contentType: "checklists_index", itemId: config.basePath }}
          />
          <ChecklistRelatedList heading={sidebarHeading} links={relatedLinks} />
        </PageSidebar>
      ) : null}
    </div>
  );
}
