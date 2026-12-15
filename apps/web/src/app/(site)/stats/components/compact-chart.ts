import type { StatsGameChartData, StatsGameRankChartData } from "@/lib/stats";

// The first chart travels inside the page HTML, with hundreds of points. Send only what the
// chart draws: it formats axis and tooltip labels from `sampledAt` in the browser.

export function compactStatsChart(chart: StatsGameChartData) {
  return {
    ...chart,
    points: chart.points.map(({ sampledAt, players, visits, favorites, rating }) => ({ sampledAt, players, visits, favorites, rating }))
  };
}

export function compactStatsRankChart(chart: StatsGameRankChartData) {
  return {
    ...chart,
    points: chart.points.map(({ sampledAt, globalRank, genreRank, subgenreRank, globalPlayers, genrePlayers, subgenrePlayers }) => ({
      sampledAt, globalRank, genreRank, subgenreRank, globalPlayers, genrePlayers, subgenrePlayers
    }))
  };
}
