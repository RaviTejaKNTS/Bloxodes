import { notFound } from "next/navigation";
import "@/styles/article-content.css";
import {
  DEFAULT_AVATAR_CATALOG_FILTERS,
  generateAvatarCatalogMetadata,
  renderAvatarCatalogPage,
  resolveAvatarCatalogRoute
} from "../../avatar-marketplace/page-data";
import { AVATAR_CATALOG_MASTER_CODE } from "@/lib/roblox-avatar-catalog";

// Cached page. It never reads the query: the proxy sends filtered requests to ../filtered.
export const revalidate = 21600;

type PageProps = {
  params: Promise<{ segments?: string[] }>;
};

export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: PageProps) {
  return generateAvatarCatalogMetadata({
    prefix: AVATAR_CATALOG_MASTER_CODE,
    segments: (await params).segments ?? []
  });
}

export default async function RobloxItemsAndBundlesPage({ params }: PageProps) {
  const route = resolveAvatarCatalogRoute(AVATAR_CATALOG_MASTER_CODE, (await params).segments ?? []);
  if (!route) notFound();

  return renderAvatarCatalogPage({ route, filters: DEFAULT_AVATAR_CATALOG_FILTERS });
}
