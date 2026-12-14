// Code pages carry stored "related codes" copy (interlinking_ai_copy_md) with
// Markdown links to other /codes/<slug> pages. When one of those pages is
// unpublished or deleted, the stored link 404s. These helpers keep links to
// live code pages and turn the rest into their plain label text.

// [label](/codes/slug), [label](https://bloxodes.com/codes/slug/?x#y "title"), not images.
const CODE_PAGE_LINK =
  /(?<!!)\[((?:[^\[\]\\]|\\.)*)\]\(\s*<?((?:https?:\/\/(?:www\.)?bloxodes\.com)?\/codes\/([a-z0-9-]+)\/?(?:[?#][^\s)>]*)?)>?(?:\s+"[^"]*")?\s*\)/gi;

/** Every distinct /codes/<slug> target linked in the Markdown, lowercased. */
export function codePageLinkSlugs(markdown: string): string[] {
  const slugs = new Set<string>();
  for (const match of markdown.matchAll(CODE_PAGE_LINK)) slugs.add(match[3].toLowerCase());
  return Array.from(slugs);
}

/** Replaces each /codes/<slug> link whose slug is not live with its label. Other links stay as they are. */
export function unlinkMissingCodePages(markdown: string, liveSlugs: ReadonlySet<string>): string {
  return markdown.replace(CODE_PAGE_LINK, (link, label: string, _target: string, slug: string) =>
    liveSlugs.has(slug.toLowerCase()) ? link : label
  );
}
