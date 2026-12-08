const fs = require("fs");
const { JSDOM } = require("jsdom");

const FX = JSON.parse(fs.readFileSync("/tmp/jsdomtest/fixtures/lec_schedule_pages_2026-12-08.json", "utf8"));
const LEC = { id: "98767991302996019", slug: "lec", name: "LEC", image: "" };
const J = (d) => ({ ok: true, status: 200, json: async () => d, text: async () => "" });
const fail = { ok: false, status: 500, json: async () => ({}), text: async () => "" };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const events = (page) => page.data.schedule.events;
const matchIds = (pages) => new Set(pages.flatMap((p) => events(p)).filter((e) => e.type === "match").map((e) => e.match.id));

const olderIndex = new Map(FX.older.map((o, i) => [o.token, i]));
const newerIndex = new Map(FX.newer.map((n, i) => [n.token, i]));
const olderPages = FX.older.map((o) => o.page);
const first3 = matchIds([FX.base, ...FX.newer.map((n) => n.page), olderPages[0], olderPages[1]]);
const everything = matchIds([FX.base, ...FX.newer.map((n) => n.page), ...olderPages]);

async function boot(opts = {}) {
  const html = fs.readFileSync("/tmp/jsdomtest/index.html", "utf8").replace(/<script src="app\.js[^"]*"><\/script>/, "");
  const dom = new JSDOM(html, { url: "https://example.com/#/?status=completed&leagues=lec", runScripts: "outside-only", pretendToBeVisual: true });
  const w = dom.window;
  const clock = { skew: Date.parse("2026-12-08T10:00:00Z") - Date.now() };
  w.Date.now = () => Date.now() + clock.skew;
  w.console = { ...console, error: () => {}, warn: () => {}, log: () => {}, info: () => {}, debug: () => {} };
  w.scrollTo = () => {};
  const log = { base: 0, newer: [], older: [] };
  const state = { failOlder: new Set(opts.failOlder || []), gateFrom: opts.gateFrom === undefined ? Infinity : opts.gateFrom };
  let openGate;
  const gate = new Promise((r) => (openGate = r));
  state.openGate = () => openGate();
  w.fetch = async (u) => {
    const s = String(u);
    const p = new URL(s).searchParams;
    if (s.includes("/getLeagues")) return J({ data: { leagues: [LEC] } });
    if (s.includes("/getTournamentsForLeague")) return J({ data: { leagues: [{ tournaments: [] }] } });
    if (s.includes("/getLive")) return J({ data: { schedule: { events: [] } } });
    if (s.includes("/getSchedule")) {
      const tok = p.get("pageToken");
      if (!tok) {
        log.base++;
        return J(FX.base);
      }
      if (olderIndex.has(tok)) {
        const i = olderIndex.get(tok);
        log.older.push(i);
        if (i >= state.gateFrom) await gate;
        return state.failOlder.has(i) ? fail : J(olderPages[i]);
      }
      if (newerIndex.has(tok)) {
        log.newer.push(newerIndex.get(tok));
        return J(FX.newer[newerIndex.get(tok)].page);
      }
    }
    if (s.includes("decapi")) return { ok: true, status: 200, text: async () => "OFFLINE", json: async () => ({}) };
    return J({ data: {} });
  };
  w.eval(fs.readFileSync("/tmp/jsdomtest/app.js", "utf8"));
  return { w, clock, log, state };
}
const idsOf = (list) => new Set(list.map((e) => e.id));
const reset = (log) => {
  log.base = 0;
  log.newer.length = 0;
  log.older.length = 0;
};

(async () => {
  const results = [];
  const check = (name, cond) => results.push({ name, pass: !!cond });

  check("Real capture: LEC history is 6 older pages after the base page, back to January 2024", FX.older.length === 6 && olderPages.every((p) => events(p).length > 0) && [...everything].length > [...first3].length);

  const a = await boot({ gateFrom: 3 });
  await wait(2500);
  const tabA = a.w.document.getElementById("tab-content");
  const rowsOf = (tab) => {
    let guard = 0;
    while (tab.querySelector(".load-more-btn") && guard++ < 300) tab.querySelector(".load-more-btn").click();
    return [...tab.querySelectorAll(".schedule-row")].map((x) => x.getAttribute("href").split("/").pop());
  };
  check("The home page showed its first results while the deeper history was still loading", tabA.querySelectorAll(".schedule-row").length > 0 && !/Loading/.test(tabA.textContent));
  check("By then only the first older pages had been fetched, then the background started", [0, 1, 2].every((i) => a.log.older.includes(i)) && Math.max(...a.log.older) <= 3);
  const firstIds = new Set(rowsOf(tabA));
  const deepOnly = [...everything].filter((id) => !first3.has(id));
  check("The first paint shows no matches from the deeper pages yet", deepOnly.length > 0 && deepOnly.every((id) => !firstIds.has(id)) && [...firstIds].every((id) => first3.has(id)));

  a.state.openGate();
  await wait(600);
  check("In the background every older page is fetched exactly once", a.log.older.slice().sort().join() === "0,1,2,3,4,5");
  reset(a.log);
  a.clock.skew += 100 * 1000;
  const second = await a.w.getSchedule([LEC.id]);
  const secondIds = idsOf(second);
  check("The next refresh returns the full history, all the way back to January 2024", [...everything].every((id) => secondIds.has(id)) && second.some((e) => e.startTime.startsWith("2024-01-1")));
  check("A refresh makes no request for older pages, only the base and newer pages", a.log.older.length === 0 && a.log.base === 1 && a.log.newer.length === 1);

  reset(a.log);
  a.clock.skew += 100 * 1000;
  await a.w.getSchedule([LEC.id]);
  check("Repeated refreshes stay at 2 requests for this league", a.log.older.length === 0 && a.log.base + a.log.newer.length === 2);

  reset(a.log);
  a.clock.skew += 7 * 60 * 60 * 1000;
  await a.w.getSchedule([LEC.id]);
  await wait(500);
  check("After 6 hours the old pages are fetched again", a.log.older.slice().sort().join() === "0,1,2,3,4,5");

  const b = await boot({ failOlder: [3] });
  await wait(2500);
  check("A failing deep page does not break the first load", b.w.document.querySelectorAll("#tab-content .schedule-row").length > 0 && b.w.document.getElementById("fatal-error-banner").classList.contains("hidden"));
  b.clock.skew += 100 * 1000;
  const bSecond = await b.w.getSchedule([LEC.id]);
  const bIds = idsOf(bSecond);
  check("History up to the failed page is still shown", [...matchIds([FX.base, olderPages[0], olderPages[1], olderPages[2]])].every((id) => bIds.has(id)) && bIds.size < everything.size);
  b.state.failOlder.clear();
  reset(b.log);
  b.clock.skew += 100 * 1000;
  await b.w.getSchedule([LEC.id]);
  await wait(500);
  b.clock.skew += 100 * 1000;
  const bThird = await b.w.getSchedule([LEC.id]);
  check("Once Riot answers again the missing history is fetched and shown", [...everything].every((id) => idsOf(bThird).has(id)) && b.log.older.includes(3));

  const c = await boot();
  await wait(2500);
  c.clock.skew += 100 * 1000;
  await c.w.getSchedule([LEC.id]);
  c.w.loadActiveTab(true);
  await wait(500);
  const tab = c.w.document.getElementById("tab-content");
  const shownDays = () => tab.querySelectorAll(".pg-item").length;
  if (tab.querySelector(".load-more-btn")) tab.querySelector(".load-more-btn").click();
  tab.querySelector(".load-more-btn") && tab.querySelector(".load-more-btn").click();
  const expandedDays = shownDays();
  check("Real home page: Results opens at 5 days and can be expanded", expandedDays === 15);
  c.clock.skew += 100 * 1000;
  await c.w.getSchedule([LEC.id]);
  c.w.loadActiveTab(true);
  await wait(600);
  check("A refresh keeps the days the visitor expanded", shownDays() >= expandedDays);
  let guard = 0;
  while (tab.querySelector(".load-more-btn") && guard++ < 300) tab.querySelector(".load-more-btn").click();
  const rowIds = [...tab.querySelectorAll(".schedule-row")].map((x) => x.getAttribute("href").split("/").pop());
  const completedIds = new Set(
    [FX.base, ...FX.newer.map((n) => n.page), ...olderPages].flatMap((p) => events(p)).filter((e) => e.type === "match" && e.state === "completed").map((e) => e.match.id)
  );
  check("Results can be expanded back to January 2024 and shows every completed LEC match once", rowIds.length === new Set(rowIds).size && [...completedIds].every((id) => rowIds.includes(id)));

  const failed = results.filter((r) => !r.pass);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  for (const r of results) console.log(`  ${r.pass ? "✓" : "✗"} ${r.name}`);
  process.exit(failed.length ? 1 : 0);
})();
