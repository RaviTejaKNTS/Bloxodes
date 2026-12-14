import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  notFound: vi.fn(() => { throw new Error("NEXT_NOT_FOUND"); }),
  redirect: vi.fn(() => { throw new Error("NEXT_REDIRECT"); }),
  getArticleBySlug: vi.fn()
}));

vi.mock("next/navigation", () => ({
  notFound: mocks.notFound,
  redirect: mocks.redirect
}));
vi.mock("@/lib/db", () => ({
  getArticleBySlug: mocks.getArticleBySlug
}));
vi.mock("../articles/[slug]/article-page", () => ({
  articleContentPageCount: vi.fn(() => 2),
  generateArticlePageMetadata: vi.fn(async () => ({ title: "Article" })),
  renderArticlePage: vi.fn(() => null)
}));

import ArticlePaginatedPage, { generateMetadata } from "../articles/[slug]/page/[page]/page";

describe("ArticlePaginatedPage page param validation", () => {
  beforeEach(() => {
    mocks.notFound.mockClear();
    mocks.redirect.mockClear();
    mocks.getArticleBySlug.mockClear();
  });

  it.each(["01", "1.0", "1e0", "0", "-1", "abc"])("rejects non-canonical page %j without redirecting", async (page) => {
    await expect(ArticlePaginatedPage({ params: Promise.resolve({ slug: "test-article", page }) })).rejects.toThrow("NEXT_NOT_FOUND");
    expect(mocks.notFound).toHaveBeenCalledTimes(1);
    expect(mocks.redirect).not.toHaveBeenCalled();
    expect(await generateMetadata({ params: Promise.resolve({ slug: "test-article", page }) })).toEqual({});
  });
});
