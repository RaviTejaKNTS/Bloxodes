"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ExternalLink, LogIn, LogOut, ShieldCheck, User } from "lucide-react";
import { signOut } from "@/app/(secure)/login/actions";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger
} from "@/components/ui/sheet";
import { type SidebarAccount } from "@/lib/site-navigation";
import { cn } from "@/lib/utils";
import styles from "@/components/shell.module.css";

type AccountSheetButtonProps = {
  account: SidebarAccount;
  className?: string;
  variant?: "icon" | "rail";
};

function getAccountName(account: SidebarAccount) {
  return account.signedIn ? account.label : "Account";
}

function AccountIcon({ account, compact = false }: { account: SidebarAccount; compact?: boolean }) {
  if (account.avatarUrl) {
    return (
      <img
        src={account.avatarUrl}
        alt=""
        aria-hidden="true"
        className={cn(
          "shrink-0 rounded-full border border-border/70 object-cover",
          compact ? "h-5 w-5" : "h-7 w-7"
        )}
        loading="lazy"
      />
    );
  }

  return <User aria-hidden className={compact ? styles.icon : "h-[18px] w-[18px]"} strokeWidth={1.75} />;
}

// Share one /api/account/avatar request and state across desktop rail and mobile header buttons.
// Resets when the last mounted shell button unmounts so sign-out/sign-in transitions stay fresh.
let sharedAccount: SidebarAccount | null = null;
let inflightAccountFetch: Promise<void> | null = null;
let initialAccountFetched = false;
let accountGeneration = 0;
const accountListeners = new Set<() => void>();

function notifyAccountListeners() {
  for (const listener of accountListeners) listener();
}

function resetSharedAccount() {
  accountGeneration += 1;
  sharedAccount = null;
  initialAccountFetched = false;
  inflightAccountFetch = null;
}

function subscribeAccount(listener: () => void) {
  accountListeners.add(listener);
  return () => {
    accountListeners.delete(listener);
    if (accountListeners.size === 0) {
      resetSharedAccount();
    }
  };
}

function getSharedAccountSnapshot() {
  return sharedAccount;
}

function getServerAccountSnapshot() {
  return null;
}

async function fetchSharedAccount(fallback: SidebarAccount, force = false) {
  if (!force && initialAccountFetched && !inflightAccountFetch) return;
  if (inflightAccountFetch) {
    await inflightAccountFetch;
    return;
  }
  const generation = accountGeneration;
  inflightAccountFetch = (async () => {
    try {
      const response = await fetch("/api/account/avatar", {
        cache: "no-store",
        credentials: "same-origin"
      });
      if (!response.ok || generation !== accountGeneration) return;

      const payload = (await response.json()) as {
        avatarUrl?: string | null;
        displayName?: string | null;
        signedIn?: boolean;
      };
      if (generation !== accountGeneration) return;

      initialAccountFetched = true;
      sharedAccount = payload.signedIn
        ? {
            avatarUrl: payload.avatarUrl ?? null,
            href: "/account",
            label: payload.displayName?.trim() || "Account",
            signedIn: true
          }
        : fallback;
      notifyAccountListeners();
    } catch {
      if (generation !== accountGeneration) return;
      sharedAccount = fallback;
      notifyAccountListeners();
    } finally {
      if (generation === accountGeneration) {
        inflightAccountFetch = null;
      }
    }
  })();
  await inflightAccountFetch;
}

export function AccountSheetButton({ account, className, variant = "icon" }: AccountSheetButtonProps) {
  const pathname = usePathname() ?? "/";
  const [returnPath, setReturnPath] = useState(pathname);
  const [open, setOpen] = useState(false);
  const syncedAccount = useSyncExternalStore(subscribeAccount, getSharedAccountSnapshot, getServerAccountSnapshot);
  const displayAccount = syncedAccount ?? account;

  const refreshAccount = useCallback(
    (force = false) => {
      void fetchSharedAccount(account, force);
    },
    [account]
  );

  useEffect(() => {
    setReturnPath(`${window.location.pathname}${window.location.search}`);
  }, [pathname]);

  useEffect(() => {
    refreshAccount(false);
  }, [refreshAccount]);

  useEffect(() => {
    if (open) refreshAccount(true);
  }, [open, refreshAccount]);

  const loginHref = `/auth/roblox/login?next=${encodeURIComponent(returnPath)}&source=${encodeURIComponent(returnPath)}`;
  const accountName = getAccountName(displayAccount);
  const ariaLabel = displayAccount.signedIn ? `Open account for ${accountName}` : "Open account sign in";
  const title = displayAccount.signedIn ? `Account: ${accountName}` : "Sign in";

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        {variant === "rail" ? (
          <button
            type="button"
            className={cn(styles.item, className)}
            aria-label={ariaLabel}
            title={title}
          >
            <AccountIcon account={displayAccount} compact />
            <span className={styles.label}>{displayAccount.signedIn ? accountName : "Account"}</span>
          </button>
        ) : (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className={cn(
              styles.iconButton,
              "hover:bg-sidebar-accent hover:text-foreground",
              displayAccount.avatarUrl ? "p-0" : "",
              className
            )}
            aria-label={ariaLabel}
            title={title}
          >
            <AccountIcon account={displayAccount} />
          </Button>
        )}
      </SheetTrigger>
      <SheetContent side="right" className="w-[min(24rem,_92vw)] overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{displayAccount.signedIn ? "Account" : "Sign in"}</SheetTitle>
          <SheetDescription>
            {displayAccount.signedIn
              ? "Your Bloxodes account is connected through Roblox."
              : "Use Roblox sign-in to save progress and keep account actions in one place."}
          </SheetDescription>
        </SheetHeader>

        {displayAccount.signedIn ? (
          <div className="mt-6 space-y-5">
            <div className="flex items-center gap-3 border-b border-border/60 pb-5">
              {displayAccount.avatarUrl ? (
                <Image
                  src={displayAccount.avatarUrl}
                  alt={accountName}
                  width={48}
                  height={48}
                  className="h-12 w-12 rounded-full border border-border/70 object-cover"
                />
              ) : (
                <div className="flex h-12 w-12 items-center justify-center rounded-md border border-border/70 bg-surface-muted text-muted">
                  <User aria-hidden className="h-5 w-5" />
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-foreground">{accountName}</p>
                <p className="text-xs text-muted">Signed in with Roblox</p>
              </div>
            </div>

            <div className="space-y-2">
              <Button asChild variant="outline" className="w-full justify-between">
                <Link href="/account" onClick={() => setOpen(false)}>
                  Account settings
                  <ExternalLink aria-hidden className="h-4 w-4" />
                </Link>
              </Button>
              <form action={signOut} onSubmit={resetSharedAccount}>
                <Button type="submit" variant="ghost" className="w-full justify-start text-muted-foreground">
                  <LogOut aria-hidden className="h-4 w-4" />
                  Sign out
                </Button>
              </form>
            </div>
          </div>
        ) : (
          <div className="mt-6 space-y-5">
            <div className="space-y-3 border-b border-border/60 pb-5">
              <div className="flex h-11 w-11 items-center justify-center rounded-md border border-border/70 bg-surface-muted text-muted">
                <ShieldCheck aria-hidden className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">Roblox-only login</p>
                <p className="text-sm leading-6 text-muted">
                  We send you through Roblox&apos;s official OAuth flow and return you to this page.
                </p>
              </div>
            </div>

            <Button asChild className="w-full">
              <Link href={loginHref}>
                <LogIn aria-hidden className="h-4 w-4" />
                Continue with Roblox
              </Link>
            </Button>

            <p className="text-xs leading-5 text-muted">
              We never ask for your Roblox password. By continuing, you agree to the{" "}
              <Link href="/terms-of-service" className="text-foreground hover:text-accent">
                Terms of Service
              </Link>{" "}
              and{" "}
              <Link href="/privacy-policy" className="text-foreground hover:text-accent">
                Privacy Policy
              </Link>
              .
            </p>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
