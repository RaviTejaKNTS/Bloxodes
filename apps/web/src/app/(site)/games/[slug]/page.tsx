import { notFound } from "next/navigation";
import { resolvePageTypeGameRoute } from "@/lib/page-type-game-route";
export const revalidate = 3600;

// An empty list makes Next cache each page for `revalidate` seconds the first
// time it's requested. Without it, Next renders the page on every request and
// sends `private, no-store`, so Cloudflare never caches it either.
export async function generateStaticParams() {
  return [];
}
type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props) {
 const route = await resolvePageTypeGameRoute(`/games/${(await params).slug}`);
 if (!route) notFound();
 return route.metadata();
}
export default async function Page({ params }: Props) {
 const route = await resolvePageTypeGameRoute(`/games/${(await params).slug}`);
 if (!route) notFound();
 return route.render();
}
