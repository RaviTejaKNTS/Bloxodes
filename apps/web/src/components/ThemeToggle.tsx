"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { trackEvent } from "@/lib/analytics";
import { updateThemePreference } from "@/app/actions/preferences";
import { THEME_COOKIE, type Theme, normalizeTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";
import styles from "@/components/shell.module.css";

function readThemeCookie(): Theme | null {
  if (typeof document === "undefined") return null;
  const cookie = document.cookie
    .split("; ")
    .find((row) => row.startsWith(`${THEME_COOKIE}=`));
  if (!cookie) return null;
  const value = decodeURIComponent(cookie.split("=").slice(1).join("="));
  return normalizeTheme(value);
}

function resolvePreferredTheme(): Theme {
  if (typeof document === "undefined") {
    return "dark";
  }

  const rootTheme = normalizeTheme(document.documentElement.dataset.theme ?? null);
  if (rootTheme) return rootTheme;

  return readThemeCookie() ?? "dark";
}

function applyTheme(theme: Theme) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  root.dataset.theme = theme;
}

type ThemeToggleProps = {
  className?: string;
  variant?: "icon" | "rail" | "sheet";
};

export function ThemeToggle({ className, variant = "icon" }: ThemeToggleProps) {
  const [theme, setTheme] = useState<Theme>("dark");

  useEffect(() => {
    const preferred = resolvePreferredTheme();
    setTheme(preferred);
    applyTheme(preferred);
    // Keep desktop rail and mobile sheet toggles in sync.
    const observer = new MutationObserver(() => {
      const current = normalizeTheme(document.documentElement.dataset.theme ?? null);
      if (current) setTheme(current);
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);

  const toggleTheme = () => {
    const next = theme === "light" ? "dark" : "light";
    setTheme(next);
    applyTheme(next);
    document.cookie = `${THEME_COOKIE}=${encodeURIComponent(next)}; path=/; max-age=31536000`;
    void updateThemePreference(next).catch(() => null);
    trackEvent("theme_toggle", { theme: next });
  };

  const label = theme === "light" ? "Switch to dark mode" : "Switch to light mode";

  if (variant === "rail" || variant === "sheet") {
    const rowClass = variant === "rail" ? styles.item : styles.sheetItem;
    const labelClass = variant === "rail" ? styles.label : "truncate";
    return (
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={label}
        title={label}
        className={cn(rowClass, className)}
      >
        <span className={styles.themeDarkOnly}>
          <Sun aria-hidden className={styles.icon} strokeWidth={1.75} />
          <span className={labelClass}>Light mode</span>
        </span>
        <span className={styles.themeLightOnly}>
          <Moon aria-hidden className={styles.icon} strokeWidth={1.75} />
          <span className={labelClass}>Dark mode</span>
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex h-9 w-9 items-center justify-center rounded-md border border-border/70 bg-surface text-muted transition-colors hover:bg-surface-muted hover:text-foreground",
        className
      )}
    >
      <span className="sr-only">{label}</span>
      <Sun aria-hidden className={cn("h-4 w-4", styles.themeIconDarkOnly)} strokeWidth={1.75} />
      <Moon aria-hidden className={cn("h-4 w-4", styles.themeIconLightOnly)} strokeWidth={1.75} />
    </button>
  );
}
