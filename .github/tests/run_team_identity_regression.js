const fs = require("fs");
const { JSDOM } = require("jsdom");

const MIX = JSON.parse(fs.readFileSync("/tmp/jsdomtest/fixtures/ties_and_shared_codes_2026-12-24.json", "utf8"));
const LEAGUES = MIX.leagues.data.leagues;
const LCK = LEAGUES.find((l) => l.slug === "lck");
const CL = LEAGUES.find((l) => l.slug === "lck_challengers_league");
const J = (d) => ({ ok: true, status: 200, json: async () => d, text: async () => "" });
const EMPTY = { data: { schedule: { events: [], pages: { older: null, newer: null } } } };
const single = (page) => ({ data: { schedule: { events: page.data.schedule.events, pages: { older: null, newer: null } } } });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const T = (el) => (el ? el.textContent.replace(/\s+/g, " ").trim() : "");
const played = (page, name) => page.data.schedule.events.filter((e) => e.type === "match" && e.state === "completed" && e.match.teams.some((t) => t.name === name)).length;

async function boot(hash) {
  const html = fs.readFileSync("/tmp/jsdomtest/index.html", "utf8").replace(/<script src="app\.js[^"]*"><\/script>/, "");
  const w = new JSDOM(html, { url: "https://example.com/" + hash, runScripts: "outside-only", pretendToBeVisual: true }).window;
  w.console = { ...console, error: () => {}, warn: () => {}, log: () => {}, info: () => {}, debug: () => {} };
  w.scrollTo = () => {};
  w.calls = [];
  w.slow = null;
  w.fetch = async (u) => {
    const s = String(u);
    const id = new URL(s).searchParams.get("leagueId");
    w.calls.push(s);
    if (s.includes("/getLeagues")) return J({ data: { leagues: LEAGUES } });
    if (s.includes("/getSchedule")) return J(id === LCK.id ? single(MIX.lck) : id === CL.id ? single(MIX.lckChallengers) : EMPTY);
    if (s.includes("/getEventDetails") && w.slow) await w.slow;
    if (s.includes("decapi")) return { ok: true, status: 200, text: async () => "OFFLINE", json: async () => ({}) };
    return J({ data: {} });
  };
  w.eval(fs.readFileSync("/tmp/jsdomtest/app.js", "utf8"));
  await wait(600);
  return w;
}

(async () => {
  const results = [];
  const check = (name, cond) => results.push({ name, pass: !!cond });

  const w = await boot(`#/team/DK/${CL.id}`);
  const main = w.document.getElementById("team-main");
  check("An academy team that shares a code has its own page, even opened directly", /DK Challengers/.test(T(main.querySelector(".modal-league"))));
  check("That page lists only the academy team's results", main.querySelectorAll(".form-pip").length > 0 && !/Dplus KIA/.test(T(main)));

  const academy = { code: "DK", name: "DK Challengers" };
  const top = { code: "DK", name: "Dplus KIA" };
  check("Links tell the two teams apart", w.teamHref(academy) === `#/team/DK/${CL.id}` && w.teamHref(top) === "#/team/DK");
  w.toggleFavoriteTeam(w.favoriteKey(top));
  const lckMatch = w.normalizeEvent(MIX.lck.data.schedule.events.find((e) => e.match && e.match.teams.some((t) => t.code === "DK")));
  const clMatch = w.normalizeEvent(MIX.lckChallengers.data.schedule.events.find((e) => e.match && e.match.teams.some((t) => t.code === "DK")));
  check("Starring Dplus KIA does not star DK Challengers", w.eventInvolvesFavoriteTeam(lckMatch) && !w.eventInvolvesFavoriteTeam(clMatch));
  check("A main team's star is still saved as its plain code, so old favorites keep working", w.getFavoriteTeams().join() === "DK");
  w.toggleFavoriteTeam(w.favoriteKey(academy));
  check("The academy team can be starred on its own", w.eventInvolvesFavoriteTeam(clMatch) && w.getFavoriteTeams().length === 2);
  const found = w.siteSearchResults("dk").filter((r) => r.type === "team");
  check("Search lists both teams with different links", new Set(found.filter((r) => r.id === "DK").map((r) => w.siteSearchResultHref(r))).size === 2);

  let release;
  w.slow = new Promise((r) => (release = r));
  w.location.hash = "#/team/T1";
  await wait(50);
  w.location.hash = "#/team/GEN";
  await wait(50);
  w.location.hash = "#/rankings";
  await wait(300);
  release();
  await wait(300);
  check("A slow team page never renames or repaints the page opened after it", /Power rankings/.test(w.document.title) && !/Win Rate/.test(T(main)));

  w.slow = null;
  await w.renderTeamPage("NOSUCHTEAM");
  check("An unknown code says so instead of showing an empty team page", /No team with the code NOSUCHTEAM/.test(T(main)) && !/Win Rate/.test(T(main)));

  const before = w.calls.length;
  await Promise.all([w.getEventDetails("1").catch(() => {}), w.getEventDetails("1").catch(() => {}), w.getEventDetails("1").catch(() => {})]);
  check("The same request made three times at once goes out once", w.calls.length - before === 1);

  const failed = results.filter((r) => !r.pass);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  for (const r of results) console.log(`  ${r.pass ? "✓" : "✗"} ${r.name}`);
  process.exit(failed.length ? 1 : 0);
})();
