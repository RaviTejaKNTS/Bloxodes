"use client";

import { useCallback, useState } from "react";

/**
 * Loads a component on demand. Call `request` on hover or focus to have it ready,
 * and again when it must open. A failed download is tried again by the next call.
 * `load` must be a stable function, defined outside the component.
 */
export function useLazyComponent<Component>(load: () => Promise<Component>) {
  const [component, setComponent] = useState<Component | null>(null);

  const request = useCallback(() => {
    load().then(
      (loaded) => setComponent(() => loaded),
      () => undefined
    );
  }, [load]);

  return [component, request] as const;
}
