import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";
import styles from "@/components/shell.module.css";

/**
 * Bloxodes brand logo using the real wordmark and app icon artwork:
 * - variant="full": theme-switched cursive wordmark (mobile top bar, footer, interactive maps).
 * - variant="rail": real cube+gamepad app icon when collapsed, cross-fading to the real wordmark on rail expand.
 */
export function SiteLogo({
  className = "h-8",
  variant = "full"
}: {
  className?: string;
  variant?: "full" | "rail";
}) {
  if (variant === "rail") {
    return (
      <Link href="/" aria-label="Bloxodes home" className={styles.brand}>
        <Image
          src="/android-chrome-192x192.png"
          alt=""
          width={192}
          height={192}
          priority
          className={styles.brandMark}
        />
        <Image
          src="/Bloxodes-dark.png"
          alt="Bloxodes"
          width={948}
          height={319}
          priority
          className={cn(styles.brandWordmark, styles.onDark)}
        />
        <Image
          src="/Bloxodes-light.png"
          alt="Bloxodes"
          width={948}
          height={319}
          loading="lazy"
          fetchPriority="low"
          className={cn(styles.brandWordmark, styles.onLight)}
        />
      </Link>
    );
  }

  return (
    <Link
      href="/"
      className="inline-flex items-center transition-opacity hover:opacity-85"
      aria-label="Bloxodes home"
    >
      <Image
        src="/Bloxodes-dark.png"
        alt="Bloxodes"
        width={948}
        height={319}
        priority
        className={cn("hidden w-auto shrink-0 dark:block", className)}
      />
      <Image
        src="/Bloxodes-light.png"
        alt="Bloxodes"
        width={948}
        height={319}
        loading="lazy"
        fetchPriority="low"
        className={cn("block w-auto shrink-0 dark:hidden", className)}
      />
    </Link>
  );
}
