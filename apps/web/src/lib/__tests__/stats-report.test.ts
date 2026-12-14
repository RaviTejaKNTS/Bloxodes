import { describe, it, expect } from 'vitest';
import { coverage, dates, day, ranks, genre, trendWeeks, meaningfulUpdates, busiestHours, buildModel } from '../../../../../scripts/reports/model';
import { numberFindings, resolveLinks, canReplace, reportSlug } from '../../../../../scripts/reports/validate';
import { reportSchema } from '../../../../../contracts/stats-report/v1/schema';
import { cleanRobloxUniverseDisplayName } from '../roblox/display-name';
const counts = Object.fromEntries(dates('2026-10').map(d => [d, 100]));
describe('monthly report data contract', () => {
  it('uses median coverage, keeps gaps and checks UTC readiness', () => { expect(coverage('2026-10', { ...counts, '2026-10-09': 0, '2026-10-16': 0, '2026-10-18': 69 }, new Date('2026-11-01')).status).toBe('ready'); expect(coverage('2026-10', { ...counts, '2026-10-18': 89 }).gap_days).toEqual(['2026-10-18']); expect(coverage('2026-10', counts, new Date('2026-10-31')).status).toBe('not-ready'); expect(coverage('2026-10', { ...counts, '2026-10-31': 0 }).status).toBe('not-ready'); expect(coverage('2026-10', Object.fromEntries(Object.entries(counts).slice(0, 20))).status).toBe('not-ready'); });
  it('excludes negative visits and uses avg_playing with playing fallback', () => { const r = ranks([{ universe_id: 1, stat_date: '2026-10-01', avg_playing: 10, playing: 500, visit_delta: -999, likes_end: 90, dislikes_end: 10 }, { universe_id: 1, stat_date: '2026-10-02', playing: 20, visit_delta: 100, likes_end: 1, dislikes_end: 1 }], ['2026-10-01', '2026-10-02'])[0]; expect(r.players).toBe(15); expect(r.visits).toBe(100); expect(r.rating).toBeNull(); expect(r.session).toBe(432); });
  it('requires eighty percent game coverage', () => { expect(ranks([{ universe_id: 1, stat_date: '2026-10-01', playing: 1 }], dates('2026-10'))).toEqual([]); });
  it('maps unknown genres and cleans existing display names', () => { expect([null, '', 'All'].map(genre)).toEqual(['Other', 'Other', 'Other']); expect(cleanRobloxUniverseDisplayName('[🐝] Steal a Brainrot')).toBe('Steal a Brainrot'); });
  it('uses full ISO weeks after the coverage boundary', () => { const cs = Object.fromEntries(Array.from({ length: 90 }, (_, i) => [day('2026-08-10', i), 100])); const ws = trendWeeks(cs, '2026-10'); expect(ws.every(w => w.length >= 6 && w[0] >= '2026-08-10' && new Date(w[0]).getUTCDay() === 1 && w[w.length - 1] <= '2026-10-31')).toBe(true); expect(ws.length).toBeLessThanOrEqual(13); expect(ws.some(w => w.includes('2026-10-31'))).toBe(true); });
  it('requires a quiet week and seven full game days on either side', () => { const ds = Array.from({ length: 23 }, (_, i) => day('2026-10-01', i)), rs = ds.map(d => ({ universe_id: 1, stat_date: d, playing: d < '2026-10-12' ? 10 : 20 })); const es = [{ universe_id: 1, updated_at_api: '2026-10-12T00:00:00Z' }, { universe_id: 1, updated_at_api: '2026-10-13T00:00:00Z' }]; const us = meaningfulUpdates(es, [{ id: 1, players: 10 }], rs, new Set(ds), '2026-10'); expect(us).toHaveLength(1); expect(us[0].before).toBe(10); expect(us[0].after).toBe(20); expect(meaningfulUpdates(es, [{ id: 1, players: 10 }], rs, new Set(ds.filter(d => d !== '2026-10-09')), '2026-10')).toHaveLength(0); });
  it('rejects missing hourly cells and adjacent jumps', () => { const rs = Array.from({ length: 168 }, (_, i) => ({ universe_id: 1, hour_start: new Date(Date.parse('2026-10-05') + i * 3600000).toISOString(), playing: 100 })); expect(busiestHours(rs, [1]).valid).toBe(true); expect(busiestHours(rs.slice(1), [1]).valid).toBe(false); rs[1].playing = 200; expect(busiestHours(rs, [1]).reason).toMatch(/jump/); });
  it('checks display rounding, dates, ordinals, percentages and failures', () => { expect(numberFindings('October 31, 2026 had 1.2M players, 45.3%, week 4.', [1234567, 45.26])).toEqual([]); expect(numberFindings('There were 9.8M players.', [1234567])).toHaveLength(1); expect(numberFindings('October 2026 had 12 minutes and 7 biggest gains.', [12, 7])).toEqual([]); });
  it('resolves stats links and rejects other hosts', () => { expect(resolveLinks('[A](game:1)', { '1': { slug: 'a-1' } })).toBe('[A](/stats/games/a-1)'); expect(() => resolveLinks('[A](https://evil.example)', {})).toThrow(); expect(() => resolveLinks('[A](game:2)', {})).toThrow(); });
  it('requires explicit updates only when public bytes change', () => { expect(() => canReplace({ visibility: 'public', data_sha256: 'a' }, 'b')).toThrow(); expect(() => canReplace({ visibility: 'hidden', data_sha256: 'a' }, 'b')).not.toThrow(); expect(() => canReplace({ visibility: 'public', data_sha256: 'a' }, 'a')).not.toThrow(); });
  it('validates schema and identity', () => {
    expect(reportSlug('2026-10')).toBe('roblox-october-2026');
    expect(reportSchema.safeParse({ contract: 'stats-report@2' }).success).toBe(false);
    const valid = { contract: 'stats-report@1', month: '2026-10', slug: 'roblox-october-2026', title: 'October players', meta_description: 'Roblox games', dek: 'Player trends', short_version: ['Player trends', 'Game rankings', 'Genre shares'], markers: [], body: [{ type: 'h2', id: 'players', text: 'Player numbers' }] };
    expect(reportSchema.safeParse(valid).success).toBe(true);
    expect(reportSchema.safeParse({ ...valid, title: 'Players — ranked' }).success).toBe(false);
    expect(reportSchema.safeParse({ ...valid, unexpected: 1 }).success).toBe(false);
  });
  it('builds a fixture without a database and nulls invalid comparisons', () => { const rs = dates('2026-10').flatMap(d => [1, 2].map(id => ({ universe_id: id, stat_date: d, avg_playing: id * 100, visit_delta: 1000, likes_end: 90, dislikes_end: 10 }))); const m = buildModel('2026-10', rs, [{ universe_id: 1, name: '[🔥] Test', slug: 'test-1', genre_l1: 'All' }, { universe_id: 2, name: 'Other', slug: 'other-2', genre_l1: 'All' }], [], [], new Date('2026-11-01')); expect(m.check.status).toBe('ready'); expect(m.facts.avgPlayers).toBe(300); expect(m.facts.playersChange).toBeNull(); expect(m.check.omitted_charts.movers).toBeTruthy(); expect(m.insights.find(i => i.kind === 'leader-vs-runners')?.values.others).toBe(100); });
});
describe("buildModel game slugs", () => {
  it("stores canonical slug-id slugs, falling back to the name", () => {
    const rows = dates("2026-10").flatMap(d => [1, 2, 3].map(id => ({ universe_id: id, stat_date: d, avg_playing: id * 100, visit_delta: 1000, likes_end: 90, dislikes_end: 10 })));
    const model = buildModel("2026-10", rows, [
      { universe_id: 1, name: "Raw", slug: "raw-game", genre_l1: "RPG" },
      { universe_id: 2, name: "Already", slug: "already-2", genre_l1: "RPG" },
      { universe_id: 3, name: "No Slug Game", slug: null, genre_l1: "Obby" }
    ], [], [], new Date("2026-11-01"));
    expect(model.games["1"].slug).toBe("raw-game-1");
    expect(model.games["2"].slug).toBe("already-2");
    expect(model.games["3"].slug).toBe("no-slug-game-3");
    expect(model.charts["top100"].data.map(g => g.slug)).toEqual(["no-slug-game-3", "already-2", "raw-game-1"]);
    expect(model.charts["genre-table"].data.find(g => g.genre === "RPG")?.biggestSlug).toBe("already-2");
  });
});
