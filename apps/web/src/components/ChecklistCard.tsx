"use client";

import { useEffect, useMemo, useState } from "react";
import { Clock, ListChecks } from "lucide-react";
import { ProgressBar } from "@/components/ProgressBar";
import {
  readLocalChecklistProgress,
  useChecklistProgressIndex,
  useChecklistSession
} from "@/lib/checklist-progress-client";
import { ROBLOX_CHECKLISTS } from "@/lib/engagement/config";
import { ContentCard } from "@/components/ContentCard";

type ChecklistCardProps = {
  href?: string;
  id: string;
  slug: string;
  progressKey?: string;
  title: string;
  summary: string;
  gameName: string | null;
  gameLabel?: string | null;
  coverImage: string | null;
  updatedAt: string | null;
  updatedLabel: string | null;
  itemsCount: number | null;
  titleAs?: "h2" | "h3" | "p";
};

type Progress = { done: number; total: number; percent: number };

export function ChecklistCard({
  slug,
  progressKey,
  title,
  coverImage,
  gameName,
  gameLabel,
  updatedLabel,
  itemsCount,
  href,
  titleAs
}: ChecklistCardProps) {
  const trackingKey = progressKey ?? slug;
  const session = useChecklistSession();
  const progressIndex = useChecklistProgressIndex(session.status === "ready" ? session.userId : null);
  const accountDone =
    session.userId && progressIndex.userId === session.userId ? (progressIndex.counts[trackingKey] ?? 0) : 0;
  const totalItems = typeof itemsCount === "number" ? itemsCount : 0;
  const [localVersion, setLocalVersion] = useState(0);

  const progress = useMemo<Progress>(() => {
    if (session.status !== "ready") {
      return { done: 0, total: totalItems, percent: 0 };
    }
    if (session.userId) {
      const clampedDone = Math.min(accountDone, totalItems);
      return {
        done: clampedDone,
        total: totalItems,
        percent: totalItems ? Math.round((clampedDone / totalItems) * 100) : 0
      };
    }
    const localDone = readLocalChecklistProgress(trackingKey).length;
    const clampedDone = Math.min(localDone, totalItems);
    return {
      done: clampedDone,
      total: totalItems,
      percent: totalItems ? Math.round((clampedDone / totalItems) * 100) : 0
    };
  }, [session.status, session.userId, accountDone, trackingKey, totalItems, localVersion]);

  useEffect(() => {
    if (!session.userId) {
      const handleStorage = (event: StorageEvent) => {
        if (event.key === `checklist:${trackingKey}`) {
          setLocalVersion((prev) => prev + 1);
        }
      };
      window.addEventListener("storage", handleStorage);
      return () => {
        window.removeEventListener("storage", handleStorage);
      };
    }
    return () => {
      // no-op
    };
  }, [session.userId, trackingKey]);

  const progressLabel =
    progress.total > 0 ? `${progress.done}/${progress.total} tasks completed` : "No tasks tracked yet";

  return (
    <ContentCard
      type="checklist"
      href={href ?? `${ROBLOX_CHECKLISTS.basePath}/${slug}`}
      eyebrow={gameLabel ?? undefined}
      title={title}
      titleAs={titleAs}
      titleClassName="line-clamp-none text-[1rem] leading-snug tracking-[-0.01em]"
      image={{ src: coverImage, alt: gameName || title, ratio: "1:1" }}
      imageFallback={
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-surface-muted px-4 text-center text-muted">
          <ListChecks aria-hidden className="h-7 w-7" strokeWidth={1.6} />
          <span className="line-clamp-2 text-sm font-semibold text-foreground/80">{title}</span>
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
      liveSlot={
        <>
          <div className="flex items-center justify-between gap-3 text-xs text-foreground/70">
            <span>{progressLabel}</span>
            <span className="font-medium tabular-nums">{progress.percent}%</span>
          </div>
          <ProgressBar percent={progress.percent} label={`${title} progress`} />
        </>
      }
    />
  );
}
