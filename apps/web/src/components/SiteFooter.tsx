import Link from "next/link";
import { SiteFeedbackButton } from "@/components/SiteFeedbackButton";
import { SiteLogo } from "@/components/SiteLogo";

const companyLinks = [
  { href: "/about", label: "About Us" },
  { href: "/browser-extension", label: "Browser Extension" },
  { href: "/contact", label: "Contact Us" },
  { href: "/how-we-gather-and-verify-codes", label: "How We Verify Codes" },
  { href: "/privacy-policy", label: "Privacy Policy" },
  { href: "/editorial-guidelines", label: "Editorial Guidelines" },
  { href: "/terms-of-service", label: "Terms of Service" },
  { href: "/account-deletion", label: "Account Deletion" },
  { href: "/disclaimer", label: "Disclaimer" }
];

const indexLinks = [
  { href: "/codes", label: "Codes" },
  { href: "/articles", label: "Articles" },
  { href: "/stats", label: "Stats" },
  { href: "/wiki", label: "Wiki" },
  { href: "/tools", label: "Tools" },
  { href: "/catalog", label: "Catalog" },
  { href: "/checklists", label: "Checklists" },
  { href: "/events", label: "Events" },
  { href: "/puzzles", label: "Puzzles" },
  { href: "/quizzes", label: "Quizzes" }
];

const topPageLinks = [
  { href: "/catalog/roblox-decal-ids", label: "Roblox Decal IDs" },
  { href: "/catalog/roblox-music-ids", label: "Roblox Music IDs" },
  { href: "/catalog/roblox-items-and-bundles/roblox-clothing/classic-shirts", label: "Roblox Classic Shirt Codes" },
  { href: "/catalog/roblox-mesh-ids", label: "Roblox Mesh IDs" },
  { href: "/catalog/free-roblox-items", label: "Free Roblox Items" },
  { href: "/maps/gta5", label: "GTA 5 Interactive Map" },
  { href: "/stats/games", label: "Most Popular Roblox Games" },
  { href: "/tools/roblox-profile-checker", label: "Roblox Profile Checker" }
];

function FooterLinkList({
  columns = false,
  links,
  feedback = false
}: {
  columns?: boolean;
  feedback?: boolean;
  links: Array<{ href: string; label: string }>;
}) {
  return (
    <ul className={columns ? "grid grid-cols-2 gap-x-6 gap-y-2" : "grid gap-2"}>
      {links.map((link) => (
        <li key={link.href}>
          <Link href={link.href} prefetch={false} className="text-sm font-medium text-muted transition-colors hover:text-foreground">
            {link.label}
          </Link>
        </li>
      ))}
      {feedback ? (
        <li>
          <SiteFeedbackButton />
        </li>
      ) : null}
    </ul>
  );
}

export function SiteFooter() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="mt-16 border-t border-border/70 bg-background">
      <div className="site-container grid gap-8 py-10 sm:grid-cols-2 lg:grid-cols-[1.25fr_1fr_1.15fr_1.15fr]">
        <section className="space-y-3">
          <SiteLogo className="h-8" />
          <p className="max-w-xs text-sm leading-relaxed text-muted">
            Live Roblox database with verified codes, game wikis, stats, and player tools.
          </p>
          <p className="pt-1 text-xs text-muted">
            © {currentYear} Bloxodes. Not affiliated with Roblox.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="mb-0 text-xs font-semibold text-foreground">Page Indexes</h2>
          <FooterLinkList columns links={indexLinks} />
        </section>

        <section className="space-y-3">
          <h2 className="mb-0 text-xs font-semibold text-foreground">Top Pages</h2>
          <FooterLinkList links={topPageLinks} />
        </section>

        <section className="space-y-3">
          <h2 className="mb-0 text-xs font-semibold text-foreground">Bloxodes</h2>
          <FooterLinkList columns links={companyLinks} feedback />
        </section>
      </div>
    </footer>
  );
}
