"use client";

import type { ReactNode } from "react";
import { ConsentBanner } from "./ConsentBanner";
import { ConsentGate } from "./ConsentGate";
import { ConsentMode } from "./ConsentMode";
import { ConsentProvider } from "./ConsentProvider";

/** Holds ads and analytics back until the visitor allows them, and shows the banner. */
export function LocalConsent({ ads, analytics, children }: { ads: ReactNode; analytics: ReactNode; children: ReactNode }) {
  return (
    <ConsentProvider>
      <ConsentMode />
      <ConsentGate category="marketing">{ads}</ConsentGate>
      <ConsentGate category="analytics">{analytics}</ConsentGate>
      {children}
      <ConsentBanner />
    </ConsentProvider>
  );
}
