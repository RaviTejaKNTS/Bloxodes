import "server-only";
import { gameWikiMetadata } from "@/components/games/GameWikiPage";
import { renderGameWikiPage } from "@/components/games/GameWikiPage.server";
import { getGameWikiById, getGameWikiByPath } from "@/lib/game-registry";
import { gameRootWikiPage } from "@/lib/game-root-page";
import { loadGameWikiHubCollections } from "@/lib/game-wiki-hub-data";
import type { SharedGameWikiPage } from "@/lib/shared-game-reader";
import { resolveGameRoute, type GameRouteContext } from "./game-route";

function presentationPage({ page, root }: GameRouteContext<SharedGameWikiPage>) {
  return page.game_id === root.id ? gameRootWikiPage(root, page) : page;
}

/** Wiki hubs: `/wiki/<game>` and the franchise roots at `/games/<franchise>`. */
export function resolveWikiGameRoute(path: string) {
  return resolveGameRoute<SharedGameWikiPage>(path, {
    pageType: "wiki",
    byId: getGameWikiById,
    byPath: getGameWikiByPath,
    render: context => renderGameWikiPage({ page: presentationPage(context), namespace: context.root.namespace, namespaceTitle: context.root.title }),
    async metadata(context) {
      const page = presentationPage(context);
      return gameWikiMetadata(page, await loadGameWikiHubCollections(context.root.namespace, page.slug, page.game_kind));
    },
  });
}
