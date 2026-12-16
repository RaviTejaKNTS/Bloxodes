"use client";

import Image from "next/image";
import { useRobloxImage } from "@/hooks/use-roblox-image";

export function RobloxCatalogItemImage({ src, alt }: { src: string | null; alt: string }) {
  const image = useRobloxImage(src);

  if (!image.src) {
    return (
      <div className="flex h-full w-full items-center justify-center text-muted/50" aria-hidden>
        <svg viewBox="0 0 24 24" className="h-10 w-10" fill="none" stroke="currentColor" strokeWidth="1.5">
          <rect x="4.5" y="4.5" width="15" height="15" rx="3" />
          <path d="m8 15 2.6-2.6a1.4 1.4 0 0 1 2 0L16 15" />
          <path d="M9 9.5h.01" />
        </svg>
      </div>
    );
  }

  return (
    <Image
      ref={image.imageRef}
      src={image.src}
      alt={alt}
      fill
      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
      className="object-contain p-3"
      unoptimized
      onError={image.onError}
    />
  );
}
