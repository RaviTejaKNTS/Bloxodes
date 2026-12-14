import { ReactNode } from "react";
import { PublicSiteProviders } from "@/components/PublicSiteProviders";
import { SiteShell } from "@/components/SiteShell";
import { AD_PROVIDER, NITRO_DEMO, selectAdScripts } from "@/config/ad-provider";
import { SITE_URL, organizationJsonLd, siteJsonLd } from "@/lib/seo";

export const revalidate = 3600;

export default function SiteLayout({ children }: { children: ReactNode }) {
  const googleAnalyticsId = process.env.NEXT_PUBLIC_GOOGLE_ANALYTICS_ID;
  const umamiHostUrl = process.env.NEXT_PUBLIC_UMAMI_HOST_URL;
  const umamiWebsiteId = process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID;
  const isProduction = process.env.NODE_ENV === "production";
  const enableLocalConsent = process.env.NEXT_PUBLIC_ENABLE_LOCAL_CONSENT === "true";
  // Unset NEXT_PUBLIC_AD_PROVIDER keeps Mediavine, so the live build is unchanged. Nitro props
  // are passed only to a Nitro build, so the Mediavine page payload stays byte-identical.
  const adScripts = selectAdScripts(AD_PROVIDER, isProduction);
  const structuredData = JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [siteJsonLd({ siteUrl: SITE_URL }), organizationJsonLd({ siteUrl: SITE_URL })]
  });

  return (
    <PublicSiteProviders
      googleAnalyticsId={googleAnalyticsId}
      umamiHostUrl={umamiHostUrl}
      umamiWebsiteId={umamiWebsiteId}
      enableMediavine={adScripts.mediavine}
      {...(adScripts.nitro ? { enableNitro: true, nitroDemo: NITRO_DEMO } : {})}
      enableTrace={isProduction}
      enableLocalConsent={enableLocalConsent}
    >
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structuredData }} />
      <SiteShell>{children}</SiteShell>
    </PublicSiteProviders>
  );
}
