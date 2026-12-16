"use client";

import type { ReactNode } from "react";
import { useRobloxImage } from "@/hooks/use-roblox-image";

// Keep failed CDN icons out of the DOM. A new URL is tried automatically.
export function RemoteIcon({ src, alt, size, fallback, className, loading = "lazy" }: {
  src?: string | null;
  alt: string;
  size: number;
  fallback: ReactNode;
  className?: string;
  loading?: "eager" | "lazy";
}) {
  const image = useRobloxImage(src, size * 2);
  if (!image.src) return <>{fallback}</>;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img ref={image.imageRef} src={image.src} alt={alt} width={size} height={size} loading={loading} decoding="async"
      className={className} onError={image.onError} />
  );
}
