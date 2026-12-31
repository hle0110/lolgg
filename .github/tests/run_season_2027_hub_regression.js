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

  const with2027 = LEAGUES.filter((l) => tournaments(l).some((t) => /2027/.test(t.slug))).map((l) => l.slug).sort();
  const zabka = tournaments(bySlug("liga_zabki")).find((t) => t.slug === "liga_zabki_winter_2027");
  check("Real capture: only CBLOL, LEC, League of Żabka and LJL have 2027 tournaments", with2027.join() === "cblol-brazil,lec,liga_zabki,ljl-japan");
  check("Real capture: Żabka's 2027 split is dated from December 2026", zabka.startDate === "2026-12-26");

  const w = await boot("#/season/2027");
  const main = w.document.getElementById("tournament-main");
  const cards = [...main.querySelectorAll("a.tournament-card")].slice(3).map((a) => ({ href: a.getAttribute("href"), text: [...a.querySelectorAll("div")].map(T) }));
  const names = cards.map((c) => c.text[0]);
  check(
    "The hub lists every 2027 split, by first match day",
    names.join("|") === "LEC Winter 2027|LJL Split 1 2027|CBLOL Split 1 2027|League of Żabka Winter 2027|LJL Split 2 2027|LEC Spring 2027|LEC Summer 2027|LJL Split 3 2027"
  );
  const zabkaCard = cards.find((c) => /Żabka/.test(c.text[0]));
  check("Żabka starts on its first match day, not in December", zabkaCard && zabkaCard.text[1] === "Jan 26 to Feb 21, 2027");
  check("Every split shows Riot's region", cards.length === 8 && cards.every((c) => LEAGUES.some((l) => c.href.includes(l.id) && l.region === c.text[2])));
  check("Leagues with no 2027 data (LCK, LPL, LCS) are left off", !/\b(LCK|LPL|LCS)\b/.test(names.join(" ")));
  check("A split without a start date says so", w.tournamentDateRangeLabel({ slug: "lec_winter_2027" }, bySlug("lec").id) === "Date not announced");

  w.location.hash = `#/tournament/${bySlug("liga_zabki").id}/${zabka.id}`;
  await wait(1500);
  const pill = T(main.querySelector(".tournament-switcher-pill.active"));
  check("Żabka's page calls the split upcoming until its first match", pill === "Upcoming: Jan 26 to Feb 21, 2027");

  const failed = results.filter((r) => !r.pass);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  for (const r of results) console.log(`  ${r.pass ? "✓" : "✗"} ${r.name}`);
  process.exit(failed.length ? 1 : 0);
})();
