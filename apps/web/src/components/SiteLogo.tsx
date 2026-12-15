import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";
import styles from "@/components/shell.module.css";

type WordmarkProps = {
  className: string;
  loading?: "eager" | "lazy";
};

// The PNG originals stay in public/ for metadata, JSON-LD and the manifest.
function DarkWordmark({ className, loading = "lazy" }: WordmarkProps) {
  return <Image src="/Bloxodes-dark.webp" alt="Bloxodes" width={360} height={121} loading={loading} className={className} />;
}

function LightWordmark({ className, loading = "lazy" }: WordmarkProps) {
  return <Image src="/Bloxodes-light.webp" alt="Bloxodes" width={360} height={121} loading={loading} className={className} />;
}

/**
 * Bloxodes brand logo using the real wordmark and app icon artwork:
 * - variant="full": theme-switched cursive wordmark (mobile top bar, footer, interactive maps).
 * - variant="rail": real cube+gamepad app icon when collapsed, cross-fading to the real wordmark on rail expand.
 *
 * Set `eager` only where the logo is visible on first paint. The wordmark for the other theme always loads lazily.
 */
export function SiteLogo({
  className = "h-8",
  variant = "full",
  eager = false
}: {
  className?: string;
  variant?: "full" | "rail";
  eager?: boolean;
}) {
  if (variant === "rail") {
    return (
      <Link href="/" aria-label="Bloxodes home" className={styles.brand}>
        <Image
          src="/bloxodes-mark.webp"
          alt=""
          width={96}
          height={96}
          loading="eager"
          className={styles.brandMark}
        />
        <DarkWordmark className={cn(styles.brandWordmark, styles.onDark)} />
        <LightWordmark className={cn(styles.brandWordmark, styles.onLight)} />
      </Link>
    );
  }

  return (
    <Link
      href="/"
      className="inline-flex items-center transition-opacity hover:opacity-85"
      aria-label="Bloxodes home"
    >
      <DarkWordmark loading={eager ? "eager" : "lazy"} className={cn("hidden w-auto shrink-0 dark:block", className)} />
      <LightWordmark className={cn("block w-auto shrink-0 dark:hidden", className)} />
    </Link>
  );
}
