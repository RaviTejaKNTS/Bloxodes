"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLazyComponent } from "@/hooks/use-lazy-component";
import { loadClientSession, useClientSession } from "@/lib/auth/client-session";
import { type SidebarAccount } from "@/lib/site-navigation";
import { cn } from "@/lib/utils";
import styles from "@/components/shell.module.css";

type AccountSheetButtonProps = {
  account: SidebarAccount;
  className?: string;
  variant?: "icon" | "rail";
};

const loadPanel = () => import("@/components/AccountSheetPanel").then((module) => module.AccountSheetPanel);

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

export function AccountSheetButton({ account, className, variant = "icon" }: AccountSheetButtonProps) {
  const pathname = usePathname() ?? "/";
  const [returnPath, setReturnPath] = useState(pathname);
  const [open, setOpen] = useState(false);
  const [Panel, requestPanel] = useLazyComponent(loadPanel);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const session = useClientSession();
  const displayAccount: SidebarAccount = session.signedIn
    ? {
        avatarUrl: session.avatarUrl,
        href: "/account",
        label: session.displayName?.trim() || "Account",
        signedIn: true
      }
    : account;

  useEffect(() => {
    setReturnPath(`${window.location.pathname}${window.location.search}`);
  }, [pathname]);

  const loginHref = `/auth/roblox/login?next=${encodeURIComponent(returnPath)}&source=${encodeURIComponent(returnPath)}`;
  const accountName = getAccountName(displayAccount);

  const triggerProps = {
    ref: triggerRef,
    type: "button",
    "aria-label": displayAccount.signedIn ? `Open account for ${accountName}` : "Open account sign in",
    "aria-haspopup": "dialog",
    "aria-expanded": open,
    "data-state": open ? "open" : "closed",
    title: displayAccount.signedIn ? `Account: ${accountName}` : "Sign in",
    onPointerEnter: requestPanel,
    onFocus: requestPanel,
    onClick: () => {
      requestPanel();
      setOpen(true);
      void loadClientSession({ force: true });
    }
  } as const;

  return (
    <>
      {variant === "rail" ? (
        <button {...triggerProps} className={cn(styles.item, className)}>
          <AccountIcon account={displayAccount} compact />
          <span className={styles.label}>{displayAccount.signedIn ? accountName : "Account"}</span>
        </button>
      ) : (
        <Button
          {...triggerProps}
          variant="ghost"
          size="icon"
          className={cn(
            styles.iconButton,
            "hover:bg-sidebar-accent hover:text-foreground",
            displayAccount.avatarUrl ? "p-0" : "",
            className
          )}
        >
          <AccountIcon account={displayAccount} />
        </Button>
      )}
      {Panel ? (
        <Panel
          account={displayAccount}
          accountName={accountName}
          loginHref={loginHref}
          open={open}
          onOpenChange={setOpen}
          triggerRef={triggerRef}
        />
      ) : null}
    </>
  );
}
