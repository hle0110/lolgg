const fs = require("fs");
const { JSDOM } = require("jsdom");

const FX = JSON.parse(fs.readFileSync("/tmp/jsdomtest/fixtures/lec_winter_2027_2026-12-08.json", "utf8"));
const LEC = { id: "98767991302996019", slug: "lec", name: "LEC", image: "" };
const WINTER = "117682466379299911";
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
    if (s.includes("/getLeagues")) return J({ data: { leagues: [LEC] } });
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

  const first = w27[0];
  const stages = FX.standings.data.standings[0].stages;
  const regular = stages.find((s) => s.name === "Regular Season").sections[0];
  const codes = [...new Set(regular.matches.flatMap((m) => m.teams.map((t) => t.code)))].sort();
  check("Real capture: Riot lists 45 LEC Winter 2027 matches, Jan 15 to Feb 21, weeks 1 to 5, all Bo3", w27.length === 45 && first.startTime === "2027-01-15T16:00:00Z" && w27[44].startTime === "2027-02-21T18:15:00Z" && new Set(w27.map((e) => e.blockName)).size === 5 && w27.every((e) => e.match.strategy.count === 3));
  check("Real capture: ten teams play the regular season", codes.join() === "FNC,G2,GX,KC,MKOI,NAVI,SHFT,SK,TH,VIT");
  check("Real capture: the first match is VIT vs GX and every 2027 match is unstarted", first.match.teams.map((t) => t.code).join() === "VIT,GX" && w27.every((e) => e.state === "unstarted"));

  const up = await boot("#/?status=upcoming&leagues=lec", "2026-12-08T10:00:00Z");
  const tab = up.document.getElementById("tab-content");
  check("Upcoming (LEC) counts all 45 matches in its calendar button", T(tab.querySelector(".calendar-all-btn")) === "Add these 45 matches to calendar");
  const firstRow = tab.querySelector(".schedule-row");
  check("Upcoming (LEC) starts with VIT vs GX in week 1", /LEC · Week 1/.test(T(firstRow)) && /Team Vitality/.test(T(firstRow)) && /GIANTX/.test(T(firstRow)) && /Bo3/.test(T(firstRow)));
  check("Upcoming (LEC) builds only the first 5 days", tab.querySelectorAll(".pg-item").length === 5);
  while (tab.querySelector(".load-more-btn")) tab.querySelector(".load-more-btn").click();
  check("Every 2027 match can be reached and none repeat", [...tab.querySelectorAll(".schedule-row")].length === 45 && new Set([...tab.querySelectorAll(".schedule-row")].map((a) => a.getAttribute("href"))).size === 45);

  const page = await boot(`#/tournament/${LEC.id}/${WINTER}`, "2026-12-08T10:00:00Z");
  const main = page.document.getElementById("tournament-main");
  check("The LEC Winter 2027 page shows Riot's dates", /LEC Winter 2027 · Jan 15 to Mar 14, 2027/.test(T(main.querySelector(".modal-header"))));
  check("It lists the ten teams as cards", main.querySelectorAll(".team-card").length === 10);
  const rows = [...main.querySelectorAll(".standings-table tbody tr")];
  check("It shows the standings table, ten teams at 0-0", rows.length === 10 && rows.every((r) => T(r.querySelector(".standings-record")) === "0-0"));
  check("It shows the playoff bracket with eight placeholder matches", main.querySelectorAll(".bracket-match").length === 8);
  check("Its upcoming games list starts with VIT vs GX", /Team Vitality/.test(T(main.querySelector(".games-list .schedule-row, .games-list .game-row"))));

  const hub = await boot("#/season/2027", "2026-12-08T10:00:00Z");
  const card = [...hub.document.querySelectorAll("#tournament-main a.tournament-card")].find((a) => /LEC Winter 2027/.test(T(a)));
  check("The 2027 season hub lists LEC Winter 2027 with Riot's dates", card && /Jan 15 to Mar 14, 2027/.test(T(card)));

  const failed = results.filter((r) => !r.pass);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  for (const r of results) console.log(`  ${r.pass ? "✓" : "✗"} ${r.name}`);
  process.exit(failed.length ? 1 : 0);
})();
