const fs = require("fs");
const { JSDOM } = require("jsdom");

const LECFX = JSON.parse(fs.readFileSync("/tmp/jsdomtest/fixtures/lec_schedule_pages_2026-12-08.json", "utf8"));
const LIVE = JSON.parse(fs.readFileSync("/tmp/jsdomtest/fixtures/worlds_live_2026-10-30.json", "utf8"));
const LEC = { id: "98767991302996019", slug: "lec", name: "LEC", image: "" };
const WORLDS = { id: "98767975604431411", slug: "worlds", name: "Worlds", image: "" };
const J = (d) => ({ ok: true, status: 200, json: async () => d, text: async () => "" });
const EMPTY = { data: { schedule: { events: [], pages: { older: null, newer: null } } } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const T = (el) => (el ? el.textContent.replace(/\s+/g, " ").trim() : "");
const older = new Map(LECFX.older.map((o) => [o.token, o.page]));
const newer = new Map(LECFX.newer.map((o) => [o.token, o.page]));

async function boot(hash, nowIso, league, scheduleFor, extra = {}) {
  const html = fs.readFileSync("/tmp/jsdomtest/index.html", "utf8").replace(/<script src="app\.js[^"]*"><\/script>/, "");
  const w = new JSDOM(html, { url: "https://example.com/" + hash, runScripts: "outside-only", pretendToBeVisual: true }).window;
  const skew = Date.parse(nowIso) - Date.now();
  w.Date.now = () => Date.now() + skew;
  w.console = { ...console, error: () => {}, warn: () => {}, log: () => {}, info: () => {}, debug: () => {} };
  w.scrollTo = () => {};
  w.fetch = async (u) => {
    const s = String(u);
    const p = new URL(s).searchParams;
    if (s.includes("/getLeagues")) return J({ data: { leagues: [league] } });
    if (s.includes("/getSchedule")) return J(scheduleFor(p.get("pageToken")) || EMPTY);
    if (s.includes("/getEventDetails") && extra.details) return J(extra.details);
    if (s.includes("/getLive")) return J(extra.live || EMPTY);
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
  const lecPage = (tok) => (tok ? older.get(tok) || newer.get(tok) : LECFX.base);
  const lecEvents = new Map([LECFX.base, ...older.values(), ...newer.values()].flatMap((p) => p.data.schedule.events).filter((e) => e.type === "match").map((e) => [e.match.id, e]));

  const live = LIVE.live.data.schedule.events.find((e) => e.match && e.match.teams.every((t) => t.result.gameWins === 1));
  const [rank, record, game] = await Promise.all([
    boot("#/rankings", "2026-12-08T10:00:00Z", LEC, lecPage),
    boot("#/predictions", "2026-12-08T10:00:00Z", LEC, lecPage),
    boot(`#/match/${live.match.id}`, "2026-10-30T12:00:00Z", WORLDS, (tok) => (tok ? null : LIVE.schedule), { details: LIVE.eventDetails, live: LIVE.live }),
  ]);

  const rows = [...rank.document.querySelectorAll("#tournament-main tbody tr")];
  const points = rows.map((r) => Number(T(r.querySelector(".rating-points"))));
  check("Rankings list the LEC's ten teams, best rating first", rows.length === 10 && points.every((p, i) => p > 0 && (i === 0 || p <= points[i - 1])));
  check("Each ranked team links to its page and names its league", rows.every((r) => /^#\/team\/\w+$/.test(r.querySelector("a").getAttribute("href")) && T(r).includes("LEC")));
  check("The Rankings link is marked as the current page", rank.document.querySelector('#tabs a[href="#/rankings"]').getAttribute("aria-current") === "page" && !rank.document.querySelector('#tabs a[href="#/predictions"]').hasAttribute("aria-current"));

  const picks = record.predictionRecord();
  check("The record covers old pages, not only the first ones", picks.length > 400);
  check("Every pick is scored against Riot's real winner", picks.every((p) => p.right === (lecEvents.get(p.event.id).match.teams.find((t) => t.code === p.favorite.code).result.outcome === "win")));
  check("The record uses the same number the match page shows", picks.slice(-40).every((p) => {
    const r = record.computePredictionPct(p.event.teams, p.event.id);
    return Math.max(r.pctA, r.pctB) === p.pct;
  }));
  const main = record.document.getElementById("tournament-main");
  const overall = [...main.querySelector(".standings-table").querySelectorAll("tbody tr")].map(T);
  const y26 = picks.filter((p) => p.event.startTime.startsWith("2026"));
  check("The 2026 row adds up", overall.some((t) => t === `2026${y26.length}${y26.filter((p) => p.right).length}${((100 * y26.filter((p) => p.right).length) / y26.length).toFixed(1)}%`));
  check("Matches before launch are not called live predictions", /^Since launch, Dec 24, 2026000?No matches yet$/.test(overall[0]) && /not predictions made at the time/.test(T(main)));
  check("The latest 20 matches are listed", main.querySelectorAll(".prediction-log .game-row").length === 20);

  const doc = rank.document;
  const pill = (slug) => doc.querySelector(`#ranking-leagues button[data-slug="${slug}"]`);
  pill("lec").click();
  check("Picking a league filters the table and goes into the shareable link", rank.location.hash === "#/rankings/lec" && pill("lec").getAttribute("aria-pressed") === "true" && pill("").getAttribute("aria-pressed") === "false" && doc.querySelectorAll("#ranking-table tbody tr").length === 10);

  rank.location.hash = "#/compare/G2/FNC/5";
  await wait(600);
  const picks5 = [...doc.querySelectorAll("#compare-a, #compare-b, #compare-format")].map((el) => el.value).join();
  const expected = rank.computePredictionPct([{ code: "G2" }, { code: "FNC" }], null, 5);
  check("A compare link opens with its teams and format", picks5 === "G2,FNC,5" && T(doc.querySelector("#prediction-slot")).includes(`G2 ${expected.pctA}%`));
  const selectB = doc.querySelector("#compare-b");
  selectB.value = "G2";
  selectB.dispatchEvent(new rank.Event("change", { bubbles: true }));
  check("Picking the same team twice swaps them", rank.location.hash === "#/compare/FNC/G2/5" && doc.querySelector("#compare-a").value === "FNC");
  const h2hText = T(doc.querySelector("#h2h-slot .prediction-basis"));
  const [, w1, w2] = h2hText.match(/FNC (\d+) - (\d+) G2/);
  check("The estimate and the head-to-head list quote the same record", T(doc.querySelector("#prediction-slot")).includes(`Head-to-head: FNC ${w1}-${w2} G2`));
  rank.location.hash = "#/compare/NOPE";
  await wait(600);
  check("Unknown codes fall back to two real teams", doc.querySelector("#compare-a").value !== doc.querySelector("#compare-b").value && /%/.test(T(doc.querySelector("#prediction-slot"))));

  const g2 = rank.powerRankings().find((r) => r.team.code === "G2");
  rank.location.hash = "#/team/G2";
  await wait(1200);
  const chart = doc.querySelector("#rating-slot");
  check("The rating history ends at the rating shown in the rankings", T(chart.querySelector(".chart-value")) === String(g2.points) && T(chart).includes(`Rated ${g2.points}, number ${g2.rank} of 10`));
  check("It has a point for every G2 match, and a table", chart.querySelector(".chart-line").getAttribute("points").split(" ").length >= g2.history.length && g2.history.length > 100 && chart.querySelectorAll(".chart-table tbody tr").length > 10);
  const ics = (bestOf) => rank.buildIcs([{ id: "x", startTime: "2027-01-15T16:00:00Z", bestOf, teams: [] }]);
  check("Calendar entries last 45 minutes a game, like Riot's own 2h15 slots for a best of three", ics(3).includes("DTEND:20270115T181500Z") && ics(1).includes("DTEND:20270115T164500Z") && ics(5).endsWith("END:VCALENDAR\r\n"));

  const slot = game.document.getElementById("live-chance-slot");
  check("A real live 1-1 shows the chance to win the series from there", /Series win chance now/.test(T(slot)) && /to win the series from 1-1/.test(T(slot)));
  check("At 1-1 in a best of three it equals the chance to win one game", Math.abs(game.seriesWinChance(0.6, 3, 1, 1) - 0.6) < 1e-9);
  check("A lead raises the chance and a decided series is 100%", game.seriesWinChance(0.5, 3, 1, 0) === 0.75 && game.seriesWinChance(0.5, 5, 0, 2) === 0.125 && game.seriesWinChance(0.3, 5, 3, 1) === 1);
  check("A best of two needs two wins, so 1-0 is not over", [1, 2, 3, 5].map((n) => game.seriesWinThreshold(n)).join() === "1,2,2,3");

  const failed = results.filter((r) => !r.pass);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  for (const r of results) console.log(`  ${r.pass ? "✓" : "✗"} ${r.name}`);
  process.exit(failed.length ? 1 : 0);
})();
