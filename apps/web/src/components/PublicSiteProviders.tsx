"use client";

import type { ReactNode } from "react";
import dynamic from "next/dynamic";
import Script from "next/script";
import { AnalyticsTracker } from "@/components/AnalyticsTracker";
import { GoogleAnalytics } from "@/components/GoogleAnalytics";
import { UmamiAnalytics } from "@/components/UmamiAnalytics";
import { UmamiEngagementTracker } from "@/components/UmamiEngagementTracker";
import { MEDIAVINE_SCRIPT_SRC } from "@/config/mediavine";
import { TraceAnalytics } from "@/components/TraceAnalytics";

// Off unless NEXT_PUBLIC_ENABLE_LOCAL_CONSENT is true, so it stays out of the main bundle.
const LocalConsent = dynamic(() => import("@/components/consent/LocalConsent").then((module) => module.LocalConsent));

type PublicSiteProvidersProps = {
  children: ReactNode;
  enableMediavine?: boolean;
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
  enableTrace = false,
  enableLocalConsent = false,
  googleAnalyticsId,
  umamiHostUrl,
  umamiWebsiteId
}: PublicSiteProvidersProps) {
  const ads = enableMediavine ? <MediavineScript /> : null;
  const analytics = (
    <>
      {googleAnalyticsId ? <GoogleAnalytics measurementId={googleAnalyticsId} /> : null}
      {umamiHostUrl && umamiWebsiteId ? (
        <>
          <UmamiAnalytics hostUrl={umamiHostUrl} websiteId={umamiWebsiteId} />
          <UmamiEngagementTracker />
        </>
      ) : null}
      {enableTrace ? <TraceAnalytics /> : null}
    </>
  );

  if (enableLocalConsent) {
    return (
      <LocalConsent ads={ads} analytics={analytics}>
        <AnalyticsTracker />
        {children}
      </LocalConsent>
    );
  }

  return (
    <>
      {ads}
      {analytics}
      <AnalyticsTracker />
      {children}
    </>
  );
}
