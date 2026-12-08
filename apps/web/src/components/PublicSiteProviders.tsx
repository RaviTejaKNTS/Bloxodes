"use client";

import type { ReactNode } from "react";
import Script from "next/script";
import dynamic from "next/dynamic";
import { AnalyticsTracker } from "@/components/AnalyticsTracker";
import { GoogleAnalytics } from "@/components/GoogleAnalytics";
import { UmamiAnalytics } from "@/components/UmamiAnalytics";
import { UmamiEngagementTracker } from "@/components/UmamiEngagementTracker";
import { ConsentBanner } from "@/components/consent/ConsentBanner";
import { ConsentGate } from "@/components/consent/ConsentGate";
import { ConsentMode } from "@/components/consent/ConsentMode";
import { ConsentProvider } from "@/components/consent/ConsentProvider";
import { MEDIAVINE_SCRIPT_SRC } from "@/config/mediavine";
import { TraceAnalytics } from "@/components/TraceAnalytics";

// Nitro code is its own chunk, fetched only by a Nitro build (NEXT_PUBLIC_AD_PROVIDER=nitro).
const NitroAds = dynamic(() => import("@/components/ads/NitroAds").then((mod) => mod.NitroAds), {
  ssr: false
});

type PublicSiteProvidersProps = {
  children: ReactNode;
  enableMediavine?: boolean;
  enableNitro?: boolean;
  nitroDemo?: boolean;
  enableTrace?: boolean;
  enableLocalConsent?: boolean;
  googleAnalyticsId?: string;
  umamiHostUrl?: string;
  umamiWebsiteId?: string;
};

// Mediavine asks hydrated sites to run its wrapper after the page has rendered; an earlier
// start lets it edit #article-body before React hydrates, which breaks hydration and drops ads.
function MediavineScript() {
  return (
    <Script
      id="mediavine-script"
      type="text/javascript"
      async
      strategy="afterInteractive"
      src={MEDIAVINE_SCRIPT_SRC}
      data-noptimize="1"
      data-cfasync="false"
    />
  );
}

export function PublicSiteProviders({
  children,
  enableMediavine = false,
  enableNitro = false,
  nitroDemo = false,
  enableTrace = false,
  enableLocalConsent = false,
  googleAnalyticsId,
  umamiHostUrl,
  umamiWebsiteId
}: PublicSiteProvidersProps) {
  const umamiAnalytics =
    umamiHostUrl && umamiWebsiteId ? (
      <>
        <UmamiAnalytics hostUrl={umamiHostUrl} websiteId={umamiWebsiteId} />
        <UmamiEngagementTracker />
      </>
    ) : null;

  return (
    <ConsentProvider>
      {enableLocalConsent ? <ConsentMode /> : null}
      {enableMediavine ? (
        enableLocalConsent ? (
          <ConsentGate category="marketing">
            <MediavineScript />
          </ConsentGate>
        ) : (
          <MediavineScript />
        )
      ) : null}
      {enableNitro ? (
        enableLocalConsent ? (
          <ConsentGate category="marketing">
            <NitroAds demo={nitroDemo} />
          </ConsentGate>
        ) : (
          <NitroAds demo={nitroDemo} />
        )
      ) : null}
      {googleAnalyticsId ? (
        enableLocalConsent ? (
          <ConsentGate category="analytics">
            <GoogleAnalytics measurementId={googleAnalyticsId} />
          </ConsentGate>
        ) : (
          <GoogleAnalytics measurementId={googleAnalyticsId} />
        )
      ) : null}
      {umamiAnalytics ? (
        enableLocalConsent ? <ConsentGate category="analytics">{umamiAnalytics}</ConsentGate> : umamiAnalytics
      ) : null}
      {enableTrace ? (
        enableLocalConsent ? (
          <ConsentGate category="analytics">
            <TraceAnalytics />
          </ConsentGate>
        ) : (
          <TraceAnalytics />
        )
      ) : null}
      <AnalyticsTracker />
      {children}
      {enableLocalConsent ? <ConsentBanner /> : null}
    </ConsentProvider>
  );
}
