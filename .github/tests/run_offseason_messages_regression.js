const fs = require("fs");
const { JSDOM } = require("jsdom");

const MSI = JSON.parse(fs.readFileSync("/tmp/jsdomtest/fixtures/msi_2026_finished_2026-12-01.json", "utf8"));
const FINAL = JSON.parse(fs.readFileSync("/tmp/jsdomtest/fixtures/worlds_final_2026-11-15.json", "utf8"));
const SEASON = JSON.parse(fs.readFileSync("/tmp/jsdomtest/fixtures/season_2027_api_2026-11-30.json", "utf8"));
const MSI_LEAGUE = { id: "98767991325878492", slug: "msi", name: "MSI", image: "" };
const WORLDS = { id: "98767975604431411", slug: "worlds", name: "Worlds", image: "" };
const J = (d) => ({ ok: true, status: 200, json: async () => d, text: async () => "" });
const empty = { data: { schedule: { events: [], pages: { older: null, newer: null } } } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const T = (el) => (el ? el.textContent.replace(/\s+/g, " ").trim() : "");

async function boot(hash, nowIso, fetcher) {
  const html = fs.readFileSync("/tmp/jsdomtest/index.html", "utf8").replace(/<script src="app\.js[^"]*"><\/script>/, "");
  const dom = new JSDOM(html, { url: "https://example.com/" + hash, runScripts: "outside-only", pretendToBeVisual: true });
  const w = dom.window;
  const skew = Date.parse(nowIso) - Date.now();
  w.Date.now = () => Date.now() + skew;
  w.console = { ...console, error: () => {}, warn: () => {}, log: () => {}, info: () => {}, debug: () => {} };
  w.scrollTo = () => {};
  w.fetch = async (u) => {
    const s = String(u);
    if (s.includes("decapi")) return { ok: true, status: 200, text: async () => "OFFLINE", json: async () => ({}) };
    return J(fetcher(s, new URL(s).searchParams) || { data: {} });
  };
  w.eval(fs.readFileSync("/tmp/jsdomtest/app.js", "utf8"));
  await wait(2000);
  return w;
}

const worldsOnly = (s, p) => {
  if (s.includes("/getLeagues")) return { data: { leagues: [WORLDS] } };
  if (s.includes("/getSchedule")) return p.get("pageToken") || (p.get("leagueId") && p.get("leagueId") !== WORLDS.id) ? empty : FINAL.schedule;
  if (s.includes("/getLive")) return FINAL.live;
  if (s.includes("/getTournamentsForLeague")) return FINAL.tournaments;
  return null;
};

(async () => {
  const results = [];
  const check = (name, cond) => results.push({ name, pass: !!cond });

  const msiStages = MSI.standings.data.standings[0].stages;
  check("Real capture: MSI 2026 is finished and Riot sends no rankings for any stage", msiStages.every((s) => s.sections.every((sec) => !(sec.rankings || []).length)) && MSI.tournaments.data.leagues[0].tournaments.find((t) => t.slug === "msi_2026").endDate === "2026-07-12");
  const msiTournament = MSI.tournaments.data.leagues[0].tournaments.find((t) => t.slug === "msi_2026");
  const msi = await boot(`#/tournament/${MSI_LEAGUE.id}/${msiTournament.id}`, "2026-12-01T08:00:00Z", (s, p) => {
    if (s.includes("/getLeagues")) return { data: { leagues: [MSI_LEAGUE] } };
    if (s.includes("/getTournamentsForLeague")) return MSI.tournaments;
    if (s.includes("/getStandingsV3")) return MSI.standingsV3;
    if (s.includes("/getStandings")) return MSI.standings;
    if (s.includes("/getSchedule")) return p.get("pageToken") ? empty : MSI.schedule;
    return null;
  });
  await wait(1500);
  const msiText = T(msi.document.getElementById("tournament-main"));
  check("Finished MSI 2026 no longer says its group stage hasn't started", !/Group stage hasn't started/.test(msiText));
  check("Finished MSI 2026 shows its bracket without an empty Standings section or an Upcoming section", /Bracket/.test(msiText) && !/hasn't published standings|No upcoming games/.test(msiText));
  check("Finished MSI 2026 still shows its bracket", msi.document.querySelectorAll("#tournament-main .bracket-match").length === 20);

  const up = await boot("#/?status=upcoming", "2026-11-30T12:00:00Z", worldsOnly);
  check("Off season, Upcoming with no filter says nothing is scheduled yet", T(up.document.getElementById("tab-content")) === "No upcoming matches are scheduled yet.");
  const upFiltered = await boot("#/?status=upcoming&leagues=worlds", "2026-11-30T12:00:00Z", worldsOnly);
  check("Off season, Upcoming with a league filter still says nothing matches the filter", T(upFiltered.document.getElementById("tab-content")) === "No matches found for this filter.");
  const tours = await boot("#/?view=tournaments&status=live", "2026-11-30T12:00:00Z", worldsOnly);
  check("Off season, Tournaments with no filter says no ongoing tournaments right now", T(tours.document.getElementById("tab-content")) === "No ongoing tournaments right now.");
  const toursFiltered = await boot("#/?view=tournaments&status=live&leagues=worlds", "2026-11-30T12:00:00Z", worldsOnly);
  check("Off season, Tournaments with a league filter keeps 'for the selected leagues'", T(toursFiltered.document.getElementById("tab-content")) === "No ongoing tournaments found for the selected leagues.");

  const wqs = SEASON.leagues.data.leagues.find((l) => l.slug === "wqs");
  check("Real capture: Riot lists a separate 'Worlds Qualifying Series' league", wqs && wqs.name === "Worlds Qualifying Series");
  check("The name check would treat it as Worlds, so the banner must not rely on it", up.isWorldsLeague(wqs) === true);
  const app = fs.readFileSync("/tmp/jsdomtest/app.js", "utf8");
  const banner = (app.match(/function updateChampionBanner\(\) {[\s\S]*?\n}/) || [""])[0];
  check("The winner banner only counts the league whose slug is exactly 'worlds'", /e\.league\.slug === "worlds"/.test(banner) && !/isWorldsLeague/.test(banner));
  const day1 = await boot("#/?status=completed", "2026-11-15T16:40:00Z", worldsOnly);
  check("The banner still shows the real Worlds 2026 winner", T(day1.document.querySelector("#champion-banner a > span")) === "Your Worlds 2026 winner is BLG");

  const failed = results.filter((r) => !r.pass);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  for (const r of results) console.log(`  ${r.pass ? "✓" : "✗"} ${r.name}`);
  process.exit(failed.length ? 1 : 0);
})();
