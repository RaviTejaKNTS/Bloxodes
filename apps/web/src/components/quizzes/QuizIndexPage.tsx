import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { IndexPageStats } from "@/components/IndexPageStats";
import { PageSidebar } from "@/components/PageSidebar";
import { QuizCard } from "@/components/QuizCard";
import { RailLinkList, type RailLink } from "@/components/RailLinkList";
import { SocialShare } from "@/components/SocialShare";
import { SITE_NAME, SITE_URL } from "@/lib/seo";
import { engagementProgressKey } from "@/lib/engagement/types";
import type { QuizCardData, QuizConfig } from "@/lib/engagement/types";

export function QuizIndexPage({
  cards,
  total,
  config,
  relatedLinks = [],
  sidebarHeading = "Popular pages",
  showSidebar = true
}: {
  cards: QuizCardData[];
  total: number;
  config: QuizConfig;
  relatedLinks?: RailLink[];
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
  const pageUrl = `${SITE_URL}${config.basePath}`;

  return (
    <div className={showSidebar ? "grid gap-8 content-sidebar-grid" : "min-w-0"}>
      <div className="min-w-0 space-y-8">
        <header className="space-y-3 border-b border-border/60 pb-6">
          <h1 className="text-3xl font-semibold leading-tight tracking-[-0.025em] text-foreground md:text-4xl">
            {config.heading}
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-muted md:text-base">
            {config.intro}
          </p>
          <IndexPageStats
            items={[
              { label: `${total.toLocaleString("en-US")} quizzes published`, icon: "quizzes", tone: "accent" },
              ...(refreshedLabel ? [{ label: `Updated ${refreshedLabel}`, icon: "clock" as const }] : [])
            ]}
          />
        </header>

        <section
          id="article-body"
          itemProp="articleBody"
          className={
            showSidebar
              ? "journey-content-stream journey-content-stream--articles-index"
              : "journey-content-stream journey-content-stream--index"
          }
        >
          {cards.length ? (
            cards.map((card, index) => (
              <div
                key={card.href}
                data-journey-item
                className="h-full"
                data-analytics-event="select_item"
                data-analytics-item-list-name="quizzes_index"
                data-analytics-item-id={card.code}
                data-analytics-item-name={card.title}
                data-analytics-position={index + 1}
                data-analytics-content-type="quiz"
              >
                <QuizCard
                  {...card}
                  code={card.progressKey ?? engagementProgressKey(config.progressNamespace, card.code)}
                  progressEndpoint={card.progressEndpoint ?? config.progress.progressEndpoint}
                  titleAs="h2"
                />
              </div>
            ))
          ) : (
            <div className="rounded-lg border border-dashed border-border/60 bg-surface/60 p-8 text-center text-sm text-muted">
              No quizzes have been published yet. Check back soon.
            </div>
          )}

          <div className="rounded-lg border border-border/60 bg-surface/60 p-4 text-xs text-muted">
            Want a quiz for another game? <Link href="/contact" className="text-accent underline-offset-4 hover:underline">Tell us</Link> which
            game you want next.
          </div>
        </section>

        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "CollectionPage",
              name: config.title,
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
      </div>

      {showSidebar ? (
        <PageSidebar className="hidden lg:block">
          <SocialShare
            url={pageUrl}
            title={config.title}
            heading="Share these quizzes"
            analytics={{ contentType: "quizzes_index", itemId: config.basePath }}
          />
          {relatedLinks.length ? <RailLinkList heading={sidebarHeading} links={relatedLinks} /> : null}
        </PageSidebar>
      ) : null}
    </div>
  );
}
