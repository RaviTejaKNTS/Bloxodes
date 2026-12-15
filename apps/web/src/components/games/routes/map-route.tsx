import "server-only";
import { notFound } from "next/navigation";
import { gameContentMetadata } from "@/components/games/GameContentPage";
import { GameImageMapPage } from "@/components/games/GameImageMapPage";
import { getGameExtendedPage, getGameExtendedPageById } from "@/lib/game-extra-pages";
import { specializedGtaMapRoute } from "@/lib/specialized-gta-map-route";
import type { GameExtendedPage } from "@/lib/game-page-data";
import { resolveGameRoute } from "./game-route";

/** The only game route that may load Leaflet and its styles. */
export function resolveMapGameRoute(path: string) {
  return resolveGameRoute<GameExtendedPage>(path, {
    pageType: "map",
    byId: (namespace, id) => getGameExtendedPageById(namespace, id, "map"),
    byPath: (namespace, pagePath) => getGameExtendedPage(namespace, pagePath, "map"),
    async render({ page, root }) {
      const specialized = await specializedGtaMapRoute(root.namespace, page.slug);
      if (specialized) return specialized.render();
      if (page.renderer_key !== "image-pins") notFound();
      return <GameImageMapPage page={page} />;
    },
    async metadata({ page, root }) {
      const specialized = await specializedGtaMapRoute(root.namespace, page.slug);
      return specialized ? specialized.metadata() : gameContentMetadata(page);
    },
  });
}
