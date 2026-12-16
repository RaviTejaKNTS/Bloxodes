"use client";

import { useRobloxImage } from "@/hooks/use-roblox-image";
import { cn } from "@/lib/utils";

const DEFAULT_FALLBACK = "/Bloxodes.png";

function resolveSrc(src?: string | null): string | null {
  if (!src) return null;
  const trimmed = src.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("data:")) return trimmed;
  return trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
}

type CardImageProps = {
  src?: string | null;
  alt: string;
  /** Eager-load + decode for above-the-fold (LCP) cards. */
  priority?: boolean;
  /** Image used when src is missing or fails to load. */
  fallback?: string;
  /** Widest the image is drawn, in device pixels. Small slots get a smaller Roblox file. */
  maxWidth?: number;
  className?: string;
};

/**
 * Single image pipeline for every card. The app runs next/image with
 * `unoptimized: true`, so a plain <img> behaves identically while letting us
 * fall back to the site OG image when a remote thumbnail 404s.
 */
export function CardImage({ src, alt, priority, fallback = DEFAULT_FALLBACK, maxWidth, className }: CardImageProps) {
  const image = useRobloxImage(resolveSrc(src), maxWidth);

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={image.imageRef}
      src={image.src ?? fallback}
      alt={alt}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : undefined}
      decoding="async"
      className={cn("h-full w-full object-cover", className)}
      onError={image.onError}
    />
  );
}
