import type { ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/image", () => ({
  default: ({ alt, src }: { alt: string; src: string }) => <img alt={alt} src={src} />
}));
vi.mock("next/link", () => ({
  default: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a>
}));

import { MusicIdCard } from "@/components/catalog/MusicIdCard";

const sampleSong = {
  assetId: 140464308238886,
  title: "Crab Rave",
  artist: "Noisestorm",
  album: "Monstercat Instinct Vol. 1",
  genre: "Electronic",
  durationLabel: "2:41",
  thumbnailUrl: "https://tr.rbxcdn.com/example.png",
  artistHref: "/catalog/roblox-music-ids/artists/noisestorm",
  genreHref: "/catalog/roblox-music-ids/genres/electronic"
};

describe("MusicIdCard", () => {
  it("renders visible metadata labels, wrappable Music ID copy pill, and bottom Play on Roblox link", () => {
    const html = renderToStaticMarkup(<MusicIdCard song={sampleSong} />);

    expect(html).toContain("<h2");
    expect(html).toContain("Crab Rave");
    expect(html).toContain(">Artist<");
    expect(html).toContain('href="/catalog/roblox-music-ids/artists/noisestorm"');
    expect(html).toContain(">Album<");
    expect(html).toContain("Monstercat Instinct Vol. 1");
    expect(html).toContain(">Music ID<");
    expect(html).toContain("140464308238886");
    expect(html).toContain("max-w-full flex-wrap");
    expect(html).toContain('aria-label="Copy Music ID 140464308238886"');
    expect(html).toContain(">Duration<");
    expect(html).toContain("2:41");
    expect(html).toContain(">Genre<");
    expect(html).toContain('href="/catalog/roblox-music-ids/genres/electronic"');
    expect(html).toContain('href="https://www.roblox.com/library/140464308238886"');
    expect(html).toContain(">Play on Roblox</a>");
    // Ensure the misleading unlabeled top-right play icon link is gone.
    expect(html).not.toContain('aria-label="Play Crab Rave on Roblox"');
  });

  it("falls back to Single / Unknown when album is missing and renders plain text artist when artistHref is null", () => {
    const html = renderToStaticMarkup(
      <MusicIdCard
        song={{
          ...sampleSong,
          album: null,
          artist: "Dodô Diplomata",
          artistHref: null,
          genre: null,
          genreHref: null,
          durationLabel: null
        }}
      />
    );

    expect(html).toContain("Single / Unknown");
    expect(html).toContain("Dodô Diplomata");
    expect(html).not.toContain("/catalog/roblox-music-ids/artists/");
    expect(html).not.toContain("/catalog/roblox-music-ids/genres/");
    expect(html).toContain("—");
  });

  it("supports minimal sound-effect mode and trending rank badges", () => {
    const minimalHtml = renderToStaticMarkup(
      <MusicIdCard song={sampleSong} idLabel="Sound ID" minimal />
    );
    expect(minimalHtml).toContain(">Sound ID<");
    expect(minimalHtml).not.toContain(">Artist<");
    expect(minimalHtml).not.toContain(">Album<");
    expect(minimalHtml).not.toContain(">Duration<");
    expect(minimalHtml).not.toContain(">Genre<");
    expect(minimalHtml).toContain(">Play on Roblox</a>");

    const rankedHtml = renderToStaticMarkup(
      <MusicIdCard song={sampleSong} rank={3} titleAs="p" />
    );
    expect(rankedHtml).toContain("#3");
    expect(rankedHtml).toContain("<p ");
    expect(rankedHtml).not.toContain("<h2");
  });
});
