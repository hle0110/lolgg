const fs = require("fs");
const { JSDOM } = require("jsdom");

const FX = JSON.parse(fs.readFileSync("/tmp/jsdomtest/fixtures/cblol_split_1_2027_2026-12-24.json", "utf8"));
const CBLOL = { id: "98767991332355509", slug: "cblol-brazil", name: "CBLOL", image: "" };
const SPLIT = "117710290554180417";
const J = (d) => ({ ok: true, status: 200, json: async () => d, text: async () => "" });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const T = (el) => (el ? el.textContent.replace(/\s+/g, " ").trim() : "");

const baseEvents = FX.schedule.data.schedule.events;
const allEvents = baseEvents.concat(...FX.scheduleNewer.map((p) => p.data.schedule.events));
const w27 = allEvents.filter((e) => e.startTime >= "2027");

async function boot(hash, nowIso) {
  const html = fs.readFileSync("/tmp/jsdomtest/index.html", "utf8").replace(/<script src="app\.js[^"]*"><\/script>/, "");
  const dom = new JSDOM(html, { url: "https://example.com/" + hash, runScripts: "outside-only", pretendToBeVisual: true });
  const w = dom.window;
  const skew = Date.parse(nowIso) - Date.now();
  w.Date.now = () => Date.now() + skew;
  w.console = { ...console, error: () => {}, warn: () => {}, log: () => {}, info: () => {}, debug: () => {} };
  w.scrollTo = () => {};
  w.fetch = async (u) => {
    const s = String(u);
    const p = new URL(s).searchParams;
    if (s.includes("/getLeagues")) return J({ data: { leagues: [CBLOL] } });
    if (s.includes("/getTournamentsForLeague")) return J(FX.tournaments);
    if (s.includes("/getSchedule")) {
      const tok = p.get("pageToken");
      const newerIdx = FX.scheduleNewer.findIndex((pg, i) => (i === 0 ? FX.schedule : FX.scheduleNewer[i - 1]).data.schedule.pages.newer === tok);
      if (!tok) return J(FX.schedule);
      return J(newerIdx >= 0 ? FX.scheduleNewer[newerIdx] : { data: { schedule: { events: [], pages: { older: null, newer: null } } } });
    }
    if (s.includes("/getStandingsV3")) return J(FX.standingsV3);
    if (s.includes("/getStandings")) return J(FX.standings);
    if (s.includes("/getLive")) return J({ data: { schedule: { events: [] } } });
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

  const codes = [...new Set(w27.flatMap((e) => e.match.teams.map((t) => t.code)))].filter((c) => c !== "TBD").sort();
  check("Real capture: Riot lists 31 CBLOL Split 1 2027 matches, Jan 23 to Feb 14", w27.length === 31 && w27[0].startTime === "2027-01-23T16:00:00Z" && w27[30].startTime === "2027-02-14T16:00:00Z");
  check("Real capture: 28 regular season Bo1s, then 3 play-in matches", w27.filter((e) => /^Week/.test(e.blockName) && e.match.strategy.count === 1).length === 28 && w27.filter((e) => e.blockName === "Play-Ins").length === 3);
  check("Real capture: eight teams, first match LOS vs FUR", codes.join() === "FUR,FX,KBM,KEYD,LOS,LOUD,PAIN,RED" && w27[0].match.teams.map((t) => t.code).join() === "LOS,FUR");

  const up = await boot("#/?status=upcoming&leagues=cblol-brazil", "2026-12-24T10:00:00Z");
  const tab = up.document.getElementById("tab-content");
  const firstRow = T(tab.querySelector(".schedule-row"));
  check("Upcoming (CBLOL) starts with LOS vs FURIA in week 1", /CBLOL · Week 1/.test(firstRow) && /LOS/.test(firstRow) && /FURIA/.test(firstRow) && /Bo1/.test(firstRow));
  while (tab.querySelector(".load-more-btn")) tab.querySelector(".load-more-btn").click();
  const hrefs = [...tab.querySelectorAll(".schedule-row")].map((a) => a.getAttribute("href"));
  const decided = w27.filter((e) => e.match.teams.some((t) => t.code !== "TBD"));
  check("Every 2027 match with a known team can be reached and none repeat", decided.length > 0 && decided.every((e) => hrefs.includes(`#/match/${e.match.id}`)) && new Set(hrefs).size === hrefs.length);

  const page = await boot(`#/tournament/${CBLOL.id}/${SPLIT}`, "2026-12-24T10:00:00Z");
  const main = page.document.getElementById("tournament-main");
  check("The CBLOL Split 1 2027 page shows Riot's dates", /Jan 23 to Mar 15, 2027/.test(T(main.querySelector(".modal-header"))));
  check("It lists the eight teams as cards", main.querySelectorAll(".team-card").length === 8);
  check("It shows the standings table with eight teams", main.querySelectorAll(".standings-table tbody tr").length === 8);

  const hub = await boot("#/season/2027", "2026-12-24T10:00:00Z");
  const card = [...hub.document.querySelectorAll("#tournament-main a.tournament-card")].find((a) => /CBLOL Split 1 2027/.test(T(a)));
  check("The 2027 season hub lists CBLOL Split 1 2027 with Riot's dates", card && /Jan 23 to Mar 15, 2027/.test(T(card)));

  const failed = results.filter((r) => !r.pass);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  for (const r of results) console.log(`  ${r.pass ? "✓" : "✗"} ${r.name}`);
  process.exit(failed.length ? 1 : 0);
})();
