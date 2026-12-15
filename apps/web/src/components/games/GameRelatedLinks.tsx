import { RailLinkList } from "@/components/RailLinkList";
import { listGameRelatedLinks } from "@/lib/game-registry";

export async function GameRelatedLinks({ namespace, gameId, canonicalPath }: { namespace: string; gameId?: string; canonicalPath: string }) {
  return <RailLinkList heading="Related pages" links={await listGameRelatedLinks(namespace, gameId, canonicalPath)} />;
}
