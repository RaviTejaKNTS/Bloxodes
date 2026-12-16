import "server-only";
import { cache } from "react";
import { resolvePageTypeNamespace } from "./page-type-game-route-core";
import GameRoutePage, { generateMetadata } from "@/components/games/GameRoutePage";

/**
 * Resolves a game page of any type. It pulls every page renderer and its styles
 * into the importing route, so pages use their own resolver from
 * `components/games/routes/` instead.
 */
export const resolvePageTypeGameRoute = cache(async (path: string) => {
  const namespace = await resolvePageTypeNamespace(path);
  if (!namespace) return null;
  const props = { params: Promise.resolve({ slug: namespace, sitePath: path }) };
  return { render: () => GameRoutePage(props), metadata: () => generateMetadata(props) };
});
