"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { optimizeRobloxCdnImageUrl } from "@/lib/roblox-image";

/**
 * Picks the URL for a rendered image: the smaller Roblox WebP first, then the
 * stored URL if that fails. `src` is null once both have failed or none was given.
 * Put `imageRef` and `onError` on the image.
 */
export function useRobloxImage(src: string | null | undefined, maxWidth?: number) {
  const [failedUrls, setFailedUrls] = useState<readonly string[]>([]);
  const imageRef = useRef<HTMLImageElement>(null);

  const candidates = [optimizeRobloxCdnImageUrl(src, { maxWidth }), src];
  const current = candidates.find((url): url is string => Boolean(url) && !failedUrls.includes(url as string)) ?? null;

  const markFailed = useCallback((url: string | null) => {
    if (url) setFailedUrls((urls) => (urls.includes(url) ? urls : [...urls, url]));
  }, []);

  useEffect(() => {
    const image = imageRef.current;
    // The CDN error may have fired before hydration attached onError.
    if (image?.complete && image.naturalWidth === 0) markFailed(image.getAttribute("src"));
  }, [markFailed]);

  return { src: current, imageRef, onError: () => markFailed(current) };
}
