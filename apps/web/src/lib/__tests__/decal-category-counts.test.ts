import { beforeEach, expect, it, vi } from "vitest";
import { DECAL_CATEGORY_DEFINITIONS } from "../decal-id-categories";
import { loadDecalCategories, loadDecalCategoryBySlug } from "@/app/(site)/catalog/roblox-decal-ids/page-data";

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase", () => ({ supabaseAdmin: () => ({ rpc: mocks.rpc, from: mocks.from }) }));
vi.mock("@/lib/catalog-game-source", () => ({ hasCatalogGameMappings: vi.fn() }));
vi.mock("@/lib/page-content", () => ({ buildPageContentHtml: vi.fn(), renderPageContentNodes: vi.fn() }));
vi.mock("@/components/comments/CommentsSection", () => ({ CommentsSection: () => null }));
vi.mock("@/components/more-content", () => ({ MoreCatalogs: () => null }));
vi.mock("@/app/(site)/catalog/roblox-decal-ids/DecalIdsBrowser", () => ({ DecalIdsBrowser: () => null }));

beforeEach(() => {
  vi.resetAllMocks();
  mocks.rpc.mockResolvedValue({
    data: [
      { slug: "faces", item_count: 90 },
      { slug: "not-a-menu-category", item_count: 70 },
      { slug: "memes", item_count: 12 },
      { slug: "music", item_count: 0 }
    ],
    error: null
  });
});

it("reads every category count in one call and keeps the menu order and shape", async () => {
  const memes = DECAL_CATEGORY_DEFINITIONS.find(({ slug }) => slug === "memes")!;
  const faces = DECAL_CATEGORY_DEFINITIONS.find(({ slug }) => slug === "faces")!;
  const row = ({ slug, label, description }: typeof memes, count: number) =>
    ({ slug, label, description, count, latestVerifiedAt: null, topCuratedScore: null });

  await expect(loadDecalCategories()).resolves.toEqual([row(memes, 12), row(faces, 90)]);
  expect(mocks.rpc.mock.calls).toEqual([["get_roblox_decal_category_counts"]]);
  expect(mocks.from).not.toHaveBeenCalled();
});

it("looks up one category, including known ones without decals", async () => {
  await expect(loadDecalCategoryBySlug("memes")).resolves.toMatchObject({ slug: "memes", count: 12 });
  await expect(loadDecalCategoryBySlug("anime")).resolves.toMatchObject({ slug: "anime", label: "Anime", count: 0 });
  expect(mocks.rpc).toHaveBeenCalledTimes(2);
  await expect(loadDecalCategoryBySlug("not-a-real-category")).resolves.toBeNull();
  expect(mocks.rpc).toHaveBeenCalledTimes(2);
});
