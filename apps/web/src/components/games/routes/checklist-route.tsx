import "server-only";
import { ChecklistPageTemplate, checklistMetadata } from "@/components/ChecklistPageTemplate";
import { GameRelatedLinks } from "@/components/games/GameRelatedLinks";
import { gameChecklistConfig } from "@/lib/engagement/config";
import { getGameChecklistById, getGameChecklistByPath } from "@/lib/game-extra-pages";
import { resolveGameRoute } from "./game-route";

export function resolveChecklistGameRoute(path: string) {
  return resolveGameRoute(path, {
    pageType: "checklist",
    byId: getGameChecklistById,
    byPath: getGameChecklistByPath,
    render: ({ page, root }) => (
      <ChecklistPageTemplate
        data={page}
        config={gameChecklistConfig(root.namespace, page.canonical_path)}
        sidebar={<GameRelatedLinks namespace={root.namespace} gameId={page.game_id} canonicalPath={page.canonical_path} />}
      />
    ),
    metadata: ({ page, root }) => checklistMetadata(page, gameChecklistConfig(root.namespace, page.canonical_path)),
  });
}
