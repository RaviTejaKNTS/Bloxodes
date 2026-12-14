import { ReactNode } from "react";
import { Inter } from "next/font/google";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { RecentVisitTracker } from "@/components/RecentVisitTracker";
import { signedOutSidebarAccount } from "@/lib/site-navigation";
import styles from "@/components/shell.module.css";

type SiteShellProps = {
  children: ReactNode;
  topBar?: ReactNode;
};

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  fallback: ["Arial", "Helvetica", "system-ui", "sans-serif"]
});

export function SiteShell({ children, topBar }: SiteShellProps) {
  return (
    <div className={`${inter.className} min-h-svh`}>
      <a className={styles.skip} href="#content">
        Skip to content
      </a>
      <SiteHeader account={signedOutSidebarAccount} />
      <div className={styles.page}>
        {topBar}
        <main id="content" tabIndex={-1} className="min-w-0 flex-1 focus:outline-none">
          {children}
        </main>
        <SiteFooter />
      </div>
      <RecentVisitTracker />
    </div>
  );
}
