import { describe, expect, it } from "vitest";
import { optimizeRobloxCdnImageUrl } from "@/lib/roblox-image";

const CDN = "https://tr.rbxcdn.com/180DAY-8f854b6f28a58adeb23dd20be763601e";

describe("optimizeRobloxCdnImageUrl", () => {
  it("switches PNG thumbnails to WebP at the same size", () => {
    expect(optimizeRobloxCdnImageUrl(`${CDN}/768/432/Image/Png/noFilter`)).toBe(`${CDN}/768/432/Image/Webp/noFilter`);
    expect(optimizeRobloxCdnImageUrl(`${CDN}/420/420/Decal/Png`)).toBe(`${CDN}/420/420/Decal/Webp`);
  });

  it("uses the 150px version for small square images", () => {
    expect(optimizeRobloxCdnImageUrl(`${CDN}/512/512/Image/Png/noFilter`, { maxWidth: 80 })).toBe(`${CDN}/150/150/Image/Webp/noFilter`);
    expect(optimizeRobloxCdnImageUrl(`${CDN}/420/420/Hat/Png`, { maxWidth: 150 })).toBe(`${CDN}/150/150/Hat/Webp`);
  });

  it("keeps the size for larger slots, wide images and other sizes", () => {
    expect(optimizeRobloxCdnImageUrl(`${CDN}/512/512/Image/Png`, { maxWidth: 151 })).toBe(`${CDN}/512/512/Image/Webp`);
    expect(optimizeRobloxCdnImageUrl(`${CDN}/768/432/Image/Png`, { maxWidth: 80 })).toBe(`${CDN}/768/432/Image/Webp`);
    expect(optimizeRobloxCdnImageUrl(`${CDN}/150/150/Image/Png`, { maxWidth: 80 })).toBe(`${CDN}/150/150/Image/Webp`);
  });

  it("never changes avatar headshots", () => {
    const headshot = "https://tr.rbxcdn.com/30DAY-AvatarHeadshot-310966282D35-Png/420/420/AvatarHeadshot/Png/noFilter";
    expect(optimizeRobloxCdnImageUrl(headshot, { maxWidth: 80 })).toBe(headshot);
  });

  it.each([
    `${CDN}/150/150/Image/Webp/noFilter`,
    `${CDN}/420/420/Image/Jpeg`,
    "https://tr.rbxcdn.com/icon.png",
    "https://t0.rbxcdn.com/abc/420/420/Image/Png",
    "https://tr.rbxcdn.com.example.test/abc/420/420/Image/Png",
    "http://tr.rbxcdn.com/abc/420/420/Image/Png",
    "https://media.bloxodes.com/abc/420/420/Image/Png",
    "/images/tools/example.png"
  ])("leaves %s alone", (url) => {
    expect(optimizeRobloxCdnImageUrl(url, { maxWidth: 80 })).toBe(url);
  });

  it("passes empty values through", () => {
    expect(optimizeRobloxCdnImageUrl(null)).toBeNull();
    expect(optimizeRobloxCdnImageUrl(undefined)).toBeUndefined();
    expect(optimizeRobloxCdnImageUrl("")).toBe("");
  });
});
