"use client";

import Script from "next/script";
import { TRACE_SCRIPT_SRC, TRACE_SITE_ID } from "@/config/trace";

// The tag tracks client-side route changes itself (it watches pushState and replaceState).
export function TraceAnalytics() {
  return (
    <Script
      id="trace-analytics"
      src={TRACE_SCRIPT_SRC}
      strategy="afterInteractive"
      data-site={TRACE_SITE_ID}
      data-domains="bloxodes.com,www.bloxodes.com"
      data-exclude-search="true"
    />
  );
}
