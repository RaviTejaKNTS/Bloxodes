"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, RotateCcw } from "lucide-react";
import type { Code } from "@/lib/db";
import { cleanRewardsText, isCodeNew } from "@/lib/code-utils";
import { trackEvent } from "@/lib/analytics";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  canMigrateLocalCodeProgress,
  claimLocalCodeProgressOwner,
  hasMigratedLocalCodeProgress,
  loadAccountCodeProgress,
  markLocalCodeProgressMigrated,
  prepareAnonymousCodeProgress,
  readLocalCodeProgress,
  saveAccountCodeProgress,
  updateAccountCodeProgress,
  useCodeProgressSession,
  writeLocalCodeProgress
} from "@/lib/code-progress-client";
import { loadUntilAnswered, ProgressEdits } from "@/lib/progress-edits";
import { CopyCodeButton } from "./CopyCodeButton";

type Props = {
  codes: Code[];
  gameName: string;
  gameSlug: string;
  lastUpdatedLabel: string;
  lastCheckedLabel: string;
  lastCheckedRelativeLabel?: string | null;
  nowMs: number;
};

/** `owner` is whose used codes these are: an account, null for signed out, undefined before the first answer. */
type UsedCodes = {
  owner: string | null | undefined;
  codes: Set<string>;
};

type EnrichedCode = Code & {
  rewardText: string | null;
  isNew: boolean;
  addedAtLabel: string | null;
};

export function ActiveCodes({
  codes,
  gameName,
  gameSlug,
  lastUpdatedLabel,
  lastCheckedLabel,
  lastCheckedRelativeLabel,
  nowMs
}: Props) {
  const [used, setUsed] = useState<UsedCodes>(() => ({ owner: undefined, codes: new Set() }));
  const [edits] = useState(() => new ProgressEdits());
  useEffect(() => () => edits.detach(), [edits]);
  const session = useCodeProgressSession();
  const usedRef = useRef(used);
  // True once the owner's saved codes are on screen. Until then clicks wait in `edits`.
  const progressReadyRef = useRef(false);
  const usedCodes = used.codes;

  const show = useCallback((codes: Iterable<string>, owner = usedRef.current.owner) => {
    usedRef.current = { owner, codes: new Set(codes) };
    setUsed(usedRef.current);
  }, []);

  useEffect(() => {
    edits.discard();
    progressReadyRef.current = false;
    if (usedRef.current.owner === undefined && !usedRef.current.codes.size) return;
    usedRef.current = { owner: undefined, codes: new Set() };
    setUsed(usedRef.current);
  }, [edits, gameName, gameSlug]);

  useEffect(() => {
    progressReadyRef.current = false;
    if (session.status !== "ready") return;

    const { userId } = session;
    const previousOwner = usedRef.current.owner;
    // Another account took over. Never save the previous account's clicks to it.
    if (previousOwner !== undefined && previousOwner !== userId) edits.discard();
    if (userId) edits.bind(userId, `codes:${gameSlug}`);
    if (previousOwner !== userId) {
      // The browser copy can belong to the account that was signed in before.
      const localAllowed = !userId || canMigrateLocalCodeProgress(userId, gameSlug);
      show(edits.applyTo(localAllowed ? readLocalCodeProgress(gameSlug, gameName) : []), userId);
    }

    let cancelled = false;
    let stopLoading: (() => void) | undefined;

    const finish = () => {
      writeLocalCodeProgress(gameSlug, gameName, Array.from(usedRef.current.codes));
      progressReadyRef.current = true;
    };

    function loadAnonymous() {
      prepareAnonymousCodeProgress(gameSlug);
      show(edits.applyTo(readLocalCodeProgress(gameSlug, gameName)));
      edits.discard();
      finish();
    }

    async function mergeAccount(accountUserId: string, accountUsedCodes: string[]) {
      const localUsedCodes =
        canMigrateLocalCodeProgress(accountUserId, gameSlug) &&
        !hasMigratedLocalCodeProgress(accountUserId, gameSlug)
          ? readLocalCodeProgress(gameSlug, gameName)
          : [];
      const savedCodes = new Set([...accountUsedCodes, ...localUsedCodes]);
      show(edits.applyTo(savedCodes));

      // One save for everything that waited. Codes clicked during a save go into the next one.
      let needsSave = savedCodes.size !== accountUsedCodes.length;
      while (needsSave || edits.waiting) {
        const mark = edits.mark();
        const saved = await saveAccountCodeProgress(gameSlug, Array.from(usedRef.current.codes), accountUserId);
        if (cancelled) return;
        if (!saved) break;
        edits.confirm(mark);
        needsSave = false;
      }
      if (!needsSave) markLocalCodeProgressMigrated(accountUserId, gameSlug);
      claimLocalCodeProgressOwner(accountUserId, gameSlug);
      finish();
    }

    function loadProgress() {
      progressReadyRef.current = false;
      if (!userId) {
        loadAnonymous();
        return;
      }
      stopLoading = loadUntilAnswered(
        () => loadAccountCodeProgress(gameSlug, userId),
        (accountUsedCodes) => void mergeAccount(userId, accountUsedCodes)
      );
    }

    loadProgress();

    const refresh = () => {
      // Until progress is ready, a read or its save is already on the way.
      if (document.visibilityState === "visible" && progressReadyRef.current) loadProgress();
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);

    return () => {
      cancelled = true;
      stopLoading?.();
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [edits, gameName, gameSlug, session.status, session.userId, show]);

  const enriched = useMemo<EnrichedCode[]>(() => {
    return codes.map((code) => {
      const rewardText = cleanRewardsText(code.rewards_text);
      const isNew = isCodeNew(code, nowMs);
      const addedAtLabel = code.first_seen_at
        ? new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(
            new Date(code.first_seen_at)
          )
        : null;
      return { ...code, rewardText, isNew, addedAtLabel };
    });
  }, [codes, nowMs]);

  function saveUsed(code: string, isUsed: boolean) {
    const { owner, codes } = usedRef.current;
    if (owner === null) {
      // Signed-out codes stay in this browser, so save them now even while the session is checked again.
      writeLocalCodeProgress(gameSlug, gameName, Array.from(codes));
      return;
    }

    edits.set(code, isUsed);
    if (!owner || !progressReadyRef.current) return;
    writeLocalCodeProgress(gameSlug, gameName, Array.from(codes));
    const mark = edits.mark();
    void updateAccountCodeProgress(gameSlug, code, isUsed, owner).then((savedCodes) => {
      // A read that is running now may have missed this save. The click then stays queued to go on top of it.
      if (!savedCodes || usedRef.current.owner !== owner || !progressReadyRef.current) return;
      edits.confirm(mark, code);
      // A newer click or another account's visit makes this answer out of date.
      if (edits.mark() !== mark) return;
      claimLocalCodeProgressOwner(owner, gameSlug);
      show(edits.applyTo(savedCodes));
      writeLocalCodeProgress(gameSlug, gameName, Array.from(usedRef.current.codes));
    });
  }

  function setCodeUsed(code: string, isUsed: boolean) {
    // Copying takes a moment. Drop the click if another account took over since.
    if (used.owner !== undefined && used.owner !== usedRef.current.owner) return;
    const next = new Set(usedRef.current.codes);
    if (next.has(code) === isUsed) return;
    if (isUsed) next.add(code);
    else next.delete(code);
    show(next);
    saveUsed(code, isUsed);
    trackEvent("code_mark_used", { game_slug: gameSlug, code, used: isUsed });
  }

  return (
    <Card className="overflow-hidden rounded-lg border-border/70 bg-card shadow-none" id="active-codes">
      <CardHeader className="border-b border-border/60 px-4 py-4 sm:px-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <CardTitle className="text-xl leading-tight text-foreground sm:text-2xl">
              Active {gameName} Codes
            </CardTitle>
            <p className="flex items-center gap-1.5 text-sm leading-5 text-muted-foreground">
              <Check className="h-3.5 w-3.5 shrink-0" aria-hidden />
              <span>
                Checked and verified on {lastCheckedLabel}
                {lastCheckedRelativeLabel ? <span> ({lastCheckedRelativeLabel})</span> : null}
              </span>
            </p>
          </div>
          <Badge variant="secondary" className="shrink-0 rounded-md px-2 py-1 text-xs">
            {codes.length} active
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-2 p-3 sm:p-4">
        {enriched.length === 0 ? (
          <div className="flex flex-col gap-3 rounded-md border border-border/60 bg-muted/20 px-4 py-4 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <p className="font-semibold text-foreground">No active codes right now</p>
              <p>
                We have not confirmed any working codes at the moment. Check back soon for the next drop.
              </p>
            </div>
            <Badge variant="outline" className="shrink-0 rounded-md text-[11px] uppercase tracking-[0.12em]">
              Waiting for updates
            </Badge>
          </div>
        ) : (
          <div className="divide-y divide-border/60 overflow-hidden rounded-md border border-border/60">
            {enriched.map((code, index) => {
              const isUsed = usedCodes.has(code.code);
              const displayReward = code.rewardText
                ? (/this code gives you/i.test(code.rewardText) ? code.rewardText : `You get ${code.rewardText}`)
                : null;
              return (
                <article
                  key={code.id}
                  className={`bg-card ${isUsed ? "opacity-70" : ""}`}
                >
                  <div className="grid gap-3 px-3 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:px-4">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-md bg-muted/30 text-xs font-medium text-muted-foreground">
                        {index + 1}
                      </span>
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                          <code
                            className={`font-mono text-base font-semibold tracking-[0.08em] sm:text-lg ${
                              isUsed ? "line-through text-muted" : "text-foreground"
                            }`}
                          >
                            {code.code}
                          </code>
                          {code.isNew ? (
                            <Badge className="rounded-md px-1.5 py-0 text-[10px] uppercase tracking-[0.12em]">
                              New
                            </Badge>
                          ) : null}
                          {code.level_requirement != null ? (
                            <Badge variant="outline" className="rounded-md px-1.5 py-0 text-[10px]">
                              Level {code.level_requirement}+
                            </Badge>
                          ) : null}
                        </div>
                        <p className={`text-sm leading-5 ${isUsed ? "line-through text-muted" : "text-muted-foreground"}`}>
                          {displayReward ?? "No reward listed yet."}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-col items-start gap-2 pl-10 sm:items-end sm:pl-0 sm:[&>*]:whitespace-nowrap">
                      <div className="flex flex-row items-center justify-end gap-2">
                        {isUsed ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            onClick={() => setCodeUsed(code.code, false)}
                            className="order-1 h-8 w-8 text-muted-foreground"
                            aria-label={`Uncheck code ${code.code}`}
                            title="Uncheck code"
                          >
                            <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                          </Button>
                        ) : null}
                        <div className="order-2">
                          <CopyCodeButton
                            code={code.code}
                            tone="accent"
                            onCopySuccess={() => setCodeUsed(code.code, true)}
                            analytics={{
                              event: "copy_code",
                              params: {
                                game_slug: gameSlug,
                                code: code.code,
                                is_new: code.isNew,
                                status: "active"
                              }
                            }}
                          />
                        </div>
                      </div>
                      {code.addedAtLabel ? (
                        <span className="text-[11px] font-medium text-muted-foreground">
                          Added {code.addedAtLabel}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
