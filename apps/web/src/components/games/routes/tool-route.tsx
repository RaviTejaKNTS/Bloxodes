import "server-only";
import { GameToolPage, gameToolMetadata } from "@/components/games/GameToolPage";
import { getGameToolById, getGameToolByPath } from "@/lib/game-registry";
import { specializedMinecraftToolRoute } from "@/lib/specialized-minecraft-tool-route";
import { resolveGameRoute } from "./game-route";

export function resolveToolGameRoute(path: string) {
  return resolveGameRoute(path, {
    pageType: "tool",
    byId: getGameToolById,
    byPath: getGameToolByPath,
    async render({ page, root }) {
      const specialized = await specializedMinecraftToolRoute(root.namespace, page.slug);
      return specialized ? specialized.render() : <GameToolPage tool={page} namespaceTitle={root.title} />;
    },
    async metadata({ page, root }) {
      const specialized = await specializedMinecraftToolRoute(root.namespace, page.slug);
      return specialized ? specialized.metadata() : gameToolMetadata(page);
    },
  });
}
