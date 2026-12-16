"use client";

import type { RefObject } from "react";
import Image from "next/image";
import Link from "next/link";
import { ExternalLink, LogIn, LogOut, ShieldCheck, User } from "lucide-react";
import { signOut } from "@/app/(secure)/login/actions";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { forgetClientSession } from "@/lib/auth/client-session";
import type { SidebarAccount } from "@/lib/site-navigation";

type AccountSheetPanelProps = {
  account: SidebarAccount;
  accountName: string;
  loginHref: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  triggerRef: RefObject<HTMLButtonElement>;
};

/** Loaded by AccountSheetButton the first time someone reaches for it. */
export function AccountSheetPanel({ account, accountName, loginHref, open, onOpenChange, triggerRef }: AccountSheetPanelProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-[min(24rem,_92vw)] overflow-y-auto"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          triggerRef.current?.focus();
        }}
      >
        <SheetHeader>
          <SheetTitle>{account.signedIn ? "Account" : "Sign in"}</SheetTitle>
          <SheetDescription>
            {account.signedIn
              ? "Your Bloxodes account is connected through Roblox."
              : "Use Roblox sign-in to save progress and keep account actions in one place."}
          </SheetDescription>
        </SheetHeader>

        {account.signedIn ? (
          <div className="mt-6 space-y-5">
            <div className="flex items-center gap-3 border-b border-border/60 pb-5">
              {account.avatarUrl ? (
                <Image
                  src={account.avatarUrl}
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
                <Link href="/account" onClick={() => onOpenChange(false)}>
                  Account settings
                  <ExternalLink aria-hidden className="h-4 w-4" />
                </Link>
              </Button>
              <form action={signOut} onSubmit={forgetClientSession}>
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
              <Link href={loginHref} prefetch={false} onClick={forgetClientSession}>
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
