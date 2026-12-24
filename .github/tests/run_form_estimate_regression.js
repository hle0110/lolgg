const fs = require("fs");
const { JSDOM } = require("jsdom");

const LECFX = JSON.parse(fs.readFileSync("/tmp/jsdomtest/fixtures/lec_schedule_pages_2026-12-08.json", "utf8"));
const MIX = JSON.parse(fs.readFileSync("/tmp/jsdomtest/fixtures/ties_and_shared_codes_2026-12-24.json", "utf8"));
const DETAILS = JSON.parse(fs.readFileSync("/tmp/jsdomtest/fixtures/tied_match_details_2026-12-24.json", "utf8"));
const LIVE = JSON.parse(fs.readFileSync("/tmp/jsdomtest/fixtures/worlds_live_2026-10-30.json", "utf8"));
const LEAGUES = MIX.leagues.data.leagues;
const J = (d) => ({ ok: true, status: 200, json: async () => d, text: async () => "" });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const T = (el) => (el ? el.textContent.replace(/\s+/g, " ").trim() : "");
const single = (page) => ({ data: { schedule: { events: page.data.schedule.events, pages: { older: null, newer: null } } } });
const played = (page) => page.data.schedule.events.filter((e) => e.type === "match" && e.state === "completed");

async function boot(leagues, scheduleFor) {
  const html = fs.readFileSync("/tmp/jsdomtest/index.html", "utf8").replace(/<script src="app\.js[^"]*"><\/script>/, "");
  const w = new JSDOM(html, { url: "https://example.com/", runScripts: "outside-only", pretendToBeVisual: true }).window;
  w.console = { ...console, error: () => {}, warn: () => {}, log: () => {}, info: () => {}, debug: () => {} };
  w.scrollTo = () => {};
  w.fetch = async (u) => {
    const s = String(u);
    if (s.includes("/getLeagues")) return J({ data: { leagues } });
    if (s.includes("/getSchedule")) return J(scheduleFor(new URL(s).searchParams.get("leagueId")));
    if (s.includes("/getEventDetails") && s.includes(DETAILS.data.event.id)) return J(DETAILS);
    if (s.includes("/getLive")) return J({ data: { schedule: { events: [] } } });
    if (s.includes("decapi")) return { ok: true, status: 200, text: async () => "OFFLINE", json: async () => ({}) };
    return J({ data: {} });
  };
  w.eval(fs.readFileSync("/tmp/jsdomtest/app.js", "utf8"));
  await wait(300);
  await w.getSchedule(leagues.map((l) => l.id));
  return w;
}

(async () => {
  const results = [];
  const check = (name, cond) => results.push({ name, pass: !!cond });

  const lecPages = [...LECFX.older.map((o) => o.page), LECFX.base, ...LECFX.newer.map((n) => n.page)];
  const lecEvents = [...new Map(lecPages.flatMap((p) => p.data.schedule.events).filter((e) => e.type === "match").map((e) => [e.match.id, e])).values()];
  const LEC = { id: "98767991302996019", slug: "lec", name: "LEC", image: "" };
  const lec = await boot([LEC], () => ({ data: { schedule: { events: lecEvents.map((e) => ({ ...e, league: { ...e.league, id: LEC.id } })), pages: {} } } }));
  const judged = lecEvents.filter((e) => e.state === "completed" && e.startTime >= "2025");
  let hits = 0;
  let squared = 0;
  let count = 0;
  for (const e of judged) {
    const r = lec.computePredictionPct(e.match.teams, e.match.id);
    if (!r) continue;
    const won = e.match.teams[0].result.outcome === "win" ? 1 : 0;
    count++;
    hits += r.pctA > 50 === (won === 1);
    squared += (r.pctA / 100 - won) ** 2;
  }
  console.log(`LEC since 2025: ${count} matches, ${((100 * hits) / count).toFixed(1)}% picked, Brier ${(squared / count).toFixed(4)}`);
  check("On every real LEC match since 2025, the average squared error stays below 0.215 (the old formula scored 0.231)", count > 250 && squared / count < 0.215);
  check("A best of five favors the stronger team more than a best of one", lec.seriesWinChance(0.6, 5) > lec.seriesWinChance(0.6, 3) && lec.seriesWinChance(0.6, 3) > lec.seriesWinChance(0.6, 1) && Math.abs(lec.seriesWinChance(0.6, 3) - 0.648) < 1e-9);
  check("Even teams are 50% in every format", [1, 3, 5].every((n) => Math.abs(lec.seriesWinChance(0.5, n) - 0.5) < 1e-9));
  const sample = judged[judged.length - 1];
  const [x, y] = sample.match.teams;
  check("Swapping the two teams mirrors the estimate", Math.abs(lec.computePredictionPct([x, y], sample.match.id).pctA - lec.computePredictionPct([y, x], sample.match.id).pctB) <= 1);

  const pageOf = { hellenic_legends_league: MIX.hellenic, lck_challengers_league: MIX.lckChallengers, lck: MIX.lck };
  const w = await boot(LEAGUES, (id) => {
    const l = LEAGUES.find((x) => x.id === id);
    return l ? single(pageOf[l.slug]) : { data: { schedule: { events: [], pages: {} } } };
  });
  const ties = played(MIX.hellenic).filter((e) => e.match.teams.every((t) => t.result.outcome === "tie"));
  check("Real capture: Riot marks both teams of a 1-1 best of two as tie", ties.length === 15 && ties.every((e) => e.match.strategy.count === 2));
  check("A finished tie is completed, not live", ties.every((e) => w.normalizeEvent(e).state === "completed"));
  const detail = await w.getEventDetails(DETAILS.data.event.id);
  check("Match details give 1-1 in a best of two without an outcome, and it still reads as a finished tie", DETAILS.data.event.match.teams.every((t) => t.result.gameWins === 1 && !t.result.outcome) && detail.state === "completed" && detail.teams.every((t) => t.outcome === "tie"));
  const live = LIVE.live.data.schedule.events.find((e) => e.match && e.match.teams.every((t) => t.result.gameWins === 1));
  check("A real live 1-1 in a best of three is still live", live.match.strategy.count === 3 && w.normalizeEvent(live).state === "inProgress");
  const tie = ties[ties.length - 1];
  const tied = tie.match.teams[0];
  const tiesOfTeam = ties.filter((e) => e.match.teams.some((t) => t.code === tied.code)).length;
  const formDiv = w.document.createElement("div");
  formDiv.innerHTML = w.recentFormHtml(tied, 100);
  check("Recent form shows each tie as T", tiesOfTeam > 0 && [...formDiv.querySelectorAll(".form-pip")].filter((p) => p.textContent === "T").length === tiesOfTeam);
  const rate = w.recentWinRate(tied, 100);
  check("The record counts ties apart from losses", rate.ties === tiesOfTeam && w.recordText(rate).endsWith(`-${tiesOfTeam}T`));
  const h2h = w.document.createElement("div");
  h2h.innerHTML = w.headToHeadHtml(tie.match.teams, null);
  const meetings = played(MIX.hellenic).filter((e) => tie.match.teams.every((t) => e.match.teams.some((u) => u.code === t.code)));
  const winsOf = (c) => meetings.filter((e) => e.match.teams.find((t) => t.code === c).result.outcome === "win").length;
  const [ca, cb] = tie.match.teams.map((t) => t.code);
  check("Head-to-head does not give a tie to either team", T(h2h.querySelector(".prediction-basis")) === `${ca} ${winsOf(ca)} - ${winsOf(cb)} ${cb}` && /Tie/.test(T(h2h)));

  const main = played(MIX.lck).flatMap((e) => e.match.teams).find((t) => t.code === "DK");
  const academy = played(MIX.lckChallengers).flatMap((e) => e.match.teams).find((t) => t.code === "DK");
  const gamesOf = (page) => played(page).filter((e) => e.match.teams.some((t) => t.code === "DK")).length;
  check("Real capture: Dplus KIA and DK Challengers share the code DK", main.name === "Dplus KIA" && academy.name === "DK Challengers");
  check("Dplus KIA's results leave out DK Challengers", w.recentResults(main, 200).length === gamesOf(MIX.lck));
  check("DK Challengers' results leave out Dplus KIA", w.recentResults(academy, 200).length === gamesOf(MIX.lckChallengers));
  await w.renderTeamPage("DK");
  const team = w.document.getElementById("team-main");
  check("The DK team page is Dplus KIA with only its own results", /Dplus KIA/.test(T(team.querySelector(".modal-league"))) && !/DK Challengers/.test(T(team)));
  check("Search offers Dplus KIA for DK", w.knownTeamsForSearch().find((t) => t.code === "DK").name === "Dplus KIA");

  const failed = results.filter((r) => !r.pass);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  for (const r of results) console.log(`  ${r.pass ? "✓" : "✗"} ${r.name}`);
  process.exit(failed.length ? 1 : 0);
})();
