const fs = require("fs");
const { JSDOM } = require("jsdom");

const FINAL = JSON.parse(fs.readFileSync("/tmp/jsdomtest/fixtures/worlds_final_2026-11-15.json", "utf8"));
const SWISS = JSON.parse(fs.readFileSync("/tmp/jsdomtest/fixtures/worlds_swiss_2026-10-26.json", "utf8"));
const WORLDS = { id: "98767975604431411", slug: "worlds", name: "Worlds", image: "" };
const J = (d) => ({ ok: true, status: 200, json: async () => d, text: async () => "" });
const empty = { data: { schedule: { events: [], pages: { older: null, newer: null } } } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function home(status, fx, nowIso) {
  const html = fs.readFileSync("/tmp/jsdomtest/index.html", "utf8").replace(/<script src="app\.js[^"]*"><\/script>/, "");
  const dom = new JSDOM(html, { url: `https://example.com/#/?status=${status}`, runScripts: "outside-only", pretendToBeVisual: true });
  const w = dom.window;
  let skew = Date.parse(nowIso) - Date.now();
  w.Date.now = () => Date.now() + skew;
  w.console = { ...console, error: () => {}, warn: () => {}, log: () => {}, info: () => {}, debug: () => {} };
  w.scrollTo = () => {};
  const state = { schedule: fx.schedule };
  w.fetch = async (u) => {
    const s = String(u);
    const p = new URL(s).searchParams;
    if (s.includes("/getLeagues")) return J({ data: { leagues: [WORLDS] } });
    if (s.includes("/getSchedule")) return J(p.get("pageToken") || (p.get("leagueId") && p.get("leagueId") !== WORLDS.id) ? empty : state.schedule);
    if (s.includes("/getLive")) return J(fx.live);
    if (s.includes("decapi")) return { ok: true, status: 200, text: async () => "OFFLINE", json: async () => ({}) };
    return J({ data: {} });
  };
  w.eval(fs.readFileSync("/tmp/jsdomtest/app.js", "utf8"));
  await wait(1500);
  const tab = w.document.getElementById("tab-content");
  return {
    w,
    tab,
    state,
    ids: () => [...tab.querySelectorAll(".schedule-row")].map((a) => a.getAttribute("href").split("/").pop()),
    days: () => tab.querySelectorAll(".pg-item").length,
    more: () => tab.querySelector(".load-more-btn"),
    refresh: async () => {
      skew += 100 * 1000;
      await w.getSchedule([WORLDS.id]);
      w.loadActiveTab(true);
      await wait(300);
    },
  };
}

(async () => {
  const results = [];
  const check = (name, cond) => results.push({ name, pass: !!cond });

  const events = FINAL.schedule.data.schedule.events;
  const done = events.filter((e) => e.state === "completed").sort((a, b) => new Date(b.startTime) - new Date(a.startTime));
  const dayCount = new Set(done.map((e) => new Date(e.startTime).toDateString())).size;
  check("Real capture: the Worlds results span more than 10 days", dayCount > 10);

  const r = await home("completed", FINAL, "2026-11-15T16:40:00Z");
  const first = r.ids();
  check("Results opens with 5 days built into the page", r.days() === 5 && !!r.more());
  check("Older matches are not built until asked for", first.length > 0 && first.length < done.length && !first.includes(done[done.length - 1].match.id));
  check("The first match shown is the newest result (the 2026 final)", first[0] === done[0].match.id);

  r.more().click();
  check("Show more adds the next 5 days under the first 5", r.days() === 10 && r.ids().slice(0, first.length).join() === first.join() && r.ids().length > first.length);

  const expanded = r.ids().join();
  await r.refresh();
  check("A refresh with unchanged data keeps the expanded days", r.days() === 10 && r.ids().join() === expanded);

  let guard = 0;
  while (r.more() && guard++ < 200) r.more().click();
  const all = r.ids();
  check("Showing everything lists every completed match once, newest first", all.length === done.length && new Set(all).size === all.length && all[0] === done[0].match.id);
  check("The Show more button goes away when nothing is left", !r.more());

  const changed = JSON.parse(JSON.stringify(FINAL.schedule));
  const newest = changed.data.schedule.events.find((e) => e.match.id === done[0].match.id);
  newest.blockName = "Grand Final";
  r.state.schedule = changed;
  await r.refresh();
  check("When the data changes, the list shows the new data and keeps the days already expanded", r.days() === all.length || r.days() > 5 ? /Grand Final/.test(r.tab.querySelector(".schedule-row").textContent) && r.ids().length === done.length : false);

  const up = await home("upcoming", SWISS, "2026-10-26T13:40:00Z");
  const coming = SWISS.schedule.data.schedule.events.filter((e) => e.state === "unstarted" && e.startTime >= "2026-10-26");
  check("Upcoming shows only the first 5 days at first", up.days() === 5 && up.ids().length < coming.length);
  check("The calendar button still counts every upcoming match", up.tab.querySelector(".calendar-all-btn").textContent === `Add these ${coming.length} matches to calendar`);
  while (up.more()) up.more().click();
  check("Upcoming can be expanded to every upcoming match", up.ids().length === coming.length);

  const failed = results.filter((x) => !x.pass);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  for (const x of results) console.log(`  ${x.pass ? "✓" : "✗"} ${x.name}`);
  process.exit(failed.length ? 1 : 0);
})();
