import "server-only";
import { GameQuizPage, gameQuizMetadata } from "@/components/games/GameQuizPage";
import { getGameExtendedPage, getGameExtendedPageById } from "@/lib/game-extra-pages";
import type { GameExtendedPage } from "@/lib/game-page-data";
import { resolveGameRoute } from "./game-route";

export function resolveQuizGameRoute(path: string) {
  return resolveGameRoute<GameExtendedPage>(path, {
    pageType: "quiz",
    byId: (namespace, id) => getGameExtendedPageById(namespace, id, "quiz"),
    byPath: (namespace, pagePath) => getGameExtendedPage(namespace, pagePath, "quiz"),
    render: ({ page }) => <GameQuizPage page={page} />,
    metadata: ({ page }) => gameQuizMetadata(page),
  });
}
