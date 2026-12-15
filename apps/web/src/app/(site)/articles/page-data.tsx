import type { Metadata } from "next";
import { formatDistanceToNow } from "date-fns";
import { listPublishedArticlesPage, type ArticleWithRelations } from "@/lib/db";
import { ARTICLES_DESCRIPTION, SITE_URL, buildAlternates } from "@/lib/seo";
import { ArticleCard } from "@/components/ArticleCard";
import { IndexPageStats } from "@/components/IndexPageStats";
import { PagePagination } from "@/components/PagePagination";
import { PageSidebar } from "@/components/PageSidebar";
import { RailLinkList } from "@/components/RailLinkList";
import { SocialShare } from "@/components/SocialShare";
import { POPULAR_LINKS } from "@/components/hubs/HubsSidebar";

export const ARTICLES_PAGE_SIZE = 21;

export type ArticlesPageData = {
  articles: ArticleWithRelations[];
  total: number;
  totalPages: number;
};

export async function loadArticlesPageData(pageNumber: number): Promise<ArticlesPageData> {
  const { articles, total } = await listPublishedArticlesPage(pageNumber, ARTICLES_PAGE_SIZE);
  const totalPages = Math.max(1, Math.ceil(total / ARTICLES_PAGE_SIZE));
  return { articles, total, totalPages };
}

function ArticlesPageView({
  articles,
  totalPages,
  totalArticles,
  currentPage,
  showHero
}: {
  articles: ArticleWithRelations[];
  totalPages: number;
  totalArticles: number;
  currentPage: number;
  showHero: boolean;
}) {
  const latest = articles.reduce<Date | null>((latestDate, article) => {
    const candidate = article.updated_at ?? article.published_at ?? article.created_at;
    if (!candidate) return latestDate;
    const candidateDate = new Date(candidate);
    if (!latestDate || candidateDate > latestDate) return candidateDate;
    return latestDate;
  }, null);
  const refreshedLabel = latest ? formatDistanceToNow(latest, { addSuffix: true }) : null;
  const canonicalUrl = currentPage > 1 ? `${SITE_URL}/articles/page/${currentPage}` : `${SITE_URL}/articles`;

  return (
    <div className="grid gap-8 content-sidebar-grid">
      <div className="min-w-0 space-y-8">
        {showHero ? (
          <header className="space-y-3 border-b border-border/60 pb-6">
            <h1 className="text-3xl font-semibold leading-tight tracking-[-0.025em] text-foreground md:text-4xl">
              Game Guides, Patch Notes &amp; Walkthroughs
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-muted md:text-base">
              {ARTICLES_DESCRIPTION}
            </p>
            <IndexPageStats
              items={[
                { label: `${totalArticles.toLocaleString("en-US")} articles published`, icon: "articles", tone: "accent" },
                ...(refreshedLabel ? [{ label: `Updated ${refreshedLabel}`, icon: "clock" as const }] : [])
              ]}
            />
          </header>
        ) : (
          <header className="space-y-2 border-b border-border/60 pb-5">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent/80">Articles &amp; Guides</p>
            <h1 className="text-3xl font-semibold tracking-[-0.02em] text-foreground">Game Guides, Patch Notes &amp; Walkthroughs</h1>
            {refreshedLabel ? (
              <p className="text-sm text-muted">Updated {refreshedLabel} · Page {currentPage} of {totalPages}</p>
            ) : null}
          </header>
        )}

        <section id="article-body" aria-label="Latest posts" itemProp="articleBody" className="journey-content-stream journey-content-stream--articles-index">
          {articles.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border/60 bg-surface/60 p-8 text-center text-sm text-muted">
              Articles will appear here after publication.
            </div>
          ) : (
            articles.map((article, index) => (
              <div
                key={article.id}
                data-journey-item
                className="h-full"
                data-analytics-event="select_item"
                data-analytics-item-list-name="articles_index"
                data-analytics-item-id={article.slug}
                data-analytics-item-name={article.title}
                data-analytics-position={index + 1}
                data-analytics-content-type="article"
              >
                <ArticleCard article={article} priority={index === 0} />
              </div>
            ))
          )}

          <PagePagination basePath="/articles" currentPage={currentPage} totalPages={totalPages} />
        </section>

        {showHero ? (
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
              __html: JSON.stringify({
                "@context": "https://schema.org",
                "@type": "CollectionPage",
                name: "Game Guides, Patch Notes & Walkthroughs",
                description: ARTICLES_DESCRIPTION,
                url: `${SITE_URL}/articles`
              })
            }}
          />
        ) : null}
      </div>

      <PageSidebar className="hidden lg:block">
        <SocialShare
          url={canonicalUrl}
          title="Game Guides, Patch Notes & Walkthroughs"
          heading="Share this page"
          analytics={{ contentType: "articles_index", itemId: currentPage > 1 ? `page-${currentPage}` : "index" }}
        />
        <RailLinkList heading="Popular pages" links={POPULAR_LINKS} />
      </PageSidebar>
    </div>
  );
}

export function renderArticlesPage(props: Parameters<typeof ArticlesPageView>[0]) {
  return <ArticlesPageView {...props} />;
}

export const articlesMetadata: Metadata = {
  title: "Game Guides, Patch Notes & Walkthroughs",
  description: ARTICLES_DESCRIPTION,
  alternates: buildAlternates(`${SITE_URL}/articles`)
};
