import Link from "next/link";
import { CopyCodeButton } from "@/components/CopyCodeButton";
import { MusicCoverImage } from "@/components/MusicCoverImage";

export type MusicIdCardSong = {
  assetId: number;
  title: string;
  artist: string;
  album?: string | null;
  genre: string | null;
  durationLabel: string | null;
  thumbnailUrl: string;
  /** Null when the artist has no page, so the name shows as plain text. */
  artistHref: string | null;
  genreHref: string | null;
};

/**
 * Classic music and sound ID card built around visible metadata labels, a clear
 * copyable ID pill, and an explicit bottom "Play on Roblox" action. `minimal`
 * hides artist, album, duration, and genre for short sound-effect pages.
 */
export function MusicIdCard({
  song,
  rank,
  idLabel = "Music ID",
  titleAs: Title = "h2",
  minimal = false
}: {
  song: MusicIdCardSong;
  rank?: number;
  idLabel?: string;
  titleAs?: "h2" | "p";
  minimal?: boolean;
}) {
  const albumLabel = song.album?.trim() || "Single / Unknown";

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-lg border border-border/70 bg-surface transition duration-200 hover:border-accent/55">
      <div className="flex flex-1 flex-col gap-4 p-4">
        <div className="flex items-start gap-4">
          <div className="relative h-20 w-20 flex-shrink-0 overflow-hidden rounded-md border border-border/60 bg-background/60">
            <MusicCoverImage
              src={song.thumbnailUrl}
              alt={`${song.title} Roblox music`}
              sizes="80px"
              className="object-cover transition duration-500 group-hover:scale-105"
            />
            {rank != null ? (
              <span className="absolute left-0 top-0 rounded-br-md bg-black/80 px-1.5 py-0.5 text-[11px] font-bold leading-4 text-white tabular-nums">
                #{rank}
              </span>
            ) : null}
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <Title className="mb-0 line-clamp-2 text-lg font-semibold leading-snug text-foreground">{song.title}</Title>
            {minimal ? null : (
              <div className="space-y-1 text-xs text-muted">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-muted">Artist</span>
                  {song.artistHref ? (
                    <Link
                      href={song.artistHref}
                      className="font-semibold text-foreground transition hover:text-accent"
                    >
                      {song.artist}
                    </Link>
                  ) : (
                    <span className="font-semibold text-foreground">{song.artist}</span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-muted">Album</span>
                  <span className="text-foreground">{albumLabel}</span>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex max-w-full flex-wrap items-center gap-x-2 gap-y-1.5 rounded-md border border-border/50 bg-surface px-2.5 py-1 text-[11px] font-semibold text-foreground">
            <span>{idLabel}</span>
            <span className="min-w-0 break-all font-mono text-[0.82rem] tabular-nums">{song.assetId}</span>
            <CopyCodeButton
              code={String(song.assetId)}
              tone="surface"
              size="sm"
              label={`Copy ${idLabel} ${song.assetId}`}
              analytics={{
                event: "music_id_copy",
                params: { asset_id: song.assetId, artist: song.artist, genre: song.genre ?? "" }
              }}
            />
          </div>
        </div>

        {minimal ? null : (
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
            <span className="inline-flex items-center gap-2 rounded-md border border-border/60 bg-background/60 px-3 py-1">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-muted">Duration</span>
              <span className="font-semibold text-foreground tabular-nums">{song.durationLabel ?? "—"}</span>
            </span>
            <span className="inline-flex items-center gap-2 rounded-md border border-border/60 bg-background/60 px-3 py-1">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-muted">Genre</span>
              {song.genre && song.genreHref ? (
                <Link href={song.genreHref} className="font-semibold text-foreground transition hover:text-accent">
                  {song.genre}
                </Link>
              ) : (
                <span className="font-semibold text-foreground">{song.genre ?? "—"}</span>
              )}
            </span>
          </div>
        )}

        <div className="mt-auto flex flex-wrap items-center justify-between gap-3">
          <a
            href={`https://www.roblox.com/library/${song.assetId}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-accent px-5 py-2 text-sm font-semibold text-white transition hover:bg-accent-dark dark:bg-accent-dark dark:hover:bg-accent"
          >
            Play on Roblox
          </a>
        </div>
      </div>
    </article>
  );
}
