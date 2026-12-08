// Plans where in-content ad slots go inside #article-body. Slots only ever sit between direct
// children (the flat DOM contract in bloxodes-docs/operations/ads.md), never right after a
// heading, never at the end, and at most about one per viewport height.

export type ArticleChildMetrics = {
  /** Top edge in px, relative to the top of #article-body. */
  top: number;
  /** Bottom edge in px, relative to the top of #article-body. */
  bottom: number;
  /** h1-h6: an ad must not separate a heading from what follows it. */
  heading: boolean;
  /** Hidden or zero-height children never anchor a slot. */
  hidden: boolean;
};

export type InContentPlanOptions = {
  viewportHeight: number;
  /** Content needed above the first slot, as a multiple of the viewport height. */
  firstOffset?: number;
  /** Minimum gap between slots, as a multiple of the viewport height. */
  spacing?: number;
  maxSlots?: number;
};

/** Returns the indexes of the children that a slot goes directly after. */
export function planInContentSlots(children: ArticleChildMetrics[], options: InContentPlanOptions): number[] {
  const viewportHeight = Math.max(1, options.viewportHeight);
  const firstOffset = (options.firstOffset ?? 0.75) * viewportHeight;
  const spacing = (options.spacing ?? 1) * viewportHeight;
  const maxSlots = options.maxSlots ?? 12;
  const slots: number[] = [];
  let lastSlotAt = Number.NEGATIVE_INFINITY;

  for (let index = 0; index < children.length - 1 && slots.length < maxSlots; index += 1) {
    const child = children[index];
    if (child.hidden || child.heading) continue;
    const next = children.slice(index + 1).find(candidate => !candidate.hidden);
    if (!next) break;
    const position = child.bottom;
    if (position < firstOffset) continue;
    if (position - lastSlotAt < spacing) continue;
    slots.push(index);
    lastSlotAt = position;
  }

  return slots;
}

/** Ad sizes that fit a slot of the given width. */
export function inContentSizesForWidth(width: number): [number, number][] {
  const sizes: [number, number][] = [];
  if (width >= 970) sizes.push([970, 90]);
  if (width >= 728) sizes.push([728, 90]);
  if (width >= 336) sizes.push([336, 280]);
  sizes.push([300, 250], [320, 100], [320, 50]);
  return sizes.filter(([w]) => w <= Math.max(width, 300));
}
