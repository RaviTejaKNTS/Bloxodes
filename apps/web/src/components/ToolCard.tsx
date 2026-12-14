import type { ToolListEntry } from "@/lib/tools";
import { resolveModifiedAt } from "@/lib/content-dates";
import { formatUpdatedLabel } from "@/lib/updated-label";
import { Clock, Wrench } from "lucide-react";
import { ContentCard } from "@/components/ContentCard";

type ToolCardProps = {
  tool: ToolListEntry;
  href?: string;
  eyebrow?: string | null;
  titleAs?: "h2" | "h3" | "p";
};

export function ToolCard({ tool, href = `/tools/${tool.code}`, eyebrow, titleAs }: ToolCardProps) {
  const updatedLabel = formatUpdatedLabel(resolveModifiedAt(tool));
  const thumb = tool.thumb_url || tool.universe?.icon_url || null;

  return (
    <ContentCard
      type="tool"
      variant="bar"
      href={href}
      eyebrow={eyebrow ?? undefined}
      title={tool.title}
      titleAs={titleAs}
      titleClassName="line-clamp-none leading-snug"
      image={{ src: thumb, alt: tool.title }}
      imageFallback={
        <div className="absolute inset-0 grid place-items-center bg-surface-muted text-muted">
          <Wrench aria-hidden className="h-5 w-5" strokeWidth={1.75} />
        </div>
      }
      subtitle={
        updatedLabel ? (
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <Clock aria-hidden className="h-3 w-3 shrink-0" strokeWidth={1.75} />
            <span>{updatedLabel}</span>
          </span>
        ) : null
      }
    />
  );
}
