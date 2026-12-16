import type { Metadata } from "next";
import { MusicChartsPage, buildMusicChartsMetadata } from "../charts-page";

// Cached weekly chart. The proxy sends the monthly and yearly ranges to ./filtered.
export const revalidate = 21600;

export async function generateMetadata(): Promise<Metadata> {
  return buildMusicChartsMetadata();
}

export default function RobloxMusicIdsChartsPage() {
  return <MusicChartsPage />;
}
