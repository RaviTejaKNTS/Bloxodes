import "server-only";
import { gameCollectionMetadata, renderSharedGameCollection } from "@/components/games/GameCollectionPage";
import { getGameCollectionById, getGameCollectionByPath } from "@/lib/game-registry";
import { resolveGameRoute } from "./game-route";

export function resolveCollectionGameRoute(path: string) {
  return resolveGameRoute(path, {
    pageType: "collection",
    paginated: true,
    byId: getGameCollectionById,
    byPath: getGameCollectionByPath,
    render: ({ page, root, currentPage }) => renderSharedGameCollection({ page, namespaceTitle: root.title, currentPage }),
    metadata: ({ page, currentPage }) => gameCollectionMetadata(page, currentPage),
  });
}
