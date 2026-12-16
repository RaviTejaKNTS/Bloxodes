import "server-only";
import { GameCodePage } from "@/components/games/GameCodePage";
import { gameCodeDescription, normalizeActiveCodeTitle } from "@/lib/code-page-seo";
import { loadGameCodeSeoData } from "@/lib/game-code-seo";
import { getGameCodeById, getGameCodeByPath } from "@/lib/game-registry";
import { buildAlternates, SITE_URL } from "@/lib/seo";
import { resolveGameRoute } from "./game-route";

export function resolveCodeGameRoute(path: string) {
  return resolveGameRoute(path, {
    pageType: "code",
    byId: getGameCodeById,
    byPath: getGameCodeByPath,
    render: ({ page, root }) => <GameCodePage page={page} namespaceTitle={root.title} />,
    async metadata({ page, path }) {
      const data = await loadGameCodeSeoData(page.id, page.namespace, page.game_id);
      const title = normalizeActiveCodeTitle(page.seo_title || page.title);
      const description = gameCodeDescription(page, data);
      const images = page.image ? [page.image] : [];
      return {
        title, description, alternates: buildAlternates(`${SITE_URL}${path}`),
        openGraph: { title, description, url: SITE_URL + path, images },
        twitter: { card: "summary_large_image", title, description, images }
      };
    },
  });
}
