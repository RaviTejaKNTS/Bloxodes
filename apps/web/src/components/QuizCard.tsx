"use client";

import { useEffect, useState } from "react";
import { Check, Clock, HelpCircle } from "lucide-react";
import { useClientSession } from "@/lib/auth/client-session";
import { DEFAULT_QUIZ_PROGRESS, ROBLOX_QUIZZES } from "@/lib/engagement/config";
import { loadQuizProgressIndex, type QuizProgressState } from "@/lib/quiz-progress-client";
import { ContentCard } from "@/components/ContentCard";

type QuizCardProps = {
  href?: string;
  progressEndpoint?: string;
  code: string;
  title: string;
  summary: string;
  gameName: string | null;
  gameLabel?: string | null;
  coverImage: string | null;
  updatedAt: string | null;
  updatedLabel: string | null;
  titleAs?: "h2" | "h3" | "p";
};

export function QuizCard({
  code,
  title,
  gameName,
  gameLabel,
  coverImage,
  updatedLabel,
  href,
  progressEndpoint = DEFAULT_QUIZ_PROGRESS.progressEndpoint,
  titleAs
}: QuizCardProps) {
  const [progressState, setProgressState] = useState<QuizProgressState>({ status: "loading" });
  const session = useClientSession();
  const normalizedCode = code.trim().toLowerCase();

  useEffect(() => {
    if (session.status !== "ready") return;
    if (!session.signedIn) {
      setProgressState({ status: "signed-out" });
      return;
    }

    let cancelled = false;
    // Never leave another account's score up while this one loads.
    setProgressState((current) => (current.status === "loading" ? current : { status: "loading" }));
    void loadQuizProgressIndex(progressEndpoint, session.userId).then((state) => {
      if (!cancelled) setProgressState(state);
    });

    return () => {
      cancelled = true;
    };
  }, [progressEndpoint, session.status, session.signedIn, session.userId]);

  const progress = progressState.status === "ready" ? progressState.progress.get(normalizedCode) ?? null : null;
  const hasCompleted = Boolean(
    progress && typeof progress.lastScore === "number" && typeof progress.lastTotal === "number" && progress.lastTotal > 0
  );
  const statusLabel =
    progressState.status === "ready"
      ? hasCompleted
        ? "Completed"
        : "Not completed yet"
      : progressState.status === "signed-out" || progressState.status === "error"
        ? "15 questions"
        : "Checking progress";
  const scoreLabel = hasCompleted ? `${progress!.lastScore}/${progress!.lastTotal}` : null;
  const displayTitle = title.trim() || (gameName ? `${gameName} Quiz` : "Game Quiz");

  return (
    <ContentCard
      type="quiz"
      href={href ?? `${ROBLOX_QUIZZES.basePath}/${code}`}
      eyebrow={gameLabel ?? undefined}
      title={displayTitle}
      titleAs={titleAs}
      titleClassName="line-clamp-none text-[1rem] leading-snug tracking-[-0.01em]"
      image={{ src: coverImage, alt: gameName || displayTitle, ratio: "1:1" }}
      imageFallback={
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-surface-muted px-4 text-center text-muted">
          <HelpCircle aria-hidden className="h-7 w-7" strokeWidth={1.6} />
          <span className="line-clamp-2 text-sm font-semibold text-foreground/80">{displayTitle}</span>
        </div>
      }
      meta={
        <>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-foreground/70">
            <span className="inline-flex items-center gap-1.5">
              {hasCompleted ? <Check aria-hidden className="h-3.5 w-3.5 text-emerald-500" strokeWidth={2} /> : null}
              <span>{statusLabel}</span>
            </span>
            {scoreLabel ? <span className="tabular-nums">Last score: {scoreLabel}</span> : null}
          </div>
          {updatedLabel ? (
            <p className="mb-0 inline-flex items-center gap-1.5 text-xs text-foreground/70 tabular-nums">
              <Clock aria-hidden className="h-3 w-3 shrink-0" strokeWidth={1.75} />
              <span>{updatedLabel}</span>
            </p>
          ) : null}
        </>
      }
    />
  );
}
