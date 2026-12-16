import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import "@/styles/article-content.css";
import {
  generateAvatarCatalogMetadata,
  renderAvatarCatalogPage,
  resolveAvatarCatalogRoute,
  resolveAvatarCatalogSearch,
  type AvatarCatalogSearchParamsInput
} from "../../../avatar-marketplace/page-data";
import { CATALOG_FILTER_HEADER } from "@/lib/catalog-filter-options";
import { AVATAR_CATALOG_MASTER_CODE } from "@/lib/roblox-avatar-catalog";

// Private route. Visitors keep the public catalog URL: the proxy marks requests that have a real
// filter and catalog-filter-rewrites.json sends them here. The proxy removes the mark from every
// other request, so this path is a 404.
export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ segments?: string[] }>;
  searchParams: AvatarCatalogSearchParamsInput;
};

async function requireFilteredRequest() {
  if ((await headers()).get(CATALOG_FILTER_HEADER) !== "1") notFound();
}

export async function generateMetadata({ params, searchParams }: PageProps): Promise<Metadata> {
  await requireFilteredRequest();
  const metadata = await generateAvatarCatalogMetadata({
    prefix: AVATAR_CATALOG_MASTER_CODE,
    segments: (await params).segments ?? [],
    searchParams
  });
  return { ...metadata, robots: { index: false, follow: true } };
}

export default async function FilteredRobloxItemsAndBundlesPage({ params, searchParams }: PageProps) {
  await requireFilteredRequest();
  const route = resolveAvatarCatalogRoute(AVATAR_CATALOG_MASTER_CODE, (await params).segments ?? []);
  if (!route) notFound();

  return renderAvatarCatalogPage({ route, filters: await resolveAvatarCatalogSearch(searchParams) });
}
