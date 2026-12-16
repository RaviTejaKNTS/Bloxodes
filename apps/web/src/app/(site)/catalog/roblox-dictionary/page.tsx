import type { Metadata } from "next";
import "@/styles/article-content.css";
import {
  DEFAULT_DICTIONARY_FILTERS,
  generateRobloxDictionaryMetadata,
  loadAndRenderRobloxDictionaryPage
} from "./page-data";

// Cached page. It never reads the query: the proxy sends filtered requests to ./filtered.
export const revalidate = 86400;

export async function generateMetadata(): Promise<Metadata> {
  return generateRobloxDictionaryMetadata();
}

export default async function RobloxDictionaryPage() {
  return loadAndRenderRobloxDictionaryPage(DEFAULT_DICTIONARY_FILTERS);
}
