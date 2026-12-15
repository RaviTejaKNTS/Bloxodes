import { fetchWithTransientRetries } from "../shared/transient-http";
import { isPlaceholderGameDetail } from "../universes/universe-identity";

export async function resolveOfficialArticleGame(id: number, fetcher = fetch, pause?: (ms: number) => Promise<void>) {
  const notes: string[] = [];
  const getGame = async (universeId: number) => {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const response = await fetchWithTransientRetries(`https://games.roblox.com/v1/games?universeIds=${universeId}`, {}, { fetchImpl: fetcher, sleep: pause, timeoutMs: 30_000, attempts: 3 });
        const payload = await response.json();
        const game = Array.isArray(payload?.data) ? payload.data.find((item: any) => item && Number(item.id) === universeId) : null;
        if (game && !isPlaceholderGameDetail(game) && Number.isSafeInteger(game.rootPlaceId) && game.rootPlaceId > 0 && typeof game.name === "string" && game.name.trim()) return { ...game, id: universeId };
        notes.push(`Universe ${universeId}: official response had no complete matching game.`);
      } catch (error) { notes.push(error instanceof Error ? error.message : String(error)); if (!(error instanceof SyntaxError)) break; }
      if (attempt < 2) await (pause ?? (ms => new Promise(resolve => setTimeout(resolve, ms))))(1000 * 2 ** attempt);
    }
    return null;
  };
  const direct = await getGame(id);
  if (direct) return { game: direct, note: "Official universe metadata confirmed." };
  // /games/<id> URLs contain place IDs. Only an official mapping can correct one.
  try {
    const response = await fetchWithTransientRetries(`https://apis.roblox.com/universes/v1/places/${id}/universe`, {}, { fetchImpl: fetcher, sleep: pause, timeoutMs: 30_000, attempts: 3 });
    const { universeId } = await response.json();
    if (Number.isSafeInteger(universeId) && universeId > 0 && universeId !== id) {
      const mapped = await getGame(universeId);
      if (mapped) return { game: mapped, note: `Official place mapping corrected supplied place ${id} to universe ${universeId}.` };
    }
  } catch (error) { notes.push(error instanceof Error ? error.message : String(error)); }
  return { game: null, note: `No official identity confirmed after bounded retries; universe_id is null. ${notes.join(" ")}` };
}
