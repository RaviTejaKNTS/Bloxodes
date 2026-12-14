"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { CardImage } from "@/components/CardImage";
import { cn } from "@/lib/utils";
import type { HomeLink, HomeQuiz } from "@/lib/home-page-data";

function initialOf(value: string) {
  const match = value.trim().match(/[A-Za-z0-9]/);
  return match ? match[0].toUpperCase() : "Q";
}

function QuizIcon({ src, label, className }: { src: string | null; label: string; className: string }) {
  if (!src || src.endsWith("/Bloxodes.png")) {
    return (
      <span
        aria-hidden
        className={cn(
          "flex shrink-0 items-center justify-center rounded-md border border-border/60 bg-surface-muted text-xs font-semibold text-muted select-none",
          className
        )}
      >
        {initialOf(label)}
      </span>
    );
  }
  return (
    <span className={cn("relative block shrink-0 overflow-hidden rounded-md border border-border/50 bg-surface-muted", className)}>
      <CardImage src={src} alt="" fallback="/android-chrome-192x192.png" />
    </span>
  );
}

/**
 * Homepage "quiz of the day": the first question is playable in place (question, options and link
 * are in the HTML), and answering deep-links into the full quiz at question 2.
 */
export function FeaturedQuizCard({ quiz, more }: { quiz: HomeQuiz; more: Array<HomeLink & { icon: string | null }> }) {
  const { code, gameName, icon, questionCount, question } = quiz;
  const [selected, setSelected] = useState<string | null>(null);
  const answered = selected !== null;
  const continueHref = answered ? `/quizzes/${code}?qa=${encodeURIComponent(selected)}` : `/quizzes/${code}`;

  return (
    <div className="overflow-hidden rounded-lg border border-border/75 bg-card lg:grid lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
      <div className="flex flex-col p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <QuizIcon src={icon} label={gameName} className="h-9 w-9" />
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold text-foreground">{gameName} quiz</span>
              <span className="block text-xs text-muted">Daily trivia question</span>
            </span>
          </div>
          <span className="shrink-0 font-mono text-xs tabular-nums text-muted">
            01 / {String(questionCount).padStart(2, "0")}
          </span>
        </div>

        <p className="mb-4 mt-4 text-[1.0625rem] font-semibold leading-snug text-foreground sm:text-lg">
          {question.question}
        </p>

        <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {question.options.map((option, index) => {
            const isSelected = selected === option.id;
            const isCorrect = option.id === question.correctOptionId;
            const state = !answered ? "idle" : isCorrect ? "correct" : isSelected ? "wrong" : "muted";
            return (
              <li key={option.id}>
                <button
                  type="button"
                  disabled={answered}
                  onClick={() => setSelected(option.id)}
                  className={cn(
                    "flex h-full w-full items-center gap-2.5 rounded-md border px-3 py-2.5 text-left text-sm transition-colors",
                    state === "idle" && "border-border/75 bg-background/70 hover:border-accent/70 hover:bg-surface-muted/60",
                    state === "correct" && "border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
                    state === "wrong" && "border-rose-500/50 bg-rose-500/10 text-rose-600 dark:text-rose-300",
                    state === "muted" && "border-border/50 text-muted"
                  )}
                >
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded border border-border/75 bg-card font-mono text-xs font-medium uppercase">
                    {String.fromCharCode(65 + index)}
                  </span>
                  <span className="flex-1">{option.text}</span>
                </button>
              </li>
            );
          })}
        </ul>

        <Link
          href={continueHref}
          prefetch={false}
          className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-accent transition-colors hover:underline"
        >
          {answered ? "Continue the quiz" : `Play all ${questionCount} questions`}
          <span aria-hidden>→</span>
        </Link>
      </div>

      {more.length ? (
        <div className="border-t border-border/60 bg-surface-muted/25 p-5 sm:p-6 lg:border-l lg:border-t-0">
          <p className="text-xs font-medium text-muted">More quizzes</p>
          <ul className="mt-3 divide-y divide-border/60">
            {more.slice(0, 5).map((entry) => (
              <li key={entry.href}>
                <Link
                  href={entry.href}
                  className="group -mx-2 flex items-center gap-2.5 rounded-md px-2 py-2 text-sm font-medium text-foreground transition-colors hover:bg-surface-muted/65 hover:text-accent"
                >
                  <QuizIcon src={entry.icon} label={entry.label} className="h-6 w-6 rounded-sm" />
                  <span className="min-w-0 flex-1 truncate">{entry.label}</span>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted/50 transition-colors group-hover:text-foreground" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
