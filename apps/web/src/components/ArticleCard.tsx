import Link from "next/link";
import { Clock } from "lucide-react";
import type { ArticleWithRelations } from "@/lib/db";
import { authorAvatarUrl } from "@/lib/avatar";
import { ContentCard } from "@/components/ContentCard";

type ArticleCardProps = {
  article: ArticleWithRelations & { slug: string };
  /** Load the cover first when the card is above the fold. */
  priority?: boolean;
};

export function ArticleCard({ article, priority }: ArticleCardProps) {
  const universeLabel = article.game_title ?? article.universe?.display_name ?? article.universe?.name ?? "Roblox";
  const updatedLabel = new Date(article.updated_at).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric"
  });
  const author = article.author;
  const authorName = author?.name?.trim() || author?.name || "Bloxodes";
  const authorAvatar = author ? authorAvatarUrl(author, 48) : "https://www.gravatar.com/avatar/?d=mp";

  return (
    <ContentCard
      type="article"
      href={`/articles/${article.slug}`}
      prefetch={false}
      eyebrow={universeLabel}
      title={article.title}
      titleClassName="line-clamp-none text-[1rem] leading-snug tracking-[-0.01em]"
      image={{ src: article.cover_image, alt: article.title, ratio: "16:9", priority }}
      imageFallback={
        <div className="absolute inset-0 grid place-items-center bg-surface-muted px-4 text-center text-muted">
          <span className="line-clamp-2 text-base font-semibold text-foreground/80">
            {universeLabel || article.title}
          </span>
        </div>
      }
      footer={
        <div className="flex items-center justify-between gap-2 border-t border-border/60 px-4 py-2.5 text-xs text-muted">
          <span className="flex min-w-0 items-center gap-2">
            <img
              src={authorAvatar}
              alt={authorName}
              className="h-6 w-6 shrink-0 rounded-full border border-border/60 object-cover"
              loading="lazy"
            />
            {author?.slug ? (
              <Link
                href={`/authors/${author.slug}`}
                className="truncate font-medium text-foreground transition-colors hover:text-accent"
              >
                {authorName}
              </Link>
            ) : (
              <span className="truncate font-medium text-foreground">{authorName}</span>
            )}
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap tabular-nums">
            <Clock aria-hidden className="h-3 w-3 shrink-0" strokeWidth={1.75} />
            <span>{updatedLabel}</span>
          </span>
        </div>
      }
    />
  );
}
