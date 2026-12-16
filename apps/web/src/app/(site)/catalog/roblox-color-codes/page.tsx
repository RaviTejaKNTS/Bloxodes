import { finalizeCatalogMetadata } from "@/lib/catalog-metadata";
import type { Metadata } from "next";
import "@/styles/article-content.css";
import { renderMarkdown } from "@/lib/markdown";
import { CATALOG_DESCRIPTION, SITE_NAME, resolveSeoTitle, buildAlternates } from "@/lib/seo";
import { getCatalogPageContentByCodes } from "@/lib/catalog";
import {
  CANONICAL,
  loadRobloxColorCodesPageData,
  renderRobloxColorCodesPage,
  type CatalogContentHtml
} from "./page-data";
import { sortOrderedContentEntries } from "@/lib/page-content";

export const revalidate = 21600;

const CATALOG_CODE_CANDIDATES = ["roblox-color-codes"];

async function buildCatalogContent(): Promise<{ contentHtml: CatalogContentHtml | null }> {
  const catalog = await getCatalogPageContentByCodes(CATALOG_CODE_CANDIDATES);
  if (!catalog) {
    return { contentHtml: null };
  }

  const introHtml = catalog.intro_md ? await renderMarkdown(catalog.intro_md, { paragraphizeLineBreaks: true }) : "";
  const howHtml = catalog.how_it_works_md ? await renderMarkdown(catalog.how_it_works_md, { paragraphizeLineBreaks: true }) : "";

  const descriptionEntries = sortOrderedContentEntries(catalog.description_json ?? {});
  const descriptionHtml = await Promise.all(
    descriptionEntries.map(async ([key, value]) => ({
      key,
      html: await renderMarkdown(value ?? "", { paragraphizeLineBreaks: true })
    }))
  );

  const faqEntries = Array.isArray(catalog.faq_json) ? catalog.faq_json : [];
  const faqHtml = await Promise.all(
    faqEntries.map(async (entry) => ({
      q: entry.q,
      a: await renderMarkdown(entry.a ?? "", { paragraphizeLineBreaks: true })
    }))
  );

  return {
    contentHtml: {
      id: catalog.id ?? null,
      title: catalog.title ?? null,
      introHtml,
      howHtml,
      descriptionHtml,
      faqHtml,
      publishedAt: catalog.published_at ?? catalog.created_at ?? null,
      updatedAt: catalog.content_updated_at ?? catalog.updated_at ?? catalog.published_at ?? catalog.created_at ?? null
    }
  };
}

export async function generateMetadata(): Promise<Metadata> {
  const catalog = await getCatalogPageContentByCodes(CATALOG_CODE_CANDIDATES);
  if (!catalog) {
    return finalizeCatalogMetadata({
      title: `Roblox Color Codes | ${SITE_NAME}`,
      description: "Browse every official Roblox BrickColor with copyable names, numbers, RGB values, and hex codes.",
      alternates: buildAlternates(CANONICAL)
    }, { catalog });
  }

  const title = resolveSeoTitle(catalog.seo_title) ?? catalog.title ?? `Roblox Color Codes | ${SITE_NAME}`;
  const description = catalog.meta_description ?? CATALOG_DESCRIPTION;

  return finalizeCatalogMetadata({
    title,
    description,
    alternates: buildAlternates(CANONICAL),
    openGraph: {
      type: "website",
      url: CANONICAL,
      title,
      description,
      siteName: SITE_NAME,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    }
  }, { catalog });
}

export default async function RobloxColorCodesPage() {
  const [{ items, meta }, { contentHtml }] = await Promise.all([
    loadRobloxColorCodesPageData(),
    buildCatalogContent()
  ]);

  return renderRobloxColorCodesPage({
    items,
    updatedAt: contentHtml?.updatedAt ?? meta.updatedAt ?? null,
    contentHtml
  });
}
