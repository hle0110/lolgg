const fs = require("fs");
const { JSDOM } = require("jsdom");

const FX = JSON.parse(fs.readFileSync("/tmp/jsdomtest/fixtures/season_2027_2026-12-31.json", "utf8"));
const LEAGUES = FX.leagues.data.leagues;
const J = (d) => ({ ok: true, status: 200, json: async () => d, text: async () => "" });
const EMPTY = { data: { schedule: { events: [], pages: { older: null, newer: null } } } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const T = (el) => (el ? el.textContent.replace(/\s+/g, " ").trim() : "");
const bySlug = (slug) => LEAGUES.find((l) => l.slug === slug);
const tournaments = (l) => FX.tournamentsByLeagueId[l.id].data.leagues[0].tournaments;

async function boot(hash) {
  const html = fs.readFileSync("/tmp/jsdomtest/index.html", "utf8").replace(/<script src="app\.js[^"]*"><\/script>/, "");
  const w = new JSDOM(html, { url: "https://example.com/" + hash, runScripts: "outside-only", pretendToBeVisual: true }).window;
  const skew = Date.parse(FX.capturedAt) - Date.now();
  w.Date.now = () => Date.now() + skew;
  w.console = { ...console, error: () => {}, warn: () => {}, log: () => {}, info: () => {}, debug: () => {} };
  w.scrollTo = () => {};
  w.fetch = async (u) => {
    const s = String(u);
    const p = new URL(s).searchParams;
    if (s.includes("/getLeagues")) return J(FX.leagues);
    if (s.includes("/getTournamentsForLeague")) return J(FX.tournamentsByLeagueId[p.get("leagueId")]);
    if (s.includes("/getSchedule")) {
      const { slug } = LEAGUES.find((l) => l.id === p.get("leagueId")) || {};
      if (!FX.schedule[slug]) return J(EMPTY);
      const pages = [FX.schedule[slug], ...FX.scheduleNewer[slug]];
      const at = p.get("pageToken") ? pages.findIndex((x) => x.data.schedule.pages.newer === p.get("pageToken")) + 1 : 0;
      return J(at || !p.get("pageToken") ? pages[at] : EMPTY);
    }
    const slug = Object.keys(FX.standings).find((k) => LEAGUES.some((l) => tournaments(l).some((t) => t.slug === k && t.id === p.get("tournamentId"))));
    if (s.includes("/getStandingsV3")) return J(slug ? FX.standingsV3[slug] : { data: { standings: [] } });
    if (s.includes("/getStandings")) return J(slug ? FX.standings[slug] : { data: { standings: [] } });
    if (s.includes("decapi")) return { ok: true, status: 200, text: async () => "OFFLINE", json: async () => ({}) };
    return J({ data: {} });
  };
  w.eval(fs.readFileSync("/tmp/jsdomtest/app.js", "utf8"));
  await wait(2500);
  return w;
}

(async () => {
  const results = [];
  const check = (name, cond) => results.push({ name, pass: !!cond });
  const split = (league, slug) => tournaments(bySlug(league)).find((t) => t.slug === slug);
  const hash = (league, slug) => `#/tournament/${bySlug(league).id}/${split(league, slug).id}`;

  const w = await boot(hash("lec", "lec_spring_2027"));
  const main = w.document.getElementById("tournament-main");
  await wait(500);
  check("The header names the split", T(main.querySelector(".modal-state")) === "Spring 2027 · Apr 19 to Jun 20, 2027");
  const cards = [...main.querySelectorAll(".team-card")];
  const riot = FX.standings.lec_spring_2027.data.standings[0].stages[0].sections[0].rankings.flatMap((r) => r.teams);
  check("Every LEC Spring team shows Riot's name, code and logo", cards.length === 10 && riot.every((t) => cards.some((c) => T(c.querySelector(".team-name")) === t.name && T(c.querySelector(".hint")) === t.code && c.querySelector("img").src === t.image.replace(/^http:/, "https:"))));
  check("A team whose logo fails to load falls back to its code", cards.every((c) => T(c.querySelector(".team-avatar-fallback")) === T(c.querySelector(".hint"))));
  const { image, ...noLogo } = riot.find((t) => t.code === "G2");
  check("A team without a logo shows its code and no image", !w.teamLogoHtml(noLogo).includes("<img") && w.teamLogoHtml(noLogo).includes(">G2<"));
  check("Bracket matches without a date say so", /TBD TBD Date not announced/.test(T(main)));
  check("Standings list the ten teams", main.querySelectorAll(".standings-table tbody tr").length === 10);

  w.location.hash = hash("ljl-japan", "ljl_split_1_2027");
  await wait(1500);
  check("LJL Split 1: teams and matches are said to be unannounced, with no invented teams", /Riot hasn't announced the teams/.test(T(main)) && /Riot hasn't listed any upcoming matches/.test(T(main)) && !main.querySelector(".team-card, .standings-table"));

  w.location.hash = hash("liga_zabki", "liga_zabki_winter_2027");
  await wait(1500);
  check("Żabka: the schedule shows while the teams are unannounced", T(main.querySelector(".modal-state")) === "Winter 2027 · Jan 26 to Feb 21, 2027" && /Riot hasn't announced the teams/.test(T(main)) && /Tue, Jan 26, 2027/.test(T(main)));

  const failed = results.filter((r) => !r.pass);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  for (const r of results) console.log(`  ${r.pass ? "✓" : "✗"} ${r.name}`);
  process.exit(failed.length ? 1 : 0);
})();
