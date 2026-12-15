import "server-only";
import { GameCatalog } from "@/components/games/GameCatalog";
import { GameContentPage, gameContentMetadata } from "@/components/games/GameContentPage";
import { getGameExtendedPage, getGameExtendedPageById } from "@/lib/game-extra-pages";
import { parseGameCatalogData, type GameExtendedPage } from "@/lib/game-page-data";
import { resolveGameRoute } from "./game-route";

export function resolveCatalogGameRoute(path: string) {
  return resolveGameRoute<GameExtendedPage>(path, {
    pageType: "catalog",
    byId: (namespace, id) => getGameExtendedPageById(namespace, id, "catalog"),
    byPath: (namespace, pagePath) => getGameExtendedPage(namespace, pagePath, "catalog"),
    render: ({ page }) => <GameContentPage page={page}><GameCatalog data={parseGameCatalogData(page.catalog_data)} /></GameContentPage>,
    metadata: ({ page }) => gameContentMetadata(page),
  });
}
