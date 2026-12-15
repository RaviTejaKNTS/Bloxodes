const ROBLOX_THUMBNAIL_PATTERN = /^https:\/\/tr\.rbxcdn\.com\/([^/?#]+)\/(\d+)\/(\d+)\/([A-Za-z]+)\/Png(\/noFilter)?$/;
// Headshots do not reliably exist as WebP, so they always keep their stored URL.
const PNG_ONLY_TYPES = new Set(["AvatarHeadshot"]);
const SMALL_SIZE = 150;
const RESIZABLE_SQUARE_SIZES = new Set(["420", "512"]);

/**
 * Returns the WebP version of a Roblox thumbnail URL, at 150x150 when the image
 * is shown small. Any other URL comes back unchanged.
 *
 * Only for rendered images. Keep stored URLs in og:image, Twitter cards and JSON-LD.
 */
export function optimizeRobloxCdnImageUrl(
  url: string | null | undefined,
  options: { maxWidth?: number } = {}
): string | null | undefined {
  if (!url) return url;
  const match = ROBLOX_THUMBNAIL_PATTERN.exec(url);
  if (!match) return url;

  const [, hash, width, height, type, filter = ""] = match;
  if (PNG_ONLY_TYPES.has(type)) return url;

  const { maxWidth } = options;
  const shrink =
    typeof maxWidth === "number" &&
    maxWidth > 0 &&
    maxWidth <= SMALL_SIZE &&
    width === height &&
    RESIZABLE_SQUARE_SIZES.has(width);
  const size = shrink ? `${SMALL_SIZE}/${SMALL_SIZE}` : `${width}/${height}`;
  return `https://tr.rbxcdn.com/${hash}/${size}/${type}/Webp${filter}`;
}
